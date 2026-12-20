// SPDX-License-Identifier: MIT
import * as T from 'three'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {regionSources,type ModelRegion,type PlacedModel} from '../src/content/modelRegions'
import {SiteStream,RenderMask,type RegionalSource} from '../src/view/siteStream'
import type {SiteCut} from '../src/content/siteCuts'
import type {WorldDef} from '../src/content/schema'

const sha256='a'.repeat(64)
function block(page:string):SiteCut['render'][number]{
  return {page,chunk:0,fragment:0,faces:3,drop:[[1,1]],lower:[]}
}
function item(asset:string,x:number):PlacedModel{
  const source={site:'at.'+asset,asset,sha256,grid:[],render:[block(asset)],physical:[]}
  const model={asset,site:source.site,entity:'site.'+asset,sha256,bounds:[x,-10,x+10,10]} as ModelRegion
  const def={models:{[asset]:{bytes:1000,sha256}},entities:[{id:model.entity,p:[0,0,0],view:{kind:'model',asset}}]}
  return regionSources(def as unknown as WorldDef,[source],[model])[0]
}
function shell(){
  const position=new T.BufferAttribute(Int16Array.from({length:27},(_,i)=>i),3)
  return {mesh:new T.Mesh(new T.BufferGeometry().setAttribute('position',position)),position}
}
const turn=()=>new Promise<void>(resolve=>queueMicrotask(resolve))
test('Only single-owner fixed sites can be deferred, and only with matching signatures',()=>{
  const {source,owner,...r}=item('lab',0)
  const d={models:{lab:{bytes:119,sha256}},entities:[owner]} as unknown as WorldDef
  assert.equal(regionSources(d,[source],[r])[0].bytes,119)
  for(const change of [{asset:'other'},{entity:'x'},{site:'x'},{sha256:'f'.repeat(64)},
    {bounds:[3,1,2,2]},{bounds:[NaN,0,1,2]},{bounds:[0,0,0,1e8]}]){
    assert.throws(()=>regionSources(d,[source],[{...r,...change} as ModelRegion]))
  }
  assert.throws(()=>regionSources(d,[source,source],[r,r]))
  assert.throws(()=>regionSources({...d,entities:[owner,owner]},[source],[r]))
  assert.throws(()=>regionSources({...d,entities:[{...owner,body:{mode:'dynamic'}}]} as WorldDef,[source],[r]))
  assert.throws(()=>regionSources(d,[],[r]))
})
test('Hide and restore source faces and their drape children losslessly, including quantized corners',()=>{
  const a=Int16Array.from({length:63},(_,i)=>-29999+i*891)
  const v=new T.BufferAttribute(a.slice(),3),mask=new RenderMask(v,block('lab'),new Uint32Array([1,2]))
  assert.equal(mask.count,3)
  for(let i=0;i<3;i++){
    mask.set(true);mask.set(true)
    assert.equal(mask.bytes,36)
    for(const k of [1,3,4])for(const j of [3,6]){
      assert.deepEqual(v.array.slice(k*9+j,k*9+j+3),a.slice(k*9,k*9+3))
    }
    for(const k of [0,2,5,6])assert.deepEqual(v.array.slice(k*9,(k+1)*9),a.slice(k*9,(k+1)*9))
    mask.set(false);mask.set(false)
    assert.equal(mask.bytes,0)
    assert.deepEqual(v.array,a)
  }
  assert.equal(v.version,6)
  assert.throws(()=>new RenderMask(v,block('lab')))
  assert.throws(()=>new RenderMask(v,block('lab'),new Uint32Array([1,3])))
})
test('Keep the source during prepare, exchange once, evict geometry once and permit reentry',async()=>{
  const scene=new T.Scene(),page=shell(),original=page.position.array.slice()
  let prepared!:()=>void,evicted=0,frames=0,changes=0
  const asset=item('lab',0)
  const source={entries:[asset],load:async()=>{
    const root=new T.Group(),geometry=new T.BoxGeometry(),m=new T.MeshBasicMaterial()
    geometry.addEventListener('dispose',()=>{evicted++})
    root.add(new T.Mesh(geometry,m),new T.Mesh(geometry,m))
    return root
  }}
  const stage=new SiteStream(source,scene,async()=>{
    await new Promise<void>(r=>{prepared=r})
    return ()=>{frames++}
  },false,()=>changes++)
  stage.attach('lab',[page])
  assert.throws(()=>stage.attach('lab',[page]))
  assert.equal(stage.retains('lab',0),true)
  stage.focus(-78,0);await turn()
  assert.equal(stage.waiting,1)
  assert.equal(scene.children.length,0)
  assert.deepEqual(page.position.array,original)
  prepared();await stage.settle()
  assert.equal(scene.children.length,1)
  assert.notDeepEqual(page.position.array,original)
  assert.equal(stage.metrics.maskBytes,12)
  const camera=new T.PerspectiveCamera()
  camera.position.set(-116,0,0)
  stage.update(camera)
  assert.equal(frames,1)
  stage.focus(-117,0)
  assert.equal(scene.children.length,0)
  assert.equal(evicted,1)
  assert.equal(stage.metrics.maskBytes,0)
  assert.deepEqual(page.position.array,original)
  stage.detach('lab')
  stage.focus(0,0);await turn()
  prepared();await stage.settle()
  const next=shell()
  stage.attach('lab',[next])
  assert.notDeepEqual(next.position.array,original)
  stage.focus(300,0)
  assert.deepEqual(next.position.array,original)
  assert.equal(stage.metrics.loads,2)
  assert.equal(stage.metrics.peakSourceBytes,1000)
  assert.equal(stage.metrics.residentSourceBytes,0)
  assert.equal(stage.metrics.evicted,2)
  assert.equal(changes,4)
})
test('Slow parses that resolve after cancellation never cover a neighbouring site',async()=>{
  const scene=new T.Scene(),page=shell(),original=page.position.array.slice()
  let late!:(model:T.Group)=>void,signal!:AbortSignal,disposed=0
  const events:string[]=[],a=item('a',0),b=item('b',400)
  const source:RegionalSource={entries:[a,b],load:async(key,token)=>{
    events.push(key)
    if(key==='b')return new T.Group()
    signal=token
    return new Promise<T.Group>(resolve=>{late=resolve})
  }}
  const stage=new SiteStream(source,scene,async()=>()=>{},true,()=>{})
  stage.attach('a',[page]);stage.focus(-55,0)
  assert.equal(stage.waiting,0)
  stage.focus(-54,0);stage.focus(405,0)
  assert.equal(signal.aborted,true)
  const mesh=new T.Mesh()
  mesh.geometry.addEventListener('dispose',()=>disposed++)
  late(new T.Group().add(mesh))
  await stage.settle()
  assert.deepEqual(events,['a','b'])
  assert.deepEqual(stage.metrics.ready,['b'])
  assert.equal(stage.metrics.cancelled,1)
  assert.equal(disposed,1)
  assert.deepEqual(page.position.array,original)
  assert.equal(scene.children.length,1)
})
test('Failing nearest model leaves original intact and does not block another region',async()=>{
  const page=shell(),original=page.position.array.slice(),events:string[]=[]
  const source={entries:[item('b',44),item('a',1)],load:async(key:string)=>{
    events.push(key)
    if(key==='a')throw Object.assign(Error('unavailable'),{permanent:true})
    return new T.Group()
  }}
  const stage=new SiteStream(source,new T.Scene(),async()=>()=>{},false,()=>{})
  stage.attach('a',[page]);stage.focus(0,0);await stage.settle()
  stage.focus(0,0);await stage.settle()
  assert.deepEqual(events,['a','b'])
  assert.equal(stage.metrics.failed,1)
  assert.equal(stage.metrics.masked,0)
  assert.deepEqual(page.position.array,original)
  assert.deepEqual(stage.metrics.ready,['b'])
})

