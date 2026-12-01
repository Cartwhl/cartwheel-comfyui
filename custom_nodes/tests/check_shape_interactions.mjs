import assert from 'node:assert/strict';
import * as THREE from '../web/vendor/build/three.module.js';
import {PrimitiveEditor} from '../web/primitive_editor.js';
import {ActorVisibilityMenu} from '../web/actor_visibility.js';
import {ScenePrimitives,createShape} from '../web/scene_primitives.js';
import {createTimeline,splitSegment} from '../web/camera_timeline.js';
import {CameraTimelineEditor} from '../web/camera_timeline_editor.js';

class Element extends EventTarget {
  constructor(tag='div') {super();this.tag=tag;this.children=[];this.parts=new Map();this.style={};this.dataset={};this.classList={toggle(){}};this.hidden=false;this.captures=new Set();}
  append(...children){this.children.push(...children);}
  insertBefore(child){this.append(child);}
  replaceChildren(...children){this.children=children;}
  querySelector(selector){
    const match=this.querySelectorAll(selector)[0];if(match)return match;
    if(!this.parts.has(selector))this.parts.set(selector,new Element(selector));return this.parts.get(selector);
  }
  querySelectorAll(selector){
    const all=[],seen=new Set();
    const walk=element=>{for(const child of [...element.children,...element.parts.values()])if(child instanceof Element&&!seen.has(child)){seen.add(child);all.push(child);walk(child);}};walk(this);
    return all.filter(element=>selector.startsWith('.')?element.className?.split(' ').includes(selector.slice(1)):
      selector.startsWith('[data-mode=')?element.dataset.mode===selector.match(/"([^"]+)"/)[1]:element.tag===selector);
  }
  setAttribute(name,value){this[name]=value;}
  remove(){}
  contains(target){return target===this||this.children.some(child=>child.contains?.(target));}
  focus(){}
  getBoundingClientRect(){return {left:0,top:0,width:800,height:400};}
  hasPointerCapture(id){return this.captures.has(id);}
  setPointerCapture(id){this.captures.add(id);}
  releasePointerCapture(id){this.captures.delete(id);const event=new Event('lostpointercapture');Object.defineProperty(event,'pointerId',{value:id});this.dispatchEvent(event);}
}
globalThis.window=new EventTarget();
globalThis.document=new Element('document');document.createElement=tag=>new Element(tag);document.createTextNode=text=>text;
globalThis.requestAnimationFrame=fn=>setTimeout(fn,0);globalThis.cancelAnimationFrame=clearTimeout;
function fixture(){
  const shape=createShape('cube','shape-1'),settings={mode:'captured',scene_shapes:[shape],hidden_actors:[],output_frame:{}};
  settings.camera_timeline=createTimeline(settings,4,24);splitSegment(settings.camera_timeline,'camera-1',2);
  settings.camera_timeline.joins[0].preserve=true;
  settings.camera_timeline.segments[0].settings.scene_shapes=[];
  settings.camera_timeline.segments[0].settings.hidden_actors=[];
  const camera=new THREE.PerspectiveCamera(50,2,.01,100);camera.position.set(0,0,5);camera.lookAt(0,0,0);camera.updateMatrixWorld(true);
  const editor={settings,element:new Element(),sceneLabels:new Element(),orbitInput:new Element(),scene:new THREE.Scene(),overviewCamera:camera,
    controls:{enabled:true},capture:{actors:[{number:1,root:new THREE.Group()}]},primitives:new ScenePrimitives(),setPlaying(){},render(){},manualPathEditor:{activateKeyboard(){},sync(){}}};
  editor.scene.add(editor.primitives.root);
  editor.editScene=change=>{change();editor.primitives.sync(editor.settings.scene_shapes);};
  editor.edit=()=>assert.fail('Scene visibility must not commit camera settings');
  const sequence=Object.create(CameraTimelineEditor.prototype);Object.assign(sequence,{editor,undoStack:[],redoStack:[],sync(){},refresh(){editor.primitives.sync(editor.settings.scene_shapes);}});editor.sequence=sequence;
  const primitive=new PrimitiveEditor(editor);editor.primitiveEditor=primitive;
  return {editor,primitive,sequence};
}
const event=(x=400,y=200)=>({clientX:x,clientY:y,pointerId:1,button:0,isPrimary:true,stopImmediatePropagation(){assert.fail('A shape must not swallow an orbit pointerdown');}});
{
  const {editor,primitive}=fixture();
  primitive.pick(event());assert.equal(primitive.selected,null,'Selection waits for click completion');
  primitive.pointerMove(event(430));primitive.pointerUp(event(430));await Promise.resolve();
  assert.equal(primitive.selected,null,'Dragging from a large shape remains navigation');
  primitive.pick(event());primitive.pointerUp(event());await Promise.resolve();assert.equal(primitive.selected,'shape-1');
  primitive.gizmo.pointerHover=()=>{primitive.gizmo.axis=null;};
  primitive.pick(event(0,0));primitive.pointerMove(event(50,0));primitive.pointerUp(event(50,0));await Promise.resolve();assert.equal(primitive.selected,'shape-1');
  primitive.pick(event(0,0));primitive.pointerUp(event(0,0));await Promise.resolve();assert.equal(primitive.selected,null);
  primitive.dispose();editor.primitives.dispose();
}
for(const reason of ['pointercancel','lostpointercapture','blur']){
  const {editor,primitive,sequence}=fixture();primitive.select('shape-1');
  const beforeAdd=structuredClone(editor.settings);beforeAdd.scene_shapes=[];sequence.undoStack.push(JSON.stringify(beforeAdd));
  primitive.dragPointerId=1;editor.orbitInput.setPointerCapture(1);primitive.gizmo.axis='X';primitive.gizmo.dragging=true;
  primitive.proxy.position.x=3;primitive.gizmo.dispatchEvent({type:'objectChange'});primitive.flush();
  const during=JSON.stringify(editor.settings),history=sequence.undoStack.length;
  sequence.restoreHistory(false);assert.equal(JSON.stringify(editor.settings),during,'Keyboard Undo is ignored throughout an active shape transform');
  assert.equal(sequence.undoStack.length,history);
  primitive.cancelClick(reason==='blur'?{}:{pointerId:1,type:reason});
  assert.equal(primitive.gizmo.dragging,false);assert.equal(primitive.gizmo.axis,null);
  assert.equal(editor.sceneInteractionLocked,false);assert.equal(editor.controls.enabled,true);assert.equal(editor.orbitInput.hasPointerCapture(1),false);
  assert.equal(editor.settings.scene_shapes[0].position[0],3);assert.equal(sequence.undoStack.length,history+1);
  primitive.pointerUp(event());assert.equal(sequence.undoStack.length,history+1,'Late release cannot create another Undo step');
  sequence.restoreHistory(false);assert.equal(editor.settings.scene_shapes[0].position[0],0);
  sequence.restoreHistory(false);assert.deepEqual(editor.settings.scene_shapes,[]);
  sequence.restoreHistory(true);assert.equal(editor.settings.scene_shapes.length,1);
  sequence.restoreHistory(true);assert.equal(editor.settings.scene_shapes[0].position[0],3);
  primitive.dispose();editor.primitives.dispose();
}
{
  const {editor,primitive}=fixture(),before=JSON.stringify(editor.settings.camera_timeline);
  const menu=new ActorVisibilityMenu(editor),actor=menu.content.querySelectorAll('input').find(input=>input.dataset.actor==='1');
  actor.checked=false;actor.onchange();
  assert.deepEqual(editor.settings.hidden_actors,[1]);assert.equal(JSON.stringify(editor.settings.camera_timeline),before,'Exact split and its preserve flag survive visibility edits');
  menu.dispose();primitive.dispose();editor.primitives.dispose();
}
{
  const {editor,primitive}=fixture();primitive.select('shape-1');
  editor.settings.scene_shapes[0].position[0]=9;editor.renderController={};
  primitive.sync();primitive.sceneVisibility(true,800,400);
  assert.equal(editor.primitives.meshes.get('shape-1').position.x,0,'A control sync cannot replace export geometry with live settings');
  assert.equal(primitive.controlRoot.visible,false);
  editor.renderController=null;primitive.sync();assert.equal(editor.primitives.meshes.get('shape-1').position.x,9);
  primitive.dispose();editor.primitives.dispose();
}
console.log('PASS: shape clicks versus orbit drags, pointer cancellation/lost capture/blur, shared Undo guards, single-step drag history and actor visibility without camera commits.');
