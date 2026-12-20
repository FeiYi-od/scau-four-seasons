// SPDX-License-Identifier: MIT
// Project street_vehicles.py onto a separate stock_contact.py output.
// Each final route must pass both the active navigation graph and a
// continuous physical walk, ordinary use, launch and moving dismount.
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
import {RoadPlanner} from '../../src/systems/roadPlanner'
import {parkingPose} from '../../src/systems/chassis'
import {vehicleClearance,toVehicle,vehicleBody} from '../../src/systems/riding'
import {vadd,look,plane,dist} from '../../src/kernel/math'
import type {Entity,Vec} from '../../src/content/schema'


type Unit={id:string;key:string;name:string;asset:string;bakedP:Vec;bakedYaw:number}
const [source,projection,models,out,report]=process.argv.slice(2)
const read=(f:string)=>JSON.parse(readFileSync(f,'utf8'))
assert(source&&projection&&models&&out&&report,
  'street-park.ts raw-mask.json projected-contact-root model-folder parked.json qa.json')
const stock=read(source)
const units=stock.units as Unit[]
assert.equal(units.length,14)
const atlas=read(join(projection,'content/campus/atlas.json'))
const volume=readFileSync(join(projection,'public/campus/surface.bin.gz'))
const hash=(b:Buffer)=>createHash('sha256').update(b).digest('hex')
assert.equal(hash(volume),atlas.contact.sha256)
assert.equal(stock.geometry,atlas.geometry.sha256)
const def=compile(loadSources('campus'),'campus')
assert.equal(def.atlas?.geometry.sha256,stock.geometry)
def.entities=def.entities.filter(e=>!e.id.startsWith('fleet.street.'))
const old=surfaceFor(def)!
const raw=gunzipSync(volume)
assert.equal(hash(raw),stock.projectedRawSha256)
const surface=new SurfaceData(raw,old.roads,old.cover)
const planner=new RoadPlanner(surface)
registerSurface(def,surface)
await ready()
const w=new World(def),h=w.physics
const rnd=(x:number)=>+x.toFixed(6),vec=(q:Vec)=>q.map(rnd) as Vec
const road=(q:Vec)=>surface.roads!.at(q[0],q[2])&63
const outdoor=(q:Vec)=>planner.surfaceAt(q[0],q[2])
function template(u:Unit):Entity{
  const id=u.id,name=u.name,p=u.bakedP,yaw=u.bakedYaw
  const model=def.entities.find(e=>e.id==='fleet.'+u.asset)
  if(model?.ride&&(u.asset==='blue'||u.asset==='yellow')){
    return {...model,id,name,p,yaw,tags:['shared'],ride:{...model.ride}}
  }
  const spec=read(join(models,u.asset+'.json'))
  const {track,eye,entry,steps,dashboard,headlights,steeringRatio,frontHub,rearHub,steeringPivot,steeringAxis,
    seat,grip,foot,wheelRadius,axleLength}=spec
  const [a,b,c]=spec.box.size,offset:Vec=[0,b/2+.02,0]
  const ride:NonNullable<Entity['ride']>={offset,frontHub,rearHub,steeringPivot,steeringAxis,seat,grip,foot,
    wheelRadius,wheelbase:axleLength,maxSpeed:16.67,parking:[],summon:true,
    cabin:{track,eye,entry,steps,dashboard,headlights,steeringRatio}}
  return {id,name,p,yaw,ride,tags:['shared'],body:{mode:'kinematic',shape:'box',size:[a,b,c]}}
}
function sample(q:Vec,yaw:number,x:number,z:number){
  return vadd(q,toVehicle([x,0,z],yaw,0))
}

