// SPDX-License-Identifier: MIT
// Assembly tests for the visitor motor inside the actual campus. Only the
// initial positions change. No test actors, props or controls ship in game.
import {readFileSync,readdirSync} from 'node:fs'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import R from '@dimforge/rapier3d-compat'
import {compile} from '../../src/content/compiler'
import {loadSources} from '../../src/content/load'
import {surfaceFor} from '../../src/content/surface'
import type {Vec} from '../../src/content/schema'
import {ready,personMass} from '../../src/kernel/physics'
import {World} from '../../src/kernel/world'
import {COURTYARD_CAR} from '../../src/kernel/protocol'
import {delta,vec,yawQ,forward,vadd,mul} from '../../src/kernel/math'
import {activities} from '../src/activities'
import {vehicleBody,vehicleQ} from '../../src/systems/riding'
import {bumperExchange,contactPatch,strikeLoose} from '../../src/systems/vehicleImpact'
import {Ground,rot,type Box} from '../src/ground'
import {Game,blank} from '../src/sim'
import {campusContacts} from '../src/campusContacts'
import {Motor} from '../src/drive'
import {Brush} from '../src/brush'
import {MotionClock} from '../src/presentation'
import {Parking} from '../src/parking'
import {traffic} from '../src/encounters'
import {h} from '../src/court'

await ready()
const def=compile(loadSources('campus'),'campus')
const read=(p:string)=>JSON.parse(readFileSync('local/v15/'+p,'utf8'))
const ground:Box[]=[]
for(const e of def.entities){
 const b=e.body
 if(b?.mode==='fixed'&&b.shape==='box')ground.push([e.id,...e.p,...b.size,b.rotation??e.yaw??0])
}
const apron=read('web/apron.json'),trim=read('web/clearance.json')
const catalog=readdirSync('local/v15/rebind/fleet').filter(f=>f.endsWith('.json')).map(f=>read('rebind/fleet/'+f))
const x=756,z=556,who='town.he',bike='fleet.blue'
function setup(model?:string,x=756,z=556){
 const w=new World(def),g=new Ground(surfaceFor(def)!,ground,apron,false,trim)
 w.physics.installWalkSurface('east.apron',apron)
 const sync=campusContacts(w,g)
 const s=new Game(g,undefined,catalog.find(m=>m.id===model),false),p=s.p,c=s.car
 const lot=new Parking(w,g,catalog,s,{} as ConstructorParameters<typeof Parking>[4],()=>{})
 const peer=(dx=0,dz=2,y=h)=>w.physics.warp(who,[x+dx,y,z+dz])
 const start=(dx=0,dz=0)=>{
   p.place({x:x+dx,y:h,z:z+dz});p.last=p.point();p.turn=p.yaw=p.vx=p.vy=p.vz=0
   w.actor.p=vec(p);w.physics.place(w.actor.p);s.refresh()
 }
 start()
 const walk=(n:number,move=1,left=0)=>{
   for(let j=0;j<n;j++)s.step({...blank(),move,left,run:true})
 }
 const ride=(speed:number)=>{
   Object.assign(c,{x,y:h,z,yaw:0,speed})
   s.ride=true;p.place(s.seatPoint);w.actor.p=vec(p);w.physics.place(w.actor.p);lot.sync();s.refresh()
 }
 const clear=()=>{lot.reset();w.dispose();g.world.free()}
 return {w,g,s,p,c,peer,start,ride,walk,lot,sync,clear}
}

test('Resident capsule stops a sprint, releases immediately and permits a glancing slide',t=>{
 const {s,p,peer,walk,start,clear}=setup()
 try{
   peer();walk(75)
   const gap=z+2-p.z
   assert(gap>.47&&gap<.49,String(gap))
   assert.equal(s.events.filter(e=>e.name==='person.contact').length,1)
   assert(Math.abs(p.vz)<.08)
   assert(!p.climb)
   const contact=vec(p),path:number[]=[]
   for(let i=0;i<45;i++){walk(1,-1);path.push(contact[2]-p.z)}
   assert(path[44]>1)
   start(0,contact[2]-z);peer(4)
   for(const d of path){walk(1,-1);assert(Math.abs(contact[2]-p.z-d)<.002)}
   t.diagnostic(JSON.stringify({departureTicks:path.findIndex(d=>d>.01)+1,distance:path[44]}))
   start();peer(.36);walk(80)
   assert(p.z>z+4&&p.x<x-.08,'tangent was discarded')
   t.diagnostic(JSON.stringify({closest:gap,glance:p.x-x}))
 }finally{clear()}
})

test('An upstairs, inactive or departing resident leaves no ghost collider or door obstruction',()=>{
 const {s,w,p,start,peer,walk,clear}=setup()
 try{
   peer(0,2,h+2.45);walk(65);assert(p.z>z+4)
   start();peer();w.physics.projectResident(who,false)
   walk(65);assert(p.z>z+4);assert(!s.walkers().some(q=>Math.abs(q.z-z-2)<.01))
   w.physics.projectResident(who,true)
   start();peer();walk(50);assert(p.z<z+1.54)
   peer(1.2);walk(40);assert(p.z>z+3.4)
 }finally{clear()}
})

test('Recovery cannot put the player through a wall and a nearer wall prevents an impulse through it',()=>{
 const {g,w,p,walk,peer,s,sync,clear}=setup()
 try{
   g.world.createCollider(R.ColliderDesc.cuboid(.9,1,.024).setTranslation(x,h+.99,z+.29))
   const box='freight.crate'
   w.physics.warp(box,[x,h+.24,z+.65])
   peer(0,-.33)
   sync(true);walk(18,0)
   assert(p.z<z+.04&&p.z>=z)
   walk(40)
   assert(p.z<z+.04)
   assert(!s.events.some(e=>e.name==='load.contact'))
   assert.deepEqual(w.physics.velocity(box).map(n=>Math.abs(n)),[0,0,0])
 }finally{clear()}
})

