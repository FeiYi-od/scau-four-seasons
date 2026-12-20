// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {gzipSync} from 'node:zlib'
import {createResources} from '../src/app/resources'
import {exactStream} from '../src/app/byteStream'
import {type ContactAlternative,type Decode} from '../src/app/contactTransport'

const fp=(a:Uint8Array)=>({bytes:a.length,sha256:createHash('sha256').update(a).digest('hex')})
const copy=(a:Uint8Array)=>Uint8Array.from(a).buffer
const data=Uint8Array.from({length:512},(_,i)=>i%251),source=gzipSync(data),wire=Uint8Array.of(13,4,68,81,90)
const original='test/sample.gz',alt='test/compact.gz'
const files={[original]:fp(source),[alt]:fp(wire)}
const entry:ContactAlternative={path:alt,source:files[original].sha256,expanded:270,raw:fp(data)}
const transfers={[original]:entry}
const restore:Decode=async payload=>{assert.deepEqual(new Uint8Array(payload),wire);return copy(data)}

test('alternative / one logical read, one transfer, one verified completion',async()=>{
  const requests:string[]=[],completed:string[]=[]
  const r=createResources(files,{transfers,decodeTransfer:restore,request:async url=>{
    requests.push(String(url))
    return new Response(copy(wire))
  },complete:path=>completed.push(path)})
  const a=r.read(original),b=r.read(original)
  assert.equal(a,b)
  assert.deepEqual(new Uint8Array(await b),data)
  assert.deepEqual(requests,['./'+alt])
  assert.deepEqual(completed,[original])
  assert.equal(r.metrics.alternate,1)
  assert.equal(r.metrics.avoidedBytes,source.length-wire.length)
  assert.equal(r.metrics.compressedInUse,0)
  assert.equal(r.metrics.readBytes,wire.length)
  assert.equal(r.metrics.decodedBytes,data.length)
  assert.equal(r.metrics.retries,0)
})

test('alternative / corrupt archive, truncation, overrun, no Worker or wrong restored digest fall back before original retry',async()=>{
  for(const cause of ['tampered','short','long','missing','worker','raw','size']){
    const urls:string[]=[]
    let calls=0,base=0
    const r=createResources(files,{transfers,decodeTransfer:async payload=>{
      calls++
      if(cause==='worker')throw Error('unavailable')
      if(cause==='size')return copy(data.subarray(3))
      if(cause==='raw')return copy(data.slice().reverse())
      return restore(payload,entry,new AbortController().signal)
    },request:async (url,init)=>{
      urls.push(String(url))
      if(url==='./'+alt){
        if(cause==='missing')return new Response(null,{status:404})
        if(cause==='long')return new Response(Uint8Array.of(...wire,0))
        if(cause==='short')return new Response(wire.subarray(1))
        return new Response(cause==='tampered'?wire.slice().reverse():wire)
      }
      if(!base++){
        assert.equal(init?.cache,'default')
        return new Response(null,{status:503})
      }
      assert.equal(init?.cache,'reload')
      return new Response(copy(source))
    }})
    assert.deepEqual(new Uint8Array(await r.read(original)),data,cause)
    assert.deepEqual(urls,['./'+alt,'./'+original,'./'+original])
    assert.equal(calls,['worker','size','raw'].includes(cause)?1:0)
    assert.equal(r.metrics.alternateFallbacks,1)
    assert.equal(r.metrics.alternate,0)
    assert.equal(r.metrics.retries,1)
    assert.equal(r.metrics.failed,0)
    assert.equal(r.metrics.compressedInUse,0)
    assert.equal(r.metrics.avoidedBytes,0)
  }
})

test('alternative / opt-out, offline, mismatched bindings and invalid budgets use only original bytes',async()=>{
  for(const change of [{source:'1'.repeat(64)},{path:'../untrusted'},{expanded:33554433},{expanded:4.2},
    {raw:{...entry.raw,bytes:0}},{raw:{...entry.raw,sha256:'0'.repeat(16)}}]){
    const r=createResources(files,{transfers:{[original]:{...entry,...change}},decodeTransfer:restore,
      request:async url=>{assert.equal(url,'./'+original);return new Response(copy(source))}})
    assert.deepEqual(new Uint8Array(await r.read(original)),data)
    assert.equal(r.metrics.alternateFallbacks,0)
  }
  for(const packed of [undefined,{[original]:source.toString('base64')}]){
    const r=createResources(files,{packed,transfers,decodeTransfer:packed?restore:undefined,request:async url=>{
      assert.equal(packed,undefined)
      assert.equal(url,'./'+original)
      return new Response(copy(source))
    }})
    assert.deepEqual(new Uint8Array(await r.read(original)),data)
    assert.equal(r.metrics.attempts,1)
  }
})

test('alternative / cancellation of the last reader stops work without a fallback',async()=>{
  let started!:()=>void,aborts=0
  const began=new Promise<void>(ok=>{started=ok})
  const requests:string[]=[]
  const r=createResources(files,{transfers,request:async url=>{
    requests.push(String(url))
    return new Response(wire)
  },decodeTransfer:(_,__,signal)=>new Promise((_,reject)=>{
    started()
    signal.addEventListener('abort',()=>{aborts++;reject(signal.reason)},{once:true})
  })})
  const l=new AbortController(),b=new AbortController()
  const a=r.read(original,l.signal),c=r.read(original,b.signal)
  await began
  l.abort()
  await assert.rejects(a,{name:'AbortError'})
  assert.equal(aborts,0)
  b.abort()
  await assert.rejects(c,{name:'AbortError'})
  await new Promise(res=>setImmediate(res))
  assert.equal(aborts,1)
  assert.deepEqual(requests,['./'+alt])
  assert.equal(r.metrics.compressedInUse,0)
  assert.equal(r.metrics.alternateFallbacks,0)
  assert.equal(r.metrics.active,0)
  assert.equal(r.metrics.cancelled,1)
})

test('alternative / stream rejects impossible or inconsistent allocations',async()=>{
  const flow=()=>new Blob([wire]).stream()
  assert.deepEqual(await exactStream(flow(),wire.length),wire)
  for(const len of [0,.9,Infinity,33554433,wire.length+1,wire.length-1])
    await assert.rejects(exactStream(flow(),len))
})