// At their source spacing 02,03,04 and 07 have no room for a leg over
// the seat. Keep each on its original row. Pair handlebars around narrow
// shared boarding aisles. Five bearings also clear the curb or a neighbour.
const bays:[number?,number?][]=[
  [1212.198,-.075],[1213.08,.086],[1214.387],[1215.181,.089],[1216.547,.209],
  [1221.19],[1222.12],[1223.43],[],[undefined,-.078]
]
function parking(u:Unit):[Vec,number]{
  const index=units.indexOf(u)-4
  if(index<0){assert(u.key.startsWith('teaching-'));return [u.bakedP,u.bakedYaw]}
  assert.equal(u.key,'rice-'+String(index+1).padStart(2,'0'))
  const [x,yaw]=bays[index]
  return [[x??u.bakedP[0],u.bakedP[1],u.bakedP[2]],yaw??u.bakedYaw]
}

const poses=units.map(u=>{
 const e=template(u),[v,yaw]=parking(u)
 h.refresh(v);h.ensure(v)
 const fit=parkingPose(h,e,v,yaw)!
 assert(fit,'invalid parked support '+u.id)
 const p=vec(fit.p),pitch=+fit.pitch.toFixed(8)
 const ride=e.ride!
 ride.parkPitch=pitch
 e.p=vehicleBody(p,ride,yaw,pitch);e.yaw=yaw
 def.entities.push(e)
 return {...u,p,pitch,yaw,e}
})
w.dispose()

const site=new World(def,true),g=site.physics
function ground(p:Vec){
  const f=g.support(p,.32,.36)
  if(!f)throw Error('unsupported '+p)
  return vec([p[0],f.y+.015,p[2]])
}
function walking(u:typeof poses[number]){
 const {p,e,yaw}=u,s=e.ride!
 g.refresh(p);g.stream?.ensure(p,65)
 const j=units.findIndex(q=>q.id===u.id)-4
 const side=[-1,1,-1,1,1,-1,1,1,-1,1][j]||-1
 const q=s.cabin?s.cabin.entry[0]:[.666*side,0,.187]
 const entry=ground(sample(p,yaw,q[0],q[2]))
 const prev=ground(sample(p,yaw,q[0],s.cabin?(j<=-3?-1.759:2.595):1.32))
 if(j===1||j===2)prev[0]=1213.734
 if(j===3)prev[0]=1215.862
 if(j===6)prev[0]=1222.795
 return {entry,prev:ground(prev)}
}
const connected=poses.map(u=>{
 const {entry,prev}=walking(u),avoid=site.space.navigation.avoid()
 const cabin=u.e.ride!.cabin
 const start:Vec=cabin?[-1216,2.77,-180]:[1210,-14.96,-594]
 const target:Vec=cabin?prev:[1219,-15.7,-622]
 const a=planner.route(site.actor.p,start,{avoid,startRadius:4.25,radius:1.5})
 assert(a&&a.endGap<=.1&&road(start)>=1&&road(start)<=13,'main road not connected '+u.id)
 const route=planner.route(start,target,{avoid,startRadius:1.5,radius:2.})
 if(!route)throw Error('route absent '+u.key)
 const points=route.points.map(vec)
 if(!cabin){
  const at=ground([1219,-15.75,-622.34])
  if(plane(at,points.at(-1)!)>.12)points.push(at)
 }
 const roadPath=[...points,prev,entry]
 assert(plane(points[0],start)<=.1&&Math.abs(outdoor(start)-start[1])<.35,'road start displaced')
 assert(!vehicleClearance(g,u.e,u.p,u.yaw,u.pitch),'occupied pose '+u.id)
 for(let i=1;i<roadPath.length;i++){
   const a=roadPath[i-1],b=roadPath[i]
   const reason=site.space.trace(a,b,'walk')
   assert.equal(reason.status,'clear',u.id+' '+a+' to '+b)
 }

 const exit=u.asset==='sedan'||u.asset==='hatch'?-1:1
 const distance=rnd(plane(u.p,u.bakedP)),rise=rnd(u.p[1]-u.bakedP[1])
 assert(distance<.42&&Math.abs(rise)<.05,'displaced bay '+u.id)
 const reason=['height',...distance?['aisle']:[],...u.yaw!==u.bakedYaw?['departure']:[]]
 return {...u,entry:prev,approach:entry,roadPath,exit,correction:{distance,rise,reason}}
})
site.dispose()