for(const dir of [1,-1])test('Bumpers yield to a resident in '+(dir===1?'forward':'reverse')+' and release on clearance',t=>{
 const {s,peer,c,ride,walk,clear}=setup()
 try{
   // Opposite directions share the same route to avoid other parked units.
   peer(0,6);ride(dir*12);c.yaw=dir>0?0:Math.PI
   walk(36,0)
   const margin=z+6-c.z-c.dims.length/2-.238
   assert(margin>=0&&margin<.045,String(margin))
   assert(Math.abs(c.speed)<.04)
   assert.equal(s.events.filter(e=>e.name==='car.yield').length,1)
   assert(!s.events.some(e=>e.name==='car.hit'))
   peer(4,6);walk(40,dir)
   assert(c.z>z+3.7&&dir*c.speed>.85)
   t.diagnostic(JSON.stringify({dir,margin}))
 }finally{clear()}
})

// Run both clocks. A detached Game alone would report a transfer but
// could never tell us that the recipient was stuck on the following tick.
function collision(id:string,angle:number,dx:number,speed:number,frames=84){
 const {w,g,s,c,ride,lot,sync,clear}=setup()
 try{
   const e=w.defs.get(id)!,m=w.state.vehicles[id],clock=new MotionClock()
   const at:Vec=[x+dx,h,z+5.6]
   if(m){
     w.physics.warp(id,vehicleBody(at,e.ride!,angle,0,0),yawQ(angle))
     Object.assign(m,{yaw:angle,roll:0,pitch:0})
   }else{
     const b=e.body
     assert(b?.shape==='box')
     w.physics.warp(id,[at[0],h+b.size[1]/2,at[2]],yawQ(angle))
   }
   ride(speed)
   const neutral=blank()
   w.movement={vehicle:()=>s.vehicleId,traffic:()=>traffic(s),riding:()=>({phase:'riding',speed:c.speed}),tick:()=>{
     clock.advance(()=>{sync();lot.input(s,neutral);s.step(neutral);lot.sync()})
     const p=vec(s.p),d=delta(p,w.actor.p)
     w.actor.p=p;w.actor.v=[0,0,c.speed];w.physics.follow(p)
     return d
   }}
   let launch=0,spin=0,once=0,returned=false,after=0,startsAt=0
   let parkedBefore=false
   for(let j=0;j<frames;j++){
     const prior=w.events.seq
     w.step()
     if(!j)parkedBefore=!!g.live!.parked?.has(id)
     for(const row of w.events.since(prior).events){
       if(row.subject!==id||row.type!=='vehicle.displaced')continue
       if(!once++){
         launch=Number(row.data?.speed);spin=Number(row.data?.spin)
         after=c.speed;startsAt=c.z
         assert.equal(row.target,COURTYARD_CAR)
         assert.equal(row.data?.sourceMass,c.loadedMass)
         assert(!g.live?.parked?.has(id),'stale parked shape after transfer')
       }
     }
     if(m?.coast?.slide&&!returned){
       const copy=new World(def)
       try{
         const save=w.save()
         copy.load(save)
         assert.deepEqual(copy.state.vehicles[id].coast?.slide,m.coast.slide)
         const invalid=structuredClone(save)
         invalid.state.vehicles[id].coast!.slide!.source='@unregistered'
         assert.throws(()=>copy.load(invalid),/invalid-vehicle/)
         returned=true
       }finally{copy.dispose()}
     }
   }
   return {launch,spin,once,after,startsAt,returned,parkedBefore,fall:m?.fall?.phase,
     speed:c.speed,travel:w.physics.p(id)[2]-at[2],drift:w.physics.p(id)[0]-at[0],
     sounds:s.events.filter(e=>e.name==='car.hit').length,events:s.events.map(e=>e.name)}
 }finally{clear()}
}

test('a runner pushes a parked bin on contact and cannot release one with a passenger',()=>{
 const {w,s,sync,walk,clear}=setup(),id='clean.bin0',physics=w.physics
 try{
   physics.warp(id,[x,h+.535,z+2],yawQ(0))
   sync(true)
   physics.occupiedBin=id
   walk(84)
   assert(!physics.looseBins.has(id))
   physics.occupiedBin=undefined
   walk(12)
   assert(physics.looseBins.has(id)&&physics.velocity(id)[2]>0)
   assert(s.events.some(e=>e.name==='load.contact'))
 }finally{clear()}
})

test('A parked wheelie bin takes the very first bumper contact without a preceding strike',()=>{
 const hit=collision('clean.bin0',0,0,7,110)
 assert(hit.travel>.3,'an untouched bin behaved like a fixed wall')
 assert(hit.events.includes('load.contact'))
})

test('A parked bike rolls before the bumper. A heavier offset saloon yaws and costs the driver more momentum',t=>{
 const direct=collision(bike,0,0,8),angled=collision('fleet.street.teaching-sedan',0,.36,8)
 t.diagnostic(JSON.stringify({direct,angled}))
 for(const hit of [direct,angled]){
   assert(hit.returned&&hit.parkedBefore)
   assert.equal(hit.once,1)
   assert.equal(hit.sounds,1)
   assert(hit.startsAt>z+.4&&hit.after>2)
 }
 assert(direct.launch>7&&direct.travel>4.5&&direct.after>7&&Math.abs(direct.drift)<.01)
 assert(angled.travel>2&&Math.abs(angled.spin)>.08&&angled.after<direct.after-2)
})

