// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {roadCourses} from '../src/view/grounds/roadCourses'
import plan from '../src/view/grounds/roadCourses.json'
import {gradeFurnishings} from '../src/view/xiyuanWest'
import {gradeParts} from '../src/view/grounds/gradedParts'
import {registerModel} from '../src/view/modelSource'
import {connectStreets} from '../src/view/streetDecks'
import commons from '../src/adapters/commonsDecks.json'
import decks from '../src/adapters/streetDecks.json'
import * as T from 'three'
import {SpatialPages} from '../src/adapters/mapGeometryPages'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {surfaceFor} from '../src/content/surface'
import {FixtureDistance} from '../src/view/fixtureDistance'
import {groundCourses} from '../src/view/grounds/lanes'
import {hasReturns,returnIndex} from '../src/view/grounds/returnCourses'
import {groundProjection} from '../src/adapters/mapGroundProjection'
import {pick} from '../src/view/pick'
import type {View} from '../src/view/scene'

const def=compile(loadSources('campus'),'campus'),surface=surfaceFor(def)!,layer=surface.layers!.relief!
const survey=surface.west!.survey
const edges=layer.groundEdges!,pages=new SpatialPages(def.atlas!,'.')
const west='1f0c41c8578f6e38',east='103c4bcb9e2bdcc1'

function strip(page:string,chunk:number,s=surface){
  const ref=pages.locate({page,chunk,sourceFace:0}),{part,fragment,position,ink}=pages.blocks(ref)[chunk]
  const [n,x,y,z,q]=part
  assert(ink instanceof Uint8Array)
  assert.equal(ref.bounds[0],1)
  const apply=groundProjection(def.atlas!,s,ref.bounds)
  const live=apply(chunk,fragment,part,position.slice(),ink.slice())
  const block=edges.get(page,chunk)!
  const index=returnIndex(s,block,part,live.position,live.ink)!
  assert(index.length>0)
  const full=new T.BufferGeometry()
  full.setAttribute('position',new T.BufferAttribute(live.position,3))
  full.setAttribute('ink',new T.BufferAttribute(live.ink,4,true))
  const mesh=new T.Mesh(full,new T.MeshBasicMaterial({side:T.DoubleSide}))
  mesh.name='campus.1.'+ref.x+'.'+ref.z+'.'+fragment
  mesh.userData={originalCount:n,chunk,parents:live.parents}
  mesh.position.set(x,y,z);mesh.scale.setScalar(q)
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(51,1.6,.002,330)
  scene.add(mesh);scene.updateMatrixWorld(true)
  const detail=new FixtureDistance(mesh,index)
  const w={def,state:{tick:0},defs:new Map(),seats:{byKey:new Map()}}
  const view={w,bindings:new Map(),player:{root:new T.Group()},scene,camera} as unknown as View
  function shot(eye:T.Vector3,target:T.Vector3){
    camera.position.copy(eye);camera.lookAt(target);camera.updateMatrixWorld()
    return pick(view,.5,.5).hits
  }
  return {detail,full,mesh,index,shot,live,block,part}
}

// The L1 detail selector and the packed L0 transfers are disjoint.
// Replay the real fitted bytes, including donor retirement and source IDs.
async function transfer({block,part,live,index,mesh}:ReturnType<typeof strip>){
  const atlas=def.atlas!,[page,chunk,first]=block
  const source=atlas.pages.findIndex(p=>p[11]===page)
  const hosts=plan.hosts.filter(h=>h.donors.includes(source))
  const packets=hosts.map(h=>({path:String(h.host),
    rows:[[h.host,h.count,Buffer.byteLength(h.data,'base64'),...h.donors]]}))
  const courses=roadCourses(atlas,surface,{...plan,packets,retained:[]},async path=>{
    const h=hosts.find(b=>String(b.host)===path)!
    return Uint8Array.from(Buffer.from(h.data,'base64')).buffer
  })!
  const parts=await courses.load(page)
  assert(parts&&parts.some(p=>p.chunk===chunk))
  const retire=courses.donor(page,parts)!
  for(const p of parts)if(p.chunk===chunk){
    for(let j=0;j<p.faces.length;j+=5)assert(!index.includes(3*p.faces[j]))
    const stale=live.position.slice()
    stale[9*p.faces[0]+1]++
    assert.throws(()=>retire(chunk,first,part,stale,live.ink,live.parents),/Stale road corner/)
  }
  retire(chunk,first,part,live.position,live.ink,live.parents)
  for(const h of hosts){
    const key=atlas.pages[h.host][11],material=new T.MeshBasicMaterial({side:T.DoubleSide})
    const moved=courses.attach(key,material,await courses.load(key))!
    moved.mesh.visible=true
    mesh.parent!.add(moved.mesh)
  }
  mesh.parent!.updateMatrixWorld(true)
}

