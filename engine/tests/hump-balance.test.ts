// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import type {Vec} from '../src/content/schema'
import {ready} from '../src/kernel/physics'
import {HZ,rest,type Save} from '../src/kernel/protocol'
import {replay} from '../src/kernel/replay'
import {World} from '../src/kernel/world'
import {parkingPose} from '../src/systems/chassis'
import {vehicleBody} from '../src/systems/riding'
import {amplitude,balanceWindow,losingBalance,rebalance} from '../src/systems/riderBalance'
import {riderImpulse,riderRise} from '../src/systems/humpWork'

const campus=compile(loadSources('campus'),'campus')
await ready()

// Start on real grade, use the public mount and movement commands. No
// forced speed, artificial frame tilt or injected collision event.
function descend(id:string,z=482.1,forward=1){
  const w=new World(campus,true),p=w.physics,s=w.defs.get(id)!.ride!
  const x=600,y=p.speedHumps.find(h=>h.center[0]===628)!.ground!(x,z),yaw=-Math.PI/2
  const start:Vec=[x,y,z]
  p.ensure(start);p.world.step()
  const fit=parkingPose(p,w.defs.get(id)!,start,yaw)!
  w.run({type:'debug.pose',p:[x-s.seat[2],y+.10,z-.75],yaw:Math.PI,pitch:-.32},'debug')
  w.run({type:'debug.place',id,p:vehicleBody(fit.p,s,yaw,fit.pitch,fit.roll),yaw},'debug')
  w.advance(24)
  w.load(w.save()) // Record only player commands from this point.
  w.run({type:'use'})
  w.advance(255)
  assert.equal(w.actor.riding,id)
  w.run({type:'move',forward,right:0})
  return w
}

test('two-wheel balance / loaded tyre rise, grade, wetness and speed govern the impulse',()=>{
  const get=(id:string)=>campus.entities.find(e=>e.id==='fleet.'+id)!
  const flat={loose:0,heights:[0,0,0,0] as [number,number,number,number]}
  const raised={...flat,heights:[.012,.012,0,0] as typeof flat.heights}
  assert.equal(riderRise(flat,raised),.012)
  assert.equal(riderRise(raised,flat),0)
  assert.equal(riderRise({...flat,loose:3},raised),0)
  assert.equal(riderRise(flat,{...raised,loose:3}),0)
  const hit=(id:string,speed=7,grade=0,wet=0)=>riderImpulse(get(id),.012,speed,grade,wet)
  assert.equal(hit('cycle',3),0)
  assert(hit('cycle',7,-.06)>hit('cycle',7,.06))
  assert(hit('blue',7,0,.16)>hit('blue',7))
  for(const id of ['cart','zijing','coach.yuehan'])assert.equal(hit(id,15),0)
})

test('two-wheel balance / a last catch needs ground contact and works on either side',()=>{
  const w=new World(campus,true)
  try{
    const v={...w.state.vehicles['fleet.blue'],speed:8}
    for(const side of [-1,1]){
      const swing={angle:side*.16,rate:side*.52,outside:balanceWindow}
      const step=(right:number,brake=false,air=0)=>rebalance(swing,0,
        {...v,axles:{front:0,rear:0,air}},{...rest(),forward:1,right,brake})!
      assert(losingBalance(step(0),swing.angle))
      assert(!losingBalance(step(-side),swing.angle))
      assert(!losingBalance(step(0,true),swing.angle))
      assert(amplitude(step(-side))<amplitude(step(0)))
      assert(amplitude(step(side))>amplitude(step(0)))
      assert.deepEqual(step(-side,false,1),step(0,false,1))
      assert.deepEqual(step(0,true,3),step(0,false,3))
    }
  }finally{w.dispose()}
})

