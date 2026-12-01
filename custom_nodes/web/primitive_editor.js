import {EmptySceneClick} from './scene_click.js';
import * as THREE from './vendor/build/three.module.js';
import {TransformControls} from './vendor/examples/jsm/controls/TransformControls.js';
import {createShape,shapeTransform,SHAPE_TYPES,MAX_SCENE_SHAPES} from './scene_primitives.js';
import {positiveTranslateAxes} from './positive_axes.js';
import {focusInspection} from './scene_focus.js';

const ICONS={translate:'<path d="M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3"/>',
  rotate:'<path d="M19 8a8 8 0 1 0 1 8M19 3v5h-5"/>',
  scale:'<path d="M4 15v5h5M15 4h5v5M4 20l7-7M20 4l-7 7"/>',
  undo:'<path d="M9 4L4 9l5 5M4 9h9a6 6 0 0 1 0 12"/>',
  redo:'<path d="M15 4l5 5-5 5M20 9h-9a6 6 0 0 0 0 12"/>',
  duplicate:'<rect x="8" y="8" width="12" height="12" rx="1"/><path d="M15 8V4H4v11h4"/>',
  delete:'<path d="M4 7h16M9 7V4h6v3M7 7l1 13h8l1-13M10 10v7M14 10v7"/>'};
