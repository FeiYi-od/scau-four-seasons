// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import assert from 'node:assert/strict'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {surfaceFor} from '../src/content/surface'
import type {Vec} from '../src/content/schema'
import {campusInterior} from '../src/adapters/campusInterior'
import {World} from '../src/kernel/world'
import {ready} from '../src/kernel/physics'
import {planTransfer} from '../src/systems/transfer'
import {clamp,dist,forward,look,plane,right,vadd} from '../src/kernel/math'
import {modelRegions} from '../scripts/campus/model-regions'

const def=compile(loadSources('campus'),'campus')
const ground=surfaceFor(def)!
const id='district.tianhe.'
const site=ground.layers!.cuts!.sites.find(s=>s.asset==='tianhe')!
const at=(u:number,v:number,h=0):Vec=>[-522.919281+.999487*u+.032022*v,h-3.42,-580.169285+.032022*u-.999487*v]

test('Tianhe occupies YS-019 only, replacing its old shell, roof and forecourt trees',()=>{
  assert.deepEqual(site.retire,['campus.plot.1147537340.roof'])
  assert.equal(site.render.flatMap(b=>b.drop).reduce((n,[,count])=>n+count,0),1717)
  assert.equal(site.physical.flatMap(b=>b.drop).reduce((n,[,count])=>n+count,0),300)
  assert.equal(site.trees!.length,10)
  assert(ground.levels(-524.61,-527.30).some(l=>l.id.includes('tianhe-forecourt-floor')))
  assert(site.trees!.every(([i,,,,x,y,z])=>Math.hypot(ground.trees[6*i]-x*.01,ground.trees[6*i+2]-z*.01)<.001&&
    Math.abs(y*.01-ground.height(x*.01,z*.01))<.02))
  assert(modelRegions(def)?.some(r=>r.site==='yanshan-tianhe'&&r.entity==='district.tianhe'))
  assert(def.models.archives&&def.models.archives.sha256!==def.models.tianhe.sha256)
  const levels=ground.levels(-523,-580)
  assert(!levels.some(l=>l.id.includes('1147537340')))
  for(const group of ['lobby','gallery','roof'])assert(levels.some(l=>l.id.includes('tianhe-'+group)))
})

test('Public paving keeps the authored pitch, full coverage and undistorted stair risers',async()=>{
  const bytes=gunzipSync(readFileSync('public/'+def.models.tianhe.path))
  const loader=new GLTFLoader().register(()=>({name:'no_browser_images',loadTexture:async()=>new T.Texture()}))
  const {scene}=await loader.parseAsync(Uint8Array.from(bytes).buffer,'')
  const areas={slab:0,flags:0,step:0}
  scene.traverse(mesh=>{
    if(!(mesh instanceof T.Mesh))return
    for(const [start,length,source] of mesh.userData.sourceSpans){
      const key=source.replace('yanshan-tianhe.','')
      const kind=['n13.p1','n16.p1'].includes(key)?'slab':
        ['n21.p0','n21.p1','n21.p2','fan','gate','drive'].includes(key)?'flags':
        ['n22.p0','n24.p1'].includes(key)?'step':null
      if(!kind)continue
      assert.equal(mesh.material.name,'天河档案 · '+kind)
      assert(mesh.material.map)
      const [w,h]=kind==='flags'?[3.2,2.4]:kind==='slab'?[2,2]:[1.2,1.2]
      const {position:p,uv,normal}=mesh.geometry.attributes,ix=mesh.geometry.index!
      for(let i=start;i<start+length;i++){
        const a=ix.getX(i*3),b=ix.getX(i*3+1),c=ix.getX(i*3+2)
        if(kind!=='step'&&normal.getY(a)<.9)continue
        if(key==='n21.p1'&&p.getZ(a)<28)continue // foundation, same source material
        const edge=(j:number,k:number)=>{
          const metres=Math.hypot(p.getX(k)-p.getX(j),p.getZ(k)-p.getZ(j),kind==='step'?p.getY(k)-p.getY(j):0)
          const span=Math.hypot((uv.getX(k)-uv.getX(j))*w,(uv.getY(k)-uv.getY(j))*h)
          assert(Math.abs(span-metres)<.00002,key+' '+i+' '+metres+' / '+span)
        }
        edge(a,b);edge(b,c);edge(c,a)
        areas[kind]+=w*h*Math.abs((uv.getX(b)-uv.getX(a))*(uv.getY(c)-uv.getY(a))-
          (uv.getX(c)-uv.getX(a))*(uv.getY(b)-uv.getY(a)))*.5
      }
    }
  })
  // First floor 30 × 32 m and second 30 × 31 m less the 3 × 10 m stairwell.
  assert.equal(areas.slab,1860)
  // Count each flag separately from the ramp's continuous underlay.
  const outside=276*.8*.6+9.5*8.22+18.64*3.56+14.4*9.72
  assert(Math.abs(areas.flags-outside)<.001,String(areas.flags))
  assert(areas.step>60)
})

