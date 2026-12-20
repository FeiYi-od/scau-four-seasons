// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {surfaceFor} from '../src/content/surface'
import type {Vec} from '../src/content/schema'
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