test('Side contact wakes the real two-wheeler and lets the balance solver take over',t=>{
 const side=collision(bike,Math.PI/2,.28,10,45)
 t.diagnostic(JSON.stringify(side))
 assert(side.once&&side.travel>1.4&&side.after>8&&side.fall==='loose')
})

test('Light freight tips and slides. A rotating corner must not cancel all vehicle momentum',t=>{
 for(const id of ['freight.crate','freight.bench']){
   const hit=collision(id,0,0,5,96)
   t.diagnostic(JSON.stringify({id,...hit}))
   assert(hit.travel>1&&hit.speed>3)
   assert(hit.events.includes('load.contact'))
   assert.equal(hit.sounds,1)
 }
})

test('Approaching the equipment case on foot leaves the approach available for pickup',()=>{
 const {s,w,p,g,sync,clear}=setup()
 try{
   p.place({x:95,y:.1,z:467.7});p.last=p.point()
   w.actor.p=vec(p);w.physics.place(w.actor.p)
   s.refresh();sync(true)
   const key=Array.from(g.names).find(([,id])=>id==='kit.case')
   assert(key&&!g.live?.canStep(key[0]))
   for(let i=0;i<165;i++)s.step({...blank(),move:1})
   assert(!p.climb&&!s.events.some(e=>e.name.startsWith('vault')))
   assert(Math.abs(p.y-.1)<.05,JSON.stringify([p.point(),s.events,w.physics.p('kit.case')]))
 }finally{clear()}
})

test('A grazing triangle at the East Lab bicycle row does not brake a departing car',t=>{
 const {s,c,p,w,lot,sync,clear}=setup()
 try{
   const id='fleet.commuter.life-047-01',e=w.defs.get(id)!
   const yaw=-.29604113,pitch=.00862646,roll=.27446969
   Object.assign(w.state.vehicles[id],{yaw,pitch,roll,fall:{phase:'down',cause:1,since:0,quiet:30}})
   w.physics.balance(e,'down')
   w.physics.warp(id,[758.239746,2.566123,550.944824],vehicleQ(yaw,pitch,roll))
   Object.assign(c,{x:760.206191,y:h,z:553.227536,yaw:-2.45262})
   s.ride=true;p.place(s.seatPoint);s.refresh();lot.sync()
   const input={...blank(),move:-1}
   const start=c.z
   for(let j=0;j<72;j++){
     sync();lot.input(s,input);s.step(input);lot.sync()
   }
   t.diagnostic(JSON.stringify({speed:c.speed,moved:c.z-start}))
   assert(c.speed< -4&&c.z-start>1.95,JSON.stringify([s.events,c.impact]))
   assert(!s.events.some(e=>e.name==='car.hit'))
 }finally{clear()}
})

test('Both landing actions keep walking in the movement rig but give E and touch to the campus',()=>{
 const {s,w,p,clear}=setup()
 try{
   const prompt=activities(w,()=>s,{} as Parameters<typeof activities>[2])
   const lobby='district.ss002.entry',hall='district.ss002.hall'
   function arrive(id:string){
     w.run({type:'travel',id});w.advance(18)
     const [x,y,z]=w.actor.p
     p.place({x,y,z});p.last=p.point();p.grounded=w.actor.grounded;s.refresh()
     assert(p.grounded)
   }
   arrive(lobby)
   assert.equal(w.floorTransfer?.id,hall)
   assert(prompt.prompt()&&!prompt.active)
   arrive(hall)
   assert.equal(w.floorTransfer,undefined)
   w.run({type:'mark',id:'district.ss001.entry'});w.advance(2)
   const transfer=()=>w.floorTransfer
   assert.equal(transfer()?.id,lobby)
   assert(prompt.prompt()&&!prompt.active)
   arrive(lobby)
   assert.equal(w.actor.destination,'district.ss001.entry')
   assert.equal(transfer(),undefined)
 }finally{clear()}
})

// Initial poses captured after front-corner contact on the East Lab row.
// The wheel track is trapped against the adjacent bike. A straight lift
// would collide with it. Reacquire this same frame after setting it down.
for(const [id,centre,yaw,pitch,roll,player,bearing] of [
 ['fleet.commuter.life-047-01',[758.311707,2.596297,550.347656],-.9090056,-.2920344,-.7214967,[757.848694,h,551.96283],.001834],
 ['fleet.commuter.life-045-03',[754.058167,2.58435,550.521423],-1.2435486,.0044326,-.002945,[754.286987,h,551.987915],.316002]
] as const)test('A real lift clears an adjacent chassis before reboarding '+id,t=>{
 const {s,w,p,lot,sync,clear}=setup()
 try{
   const v=w.state.vehicles[id],physics=w.physics,e=w.defs.get(id)!
   v.fall={phase:'down',cause:1,since:0,quiet:30}
   Object.assign(v,{roll,pitch,yaw,steer:0})
   physics.balance(e,'down',0);physics.warp(id,[...centre],vehicleQ(yaw,pitch,roll))
   Object.assign(w.actor,{p:[...player],yaw:bearing,pitch:-.29,grounded:true})
   p.place({x:player[0],y:h,z:player[2]});p.last=p.point()
   physics.place(w.actor.p);s.refresh();sync(true);physics.world.step()
   const owner=activities(w,()=>s,{} as Parameters<typeof activities>[2])
   assert.equal(w.focus()?.id,id)
   assert(owner.prompt(),'the movement input consumed E before the native lift')
   if(id==='fleet.commuter.life-047-01'){
     // Keep the exact same person and fallen frame. With the *original*
     // neighbouring bike in the way not even the offset lift is legal.
     assert(w.run({type:'use'}).some(a=>a.data?.reason==='righting-blocked'))
     assert(!w.actor.righting&&v.fall)
     // The recorded impact also pushed that neighbour back 29 cm.
     const neighbour='fleet.stock.015'
     const tilt=-.366361
     Object.assign(w.state.vehicles[neighbour],{yaw:tilt,pitch:0})
     physics.warp(neighbour,[757.963196,2.629533,549.309082],vehicleQ(tilt,0))
     w.step()
   }
   const actions=w.run({type:'use'})
   const action=w.actor.righting
   assert(action&&action.id===id,JSON.stringify(actions.map(v=>[v.type,v.data?.reason])))
   const span=Math.hypot(action.end[0]-action.start[0],action.end[2]-action.start[2])
   assert(span>.15&&span<.35)
   for(let n=0;n<480&&w.actor.righting;n++)w.step()
   assert(!w.actor.righting&&!v.fall)
   assert(w.events.since(0).events.some(e=>e.type==='vehicle.righted'&&e.target===id))
   const [x,y,z]=w.actor.p
   p.place({x,y,z});p.last=p.point()
   lot.input(s,blank())
   t.diagnostic(JSON.stringify({id,span,parked:s.parked?.id}))
   assert.equal(s.parked?.id,id,'the restored frame must not jump back to its former bay')
 }finally{clear()}
})

