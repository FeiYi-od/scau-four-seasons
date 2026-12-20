/** Agent acceptance routes. Every control input goes through the normal command queue. */
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import type {Entity,Pack,Vec,WorldDef} from '../src/content/schema'
import {dist,plane,delta,forward,right,dot,wave} from '../src/kernel/math'
import {cycleLock} from '../src/systems/riding'
import {designs} from '../scripts/qa/vehicle-designs'
import {ready} from '../src/kernel/physics'
import {HZ,HEIGHT,type Cmd} from '../src/kernel/protocol'
import {World} from '../src/kernel/world'

await ready()
const campus=compile(loadSources('campus'),'campus')
const workshop=compile(loadSources('workshop'),'workshop')
const blue='fleet.blue', yellow='fleet.yellow', bench='workshop.bench'
const drive={type:'move',forward:1,right:0} as const
const brake={type:'move',forward:0,right:0,brake:true} as const
const ride={type:'ride',id:blue} as const
const summon={type:'summon',id:blue} as const
const off={type:'dismount'} as const
const box=(id:string,p:Vec,size:Vec):Entity=>({id,name:id,p,body:{mode:'fixed',shape:'box',size}})
const zone=(id:string,p:Vec,size:Vec):Entity=>({id,name:id,p,zone:{size}})
const entryId='test.entry'

/** A third-party content pack borrowing only the stock scooter's physical specification. */
function course(entities:Entity[]=[],options:{
  start?:Vec;parking?:Vec;yaw?:number;floor?:boolean;forbidden?:string[];route?:string[];vehicle?:string
}={}):WorldDef{
  const bike=structuredClone(campus.entities.find(e=>e.id===(options.vehicle??blue))!)
  const start=options.start??[-1.2,0,0]
  const p=options.parking??[0,0,0]
  delete bike.view
  // This lane replaces the original bay and its grade in world space.
  delete bike.ride!.access
  delete bike.ride!.parkPitch
  bike.p=[p[0],p[1]+bike.ride!.offset[1],p[2]]
  bike.yaw=options.yaw??0
  bike.ride!.parking=['test.park']
  bike.ride!.noRide=options.forbidden??[]
  const pack:Pack={schema:1,map:'test',id:'test',title:'测试场',spawn:entryId,
    entities:[
      {id:entryId,name:'起点',p:start,anchor:{target:[start[0],1.65,start[2]-5],travel:true}},
      {id:'test.park',name:'停车位',p,anchor:{target:[p[0],1.65,p[2]-5],travel:false}},
      ...(options.floor===false?[]:[box('test.ground',[0,-.25,0],[60,.5,60])]),
      ...entities,bike,
    ]}
  if(options.route)pack.actions=[{id:'test.lap',title:'绕场一圈',description:'按顺序通过四个检查点',icon:'ride',route:options.route}]
  return compile([{file:'test-course.json',data:pack}],'test')
}

function scenario(title:string,def:WorldDef,check:(w:World)=>void){
  test('interaction / '+title,()=>{
    const w=new World(def)
    try{check(w)}finally{w.dispose()}
  })
}
function send(w:World,cmd:Cmd){
  const rejection=w.run(cmd,'agent').find(e=>e.type==='command.rejected')
  assert(!rejection,JSON.stringify({cmd,reason:rejection?.data?.reason}))
  if(cmd.type==='ride'||cmd.type==='dismount'){
    const move=w.actor.transition
    assert(move,'missing physical transfer')
    w.advance(move.duration-move.index)
    assert.equal(w.actor.riding,cmd.type==='ride'?cmd.id:null)
  }
}
function reject(w:World,cmd:Cmd,reason:string){
  const refusal=w.run(cmd,'agent').find(e=>e.type==='command.rejected')
  assert.equal(refusal?.data?.reason,reason)
}
const events=(w:World,type:string,subject?:string,target?:string)=>w.events.since(0,{type,subject,target}).events
function pulse(w:World,ticks:number,forward:number,right=0){
  send(w,{type:'move',forward,right})
  w.advance(ticks-1)
}
function replay(w:World){
  const recorded=JSON.parse(JSON.stringify(w.recording)) as typeof w.recording
  const copy=new World(w.def)
  try{
    assert.equal(recorded.version,copy.def.version)
    let next=0
    for(let tick=1;tick<=recorded.ticks;tick++){
      while(recorded.steps[next]?.tick===tick){
        const step=recorded.steps[next++]
        assert.equal(step.origin,'agent')
        copy.request(step.cmd,step.origin)
      }
      copy.step()
    }
    assert.equal(next,recorded.steps.length)
    assert.deepEqual(copy.save(),w.save())
  }finally{copy.dispose()}
}

