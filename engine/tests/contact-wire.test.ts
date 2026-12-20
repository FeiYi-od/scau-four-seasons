// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {gzipSync,gunzipSync} from 'node:zlib'
import test from 'node:test'
import {decodeContactWire,encodeContactWire,maxContactWireBytes,contactWireStream,streamContactWire} from '../src/content/contactWire'
import {SurfaceData} from '../src/content/surface'

const pages=(...counts:number[])=>counts.map((n,i)=>[i,0,'patio',n,0,0,3,3])
function fixture(header:object,body:Uint8Array){
  // The exact UTF-8 bytes, whitespace and an unaligned byteOffset matter.
  const json=Buffer.from(JSON.stringify({schema:1,title:'斜坡 🌱',...header},null,2)+'\n')
  const head=Buffer.alloc(5);head.writeUInt32LE(json.length,1)
  return Buffer.concat([head,json,body]).subarray(1)
}
function noise(n:number){
  let x=1234
  const b=Buffer.alloc(n)
  for(let i=0;i<n;i++){x=(Math.imul(x,1664525)+1013904223)>>>0;b[i]=x>>>24}
  return b
}
async function roundtrip(raw:Buffer){
  const copy=Buffer.from(raw)
  const wire=encodeContactWire(raw)
  assert.ok(raw.equals(copy))
  assert.deepEqual(wire,encodeContactWire(raw))
  const filtered=Buffer.concat([Buffer.alloc(3),gunzipSync(gzipSync(wire))]).subarray(3)
  const bytes=decodeContactWire(filtered,raw.length)
  const gzip=gzipSync(wire),copyGzip=Buffer.from(gzip)
  const stream=contactWireStream(gzip)
  const streamed=await streamContactWire(stream,wire.length,raw.length)
  assert.ok(raw.equals(streamed))
  assert.ok(copyGzip.equals(gzip))
  assert.equal(stream.locked,false)
  assert.ok(raw.equals(bytes))
  assert.ok(filtered.equals(wire))
  assert.equal(bytes.byteOffset,0)
  assert.equal(bytes.buffer.byteLength,raw.byteLength)
  return bytes
}
test('contact transport preserves odd grid, tree, bit mask and page bytes across 4K blocks',async()=>{
  const sizes=[1,1,1,4177,8,1,9999]
  const grid={x:0,z:0,width:8,height:4,step:2,tile:32,trees:2}
  const prefix=2*15+2+1+24
  const raw=fixture({...grid,pages:pages(...sizes)},noise(prefix+18*sizes.reduce((n,v)=>n+v)))
  const restored=new SurfaceData(await roundtrip(raw)),old=new SurfaceData(raw)
  assert.deepEqual(restored.grid,old.grid)
  assert.deepEqual(restored.trees,old.trees)
  assert.deepEqual(restored.shape,old.shape)
  await roundtrip(fixture({...grid,pages:[]},noise(prefix)))
})
test('eight-sample history crosses tiny pages and large blocks, signed centimetres wrap exactly',async()=>{
  const sizes=[1,1,2,8201,1]
  const values=[0,1,65535,32767,32768,123,65413,124,65412,0,0]
  const body=Buffer.alloc(18*sizes.reduce((a,b)=>a+b))
  let j=0,off=0
  for(const n of sizes){
    for(let i=0;i<n;i++)for(let k=0;k<9;k++){
      const at=off+2*k*n+i,x=values[(j++>>1)%values.length]
      body[at]=x;body[at+n]=x>>>8
    }
    off+=18*n
  }
  await roundtrip(fixture({pages:pages(...sizes)},body))
})
test('both elevation slabs preserve LE u32 gaps, mesh height planes and empty spans',async()=>{
  const spans=Buffer.alloc(24)
  for(const [i,first] of [1,4096,0x80000123].entries()){
    spans.writeUInt32LE(first,i*8);spans.writeUInt16LE(i+1,i*8+4);spans.writeUInt16LE(333+i,i*8+6)
  }
  const mesh=Buffer.concat([spans,noise(36)])
  for(const both of [false,true]){
    const elevation={schema:1,mesh:[3,6],contact:both?[3,6]:[0,0]}
    await roundtrip(fixture({pages:pages(1),elevation},Buffer.concat([noise(18),mesh,...both?[mesh]:[]])))
  }
})
test('bad counts, streams, oversized requests and unsupported tails fail closed',()=>{
  const raw=fixture({pages:pages(1)},Buffer.alloc(18)),wire=Buffer.from(encodeContactWire(raw))
  const bad=(packet:Uint8Array,n=raw.length)=>assert.throws(()=>decodeContactWire(packet,n),/contact transport/)
  for(const n of [-1,3,NaN,raw.length+1,maxContactWireBytes+1])bad(wire,n)
  for(let i=0;i<wire.length;i++)bad(wire.subarray(0,i))
  bad(Buffer.concat([wire,Buffer.alloc(1)]))
  const lane=32+wire.readUInt32LE(16)
  for(const i of [0,4,8,12,16,20,24,28,32,lane]){
    const p=Buffer.from(wire);p.writeUInt32LE(0xffffffff,i);bad(p)
  }
  for(const token of [0,1,8]){
    const p=Buffer.from(wire);p[lane+4]=token;bad(p)
  }
  const elevation={schema:1,mesh:[0,0],contact:[0,0]}
  const layer=fixture({pages:pages(1),elevation},Buffer.alloc(18))
  const p=Buffer.from(encodeContactWire(layer));p.writeUInt32LE(0xffffffff,32);bad(p,layer.length)
  for(const unsupported of [Buffer.concat([raw,Buffer.alloc(1)]),raw.subarray(0,-1),
    fixture({pages:pages(1000001)},Buffer.alloc(18)),fixture({pages:pages(1),step:0},Buffer.alloc(18))])
    assert.throws(()=>encodeContactWire(unsupported))
})