// Recorded after a glancing car impact in the south courtyard. The bike
// rests almost upright against another one. The low-side footpath is closed.
test('The visitor can steady a slightly leaning bike from its free side, then reselect the same bike',t=>{
 const {s,w,p,lot,sync,clear}=setup()
 try{
   const id='fleet.commuter.life-047-01',other='fleet.stock.015'
   const v=w.state.vehicles[id],physics=w.physics,e=w.defs.get(id)!
   v.fall={phase:'down',cause:1,since:0,quiet:30}
   Object.assign(v,{roll:.115486195,pitch:.007113743,yaw:-.8615357,steer:0})
   physics.balance(e,'down',0)
   physics.warp(id,[757.9831543,2.5784552,550.8911133],vehicleQ(v.yaw,v.pitch,v.roll))
   const feet:Vec=[758.234741,h,552.384338]
   Object.assign(w.actor,{p:feet,yaw:.2894455,pitch:-.314,grounded:true})
   p.place({x:feet[0],y:h,z:feet[2]});p.last=p.point()
   physics.place(w.actor.p);s.refresh();sync(true);physics.world.step()
   const stationary=physics.p(other)
   assert.equal(w.focus()?.id,id)
   const events=w.run({type:'use'}),r=w.actor.righting
   assert(r&&r.id===id,JSON.stringify(events.map(q=>[q.type,q.data?.reason])))
   assert.equal(r.side,1)
   const span=Math.hypot(r.end[0]-r.start[0],r.end[2]-r.start[2])
   assert(span<=.331)
   for(let i=0;i<480&&w.actor.righting;i++)w.step()
   assert(!w.actor.righting&&!v.fall)
   assert(w.events.since(0).events.some(q=>q.type==='vehicle.righted'&&q.target===id))
   assert(Math.hypot(...delta(stationary,physics.p(other)))<.01)
   const [x,y,z]=w.actor.p
   p.place({x,y,z});p.last=p.point()
   lot.input(s,blank())
   t.diagnostic(JSON.stringify({id,side:r.side,span,parked:s.parked?.id}))
   assert.equal(s.parked?.id,id)
 }finally{clear()}
})

// Run the actual campus clock, including 90 Hz passive traffic, 60 Hz
// controls and both tyre substeps. A recipient must also move after impact.
const bus='fleet.coach.yuehan',parcel='fleet.parcel42',first='fleet.street.teaching-sedan',next='fleet.street.teaching-hatch'
function controls(f:ReturnType<typeof setup>){
 const {g,w,s,sync,lot}=f
 const clock=new MotionClock(),input=blank()
 w.movement={
   bumper:(id,p,y,t,r)=>g.live!.bumper(id,p,y,t,r),dryMass:e=>g.live!.mass?.(e),
   releaseVehicle:id=>g.live!.released?.(id),vehicle:()=>s.vehicleId,traffic:()=>traffic(s),
   riding:()=>({phase:'riding',speed:s.car.speed}),tick:()=>{
     clock.advance(()=>{sync();lot.input(s,input);s.step(input);lot.sync()})
     const pos=vec(s.p),d=delta(pos,w.actor.p)
     w.actor.p=pos;w.actor.v=[0,0,s.car.speed];w.physics.follow(pos)
     return d
   }
 }
 return input
}
// Do not assume that the first strip reaches both ends of a saloon.
// Read the actual world poses independently of the movement cast.
function bumperGap(c:Game['car'],body:R.RigidBody){
 const p={x:c.x,y:c.y+c.centre,z:c.z},q=rot(c.yaw)
 let gap=1
 for(let i=0;i<body.numColliders();i++){
   const part=body.collider(i)
   if(part.isSensor()||!part.isEnabled())continue
   const hit=c.shape.contactShape(p,q,part.shape,part.translation(),part.rotation(),gap)
   if(hit)gap=Math.min(gap,hit.distance)
 }
 return gap
}
function bodyGap(a:R.RigidBody,b:R.RigidBody){
 let gap=1
 for(let i=0;i<a.numColliders();i++)for(let j=0;j<b.numColliders();j++){
   const h=a.collider(i).contactCollider(b.collider(j),gap)
   if(h)gap=Math.min(gap,h.distance)
 }
 return gap
}
function road(driver='so7'){
 const sx=754,sz=557
 const f=setup(driver,sx,sz),{c,w}=f
 const input=controls(f)
 function park(id:string,space:number,dx=0,angle=0,start=sz+c.dims.length/2){
   const e=w.defs.get(id)!,v=w.state.vehicles[id],b=e.body
   assert(b?.shape==='box')
   const depth=.5*(Math.abs(Math.sin(angle))*b.size[0]+Math.abs(Math.cos(angle))*b.size[2])
   const at=start+depth+space
   w.physics.warp(id,vehicleBody([sx+dx,h,at],e.ride!,angle,0,0),yawQ(angle))
   Object.assign(v,{yaw:angle,pitch:0,roll:0})
   const body=w.physics.object(id),z0=body.translation().z
   const gap=()=>bumperGap(c,body)
   return {v,body,end:at+depth,gap,travel:()=>body.translation().z-z0}
 }
 const step=(n:number,move=0,brake=false,inspect?:()=>void)=>{
   Object.assign(input,{move,brake})
   for(let j=0;j<n;j++){w.step();inspect?.()}
 }
 return {...f,park,step,sx}
}

