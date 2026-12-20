// SPDX-License-Identifier: MIT
// Check the surveyed coach positions on the actual contact stream. Test the
// walk *with* the parked vehicle collider, then probe the empty travel lane.
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {compile} from '../../src/content/compiler'
import {loadSources} from '../../src/content/load'
import {SurfaceData,surfaceFor,registerSurface} from '../../src/content/surface'
import {ready} from '../../src/kernel/physics'
import {World} from '../../src/kernel/world'
import {HZ} from '../../src/kernel/protocol'
import {RoadPlanner} from '../../src/systems/roadPlanner'
import {parkingPose} from '../../src/systems/chassis'
import {vehicleClearance,toVehicle,vehicleBody} from '../../src/systems/riding'
import {vadd,look,plane,dist} from '../../src/kernel/math'
import type {Entity,Vec} from '../../src/content/schema'

type Unit={id:string;key:string;name:string;bakedP:Vec;bakedYaw:number}
const [source,projection,model,out,report]=process.argv.slice(2)
const read=(f:string)=>JSON.parse(readFileSync(f,'utf8'))
assert(out&&report,'coach-park.ts coach-raw.json contact-root coach.json parked.json report.json')
const stock=read(source),spec=read(model)
const atlas=read(join(projection,'content/campus/atlas.json'))
const volume=readFileSync(join(projection,'public/campus/surface.bin.gz'))
assert.equal(createHash('sha256').update(volume).digest('hex'),atlas.contact.sha256)
assert.equal(stock.geometry,atlas.geometry.sha256)
const def=compile(loadSources('campus'),'campus')
assert.equal(def.atlas?.geometry.sha256,stock.geometry)
def.entities=def.entities.filter(e=>!e.id.startsWith('fleet.coach.'))
const old=surfaceFor(def)!
const raw=gunzipSync(volume)
assert.equal(createHash('sha256').update(raw).digest('hex'),stock.projectedRawSha256)
const surface=new SurfaceData(raw,old.roads,old.cover)
const planner=new RoadPlanner(surface)
registerSurface(def,surface)
await ready()
const w=new World(def),h=w.physics
const rnd=(x:number)=>+x.toFixed(6),vec=(q:Vec)=>q.map(rnd) as Vec
const road=(q:Vec)=>surface.roads!.at(q[0],q[2])&63
const outdoor=(q:Vec)=>planner.surfaceAt(q[0],q[2])
const template=def.entities.find(e=>e.ride)!
function vehicle(u:Unit):Entity{
  const {track,axleLength,box,frontHub,rearHub,wheelRadius,steeringAxis,steeringPivot,seat,foot,grip}=spec
  const ride={...template.ride!,track,wheelbase:axleLength,frontHub,rearHub,wheelRadius,steeringAxis,steeringPivot,
    seat,foot,grip,offset:[0,box.size[1]/2,0] as Vec}
  delete ride.clearance;delete ride.pedals
  return {id:u.id,name:u.name,p:u.bakedP,yaw:u.bakedYaw,ride,body:{mode:'kinematic',shape:'box',size:box.size}}
}
function floor(t:Vec,up=.36,down=.54){
  h.ensure(t)
  const hit=h.support(t,up,down)
  if(hit)return [t[0],hit.y+.01,t[2]] as Vec
}
function sample(q:Vec,yaw:number,x:number,z:number){
  return vadd(q,toVehicle([x,0,z],yaw,0))
}