// Returning the helmet at rest and stepping off a moving platform are
// two paths through the same controller. Both must save and replay.
for(const [label,throttle,steer,ticks] of [
  ['full speed',1,0,152],['right turn',1,.74,92],['reverse',-1,-.36,75],['barely rolling',.042,0,9]
] as const)scenario('exit during '+label+' preserves motion and causal history',course(),w=>{
  send(w,ride)
  pulse(w,ticks,throttle,steer)
  const v=w.state.vehicles[blue],initial=v.speed,from=w.position(blue)
  assert(Math.abs(initial)>.04)
  send(w,{type:'use'})
  const t=w.actor.transition!
  assert.equal(t.rolling,initial)
  assert(t.duration<65&&w.describeActor().camera.look)
  assert((v.speed-initial)*Math.sign(initial)>-.04,'unexpected brake')
  send(w,{type:'look',yaw:w.actor.yaw+.48,pitch:-.22})
  w.advance(16)
  const restored=new World(w.def)
  try{
    restored.load(JSON.parse(JSON.stringify(w.save())))
    const n=t.duration-t.index
    for(const env of [w,restored]){
      env.advance(n)
      const bike=env.state.vehicles[blue]
      assert(!env.actor.riding&&!env.actor.transition)
      assert.equal(env.actor.helmet,blue)
      assert.equal(env.actor.pitch,-.22)
      assert(dist(from,env.position(blue))>.01)
      if(Math.abs(initial)>2){
        assert(bike.coast)
        assert(Math.abs(dot(env.actor.v,forward(bike.yaw))-bike.speed)<.001)
        assert.equal(events(env,'vehicle.parked').length,0)
        assert(Math.sign(bike.speed)===Math.sign(initial))
      }
    }
    assert(dist(w.actor.p,restored.actor.p)<.002)
    const coast=JSON.parse(JSON.stringify(w.save()))
    if(v.coast){
      restored.load(coast)
      const p=w.position(blue),m=v.odometer
      w.advance(400);restored.advance(400)
      assert.equal(v.speed,0);assert(!v.coast)
      assert(v.odometer>m+.01&&dist(p,w.position(blue))>.02)
      assert(dist(w.position(blue),restored.position(blue))<.003)
      const parked=events(restored,'vehicle.parked',blue)
      assert.equal(parked.length,1)
      assert.deepEqual(restored.events.trace(parked[0].id).path.map(x=>x.type),
        ['command.requested','transfer.started','vehicle.dismounted','vehicle.parked'])
      const tampered=structuredClone(coast)
      delete tampered.state.vehicles[blue].coast
      assert.throws(()=>restored.load(tampered),/vehicle/)
    }
    send(w,{type:'stow'})
    assert.equal(w.actor.helmet,undefined)
    assert.equal(events(w,'vehicle.parked',blue).length,1)
    replay(w)
  }finally{restored.dispose()}
})

scenario('a coasting chassis collides with the world after separation',course([
  box('test.stop',[0,.83,-13],[16,1.66,.2])
]),w=>{
  send(w,ride);pulse(w,158,1)
  send(w,off)
  assert(w.state.vehicles[blue].coast)
  const released=w.actor.p
  assert(released[2]>-12)
  w.advance(380)
  assert(w.position(blue)[2]>-12.9)
  const hit=events(w,'vehicle.impact',blue,'test.stop')
  assert.equal(hit.length,1)
  assert.equal(events(w,'actor.blocked','player','test.stop').length,0)
  const parent=w.events.trace(hit[0].id).path.at(-2)!
  assert.equal(parent.type,'vehicle.dismounted')
  assert.equal(w.state.vehicles[blue].speed,0)
  replay(w)
})

scenario('rolling departure is interruptible and a released vehicle can be caught again',course(),w=>{
  send(w,ride);pulse(w,105,1)
  send(w,{type:'use'});w.advance(13)
  send(w,{type:'cancel'});w.advance(18)
  assert(w.actor.riding===blue&&w.state.vehicles[blue].speed>2)
  assert(!w.actor.transition&&!w.state.vehicles[blue].coast)
  assert(!w.actor.helmet)
  send(w,off)
  assert(w.state.vehicles[blue].coast)
  send(w,{type:'use'})
  assert(w.state.actor.transition?.equipped)
  assert.equal(w.describeActor().sample.action,'free','a worn helmet cannot pull the body onto the deck during approach')
  assert.equal(events(w,'vehicle.caught').length,1)
  w.advance(220)
  assert.equal(w.actor.riding,blue)
  assert.equal(w.actor.helmet,undefined)
  assert(!w.state.vehicles[blue].coast)
  send(w,off)
  replay(w)
})

// Independent 2-D separating-axis check, not the runtime's centre-point predicate.
type Footprint={p:Vec;yaw:number;size:Vec}
function footprint(w:World,id:string):Footprint{
  const e=w.defs.get(id)!
  const size=e.body?.shape==='box'?e.body.size:e.zone!.size
  return {p:w.position(id),yaw:w.state.vehicles[id]?.yaw??0,size}
}
function separated(a:Footprint,b:Footprint){
  const radius=(e:Footprint,axis:Vec)=>(e.size[0]*Math.abs(dot(right(e.yaw),axis))+e.size[2]*Math.abs(dot(forward(e.yaw),axis)))/2
  return [right(a.yaw),forward(a.yaw),right(b.yaw),forward(b.yaw)].some(axis=>
    Math.abs(dot(delta(a.p,b.p),axis))>=radius(a,axis)+radius(b,axis)-.002)
}

