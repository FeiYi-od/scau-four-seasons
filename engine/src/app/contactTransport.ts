// SPDX-License-Identifier: MIT
// Build-time code only. A map or an author pack can never provide worker
// source. Both the gzip sent over HTTP and its restored bytes have digests.
import type {Fingerprint} from './resources'
export type ContactAlternative={
  path:string;source:string;expanded:number;raw:Fingerprint
}
export type ContactTransfer=Record<string,ContactAlternative>
export type Decode=(data:ArrayBuffer,entry:ContactAlternative,signal:AbortSignal)=>Promise<ArrayBuffer>
const within=(bytes:number,mb:number)=>Number.isSafeInteger(bytes)&&bytes>0&&bytes<=mb*1048576
export function eligible(original:Fingerprint,entry:ContactAlternative,wire?:Fingerprint){
  return !!(wire&&entry?.raw&&within(wire.bytes,8)&&wire.bytes<original.bytes&&
    within(entry.expanded,32)&&within(entry.raw.bytes,32)&&entry.source===original.sha256&&
    [entry.source,wire.sha256,entry.raw.sha256].every(value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value)))
}

declare const __CONTACT_DECODER__:string
export const decodeTransfer:Decode|undefined=typeof __CONTACT_DECODER__==='string'&&__CONTACT_DECODER__&&
  typeof Worker!=='undefined'&&typeof DecompressionStream!=='undefined'&&typeof URL.createObjectURL==='function'?
  (bytes,entry,signal)=>new Promise<ArrayBuffer>((resolve,reject)=>{
    signal.throwIfAborted()
    const url=URL.createObjectURL(new Blob([__CONTACT_DECODER__],{type:'text/javascript'}))
    let worker:Worker|undefined
    const stop=()=>{
      clearTimeout(timer)
      signal.removeEventListener('abort',abort)
      worker?.terminate()
      URL.revokeObjectURL(url)
    }
    const abort=()=>{stop();reject(signal.reason)}
    const fail=()=>{stop();reject(Error('Contact transport unavailable'))}
    const timer=setTimeout(fail,8000)
    signal.addEventListener('abort',abort,{once:true})
    try{
      worker=new Worker(url,{name:'wushan-contact'})
      worker.onerror=event=>{event.preventDefault();fail()}
      worker.onmessageerror=fail
      worker.onmessage=event=>{
        const raw=event.data?.raw
        if(!event.data?.ok||!(raw instanceof ArrayBuffer)||raw.byteLength!==entry.raw.bytes)return fail()
        stop()
        resolve(raw)
      }
      worker.postMessage({bytes,expanded:entry.expanded,size:entry.raw.bytes},[bytes])
    }catch{fail()}
  }):undefined
