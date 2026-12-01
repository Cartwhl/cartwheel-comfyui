import assert from 'node:assert/strict';
import {EmptySceneClick} from '../web/scene_click.js';
const gesture=new EmptySceneClick(),event=(x=0,y=0,extra={})=>({pointerId:1,button:0,isPrimary:true,clientX:x,clientY:y,...extra});
for(const [x,y] of [[0,0],[2,2],[3,4]]){gesture.begin(event(),'shape-1');gesture.move(event(x,y));assert.equal(gesture.end(event(x,y)),'shape-1');}
for(const points of [[[6,0]],[[0,30]],[[20,10],[0,0]]]){gesture.begin(event(),'shape-1');for(const [x,y] of points)gesture.move(event(x,y));assert.equal(gesture.end(event()),null);}
gesture.begin(event(),'shape-1');assert.equal(gesture.end(event(100,0)),null,'Final pointer position must count even with no move event');
for(const extra of [{button:1},{button:2},{isPrimary:false}]){gesture.begin(event(0,0,extra),'shape-1');assert.equal(gesture.end(event()),null);}
for(const extra of [{pointerId:2},{button:2},{isPrimary:false}]){gesture.begin(event(),'shape-1');gesture.interrupt(event(0,0,extra));assert.equal(gesture.end(event()),null);}
gesture.begin(event(),'shape-1');gesture.cancel();assert.equal(gesture.end(event()),null);
gesture.begin(event(),'shape-1');assert.equal(gesture.end(event(0,0,{pointerId:2})),null);assert.equal(gesture.end(event()),'shape-1');
gesture.begin(event(),null);assert.equal(gesture.end(event()),null);
gesture.begin(event(),'shape-1');gesture.move(event(NaN));assert.equal(gesture.end(event()),null);
console.log('PASS: empty-space clicks tolerate small jitter; orbit/pan drags, out-and-back gestures, missed move events, secondary buttons/pointers, cancellation and invalid coordinates never deselect.');
