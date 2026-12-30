// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import test from 'node:test'
import {gunzipSync} from 'node:zlib'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {priorHuashanGrades} from '../scripts/inspection/relief/huashanGrades'
import commons from '../src/adapters/commonsDecks.json'
import streets from '../src/adapters/streetDecks.json'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {registerSurface,surfaceFor} from '../src/content/surface'
import {checkSills} from '../src/content/huashanSills'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import {assembleApron} from '../src/view/aprons'
import {gradeParts} from '../src/view/grounds/gradedParts'
import {modelHit,registerModel} from '../src/view/modelSource'
import {connectStreets} from '../src/view/streetDecks'
import {gradeFurnishings,westFrontages} from '../src/view/xiyuanWest'

const campus=compile(loadSources('campus'),'campus'),s=surfaceFor(campus)!
const parts=s.layers!.relief!.spec.graded!,models=Object.fromEntries(parts.map(g=>[g.asset,g.sha256]))
const joints=parts.filter(p=>p.weld&&!p.bank&&p.part!=='hseast-road_mesh-0')

test('Huashan 4 / only the four measured turf knots may accompany the existing walk ends',()=>{
  const verge=parts.find(p=>p.part==='hsporch-verge-0')
  if(!verge)return // Previous packets carry only the three walk ends.
  const walks=parts.filter(p=>p!==verge)
  assert.equal(verge.rows.length,22)
  assert.equal(new Set(verge.rows.map(r=>r.slice(1,4).join(','))).size,4)
  assert.ok(verge.rows.every(([,x,y,z,to])=>x>=-1348200&&x<=-1341200&&
    z>=-234000&&z<=-220500&&to<y&&y-to<=2000))
  assert.deepEqual(priorHuashanGrades(parts,models),priorHuashanGrades(walks,models))
  checkSills(walks)
  const altered=structuredClone(verge)
  altered.rows[0][4]++
  for(const bad of [[verge],parts.filter(p=>p!==joints[0]),[...parts,verge],
    ...[altered,{...verge,weld:[]},{...verge,bank:[1] as [number]},
      {...verge,rows:verge.rows.slice(1)},{...verge,sha256:'a'.repeat(64)}].map(v=>[...walks,v])]){
    assert.throws(()=>checkSills(bad))
    assert.throws(()=>priorHuashanGrades(bad,models))
  }
})

test('Huashan 5 / retain the old court, reject partial welds and unrelated model changes',()=>{
  const old=priorHuashanGrades(parts,models)
  assert.equal(old.graded.find(p=>p.part==='hslake-road_mesh-0')!.rows.length,127)
  assert(!old.models.hsporch)
  assert.equal(priorHuashanGrades(old.graded,old.models).graded,old.graded)
  assert.throws(()=>priorHuashanGrades(old.graded.map(p=>p.part==='hslake-road_mesh-0'?
    {...p,rows:p.rows.slice(1)}:p),old.models))
  assert.throws(()=>checkSills([{...parts[0],weld:[[0,0,0,0,1,0,0]],bank:undefined}]))
  if(!joints.length)return
  assert.equal(joints.length,3)
  assert.deepEqual(joints.map(p=>p.weld!.length).sort((a,b)=>a-b),[8,8,42])
  for(const p of joints){
    assert.throws(()=>priorHuashanGrades(parts,{...models,[p.asset]:'1'.repeat(64)}))
    const other=parts.filter(r=>r!==p),changed=structuredClone(p)
    changed.weld![0][4]++
    for(const bad of [other,[...parts,p],[...other,changed],[...other,{...p,unknown:true}]]){
      assert.throws(()=>checkSills(bad))
      assert.throws(()=>priorHuashanGrades(bad,models))
    }
  }
})

// Desktop and touch rays once hit turf under these five approaches.
// Check the *source* index, independent of the renderer's local batch ID.
const hits=[
  ['hsporch-road_mesh-0',21040,-1254.807896,2.126079,-237.624970,'outer-6','outer-3-deck-1.-40.-8'],
  ['hslake-road_mesh-0',24187,-1227.148183,2.137412,-249.490054,'outer-6','outer-3-deck-2.-40.-8'],
  ['hsporch-entries-mesh',829,-1227.659356,1.879052,-269.896488,'inner-8','inner-link3-deck.-39.-9'],
  ['hsporch-entries-mesh',1199,-1248.712426,1.694523,-261.880559,'inner-7','inner-link2-deck.-40.-9'],
  ['hsporch-entries-mesh',1360,-1268.948908,1.638319,-250.132230,'inner-6','inner-link1-deck.-40.-8'],
] as const

