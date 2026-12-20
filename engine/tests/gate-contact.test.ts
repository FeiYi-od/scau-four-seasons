// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import {Navigation} from '../src/systems/route'
import {latheBounds} from '../src/content/lathe'
import {plane} from '../src/kernel/math'
import {gateObjects} from '../src/adapters/gate'

await ready()
const def=compile(loadSources('campus'),'campus')
const fixtures=gateObjects()
const gate='campus.gate'

test('gate contact / 24 fixtures retain a unique source path, face ranges and a physical surface',()=>{
  const w=new World(def,true)
  try{
    w.run({type:'travel',id:gate});w.advance(24)
    assert.equal(fixtures.entities.length,24)
    const hosts=new Set(Object.values(def.atlas!.fragments!).flat().map(row=>row[3]))
    assert.equal(hosts.size,24)
    for(const [i,{id,p:[x,y,z],body:b}] of fixtures.entities.entries()){
      assert(hosts.has(id)&&JSON.stringify(def.index[id]).includes('gate-profiles.json#/profiles/'+i))
      assert(b?.shape==='lathe'&&b.surface==='stone'&&b.mode==='fixed')
      const {min,r}=latheBounds(b),top=b.profile.at(-1)![0]
      const g=w.physics
      g.ensure([x,y,z])
      const base=g.support([x,y+min,z],.095,.15,[id])!
      assert(base&&Math.abs(base.y-y-min)<.033,id+' base '+base?.y)
      const floor=g.support([x,y+top,z],.45,.13)!
      assert.equal(floor?.id,id)
      assert(Math.abs(floor.y-y-top)<.002,id+' centreline '+floor.y)
      const side=g.cast([x,y,z+r+.08],[x,y,z],.015,['player'])
      assert.equal(side?.id,id)
    }
    assert(w.physics.canStand(w.actor.p))
  }finally{w.dispose()}
})

test('gate contact / guidance accounts for the selected chassis, without changing the world or streaming pages',()=>{
  for(const id of ['fleet.blue','fleet.yellow','fleet.street.teaching-hatch','fleet.coach.yuehan']){
    const w=new World(def)
    try{
      w.advance(10)
      w.run({type:'summon',id})
      const events=w.run({type:'ride',id})
      assert(w.actor.transition,JSON.stringify(events))
      w.advance(w.actor.transition.duration+2)
      assert.equal(w.actor.riding,id)
      const nav=new Navigation(w)
      const before=()=>JSON.stringify([w.state,w.events.seq,Array.from(w.physics.stream!.active.keys())])
      const snapshot=before()
      const route=nav.to(gate)
      assert(route.reachable,id)
      const gap=plane(route.points.at(-1)!,w.position(gate))
      if(w.defs.get(id)!.ride!.cabin){
        assert(route.approach&&gap>1&&route.advisory?.code==='route.clearance',id+' '+JSON.stringify({gap,advisory:route.advisory}))
        // A nearby foot ramp is above the coach's street. Do not send the
        // driver up its side or replace the actual warning with a stop here.
        assert(route.parking&&plane(route.parking,route.points.at(-1)!)<20,id)
        assert(plane(route.advisory.at,route.points.at(-1)!)<.1,id)
      }else assert(!route.approach&&gap<.06,id)
      const onFoot=nav.to(gate,w.actor.p,'walk')
      assert(onFoot.reachable&&!onFoot.approach)
      assert.equal(snapshot,before())
    }finally{w.dispose()}
  }
})

test('gate contact / the Chashan turn gives the actual swept chassis room without forbidding tight cells',()=>{
  const w=new World(def)
  try{
    w.advance(24)
    w.run({type:'summon',id:'fleet.blue'})
    w.run({type:'ride',id:'fleet.blue'})
    w.advance(w.actor.transition!.duration+3)
    const nav=new Navigation(w),road=nav.outdoor!,plan=nav.to('campus.chashan')
    assert(plan.reachable&&!plan.approach&&!plan.parking)
    const body=w.defs.get('fleet.blue')!.body!
    assert(body.shape==='box')
    const diagonal=Math.hypot(body.size[0],body.size[2])/2
    let margin=Infinity
    for(const e of fixtures.entities){
      const b=e.body!
      assert(b.shape==='lathe')
      const r=latheBounds(b).r
      for(let i=1;i<plan.points.length;i++){
        const [x,,z]=plan.points[i-1],q=plan.points[i],dx=q[0]-x,dz=q[2]-z
        const t=Math.max(0,Math.min(1,((e.p[0]-x)*dx+(e.p[2]-z)*dz)/(dx*dx+dz*dz||1)))
        margin=Math.min(margin,Math.hypot(x+dx*t-e.p[0],z+dz*t-e.p[2])-r)
      }
    }
    assert(margin>diagonal+.35,String(margin))
    const k=road.roads.cell(-144,545),sweep=new Set([k])
    assert(road.allowed(k,{riding:true,sweep}))
    assert(!road.allowed(k,{riding:true,avoid:sweep}))
    assert(road.clear(road.point(k),road.point(k),{sweep}))
  }finally{w.dispose()}
})
