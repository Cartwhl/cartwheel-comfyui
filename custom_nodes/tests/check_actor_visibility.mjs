import assert from 'node:assert/strict';
import * as THREE from '../web/vendor/build/three.module.js';
import {ActorVisibility,withHiddenActors,sceneSettings} from '../web/actor_visibility.js';
import {withCameraVisibility} from '../web/camera_presets.js';
import {ControlPasses} from '../web/control_passes.js';
import {createTimeline,recipe,splitSegment} from '../web/camera_timeline.js';
import {CameraTimelineEditor} from '../web/camera_timeline_editor.js';
import {resetCameraSettings} from '../web/camera_reset.js';
const material = new THREE.MeshStandardMaterial({color:0xffb366,opacity:.8});
const actors = [1,2,3].map(number => {
 const root = new THREE.Group();
 root.add(new THREE.Mesh(new THREE.BoxGeometry(1,2,1),number===2?[material,material]:material));
 for(const name of ['hips','chest','neck','head','leftarm','leftforearm','lefthand']){const bone=new THREE.Bone();bone.name=name;root.add(bone);}
 return {number,root};
});
const capture = {actors}, visibility = new ActorVisibility(), settings = {mode:'captured',hidden_actors:[1,2]};
visibility.renderScene(capture,settings,()=>{
 assert.equal(actors[0].root.visible,true);
 assert.equal(actors[0].root.children[0].material.opacity,.2);
 assert.equal(actors[0].root.children[0].material.transparent,true);
 assert.equal(actors[0].root.children[0].material.depthWrite,false);
 assert.equal(actors[1].root.children[0].material[0],actors[0].root.children[0].material);
 assert.equal(actors[2].root.children[0].material,material,'Shared materials must not ghost visible actors');
});
assert.equal(actors[0].root.children[0].material,material);
assert.deepEqual(actors[1].root.children[0].material,[material,material]);
assert.equal(material.opacity,.8);assert.equal(material.transparent,false);
for(let i=0;i<1000;i++)visibility.renderScene(capture,settings,()=>{});
assert.equal(visibility.materials.size,1,'Playback must reuse ghost materials');
assert.throws(()=>visibility.renderScene(capture,settings,()=>{throw Error('render failure');}));
assert.equal(actors[0].root.children[0].material,material);
withCameraVisibility(capture,settings,()=>assert.deepEqual(actors.map(a=>a.root.visible),[false,false,true]));
assert.ok(actors.every(a=>a.root.visible));
withCameraVisibility(capture,{mode:'preset',preset:{composition:'pov',actors:[3]},hidden_actors:[1]},()=>assert.deepEqual(actors.map(a=>a.root.visible),[false,true,false]));
assert.throws(()=>withHiddenActors(capture,settings,()=>{throw Error('render failure');}));
assert.ok(actors.every(a=>a.root.visible));
actors[2].root.visible=false;withHiddenActors(capture,{hidden_actors:[3]},()=>{});assert.equal(actors[2].root.visible,false);actors[2].root.visible=true;
const passes=new ControlPasses(capture), camera=new THREE.PerspectiveCamera();camera.position.set(0,1,5);camera.updateMatrixWorld(true);
const renderer={toneMapping:THREE.NoToneMapping,outputColorSpace:THREE.LinearSRGBColorSpace,getDrawingBufferSize:v=>v.set(800,600),render:scene=>assert.deepEqual(scene.children.map(o=>o.visible),[false,false,true])};
withCameraVisibility(capture,settings,()=>passes.render(renderer,new THREE.Scene(),camera,'pose'));
for(const ids of [[],[1],[1,2,3]])withHiddenActors(capture,{hidden_actors:ids},()=>assert.deepEqual(actors.filter(a=>a.root.visible).map(a=>a.number),[1,2,3].filter(id=>!ids.includes(id))));
const base={schema_version:1,mode:'captured',hidden_actors:[2]},timeline=createTimeline(base,10,24);splitSegment(timeline,'camera-1',5);
const editor=Object.create(CameraTimelineEditor.prototype);editor.editor={settings:{...base,camera_timeline:timeline},manualPathEditor:{}};editor.refresh=()=>{};editor.freezeOffsets=()=>{};editor.undoStack=[];editor.redoStack=[];
editor.select('camera-1');assert.deepEqual(editor.editor.settings.hidden_actors,[2]);
editor.remove();assert.deepEqual(editor.editor.settings.hidden_actors,[2]);
const withScene=sceneSettings(recipe(base),base);assert.deepEqual(withScene.hidden_actors,[2]);withScene.hidden_actors.push(1);assert.deepEqual(base.hidden_actors,[2]);
assert.deepEqual(resetCameraSettings(base,{},10,24).hidden_actors,[2]);
assert.deepEqual(resetCameraSettings(base,{},10,24,true).hidden_actors,[]);
let disposed=0;for(const ghost of visibility.materials.values())ghost.addEventListener('dispose',()=>disposed++);
visibility.dispose();assert.equal(disposed,1);assert.equal(visibility.materials.size,0);passes.dispose();
console.log('PASS: default visibility, independent shared materials, 25% ghosting, cache reuse, failure restoration, camera/POV hiding, pose exclusion, all-hidden scenes, timeline selection/deletion, reset and disposal.');


// Alpha-tested texels keep the same mask boundary after ghost opacity changes.
{
 const visibility=new ActorVisibility(),masked=new THREE.MeshStandardMaterial({opacity:.8,alphaTest:.5});
 const ghost=visibility.ghost(masked);
 assert.equal(ghost.opacity,.2);assert.equal(ghost.alphaTest,.125);
 for(const texel of [0,.2,.6,.7,1])assert.equal(texel*masked.opacity>=masked.alphaTest,texel*ghost.opacity>=ghost.alphaTest);
 assert.equal(masked.alphaTest,.5);visibility.dispose();masked.dispose();
}