for(const id of [blue,yellow])scenario(id+' / leaning against a wall never excludes all nearby parking',
  course([box('test.wall',[0,1,.41],[24,2,.2])],{start:[0,0,0],vehicle:id,parking:[12,0,-8]}),w=>{
    w.advance(20)
    pulse(w,20,-1)
    send(w,brake);w.advance(24)
    assert(.31-w.actor.p[2]<.34)
    send(w,{type:'summon',id})
    assert(plane(w.actor.p,w.position(id))<2.4)
    assert(w.position(id)[2]<0)
    send(w,{type:'ride',id})
    pulse(w,150,1)
    assert(w.actor.p[2]<-4)
    replay(w)
  })

for(const id of [blue,yellow])scenario(id+' / parking at a curb also leaves room for the round tyre to roll',
  campus,w=>{
    const first=w.save()
    for(const [site,angle] of [['campus.engineering',315],['campus.hs.dorm12',112.5],['campus.hs.dorm13',67.5],
      ['campus.xy.fan',0],['campus.xy.fan',225]] as const){
      w.load(first)
      send(w,{type:'travel',id:site});w.advance(23)
      send(w,{type:'look',yaw:angle*Math.PI/180,pitch:-.085})
      send(w,{type:'summon',id});w.advance(9)
      send(w,{type:'ride',id});w.advance(4)
      pulse(w,68,1)
      assert(w.state.vehicles[id].odometer>.5,site+' heading '+angle)
    }
  })

scenario('same tick summons reserve independent outdoor spaces',campus,w=>{
  w.request(summon,'agent')
  w.request({...summon,id:yellow},'agent')
  w.step()
  assert.equal(events(w,'vehicle.summoned').length,2)
  const a=footprint(w,blue), b=footprint(w,yellow)
  assert(separated(a,b),'overlapping parked scooters '+JSON.stringify([a.p,b.p]))
  replay(w)
})

scenario('indoor summon respects current floor and leaves the other scooter untouched',campus,w=>{
  const initial=w.position(yellow)
  send(w,{type:'travel',id:'arena.point.court'})
  send(w,summon)
  assert(!separated(footprint(w,blue),footprint(w,'zone.court')))
  assert.deepEqual(w.position(yellow),initial)
  assert.equal(w.actor.destination,blue)
  assert(events(w,'vehicle.summoned',blue).length)
  send(w,ride)
  assert.equal(w.actor.riding,blue)
  assert(w.inside('zone.court'))
  assert(w.physics.support(w.actor.p))
})

scenario('a walkway name never prevents parking on clear ground',campus,w=>{
  send(w,{type:'travel',id:'arena.point.westWalk'})
  send(w,{type:'look',yaw:Math.PI,pitch:0})
  pulse(w,40,1)
  send(w,brake)
  w.advance(18)
  send(w,summon)
  const bike=footprint(w,blue),path=footprint(w,'zone.westwalk')
  assert(!separated(bike,path))
  assert(plane(w.actor.p,bike.p)<2.4)
  send(w,ride)
  assert.equal(w.actor.riding,blue)
  assert(w.physics.support(w.actor.p))
})

const deny=zone('test.pedestrian',[0,1,-8],[15,4,4])
scenario('explicit opt-in course constraint, reverse out and dismount',course([deny],{forbidden:[deny.id]}),w=>{
  send(w,ride)
  pulse(w,235,1)
  assert(separated(footprint(w,blue),footprint(w,deny.id)))
  assert(events(w,'actor.blocked','player',deny.id).some(e=>e.data?.reason==='dismount'))
  const z=w.position(blue)[2]
  assert(z < -4)
  pulse(w,95,-1)
  assert(w.position(blue)[2]>z+1.3)
  send(w,brake)
  w.advance(HZ)
  send(w,off)
  assert.equal(w.actor.riding,null)
})

for(const {id} of designs(campus.entities).filter(e=>!e.ride!.cabin&&!e.ride!.cart)){
  scenario(id+' / every full-lock reversal frame can be saved, resumed and replayed',course([],{vehicle:id}),w=>{
    send(w,{type:'ride',id})
    pulse(w,35,0,1)
    const copy=new World(w.def),v=w.state.vehicles[id]
    try{
      for(const sign of [-1,1]){
        assert(sign*v.steer>.55&&v.steerRate===0)
        let previous=v.steer
        pulse(w,1,0,sign)
        for(let step=1;step<35;step++){
          assert(Math.abs(v.steerRate)<=15)
          assert(Math.abs(v.steer-previous)*HZ<=15+1e-9)
          assert(Math.abs(v.steer)<=.578&&v.speed===0&&v.roll===0)
          if(step===5)assert(sign*v.steer<0,'fork must change sides within 56 ms')
          copy.load(JSON.parse(JSON.stringify(w.save())))
          previous=v.steer
          w.step();copy.step()
          assert.deepEqual(copy.state.vehicles[id],v)
        }
        assert(-sign*v.steer>.55&&v.steerRate===0)
      }
      const forged=JSON.parse(JSON.stringify(w.save()))
      forged.state.vehicles[id].steerRate=15.001
      assert.throws(()=>copy.load(forged),/invalid-vehicle/)
      replay(w)
    }finally{copy.dispose()}
  })
}

