// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {gzipSync} from 'node:zlib'
import {createResources} from '../src/app/resources'
import {siteInflate} from '../src/app/siteInflate'

test('Only verified data reaches the optional decompressor. Unavailable workers retain normal gzip and single flight',async()=>{
  const path='models/building.glb.gz',data=gzipSync('asset')
  const files={[path]:{bytes:data.length,sha256:createHash('sha256').update(data).digest('hex')}}
  let attempts=0
  const inflateSite=async(key:string,blob:Blob)=>{
    attempts++
    assert.equal(key,path)
    assert.deepEqual(Buffer.from(await blob.arrayBuffer()),data)
    return undefined
  }
  const r=createResources(files,{packed:{[path]:data.toString('base64')},inflateSite})
  const a=r.read(path)
  assert.equal(a,r.read(path))
  assert.equal(new TextDecoder().decode(await a),'asset')
  const damaged=Buffer.from(data)
  damaged[5]^=1
  const bad=createResources(files,{packed:{[path]:damaged.toString('base64')},inflateSite})
  await assert.rejects(bad.read(path),/资源校验失败/)
  assert.equal(attempts,1)
})

test('Streamed buildings terminate the worker and revoke its URL on success, cancellation or blocked posting',async()=>{
  const original=Object.getOwnPropertyDescriptor(globalThis,'Worker')
  const urls:string[]=[]
  const blob=new Blob([new Uint8Array(1048576)]),result=new ArrayBuffer(32)
  let alive=0,mode:'ok'|'blocked'|'pending'='ok'
  class FakeWorker{
    onmessage?:(event:{data:ArrayBuffer})=>void
    constructor(url:string){urls.push(url);alive++}
    postMessage(data:Blob){
      assert.equal(data,blob)
      if(mode==='blocked')throw Error('Worker blocked')
      if(mode==='ok')queueMicrotask(()=>this.onmessage?.({data:result}))
    }
    terminate(){alive--}
  }
  Object.defineProperty(globalThis,'Worker',{value:FakeWorker,configurable:true})
  try{
    const a=new AbortController()
    assert.equal(siteInflate(new Blob(['tiny']),a.signal),undefined)
    assert.equal(await siteInflate(blob,a.signal),result)
    mode='blocked'
    assert.equal(await siteInflate(blob,a.signal),undefined)
    mode='pending'
    const late=siteInflate(blob,a.signal)!
    a.abort()
    await assert.rejects(late,{name:'AbortError'})
    assert.equal(alive,0)
    assert.equal(urls.length,3)
    for(const url of urls)await assert.rejects(fetch(url))
  }finally{
    if(original)Object.defineProperty(globalThis,'Worker',original)
    else Reflect.deleteProperty(globalThis,'Worker')
  }
})