test('Walk through the gate and lobby to EX25, then return via the side ramp',async()=>{
  await ready()
  const w=new World(def)
  const a=w.actor,seen=new Set<string>()
  let metres=0,air=0
  function walk(u:number,v:number,h?:number){
    const to=at(u,v,h)
    let best=Infinity,jam=0
    for(let i=0;;i++){
      const d=plane(a.p,to)
      if(d<.095)break
      if(d<best-.005){best=d;jam=0}
      assert(++jam<22&&i<350,'blocked en route to '+[u,v]+' at '+a.p)
      w.request({type:'look',yaw:look(a.p,to),pitch:-.15})
      w.request({type:'move',forward:clamp(d*2,.22,1),right:0})
      for(let k=0;k<3;k++){
        const prev=[...a.p] as Vec
        for(const e of w.step())assert(!['command.rejected','actor.recovered','actor.travelled'].includes(e.type),e.type)
        const step=dist(a.p,prev)
        assert(step<.38,'discontinuity '+step+' near '+a.p)
        metres+=step
        air=a.grounded?0:air+1
        assert(air<27,'unsupported near '+a.p)
        const hit=w.physics.support(a.p)?.id
        if(hit)seen.add(hit)
      }
    }
    if(h!==undefined){
      w.request({type:'move',forward:0,right:0})
      w.advance(12)
      assert(a.grounded&&Math.abs(a.p[1]-to[1])<.055,'height '+[u,v,h]+' at '+a.p)
    }
  }
  try{
    w.run({type:'travel',id:id+'arrival'})
    w.advance(30)
    assert(a.grounded&&plane(a.p,at(0,-52.9))<.2)
    const route=w.space.route({id:id+'gallery'},'walk')
    assert(route.reachable&&!route.approach&&route.distance<90,JSON.stringify(route))
    walk(0,-44.9,1.95)
    walk(0,-31,.142)
    walk(0,-26,.613)
    walk(0,-18.5,.615)
    walk(0,-10,.615)
    walk(-10,-7)
    walk(-12.7,-3)
    walk(-12.7,2.27,.615)
    walk(-12.7,-3)
    walk(-10,-7)
    walk(0,-10,.615)
    walk(0,-19.25)
    walk(10.5,-19.25,.615)
    walk(10.5,-7.4,6.12)
    walk(5,-7.4)
    walk(-4.9,-5.8,6.12)
    walk(-2.3,-.42,6.12)
    walk(-4.9,-5.8)
    walk(5,-7.4)
    walk(10.5,-7.4,6.12)
    walk(10.5,-19.25,.615)
    walk(0,-19.25)
    walk(0,-23.32,.613)
    walk(6.88,-23.32,.61)
    walk(6.88,-31,.142)
    walk(0,-31,.142)
    walk(0,-52.9)
    assert(metres>130)
    for(const key of ['forecourt','steps','porch','lobby','flight','gallery','ramp'])
      assert([...seen].some(t=>t.includes('tianhe-'+key)),key)
  }finally{w.dispose()}
})

test('All public chairs have distinct cushion sources and clear transfers, including both waiting rows',async()=>{
  await ready()
  const w=new World(def)
  const sources=new Set<string>()
  try{
    w.run({type:'travel',id:id+'lobby'})
    w.advance(20)
    const act=()=>{
      const events=w.run({type:'use'})
      assert(!events.some(e=>e.type==='command.rejected'),JSON.stringify(events))
      for(let j=0;w.actor.transition&&j<350;j++)
        for(const event of w.step())assert(!['actor.recovered','transfer.blocked'].includes(event.type))
      assert(!w.actor.transition)
      w.advance(6)
    }
    for(let i=1;i<=32;i++){
      const key=id+'chair.'+i+'.place'
      const source=w.seats.byKey.get(key)!.slot.source!
      assert(source.endsWith('.chair'+i))
      sources.add(source)
      const {host,p:dock,yaw,height}=w.seats.resolve(key)!
      w.physics.ensure(dock)
      assert(Math.abs(dock[1]+height-(i<=24?1.1295:1.1275)+3.42)<.0001)
      const p=i<=24?vadd(vadd(dock,forward(yaw),-1.18),right(yaw),.32):vadd(dock,forward(yaw),.84)
      assert(w.physics.canStand(p),key)
      const actor={...w.actor,p,yaw:look(p,dock)}
      assert(planTransfer(w.physics,actor,'sit',host,key,dock,yaw),key)
      assert(planTransfer(w.physics,{...actor,p:dock,yaw},'stand',host,key,dock,yaw),key)
      if(![2,26,31].includes(i))continue
      w.run({type:'visit',p,yaw:actor.yaw,pitch:-.35})
      w.advance(15)
      assert.equal(w.seatChoice()?.seat.slot,key)
      act()
      assert.equal(w.actor.seated?.slot,key)
      act()
      assert(!w.actor.seated&&w.actor.grounded&&w.physics.canStand(w.actor.p))
    }
    assert.equal(sources.size,32)
  }finally{w.dispose()}
})