for(const direction of [1,-1]){
  const waypoints=[[0,-5.5],[7,-8.6],[10.8,-1],[3,2.2]].map(([x,z],i)=>
    zone('test.check'+i,[x*direction,1,z],[2,4,2]))
  const route=waypoints.map(e=>e.id)
  scenario((direction>0?'clockwise':'counter-clockwise')+' lap, brake, park and replay',course(waypoints,{route}),w=>{
    send(w,{type:'action',id:'test.lap'})
    send(w,ride)
    const s=w.defs.get(blue)!.ride!,speed=3.47,cruise=speed/s.maxSpeed
    // Request the same quarter circle at the same speed and duration.
    // A full input now turns more than 103 degrees over these 97 ticks.
    const ticks=97,radius=speed*ticks/HZ/(Math.PI/2)
    const axis=Math.atan(s.wheelbase/radius)/cycleLock(s,speed)
    assert(axis>0&&axis<=1)
    pulse(w,189,cruise)
    for(let i=0;i<4;i++){
      pulse(w,ticks,cruise,direction*axis)
      if(i!==3){
        pulse(w,156,cruise)
        assert(Math.abs(wave(w.state.vehicles[blue].yaw+direction*(i+1)*Math.PI/2))<.045)
      }
    }
    assert(w.describeActor().permissions.dismount.ok)
    reject(w,{type:'travel',id:entryId},'dismount-first')
    send(w,brake)
    w.advance(HZ)
    const v=w.state.vehicles[blue]
    const entries=events(w,'zone.entered','player'),hits=events(w,'activity.waypoint','test.lap')
    assert.deepEqual(entries.map(e=>e.target),route)
    assert.deepEqual(hits.map(e=>e.target),route)
    assert.deepEqual(hits.map(e=>e.cause),entries.map(e=>e.id))
    assert.equal(events(w,'activity.completed','test.lap').length,1)
    assert(Math.abs(v.yaw)<.09)
    assert(v.odometer>37 && v.odometer<42)
    assert(plane(w.position(blue),[0,0,0])<1.2)
    assert.equal(v.speed,0)
    send(w,off)
    const parked=w.position(blue)
    assert.equal(events(w,'vehicle.parked',blue).length,1)
    w.advance(HZ)
    assert.deepEqual(w.position(blue),parked)
    assert.equal(w.actor.riding,null)
    assert(w.actor.grounded)
    replay(w)
  })
}

for(const [id,limit] of [[blue,8.05],[yellow,7.2]] as const)
scenario(id+' midrange, full-speed save, dry stopping distance and replay',course([],{vehicle:id}),w=>{
  send(w,{type:'ride',id})
  const v=w.state.vehicles[id]
  pulse(w,27,1)
  assert(Math.abs(v.speed-4.55*27/HZ)<.001,'preserve parking control')
  w.advance(63)
  assert(v.speed>4.86&&v.speed<5.06,'first second')
  w.advance(90)
  assert.equal(v.speed,limit)
  const copy=new World(w.def)
  try{
    copy.load(JSON.parse(JSON.stringify(w.save())))
    for(const env of [w,copy]){
      const bike=env.state.vehicles[id],start=bike.odometer
      assert.equal(bike.speed,limit)
      send(env,brake);env.advance(91)
      assert.equal(bike.speed,0)
      const distance=bike.odometer-start
      assert(distance>limit**2/18&&distance<limit**2/15.3,JSON.stringify({id,distance}))
      assert.equal(events(env,'vehicle.impact').length,0)
    }
    assert(dist(w.position(id),copy.position(id))<.002)
    replay(w)
  }finally{copy.dispose()}
})

scenario('a JSON save halfway around a bend resumes heading, velocity and mileage',course(),w=>{
  send(w,ride)
  pulse(w,92,1,.57)
  const copy=new World(w.def)
  try{
    copy.load(JSON.parse(JSON.stringify(w.save())))
    w.advance(180)
    copy.advance(180)
    assert.equal(copy.actor.riding,blue)
    assert(dist(w.position(blue),copy.position(blue))<.035)
    const v=w.state.vehicles[blue],b=copy.state.vehicles[blue]
    assert(Math.abs(v.yaw-b.yaw)<.003 && Math.abs(v.odometer-b.odometer)<.04)
  }finally{copy.dispose()}
})

const gate:Entity={id:'test.gate',name:'道闸',p:[0,1.5,-10],
  body:{mode:'kinematic',shape:'box',size:[3,3,.065]},
  slide:{gate:'test.sensor',travel:[3.2,0,0],seconds:.48,delay:.13}}
const sensor:Entity={...zone('test.sensor',[0,1.5,-1],[4,3,7]),zone:{size:[4,3,7],door:true}}
for(const moving of [false,true])
scenario('no tunnelling through a 65 mm '+(moving?'closing':'closed')+' gate at full speed',
course([moving?gate:{...gate,slide:{...gate.slide!,delay:.09}},sensor]),w=>{
  w.advance(72)
  assert.equal(w.state.gates[gate.id].fraction,1)
  send(w,ride)
  pulse(w,335,1)
  const closed=events(w,'gate.closed',gate.id)[0]
  const blocked=events(w,'actor.blocked','player',gate.id)[0]
  assert(closed && blocked)
  assert(moving?blocked.tick<closed.tick:closed.tick<blocked.tick)
  assert(w.position(blue)[2]<-8 && w.position(blue)[2]>-9.3)
  assert(separated(footprint(w,blue),footprint(w,gate.id)))
})

