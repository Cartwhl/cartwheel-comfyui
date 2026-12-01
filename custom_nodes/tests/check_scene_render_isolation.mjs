import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import * as THREE from '../web/vendor/build/three.module.js';
import {ScenePrimitives,createShape} from '../web/scene_primitives.js';
import {withHiddenActors} from '../web/actor_visibility.js';
import {ControlPasses} from '../web/control_passes.js';
import {PrimitiveEditor} from '../web/primitive_editor.js';

// Execute the real asynchronous export loop, interrupting uploads with redraws.
const scene=new THREE.Scene(),shapes=new ScenePrimitives(),camera=new THREE.PerspectiveCamera(50,1,.01,100);
camera.position.set(0,1,5);camera.lookAt(0,0,0);camera.updateMatrixWorld(true);scene.add(shapes.root);
const queued=createShape('cube','shape-1');queued.position[0]=1;
const live=structuredClone(queued);live.position[0]=7;
const request={token:'fixture',scene:{id:'scene'},camera_index:0,fps:24,width:32,height:32,
  camera:{timeline:{duration:1/12},settings:{scene_shapes:[queued],hidden_actors:[]}},control_passes:['depth','normal','pose']};
let finish=null,errors=[],frames=0,redraws=0,exportCameraChanges=0;
const controlRoot=new THREE.Group(),manualRoot=new THREE.Group();scene.add(controlRoot,manualRoot);
class Renderer{
  constructor(){this.domElement={toBlob:callback=>queueMicrotask(()=>callback({png:true}))};}
  setPixelRatio(){}setSize(){}setClearColor(){}dispose(){}forceContextLoss(){}
  getDrawingBufferSize(value){return value.set(32,32);}
  render(){assert.equal(controlRoot.visible,false);assert.equal(manualRoot.visible,false);assert.equal(shapes.meshes.get('shape-1').position.x,1);frames++;}
}
let editor;
const sandbox={THREE:{...THREE,WebGLRenderer:Renderer},ScenePrimitives,ControlPasses,AbortController,
  api:{async fetchApi(url,options){
    if(url.includes('/frame?')){
      // A resize and a scrub arrive between color and control-pass uploads.
      editor.settings.scene_shapes[0].position[0]=9;
      editor.render();editor.setTime(1);redraws++;
      editor.primitiveEditor.sceneVisibility(true,800,400);
      assert.equal(controlRoot.visible,false);
    }
    if(url.endsWith('/finish'))finish=JSON.parse(options.body);
    if(url.endsWith('/error'))errors.push('export failed');
    return {ok:true,json:async()=>({frames:2})};
  }},applyCamera(){exportCameraChanges++;},withCameraVisibility:withHiddenActors,
  renderCamera(renderer,actualScene,actualCamera){renderer.render(actualScene,actualCamera);},disposeLensRenderer(){},
};
const source=readFileSync(new URL('../web/camera_preview.js',import.meta.url),'utf8');
vm.runInNewContext(source.slice(source.indexOf('const SCENE_BACKGROUND')).replace('export class CameraPreview','globalThis.CameraPreview=class CameraPreview'),sandbox);
editor=Object.create(sandbox.CameraPreview.prototype);
const primitive=Object.create(PrimitiveEditor.prototype);
Object.assign(primitive,{editor,controlRoot,gizmo:{},overlay:{style:{}},syncHistoryButtons(){},finishDrag(){},labels:new Map()});
Object.assign(editor,{
  scene,primitives:shapes,capture:{actors:[],camera,duration:1/12,sceneShapes:shapes.root,setTime(){}},
  settings:{scene_shapes:[live]},node:{properties:{cartwheel_scene:request.scene}},controls:{enabled:true},time:0,status:{textContent:''},
  element:{querySelectorAll(){return [];}},viewport:{clientWidth:800},renderer:{},helper:new THREE.Group(),path:new THREE.Group(),grid:new THREE.Group(),
  primitiveEditor:primitive,manualPathEditor:{sceneVisibility(show){manualRoot.visible=show;}},setPlaying(){},
  sampleTime(){assert.fail('Preview sampling must not change the export camera');},
});
const productionSetTime=sandbox.CameraPreview.prototype.setTime;
editor.setTime=function(time){if(this.renderController)return productionSetTime.call(this,time);};
await editor.renderVideo(request);
assert.deepEqual(errors,[]);assert.ok(finish,'Export finishes after redraws during uploads');
assert.equal(frames,8);assert.equal(redraws,8);assert.ok(exportCameraChanges>=3);
assert.equal(shapes.meshes.get('shape-1').position.x,1,'The queued geometry survives every preview callback');
assert.deepEqual(Array.from(finish.pose_status.mapped_actors),[]);
assert.equal(editor.renderController,null);
shapes.dispose();
console.log('PASS: resize/scrub callbacks during color/depth/normal/pose uploads cannot replace queued props, move the camera or expose transform guides; export finishes normally.');
