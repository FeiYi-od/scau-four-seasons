// SPDX-License-Identifier: MIT
const assert=require('node:assert/strict')
const {simulationChannel}=require('./simulationChannel.js')
const original=Object.fromEntries(['Worker','performance','setTimeout','clearTimeout','console'].map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]))
let now=0,source,seen=0
const queue=new Set(),states=[]
class LocalWorker{
 constructor(){source=this}
 postMessage(message){this.last=message}
 reply(){this.onmessage({data:{...this.last,pending:0}})}
 terminate(){this.closed=true}
}
function step(elapsed){
 const call=queue.values().next().value
 assert(call)
 queue.delete(call)
 now+=elapsed
 call()
}
try{
 globalThis.Worker=LocalWorker
 globalThis.setTimeout=f=>{queue.add(f);return f}
 globalThis.clearTimeout=f=>queue.delete(f)
 globalThis.performance={now:()=>now}
 globalThis.console={...console,warn(){}}
 const channel=simulationChannel({enabled:true,onFrame(){seen++},onThread:t=>states.push(t)})
 assert(channel.start({}))
 // Shader compilation may block the browser while a worker reply is already queued.
 step(26000)
 assert(!source.closed)
 source.reply()
 assert.equal(seen,1)
 assert.equal(states.at(-1),'worker')
 channel.advance(1)
 step(12500)
 assert(!source.closed)
 source.reply()
 assert.equal(seen,2)
 channel.advance(1)
 const stale=source.last
 channel.stop()
 source.onmessage({data:stale})
 assert.equal(seen,2)
 assert.equal(queue.size,0)
 assert(channel.start({}));source.reply();channel.advance(1)
 for(let i=0;i<7;i++)step(1000)
 assert(!source.closed)
 step(1000)
 assert(source.closed);assert.equal(states.at(-1),'recovering')
 channel.dispose()
}finally{
 for(const [k,d] of Object.entries(original)){
  if(d)Object.defineProperty(globalThis,k,d)
  else delete globalThis[k]
 }
}
