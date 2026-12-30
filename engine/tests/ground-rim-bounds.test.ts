// SPDX-License-Identifier: MIT
import {streamCanvas} from './fixtures/streamCanvas'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {test} from 'node:test'
import {gunzipSync} from 'node:zlib'
import * as T from 'three'
import {SpatialPages} from '../src/adapters/mapGeometryPages'
import {compile} from '../src/content/compiler'
import {GroundEdges,type RimBounds} from '../src/content/groundEdges'
import {loadSources} from '../src/content/load'
import {surfaceFor,unpack,type Page} from '../src/content/surface'
import type {World} from '../src/kernel/world'
import {encloseRims} from '../src/view/grounds/groundRims'
import {terrainReach} from '../src/view/lighting/rangeFog'
import {Sky} from '../src/view/sky'
import {StreetLights} from '../src/view/lighting/street'
import {Precipitation} from '../src/view/precipitation'

const def=compile(loadSources('campus'),'campus'),atlas=def.atlas!,surface=surfaceFor(def)!
const pages=new SpatialPages(atlas,'.'),layer=surface.layers!.relief!,plan=layer.spec.groundEdges
assert(plan&&!Array.isArray(plan)&&plan.rims?.length)
const table=plan
// The optional entry tape follows the relief bytes in the envelope.
const {header,data}=unpack<{pages:number[][]}>(gunzipSync(readFileSync('public/'+layer.file.path)))
const contacts=header.pages.reduce((size,page)=>size+18*page[3],0)
assert.equal(data.byteLength,contacts+layer.spec.bytes)
const tail=data.subarray(-table.bytes)
const mount=(rimBounds?:RimBounds[])=>new GroundEdges({...table,rimBounds},atlas.pages,tail)
const key='6e41ed219c9175e2',ref=pages.locate({page:key,chunk:7,sourceFace:1})
const sourceBox=([,,,,x,y,z,X,Y,Z]:Page)=>new T.Box3(new T.Vector3(x,y,z),new T.Vector3(X,Y,Z))

// Reconstruct the expected sparse bounds independently from the verified
// WSP packets. Also permits checking the reader with a pre-bounds archive.
const expected:RimBounds[]=[]
for(const row of atlas.pages){
  const page=row[11]
  if(!layer.groundEdges?.rims?.reserve(page))continue
  const blocks=pages.blocks(pages.locate({page,chunk:0,sourceFace:0}))
  const box=new T.Box3()
  for(const {chunk,part:[,x,y,z,q]} of blocks){
    const records=layer.groundEdges.rims.get(page,chunk)
    if(!records)continue
    for(const [,,,v] of records[6])for(let i=0;i<v.length;i+=3)
      box.expandByPoint(new T.Vector3(x+v[i]*q,y+v[i+1]*q,z+v[i+2]*q))
  }
  assert(!box.isEmpty())
  if(sourceBox(row).containsBox(box))continue
  const mm=(v:number)=>Math.round(v*1e6)/1000
  const [a,b,c]=box.min.toArray().map(t=>Math.floor(mm(t)))
  const [d,e,f]=box.max.toArray().map(t=>Math.ceil(mm(t)))
  expected.push([page,a,b,c,d,e,f])
}
expected.sort(([a],[b])=>a<b?-1:1)
const bounds=expected.find(row=>row[0]===key)!

test('Ground rims / only outward-rounded overflow is added to existing page boxes',()=>{
  if(table.rimBounds!==undefined)assert.deepEqual(table.rimBounds,expected)
  assert.equal(bounds[2],655)
  assert.equal(bounds[3],-205300)
  const legacy=mount(),active=mount(expected)
  const box=sourceBox(ref.bounds)
  box.max.y+=10 // Existing structure/stock extensions are never lost.
  const before=box.clone()
  assert.deepEqual(encloseRims(box,legacy.rimBounds?.get(key)),before)
  assert.equal(legacy.rimBounds,undefined)
  encloseRims(box,active.rimBounds!.get(key))
  assert(box.containsBox(before))
  assert.equal(box.min.z,-205.3)
  assert.equal(active.reserve(key),legacy.reserve(key))
  assert.throws(()=>mount([bounds,bounds]),/duplicate rim bounds/)
  for(const [i,bad]of [[0,'0000000000000000'],[1,.1],[1,99999999],[3,-99999999]] as const){
    const row=bounds.slice() as RimBounds
    ;(row as (string|number)[])[i]=bad
    assert.throws(()=>mount([row]),/rim bounds/i)
  }
})

