// SPDX-License-Identifier: MIT
// Two repeatable, ordinary-input routes through a real water volume.
// Test fixtures only. Neither vehicle behaviour nor the runtime names a lake.
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import R from '@dimforge/rapier3d-compat'
import {compile} from '../../src/content/compiler'
import {loadSources} from '../../src/content/load'
import type {Entity} from '../../src/content/schema'
import type {Fact} from '../../src/kernel/events'
import {dist,vadd} from '../../src/kernel/math'
import {ready} from '../../src/kernel/physics'
import {HZ} from '../../src/kernel/protocol'
import {World} from '../../src/kernel/world'
import {forkPoint,toVehicle,vehicleFoot} from '../../src/systems/riding'
import {designs} from './vehicle-designs'

await ready()
const out=process.env.QA_OUT??'local/bike-lanes',selected=process.argv.slice(2)
const def=compile(loadSources('campus'),'campus')
const bikes=designs(def.entities).filter(e=>e.ride&&!e.ride.cabin&&!e.ride.cart&&(!selected.length||selected.includes(e.view!.asset!)))
assert(bikes.length&&selected.every(id=>bikes.some(e=>e.view?.asset===id)))
const w=new World(def),p=w.physics,initial=w.save()
const move=(forward:number,brake=false)=>({type:'move' as const,forward,right:0,brake})
const view=(deg:number)=>({type:'look' as const,yaw:deg*Math.PI/180,pitch:-.085})

function ride(bike:Entity,slope:boolean){
  const id=bike.id,s=bike.ride!,r=s.wheelRadius
  w.load(initial)
  w.run({type:'travel',id:'arena.point.north'},'player')
  w.run({type:'travel',id:'campus.ningyin'},'player')
  w.advance(34)
  if(slope){
    w.request(view(54),'player')
    w.request({...move(1),sprint:true},'player')
    w.advance(682)
    w.request(move(0),'player')
    w.advance(40)
  }
  w.request(view(slope?57:118),'player');w.advance(34)
  w.run({type:'summon',id},'player');w.advance(9)
  w.run({type:'use'},'player')
  assert.equal(w.actor.transition?.host,id)
  w.advance(300)
  const v=w.state.vehicles[id],from=w.actor.p,outer=new R.Ball(r+.018),inner=new R.Ball(r-.02)
  let wet=0,depth=0,air=0,detach=0,unloaded=0,buried=0,lost=0,maxStep=0
  const errors:Fact[]=[]
  function run(n:number,d:number,stop?:()=>boolean){
    w.request(move(d,!d),'player')
    for(let i=0;i<n;i++){
      const at=w.actor.p
      for(const event of w.step())if(['vehicle.impact','actor.blocked','actor.recovered','vehicle.scraped','command.rejected','swim.started'].includes(event.type))
        errors.push(event)
      const foot=vehicleFoot(w.position(id),s,v.yaw,v.pitch,v.roll)
      detach=Math.max(detach,dist(w.actor.p,foot))
      maxStep=Math.max(maxStep,dist(at,w.actor.p))
      if(w.actor.riding!==id)lost++
      if(w.actor.water){wet++;depth=Math.max(depth,w.actor.water.depth)}
      const airborne=v.axles?.air??0
      if(airborne===3)air++
      // Both hubs are resolved from the authored frame and current pose.
      // The 18/20 mm spheres are witnesses, never added to the scene.
      for(const [i,hub] of [forkPoint(s,s.frontHub!,v.steer),s.rearHub!].entries()){
        const centre=vadd(foot,toVehicle(hub,v.yaw,v.pitch,v.roll))
        if(!(airborne&(1<<i))&&!p.blocked(centre,outer,[id,'player']))unloaded++
        if(p.blocked(centre,inner,[id,'player']))buried++
      }
      if(stop?.())break
    }
  }
  run(750,1,()=>(w.actor.water?.depth??0)>=(slope?1.01:1.34))
  run(50,0)
  const deepestStop=w.actor.p
  // The pedal bike takes longer to back up under drag. Release the throttle
  // one input tick ahead of the shallows based on the actual rate of ascent.
  const reverseStart=w.state.tick
  let prior=w.actor.water?.depth??0
  run(36*HZ,-1,()=>{
    const depth=w.actor.water?.depth??0
    const leaving=depth-Math.max(0,prior-depth)<.05
    prior=depth
    return wet>0&&leaving
  })
  const reverseTicks=w.state.tick-reverseStart
  run(60,0)
  return {id,slope,from,deepestStop,end:w.actor.p,remaining:w.actor.water?.depth??0,reverseTicks,speed:v.speed,
    wet,depth,air,detach,unloaded,buried,lost,maxStep,errors}
}

const rows=[]
try{
  for(const slope of [true,false])for(const bike of bikes)rows.push(ride(bike,slope))
}finally{w.dispose()}
mkdirSync(out,{recursive:true})
writeFileSync(out+'/bike-water.json',JSON.stringify(rows,null,2))
for(const q of rows){
  console.log(q.id,q.slope?'slope':'drop',q.depth.toFixed(3),'m →',q.remaining.toFixed(3),'m',q.air,'airborne ticks')
  assert(q.depth>=(q.slope?1:1.3)&&q.remaining<.05&&Math.abs(q.speed)<.01&&q.detach<.0001&&
    !q.errors.length&&!q.lost&&!q.unloaded&&!q.buried,JSON.stringify(q))
}