test('Huashan 5 / every walk keeps its source face and has a real floor at the repaired gap',async()=>{
  if(!joints.length)return
  await ready()
  // The signed GLB welds belong to the pre-court survey. Bind its own
  // physics before the street pass reindexes the original road faces.
  const survey={...campus},prior=s.west?.survey??s
  registerSurface(survey,prior)
  const old=new World(survey,true),w=new World(campus,true)
  const scene=new T.Group(),material=new T.ShaderMaterial({side:T.DoubleSide})
  try{
    for(const asset of ['hsporch','hslake']){
      const source=campus.models[asset]
      const raw=gunzipSync(readFileSync('public/'+source.path))
      const loader=new GLTFLoader().register(()=>({name:'no_browser_images',loadTexture:async()=>new T.Texture()}))
      const glb=await loader.parseAsync(Uint8Array.from(raw).buffer,'')
      registerModel(asset,glb,false)
      const turf=asset==='hsporch'&&parts.find(p=>p.part==='hsporch-verge-0')
      assert.equal(gradeParts(glb.scene,asset,source.sha256,parts),turf?3:2)
      if(turf){
        const mesh=glb.scene.getObjectByName(turf.part)
        assert(mesh instanceof T.Mesh)
        const pos=mesh.geometry.getAttribute('position')
        for(const [i,x,,z,y] of turf.rows){
          assert.equal(Math.round(pos.getX(i)*1000),x)
          assert.equal(Math.round(pos.getY(i)*1000),y)
          assert.equal(Math.round(pos.getZ(i)*1000),z)
        }
      }
      assert.equal(gradeParts(glb.scene,asset,source.sha256,parts),0)
      for(const [name,faceIndex,x,y,z] of hits){
        if(!name.startsWith(asset+'-'))continue
        const mesh=glb.scene.getObjectByName(name)
        assert(mesh instanceof T.Mesh)
        const idx=mesh.geometry.index!,position=mesh.geometry.getAttribute('position')
        const k=faceIndex*3,face={a:idx.getX(k),b:idx.getX(k+1),c:idx.getX(k+2)}
        const original=modelHit(campus,mesh,{faceIndex,face})!.glb
        assert.equal(original.face,faceIndex)
        assert.equal(original.node,name)
        assert.equal(original.sha256,source.sha256)
        const vertex=(i:number)=>new T.Vector3().fromBufferAttribute(position,i)
        const ray=new T.Ray(new T.Vector3(x,y+1,z),new T.Vector3(0,-1,0))
        const hit=ray.intersectTriangle(vertex(face.a),vertex(face.b),vertex(face.c),false,new T.Vector3())
        assert(hit&&Math.abs(hit.y-y)<.00001)
        const p=old.physics
        p.refresh([x,y,z]);p.ensure([x,y,z])
        const floor=p.support([x,y,z],.12,.12,['player'])
        assert(floor&&Math.abs(hit.y-floor.y)<.1,'Unbacked '+name+'/'+faceIndex)
        assert(Math.abs(hit.y-prior.height(x,z))<.1)
      }
      if(s.west?.court){
        assert(connectStreets(glb.scene,asset,source.sha256,commons,streets,material)>0)
        gradeFurnishings(glb.scene,s.west)
        scene.add(glb.scene)
      }
    }
    if(!s.west?.court)return
    for(const row of westFrontages(s.west)){
      if(row.spec.id==='hs2-inner-1'||hits.some(h=>row.spec.id==='hs2-'+h[5]))
        scene.add(assembleApron(row,material,false))
    }
    scene.updateMatrixWorld(true)
    function installed(x:number,y:number,z:number,lot:string,deck:string,label:string){
      const ray=new T.Raycaster(new T.Vector3(x,y+1,z),new T.Vector3(0,-1,0))
      const visible=ray.intersectObject(scene,true)[0]
      assert.equal(visible?.object.name,'site.hs2-'+lot+'.pavement',label)
      const foot:[number,number,number]=[x,visible.point.y,z]
      w.physics.refresh(foot);w.physics.ensure(foot)
      const floor=w.physics.support(foot,.12,.12,['player'])
      assert.equal(floor?.id,'surface.hs2-'+deck)
      assert(floor&&Math.abs(visible.point.y-floor.y)<.001,'Unbacked installed pavement '+label)
    }
    for(const [name,face,x,y,z,lot,deck] of hits)installed(x,y,z,lot,deck,name+'/'+face)
    // The upper lawn once crossed the east edge of this landing by 63 mm.
    installed(-1247.396742,1.586,-262.528851,'inner-7','inner-link2-deck.-40.-9','entry 4 east edge')
  }finally{old.dispose();w.dispose()}
})