test('Streamed opaque textures never enter shared shadow samplers or replace visible colour',async()=>{
  const map=new T.Texture(),mask=new T.Texture(),wall=new T.MeshStandardMaterial({map,alphaMap:mask})
  const mesh=new T.Mesh(new T.BoxGeometry(),wall),group=new T.Group().add(mesh)
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(),light=new T.OrthographicCamera()
  const renderer={} as T.WebGLRenderer
  let freed=0
  for(const t of [map,mask])t.addEventListener('dispose',()=>{freed++})
  const source={entries:[item('wall',0)],load:async()=>group}
  const stream=new SiteStream(source,scene,async()=>()=>{},true,()=>{})
  stream.focus(0,0);await stream.settle()
  for(const shadow of [new T.MeshDepthMaterial(),new T.MeshDistanceMaterial()]){
    // The shadow renderer copies both samplers even for solid opaque walls.
    shadow.map=wall.map;shadow.alphaMap=wall.alphaMap
    mesh.onBeforeShadow(renderer,scene,camera,light,mesh.geometry,shadow,group)
    assert.equal(shadow.map,null)
    assert.equal(shadow.alphaMap,null)
    assert.equal(wall.map,map)
    assert.equal(wall.alphaMap,mask)
  }
  assert.equal(freed,0)
  stream.focus(500,0)
  assert.equal(freed,2)
  assert.equal(scene.children.length,0)
})

test('A streamed batch keeps authored shadow callbacks, masks, displacement and custom passes',async()=>{
  const map=new T.Texture(),stencil=new T.Texture(),height=new T.Texture()
  const mesh=new T.Mesh(new T.BoxGeometry(),[new T.MeshStandardMaterial(),new T.MeshStandardMaterial({map})])
  const root=new T.Group().add(mesh),scene=new T.Scene(),camera=new T.PerspectiveCamera()
  let calls=0
  mesh.onBeforeShadow=function(){assert.equal(this,mesh);calls++}
  const source={entries:[item('mixed',0)],load:async()=>root}
  const stream=new SiteStream(source,scene,async()=>()=>{},false,()=>{})
  stream.focus(0,0);await stream.settle()
  const depth=new T.MeshDepthMaterial({map,alphaMap:stencil,displacementMap:height})
  const draw=()=>{
    mesh.onBeforeShadow({} as T.WebGLRenderer,scene,camera,camera,mesh.geometry,depth,root)
    assert.equal(depth.displacementMap,height)
  }
  for(const flag of [{alphaTest:.3},{alphaHash:true},{alphaToCoverage:true},{}]){
    depth.setValues({alphaTest:0,alphaHash:false,alphaToCoverage:false,...flag})
    if(!Object.keys(flag).length)mesh.customDepthMaterial=depth
    draw()
    assert.equal(depth.map,map)
    assert.equal(depth.alphaMap,stencil)
  }
  mesh.customDepthMaterial=undefined
  draw()
  assert.equal(depth.map,null)
  assert.equal(calls,5)
})