for(const [driver,angle,min] of [['so7',0,1.75],['coach',0,2.2],['so7',Math.PI/2,.7]] as const)
test('Sustained throttle pushes a coach, brakes release and reverse separates: '+driver+' at '+angle,t=>{
 const {c,park,ride,step,clear}=road(driver)
 try{
   const front=park(bus,angle?.49:.12,0,angle)
   ride(0)
   let gap=1
   const check=()=>{gap=Math.min(gap,front.gap())}
   step(100,1,false,check)
   const part=front.travel()
   step(118,1,false,check)
   const pushed=front.travel()
   assert(pushed>min&&pushed>part+.5)
   assert(gap>-.005&&gap<.02)
   step(51,0,true,check)
   const end=c.z
   step(101,-1,false,check)
   assert(c.z<end-1.1&&front.travel()>=pushed-.02)
   assert(!front.v.coast&&front.gap()>.6)
   t.diagnostic(JSON.stringify({part,pushed,settled:front.travel(),back:end-c.z,gap}))
 }finally{clear()}
})

for(const [driver,approach] of [['so7',0],['coach',7]] as const)
test('An approaching coach transfers momentum even with driver speed '+approach,t=>{
 const {c,park,ride,step,clear,w}=road(driver)
 try{
   const front=park(bus,1.07)
   front.v.coast={cause:1,slide:{x:0,z:-7,spin:0,source:bike}}
   front.v.speed=7
   ride(approach)
   let gap=1,pitch=0,post=-7,back=0
   const first=w.events.seq
   step(24,0,false,()=>{
     gap=Math.min(gap,front.gap());pitch=Math.max(pitch,Math.abs(c.axles.pitchRate))
     post=Math.max(post,front.v.coast?.slide?.z??0);back=Math.min(back,c.speed)
   })
   assert(back<-.25&&post>-5.6&&pitch>.04)
   if(approach)assert(post>.3,'both drivers must react')
   // Contact and rebound can both happen between snapshots. The last
   // measured separation cannot exceed one incoming tick plus the skin.
   assert(gap>-.005&&gap<7/90+.008)
   assert.equal(w.events.since(first).events.filter(e=>e.type==='vehicle.displaced'&&e.subject===bus).length,1)
   t.diagnostic(JSON.stringify({post,back,pitch,gap}))
 }finally{clear()}
})

// A car sliding with its boot first can move nearly a quarter metre on
// a campus tick that has no motor step. The rear and side pieces must
// stop the chassis while the incoming velocity reaches the next solve.
for(const [driver,pace] of [['so7',14],['coach',21]] as const)
test('A sliding saloon arriving tail first cannot enter the front of '+driver,t=>{
 const {w,c,park,ride,step,clear}=road(driver)
 try{
   const peer=park(first,1.07,0,Math.PI)
   assert(w.physics.object(first).numColliders()>1)
   peer.v.coast={cause:1,slide:{x:0,z:-pace,spin:0,source:bike}}
   peer.v.speed=pace
   ride(0)
   let gap=1,back=0
   const seq=w.events.seq
   step(36,0,false,()=>{gap=Math.min(gap,peer.gap());back=Math.min(back,c.speed)})
   t.diagnostic(JSON.stringify({pace,gap,back}))
   assert(gap>=-.001&&gap<.04,'closest section '+gap)
   assert(back<-.35,'an approaching car must change the driver velocity')
   assert.equal(w.events.since(seq).events.filter(e=>e.subject===first&&e.type==='vehicle.displaced').length,1)
 }finally{clear()}
})

for(const [driver,speed,offset,angle] of [
 ['coach',7,0,45],['hsparcel42',14,.72,135],['coach',21,0,120],['so7',21,-1.19,135],
 ['so7',14,-1.19,-90],['coach',21,-1.19,75]
] as const)test('Glancing contact keeps rotating panels outside '+driver+' at '+angle+' degrees',t=>{
 const {c,park,ride,step,clear}=road(driver)
 try{
   assert.equal(c.mount?.id??'so7',driver)
   const other=park(first,1.07,offset,angle*Math.PI/180)
   other.v.coast={cause:1,slide:{x:0,z:-speed,spin:0,source:bike}}
   other.v.speed=speed
   ride(speed)
   let gap=1,rotation=0
   step(132,0,false,()=>{
     gap=Math.min(gap,other.gap())
     rotation=Math.max(rotation,Math.abs(Math.sin(other.v.yaw-angle*Math.PI/180)))
   })
   t.diagnostic(JSON.stringify({gap,rotation}))
   assert(rotation>.04)
   assert(gap>=-.001&&gap<.05)
 }finally{clear()}
})