export class PrimitiveEditor {
  constructor(editor) {
    this.editor=editor;this.selected=null;this.mode='translate';this.labels=new Map();
    this.menu=document.createElement('details');this.menu.className='cw-toolbar-menu cw-add-primitive';
    this.menu.innerHTML='<summary>Add primitive</summary><div></div>';
    for(const [type,name] of Object.entries(SHAPE_TYPES)) {const button=document.createElement('button');button.textContent=name;button.onclick=()=>this.add(type);this.menu.querySelector('div').append(button);}
    const toolbar=editor.element.querySelector('.cw-toolbar');toolbar.insertBefore(this.menu,toolbar.querySelector('.cw-actor-visibility'));
    this.menu.addEventListener('toggle',()=>{if(this.menu.open)for(const menu of toolbar.querySelectorAll('.cw-toolbar-menu'))if(menu!==this.menu)menu.open=false;});
    this.overlay=document.createElement('div');this.overlay.className='cw-shape-overlay';editor.sceneLabels.append(this.overlay);
    this.emptyClick=new EmptySceneClick();
    this.pointerDown=event=>this.pick(event);editor.orbitInput.addEventListener('pointerdown',this.pointerDown,true);
    this.pointerMove=event=>this.emptyClick.move(event);
    this.pointerUp=event=>{
      const action=this.emptyClick.end(event);
      if(this.dragPointerId===event.pointerId)this.finishDrag();
      if(action)queueMicrotask(()=>{
        if(this.gizmo?.dragging||editor.renderController)return;
        if(action.kind==='select')this.select(action.id);
        else if(this.selected===action.id)this.deselect();
      });
    };
    this.cancelClick=event=>{if(event?.pointerId!=null&&this.dragPointerId!=null&&event.pointerId!==this.dragPointerId)return;this.emptyClick.cancel();this.finishDrag();};this.interruptClick=event=>this.emptyClick.interrupt(event);
    window.addEventListener('pointerdown',this.interruptClick,true);window.addEventListener('pointermove',this.pointerMove,true);window.addEventListener('pointerup',this.pointerUp,true);
    window.addEventListener('pointercancel',this.cancelClick,true);window.addEventListener('blur',this.cancelClick);
    editor.orbitInput.addEventListener('lostpointercapture',this.cancelClick);
    this.dismiss=event=>{if(!this.menu.contains(event.target))this.menu.open=false;};document.addEventListener('pointerdown',this.dismiss,true);
    this.sync();
  }
  initialize() {
    const e=this.editor;if(this.gizmo||!e.scene)return;
    this.controlRoot=new THREE.Group();this.controlRoot.name='Shape controls · scene only';e.scene.add(this.controlRoot);
    this.proxy=new THREE.Object3D();this.controlRoot.add(this.proxy);
    this.gizmo=new TransformControls(e.overviewCamera,e.orbitInput);positiveTranslateAxes(this.gizmo);this.gizmo.setSize(1);this.controlRoot.add(this.gizmo.getHelper());
    this.gizmo.addEventListener('dragging-changed',event=>{
      e.sceneInteractionLocked=event.value;e.controls.enabled=!event.value;
      if(event.value){e.setPlaying(false);this.dragBefore=JSON.stringify(e.settings);e.sequence?.sync();}
      else{this.flush();if(this.dragBefore){e.sequence?.record(this.dragBefore);this.dragBefore=null;e.sequence?.sync();}this.sync();e.render();}
    });
    this.gizmo.addEventListener('objectChange',()=>{
      if(!this.gizmo.dragging||e.renderController)return;
      this.pending=shapeTransform(this.proxy);
      if(this.dragFrame===undefined)this.dragFrame=requestAnimationFrame(()=>this.flush());
    });
    this.gizmo.addEventListener('change',()=>{if(!this.syncing&&!this.gizmo.dragging)e.render();});
  }
  flush() {
    if(this.dragFrame!==undefined){cancelAnimationFrame(this.dragFrame);this.dragFrame=undefined;}
    const transform=this.pending;this.pending=null;if(!transform||!this.selected||this.editor.renderController)return;
    this.editor.editScene(()=>{const shape=this.shapes.find(s=>s.id===this.selected);if(shape)Object.assign(shape,transform);},false);
  }
  finishDrag() {
    if(this.endingDrag||!this.gizmo||(!this.gizmo.dragging&&this.dragPointerId==null))return;
    this.endingDrag=true;
    try {
      this.flush();
      this.gizmo.pointerUp({button:0});
      const pointerId=this.dragPointerId;this.dragPointerId=null;
      if(pointerId!=null&&this.editor.orbitInput.hasPointerCapture?.(pointerId))this.editor.orbitInput.releasePointerCapture(pointerId);
      // Public lifecycle methods also remove the transform's move listener.
      this.gizmo.disconnect();this.gizmo.connect(this.editor.orbitInput);
    } finally {
      this.endingDrag=false;this.editor.sceneInteractionLocked=false;
      this.editor.controls.enabled=!this.editor.renderController&&!this.editor.orbitInput.hidden;
    }
  }
  get shapes(){return this.editor.settings.scene_shapes??[];}
  add(type) {
    const e=this.editor;if(!e.capture||e.renderController||this.shapes.length>=MAX_SCENE_SHAPES)return;
    const shape=createShape(type);e.editScene(()=>{e.settings.scene_shapes=[...this.shapes,shape];});this.menu.open=false;this.select(shape.id);
  }
  select(id) {
    if(this.editor.renderController||!this.shapes.some(s=>s.id===id))return;
    this.flush();this.selected=id;this.mode='translate';this.editor.manualPathEditor?.activateKeyboard?.();this.editor.setPlaying(false);this.sync();this.editor.manualPathEditor?.sync();this.editor.render();
  }
  deselect(render=true) {
    if(!this.selected)return;
    this.flush();this.selected=null;this.sync();this.editor.manualPathEditor?.sync();if(render)this.editor.render();
  }
  setMode(mode) {
    if(!['translate','rotate','scale'].includes(mode)||this.editor.renderController)return;
    this.mode=mode;this.sync();this.editor.render();
  }
  duplicate() {
    const e=this.editor,source=this.shapes.find(s=>s.id===this.selected);
    if(!source||e.renderController||this.shapes.length>=MAX_SCENE_SHAPES)return;
    const shape={...structuredClone(source),id:createShape(source.type).id};
    e.editScene(()=>{e.settings.scene_shapes=[...this.shapes,shape];});this.select(shape.id);
  }
  remove() {
    if(!this.selected||this.editor.renderController)return;
    const id=this.selected;this.selected=null;this.editor.editScene(()=>{this.editor.settings.scene_shapes=this.shapes.filter(s=>s.id!==id);});this.editor.manualPathEditor?.sync();
  }
  sync() {
    const e=this.editor,ready=!!e.capture&&!e.renderController;
    this.menu.querySelector('summary').title=`${this.shapes.length} / ${MAX_SCENE_SHAPES} shapes`;
    for(const button of this.menu.querySelectorAll('button'))button.disabled=!ready||this.shapes.length>=MAX_SCENE_SHAPES;
    if(!e.scene)return;
    this.initialize();if(!e.renderController)e.primitives.sync(this.shapes);
    const ids=new Set(this.shapes.map(s=>s.id));
    if(!ids.has(this.selected))this.selected=null;
    for(const [id,label] of this.labels)if(!ids.has(id)){label.remove();this.labels.delete(id);}
    for(const [index,shape] of this.shapes.entries()) {
      let label=this.labels.get(shape.id);
      if(!label){
        label=document.createElement('div');label.className='cw-shape-label';
        const tools=document.createElement('div');tools.className='cw-shape-tools';tools.setAttribute('role','toolbar');tools.setAttribute('aria-label','Shape tools');
        for(const [mode,title] of [['translate','Move'],['rotate','Rotate'],['scale','Resize'],['undo','Undo scene edit'],['redo','Redo scene edit'],['duplicate','Duplicate shape'],['delete','Delete shape']]) {
          const button=document.createElement('button');button.dataset.mode=mode;button.title=title;button.setAttribute('aria-label',title);button.innerHTML=`<svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true">${ICONS[mode]}</svg>`;
          button.onclick=event=>{event.stopPropagation();if(mode==='delete')this.remove();else if(mode==='duplicate')this.duplicate();else if(mode==='undo'||mode==='redo')this.editor.sequence?.restoreHistory(mode==='redo');else this.setMode(mode);};tools.append(button);
        }
        const name=document.createElement('button');name.className='cw-shape-name';name.onclick=()=>this.select(shape.id);label.append(tools,name);this.overlay.append(label);this.labels.set(shape.id,label);
      }
      label.querySelector('.cw-shape-name').textContent=`Shape ${index+1}`;label.querySelector('.cw-shape-tools').hidden=shape.id!==this.selected;
      label.classList.toggle('active',shape.id===this.selected);
      for(const button of label.querySelectorAll('button')){button.disabled=!ready||(button.dataset.mode==='duplicate'&&this.shapes.length>=MAX_SCENE_SHAPES);if(['translate','rotate','scale'].includes(button.dataset.mode))button.setAttribute('aria-pressed',String(button.dataset.mode===this.mode));}
    }
    this.syncHistoryButtons();
    this.syncing=true;
    try {
      const mesh=e.primitives.meshes.get(this.selected);
      if(!mesh||!ready)this.gizmo.detach();
      else {
        if(!this.gizmo.dragging){this.proxy.position.copy(mesh.position);this.proxy.quaternion.copy(mesh.quaternion);this.proxy.scale.copy(mesh.scale);}
        this.gizmo.setMode(this.mode);this.gizmo.setSpace(this.mode==='translate'?'world':'local');
        if(this.gizmo.object!==this.proxy)this.gizmo.attach(this.proxy);
      }
    }finally{this.syncing=false;}
  }
  syncHistoryButtons() {
    const e=this.editor;
    for(const label of this.labels.values())for(const mode of ['undo','redo']) {
      const button=label.querySelector(`[data-mode="${mode}"]`);
      button.disabled=!e.capture||!!e.renderController||!!this.gizmo?.dragging||!e.sequence?.[`${mode}Stack`]?.length;
      button.title=`${mode==='undo'?'Undo':'Redo'} last scene edit · shared with the top toolbar`;
    }
  }
  sceneVisibility(visible,width,height) {
    visible=visible&&!this.editor.renderController;
    this.visibleLabels=[];this.syncHistoryButtons();
    this.overlay.hidden=!visible;this.overlay.style.width=`${width}px`;
    if(!this.gizmo)return;
    this.syncing=true;this.controlRoot.visible=visible&&this.editor.primitives.meshes.has(this.selected);this.gizmo.enabled=this.controlRoot.visible&&!this.editor.renderController;this.syncing=false;
    if(!visible)return;
    const e=this.editor;
    for(const [id,label] of this.labels){
      const mesh=e.primitives.meshes.get(id);if(!mesh){label.hidden=true;continue;}const bounds=new THREE.Box3().setFromObject(mesh),point=bounds.getCenter(new THREE.Vector3());point.y=bounds.max.y+.12;
      const depth=point.clone().sub(e.overviewCamera.position).dot(e.overviewCamera.getWorldDirection(new THREE.Vector3()));point.project(e.overviewCamera);
      label.hidden=depth<=0||![depth,point.x,point.y,point.z].every(Number.isFinite)||point.z< -1||point.z>1||Math.abs(point.x)>1||Math.abs(point.y)>1;
      if(!label.hidden)this.visibleLabels.push({tag:label,depth});
      label.style.left=`${(point.x+1)*width/2}px`;label.style.top=`${(1-point.y)*height/2-20}px`;
    }
  }
  pick(event) {
    this.emptyClick.cancel();
    const e=this.editor;if(event.isPrimary===false||event.button!==0||!e.capture||e.renderController||!this.gizmo||this.gizmo.dragging)return;
    const rect=e.orbitInput.getBoundingClientRect();if(!rect.width||!rect.height)return;
    const pointer={x:(event.clientX-rect.left)/rect.width*2-1,y:-(event.clientY-rect.top)/rect.height*2+1,button:0};
    if(this.selected){this.gizmo.pointerHover(pointer);if(this.gizmo.axis){this.dragPointerId=event.pointerId;e.controls.enabled=false;return;}}
    const ray=new THREE.Raycaster();ray.setFromCamera(pointer,e.overviewCamera);
    const markers=e.manualPathEditor?.root?.visible?[...(e.manualPathEditor.markers?.values()??[])].filter(m=>m.visible):[];
    if(ray.intersectObjects(markers).length){this.deselect();return;}
    const hit=ray.intersectObjects([...e.primitives.meshes.values()])[0];
    if(hit){e.orbitInput.focus({preventScroll:true});this.emptyClick.begin(event,{kind:'select',id:hit.object.userData.shapeId});}
    else if(this.selected)this.emptyClick.begin(event,{kind:'deselect',id:this.selected});
  }
  focusSelected() {
    const mesh=this.editor.primitives.meshes.get(this.selected);if(!mesh)return false;
    const bounds=new THREE.Box3().setFromObject(mesh);focusInspection(this.editor,bounds.getCenter(new THREE.Vector3()).toArray(),Math.max(2,bounds.getSize(new THREE.Vector3()).length()*.8));return true;
  }
  dispose() {
    this.emptyClick.cancel();this.finishDrag();
    window.removeEventListener('pointerdown',this.interruptClick,true);window.removeEventListener('pointermove',this.pointerMove,true);window.removeEventListener('pointerup',this.pointerUp,true);
    window.removeEventListener('pointercancel',this.cancelClick,true);window.removeEventListener('blur',this.cancelClick);
    this.editor.orbitInput.removeEventListener('lostpointercapture',this.cancelClick);
    if(this.dragFrame!==undefined)cancelAnimationFrame(this.dragFrame);
    this.editor.orbitInput.removeEventListener('pointerdown',this.pointerDown,true);document.removeEventListener('pointerdown',this.dismiss,true);
    if(this.gizmo){this.syncing=true;this.gizmo.detach();this.gizmo.dispose();}
    this.controlRoot?.removeFromParent();this.menu.remove();this.overlay.remove();
  }
}
