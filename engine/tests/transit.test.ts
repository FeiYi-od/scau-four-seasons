// SPDX-License-Identifier: MIT
import test from 'node:test'
import assert from 'node:assert/strict'
import type {Position} from '../src/kernel/protocol'
import {FlightClock,FlightPath,visibleSpan} from '../src/view/flightPath'
import {plateHeader} from '../src/view/flightPlate'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'

const origin:Position={p:[-1120.6,-2.86,-412.66],yaw:3.12,pitch:0}
const dest:Position={p:[787.7,14.26,537.8],yaw:-3.11,pitch:-.2}
const close=(a:number,b:number,epsilon=1e-5)=>assert.ok(Math.abs(a-b)<epsilon,a+' vs '+b)
test('aerial / metres, smooth yaw across north and bounded zoom on portrait, phone and desktop',()=>{
  const box=[-1600,-1152,1600,832]
  for(const aspect of [.53,1,16/9,2.15,3.2]){
    const path=new FlightPath(origin,dest,aspect)
    assert.ok(path.duration<3.8&&path.duration>2.5)
    let previous=0,peak=0
    for(let k=0;k<=250;k++){
      const {progress,yaw,p,span}=path.sample(k/250)
      assert.ok(progress>=previous&&progress<=1)
      assert.ok(yaw>3.11&&yaw<3.2)
      previous=progress
      if(k===0||k===250){
        const i=k===0?origin:dest
        for(const [axis,x]of i.p.entries())close(p[axis],x)
        close(span,path.span)
      }
      const s=visibleSpan(span,p,yaw,aspect,box)
      peak=Math.max(peak,s)
      for(const i of [-1,1])for(const j of [-1,1]){
        const [x,,z]=p,c=Math.cos(yaw),l=Math.sin(yaw)
        const a=x+.5*s*(i*aspect*c-j*l),b=z-.5*s*(i*aspect*l+j*c)
        assert.ok(a>box[0]+79&&a<box[2]-79&&b>box[1]+79&&b<box[3]-79)
      }
    }
    assert.ok(peak>4*path.span)
  }
  const local=new FlightPath(origin,origin,1)
  assert.ok(Number.isFinite(local.sample(.5).progress))
  close(local.sample(.5).span,local.span)
})
test('aerial / asynchronous landing and early skip submit exactly one physical move',()=>{
  for(const hz of [10,30,60,90,120])for(const skip of [0,.2,1.2,2.5,7]){
    const t=new FlightClock(new FlightPath(origin,dest,1.5))
    let sent=0,ended=0
    for(let i=0;i<10*hz;i++){
      if(i>=skip*hz)t.skip=true
      const step=t.advance(1/hz,i>=7*hz)
      if(step.submit)sent++
      if(i<7*hz)assert.ok(!step.end)
      if(i>hz&&i<7*hz)close(step.high,1)
      if(step.end){ended++;break}
    }
    assert.equal(sent,1);assert.equal(ended,1)
  }
})
test('aerial / the map bundle is a signed colour/depth pair and invalid lengths are rejected',()=>{
  const card=JSON.parse(readFileSync('content/authoring/overflight.json','utf8'))
  const atlas=JSON.parse(readFileSync('content/campus/atlas.json','utf8'))
  const data=readFileSync('public/campus/overflight.bin.gz')
  assert.equal(card.sha256,createHash('sha256').update(data).digest('hex'))
  assert.equal(card.geometry,atlas.geometry.sha256)
  const raw=new Uint8Array(gunzipSync(data)).buffer
  const h=plateHeader(raw)
  assert.deepEqual(h.box,card.box)
  assert.equal(h.width,card.width);assert.equal(h.height,card.height)
  assert.equal(new DataView(raw).getUint32(h.split),0x89504e47)
  assert.throws(()=>plateHeader(raw.slice(0,-3)))
  new DataView(raw).setUint32(0,0xffffffff,true)
  assert.throws(()=>plateHeader(raw))
})

test('aerial / every endpoint sector has independent checksums, metres and spatial ownership',async()=>{
  const {nearestSector}=await import('../src/view/flightPlate')
  const catalog=JSON.parse(readFileSync('content/authoring/flight-regions.json','utf8'))
  const card=JSON.parse(readFileSync('content/authoring/overflight.json','utf8'))
  assert.deepEqual(catalog.source.models,card.models)
  assert.deepEqual(catalog.source.layers,card.layers)
  const names=new Set<string>(),files=new Set<string>()
  for(const tile of catalog.tiles){
    assert.ok(!files.has(tile.file))
    files.add(tile.file)
    for(const id of tile.places){
      assert.ok(!names.has(id),id)
      names.add(id)
    }
    const data=readFileSync('public/campus/flight/'+tile.file)
    assert.equal(createHash('sha256').update(data).digest('hex'),tile.sha256)
    const detail=plateHeader(new Uint8Array(gunzipSync(data)).buffer)
    assert.equal(detail.step,4)
    assert.deepEqual(detail.box,tile.box)
    const [x,z,X,Z]=detail.box
    assert.equal(detail.width,(X-x)*catalog.source.scale)
    assert.equal(detail.height,(Z-z)*catalog.source.scale)
  }
  assert.ok(names.has('campus.xy.fan')&&names.has('district.qilin37.entry'))
  assert.notEqual(nearestSector(catalog.tiles,origin.p),nearestSector(catalog.tiles,dest.p))
  assert.equal(nearestSector(catalog.tiles,[1700,0,1200]),undefined)
})

test('aerial / the scale crest and middle ground track have enough time for inspection',()=>{
  const path=new FlightPath(origin,dest,16/9),c=new FlightClock(path)
  assert.ok(c.sum>5&&c.sum<6.5)
  let max=0
  for(let i=1;i<=240;i++)max=Math.max(max,(path.sample(i/240).progress-path.sample((i-1)/240).progress)*240/path.duration)
  assert.ok(max<.92,'Peak horizontal travel per second '+max)
})
