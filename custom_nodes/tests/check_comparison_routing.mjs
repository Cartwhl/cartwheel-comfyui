import assert from 'node:assert/strict';
import {ensureComparisonOutput,routeComparisonCamera} from '../web/comparison_routing.js';
for(const count of [7,8,9,10,11]){
 const names=['control_video','reference_image','source_audio','prompt','duration','ratio','reference_info','secondary_video','use_h3','prepared_references','edited_camera_video'];
 const prepare={type:'CartwheelPrepareVideoReferences',outputs:names.slice(0,count).map(name=>({name,links:[]})),addOutput(name,type){this.outputs.push({name,type,links:[]});}};
 prepare.outputs[0].links=[5,6];
 const compare={type:'CartwheelCompareVideos',inputs:[{name:'enabled',link:4},{name:'camera_video',link:5},{name:'generated_video',link:7}],getInputNode:()=>prepare};
 let calls=0;prepare.connect=(out,node,input)=>{calls++;assert.equal(out,10);assert.equal(input,1);prepare.outputs[0].links=prepare.outputs[0].links.filter(n=>n!==5);prepare.outputs[out].links.push(5);};
 ensureComparisonOutput(prepare);assert.deepEqual(prepare.outputs.map(o=>o.name),names);
 assert.equal(routeComparisonCamera(compare),true);assert.equal(routeComparisonCamera(compare),false);assert.equal(calls,1);
 assert.deepEqual(prepare.outputs[0].links,[6],'Do not redirect legacy model consumers of control_video');
 assert.deepEqual(compare.inputs.map(i=>i.link),[4,5,7],'Do not change enable/generation routing');
 prepare.outputs[10].links=[];prepare.outputs[7].links=[5];assert.equal(routeComparisonCamera(compare),false,'Do not replace an explicit secondary video connection');
}
for(const source of [undefined,{type:'LoadVideo'},{type:'CartwheelCameraPreview'}]){
 const node={type:'CartwheelCompareVideos',inputs:[{name:'camera_video',link:1}],getInputNode:()=>source};assert.equal(routeComparisonCamera(node),false);
}
assert.equal(routeComparisonCamera({type:'SaveVideo'}),false);
assert.equal(routeComparisonCamera({type:'CartwheelCompareVideos',inputs:[{name:'camera_video',link:null}]}),false);
console.log('PASS: saved Prepare schemas upgrade without changing existing slots, legacy comparisons reconnect once, model consumers and custom video sources remain intact.');
