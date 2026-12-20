// SPDX-License-Identifier: MIT
// Isolated benchmark only. It never changes the application loader.
import {contactWireStream,streamContactWire,decodeContactWire,maxContactWireBytes} from '../../../src/content/contactWire.ts'
const now=()=>performance.now()
const ensure=(ok,message)=>{if(!ok)throw Error(message)}
const sha=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('')

// Only trusted, source-bound lengths are used for allocations. An advertised
// size alone is insufficient: cap the actual stream and cancel on overflow.
async function inflate(packet,length){
  ensure(Number.isSafeInteger(length)&&length>0&&length<=maxContactWireBytes,'size')
  const result=new Uint8Array(length)
  const reader=new Blob([packet]).stream().pipeThrough(new DecompressionStream('gzip')).getReader()
  let pos=0
  try{
    for(;;){
      const {done,value}=await reader.read()
      if(done)break
      ensure(pos+value.length<=length,'overflow')
      result.set(value,pos);pos+=value.length
    }
    ensure(pos===length,'short')
    return result
  }finally{await reader.cancel().catch(()=>{})}
}

async function read(packet,info,mode){
  const wire=mode==='wire'||mode==='stream'
  const start=now(),expected=wire?info.wire:info.source
  ensure(packet.byteLength===expected.bytes&&packet.byteLength<=8*1024*1024,'packet')
  ensure(await sha(packet)===expected.sha256,'archive')
  // 'source' mirrors resources.ts on a SHA-pinned canonical gzip. Keep a
  // separate 'bounded' control for the cheaper preallocated stream reader.
  const checked=now()
  if(mode==='stream'){
    const body=contactWireStream(new Uint8Array(packet))
    const raw=await streamContactWire(body,info.filteredBytes,info.raw.bytes)
    const end=now()
    ensure(await sha(raw)===info.raw.sha256,'restored')
    return {buffer:raw.buffer,ms:{archive:checked-start,stream:end-checked,verify:now()-end}}
  }
  const data=mode==='source'
    ?new Uint8Array(await new Response(new Blob([packet]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())
    :await inflate(packet,wire?info.filteredBytes:info.raw.bytes)
  const inflated=now(),raw=wire?decodeContactWire(data,info.raw.bytes):data
  const restored=now()
  if(wire)ensure(await sha(raw)===info.raw.sha256,'restored')
  return {buffer:raw.buffer,ms:{archive:checked-start,inflate:inflated-checked,restore:restored-inflated,verify:now()-restored}}
}

if(typeof document==='undefined')globalThis.onmessage=async({data})=>{
  try{
    const result=await read(data.packet,data.info,data.mode)
    postMessage(result,[result.buffer])
  }catch(e){postMessage({error:e.message})}
}
function dispatch(worker,packet,info,mode){
  return new Promise((resolve,reject)=>{
    worker.onerror=e=>reject(Error(e.message))
    worker.onmessage=({data})=>data.error?reject(Error(data.error)):resolve(data)
    worker.postMessage({packet,info,mode},[packet])
  })
}

async function recovery(pair,info){
  const broken=pair.wire.slice(0)
  new Uint8Array(broken)[0]^=1
  const tests=[
    ['archive',broken,info],
    ['size',pair.wire,{...info,filteredBytes:maxContactWireBytes+1}],
    ['overflow',pair.wire,{...info,filteredBytes:info.filteredBytes-1}],
    ['short',pair.wire,{...info,filteredBytes:info.filteredBytes+1}],
    ['restored',pair.wire,{...info,raw:{...info.raw,sha256:'0'.repeat(64)}}]
  ]
  for(const [reason,packet,test] of tests){
    for(const mode of ['wire','stream']){
      let failure
      try{await read(packet,test,mode)}catch(e){failure=e.message}
      const expected=mode==='stream'&&['overflow','short','size'].includes(reason)
        ?'Invalid or unsupported contact transport':reason
      ensure(failure===expected,'expected '+expected+' got '+failure)
    }
    const fallback=await read(pair.source,info,'bounded')
    ensure(await sha(fallback.buffer)===info.raw.sha256,'canonical fallback')
  }
  return tests.map(t=>t[0])
}

export async function measure(files,runs,useWorker){
  const fetchFile=async path=>(await fetch(path)).arrayBuffer()
  const pairs=await Promise.all(files.map(async(_,i)=>({
    source:await fetchFile('/source'+i),wire:await fetchFile('/wire'+i)
  })))
  const workers=[],samples=[]
  const modes=['source','bounded','wire','stream',...(useWorker?['worker','streamWorker']:[])]
  try{
    for(let run=0;run<runs;run++)for(const mode of (run%2?[...modes].reverse():modes)){
      // Exclude fetching and fixture setup; include first worker startup,
      // archive SHA in all cases and post-restore SHA for transports.
      const wire=mode!=='source'&&mode!=='bounded',packets=pairs.map(p=>(wire?p.wire:p.source).slice(0))
      const start=now()
      const result=await Promise.all(files.map((info,i)=>{
        if(mode!=='worker'&&mode!=='streamWorker')return read(packets[i],info,mode)
        const j=mode==='worker'?i:i+files.length
        workers[j]??=new Worker(import.meta.url,{type:'module'})
        return dispatch(workers[j],packets[i],info,mode==='worker'?'wire':'stream')
      }))
      samples.push({run,mode,total:now()-start,files:result.map(r=>r.ms)})
      // The canonical path does not do a second hash in the game. Verify it
      // after timing. Also check ownership transfers out of the workers.
      if(mode!=='wire'&&mode!=='stream')for(const [i,r] of result.entries())
        ensure(await sha(r.buffer)===files[i].raw.sha256,'unexpected raw bytes')
    }
  }finally{workers.forEach(w=>w.terminate())}
  return {samples,recovery:await recovery(pairs[0],files[0])}
}