test('Xiyuan and Taishan / a cold approach, zoom out and return address the same source face',async()=>{
  for(const [s,page,chunk,x,y,z,face]of [
    [survey,west,2,-1204.5214,-4.906208,-330.3,9],
    [surface,west,2,-1204.5214,-5.07466002,-330.3,9],
    [surface,east,44,882.5,-6.819,579.6,17]
  ]as const){
    const piece=strip(page,chunk,s)
    if(s===surface&&page===west)await transfer(piece)
    const {detail,full,mesh,shot}=piece
    for(const range of [49,64,90]){
      for(const height of [115,24,range,range+1,range+3,115,range,24]){
        detail.select(height,range,true)
        const hits=shot(new T.Vector3(x,y+height,z+.02),new T.Vector3(x,y,z))
        assert.deepEqual([hits[0]?.tile?.page,hits[0]?.tile?.chunk,hits[0]?.tile?.sourceFace],[page,chunk,face])
        assert(Math.abs(hits[0].point[1]-y)<.00001)
        if(height===115)assert.equal(mesh.geometry,detail.geometry)
        if(height<=range)assert.equal(mesh.geometry,full)
      }
    }
    assert.equal(full.index,null)
    assert.equal(detail.geometry.getAttribute('position'),full.getAttribute('position'))
    assert.equal(detail.geometry.getAttribute('ink'),full.getAttribute('ink'))
    detail.dispose()
  }
})

test('Mixed fragments keep only ground and full return pairs, including the original pick parent',()=>{
  for(const [s,page,chunk]of [
    [survey,west,2],[survey,west,8],[survey,west,12],
    [surface,west,2],[surface,west,8],[surface,west,12],[surface,east,44],[surface,east,54]
  ]as const){
    const {detail,full,mesh,index,shot,live,block}=strip(page,chunk,s)
    const flat=s===surface&&page===west&&chunk===8
    assert(detail.count-(live.position.length/9-block[4])<=160&&detail.bytes===6*detail.count)
    assert(detail.count<live.position.length/9)
    const kept=new Set<number>()
    for(let j=0;j<index.length;j+=3){
      const a=index[j]
      assert.deepEqual([a%3,index[j+1],index[j+2]],[0,a+1,a+2])
      kept.add(a/3)
      const i=a*4
      assert.equal(live.ink[i+3],0)
      assert([0xb5ad99,0xb3ab92,0xaa947a,0xaeaa99].includes(live.ink[i]*65536+live.ink[i+1]*256+live.ink[i+2]))
    }
    let corner=-1,checked=0
    for(let j=0;j<block[7].length;j+=3){
      corner+=block[7][j]
      const original=Math.floor(corner/3),first=block[4]+j/3*2
      assert(kept.has(original)&&kept.has(first)&&kept.has(first+1))
      if(checked&&!flat)continue
      const face=(i:number)=>new T.Triangle().setFromAttributeAndIndices(full.getAttribute('position'),3*i,3*i+1,3*i+2)
      // Both ends meet under the new concrete. Require every collapsed
      // side and shoot its registered, non-degenerate top instead.
      if(flat){
        assert.equal(face(first).getArea(),0)
        assert.equal(face(first+1).getArea(),0)
        assert.equal(live.parents![j/3],original)
      }
      const tri=face(flat?original:first)
      if(!tri.getArea())continue
      const target=tri.getMidpoint(new T.Vector3()).applyMatrix4(mesh.matrixWorld)
      const eye=target.clone().addScaledVector(tri.getNormal(new T.Vector3()),.03)
      for(const d of [12,115,12]){
        detail.select(d,64,false)
        const h=shot(eye,target).find(r=>target.distanceTo(new T.Vector3().fromArray(r.point))<.000001)
        assert.deepEqual([h?.tile?.page,h?.tile?.chunk,h?.tile?.sourceFace],[page,chunk,original])
      }
      checked++
    }
    assert(checked)
    if(flat)assert.equal(checked,3)
    detail.dispose()
  }
})

test('Huashan 2 / the poured lane takes over its exact WSP support and leaves it on eviction',async()=>{
  const asset='hslake',model=def.models[asset]
  const bytes=gunzipSync(readFileSync('public/'+model.path))
  const loader=new GLTFLoader().register(()=>({name:'no_browser_images',loadTexture:async()=>new T.Texture()}))
  const glb=await loader.parseAsync(Uint8Array.from(bytes).buffer,'')
  registerModel(asset,glb,false)
  gradeParts(glb.scene,asset,model.sha256,layer.spec.graded!)
  assert(connectStreets(glb.scene,asset,model.sha256,commons,decks,new T.ShaderMaterial())>0)
  gradeFurnishings(glb.scene,surface.west!)
  glb.scene.updateMatrixWorld(true)
  for(const [chunk,face,x,z,y,top,height]of [
    [2,9,-1204.5214,-330.3,-5.07466002,4352,-4.75301134],
    [8,1,-1192.13333333,-331.9,-5.09666667,4623,-4.74555],
    [8,2,-1195.3,-331.63333333,-5.09116667,4559,-4.73875598],
    [8,8,-1195.3,-331.23333333,-5.091,4559,-4.7357]
  ]){
    const piece=strip(west,chunk)
    await transfer(piece)
    const {mesh,detail,shot}=piece
    const target=new T.Vector3(x,y,z)
    for(const loaded of [false,true,false]){
      if(loaded)mesh.parent!.add(glb.scene)
      else glb.scene.removeFromParent()
      const d=loaded?24:115
      detail.select(d,64,true)
      const hits=shot(new T.Vector3(x,y+d,z+.02),target)
      const rows=hits.filter(h=>h.tile?.page===west)
      assert.equal(rows.length,1)
      const tile=rows[0]
      assert.deepEqual([tile?.tile?.chunk,tile?.tile?.sourceFace],[chunk,face])
      assert(Math.abs(tile!.point[1]-y)<.00001)
      if(!loaded)assert.equal(hits[0],tile)
      else{
        const h=hits[0]
        assert.deepEqual([h.glb?.sha256,h.glb?.node,h.glb?.face],[model.sha256,'hslake-road_mesh-0',top])
        assert(Math.abs(h.point[1]-height)<.0001)
        assert(surface.levels(x,z).some(q=>Math.abs(q.y-h.point[1])<.09))
      }
    }
    detail.dispose()
  }
})