test('Backing a segmented saloon into a loose two-wheeler contacts the boot once',()=>{
 const {w,clear}=setup()
 try{
   const p=w.physics,a=w.defs.get(first)!,b=w.defs.get(bike)!
   assert(a.body?.shape==='box'&&b.body?.shape==='box')
   const v=w.state.vehicles[first]
   v.yaw=0
   p.warp(first,vehicleBody([754,h,557],a.ride!,0,0,0),yawQ(0))
   p.warp(bike,vehicleBody([754,h,557+(a.body.size[2]+b.body.size[2])*.5-.046],b.ride!,0,0,0),yawQ(0))
   p.balance(b,'loose')
   p.world.propagateModifiedBodyPositionsToColliders()
   const frame=p.object(bike)
   assert(!p.object(first).collider(0).contactCollider(frame.collider(0),.23))
   const tail=p.object(first).collider(p.object(first).numColliders()-1)
   assert(tail.contactCollider(frame.collider(0),.003))
   assert(!strikeLoose(p,v,{a,b,occupied:true,incoming:[0,0,-3]},0))
   assert.equal(frame.linvel().z,0)
   const hit=strikeLoose(p,v,{a,b,occupied:true,incoming:[0,0,3]},0)
   assert(hit&&hit.impulse>0&&frame.linvel().z>.1)
   assert(v.speed<0&&v.speed>-3)
 }finally{clear()}
})

test('Offset bumper contact deflects both the truck and the approaching coach',()=>{
 const {c,park,ride,step,clear,g,w}=road('coach')
 try{
   const truck=park(parcel,1.07,1.12)
   assert.equal(g.live!.mass?.(w.defs.get(parcel)!),3640-personMass)
   ride(8)
   step(110)
   assert(Math.abs(truck.v.yaw)>.04&&Math.abs(c.yaw)>.01)
   assert(truck.travel()>2)
 }finally{clear()}
})

for(const pinned of [false,true])test('Two successive bumpers share pressure '+(pinned?'against a wall':'with room to roll'),t=>{
 const {sx,c,park,ride,step,clear,w,g}=road(pinned?'coach':'so7')
 try{
   const a=park(first,.12),b=park(next,.24,0,0,a.end)
   let removeWall:(()=>void)|undefined
   if(pinned){
     const box=()=>R.ColliderDesc.cuboid(4,2,.18).setTranslation(sx,h+2,b.end+.96)
     const skin=w.physics.attachSkin('test.wall',box())
     const wall=g.world.createCollider(box());g.names.set(wall.handle,'test.wall')
     g.world.step()
     removeWall=()=>{
       skin.dispose();g.names.delete(wall.handle);g.world.removeCollider(wall,true);g.world.step()
     }
   }
   ride(0)
   let gap=1
   step(218,1,false,()=>{gap=Math.min(gap,a.gap(),bodyGap(a.body,b.body))})
   const last=c.z,push=b.travel()
   assert(gap>-.005)
   if(pinned){
     assert(Math.abs(c.speed)<.03&&push>.69&&push<.782)
     const seq=w.events.seq
     step(180,1)
     assert(Math.abs(c.z-last)<.01&&Math.abs(b.travel()-push)<.002)
     assert(!w.events.since(seq).events.some(e=>
       (e.subject===first||e.subject===next)&&(e.type==='vehicle.displaced'||e.type==='vehicle.parked')))
     step(51,0,true);step(101,-1)
     assert(c.z<last-1.2&&b.travel()<=.782)
     t.diagnostic(JSON.stringify({push,gap,back:last-c.z}))
     step(65,0,true)
     removeWall!()
     step(207,1)
     assert(b.travel()>push+.7,'the old pin remained after the wall was removed')
   }else{
     assert(push>3.2&&a.travel()>push)
     t.diagnostic(JSON.stringify({push,gap}))
   }
 }finally{clear()}
})

test('A borrowed car can move the original courtyard car and it settles with the throttle released',()=>{
 const {s,c,ride,step,clear,g,w}=road('coach')
 try{
   const live=g.live!,other=new Motor(754,h,557,0)
   other.z+=(c.dims.length+other.dims.length)/2+.27
   live.spare=other
   s.vehicleId='fleet.coach.paifang'
   ride(0)
   const at=other.z
   const run=w.movement!.tick
   w.movement!.tick=changed=>{
     const d=run(changed)
     live.advanceSpare()
     return d
   }
   step(180,1)
   assert(other.z>at+1.5&&other.speed>.35)
   step(120,0,true)
   assert(Math.abs(other.speed)<.04)
   assert(c.z<other.z-(c.dims.length+other.dims.length)*.5+.005)
 }finally{clear()}
})

test('A route driver brakes after a rear impact. Boarding remains interlocked',()=>{
 const {w,g,clear}=setup()
 try{
   const id='fleet.zijing',v=w.state.vehicles[id]
   w.step()
   const s=v.service
   assert(s&&s.phase==='boarding')
   const p=w.physics.p(id),n=forward(v.yaw)
   const hit=()=>w.movementImpact({id:COURTYARD_CAR,yaw:v.yaw,p:vadd(p,n,-5),size:[2,1.5,4.6],
     incoming:mul(n,9),mass:1650,occupied:true,motor:{spin:0,throttle:1,react:()=>{},
       receiverMass:g.live!.mass?.(w.defs.get(id)!)}},id,p,n)
   assert.equal(hit(),undefined)
   assert.equal(v.speed,0)
   Object.assign(s,{phase:'driving',throttle:.7,brake:false})
   delete s.door;delete s.doorYaw;delete s.guestAt
   v.speed=1
   const post=hit()
   assert(post&&Math.hypot(...post)<9&&v.speed>1&&s.brake&&s.throttle===0)
   const peak=v.speed
   w.step()
   assert(v.speed<peak&&v.service===s&&!v.coast)
 }finally{clear()}
})

