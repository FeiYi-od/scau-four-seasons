// SPDX-License-Identifier: MIT
import {exactStream} from '../app/byteStream'
import {portableSHA256} from '../app/resources'
import type {Listing,ModCode} from './api'

export type RecordData={id:string,digest:string,version:string,enabled:boolean,data:ArrayBuffer}
export type Library={revision:number,items:RecordData[]}
export const empty=():Library=>({revision:0,items:[]})
export type Store={read:()=>Promise<Library>,commit:(next:Library)=>Promise<void>}

// One small atomic record keeps opt-ins, shared dependencies and bytes in
// lockstep. Never rewrite a newer tab's choice using a stale inventory.
function transaction(key:string,next?:Library){
  return new Promise<Library>((resolve,reject)=>{
    const open=indexedDB.open('wushan.mods.1',1)
    open.onupgradeneeded=()=>open.result.createObjectStore('library')
    let abandoned=false
    open.onerror=open.onblocked=()=>{
      abandoned=true
      reject(Error('无法打开应用存储，请检查浏览器权限'))
    }
    open.onsuccess=()=>{
      const db=open.result
      if(abandoned){db.close();return}
      const tx=db.transaction('library',next?'readwrite':'readonly')
      db.close()
      const records=tx.objectStore('library'),get=records.get(key)
      let value:Library,problem:Error|undefined
      get.onsuccess=()=>{
        value=get.result??empty()
        if(!Number.isSafeInteger(value?.revision)||!Array.isArray(value.items)||
          value.items.some(r=>!r||typeof r.id!=='string'||typeof r.enabled!=='boolean'||!(r.data instanceof ArrayBuffer))||
          new Set(value.items.map(r=>r.id)).size!==value.items.length){
          problem=Error('本机应用记录异常，请检查浏览器存储')
          tx.abort();return
        }
        if(next){
          if(value.revision!==next.revision-1){
            problem=Error('其他窗口已更改应用，请刷新游戏')
            tx.abort();return
          }
          records.put(next,key)
        }
      }
      tx.oncomplete=()=>resolve(value)
      tx.onabort=()=>reject(problem??Error('应用未保存，请检查本机可用空间'))
    }
  })
}
export const localStore=(key:string):Store=>({read:()=>transaction(key),commit:async next=>{await transaction(key,next)}})

export async function download(row:Listing,signal:AbortSignal,update:(size:number)=>void){
  const url=new URL('./'+row.path,location.href)
  if(url.origin!==location.origin||!/^campus\/mod-[a-z0-9-]+\.[a-f0-9]{12}\.gz$/.test(row.path))throw Error('应用地址无效')
  const ctl=new AbortController(),abort=()=>ctl.abort()
  signal.throwIfAborted()
  const timer=setTimeout(abort,45000)
  signal.addEventListener('abort',abort,{once:true})
  try{
    const response=await fetch(url,{signal:ctl.signal,redirect:'error',mode:'same-origin',cache:'no-store'})
    if(!response.ok||!response.body)throw Error()
    let n=0
    const stream=response.body.pipeThrough(new TransformStream<Uint8Array,Uint8Array>({
      transform(chunk,c){n+=chunk.byteLength;update(n);c.enqueue(chunk)}
    }))
    return (await exactStream(stream,row.bytes)).buffer
  }catch{
    throw Error(signal.aborted?'已取消安装':'下载中断，请检查网络后重试')
  }finally{clearTimeout(timer);signal.removeEventListener('abort',abort)}
}

// Only the engine's immutable listing supplies the expected digest. Check
// the complete compressed module again on each restore, before decompression.
export async function verify(row:Listing,data:ArrayBuffer){
  if(!(data instanceof ArrayBuffer)||data.byteLength!==row.bytes)throw Error('应用大小不符，请重新安装')
  const sha=globalThis.crypto?.subtle
    ?Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),n=>n.toString(16).padStart(2,'0')).join('')
    :portableSHA256(data)
  if(row.digest!==sha)throw Error('应用校验失败，请重新安装')
}
export async function decode(row:Listing,data:ArrayBuffer,physics:unknown):Promise<ModCode&{css:string}>{
  await verify(row,data)
  const content=await exactStream(new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip')),row.unpacked)
  const src=URL.createObjectURL(new Blob([content],{type:'text/javascript'}))
  try{
    const mod=(await import(src)).default(physics)
    if(typeof mod?.activate!=='function'||typeof mod.css!=='string')throw Error()
    return mod
  }catch{throw Error('当前浏览器无法打开应用')}
  finally{URL.revokeObjectURL(src)}
}