const roof=box('test.lintel',[0,1.4,-6],[12,.3,.1])
scenario('rider headroom constrains travel even when the scooter body fits',course([roof]),w=>{
  send(w,ride)
  pulse(w,245,1)
  assert(w.actor.p[2]>-5.96,'rider went through a 1.25 m opening at '+w.actor.p)
})

const rail=box('test.guard',[-.565,.27,0],[.06,.54,8])
scenario('dismount selects the free side instead of stepping through a knee-high rail',course([rail],{start:[1.2,0,0]}),w=>{
  send(w,ride)
  send(w,off)
  assert.equal(w.actor.riding,null)
  assert(w.actor.p[0]>-.535,'dismounted across guardrail at '+w.actor.p)
})

const edge=box('test.ledge',[0,-.15,4],[50,.3,12])
scenario('driving off an unsupported edge cannot strand a rider under the map',course([edge],{floor:false}),w=>{
  send(w,ride)
  pulse(w,125,1)
  send(w,brake)
  w.advance(5*HZ)
  assert(w.actor.grounded && w.actor.p[1]>=-.002,'still falling below the world '+w.actor.p)
  assert(w.actor.p[2] >= -2+.51072-.002,'front wheel must stop on top of the ledge')
  assert(Math.abs(w.state.vehicles[blue].pitch)<.001,'ledge must not tilt the body into the ground')
  if(w.actor.riding)send(w,off)
  assert.equal(w.actor.riding,null)
})