function proof(u:typeof connected[number]){
 const world=new World(def,true)
 let stage='approach'
 try{
   const [start,...waypoints]=u.roadPath
   const mark=world.actor
   world.run({type:'debug.pose',p:vadd(start,[0,.016,0]),yaw:look(start,waypoints[0])},'debug');world.advance(12)
   assert(mark.grounded&&dist(mark.p,start)<.06,'unsupported road '+start+' -> '+mark.p)
   const stops=[]
   let distance=0
   for(let i=0;i<waypoints.length;i++){
     const point=waypoints[i]
     const last=i===waypoints.length-1
     const cap=120+Math.ceil(dist(mark.p,point)*80)
     let j=0
     while(plane(mark.p,point)>(last?.065:.114)){
       if(j++>=cap)throw Error('stalled at '+mark.p+' to '+point)
       const prior:Vec=[...mark.p]
       if(j%3===1){
        world.request({type:'look',yaw:look(mark.p,point),pitch:-.13})
        world.request({type:'move',forward:Math.min(1,1.45*plane(mark.p,point)+(last?.072:.18)),right:0})
       }
       for(const e of world.step())assert(!['actor.blocked','actor.recovered','actor.travelled','command.rejected'].includes(e.type),
         e.type+' '+e.target+' at '+mark.p+' to '+point)
       const d=dist(mark.p,prior)
       assert(d<.08&&mark.grounded,'lost support '+mark.p)
       distance+=d
     }
     stops.push(vec(mark.p))
   }
   world.run({type:'move',forward:0,right:0});world.advance(14)
   const error=rnd(dist(mark.p,u.approach))
   assert(error<.115,'missed door '+error)
   world.run({type:'look',yaw:look(mark.p,u.p),pitch:-.37})
   const focus=world.focus()
   assert.equal(focus?.id,u.id,'target '+focus?.id+' at '+mark.p)
   const plan=world.boarding(u.id)
   if(typeof plan==='string')throw Error(plan+' at '+mark.p)
   stage='board'
   world.run({type:'use'});world.advance(plan.duration+2)
   assert.equal(mark.riding,u.id,'mount refused')
   stage='exit'
   const origin:Vec=[...mark.p],ticks=world.state.tick
   world.run({type:'move',forward:u.exit,right:0})
   const events=[]
   while(world.state.tick-ticks<320&&plane(origin,mark.p)<1.5){
     for(const ev of world.step())if(/block|impact|recover/.test(ev.type))events.push([ev.type,ev.target])
   }
   const departure=plane(origin,mark.p)
   assert(departure>=1.45,'only moved '+departure+' '+JSON.stringify(events))
   const speed=world.state.vehicles[u.id].speed
   const e=world.run({type:'use'}).find(e=>e.type==='command.rejected')
   if(e)throw Error('cannot exit '+e.data?.reason)
   world.advance(215)
   assert(!mark.riding&&!mark.transition,'exit failed')
   return {key:u.key,stops,distance:rnd(distance),error,side:plan.side,departure:rnd(departure),speed:rnd(speed)}
 }catch(e){throw Error(u.key+' '+stage+': '+String(e))}finally{world.dispose()}
}
const rows=connected.map(proof)
const results={...stock,fittedContact:atlas.contact.sha256,units:connected.map(({e,...u})=>u)}
writeFileSync(out,JSON.stringify(results)+'\n',{flag:'wx'})
writeFileSync(report,JSON.stringify({geometry:stock.geometry,contact:atlas.contact.sha256,rows},null,2)+'\n',{flag:'wx'})
console.log('Walked, boarded, drove and dismounted',rows.length,'worst arrival error',Math.max(...rows.map(r=>r.error)))
