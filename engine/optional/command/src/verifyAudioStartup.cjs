// SPDX-License-Identifier: MIT
// Node 24. A warm context must not start a voice or load samples by itself.
const assert=require('node:assert/strict');
const {createAudio}=require('./audio.js');
const original=Object.getOwnPropertyDescriptor(globalThis,'AudioContext'),request=globalThis.fetch;
let attempts=0,closed=0,rejected=false;
const inputs=[],devices=[];
class Device{
 constructor(){
  attempts++;
  if(rejected)throw Error('requires gesture');
  this.state='running';this.destination={};this.graphs=0;
  devices.push(this)
 }
 async suspend(){this.state='suspended'}
 async resume(){this.state='running'}
 async close(){this.state='closed';closed++}
 createGain(){this.graphs++;return {gain:{setTargetAtTime(){}},connect(){}}}
 createDynamicsCompressor(){
  return {threshold:{},knee:{},ratio:{},attack:{},release:{},connect(){}}
 }
}
try{
 Object.defineProperty(globalThis,'AudioContext',{configurable:true,value:Device});
 globalThis.fetch=async (url,{signal})=>{inputs.push([url,signal]);return {ok:false}};
 const a=createAudio(),first=devices[0];
 assert.equal(first.state,'suspended');
 assert.equal(first.graphs,0);assert.equal(inputs.length,0);
 a.update({s:{time:1,win:-1}},{});
 a.setMuted(true);a.unlock();
 assert.equal(first.state,'suspended');assert.equal(inputs.length,0);
 a.setMuted(false);a.unlock();
 assert.equal(first.state,'running');assert.equal(attempts,1);
 assert.equal(first.graphs,1);assert.equal(inputs.length,4);
 a.dispose();a.dispose();a.unlock();
 assert.equal(closed,1);assert(inputs.every(([,signal])=>signal.aborted));
 assert.equal(attempts,1);
 rejected=true;
 const b=createAudio();
 assert.equal(attempts,2);assert.equal(devices.length,1);
 rejected=false;b.unlock();
 assert.equal(attempts,3);assert.equal(devices[1].state,'running');
 assert.equal(inputs.length,8);b.dispose();
 const c=createAudio();c.dispose();
 assert.equal(devices[2].graphs,0);
 assert.equal(inputs.length,8);assert.equal(closed,3);
 console.log('PASS suspended startup, muted input, gesture retry, release and re-entry')
}finally{
 globalThis.fetch=request;
 if(original)Object.defineProperty(globalThis,'AudioContext',original);
 else delete globalThis.AudioContext
}