for(const vehicle of [blue,yellow]){
  const platform=(step:number,z=0)=>course([
    box('test.begin',[0,-.5,-1],[50,1,22]),
    box('test.next',[0,step/2-.5,-22],[50,1+step,20]),
  ],{vehicle,floor:false,start:[-1.2,0,z],parking:[0,0,z]})
  scenario(vehicle+' / start under power against a raised lip',platform(.19,-11.2),w=>{
    send(w,{type:'ride',id:vehicle})
    const v=w.state.vehicles[vehicle]
    assert.equal(v.speed,0)
    w.request(drive,'agent')
    let raised=false
    for(let n=0;n<190;n++){
      w.step()
      if(v.axles?.air===1&&v.pitch>.12)raised=true
    }
    assert(raised&&w.actor.p[2]<-16&&Math.abs(w.actor.p[1]-.193)<.004)
    assert.equal(events(w,'vehicle.impact').length,0)
    replay(w)
  })
  for(const angle of [.21,.81])for(const up of [true,false]){
    const h=10*Math.tan(angle)
    const slope=box('test.slope',[0,h/2-.075*Math.cos(angle),-17-.075*Math.sin(angle)],[50,.15,10/Math.cos(angle)])
    slope.body!.rotation=[angle,0,0]
    scenario(vehicle+' / '+(up?'up':'down')+' a '+Math.round(angle*180/Math.PI)+' degree ramp',course([
      box('test.begin',[0,-.5,-1],[50,1,22]),slope,box('test.landing',[0,h-.5,-32],[50,1,20]),
    ],{vehicle,floor:false,...(up?{}:{yaw:Math.PI,start:[-1.2,h,-34],parking:[0,h,-34]})}),w=>{
      send(w,{type:'ride',id:vehicle})
      const v=w.state.vehicles[vehicle],from=w.actor.p
      w.request({...drive,forward:angle>.4?.43:1},'agent')
      let samples=0
      for(let n=0;n<1220&&plane(w.actor.p,from)<29;n++){
        w.step()
        const z=-w.actor.p[2]
        if(z>15&&z<19){
          samples++
          assert.notEqual(v.axles?.air,3,'artificial hop in the middle of a plane')
          assert(Math.abs(v.pitch-(up?angle:-angle))<.005)
          assert(Math.abs(w.actor.p[1]-(z-12)*Math.tan(angle))<.009)
        }
      }
      assert(samples>40&&plane(w.actor.p,from)>=29)
      assert(Math.abs(w.actor.p[1]-(up?h:0))<.005)
      assert.equal(events(w,'vehicle.impact').length,0)
    })
  }
  for(const step of [.10,.20,.42,.83])scenario(vehicle+' / a rolling tyre at '+Math.round(step*100)+' cm',platform(step),w=>{
    send(w,{type:'ride',id:vehicle})
    const v=w.state.vehicles[vehicle]
    let rise=0,speed=0
    w.request(drive,'agent')
    for(let n=0;n<355;n++){
      const h=w.actor.p[1]
      w.step()
      rise=Math.max(rise,w.actor.p[1]-h)
      if(w.actor.p[2]<-10)speed=Math.max(speed,v.speed)
    }
    assert.equal(speed,w.defs.get(vehicle)!.ride!.maxSpeed)
    if(step<.83){
      assert(w.actor.p[2]<-18&&Math.abs(w.actor.p[1]-step)<.005)
      assert(rise>.008&&rise<(step>.3?.08:.052),'cross the rim progressively')
      assert.equal(events(w,'vehicle.impact').length,0)
    }else{
      assert.equal(v.speed,0)
      assert(w.actor.p[2]>-11.4&&w.actor.p[1]<.01)
      assert.equal(events(w,'vehicle.impact',vehicle,'test.next').length,1)
    }
    replay(w)
  })
  for(const up of [true,false])scenario(vehicle+' / nine consecutive '+(up?'rising':'falling')+' treads',course([
    box('test.begin',[0,-.5,-1],[50,1,22]),
    ...Array.from({length:9},(_,i)=>{
      const h=.19*(i+1)
      return box('test.step'+i,[0,h/2-.5,-12-.3*(i+.5)],[50,h+1,.3])
    }),
    box('test.landing',[0,.355,-24.7],[50,2.71,20]),
  ],{vehicle,floor:false,...(up?{}:{yaw:Math.PI,start:[-1.2,1.71,-24],parking:[0,1.71,-24]})}),w=>{
    send(w,{type:'ride',id:vehicle})
    const v=w.state.vehicles[vehicle],from=w.actor.p
    const first=w.events.seq
    w.request(drive,'agent')
    let tilt=0,drops=0
    for(let i=0;i<434;i++){
      w.step()
      tilt=Math.max(tilt,Math.abs(v.pitch))
      if(v.axles?.air)drops++
    }
    assert(drops>8&&tilt>.12&&tilt<=.84)
    assert.equal(v.speed,w.defs.get(vehicle)!.ride!.maxSpeed)
    assert(plane(from,w.actor.p)>21)
    assert(Math.abs(w.actor.p[1]-(up?1.71:0))<.006)
    assert(!w.events.since(first).events.some(e=>['vehicle.impact','actor.blocked','actor.recovered'].includes(e.type)))
    replay(w)
  })
  scenario(vehicle+' / drop, unsupported steering, JSON flight resume and two-wheel landing',platform(-.42),w=>{
    send(w,{type:'ride',id:vehicle})
    const v=w.state.vehicles[vehicle]
    let drops=0
    w.request(drive,'agent')
    for(let n=0;n<355&&v.axles?.air!==3;n++){
      w.step()
      if(v.axles?.air===1)drops++
    }
    assert(drops>=8&&v.axles?.air===3)
    const saved=JSON.parse(JSON.stringify(w.save()))
    const copy=new World(w.def),initial=w.actor.p[1]
    try{
      for(const field of ['front','rear','air']){
        const forged=structuredClone(saved)
        forged.state.vehicles[vehicle].axles[field]=123
        assert.throws(()=>copy.load(forged),/invalid-vehicle/)
      }
      copy.load(saved)
      for(const env of [w,copy]){
        const machine=env.state.vehicles[vehicle]
        const {yaw,speed,axles}=machine
        const vertical=axles!.front
        send(env,{...brake,right:1})
        assert.equal(machine.axles?.air,3)
        assert.equal(machine.speed,speed)
        assert.equal(machine.yaw,yaw)
        assert(Math.abs(machine.axles.front-vertical+9.81/HZ)<1e-6)
        assert(env.actor.p[1]<initial&&env.actor.p[1]>initial-.03)
        env.advance(160)
        assert.equal(machine.speed,0)
        assert.equal(machine.axles,undefined)
        assert(Math.abs(env.actor.p[1]+.42)<.005)
        assert(!events(env,'vehicle.impact').length)
      }
      assert(dist(w.actor.p,copy.actor.p)<.002)
      replay(w)
    }finally{copy.dispose()}
  })
}

const ramp=['ramp','deck-slab','floor','ramp.fill1','ramp.fill2','ramp.fill3','ramp.fill4'].map(suffix=>
  workshop.entities.find(e=>e.id==='workshop.'+suffix)!)
for(const uphill of [true,false]){
  const x=uphill?0:9.91,y=uphill?.1:.94
  const track=course(ramp,{parking:[x,y,-4.3],start:[x,y,-5.54],yaw:uphill?-Math.PI/2:Math.PI/2,floor:false})
  scenario((uphill?'climb':'descend')+' the authored 0.84 m incline',track,w=>{
    send(w,ride)
    pulse(w,180,1)
    assert.equal(w.actor.riding,blue)
    assert(w.actor.grounded)
    assert(Math.abs(w.actor.p[2]+4.3)<.06)
    assert(uphill?w.actor.p[0]>7.5:w.actor.p[0]<1.8)
    assert(Math.abs(w.actor.p[1]-(uphill?.94:.1))<.1)
    assert(!events(w,'actor.recovered').length)
  })
}

scenario('jump has a ballistic apex, no midair retry, and no vehicle jump',course(),w=>{
  send(w,{type:'jump'})
  reject(w,{type:'jump'},'not-grounded')
  let peak=0
  for(let i=0;i<120;i++){w.step();peak=Math.max(peak,w.actor.p[1])}
  assert(peak>1.0 && peak<1.16)
  assert(w.actor.grounded && w.actor.p[1]<.06)
  assert.equal(events(w,'actor.landed').length,1)
  send(w,ride)
  reject(w,{type:'jump'},'not-grounded')
})
scenario('a jump cannot pass through a low ceiling',course([box('test.ceiling',[-1.2,2.2,0],[1.5,.2,2])]),w=>{
  send(w,{type:'jump'})
  let peak=0
  for(let i=0;i<HZ;i++){w.step();peak=Math.max(peak,w.actor.p[1])}
  assert(peak>.16 && peak+HEIGHT<=2.11)
  assert(w.actor.grounded)
})

