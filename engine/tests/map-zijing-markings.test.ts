// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {gunzipSync} from 'node:zlib'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import type {WorldDef} from '../src/content/schema'
import {registerModel,modelHit} from '../src/view/modelSource'
import {Partitions} from '../src/view/partitions'
import {joinRoadMarkings} from '../src/view/grounds/roadMarkings'
import book from '../src/view/grounds/roadMarkings.json'

const models=Object.fromEntries(Object.entries(book.assets).map(([name,sha256])=>
  [name,{path:'models/'+name+'.glb.gz',sha256}]))
const def={models} as WorldDef
const white='taishan-eastapproach.1a1392819d8ecaa7fd37'
const yellow='taishan-eastapproach.bcbde500b4f13a1904ed'

async function mount(asset:string){
  const src=readFileSync('public/'+models[asset].path)
  assert.equal(createHash('sha256').update(src).digest('hex'),models[asset].sha256)
  const loader=new GLTFLoader().register(()=>({name:'no_browser_images',loadTexture:async()=>new T.Texture()}))
  const glb=await loader.parseAsync(Uint8Array.from(gunzipSync(src)).buffer,'')
  registerModel(asset,glb,false)
  const root=glb.scene
  root.position.fromArray(asset==='zijingspan'?[433,0,482]:[670,0,481])
  // Only these three original primitives are needed for the regional draw.
  const parts=book.parts.filter(p=>p.asset===asset)
  for(const o of root.children.slice())if(!parts.some(p=>p.node===o.name))root.remove(o)
  root.updateMatrixWorld(true)
  return root
}

function probe(group:T.Object3D,x:number,z:number){
  const ray=new T.Raycaster(new T.Vector3(x,4,z),new T.Vector3(0,-1,0),0,2)
  return ray.intersectObject(group).map(h=>{
    const ref=modelHit(def,h.object as T.Mesh,{face:h.face!,faceIndex:h.faceIndex})!.glb
    return {id:ref.sourceId,level:ref.level,face:ref.face,y:h.point.y}
  })
}

function stripe(group:T.Object3D,x:number,z:number,id:string){
  const hits=probe(group,x,z)
  assert.equal(hits.length,1,'paint layers at '+x+','+z+': '+JSON.stringify(hits))
  assert.equal(hits[0].id,id)
  return hits[0]
}

test('Zijing / real paint windows, deliberate gaps and original source addresses survive streaming',async()=>{
  const west=await mount('zijingspan'),east=await mount('eastapproach')
  const group=new T.Group()
  group.add(west,east)
  const before=book.parts.map(p=>(group.getObjectByName(p.node) as T.Mesh).geometry)
  // The two assembled GLBs, before the client fit: both yellow pairs end
  // too soon. Five short white blocks occupy the path of the southern line.
  assert.equal(probe(group,309.4,483.807).length,0)
  assert.equal(probe(group,556.42,480.845).length,0)
  assert.equal(probe(group,559.37,481.36).length,0)
  const old=stripe(group,556.42,481.159,'Paint.White')
  const wrong={...models,eastapproach:{...models.eastapproach,sha256:'other'}}
  assert.equal(joinRoadMarkings(west,'zijingspan',models.zijingspan.sha256,wrong),0)
  assert.equal(joinRoadMarkings(east,'eastapproach','other',models),0)
  for(const [root,key]of [[east,'eastapproach'],[west,'zijingspan']] as const){
    assert.equal(joinRoadMarkings(root,key,models[key].sha256,models),root===west?2:1)
    assert.equal(joinRoadMarkings(root,key,models[key].sha256,models),0)
  }
  for(const [i,p] of book.parts.entries()){
    const o=group.getObjectByName(p.node) as T.Mesh
    assert.deepEqual(o.geometry.index!.array,before[i].index!.array)
    assert.equal(o.userData.keepSurface,true)
    for(const [v,x,y,z] of p.moves){
      const old=before[i].getAttribute('position')
      assert.deepEqual([old.getX(v),old.getY(v),old.getZ(v)].map(n=>Math.round(n*1e6)),[x,y,z])
    }
  }
  group.updateMatrixWorld(true)
  const mid=(x:number)=>483.97322-(x-307)*.011971
  for(const x of [307.002,308.77,310.848,311.372,312.45]){
    for(const d of [-3.264,3.264])stripe(group,x,mid(x)+d,'Paint.White')
  }
  for(const x of [304.605,307.5,308.395,311.1,555.5])
    assert.equal(probe(group,x,mid(x)+(x>310?3.264:0)).length,0)
  for(const x of [308.405,309.65,311.147,311.153]){
    for(const d of [-.1385,.1385])stripe(group,x,mid(x)+d,'Paint.Amber')
    assert.equal(probe(group,x,mid(x)).length,0)
  }
  for(const [x,z] of [[555.73,481.332],[556.42,481.325],[557.18,481.323],
    [557.88,481.326],[558.61,481.337],[559.38,481.357],[560.25,481.381],
    [561.22,481.413],[562.27,481.45]]){
    stripe(group,x,z,x<559?'Paint.White':white)
    stripe(group,x,z-.20,x<559?'Paint.Amber':yellow)
    stripe(group,x,z-.48,x<559?'Paint.Amber':yellow)
    assert.equal(probe(group,x,z-.34).length,0)
  }
  // The edge lines, and both sides of the yellow pair, meet the adjacent
  // source in XYZ. Width checks reject fills that conceal either gutter.
  for(const [z,width,from,to] of [[477.3506,.150,'Paint.Amber',white],[480.8664,.120,'Paint.Amber',yellow],
    [481.1464,.120,'Paint.Amber',yellow],[484.6,.150,'Paint.White',white]] as const){
    for(const d of [-1,1]){
      const u=z+d*(width/2-.001)
      const a=stripe(group,558.999,u,from),b=stripe(group,559.001,u,to)
      assert(Math.abs(a.y-b.y)<.0003)
      for(const x of [558.999,559.001])assert.equal(probe(group,x,u+d*.002).length,0)
    }
  }
  const partitions=new Partitions(true,true)
  partitions.add(group)
  const camera=new T.PerspectiveCamera(53,1.6,.05,250)
  for(const h of [3,16,60,115,16,3]){
    for(const x of [309,558]){
      camera.position.set(x,h+3,484)
      camera.lookAt(x,3,x===309?484:481)
      camera.updateMatrixWorld()
      partitions.update(camera)
      if(x===309){
        assert.equal(stripe(group,309.3,483.81,'Paint.Amber').level,'overlay')
        stripe(group,311.65,483.78,'Paint.Amber')
      }else{
        const moved=stripe(group,556.42,481.325,'Paint.White')
        assert.equal(moved.face,old.face)
        assert.equal(moved.level,'detail')
        assert.equal(stripe(group,556.42,480.845,'Paint.Amber').level,'overlay')
        stripe(group,559.38,481.357,white)
        stripe(group,559.1,481.15,yellow)
      }
    }
  }
})
