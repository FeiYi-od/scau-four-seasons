// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {gzipSync} from 'node:zlib'
import * as T from 'three'
import {RegionIndex,RegionQueue} from '../src/app/regions'
import {WorkQueue} from '../src/app/work'
import {ResourceError,createResources} from '../src/app/resources'
import {checkLayout,decodeFragment,regionBounds,type Fragment} from '../src/view/pageGeometry'

const path='test/fragment.gz',data=gzipSync('load-once')
const files={[path]:{bytes:data.byteLength,sha256:createHash('sha256').update(data).digest('hex')}}
const ok=()=>new Response(Uint8Array.from(data))

test('resources / cancelling a single client never abandons a shared request or a required load',async()=>{
  const requests:AbortSignal[]=[]
  const r=createResources(files,{request:async(_,options)=>{
    requests.push(options!.signal!)
    return ok()
  }})
  const a=new AbortController(),b=new AbortController()
  const optional=r.read(path,a.signal)
  const second=r.read(path,b.signal)
  a.abort()
  await assert.rejects(optional,{name:'AbortError'})
  assert.equal(new TextDecoder().decode(await second),'load-once')
  const c=new AbortController(),background=r.read(path,c.signal)
  const required=r.read(path)
  c.abort()
  await assert.rejects(background,{name:'AbortError'})
  await required
  assert.deepEqual(requests.map(s=>s.aborted),[false,false])
  assert.equal(r.metrics.joined,2)
  assert.equal(r.metrics.completed,2)
  assert.equal(r.metrics.verifiedBytes,2*data.byteLength)
  assert.equal(r.metrics.active,0)
  assert.equal(r.metrics.compressedInUse,0)
})

test('resources / final abort allows immediate reacquisition without stale cleanup, retry or false alarm',async()=>{
  let gone=0
  const stop=new AbortController()
  const r=createResources(files,{request:async(_,options)=>{
    if(gone)return ok()
    return new Promise<Response>((_,reject)=>options!.signal!.addEventListener('abort',()=>{gone++;reject(Error('cancelled'))}))
  }})
  const old=r.read(path,stop.signal)
  stop.abort()
  const fresh=r.read(path)
  await assert.rejects(old,{name:'AbortError'})
  assert.equal(r.read(path),fresh)
  await fresh
  assert.equal(r.metrics.cancelled,1)
  assert.equal(r.metrics.attempts,2)
  assert.equal(r.metrics.retries+r.metrics.failed+r.metrics.active,0)
  await assert.rejects(r.read(path,stop.signal),{name:'AbortError'})
  assert.equal(r.metrics.attempts,2)
})

test('resources / classify absent content separately from transport failure and never fetch a missing inline asset',async()=>{
  for(const status of [404,410,503]){
    const r=createResources(files,{request:async()=>new Response(null,{status})})
    await assert.rejects(r.read(path),e=>e instanceof ResourceError&&e.permanent===(status!==503)&&e.path===path)
    assert.equal(r.metrics.attempts,2)
    assert.equal(r.metrics.failed,1)
    assert.match(r.metrics.lastFailure!.message,new RegExp('HTTP '+status))
  }
  const offline=createResources(files,{packed:{},request:()=>{throw Error('no network')}})
  await assert.rejects(offline.read(path),e=>e instanceof ResourceError&&e.permanent)
  assert.equal(offline.metrics.attempts,1)
})

test('regions / a second plan cancels stale work, retains overlapping jobs and ignores late arrivals',async()=>{
  const started:string[]=[],published:string[]=[],failed:string[]=[]
  const done=new Map<string,()=>void>()
  const queue=new RegionQueue<string>(2,async(key,signal)=>{
    started.push(key)
    await new Promise<void>(resolve=>done.set(key,resolve))
    signal.throwIfAborted()
    if(key==='missing')throw Error()
    published.push(key)
  },k=>failed.push(k))
  queue.replace(['obsolete','overlap','unneeded'])
  await Promise.resolve()
  const gone=queue.drain(new Set(['obsolete','unneeded']))
  queue.replace(['overlap','current','current','missing'])
  await gone
  assert.deepEqual(started,['obsolete','overlap','current'])
  done.get('obsolete')!();done.get('overlap')!()
  await queue.drain(new Set(['overlap']))
  done.get('current')!();done.get('missing')!()
  await queue.drain()
  assert.deepEqual(published,['overlap','current'])
  assert.deepEqual(failed,['missing'])
  assert.deepEqual(queue.metrics,{parallel:2,active:0,pending:0,peakActive:2,started:4,cancelled:1,completed:2,failed:1})
  queue.replace(['intermediate']);queue.replace([])
  await queue.drain()
  assert(!started.includes('intermediate'))
})