scenario('pickup keeps a long body’s heading and turns sweep both ends clear of the player',course([
  {id:'test.trestle',name:'Hickory beam',p:[0,.26,-1.16],yaw:Math.PI-.14,
    grip:{reach:.9},body:{mode:'dynamic',shape:'box',size:[2.1,.48,.4],mass:12}}
],{start:[0,0,0],parking:[8,0,8]}),w=>{
  const item='test.trestle'
  w.advance(30)
  const heading=()=>{
    const [x,y,z,q]=w.physics.q(item)
    return Math.atan2(2*(x*z+y*q),1-2*(x*x+y*y))
  }
  const original=heading()
  send(w,{type:'grab',id:item})
  w.advance(60)
  assert(Math.cos(heading()-original)>.9998,'no unrequested spin on pickup')
  let prev=heading()
  for(const radians of [Math.PI/2,-Math.PI/2,Math.PI]){
    send(w,{type:'turn',radians})
    for(let i=0;i<110;i++){
      if(i)w.advance(1)
      const yaw=heading(),d=delta(w.position(item),w.actor.p)
      const gap=Math.hypot(Math.max(0,Math.abs(dot(right(yaw),d))-1.05),Math.max(0,Math.abs(dot(forward(yaw),d))-.2))
      const angle=Math.acos(Math.max(-1,Math.min(1,Math.cos(yaw-prev))))
      assert(gap>.29,'beam crossed player capsule at tick '+w.state.tick+' gap '+gap)
      assert(angle*HZ*Math.hypot(1.05,.2)<=4.01,'end overspeed')
      prev=yaw
    }
    assert.equal(w.actor.held,item)
  }
  assert(Math.cos(heading()-original)<-.995,'the beam was explicitly turned')
  replay(w)
})

scenario('an obstructed bench retains its jam duration when a second Agent resumes a save',workshop,w=>{
  send(w,{type:'look',yaw:Math.PI,pitch:0})
  function go(x:number,z:number){
    for(let i=0;i<5*HZ;i++){
      const dx=x-w.actor.p[0],dz=z-w.actor.p[2],d=Math.hypot(dx,dz)
      if(d<.032)break
      const gain=Math.min(1/d,3.4),clamp=(v:number)=>Math.max(-1,Math.min(1,v*gain))
      send(w,{type:'move',forward:clamp(dz),right:clamp(-dx)})
    }
    send(w,brake)
  }
  go(0,-6)
  w.advance(20)
  send(w,{type:'grab',id:bench})
  w.advance(45)
  go(0,.1)
  w.advance(10)
  assert.equal(w.actor.held,bench)
  assert.equal(events(w,'grip.obstructed','player',bench).length,1)
  assert(w.position(bench)[2]<0)
  const copy=new World(w.def)
  try{
    copy.load(JSON.parse(JSON.stringify(w.save())))
    w.advance(110)
    copy.advance(110)
    const lost=events(w,'grip.lost','player',bench)
    assert.equal(lost.length,1)
    assert.equal(events(copy,'grip.lost','player',bench)[0]?.tick,lost[0].tick)
    assert.equal(events(copy,'grip.obstructed','player',bench).length,0)
  }finally{copy.dispose()}
})

scenario('helmet lift needs clearance above a standing actor',course([
  box('test.low-canopy',[0,1.931,0],[6,.12,4])
]),w=>{
  assert(w.physics.canStand(w.actor.p))
  reject(w,ride,'boarding-blocked')
  assert(!w.actor.riding&&!w.actor.transition)
})

test('interaction / a thrown ball contacts a seated passenger instead of traversing their chest',()=>{
  const chair:Entity={id:'test.chair',name:'椅子',p:[1,.23,0],body:{mode:'fixed',shape:'box',size:[1.25,.46,.46]},
    seat:{slots:[{id:'a',at:[0,.23,0],height:.46,depth:.46}]}}
  const ball:Entity={id:'test.ball',name:'球',p:[4,.12,0],body:{mode:'dynamic',shape:'ball',mass:.64,radius:.12,restitution:.78}}
  for(const sitting of [true,false]){
    const w=new World(course([ball,...sitting?[chair]:[]],{start:sitting?[1,0,-1.22]:[-1.2,0,0]}),true)
    try{
      if(sitting){
        send(w,{type:'sit',id:'test.chair.a'})
        w.advance(w.actor.transition!.duration)
        assert(w.actor.seated)
      }else send(w,ride)
      const [x,,z]=w.actor.p
      const y=sitting?1.21:1.589
      w.run({type:'debug.place',id:ball.id,p:[x+2.77,y,z],velocity:[-16,0,0]},'debug')
      w.advance(18)
      assert(w.events.since(0,{type:'body.impact',subject:ball.id,target:'player'}).events.length,JSON.stringify({sitting,p:w.position(ball.id),events:w.events.since(0,{subject:ball.id}).events.slice(-3)}))
      assert(w.physics.velocity(ball.id)[0]>0)
      assert(sitting?w.actor.seated:w.actor.riding)
      assert(plane(w.actor.p,[x,0,z])<.003)
    }finally{w.dispose()}
  }
})

