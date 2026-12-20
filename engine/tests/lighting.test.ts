// SPDX-License-Identifier: MIT
import test from 'node:test'
import assert from 'node:assert/strict'
import {Cover} from '../src/content/cover'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {volumes} from '../scripts/lighting/bake'
import {Imprint} from '../scripts/lighting/imprint'
import {checkImprint,side,block,heightScale,texels} from '../src/view/lighting/imprint'
import {Transport} from '../scripts/lighting/transport'
import {checkLightPage,lightCells,type Grid,type LightPage} from '../src/view/lighting/field'
import {Indirect} from '../src/view/lighting/indirect'
import type {Vec} from '../src/content/schema'

const grid:Grid={min:[0,0,0],size:[33,16,25],pitch:[1,.5,1]}
const words=lightCells(grid)*2
const page=(x:number):LightPage=>({...grid,url:x+'.gz',min:[x,0,0]})
const eye=(x:number)=>({x,z:9})
function slab(t:Transport,h:number,reverse=false){
  const a:Vec=[-1,h,-1],b:Vec=[34,h,-1],c:Vec=[34,h,26],d:Vec=[-1,h,26]
  if(reverse){t.surface(a,c,b);t.surface(d,c,a)}
  else{t.surface(a,b,c);t.surface(a,c,d)}
}
test('a horizontal opaque slab attenuates diffuse sky and stops light from the floor above',()=>{
  const t=new Transport(grid)
  slab(t,4)
  t.emit(16,6.7,12,1.1)
  const f=t.resolve()
  const sky=(y:number)=>f[(16+33*(12+25*y))*2]
  const lamps=(y:number)=>f[(16+33*(12+25*y))*2+1]
  assert.equal(f.length,words)
  assert.equal(sky(12),252)
  assert.equal(sky(6),0)
  assert.equal(lamps(5),0)
  assert(lamps(12)>lamps(10)&&lamps(10)>0)
  assert.equal(lamps(14),0)
  const other=new Transport(grid);slab(other,4,true)
  other.emit(16,6.7,12,1.1)
  assert.deepEqual(other.resolve(),f)
})
test('vertical panels voxelize on either axis, clipping faces outside the volume',()=>{
  const t=new Transport(grid)
  t.surface([10,0,-2],[10,5,-2],[10,5,14])
  t.surface([15,0,18],[23,5,18],[23,0,18])
  t.surface([3,10,1],[7,10,2],[17,10,10])
  assert(t.solid[10+33*(1+25*6)])
  assert(t.solid[22+33*(18+25*3)])
  assert(!t.solid[11+33*(1+25*6)])
})
test('oversize, invalid and truncated volumes fail before upload',()=>{
  assert.throws(()=>checkLightPage(grid,words-1))
  assert.throws(()=>checkLightPage({...grid,pitch:[1,0,1]},words))
  assert.throws(()=>checkLightPage({...grid,min:[1,NaN,1]},words))
  assert.throws(()=>checkLightPage({...grid,size:[256,256,256]},2*256**3))
  assert.throws(()=>checkLightPage({...grid,size:[300,3,3]},5400))
})
test('the survey selects bounded disjoint light volumes independently of navigation',()=>{
  const cover=new Cover(gunzipSync(readFileSync('public/campus/cover.bin.gz')))
  const groups=volumes(cover)
  assert.equal(groups.length,2)
  for(const g of groups)checkLightPage(g,lightCells(g)*2)
  assert(!groups.some(({min,size,pitch})=>min[0]<=149&&min[0]+size[0]*pitch[0]>149))
})
test('delayed transport cannot light the wrong destination, and releases its 3D texture on exit',async()=>{
  const loads=new Map<string,(b:ArrayBuffer)=>void>()
  const t=new Indirect([page(0),page(500)],async path=>new Promise(resolve=>loads.set(path,resolve)))
  t.update(eye(-180))
  assert.equal(loads.size,0)
  t.update(eye(0));t.update(eye(500))
  loads.get('500.gz')!(new ArrayBuffer(words))
  await t.settle()
  t.update(eye(500))
  assert.equal(t.metrics.weight,1)
  const map=t.uniforms.roomLight.value!
  assert.deepEqual([map.image.width,map.image.height,map.image.depth],[33,25,16])
  loads.get('0.gz')!(new ArrayBuffer(words))
  await new Promise(resolve=>setImmediate(resolve))
  assert.equal(t.metrics.source,'500.gz')
  let releases=0
  map.addEventListener('dispose',()=>releases++)
  t.update(eye(-200));t.update(eye(-202))
  assert.equal(releases,1)
  assert.deepEqual(t.metrics,{source:undefined,pending:false,weight:0,bytes:0,contact:0})
})
test('a broken optional volume is finite and leaves the ordinary light model intact',async()=>{
  let calls=0,errors=0
  const t=new Indirect([page(0)],async()=>{calls++;return new ArrayBuffer(1)},()=>{errors++;return true})
  t.update(eye(0));await t.settle()
  t.update(eye(-160))
  for(let i=0;i<240;i++)t.update(eye(0))
  await t.settle()
  assert.equal(calls,1);assert.equal(errors,1)
  assert.equal(t.uniforms.roomLight.value,null)
  assert.equal(t.metrics.weight,0)
})