test('Three arrangements share one gallery, swapping render and physical walls together on travel and restore',async()=>{
  await ready()
  const w=new World(def)
  try{
    const bytes=gunzipSync(readFileSync('public/'+def.models.tianhe.path))
    const loader=new GLTFLoader().register(()=>({name:'no_browser_images',loadTexture:async()=>new T.Texture()}))
    const {scene}=await loader.parseAsync(Uint8Array.from(bytes).buffer,'')
    const update=campusInterior(scene,false,undefined,()=>w.state.flags)
    const probes=[at(4.65,7.5,6.14),at(2.9,5.41,6.14),at(-1.5,1.76,6.14)]
    const verify=(active:number)=>{
      w.advance(12)
      assert(w.actor.grounded&&Math.abs(w.actor.p[1]-2.7)<.05)
      for(const key of ['gallery','kapok','family']){
        const path=def.paths.find(p=>p.destination===id+key)!
        const end=path.points.at(-1)!,landing=path.points.at(-2)!
        assert.deepEqual(end,w.defs.get(id+key)!.p)
        for(let i=0;i<=40;i++){
          const p=landing.map((x,k)=>x+(end[k]-x)*i/40) as Vec
          assert(w.physics.canStand(p),'blocked '+key+' in layout '+active)
        }
      }
      update(new T.Vector3(0,6,0))
      const visible=new Set<string>()
      scene.traverseVisible(n=>{if(n.userData.layout)visible.add(n.userData.layout)})
      assert.deepEqual([...visible],['layout.tianhe.'+active])
      for(const [i,p] of probes.entries())assert.equal(w.physics.canStand(p),i!==active,'layout '+active+' probe '+i)
    }
    const visit=(key:string)=>{
      const e=w.run({type:'travel',id:id+key})
      assert(e.some(row=>row.type==='actor.travelled'),JSON.stringify(e))
    }
    visit('gallery');verify(0)
    const legacy=w.save()
    delete legacy.state.flags['layout.tianhe']
    legacy.version=legacy.compatibility='d37a4f990f2dde9ae5c8d2ddcdae2910003609b5300c11158757f1272e948832'
    visit('kapok');verify(1)
    const saved=w.save()
    visit('family');verify(2)
    assert.equal(w.resume(legacy),'upgrade');verify(0)
    w.load(saved);verify(1)
    visit('gallery');verify(0)
  }finally{w.dispose()}
})

test('Tianhe keeps the gallery choices without the disconnected upper hall',()=>{
  const siteEntities=def.entities.filter(e=>e.id.startsWith(id))
  assert.deepEqual(siteEntities.filter(e=>e.anchor?.travel).map(e=>e.id.slice(id.length)).sort(),
    ['arrival','family','gallery','kapok','lobby'])
  assert(!siteEntities.some(e=>e.id.startsWith(id+'hall')))
  assert(!ground.levels(-523,-580).some(l=>/tianhe-(auditorium|stage)/.test(l.id)))
  const bytes=gunzipSync(readFileSync('public/'+def.models.tianhe.path))
  const model=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)).toString())
  for(const node of model.nodes)for(const [, ,key] of node.extras?.sourceSpans??[])
    assert(!/\.n(27|28|29|234|239|240)\./.test(key),key)
})

test('A saved hall visit returns to the lobby, while saves on the lower floor stay in place',async()=>{
  await ready()
  const w=new World(def)
  try{
    w.run({type:'travel',id:id+'family'});w.advance(12)
    const previous=w.save()
    previous.version=previous.compatibility='08ae0e7bb4d69c74aa02e182ee4b05d0282e3169d08401b693166aa78b1dd780'
    previous.state.actor.returnPoint={p:at(3.68,-3,34.12),yaw:0,pitch:0}
    assert.equal(w.resume(previous),'upgrade')
    assert.equal(w.actor.returnPoint,null)
    assert.equal(w.state.flags['layout.tianhe'],2)
    assert(dist(w.actor.p,previous.state.actor.p)<.04)
    const s=previous.state
    s.actor.p=at(3.68,-3,34.12);s.lastSafe={p:[...s.actor.p],yaw:0,pitch:0}
    s.inside=['player/district.tianhe.hall.zone'];s.settled=[...s.inside]
    s.actor.destination=id+'hall'
    assert.equal(w.resume(previous),'upgrade')
    w.advance(15)
    assert(w.actor.grounded&&dist(w.actor.p,at(0,-14.6,.615))<.04)
    assert.equal(w.actor.destination,null)
    assert.equal(s.actor.destination,id+'hall')
    assert.deepEqual(s.inside,['player/district.tianhe.hall.zone'])
    w.load(w.save())
  }finally{w.dispose()}
})