test('Equal and opposite bumper impulses respect energy, including yaw. Resting contact cannot bounce',()=>{
 const size:Vec=[2,1.4,4],mass=1600,p:Vec=[0,1,0],m=7200,b:Vec=[1.1,1,4]
 const face=contactPatch(p,0,size,b,0,size)
 const incoming:Vec=[.3,0,8],u:Vec=[.2,0,-5]
 const a={id:'car',p,yaw:0,size,mass,occupied:true,incoming}
 const pair=bumperExchange(a,size,m,u,-.21,face,.23)
 for(const i of [0,2])assert(Math.abs(mass*(pair.post[i]-incoming[i])+m*(pair.linear[i]-u[i]))<1e-7)
 const energy=(v:Vec,w:number)=>v[0]**2+v[2]**2+20*w*w/12
 assert(mass*energy(pair.post,pair.yaw)+m*energy(pair.linear,pair.spin)<mass*energy(incoming,.23)+m*energy(u,-.21))
 const flat=contactPatch(p,0,size,[0,1,4],0,size)
 const slow=bumperExchange({...a,incoming:[0,0,.3]},size,m,[0,0,0],0,flat)
 assert(Math.abs(slow.post[2]-slow.linear[2])<1e-8)
 assert.equal(bumperExchange({...a,incoming:u},size,m,incoming,0,flat).impulse,0)
})

test('An angled bumper uses the swept corner. Flat contact ignores a one-sided witness',()=>{
 const p:Vec=[0,1,0],size:Vec=[2,1.4,4],incoming:Vec=[0,0,6],rest:Vec=[0,0,0]
 const a={id:'car',p,yaw:0,size,mass:1650,occupied:true,incoming}
 const hit=(turn:number)=>{
   const c=Math.cos(turn),s=Math.abs(Math.sin(turn))
   const b:Vec=[0,1,2+2*c+s]
   const q:Vec=[Math.sign(turn)*(c-2*s),1,2]
   const f=contactPatch(p,0,size,b,turn,size,q)
   assert(Math.abs(f.at[0]-q[0])<1e-8)
   const flip=contactPatch(b,turn,size,p,0,size,q)
   assert(Math.hypot(...delta(f.at,flip.at))<1e-8)
   return bumperExchange(a,size,1650,rest,0,f)
 }
 const left=hit(.65),right=hit(-.65)
 assert(Math.abs(left.yaw)>.15&&Math.abs(left.yaw+right.yaw)<1e-8)
 assert(Math.abs(left.spin+right.spin)<1e-8)
 for(const angle of [0,.003,Math.PI/2]){
   const b:Vec=[0,1,angle>1?3:4]
   const f=contactPatch(p,0,size,b,angle,size,[.92,1,2])
   assert(Math.abs(f.at[0])<1e-8)
   assert(Math.abs(bumperExchange(a,size,1650,rest,0,f).yaw)<1e-8)
 }
})

// Keep the map's spawn, orientation, road markings and blockers intact.
function parkedDriver(f:ReturnType<typeof setup>,id:string){
 const {s,w,lot,p}=f
 w.physics.ensure(w.physics.p(id))
 const unit=lot['read'](w.defs.get(id)!)
 assert(unit)
 lot['active']=unit;lot['unbox'](id)
 const c=unit.motor
 s.select(c,unit.doors,id)
 s.ride=true;p.place(s.seatPoint);w.actor.p=vec(p);w.physics.place(w.actor.p)
 lot.sync();s.refresh()
 return {c,input:controls(f)}
}

for(const id of [bus,'fleet.coach.paifang',parcel])test('A heavy vehicle can leave its original parking bay: '+id,t=>{
 const f=setup(),{w,clear}=f
 try{
   const {c,input}=parkedDriver(f,id)
   const x0=c.x,z0=c.z
   const step=(n:number,move=0,brake=false)=>{
     Object.assign(input,{move,brake})
     for(let j=0;j<n;j++)w.step()
   }
   step(10)
   assert.equal(c.kind,'paved')
   step(200,1)
   const travel=Math.hypot(c.x-x0,c.z-z0),speed=c.speed
   assert(travel>4.5&&speed>3.5,JSON.stringify({id,travel,speed}))
   step(115,0,true)
   const x1=c.x,z1=c.z
   step(115,-1)
   const back=Math.hypot(c.x-x1,c.z-z1)
   assert(back>1&&c.speed<-.7)
   t.diagnostic(JSON.stringify({travel,speed,back}))
 }finally{clear()}
})

test('A coach starts on soft ground without losing the grass penalty',()=>{
 const f=setup(),{w,g,clear}=f
 try{
   const {c,input}=parkedDriver(f,bus)
   const x0=c.x,z0=c.z
   g.kind=()=> 'grass'
   input.move=1
   for(let j=0;j<200;j++)w.step()
   const travel=Math.hypot(c.x-x0,c.z-z0)
   assert.equal(c.kind,'grass')
   assert(travel>2&&travel<5.5&&c.speed>1.3)
 }finally{clear()}
})