function route(u:Unit,p:Vec){
  const yaw=u.bakedYaw
  // Both doors have paved shoulders. Choose a route to the driver's left
  // side on the traffic lane, with the entire hull present in the physics.
  const controls=u.key==='yuehan'?[[-2.7,24],[-2.7,6],[-1.77,4],[-1.77,-2.04],[-1.77,-3.28]]:
    [[-4.7,-28],[-4.7,-8],[-3.02,-3.28],[-1.77,-3.28]]
  return controls.map(([x,z],i)=>{
    const q=sample(p,yaw,x,z)
    if(!i){
      const k=planner.roads.cell(q[0],q[2])
      const start=planner.point(k),kind=road(start)
      const trail=planner.route(w.actor.p,start,{radius:.1,startRadius:4.25})
      assert(planner.allowed(k)&&kind>0&&kind<=13,'not a main road '+start+' '+kind)
      assert(trail&&trail.endGap<.1,'no connection to the global graph')
      return vec(start)
    }
    const at=floor([q[0],outdoor(q),q[2]])
    assert(at&&h.canStand(at),'no standing support '+q)
    return vec(at)
  })
}
const units=(stock.units as Unit[]).map(u=>{
  const e=vehicle(u),yaw=u.bakedYaw
  h.refresh(u.bakedP);h.ensure(u.bakedP)
  const fit=parkingPose(h,e,u.bakedP,yaw)!
  assert(fit&&plane(fit.p,u.bakedP)<.002,'bad parked pose')
  const p=vec(fit.p),pitch=+fit.pitch.toFixed(8)
  const roadPath=route(u,p)
  const clearances=(Object.values(spec.hubs) as Vec[]).map(([x,,z])=>{
    const pt=vadd(p,toVehicle([x,0,z],yaw,pitch)),g=h.support(pt,.2,.2)
    assert(g&&Math.abs(pt[1]-g.y)<.012,'unsupported wheel')
    return rnd(pt[1]-g.y)
  })
  const bays=(spec.entry as Vec[]).map(([x,,z])=>{
    const t=floor(sample(p,yaw,x,z))
    assert(t&&h.canStand(t),'blocked prospective door '+u.key)
    return vec(t)
  })
  const checks=[]
  for(let z=10;z>=-35;z-=.5){
    const t=sample(p,yaw,0,z),q=floor([t[0],outdoor(t),t[2]])
    assert(q)
    const f=parkingPose(h,e,q,yaw)
    assert(f&&!h.outside(f.p),'no lane at '+t)
    assert.equal(vehicleClearance(h,e,f.p,yaw,f.pitch),null,'blocked at '+t)
    if(Number.isInteger(z/5))checks.push(vec(f.p))
  }
  const correction={distance:0,rise:rnd(p[1]-u.bakedP[1]),clearances,reason:['height']}
  return {...u,p,yaw,pitch,entry:roadPath.at(-2)!,approach:roadPath.at(-1)!,roadPath,exit:1,
    correction,proof:{bays,checks}}
})
w.dispose()
// Walk without fetching another vehicle or altering the campus contact.
// This is a private test fixture, not a second gameplay registration.
for(const u of units){
  const e=vehicle(u)
  e.ride!.parkPitch=u.pitch
  e.p=vehicleBody(u.p,e.ride!,u.yaw,u.pitch)
  def.entities.push(e)
}
function walk(u:typeof units[number]){
  const world=new World(def,true)
  try{
    const [first,...points]=u.roadPath,start=[...first] as Vec
    start[1]+=.016
    world.run({type:'debug.pose',p:start,yaw:look(start,points[0])},'debug')
    world.advance(8)
    assert(world.actor.grounded&&dist(start,world.actor.p)<.035)
    const stops=[],begin=world.state.tick
    let distance=0
    for(const goal of points){
      const last=goal===points.at(-1)
      const cap=150+Math.ceil(dist(world.actor.p,goal)*68)
      for(let i=0;plane(world.actor.p,goal)>(last?.08:.145);i++){
        if(i>=cap)throw Error('stalled at '+world.actor.p)
        const from=world.actor.p
        if(i%3===0){
          world.request({type:'look',yaw:look(from,goal),pitch:-.12})
          world.request({type:'move',forward:Math.min(1,1.42*plane(from,goal)+(last?.11:.39)),right:0})
        }
        for(const e of world.step())assert(!['actor.blocked','actor.recovered','actor.travelled','command.rejected'].includes(e.type),
          e.type+' '+e.target+' at '+from)
        const d=dist(from,world.actor.p)
        assert(d<.08&&world.actor.grounded,'lost ground or discontinuous motion')
        distance+=d
      }
      stops.push(vec(world.actor.p))
    }
    world.run({type:'move',forward:0,right:0})
    world.advance(15)
    const error=dist(world.actor.p,u.approach)
    assert(error<.1,'missed the door')
    for(const pt of u.proof.bays)assert(world.physics.canStand(pt),'inaccessible doors')
    const eye=vadd(world.actor.p,[0,1.58,0]),seat=vadd(u.p,toVehicle(spec.seat,u.yaw,u.pitch))
    const hit=world.physics.cast(eye,seat,.02,['player'])
    assert.equal(hit?.id,u.id,'another object obstructs the driver position')
    return {id:u.id,points:u.roadPath,stops,distance:rnd(distance),ticks:world.state.tick-begin,hz:HZ,
            arrived:vec(world.actor.p),error:rnd(error),door:rnd(hit!.distance),...u.proof}
  }finally{world.dispose()}
}
const rows=units.map(walk)
for(const r of rows)console.log(r.id,r.distance,r.error,r.door,r.arrived)
const result={...stock,fittedContact:atlas.contact.sha256,units:units.map(({proof,...u})=>u)}
writeFileSync(out,JSON.stringify(result)+'\n',{flag:'wx'})
writeFileSync(report,JSON.stringify({geometry:stock.geometry,contact:atlas.contact.sha256,rows},null,2)+'\n',{flag:'wx'})