for(const gap of [.04,.6]){
  const first=box('test.near',[0,-.15,.5],[16,.3,13])
  const last=box('test.far',[0,-.15,-12-gap],[16,.3,12])
  scenario('tyre footprint / '+gap+' m across a real joint',course([first,last],{floor:false}),w=>{
    send(w,ride)
    pulse(w,205,1)
    const v=w.state.vehicles[blue]
    if(gap<.1){
      assert.ok(w.actor.p[2]<-9)
      assert.ok(v.speed>6.8)
      assert.equal(events(w,'vehicle.impact').length,0)
    }else{
      assert.ok(w.actor.p[2]>-6)
      assert.equal(v.speed,0)
      assert.ok(events(w,'vehicle.impact').length)
    }
    replay(w)
  })
}

const looseBall:Entity={id:'test.loose',name:'自由球',p:[.087,.125,-9],
  body:{mode:'dynamic',shape:'ball',mass:.61,radius:.122,restitution:.76,friction:.54}}
scenario('a rolling tyre imparts momentum to a free object instead of stopping as if at a wall',course([looseBall]),w=>{
  send(w,ride)
  pulse(w,247,1)
  assert.ok(w.actor.p[2]<-11)
  assert.ok(plane(w.position(looseBall.id),looseBall.p)>1)
  const impacts=events(w,'body.impact',looseBall.id,blue)
  assert.ok(impacts.some(e=>Number(e.data?.speed)>5&&Number(e.data?.energy)>2))
  assert.equal(events(w,'vehicle.impact').length,0)
  replay(w)
})

for(const id of [blue,yellow]){
  const drop=2.04
  scenario(id+' / leaving the saddle over a real drop continues both trajectories',course([
    box('test.upper',[0,-.25,-1],[42,.5,22]),
    box('test.lower',[0,-drop-.28,-26],[42,.56,38])
  ],{vehicle:id,floor:false}),w=>{
    send(w,{type:'ride',id})
    w.request(drive,'agent')
    const v=w.state.vehicles[id]
    for(let i=0;i<290&&v.axles?.air!==3;i++)w.step()
    assert.equal(v.axles?.air,3)
    const speed=v.speed
    send(w,{type:'use'})
    assert(w.actor.transition)
    w.advance(11)
    const copy=new World(w.def)
    try{
      copy.load(JSON.parse(JSON.stringify(w.save())))
      for(const env of [w,copy]){
        env.advance(env.actor.transition!.duration-env.actor.transition!.index)
        const bike=env.state.vehicles[id]
        assert(!env.actor.riding&&!env.actor.transition&&!env.actor.grounded)
        assert(env.actor.p[1]>-drop+.1&&env.actor.v[1]<-2)
        assert(bike.coast&&bike.axles?.air===3&&Math.abs(bike.speed-speed)<.05)
        const separated=events(env,'vehicle.dismounted','player',id)
        assert.equal(separated.at(-1)?.data?.airborne,true)
        assert.equal(separated.at(-1)?.data?.vertical,env.actor.v[1])
        assert(events(env,'transfer.blocked').length===0)
        const foot=env.actor.p
        env.advance(92)
        assert(env.actor.grounded&&Math.abs(env.actor.p[1]+drop)<.035)
        assert(env.actor.p[2]<foot[2]-.15)
        const landing=events(env,'actor.landed').at(-1)
        assert.equal(landing?.cause,separated.at(-1)?.id)
      }
      assert(dist(w.actor.p,copy.actor.p)<.003)
      assert(dist(w.position(id),copy.position(id))<.003)
    }finally{copy.dispose()}
    replay(w)
  })
}

for(const id of [blue,yellow])for(const side of [-1,1]){
  const wall='test.fence'
  const rail=box(wall,[side*2,1,-12],[.25,2.2,50])
  scenario(id+' / preserve tangential travel when brushing wall '+side,course([rail],{vehicle:id,yaw:-side*.18}),w=>{
    send(w,{type:'ride',id})
    w.request(drive,'agent')
    const machine=w.state.vehicles[id]
    let speed=Infinity
    for(let i=0;i<341;i++){
      w.step()
      if(machine.lastScrape)speed=Math.min(speed,machine.speed)
      assert(side*w.position(id)[0]<1.64,'crossed wall')
    }
    const scrapes=events(w,'vehicle.scraped',id,wall)
    assert(scrapes.length>0&&scrapes.length<5,'expected glancing contact '+JSON.stringify({n:scrapes.length,p:w.actor.p,v:machine}))
    assert.equal(events(w,'vehicle.impact',id,wall).length,0)
    assert.equal(events(w,'actor.blocked','player',wall).length,0)
    assert(w.actor.p[2]<-18&&speed>4.5)
    assert(Math.abs(machine.yaw)<.09)
    replay(w)
  })
}