test('Ground rims / neighbour landing, distant L1 visibility, eviction and cold return',async t=>{
  const path='campus/pages/'+key+'.gz'
  const packet=Buffer.concat(pages.ranges(ref).map(r=>readFileSync('public/'+r.file).subarray(r.offset,r.offset+r.bytes)))
  const manifest={schema:1,player:'player',maps:{campus:{}},files:{[path]:{bytes:ref.bytes,sha256:key}}}
  let reads=0
  // Exercise the real stream, decoder, frustum and reservation policy.
  // The only image surface needed without a GPU is the forest leaf mask.
  const env={window:{},location:{search:'?gateFit=0&sitePlanting=0&fixtureShadows=0',hash:''},
    __GLB__:false,__SPATIAL__:true,scheduler:{yield:()=>new Promise<void>(resolve=>setImmediate(resolve))},
    document:{getElementById:(id:string)=>id==='wushan-build'?{textContent:JSON.stringify(manifest)}:undefined,
      createElement:streamCanvas},
    fetch:async (url:string)=>{assert.equal(url,'./'+path);reads++;return new Response(new Uint8Array(packet))}}
  for(const [name,value]of Object.entries(env)){
    const old=Object.getOwnPropertyDescriptor(globalThis,name)
    Object.defineProperty(globalThis,name,{value,configurable:true})
    t.after(()=>{if(old)Object.defineProperty(globalThis,name,old);else Reflect.deleteProperty(globalThis,name)})
  }
  const {Landscape}=await import('../src/view/campus')
  const original=layer.groundEdges
  if(!original?.rimBounds)layer.groundEdges=mount(expected)
  t.after(()=>{layer.groundEdges=original})
  const scene=new T.Scene(),sky=new Sky(scene,true),weather=new Precipitation(scene,{zones:[]} as unknown as World,true)
  const land=new Landscape({...atlas,pages:[ref.bounds]},surface,scene,[],sky,true,true,weather,new T.Texture(),
    new StreetLights(scene,true,true),[])
  const name='campus.'+ref.bounds.slice(0,3).join('.')+'.'+pages.blocks(ref)[7].fragment
  const eye=new T.PerspectiveCamera(50,1,.1,146),frame=()=>land.update(eye,[0,0,0],0,false)
  const x=-1066.28,z=-347.6
  assert(ref.bounds[6]-z>terrainReach(true,true)+9)
  assert.equal(land.preloadLanding([x,1,-220]),undefined)
  const landing=land.preloadLanding([x,1,-218])
  assert(landing)
  await landing.settled
  assert.equal(landing.state,'ready')
  await land.prepareArrival([x,1,-218],new AbortController().signal)
  assert.equal(reads,1)
  const far=()=>{eye.position.set(x,1.8,z);eye.lookAt(x,.73,-205.22);eye.updateMatrixWorld();frame()}
  far()
  assert.equal(scene.getObjectByName(name)?.visible,true)
  eye.position.set(500,1,600);eye.updateMatrixWorld()
  for(let n=0;n<140;n++)frame()
  assert.equal(land.metrics.loaded,1)
  for(let n=0;n<21;n++)frame()
  assert.equal(land.metrics.stream.evictions,1)
  assert.equal(land.metrics.stream.residentBytes,0)
  assert(!scene.getObjectByName(name))
  far()
  await land.settle()
  frame()
  assert.equal(scene.getObjectByName(name)?.visible,true)
  assert.equal(reads,2)
  assert.deepEqual(land.metrics.errors,[])
})