// Start already in the white saloon on the four-car row, then back onto
// the road and turn across the hatch.
test('An oblique hit between the actual parked saloons releases both bumpers',t=>{
 const f=setup(),{s,g,w,clear}=f
 try{
   const {c,input}=parkedDriver(f,first)
   const z0=c.z,start=w.physics.p(next),b=w.physics.object(next)
   let gap=1
   const step=(n:number,move=0,left=0,brake=false,done=()=>false)=>{
     Object.assign(input,{move,left,brake})
     for(let j=0;j<n;j++){
       w.step()
       gap=Math.min(gap,bumperGap(c,b))
       if(done())break
     }
   }
   step(5)
   step(260,-1,0,false,()=>Math.abs(c.z-z0)>=5)
   step(75,0,0,true)
   step(18,0,1)
   step(230,1,1,false,()=>s.events.some(e=>e.name==='car.displace'))
   assert(s.events.some(e=>e.name==='car.displace'))
   step(86,1);step(87,0,0,true)
   const travel=Math.hypot(...delta(w.physics.p(next),start))
   assert(travel>1&&gap>-.006)
   assert(g.live!.traffic.some(e=>e.id===next))
   t.diagnostic(JSON.stringify({travel,gap}))
 }finally{clear()}
})

test('The four bays lead through brush to a trunk, then allow reverse under pressure',t=>{
 const f=setup(),{s,g,w,clear}=f
 try{
   const {c,input}=parkedDriver(f,first)
   const z0=c.z,start=w.physics.p(next)
   const step=(n:number,move=0,left=0,brake=false,done=()=>false)=>{
     Object.assign(input,{move,left,brake})
     for(let i=0;i<n;i++){w.step();if(done())break}
   }
   step(5)
   step(260,-1,0,false,()=>c.z-z0>=4.25)
   step(75,0,0,true)
   step(18,0,1)
   step(230,1,1,false,()=>s.events.some(e=>e.name==='car.displace'))
   assert(s.events.some(e=>e.name==='car.displace'))
   let drag=0
   step(450,1,0,false,()=>{
     for(const wheel of c.axles.patches){
       const q=c.at(wheel.x,0,wheel.z)
       drag=Math.max(drag,g.brush!.resistance(q.x,wheel.bottom,q.z,c.speed))
     }
     return false
   })
   const x=c.x,z=c.z,travel=Math.hypot(...delta(w.physics.p(next),start))
   assert(drag>.35&&travel>2)
   assert(z<z0-3.7&&z>z0-4.6,'past the low plants, short of the trunk')
   assert(Math.abs(c.speed)<.04)
   // A quarter-panel hit changes which end of the bumper reaches the
   // trunk. Measure the actual bumper against this tree's mesh.
   const stop=Array.from(g.names).filter(([,id])=>id==='surface.trunk.-38.-7')
     .map(([key])=>g.world.getCollider(key).contactShape(c.shape,
       {x,y:c.y+c.centre,z},rot(c.yaw),.012))
     .find(h=>h&&Math.hypot(h.point1.x+1215.7,h.point1.z+197.8)<.3)
   assert(stop&&stop.distance>-.002)
   const nose=(stop.point2.x-x)*Math.sin(c.yaw)+(stop.point2.z-z)*Math.cos(c.yaw)
   assert(nose>c.dims.length/2-.18)
   step(180,1)
   assert(Math.hypot(c.x-x,c.z-z)<.015,'no creeping into the tree')
   step(87,0,0,true);step(145,-1)
   assert(Math.hypot(c.x-x,c.z-z)>4)
   t.diagnostic(JSON.stringify({travel,drag,stop:[x,z],reverse:Math.hypot(c.x-x,c.z-z)}))
 }finally{clear()}
})

test('A fitted street page survives reloading, preserves its hard neighbours and stays local to this visit',()=>{
 const w=new World(def),other=new World(def)
 const g=new Ground(surfaceFor(def)!,ground,apron,false,trim)
 const empty='surface.wall-streets.-38.-7',mixed='surface.wall-streets.-38.-6'
 const here:Vec=[-1213.5,2.5,-193.5]
 try{
   for(const v of [w,other])v.physics.ensure(here)
   const before=w.physics.contactShape(mixed)!.vertices()!
   const block=w.physics.contactShape(empty)
   assert(block&&before.length>0)
   const s=w.physics.stream!,brush=g.brush!
   s.fitWalls(brush.walls)
   const check=()=>{
     assert(!w.physics.contactShape(empty))
     const after=w.physics.contactShape(mixed)!.vertices()!
     assert(after.length>0&&after.length<before.length)
     assert.deepEqual(after,brush.walls.get(mixed))
     assert(other.physics.contactShape(empty))
     assert.deepEqual(other.physics.contactShape(mixed)!.vertices(),before)
   }
   check()
   for(let i=0;i<4;i++)s.update([[762,2,558]])
   assert(!w.physics.contactShape(mixed))
   s.update([here]);check()
   assert(brush.nearby(-1215.4,-196.65,3.2))
   assert(!brush.nearby(769,557,5),'the distant courtyard never needs brush work')
   assert(brush.resistance(-1215.4,2.45,-196.65,7)>.5)
   assert.equal(brush.resistance(-1215.4,2.45,-196.65,0),0)
   assert.equal(brush.resistance(-1215.4,6,-196.65,7),0)
   const wrong=structuredClone(trim)
   wrong.stems[mixed][0][1]+=1
   assert.throws(()=>new Brush(surfaceFor(def)!,wrong.stems),/changed street edge/)
 }finally{w.dispose();other.dispose();g.world.free()}
})