test('two-wheel balance / closely spaced hub rises compound, separated rises settle',()=>{
  const w=new World(campus,true)
  try{
    const v={...w.state.vehicles['fleet.blue'],speed:8},m={...rest(),forward:1}
    const series=(spacing:number)=>{
      let swing
      for(let i=0;i<4;i++){
        if(i)for(let j=0;j<spacing;j++)swing=rebalance(swing,0,v,m)
        swing=rebalance(swing,.48,v,m)
      }
      assert(swing)
      return amplitude(swing)
    }
    assert(series(6)>.18)
    assert(series(HZ*4)<.07)
  }finally{w.dispose()}
})

// Deliberately steer away from each lean, starting at the second group.
// Change the input only at crossings, so the public recording can replay it.
function overcorrect(w:World){
  const a=w.actor,angle=a.weave?.angle??0
  if(a.p[0]<654||(a.sway??0)<.25||a.transition||!a.riding)return
  const right=Math.abs(angle)>.015?Math.sign(angle):0
  if(right!==a.motion.right)w.run({type:'move',forward:1,right})
}

for(const id of ['fleet.blue','fleet.cycle']){
  const passive=id==='fleet.blue'
  test('Zijing descent / '+id+' can ride out the strips at full speed with little residual sway',()=>{
    // For the e-bike, ease over the first hill, then reach the same
    // speed before the strips as the uninterrupted descent below.
    const w=descend(id,482.1,passive ? .7 : 1)
    try{
      let low=0,high=0,peak=0,checked=false
      for(let i=0;i<20*HZ&&w.actor.p[0]<685;i++){
        if(w.actor.p[0]>=635&&w.actor.motion.forward!==1)w.run({type:'move',forward:1,right:0})
        if(!checked&&w.actor.p[0]>=653){
          assert.equal(w.state.vehicles[id].speed,w.defs.get(id)!.ride!.maxSpeed)
          if(passive)assert(!w.actor.weave)
          checked=true
        }
        w.advance(1)
        if(w.actor.p[0]<654)continue
        const roll=w.state.vehicles[id].roll
        low=Math.min(low,roll);high=Math.max(high,roll)
        peak=Math.max(peak,w.actor.sway??0)
      }
      assert(checked&&w.actor.p[0]>=685&&low<-.08&&high>.08)
      assert(peak>.7&&(w.actor.sway??0)<peak*.25)
      assert.equal(w.actor.riding,id)
      assert(!w.actor.transition&&!w.state.vehicles[id].fall)
    }finally{w.dispose()}
  })

  const cause=passive?'consecutive impacts at full throttle without steering':'repeated overcorrection'
  test('Zijing descent / '+id+' can recover late or fall after '+cause,()=>{
    const w=descend(id),copy=new World(campus,true)
    try{
      const seq=w.events.seq,stages:Save[]=[]
      let danger:Save|undefined,checked=false,low=0,high=0
      for(let i=0;i<15*HZ;i++){
        if(!passive)overcorrect(w)
        if(!checked&&w.actor.p[0]>=653){
          assert.equal(w.state.vehicles[id].speed,w.defs.get(id)!.ride!.maxSpeed)
          assert(w.actor.weave&&amplitude(w.actor.weave)>.005)
          checked=true
        }
        if(checked&&!w.actor.transition&&w.actor.riding){
          const v=w.state.vehicles[id]
          low=Math.min(low,v.roll);high=Math.max(high,v.roll)
          if(passive)assert(!w.actor.motion.right&&!w.actor.motion.brake&&w.actor.motion.forward===1)
        }
        if(!danger&&(w.actor.weave?.outside??0)>1)danger=w.save()
        w.advance(1)
        const a=w.actor
        if(!stages.length&&a.sway&&a.sway>.28)stages.push(w.save())
        if(stages.length===1&&a.transition?.tip){
          assert(a.p[0]>662&&a.p[0]<670&&!a.weave&&!a.sway)
          stages.push(w.save())
          w.run({type:'cancel'})
          assert.equal(w.actor.transition?.reversing,false)
        }
        if(a.stumble){stages.push(w.save());break}
      }
      assert.equal(stages.length,3)
      assert(checked&&low<-.1&&high>.1)
      assert(danger)
      // Same late state, one short corrective input, then release.
      for(const brake of [false,true]){
        copy.load(danger)
        const right=brake?0:-Math.sign(copy.actor.weave!.angle)
        copy.run({type:'move',right,forward:brake?0:1,brake})
        copy.advance(25)
        copy.run({type:'move',right:0,forward:1})
        copy.advance(2*HZ)
        assert.equal(copy.actor.riding,id)
        assert(!copy.actor.transition&&!copy.state.vehicles[id].fall)
        assert((copy.actor.sway??0)<.35)
      }
      assert(!w.actor.riding&&!w.actor.transition)
      assert.equal(w.state.vehicles[id].fall?.phase,'loose')
      assert.equal(w.actor.stumble?.host,id)
      assert(w.physics.object(id).isDynamic())
      w.advance(HZ*5)
      assert(!w.actor.stumble)
      assert.equal(w.state.vehicles[id].fall?.phase,'down')
      const events=w.events.since(seq).events
      const tip=events.find(e=>e.type==='vehicle.tipping')!
      assert.equal(tip.cause,events.find(e=>e.type==='vehicle.dismounted')!.id)
      assert.equal(events.find(e=>e.type==='vehicle.fallen')!.cause,tip.id)
      assert.equal(w.focus()?.id,id)
      for(const data of stages){
        copy.load(data)
        while(copy.state.tick<w.state.tick){
          if(!passive)overcorrect(copy)
          copy.advance(1)
        }
        assert.equal(copy.state.vehicles[id].fall?.phase,'down')
        assert(!copy.actor.riding&&!copy.actor.stumble)
      }
      if(id==='fleet.blue'){
        // Unrelated loose props can settle a few ulps differently when
        // reloading the entire campus. Compare all rider and frame state.
        const {snapshot}=replay(campus,w.recording),end=w.save()
        assert.deepEqual(snapshot.state.actor,end.state.actor)
        assert.deepEqual(snapshot.state.vehicles[id],end.state.vehicles[id])
        assert.deepEqual(snapshot.objects[id],end.objects[id])
        const bad=structuredClone(stages[0])
        bad.state.actor.weave!.outside=-.001
        assert.throws(()=>copy.load(bad),/invalid-vehicle/)
        bad.state.actor.weave!.outside=0
        bad.state.actor.weave!.rate=NaN
        assert.throws(()=>copy.load(bad),/invalid-vehicle/)
        bad.state.actor.weave=stages[0].state.actor.weave
        bad.state.actor.sway=2
        assert.throws(()=>copy.load(bad),/invalid-vehicle/)
      }
      const use=w.run({type:'use'})
      assert(use.some(e=>e.type==='vehicle.righting'),JSON.stringify(use))
      w.advance(4*HZ)
      assert(!w.state.vehicles[id].fall&&!w.actor.righting)
      w.run({type:'ride',id})
      w.advance(4*HZ)
      assert.equal(w.actor.riding,id)
    }finally{copy.dispose();w.dispose()}
  })
}

test('Zijing descent / braking before the table or riding outside the strip keeps both riders mounted',()=>{
  for(const [z,brake] of [[482.1,true],[486.1,false]] as const){
    const id=brake?'fleet.blue':'fleet.cycle',w=descend(id,z)
    try{
      const v=w.state.vehicles[id]
      if(brake){
        w.advance(3*HZ)
        assert(w.actor.p[0]<622)
        w.run({type:'move',forward:0,right:0,brake:true})
        for(let i=0;i<2*HZ&&v.speed>12/3.6;i++)w.advance(1)
        w.run({type:'move',forward:12/3.6/w.defs.get(id)!.ride!.maxSpeed,right:0})
      }
      for(let i=0;i<22*HZ&&w.actor.p[0]<663;i++)w.advance(1)
      assert(w.actor.p[0]>=663)
      assert.equal(w.actor.riding,id)
      assert(!w.actor.sway&&!w.actor.transition&&!v.fall)
    }finally{w.dispose()}
  }
})
