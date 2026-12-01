import * as THREE from './vendor/build/three.module.js';
import {mergeGeometries} from './vendor/examples/jsm/utils/BufferGeometryUtils.js';

export const SHAPE_TYPES = {cube:'Cube',sphere:'Sphere',cylinder:'Cylinder',cone:'Cone',pyramid:'Pyramid',hemisphere:'Half sphere',torus:'Torus'};
export const MAX_SCENE_SHAPES = 10;
export function createShape(type, id = `shape-${globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2,12)}`}`) {
  if (!Object.hasOwn(SHAPE_TYPES,type)) throw new Error('Choose a supported primitive shape.');
  return {id,type,visible:true,position:[0,0,0],quaternion:[0,0,0,1],scale:[1,1,1]};
}
export function shapeTransform(object) {
  return {position:object.position.toArray().map(v=>THREE.MathUtils.clamp(v,-100000,100000)),
    quaternion:object.quaternion.clone().normalize().toArray(),
    scale:object.scale.toArray().map(v=>THREE.MathUtils.clamp(v,.01,10000))};
}
function geometry(type) {
  switch(type) {
    case 'cube': return new THREE.BoxGeometry(1,1,1);
    case 'sphere': return new THREE.SphereGeometry(.5,32,24);
    case 'cylinder': return new THREE.CylinderGeometry(.5,.5,1,32);
    case 'cone': return new THREE.ConeGeometry(.5,1,32);
    case 'pyramid': return new THREE.ConeGeometry(Math.SQRT1_2,1,4).rotateY(Math.PI/4);
    case 'hemisphere': {
      const dome=new THREE.SphereGeometry(.5,32,16,0,Math.PI*2,0,Math.PI/2);
      const base=new THREE.CircleGeometry(.5,32).rotateX(Math.PI/2);
      const result=mergeGeometries([dome,base]);dome.dispose();base.dispose();return result.center();
    }
    case 'torus': return new THREE.TorusGeometry(.4,.1,16,48);
    default: throw new Error('Choose a supported primitive shape.');
  }
}
export class ScenePrimitives {
  constructor(onRemove=()=>{}) { this.onRemove=onRemove;this.root=new THREE.Group();this.root.name='Scene shapes';this.meshes=new Map(); }
  sync(shapes=[]) {
    const ids=new Set(shapes.map(s=>s.id));
    for(const [id,mesh] of this.meshes) if(!ids.has(id)) {this.remove(mesh);this.meshes.delete(id);}
    for(const [index,shape] of shapes.entries()) {
      let mesh=this.meshes.get(shape.id);
      if(mesh&&mesh.userData.shapeType!==shape.type){this.remove(mesh);this.meshes.delete(shape.id);mesh=null;}
      if(!mesh){mesh=new THREE.Mesh(geometry(shape.type),new THREE.MeshStandardMaterial({color:0x353a40,roughness:.75,metalness:0}));mesh.userData.shapeId=shape.id;mesh.userData.shapeType=shape.type;this.root.add(mesh);this.meshes.set(shape.id,mesh);}
      mesh.name=`Shape ${index+1}`;
      mesh.position.fromArray(shape.position);mesh.quaternion.fromArray(shape.quaternion);mesh.scale.fromArray(shape.scale);
      mesh.updateMatrixWorld(true);
    }
    this.root.updateMatrixWorld(true);
  }
  remove(mesh) {mesh.removeFromParent();mesh.geometry.dispose();this.onRemove(mesh.material);mesh.material.dispose();}
  dispose() {for(const mesh of this.meshes.values())this.remove(mesh);this.meshes.clear();this.root.removeFromParent();}
}
