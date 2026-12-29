// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import test from 'node:test'
import {gunzipSync} from 'node:zlib'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import commons from '../src/adapters/commonsDecks.json'
import {SpatialPages} from '../src/adapters/mapGeometryPages'
import {groundProjection,originalFace} from '../src/adapters/mapGroundProjection'
import streets from '../src/adapters/streetDecks.json'
import {compile} from '../src/content/compiler'
import {build as innerWalks} from '../src/content/hs2Inner'
import {build as poolWalks} from '../src/content/hs2Pool'
import {lakesideMeshes} from '../src/content/huashanLakeside'
import {sportsRise} from '../src/content/huashanSports'
import {loadSources} from '../src/content/load'
import {surfaceFor} from '../src/content/surface'
import {assembleApron} from '../src/view/aprons'
import {pathRoots} from '../src/view/botany/pathRoots'
import {gradeParts} from '../src/view/grounds/gradedParts'
import {connectStreets} from '../src/view/streetDecks'
import {gradeFurnishings,Lot} from '../src/view/xiyuanWest'

test('Huashan / the pool bend and entrance retain their own pavement and root clearance across the grade',async()=>{
  const def=compile(loadSources('campus'),'campus'),live=surfaceFor(def)!,west=live.west!
  const loader=new GLTFLoader().register(()=>({name:'no_images',loadTexture:async()=>new T.Texture()}))
  const ray=new T.Raycaster()
  let stone:T.Mesh|undefined
  for(const [asset,part,points] of [
    ['hspool','hspool-road_mesh-0',[[-1433,-132,99,99],[-1434,-134,73,106],[-1429,-134],[-1433.61,-130]]],
    ['hslane','hslane-entries-mesh',[[-1153,-309,86,59],[-1106.82,-291.53,78,26],[-1153,-307],[-1108.82,-291.53]]]
  ] as const){
    const model=def.models[asset],raw=gunzipSync(readFileSync('public/'+model.path))
    const {scene}=await loader.parseAsync(Uint8Array.from(raw).buffer,'')
    gradeParts(scene,asset,model.sha256,live.layers!.relief!.spec.graded??[])
    assert(connectStreets(scene,asset,model.sha256,commons,streets,new T.ShaderMaterial())>0)
    const mesh=scene.getObjectByName(part)
    assert(mesh instanceof T.Mesh)
    if(asset==='hspool')stone=mesh
    const pieces=asset==='hspool'?['hspool-road_mesh-0','hspool-verge-0','hspool-921932536-0']:[]
    const originals=pieces.map(name=>{
      const tile=scene.getObjectByName(name)
      assert(tile instanceof T.Mesh)
      const p=tile.geometry.getAttribute('position')
      return {name,p,prior:p.clone()}
    })
    // Isolate the lakeside pass on a copy. The installed scene must still
    // go through the complete sequence, including the new rear walks.
    const apron=new T.Group()
    if(asset==='hslane'){
      const copy=mesh.clone()
      copy.geometry=mesh.geometry.clone()
      apron.add(copy)
      lakesideMeshes(apron,west)
      apron.updateMatrixWorld(true)
    }
    for(const surface of [west.survey,live]){
      if(surface===live)gradeFurnishings(scene,west)
      scene.updateMatrixWorld(true)
      const blocked=pathRoots(surface.layers)!
      for(const [x,z,before,after] of points){
        const expected=surface===live?after:before
        const y=surface.height(x,z)
        ray.set(new T.Vector3(x,y+3,z),new T.Vector3(0,-1,0))
        const hit:T.Intersection|undefined=ray.intersectObject(mesh,true)[0]
        assert.equal(blocked(x,z),expected!==undefined,asset+' roots at '+[x,z])
        if(expected===undefined)assert.equal(hit,undefined)
        else if(asset==='hslane'&&surface===live){
          const prior=ray.intersectObject(apron,true)[0]
          assert(prior&&Math.abs((prior.point.y-y)*1000-expected)<1,'lakeside pavement at '+[x,z])
          // hs2Inner seats the retired strip at -186 mm instead of
          // the original +19 mm cap. Neither strip may resurface.
          assert(hit&&Math.abs(hit.point.y-prior.point.y+.205)<.001,'retired strip at '+[x,z])
        }else assert(hit&&Math.abs((hit.point.y-y)*1000-expected)<1,asset+' pavement at '+[x,z])
      }
    }
    let seated=0
    for(const {name,p,prior} of originals){
      for(let i=0;i<p.count;i++){
        const x=prior.getX(i),z=prior.getZ(i)
        const rise=name==='hspool-921932536-0'?sportsRise:live.height(x,z)-west.survey.height(x,z)
        const tag=name+' #'+i,dy=p.getY(i)-prior.getY(i)-rise
        assert(p.getX(i)===x&&p.getZ(i)===z,tag)
        if(Math.abs(dy)<.00001)continue
        // The second pour covers the east lane and turns into the gate.
        // Only the superseded running surface can sit lower than before.
        assert.equal(name,'hspool-road_mesh-0',tag)
        assert(x> -1368.36&&x< -1351.1&&z> -203.51&&z< -119.74,tag)
        const ground=live.height(x,z),lift=p.getY(i)-ground
        assert(dy<0&&dy>-.093&&lift>.0139&&lift<.0661,tag)
        const road=live.roadHeight(x,z)
        if(road>ground+.01)assert(p.getY(i)<road+.017,tag)
        seated++
      }
    }
    assert.equal(seated,asset==='hspool'?1961:0)
  }

  // The last concrete panel at the track crosses an older, oblique GLB
  // carriageway. Compare both rendered faces and the actual walking bed.
  {
    const model=def.models.hsporch,raw=gunzipSync(readFileSync('public/'+model.path))
    const {scene}=await loader.parseAsync(Uint8Array.from(raw).buffer,'')
    gradeParts(scene,'hsporch',model.sha256,live.layers!.relief!.spec.graded??[])
    assert(connectStreets(scene,'hsporch',model.sha256,commons,streets,new T.ShaderMaterial())>0)
    gradeFurnishings(scene,west)
    scene.updateMatrixWorld(true)
    const old=scene.getObjectByName('hsporch-road_mesh-0')
    assert(old instanceof T.Mesh)
    const lots:Lot[]=[],lane=new T.Group()
    poolWalks(live,p=>{
      if(Math.hypot(p[0]+1336,p[2]+239)>40)return
      const lot=new Lot(west,p,0)
      lots.push(lot)
      return lot
    })
    for(const lot of lots)lane.add(assembleApron(lot.finish('lane','lane'),new T.ShaderMaterial(),false))
    lane.updateMatrixWorld(true)
    for(const z of [-239.08,-238.82,-238.56])for(const d of [-1.26,-.63,0,.63,1.26]){
      const x=-1339.84-.41*(z+230)+d
      ray.set(new T.Vector3(x,live.height(x,z)+.3,z),new T.Vector3(0,-1,0))
      const slab=ray.intersectObject(lane,true)[0],asphalt=ray.intersectObject(old,true)[0]
      const bed=live.levels(x,z).find(q=>/^surface\.hs2-pool-drive-deck(?:-\d+)?\./.test(q.id))
      assert(slab&&asphalt&&bed,'missing track section '+[x,z])
      assert(slab.point.y>asphalt.point.y+.008,'exposed asphalt '+[x,z])
      assert(Math.abs(slab.point.y-bed.y)<.008,'track support '+[x,z])
    }
  }

  // The old west return now ends in turf. At the east door the new
  // tiled walk owns both the visible finish and the physical support.
  const pool='63a978b7546dacd5'
  const samples=[
    // At the pool entrance, the old turf spanned both breaks of the
    // recessed walk. Keep the new children on their original faces.
    [-1391.17,-199.52,pool,5,48,'surface.ground.-44.-7'],
    [-1391.38,-198.54,pool,5,63,'surface.ground.-44.-7'],
    [-1391.03,-199.5,pool,5,106,'surface.ground.-44.-7'],
    [-1153,-309,'b3405fd77b75ca5d',15,16,'surface.ground.-37.-10'],
    [-1106.82,-291.53,'7997b193e9d3e16b',1,162,'surface.hs2-inner-door2-deck.-35.-10']
  ] as const
  const pages=new SpatialPages(def.atlas!,'.'),lots:Lot[]=[]
  innerWalks(live,p=>{
    if(!samples.some(([x,z])=>Math.hypot(p[0]-x,p[2]-z)<5))return
    const lot=new Lot(west,p,0)
    lots.push(lot)
    return lot
  })
  const walk=new T.Group()
  for(const lot of lots)walk.add(assembleApron(lot.finish('walk','walk'),new T.ShaderMaterial(),false))
  walk.updateMatrixWorld(true)
  for(const [x,z,page,chunk,sourceFace,id] of samples){
    const y=live.height(x,z),support=live.levels(x,z).filter(h=>h.y<y+1).at(-1)
    assert(support&&support.id===id,'rear support at '+[x,z])
    ray.set(new T.Vector3(x,y+1,z),new T.Vector3(0,-1,0))
    const ref=pages.locate({page,chunk,sourceFace}),project=groundProjection(def.atlas!,live,ref.bounds)
    const lawn:number[]=[]
    for(const b of pages.blocks(ref)){
      if(b.chunk>chunk)break
      if(!(b.ink instanceof Uint8Array))continue
      const {position:p,ink,parents}=project(b.chunk,b.fragment,b.part,b.position.slice(),b.ink.slice())
      if(b.chunk!==chunk)continue
      const [n,a,h,c,q]=b.part
      const v=(i:number)=>new T.Vector3(a+q*p[i],h+q*p[i+1],c+q*p[i+2])
      for(let i=0;i<p.length;i+=9){
        if(originalFace(i/9,n,parents)!==sourceFace)continue
        const hit=ray.ray.intersectTriangle(v(i),v(i+3),v(i+6),false,new T.Vector3())
        if(!hit)continue
        assert.deepEqual(Array.from(ink.slice(i/9*12,i/9*12+4)),[153,183,97,4])
        lawn.push(hit.y)
      }
    }
    assert(lawn.length,'missing rear turf at '+[x,z])
    if(page===pool){
      const slab=ray.intersectObject(stone!,false)[0]
      assert(slab&&lawn.every(h=>slab.point.y-h>.08&&Math.abs(h-support.y+.012)<.001),'pool walk at '+[x,z])
      continue
    }
    const tile=ray.intersectObject(walk,true)[0]
    if(id.startsWith('surface.ground.')){
      assert.equal(tile,undefined)
      assert(lawn.every(h=>Math.abs(h-support.y+.024)<.001))
    }else{
      assert(tile&&Math.abs(tile.point.y-support.y)<.001)
      assert(Math.max(...lawn)<tile.point.y-.20)
    }
  }
})
