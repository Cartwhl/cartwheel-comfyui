// Shared scene settings remain independent of the selected camera block.
export function sceneSettings(settings, source) {
  return { ...settings, hidden_actors: [...(source.hidden_actors ?? [])], scene_shapes: structuredClone(source.scene_shapes ?? []) };
}

function hiddenShapes(capture, settings) {
  const ids=new Set((settings?.scene_shapes??[]).filter(shape=>shape.visible===false).map(shape=>shape.id));
  return (capture.sceneShapes?.children??[]).filter(mesh=>ids.has(mesh.userData.shapeId));
}

export function withHiddenActors(capture, settings, render, extraHidden = null) {
  const hidden = new Set(settings?.hidden_actors ?? []);
  if (extraHidden !== null) hidden.add(extraHidden);
  const roots = [...capture.actors.filter(actor => hidden.has(actor.number)).map(actor => actor.root),...hiddenShapes(capture,settings)].map(root=>[root,root.visible]);
  try {
    for (const [root] of roots) root.visible = false;
    return render();
  } finally {
    for (const [root, visible] of roots) root.visible = visible;
  }
}

export class ActorVisibility {
  constructor() { this.materials = new Map(); }

  ghost(material) {
    let ghost = this.materials.get(material);
    if (!ghost) { ghost = material.clone(); this.materials.set(material, ghost); }
    ghost.opacity = material.opacity * 0.25;
    // Preserve the source texture's alpha mask while fading surviving texels.
    ghost.alphaTest = material.alphaTest * 0.25;
    ghost.transparent = true;
    ghost.depthWrite = false;
    return ghost;
  }

  renderScene(capture, settings, render) {
    const hidden = new Set(settings?.hidden_actors ?? []), meshes = [];
    try {
      const roots=[...capture.actors.filter(actor=>hidden.has(actor.number)).map(actor=>actor.root),...hiddenShapes(capture,settings)];
      for (const root of roots) root.traverse(object => {
        if (!object.isMesh || !object.material) return;
        meshes.push([object, object.material]);
        object.material = Array.isArray(object.material)
          ? object.material.map(material => this.ghost(material)) : this.ghost(object.material);
      });
      return render();
    } finally {
      for (const [mesh, material] of meshes) mesh.material = material;
    }
  }

  release(source) {
    this.materials.get(source)?.dispose();this.materials.delete(source);
  }

  dispose() {
    for (const material of this.materials.values()) material.dispose();
    this.materials.clear();
  }
}

export class ActorVisibilityMenu {
  constructor(editor) {
    this.editor = editor;
    this.element = document.createElement('details');
    this.element.className = 'cw-toolbar-menu cw-actor-visibility';
    this.element.innerHTML = `<summary aria-label="Scene visibility" title="Scene visibility"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg></summary><div role="group" aria-label="Visible actors and shapes"></div>`;
    this.content = this.element.querySelector('div');
    const toolbar = editor.element.querySelector('.cw-toolbar');
    toolbar.insertBefore(this.element, toolbar.querySelector('.cw-visibility-menu'));
    this.element.addEventListener('toggle', () => {
      if (this.element.open) for (const menu of toolbar.querySelectorAll('.cw-toolbar-menu')) if (menu !== this.element) menu.open = false;
    });
    this.dismiss = event => { if (!this.element.contains(event.target)) this.element.open = false; };
    document.addEventListener('pointerdown', this.dismiss, true);
    this.sync();
  }

  sync() {
    const editor = this.editor, actors = editor.capture?.actors ?? [], shapes=editor.settings.scene_shapes??[];
    const entries=[...actors.map(actor=>({kind:'actor',id:actor.number,name:`Actor ${actor.number}`})),...shapes.map((shape,index)=>({kind:'shape',id:shape.id,name:`Shape ${index+1}`}))];
    const key = JSON.stringify(entries);
    if (this.key !== key) {
      this.key = key;
      this.content.replaceChildren();
      if (!actors.length) this.content.textContent = 'Load motion to show actors.';
      for (const entry of entries) {
        const label = document.createElement('label'), checkbox = document.createElement('input');
        checkbox.type = 'checkbox'; checkbox.dataset[entry.kind] = String(entry.id);
        checkbox.setAttribute('aria-label',entry.name);
        label.append(checkbox, document.createTextNode(entry.name));
        checkbox.onchange = () => {
          if(entry.kind==='shape'){editor.editScene(()=>{const shape=(editor.settings.scene_shapes??[]).find(s=>s.id===entry.id);if(shape)shape.visible=checkbox.checked;});return;}
          editor.editScene(() => {
          const hidden = new Set(editor.settings.hidden_actors ?? []);
          if (checkbox.checked) hidden.delete(entry.id); else hidden.add(entry.id);
          editor.settings.hidden_actors = [...hidden].sort((a, b) => a - b);
        });};
        this.content.append(label);
      }
    }
    const hidden = new Set(editor.settings.hidden_actors ?? []);
    for (const checkbox of this.content.querySelectorAll('input')) {
      checkbox.checked = checkbox.dataset.shape ? shapes.find(s=>s.id===checkbox.dataset.shape)?.visible!==false : !hidden.has(Number(checkbox.dataset.actor));
      checkbox.disabled = !editor.capture || !!editor.renderController;
    }
    this.element.classList.toggle('cw-actors-hidden', actors.some(actor => hidden.has(actor.number))||shapes.some(shape=>shape.visible===false));
  }

  dispose() { document.removeEventListener('pointerdown', this.dismiss, true); }
}
