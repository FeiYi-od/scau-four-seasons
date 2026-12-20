// SPDX-License-Identifier: MIT
// Drive away from a linked garage with the same commands a person uses.
// Starts on foot at the authored approach. Neither vehicle nor neighbours
// are teleported. A separate probe records the old shell's actual blockers.
import {strict as assert} from 'node:assert'
import {readFileSync,writeFileSync} from 'node:fs'
import R from '@dimforge/rapier3d-compat'
import {compile} from '../../src/content/compiler'
import {loadSources} from '../../src/content/load'
import {surfaceFor} from '../../src/content/surface'
import type {Vec} from '../../src/content/schema'
import {World} from '../../src/kernel/world'
import {ready} from '../../src/kernel/physics'
import {HZ} from '../../src/kernel/protocol'
import {look,plane,forward,vadd,xyz,rot} from '../../src/kernel/math'
import {fitWheels,vehicleClearance,vehicleQ} from '../../src/systems/riding'

import {garageSteering,type GarageRoute as Route} from '../qa/garage-control'

type Unit={id:string;key:string;p:Vec;yaw:number;bakedP:Vec;bakedYaw?:number;approach:Vec;entry:Vec;exit:number
  contacts:number[][];obstacles:number[]
  origin?:{name:string;site:string;parking?:{exitBearing:number;straight:number}}}
const [out,...flags]=process.argv.slice(2)
const launch=flags.includes('--launch'),coast=launch||flags.includes('--coast')
const selection=flags.filter(f=>!['--coast','--launch'].includes(f))
assert(out,'fleet-exit.ts output.json [--coast|--launch] [key ...]')
const source=JSON.parse(readFileSync('content/vehicles/commuter.json','utf8'))
const targets=(source.units as Unit[]).filter(u=>u.origin?.parking&&(!selection.length||selection.includes(u.key)))
assert(targets.length&&(!selection.length||targets.length===selection.length),'Unknown or repeated keys')
await ready()
const def=compile(loadSources('campus'),'campus')
assert.equal(def.atlas?.geometry.sha256,source.geometry)
assert.equal(def.atlas?.contact.sha256,source.fittedContact)
const round=(n:number)=>+n.toFixed(4)
function coastProbe(w:World,u:Unit,aisle:boolean){
  const v=w.state.vehicles[u.id],e=w.defs.get(u.id)!
  assert(e.body?.shape==='box')
  const hull=new R.Cuboid(...e.body.size.map(d=>d*.5) as Vec)
  const radius=Math.hypot(...e.body.size)*.5
  const staticBikes=w.rides.filter(b=>b.id!==u.id).map(b=>{
    assert(b.body?.shape==='box')
    const state=w.state.vehicles[b.id]
    return {p:w.position(b.id),q:rot(vehicleQ(state.yaw,state.pitch,state.roll)),
            box:new R.Cuboid(...b.body.size.map(d=>d*.5) as Vec),radius:Math.hypot(...b.body.size)*.5}
  })
  // The controlled test leaves at walking pace inside a garage. --launch
  // deliberately lets go at full acceleration towards the opposite wall.
  const power=aisle&&!launch?1.1/e.ride!.maxSpeed:1
  w.run({type:'move',forward:u.exit*power,right:0})
  for(let t=0;t<162&&plane(w.actor.p,u.p)<1.45;t+=4)w.advance(4)
  const release=plane(w.actor.p,u.p),commandTick=w.state.tick
  const hits:string[]=[],samples=[]
  const events=w.run({type:'use'})
  assert(!events.some(e=>e.type==='command.rejected'))
  let start=0,odometer=0,nearest=Infinity,playerClearance=Infinity
  for(let i=0;i<30*HZ;i++){
    const batch=w.step()
    for(const e of batch){
      if(e.type==='vehicle.dismounted'){start=w.state.tick;odometer=v.odometer}
      if(/blocked|cancel|impact|scraped/.test(e.type))hits.push([e.type,e.subject,e.target].join('/'))
    }
    if(!start)continue
    const p=w.position(u.id),q=rot(vehicleQ(v.yaw,v.pitch,v.roll))
    // Bounding discs are too coarse for adjacent angled bicycles. Use
    // them only to reject far-away candidates. Query Rapier's oriented
    // hulls and the actual dismounted player's capsule at every tick.
    for(const b of staticBikes){
      if(plane(p,b.p)-b.radius-radius>Math.min(30,nearest))continue
      const hit=hull.contactShape(xyz(p),q,b.box,xyz(b.p),b.q,30)
      if(hit)nearest=Math.min(nearest,hit.distance)
    }
    const player=w.physics.object('player').collider(0)
    const hit=player.contactShape(hull,xyz(p),q,30)
    if(hit)playerClearance=Math.min(playerClearance,hit.distance)
    if(i%45===0||!v.coast)samples.push({tick:w.state.tick-start,p:p.map(round),speed:round(v.speed)})
    if(!v.coast)break
  }
  assert(start&&!w.actor.riding&&!w.actor.transition,'failed to dismount')
  assert(!v.coast&&v.speed===0,'did not stop within 30 seconds')
  assert(Number.isFinite(nearest)&&Number.isFinite(playerClearance),'missing proximity evidence')
  assert(!w.rides.some(e=>e.id!==u.id&&w.state.vehicles[e.id].odometer>0),'moved another vehicle')
  return {power,release:round(release),coastDistance:round(v.odometer-odometer),total:round(v.odometer),
          ticks:w.state.tick-start,seconds:round((w.state.tick-start)/HZ),fromUse:w.state.tick-commandTick,
          playerClearance:round(playerClearance),bikeClearance:round(nearest),hits,samples}
}
function original(u:Unit,w:World){
  const h=w.physics,e=w.defs.get(u.id)!,yaw=u.bakedYaw??u.yaw
  h.refresh(u.bakedP)
  h.ensure(u.bakedP)
  return [-1,0,1].map(distance=>{
    const q=vadd(u.bakedP,forward(yaw),distance)
    const fit=fitWheels(h,e,q,yaw,0,true)
    const hit=fit?vehicleClearance(h,e,fit.p,yaw,fit.pitch,0,true,0,
      source.units.filter((r:Unit)=>r.origin).map((r:Unit)=>r.id)):'unsupported'
    return {distance,p:q,support:h.support(q,.25,.3)?.id,foot:fit?.p,blocker:hit}
  })
}

