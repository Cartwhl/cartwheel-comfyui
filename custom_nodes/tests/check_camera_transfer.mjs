import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {sceneSettings} from '../web/actor_visibility.js';
import {defaultEditorSettings as defaults} from '../web/editor_settings.js';
import * as THREE from '../web/vendor/build/three.module.js';
import { cameraRegistration, registerCamera, cameraSourceTime } from '../web/camera_transfer.js';

const vec = a => new THREE.Vector3(...a);
for (const angle of [0, .5, Math.PI/2, Math.PI, -Math.PI/2]) {
  const rotation = new THREE.Quaternion().setFromAxisAngle(vec([0,1,0]),angle);
  const source = {position:vec([20,1,-5]),forward:vec([0,0,1])};
  const target = {position:vec([-12,1.4,8]),forward:source.forward.clone().applyQuaternion(rotation)};
  const registration = cameraRegistration(source,target);
  for (let t=0;t<=1;t+=.1) {
    const camera = new THREE.PerspectiveCamera(35,16/9,.01,1000);
    camera.position.copy(source.position).add(vec([3.048+t*2,1,2-t]));
    camera.lookAt(source.position);
    const position=camera.position.clone(), orientation=camera.quaternion.clone();
    const local=position.clone().sub(source.position);
    registerCamera(camera,registration);
    camera.updateMatrixWorld(true);
    assert.ok(camera.position.distanceTo(target.position.clone().add(local.applyQuaternion(rotation)))<1e-8);
    assert.ok(Math.abs(camera.position.distanceTo(target.position)-position.distanceTo(source.position))<1e-8);
    assert.ok(camera.quaternion.angleTo(rotation.clone().multiply(orientation))<1e-7);
    assert.equal(camera.fov,35);assert.equal(camera.aspect,16/9);
    const targetScreen=target.position.clone().project(camera);
    assert.ok(Math.abs(targetScreen.x)<1e-8&&Math.abs(targetScreen.y)<1e-8);
  }
}
const transfer={source_duration:5,target_duration:20,timing:'stretch'};
assert.equal(cameraSourceTime(10,transfer),2.5);
assert.equal(cameraSourceTime(20,transfer),5);
assert.equal(cameraSourceTime(-1,transfer),0);
assert.equal(cameraSourceTime(10,{...transfer,timing:'hold'}),5);
assert.equal(cameraSourceTime(3,{...transfer,timing:'hold'}),3);
console.log('Camera transfer: rigid alignment, facing, metric distances, lens, framing and both timing modes passed.');


// Exercise the actual editor behavior-switch method without mounting WebGL.
const sandbox = {CameraPreview: class {}, defaults, sceneSettings, structuredClone};
const editorSource = readFileSync(new URL('../web/camera_editor.js', import.meta.url), 'utf8')
  .split('\nfunction hide(')[0]
  .replace(/^import .*;\n/gm, '')
  .replace('export class CameraEditor', 'globalThis.CameraEditor = class CameraEditor');
vm.runInNewContext(editorSource, sandbox);
for (const transferred of [false, true]) {
  for (const populated of [false, true]) {
    const editor = Object.create(sandbox.CameraEditor.prototype);
    const shapes = populated ? [{id:'shape-1', type:'cube', visible:false,
      position:[2,1,-3], quaternion:[0,0,0,1], scale:[1,2,3]}] : [];
    const hidden = populated ? [2] : [];
    const output = {...defaults().output_frame, orientation:'landscape', ratio:'16:9'};
    let reloads = 0;
    Object.assign(editor, {
      motion: {scene: {camera_transfer: transferred ? {} : null}},
      settings: {...defaults(), scene_shapes:shapes, hidden_actors:hidden, output_frame:output},
      hint: {textContent:''},
      async loadMotion(motion, settings) {
        assert.equal(motion, this.motion);
        this.settings = settings;
        reloads++;
      },
      edit(change) { change(); },
      initializeBookends() { this.settings.mode = 'bookends'; },
    });
    editor.presets = {
      historyCamera: {cancel() {}},
      initialize() { editor.settings.mode = 'preset'; editor.settings.preset = {}; },
      change(key, value) { editor.settings.preset[key] = value; },
      activateTab(tab) { assert.equal(tab, 'camera'); },
    };
    for (const behavior of ['static', 'move', 'follow', 'static']) {
      await editor.chooseCameraType(behavior);
      assert.equal(editor.hint.textContent, '');
      assert.deepEqual(editor.settings.scene_shapes, shapes,
        `${behavior}: changing camera behavior must preserve scene shapes`);
      assert.deepEqual(editor.settings.hidden_actors, hidden,
        `${behavior}: changing camera behavior must preserve actor visibility`);
      assert.deepEqual(editor.settings.output_frame, output);
      assert.equal(editor.settings.mode, behavior === 'move' ? 'bookends' : 'preset');
      if (behavior !== 'move') assert.equal(editor.settings.preset.behavior, behavior);
    }
    assert.equal(reloads, transferred ? 4 : 0);
    if (transferred) {
      assert.notEqual(editor.settings.scene_shapes, shapes);
      if (populated) assert.notEqual(editor.settings.scene_shapes[0].position, shapes[0].position);
      assert.notEqual(editor.settings.hidden_actors, hidden);
      assert.notEqual(editor.settings.output_frame, output);
    }
  }
}
console.log('PASS: transferred and native camera behavior switches preserve scene shapes, visibility and output framing across repeated switches, including empty scenes.');