test('regions / a broad phase with negative cells, stacked entries, long crossings and a distant second view agrees with brute force',()=>{
  const items=Array.from({length:20000},(_,id)=>{
    const x=(id%200-100)*32,y=id%7*9,z=(Math.floor(id/200)-50)*32
    return {id,box:new T.Box3(new T.Vector3(x,y,z),new T.Vector3(x+(id%13?14:880),y+7,z+11))}
  })
  const index=new RegionIndex(items)
  for(const step of [0,1,18,300,-999]){
    const eye=new T.Vector3(-1701+step,9,-802),aim=new T.Vector3(1502,45+step,301)
    const expected=items.filter(item=>[eye,aim].some(p=>item.box.intersectsBox(new T.Box3(p.clone().addScalar(-150),p.clone().addScalar(150)))))
    const near=index.near(eye,aim,150)
    assert.deepEqual(new Set(near),new Set(expected))
    assert(near.length<items.length/20)
  }
  assert.deepEqual(new RegionIndex([]).near(new T.Vector3(),new T.Vector3(),10),[])
})

test('regions / a shared work slice can stop a decoder before publication',async()=>{
  let now=0,calls=0
  const end=new AbortController()
  const scheduler=new WorkQueue(3,async()=>{end.abort()},()=>now)
  function* work(){for(let i=0;i<20;i++){calls++;now++;yield}return true}
  await assert.rejects(scheduler.run(work(),end.signal),{name:'AbortError'})
  assert.equal(calls,3)
  assert.equal(await scheduler.run(work()),true)
  assert.equal(scheduler.metrics.queued,0)
  assert(scheduler.metrics.yields>=7)
})

test('regions / transposed signed deltas, material, UVs and bounding volumes survive slicing exactly',async()=>{
  const n=9173,at=27,bytes=new Uint8Array(at+22*n)
  const expected=new Int16Array(n*9)
  for(let i=0;i<n;i++){
    for(let j=0;j<9;j++){
      const v=((i*13+j*31)%510)-255,base=at+2*n*j+i
      bytes[base]=v&255;bytes[base+n]=v>>8
      expected[i*9+j]=v+(j<3?0:expected[i*9+j%3])
    }
    for(let k=0;k<4;k++)bytes[at+(18+k)*n+i]=11+k
  }
  const first:Fragment=[1,0,0,0,.001,2],second:Fragment=[n,0,0,0,.001,0]
  checkLayout([first,second],bytes.length,n+1,3)
  assert.throws(()=>checkLayout([second],bytes.length,n+1,3),/size/)
  assert.throws(()=>checkLayout([first,second],bytes.length,n+1,2),/fragment/)
  assert.throws(()=>checkLayout([first,second],bytes.length-1,n+1,3),/range/)
  const q=new WorkQueue(1),out=await q.run(decodeFragment(bytes,at,second))
  assert.deepEqual(out.position,expected)
  assert.deepEqual([...out.ink.slice(-12)],[11,12,13,14,11,12,13,14,11,12,13,14])
  bytes[18]=215;bytes[19]=164;bytes[20]=47
  const uv=await q.run(decodeFragment(bytes,0,first))
  assert.equal(uv.at,at)
  assert.equal(uv.ink[0],Math.fround((215*16+10)/4095))
  assert.equal(uv.ink[1],Math.fround(1-(4*256+47)/4095))
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.BufferAttribute(expected,3))
  g.computeBoundingBox();g.computeBoundingSphere()
  const {box,sphere}=await q.run(regionBounds(out.position))
  assert.deepEqual(box,g.boundingBox)
  assert.deepEqual(sphere,g.boundingSphere)
})

test('regions / a failed transfer cancels the slow sibling fetch even after the queue drains',async()=>{
  let aborted=0,failed=0
  const queue=new RegionQueue<string>(2,async(key,signal)=>{
    await Promise.all([new Promise<void>((_,reject)=>{
      signal.addEventListener('abort',()=>{aborted++;reject(signal.reason)},{once:true})
    }),Promise.reject(new ResourceError('unavailable',key,true,404))])
  },(key,err)=>{
    assert(err instanceof ResourceError&&err.path===key)
    failed++
  })
  queue.replace(['edge'])
  await queue.drain()
  queue.replace([])
  assert.equal(failed,1)
  assert.equal(aborted,1)
  assert.equal(queue.metrics.failed,1)
  assert.equal(queue.metrics.cancelled,0)
})