function chunks(bytes:Uint8Array,stride:number,onCancel?:()=>void){
  let pos=0
  return new ReadableStream<Uint8Array>({
    pull(controller){
      if(pos===bytes.length)return controller.close()
      const next=Math.min(bytes.length,pos+stride)
      controller.enqueue(bytes.subarray(pos,next))
      pos=next
    },
    cancel:onCancel
  })
}
test('one-byte reads and unaligned cuts preserve elevation literals and the last in-place control',async()=>{
  const elevation={schema:1,mesh:[3,40],contact:[1,4]}
  const raw=fixture({pages:pages(1,2,3),elevation},noise(6*18+4*8+44*6))
  const wire=encodeContactWire(raw)
  for(const size of [1,3,27,32,137,wire.length]){
    const stream=chunks(wire,size)
    const result=await streamContactWire(stream,wire.length,raw.length)
    assert.ok(raw.equals(result))
    assert.equal(stream.locked,false)
  }
})
test('stream decoder cancels malformed lanes and refuses trailing, short or corrupt gzip data',async()=>{
  const raw=fixture({pages:pages(3)},Buffer.alloc(54))
  const wire=Buffer.from(encodeContactWire(raw))
  const lane=32+wire.readUInt32LE(16),broken=Buffer.from(wire)
  broken[lane+4]=7
  let stopped=false
  const stream=chunks(broken,1,()=>{stopped=true})
  await assert.rejects(streamContactWire(stream,wire.length,raw.length),/contact transport/)
  assert.ok(stopped&&!stream.locked)
  for(const bad of [wire.subarray(0,-1),Buffer.concat([wire,Buffer.of(1)])]){
    for(const size of [1,bad.length])
      await assert.rejects(streamContactWire(chunks(bad,size),wire.length,raw.length),/contact transport/)
  }
  for(const claimed of [0,wire.length-2,wire.length+2,maxContactWireBytes+1])
    await assert.rejects(streamContactWire(chunks(wire,3),claimed,raw.length),/contact transport/)
  const gzip=gzipSync(wire)
  gzip[gzip.length-8]^=1
  await assert.rejects(streamContactWire(contactWireStream(gzip),wire.length,raw.length))
})
