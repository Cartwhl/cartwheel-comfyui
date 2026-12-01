import assert from 'node:assert/strict';
import * as T from '../web/vendor/build/three.module.js';
import {depthValue,poseJoints,ControlPasses} from '../web/control_passes.js';
assert.equal(depthValue(.1),.98);assert.equal(depthValue(50),.12);assert.ok(depthValue(3)>depthValue(10));
for(const names of [['c_spine0','c_spine2','c_neck','c_head','l_uparm','l_lowarm','l_hand'],['mixamorig:Hips','mixamorig:Spine2','mixamorig:Neck','mixamorig:Head','mixamorig:LeftArm','mixamorig:LeftForeArm','mixamorig:LeftHand']]){
 const root=new T.Group();for(const name of names){const b=new T.Bone();b.name=name;root.add(b);}
 const joints=poseJoints({root});for(const key of ['hips','chest','neck','head','la','le','lh'])assert.ok(joints[key],key);
 const passes=new ControlPasses({actors:[{root,number:1}]});assert.equal(passes.rigs.length,1);passes.dispose();
}
const empty=new ControlPasses({actors:[{root:new T.Group(),number:1}]});assert.equal(empty.rigs.length,0);empty.dispose();
console.log('PASS: fixed metric depth scale, MHR/Mixamo animated joint mapping, explicit unsupported-rig detection.');

const {sampleInputCamera}=await import('../web/input_camera.js');
const camera=new T.PerspectiveCamera(),q=new T.Quaternion().setFromEuler(new T.Euler(.2,.3,.7));
sampleInputCamera(camera,{frames:[{time:0,position:[0,1,5],quaternion:q.toArray(),target:[100,100,100],roll:0,fov:40}]},0);
assert.ok(camera.quaternion.angleTo(q)<1e-7,'An informational target overrode the exported quaternion/roll.');
console.log('PASS: sampled camera round-trip retains exact orientation when informational targets are present.');

// A referee behind the foreground actors remains visibly above black, even at
// extreme camera distances. The clip range never pumps from frame to frame.
for(const distance of [4,61,200]){
 const actors=[0,1,4].map((z,i)=>{const root=new T.Group(),mesh=new T.Mesh(new T.BoxGeometry(.5,1.8,.4));mesh.position.set(i*.7,.9,-z);root.add(mesh);return {root,number:i+1};});
 const camera=new T.PerspectiveCamera();camera.position.set(0,1,distance);camera.updateMatrixWorld();
 const passes=new ControlPasses({actors});passes.configureDepth(t=>{actors[2].root.position.z=Math.sin(t*3)*2;for(const a of actors)a.root.updateMatrixWorld(true);return camera;},2);
 const near=passes.uniforms.near.value,far=passes.uniforms.far.value;
 assert.ok(far-near>=9.144-1e-8);assert.ok(far>distance+4);
 assert.ok(depthValue(distance+4,near,far)>.12);assert.ok(depthValue(distance,near,far)>depthValue(distance+4,near,far));
 assert.equal(depthValue(far+100,near,far),.12,'Clamped geometry vanished into the background.');passes.dispose();
}
console.log('PASS: 30-foot minimum clip range, precise animated geometry bounds, foreground/background separation and 200m establishing camera.');


// Off-shot props cannot flatten a nearby scene's depth or overflow transport metadata.
{
 const props=new T.Group(),near=new T.Mesh(new T.BoxGeometry()),far=new T.Mesh(new T.BoxGeometry());
 near.position.set(0,0,-10);far.position.set(100000,100000,0);props.add(near,far);props.updateMatrixWorld(true);
 const camera=new T.PerspectiveCamera(50,1,.01,300000);camera.updateMatrixWorld(true);
 const passes=new ControlPasses({actors:[],sceneShapes:props});passes.configureDepth(()=>camera,1);
 assert.ok(passes.uniforms.far.value<20,'An off-shot prop must not calibrate depth');
 // A prop entering the view later in the clip must still affect calibration.
 far.position.set(0,0,-80);props.updateMatrixWorld(true);
 passes.configureDepth(t=>{camera.lookAt(t<.5?new T.Vector3(10,0,0):new T.Vector3(0,0,-1));camera.updateMatrixWorld(true);return camera;},1);
 assert.ok(passes.uniforms.far.value>80);
 // Fisheye projections retain conservative bounds rather than perspective culling.
 camera.userData.cartwheelFisheye=true;far.position.set(100000,100000,0);props.updateMatrixWorld(true);
 passes.configureDepth(()=>camera,1);
 assert.ok(0<passes.uniforms.near.value&&passes.uniforms.near.value<passes.uniforms.far.value&&passes.uniforms.far.value<=100000);
 near.position.copy(far.position);props.updateMatrixWorld(true);passes.configureDepth(()=>camera,1);
 assert.ok(passes.uniforms.far.value<=100000&&passes.uniforms.near.value<passes.uniforms.far.value);
 passes.dispose();
}
{
 const root=new T.Group();for(const name of ['hips','chest','neck','head','leftarm','leftforearm','lefthand']){const bone=new T.Bone();bone.name=name;root.add(bone);}
 const passes=new ControlPasses({actors:[{number:1,root},{number:2,root:new T.Group()}]});
 assert.deepEqual(passes.poseStatus({hidden_actors:[1]}).mapped_actors,[]);
 assert.deepEqual(passes.poseStatus({hidden_actors:[1]}).visible_actors,[2]);
 assert.deepEqual(passes.poseStatus({}).mapped_actors,[1]);root.visible=false;
 assert.deepEqual(passes.poseStatus({}).mapped_actors,[]);passes.dispose();
}
console.log('PASS: off-shot and entering props, extreme/fisheye depth bounds, and visible-only pose metadata.');
