// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {modelRegions} from '../scripts/campus/model-regions'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {treeID,treePoint,treeOrigins} from '../src/adapters/treeIdentity'
import {surfaceFor} from '../src/content/surface'
import type {Vec} from '../src/content/schema'
import {World} from '../src/kernel/world'
import {ready} from '../src/kernel/physics'
import {clamp,dist,forward,look,plane,right,vadd} from '../src/kernel/math'

const def=compile(loadSources('campus'),'campus')
const ground=surfaceFor(def)!
const sites=ground.layers!.cuts!.sites
const jobs=[
  {asset:'house14',site:'history-house14',parcel:'383469182',render:916,physical:282,trees:0},
  {asset:'ys8',site:'yanshan-dorm-8',parcel:'613936877',render:7743,physical:2095,trees:7}
]

test('Both district assets stream independently and retire their own shell, roof and stairs',()=>{
  const regions=modelRegions(def)!
  for(const {asset,site,parcel,render,physical,trees} of jobs){
    const cut=sites.find(s=>s.asset===asset)!
    assert.equal(cut.site,site)
    assert.deepEqual(cut.retire,['campus.plot.'+parcel+'.roof'])
    assert.equal(cut.render.flatMap(b=>b.drop).reduce((n,[,count])=>n+count,0),render)
    assert.equal(cut.physical.flatMap(b=>b.drop).reduce((n,[,count])=>n+count,0),physical)
    assert.equal(cut.trees?.length,trees)
    // Yanshan No.8 placed its west tree first. Shenyuan now uses that spot
    // for the dining hall. Both previous addresses must point to one tree.
    for(const [i,ox,oy,oz,x,y,z] of cut.trees??[]){
      if(asset==='ys8'&&i===6010){
        assert.deepEqual([ox,oy,oz,x,y,z],[-10680,597,-61930,-10680,473,-63750])
        const hall=sites.find(r=>r.asset==='ys008')!
        assert.deepEqual(hall.inheritTrees,[[i,site,cut.sha256]])
        assert.deepEqual(hall.trees!.find(r=>r[0]===i),[i,x,y,z,-9880,380,-64150])
        const pos=[...ground.trees.slice(6*i,6*i+3)]
        assert.deepEqual(pos.map(v=>Math.round(v*100)),[-9880,380,-64150])
        assert.equal(treeOrigins(ground).get(i)!.owner,hall.asset)
        for(const id of [treeID(ox/100,oz/100),treeID(x/100,z/100)])assert.deepEqual(treePoint(ground,id),pos)
        assert(Math.abs(ground.height(pos[0],pos[2])-pos[1])<.02)
        continue
      }
      assert(Math.hypot(ground.trees[6*i]-x*.01,ground.trees[6*i+2]-z*.01)<.001)
      assert(Math.abs(y*.01-ground.height(x*.01,z*.01))<.02)
    }
    assert(regions.some(r=>r.site===site&&r.entity==='district.'+asset&&r.sha256===def.models[asset].sha256))
    assert(def.models[asset].bytes<1.5*1024*1024)
  }
  for(const [x,z] of [[-629.1,83.9],[-629.55,98.75],[-634,91.6],[-87.15,-597.6],[-85.1,-619.57],[-82,-605]])
    assert(!ground.levels(x,z).some(l=>jobs.some(j=>l.id.includes(j.parcel))))
  assert(ground.levels(-634,91.6).some(l=>l.id.includes('house14-roof')))
  assert(ground.levels(-82,-605).some(l=>l.id.includes('ys8-roof')))
  assert(!ground.levels(-82,-605).some(l=>l.id.includes('ys8-balcony')))
  for(let x=-109.5;x<-56;x+=.25)for(let z=-622.25;z<-617.2;z+=.25){
    const slab=ground.levels(x,z).find(l=>l.id.includes('ys8-shed'))
    assert(slab&&slab.y>ground.height(x,z)+.008,'buried paving at '+[x,z])
  }
})

test('Batched signs, finishes and all twelve seats retain their game-to-source addresses',async()=>{
  const loader=new GLTFLoader().register(()=>({name:'no_browser_images',loadTexture:async()=>new T.Texture()}))
  for(const {asset,site} of jobs){
    const bytes=gunzipSync(readFileSync('public/'+def.models[asset].path))
    const {scene}=await loader.parseAsync(Uint8Array.from(bytes).buffer,'')
    const index=JSON.parse(gunzipSync(readFileSync('content/authoring/districts/'+site+'.json.gz')).toString())
    assert.equal(index.glbSHA256,def.models[asset].sha256)
    const objects=new Map<string,{draw:{node:string;firstFace:number;faces:number}[];role:string}>(
      index.objects.map((o:{id:string})=>[o.id,o]))
    let calls=0,signs=0,faces=0
    scene.traverse(mesh=>{
      if(!(mesh instanceof T.Mesh))return
      calls++
      let offset=0
      for(const [first,count,key] of mesh.userData.sourceSpans){
        const o=objects.get(key)!
        assert(o&&key.startsWith(site+'.'))
        assert.equal(first,offset)
        assert.deepEqual(o.draw,[{node:mesh.material.name,firstFace:first,faces:count}])
        if(o.role==='sign'&&mesh.userData.keepGlyphs)signs++
        objects.delete(key)
        offset+=count
      }
      assert.equal(3*offset,mesh.geometry.index!.count)
      faces+=offset
      if(/\.(brick|tile|flags|step)$/.test(mesh.material.name)){
        assert(mesh.material.map)
        assert.equal(mesh.geometry.attributes.uv.count,mesh.geometry.attributes.position.count)
      }
    })
    assert.equal(objects.size,0)
    assert(signs>0&&calls<=10&&faces<130000)
    if(asset==='house14')assert.equal(faces,90100)
  }
})

