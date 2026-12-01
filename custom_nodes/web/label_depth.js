// All actor and shape labels share one stacking context. Selected controls
// belong to their shape label and inherit its inspection-camera depth order.
export function orderSceneLabels(entries) {
  const ordered=entries.filter(({depth})=>Number.isFinite(depth)&&depth>0).sort((a,b)=>b.depth-a.depth);
  for(const [index,{tag}] of ordered.entries())tag.style.zIndex=String(index+1);
}