test('Lakeside / transferred tile and quay centres keep their final fitted corners exactly once',async()=>{
  for(const [chunk,ids]of [[6,[8,11,12]],[8,[1,5,7,8]]]as const){
    const piece=strip(west,chunk),{detail,mesh,live,shot}=piece
    const original=new T.BufferAttribute(live.position.slice(),3)
    await transfer(piece)
    for(const face of ids){
      const tri=new T.Triangle().setFromAttributeAndIndices(original,3*face,3*face+1,3*face+2)
      const target=tri.getMidpoint(new T.Vector3()).applyMatrix4(mesh.matrixWorld)
      for(const d of [115,24,115]){
        detail.select(d,64,true)
        const hits=shot(target.clone().add(new T.Vector3(0,d,.02)),target)
        assert.equal(hits.length,1)
        const [hit]=hits
        assert.deepEqual([hit.tile?.page,hit.tile?.chunk,hit.tile?.sourceFace],[west,chunk,face])
        assert(Math.abs(hit.point[1]-target.y)<.00001)
        const grid=(row:number[])=>row.map(x=>Math.round(x*2000))
        assert.deepEqual(hit.tile?.triangle.map(grid),[tri.a,tri.b,tri.c].map(v=>grid(v.clone().applyMatrix4(mesh.matrixWorld).toArray())))
      }
    }
    detail.dispose()
  }
})

test('Only L1 pages with signed return pairs can extend the original range',()=>{
  assert(hasReturns(edges,west,1))
  for(const level of [0,2])assert(!hasReturns(edges,west,level))
  assert(!hasReturns(undefined,west,1))
  assert(!hasReturns(edges,'absent',1))
  const {live,block,part,detail}=strip(west,2)
  assert.equal(returnIndex(surface,undefined,part,live.position,live.ink),undefined)
  const shiftOnly=structuredClone(block)
  shiftOnly[7]=[]
  assert.equal(returnIndex(surface,shiftOnly,part,live.position,live.ink),undefined)
  assert.equal(returnIndex(surface,block,part,live.position.subarray(9),live.ink),undefined)
  detail.dispose()
  const keep=groundCourses(layer.spec.entries,layer)
  for(const [page,ids]of edges.rims?.detail??[])for(const id of ids)assert(keep(page,1)?.includes(id))
})

test('Runhua / coarse road corners and the recut mixed fine course survive streaming and picks',()=>{
  const page='146cefcf1c8507f7',chunk=2
  const {detail,mesh,index,live,shot,part,block}=strip(page,chunk)
  const [n,x,y,z,q]=part
  assert.deepEqual([n,x,y,z,q],[36,778,-14,-468,.0005])
  assert.equal(live.position.length,60*9)
  const selected=new Set(Array.from(index,j=>Math.floor(j/3)))
  // Distant windows must stay out even though the L1 course remains visible.
  for(let j=30;j<=35;j++)assert(!selected.has(j))
  for(let j=40;j<60;j++)assert(selected.has(j))
  for(let j=2;j<=5;j++){
    const before=live.position.subarray(j*9,j*9+3)
    for(const m of [3,6])assert.deepEqual(before,live.position.subarray(j*9+m,j*9+m+3))
  }
  assert(!returnIndex(surface,block,part,live.position.subarray(9),live.ink.subarray(12)))
  for(const [u,v,face]of [[776.7765,-468.026,3],[782.7435,-467.973,5]]){
    const target=new T.Vector3(u,-13,v)
    for(const d of [5,115,5]){
      detail.select(d,64,true)
      const hits=shot(new T.Vector3(u,-10,v),target)
      assert.equal(mesh.geometry===detail.geometry,d===115)
      const hit=hits[0]
      assert.deepEqual([hit?.tile?.page,hit?.tile?.chunk,hit?.tile?.sourceFace],[page,chunk,face])
      assert(Math.abs(hit.point[1]-surface.height(u,v))<.025)
    }
  }
  detail.dispose()
})
