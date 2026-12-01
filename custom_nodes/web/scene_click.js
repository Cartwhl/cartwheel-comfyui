// Track the whole gesture: an orbit that returns to its start is still a drag.
export class EmptySceneClick {
  constructor(threshold=5) {this.threshold=threshold;this.pending=null;}
  begin(event,selection) {
    this.pending=selection&&event.button===0&&event.isPrimary!==false
      ?{id:event.pointerId,x:event.clientX,y:event.clientY,selection,moved:false}:null;
  }
  move(event) {
    const p=this.pending;if(!p||p.id!==event.pointerId)return;
    const distance=Math.hypot(event.clientX-p.x,event.clientY-p.y);
    if(!Number.isFinite(distance)||distance>this.threshold)p.moved=true;
  }
  end(event) {
    const p=this.pending;if(!p||p.id!==event.pointerId)return null;
    this.move(event);this.pending=null;
    return !p.moved&&event.button===0&&event.isPrimary!==false?p.selection:null;
  }
  interrupt(event) {
    if(this.pending&&(this.pending.id!==event.pointerId||event.button!==0||event.isPrimary===false))this.cancel();
  }
  cancel() {this.pending=null;}
}