test('Travel, navigation, both porches, shopfront, café and long bike aisle remain continuous',async()=>{
  await ready()
  const w=new World(def)
  const a=w.actor,seen=new Set<string>()
  function travel(id:string){
    const key='district.'+id
    const events=w.run({type:'travel',id:key})
    assert(events.some(e=>e.type==='actor.travelled'),JSON.stringify(events))
    w.advance(25)
    assert(a.grounded&&dist(a.p,w.defs.get(key)!.p)<.055,key)
  }
  function walk(x:number,z:number,y?:number){
    const target:Vec=[x,y??0,z]
    let best=Infinity,jam=0,unsupported=0
    for(let i=0;;i++){
      const d=plane(a.p,target)
      if(d<.095)break
      if(d<best-.005){best=d;jam=0}
      assert(++jam<22&&i<740,'blocked en route to '+[x,z]+' at '+a.p)
      w.request({type:'look',yaw:look(a.p,target),pitch:-.15})
      w.request({type:'move',forward:clamp(d*2,.22,1),right:0})
      for(let k=0;k<3;k++){
        const prev=[...a.p] as Vec
        for(const e of w.step())assert(!['command.rejected','actor.recovered','actor.travelled'].includes(e.type),e.type)
        assert(dist(a.p,prev)<.22,'discontinuity near '+a.p)
        unsupported=a.grounded?0:unsupported+1
        assert(unsupported<12,'lost footing near '+a.p)
        const id=w.physics.support(a.p)?.id
        if(id)seen.add(id.split('.')[1])
      }
    }
    w.request({type:'move',forward:0,right:0})
    w.advance(12)
    assert(a.grounded&&(y===undefined||Math.abs(a.p[1]-y)<.06),'unexpected height near '+a.p)
  }
  function stopAtFacade(yaw:number,limit:number){
    const start=[...a.p] as Vec
    w.request({type:'look',yaw,pitch:0})
    w.request({type:'move',forward:1,right:0})
    w.advance(88)
    w.request({type:'move',forward:0,right:0})
    w.advance(10)
    assert(a.grounded&&plane(start,a.p)<limit,'entered closed façade at '+a.p)
  }
  try{
    for(const id of ['house14.arrival','house14.east','ys8.arrival','ys8.cafe','ys8.shed']){
      const route=w.space.route({id:'district.'+id},'walk')
      assert(route.reachable&&!route.approach,id)
    }
    travel('house14.arrival')
    walk(-648.64,92.26,-1.083)
    stopAtFacade(-Math.PI/2,.66)
    walk(-654.65,92.30,-2.07)
    travel('house14.east')
    walk(-611.44,93.30,-1.083)
    stopAtFacade(Math.PI/2,.8)
    walk(-594.5,93.75,-1.3)
    travel('ys8.arrival')
    walk(-103,-597.75,6.68)
    stopAtFacade(0,.9)
    walk(-103,-591.7,6.74)
    travel('ys8.shed')
    walk(-85,-619.7)
    walk(-85,-625.1,5.46)
    travel('ys8.cafe')
    walk(-111.4,-609.7,6.685)
    walk(-111.4,-619.7)
    walk(-53.1,-619.7)
    walk(-111.4,-619.7)
    walk(-111.4,-609.7,6.685)
    walk(-119.9,-610,6.46)
    for(const key of ['house14-steps','ys8-apron','ys8-patio','ys8-shed'])assert(seen.has('exteriors-'+key),key)
  }finally{w.dispose()}
})

test('All café stools and bench sections support a full sit, save, load and stand sequence',async()=>{
  await ready()
  const w=new World(def)
  const sources=new Set<string>()
  try{
    w.run({type:'travel',id:'district.ys8.cafe'})
    w.advance(20)
    function use(){
      for(const e of w.run({type:'use'}))assert.notEqual(e.type,'command.rejected')
      for(let i=0;w.actor.transition&&i<500;i++)
        for(const e of w.step())assert(!['transfer.blocked','actor.recovered'].includes(e.type),e.type)
      assert(!w.actor.transition)
      w.advance(10)
    }
    for(const e of def.entities.filter(e=>e.id.startsWith('district.ys8.')&&e.seat)){
      const key=e.id+'.place'
      sources.add(w.seats.byKey.get(key)!.slot.source!)
      const {p:dock,yaw}=w.seats.resolve(key)!
      const p=e.id.includes('.bench.')?vadd(dock,forward(yaw),.77):vadd(dock,right(yaw),.84)
      w.run({type:'visit',p,yaw:look(p,dock),pitch:-.36})
      w.advance(14)
      assert.equal(w.seatChoice()?.seat.slot,key)
      use()
      assert.equal(w.actor.seated?.slot,key)
      w.load(w.save())
      assert.equal(w.actor.seated?.slot,key)
      use()
      assert(!w.actor.seated&&w.actor.grounded&&w.physics.canStand(w.actor.p))
    }
    assert.equal(sources.size,12)
  }finally{w.dispose()}
})