function receivers(){
  // Two levels spanning a tile boundary, no live simulation required.
  return new Imprint(grid,{count:2,inspect(id:string){
    const y=id.endsWith('.1')?4:0
    return {id,source:'lab',vertices:[0,y,0,15,y,0,15,y,9]}
  }})
}
test('a desk shades its own floor across tiles without affecting the next storey or ceiling',()=>{
  const t=receivers()
  assert.equal(t.resolve(),undefined)
  t.add([6,.75,2],[10,.75,2],[10,.75,5])
  t.add([6,.75,2],[10,.75,5],[6,.75,5])
  t.add([12,0,1],[12,1,1],[12,0,4])
  const {out,layout:{size:[nx,,nz],width}}=t.resolve()!
  function sample(x:number,y:number,z:number){
    const index=2*(Math.floor(x/block)+nx*(Math.floor(z/block)+nz*Math.round(y*heightScale)))
    const slot=out[index]|out[index+1]<<8
    if(!slot)return 0
    const w=width/side
    return out[(Math.floor(slot/w)*side+1+Math.floor(z%block*texels))*width+slot%w*side+1+Math.floor(x%block*texels)]
  }
  assert(sample(8,0,3)>115)
  assert.equal(sample(8,0,3),sample(7.99,0,3))
  assert(sample(12,0,2)>0)
  assert.equal(sample(8,4,3),0)
  assert.equal(sample(8,3.8,3),0)
  assert.equal(sample(1,0,1),0)
})
test('a malformed or missing optional contact map keeps the checked sky volume usable',async()=>{
  const g=page(0)
  const contact=g.contact={size:[2,3,2] as Vec,width:side,height:2*side,url:'broken.gz'}
  assert.throws(()=>checkImprint({...contact,height:4097},4097*side))
  const damage:string[]=[]
  const t=new Indirect([g],async url=>new ArrayBuffer(url===g.url?words:1),url=>!!damage.push(url))
  t.update(eye(0));await t.settle();t.update(eye(0))
  assert.deepEqual(damage,['broken.gz'])
  assert.equal(t.metrics.weight,1)
  assert.equal(t.metrics.contact,0)
})
test('contact data arrives after skylight and cannot be reused across two spatial clusters',async()=>{
  const a=page(0),b=page(500)
  const bytes=2*side*side
  a.contact={size:[3,4,3],width:side,height:side*2,url:'fixtures.gz'}
  let end!:(bytes:ArrayBuffer)=>void
  const delayed=new Promise<ArrayBuffer>(resolve=>end=resolve)
  const t=new Indirect([a,b],async path=>path==='fixtures.gz'?delayed:new ArrayBuffer(words))
  t.update(eye(0))
  await new Promise(resolve=>setImmediate(resolve))
  assert.equal(t.metrics.source,a.url)
  t.update(eye(500));end(new ArrayBuffer(bytes));await t.settle();t.update(eye(500))
  assert.equal(t.metrics.source,b.url)
  assert.equal(t.metrics.contact,0)
  t.update(eye(0));await t.settle();t.update(eye(0))
  assert.equal(t.metrics.contact,bytes)
  assert.equal(t.uniforms.stampWeight.value,1)
  t.update(eye(-100))
  assert.equal(t.metrics.contact,0)
  assert.equal(t.uniforms.stampWeight.value,0)
})
