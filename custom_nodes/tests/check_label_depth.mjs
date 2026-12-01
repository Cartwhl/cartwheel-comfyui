import assert from 'node:assert/strict';
import * as THREE from '../web/vendor/build/three.module.js';
import {ActorTags} from '../web/actor_tags.js';
import {PrimitiveEditor} from '../web/primitive_editor.js';
import {orderSceneLabels} from '../web/label_depth.js';
const element=()=>({style:{},hidden:false,children:[],append(...children){this.children.push(...children);},replaceChildren(){this.children=[];},querySelector(){return {};}});
globalThis.document={createElement:element};
const root=new THREE.Group(),head=new THREE.Bone();head.name='head';head.position.y=1.6;root.add(head);
const actors=new ActorTags(element());actors.load({actors:[{root,number:1}]});
const camera=new THREE.PerspectiveCamera(50,2,.01,100),meshes=new Map(),labels=new Map();
for(const [id,z] of [['near',3],['far',-3]]){const mesh=new THREE.Mesh(new THREE.BoxGeometry(),new THREE.MeshBasicMaterial());mesh.position.set(0,1.5,z);mesh.updateMatrixWorld(true);meshes.set(id,mesh);labels.set(id,element());}
const shapes=Object.create(PrimitiveEditor.prototype);Object.assign(shapes,{editor:{overviewCamera:camera,primitives:{meshes},capture:{},sequence:{undoStack:[],redoStack:[]}},overlay:element(),gizmo:{},controlRoot:{},labels,selected:'far'});
const update=z=>{camera.position.set(0,1.6,z);camera.lookAt(0,1.6,0);camera.updateMatrixWorld(true);shapes.sceneVisibility(true,800,400);actors.render(camera,800,400);orderSceneLabels([...actors.visibleLabels,...shapes.visibleLabels]);};
const rank=id=>Number(labels.get(id).style.zIndex),actorRank=()=>Number(actors.entries[0].tag.style.zIndex);
update(10);assert.ok(rank('near')>actorRank()&&actorRank()>rank('far'),'Shapes and actors must share depth order even with a far shape selected');
update(-10);assert.ok(rank('far')>actorRank()&&actorRank()>rank('near'),'Orbiting reverses the label and attached-toolbar order');
actors.render(camera,800,400,false);assert.deepEqual(actors.visibleLabels,[]);assert.equal(shapes.overlay.hidden,false,'Hiding actor labels must not hide shape controls');
shapes.sceneVisibility(false,0,400);assert.deepEqual(shapes.visibleLabels,[]);assert.equal(shapes.overlay.hidden,true);
console.log('PASS: actor and shape labels share inspection-camera depth order, reverse on orbit, and independently hide in camera-only/label-toggle modes.');