// Simple path-following test driver. At each line target only the steering
// and pedal commands change. All turns, kerbs, slopes, contacts and stopping
// remain the responsibility of the live World.
function driveRoute(w:World,u:Unit,route:Route){
  const steering=garageSteering(route)
  const machine=w.state.vehicles[u.id],start=w.state.tick
  const throttle=2/w.defs.get(u.id)!.ride!.maxSpeed
  let index=0,stopped=0,last=-1
  const trace=[],blocked:string[]=[]
  for(let frame=-12;frame<=100*HZ;frame+=3){
    const update=steering(w.actor.p,machine.yaw)
    if(!update){index=route.stages.length;break}
    const {stage,right}=update
    index=update.index
    const events=w.run({type:'move',forward:frame<0?0:throttle,right})
    events.push(...w.step(),...w.step())
    for(const e of events)if(e.type==='actor.blocked')blocked.push(e.target??'?')
    stopped=Math.abs(machine.speed)<.001&&frame>30?stopped+1:0
    if(frame%36===0||last!==index||stopped>4)
      trace.push({tick:w.state.tick-start,phase:stage.name,p:w.actor.p.map(round),
                  yaw:round(machine.yaw),speed:round(machine.speed),steer:round(right)})
    last=index
    if(stopped>4)break
  }
  const [x,,z]=w.actor.p
  const road=(surfaceFor(def)?.roads?.at(x,z)??0)&63
  return {trace,blocked,complete:index===route.stages.length,road,position:w.actor.p,
          distance:round(machine.odometer),ticks:w.state.tick-start}
}
const rows=[]
for(const u of targets){
  const w=new World(def,true),drive=u.origin!.parking!
  const start=u.entry,trace=[],blocked:string[]=[]
  let error='',d=0
  let stopping,trip
  const route:Route|undefined=source.summary.sites?.[u.origin!.site]?.route
  const previous=original(u,w)
  try{
    w.run({type:'debug.pose',p:start,yaw:look(start,u.approach)},'debug')
    w.advance(6)
    w.run({type:'move',forward:.58,right:0})
    for(let step=0;step<95&&plane(w.actor.p,u.approach)>.13;step++)w.step()
    w.run({type:'move',forward:0,right:0})
    w.advance(12)
    w.run({type:'look',yaw:look(w.actor.p,u.p),pitch:-.37})
    assert.equal(w.focus()?.id,u.id,'wrong vehicle in focus')
    const plan=w.boarding(u.id)
    if(typeof plan==='string')throw Error(plan)
    w.run({type:'use'})
    w.advance(plan.duration+2)
    assert.equal(w.actor.riding,u.id)
    if(coast){
      stopping=coastProbe(w,u,!!route)
      d=stopping.total
      assert(stopping.release>=1.4,'failed to drive')
      // In the deliberate runaway case, log contacts with static geometry
      // separately. Never allow a strike on a person or a parked unit.
      assert(stopping.hits.every(hit=>launch&&hit.startsWith('vehicle.scraped/'+u.id+'/surface.')),
        'unexpected collision while rolling')
      assert(stopping.bikeClearance>0&&stopping.playerClearance>0,'inspect swept clearance')
    }else if(route){
      trip=driveRoute(w,u,route)
      d=trip.distance
      assert.equal(w.actor.riding,u.id)
      assert(trip.complete&&trip.road>0&&trip.road<=13,'did not reach the public road')
      assert.equal(trip.blocked.length,0,'obstruction on the exit path')
      assert(!w.rides.some(e=>e.id!==u.id&&w.state.vehicles[e.id].odometer>0),'moved another vehicle')
    }else{
      const v=w.state.vehicles[u.id]
      // Take the tight corner in reverse. Apply steering only after the
      // frontage is clear. Hold the intended bearing for the rest of the run.
      const startTick=w.state.tick
      for(let frame=-12;frame<=10*HZ&&d<10;frame+=3){
        const angle=v.yaw-drive.exitBearing
        const diff=Math.atan2(Math.sin(angle),Math.cos(angle))
        const right=d<drive.straight?0:Math.max(-1,Math.min(1,diff*2.5))*u.exit
        const throttle=u.exit<0?-.9:.48
        const events=w.run({type:'move',forward:frame<0?0:throttle,right})
        for(let k=0;k<3;k++)events.push(...w.step())
        for(const e of events)if(e.type==='actor.blocked')blocked.push(e.target??'?')
        d=plane(w.actor.p,u.p)
        if(frame%24===0||d>=10)trace.push({tick:w.state.tick-startTick,p:w.actor.p.map(round),yaw:round(v.yaw),speed:round(v.speed),distance:round(d)})
        if(frame>=90&&Math.abs(v.speed)<.0001)break
      }
      assert.equal(w.actor.riding,u.id)
      assert(d>=10,'did not reach 10m')
      assert(!blocked.length,'obstruction on the exit path')
      assert(!w.rides.some(e=>e.id!==u.id&&w.state.vehicles[e.id].odometer>0),'moved another vehicle')
    }
  }catch(e){error=String(e)}
  finally{w.dispose()}
  console.log(u.key,round(d),trip?.road?'road '+trip.road:'',blocked.join(','),error,
    stopping?.hits.length?stopping.hits.length+' static scrapes':'')
  rows.push({id:u.id,name:u.origin!.name,sourceProbe:previous,contacts:u.contacts,obstacles:u.obstacles,
             p:u.p,exit:u.exit,distance:round(d),blocked,error,trace,stopping,trip})
}
const failed=rows.filter(x=>x.error).length
const result={world:def.version,geometry:source.geometry,contact:source.fittedContact,coast,launch,failed,rows}
writeFileSync(out,JSON.stringify(result,null,2)+'\n',{flag:'wx'})
assert(!failed,failed+' blocked units')
