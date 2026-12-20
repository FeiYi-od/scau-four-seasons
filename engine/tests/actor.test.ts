// SPDX-License-Identifier: MIT
// This fixture deliberately has no compiled world, camera, DOM or physical engine.
import {test} from 'node:test'
import {strict as assert} from 'node:assert'
import type {Activity} from '../src/content/schema'
import {checkCommand,rest,specs,type Transition,type TravelState} from '../src/kernel/protocol'
import {actorDecision,actorIssue,actorSample,actorState,releaseInputs} from '../src/systems/actor'
import {fairWeather} from '../src/systems/weather'
import {transferDuration} from '../src/systems/transfer'

function fixture():TravelState{
  return {
    tick:50,hour:12,weather:fairWeather(),pin:null,
    actor:{p:[0,0,0],v:[0,0,0],yaw:0,pitch:0,grounded:true,turn:0,charge:0,lastThrow:-1000,
      held:null,riding:null,seated:null,transition:null,returnPoint:null,destination:null,motion:rest()},
    vehicles:{bike:{speed:0,yaw:0,pitch:0,roll:0,steer:0,steerRate:0,odometer:0,
      wheelTravel:0,frontTravel:0,support:1,side:-1,lastBell:-90}},
    gates:{},inside:[],settled:[],flags:{},points:{},timers:[],cooldowns:{},
    challenge:null,returnAt:0,lastHeld:null,lastSafe:{p:[0,0,0],yaw:0,pitch:0}
  }
}
const chair={slot:'bench.left',host:'bench',yaw:1,height:.46,depth:.47}
function transfer(kind:Transition['kind']):Transition{
  const seat=kind==='sit'||kind==='stand'
  return {kind,id:seat?chair.slot:'bike',host:seat?chair.host:'bike',
    yaw:0,initialYaw:0,initialPitch:0,side:1,walk:[1.74,0,0],via:[.74,0,0],dock:[0,0,0],
    reversing:false,index:9,duration:transferDuration(kind,1,0)}
}
const journey:Activity={id:'journey',icon:'flag',title:'新路线',description:'到达观察点',
  steps:[{label:'抵达',on:{type:'zone.entered'},riding:true}]}

test('agent and camera receive detached answers for every public command',()=>{
  const s=fixture()
  s.actor.transition=transfer('mount')
  const original=structuredClone(s)
  const a=actorState(s,{view:'first',phone:true})
  const b=actorState(s,{view:'third'})
  assert.deepEqual(a.permissions,b.permissions)
  assert.deepEqual(Object.keys(a.permissions).sort(),Object.keys(specs).filter(k=>!k.startsWith('debug.')).sort())
  for(const [key,value] of Object.entries(a.permissions))
    assert.deepEqual(value,actorDecision(s,key as keyof typeof a.permissions))
  assert.deepEqual(JSON.parse(JSON.stringify(a)),a)
  assert.equal(a.camera.view,'first')
  assert(a.camera.switchable&&!a.camera.look)
  a.sample.pose!.p[0]=999
  a.permissions.jump.ok=true
  assert.deepEqual(s,original)
  assert(!actorState(s).permissions.jump.ok)
})

test('a held item owns both hands while jumping, charging and opening the phone',()=>{
  const s=fixture(),a=s.actor
  assert.equal(actorState(s,{phone:true}).hands,'phone')
  assert.equal(actorDecision(s,'use',{focus:null}).reason,'nothing-in-reach')
  assert.equal(actorDecision(s,'throw').recover,'grab')
  a.held='parcel';a.charge=.4;a.turn=.2
  assert(actorDecision(s,'jump').ok)
  assert.equal(actorDecision(s,'use',{focus:'ride'}).effect,'apply')
  for(const type of ['sit','ride','grab'] as const)assert.equal(actorDecision(s,type).recover,'drop')
  // Calling a vehicle checks a parking space. Mounting still needs free hands.
  assert(actorDecision(s,'summon').ok)
  a.grounded=false;a.v=[-1,3,-2]
  const state=actorState(s,{phone:true})
  assert.equal(state.mode,'air')
  assert.equal(state.hands,'charging')
  assert.equal(state.sample.action,'carry')
  assert.equal(state.sample.speed,2)
  assert.equal(state.sample.strafe,-1)
  assert.equal(state.sample.vertical,3)
  assert.equal(state.permissions.jump.reason,'not-grounded')
  assert(state.permissions.throw.ok)
  const released=releaseInputs(s)
  assert.deepEqual(released,[{type:'move',...rest()},{type:'charge',value:0}])
  for(const cmd of released)assert.equal(checkCommand(cmd),null)
  assert.equal(a.charge,.4)
  a.held=null;a.charge=0;a.turn=0;a.lastThrow=s.tick
  assert.equal(actorState(s).hands,'releasing')
  s.tick+=39
  assert.equal(actorState(s).hands,'free')
  assert.equal(actorDecision(s,'ride').recover,'land')
})

test('transfer owns the camera, buffers neutral intent and reverses through the same poses',()=>{
  const s=fixture(),t=transfer('mount')
  s.actor.transition=t
  const start=actorState(s)
  assert.equal(start.control,'transfer')
  assert.equal(start.feet,'approaching')
  assert.equal(start.hands,'reserved')
  assert.equal(start.sample.action,'free')
  assert(start.sample.strafe<0)
  assert.equal(start.permissions.move.effect,'buffer')
  assert.equal(start.permissions.look.effect,'ignore')
  assert.equal(start.permissions.cancel.effect,'reverse')
  assert.equal(start.permissions.pin.reason,'in-transition')
  assert(start.permissions.weather.ok&&start.permissions.time.ok)
  assert.deepEqual(releaseInputs(s),[{type:'move',...rest(),brake:true}])
  t.index=t.duration-112
  assert.equal(actorState(s).hands,'helmet')
  t.index=t.duration-34
  const pose=actorSample(s)
  assert.equal(pose.action,'ride')
  assert(pose.contact>0&&pose.contact<1)
  t.reversing=true
  assert.deepEqual(actorSample(s),pose)
  assert.equal(actorDecision(s,'cancel').effect,'ignore')
  const reversed=actorState(s)
  assert.equal(reversed.interruption?.remaining,t.index)
  assert.equal(reversed.permissions.jump.recover,'wait')
  t.blocked='gate'
  assert.equal(actorState(s).interruption?.remaining,null)
  assert.equal(actorIssue(s),undefined)
})

test('seat reserves the body but leaves view, weather and navigation available',()=>{
  const s=fixture()
  s.actor.seated=chair
  const x=actorState(s,{view:'first'})
  assert.equal(x.mode,'seated')
  assert.equal(x.sample.bodyYaw,chair.yaw)
  assert.equal(x.sample.seatId,chair.slot)
  assert(x.permissions.use.ok&&x.permissions.look.ok&&x.permissions.pin.ok&&x.permissions.weather.ok)
  assert.equal(x.permissions.recover.recover,'stand')
  assert.equal(x.permissions.grab.reason,'stand-first')
  assert.equal(x.permissions.stand.requires,'landing')
  s.actor.transition=transfer('stand')
  assert.equal(actorIssue(s),undefined)
  assert.equal(actorState(s).mode,'transfer')
})

test('travel, brakes, cooldown and activity portability are separate decisions',()=>{
  const s=fixture(),v=s.vehicles.bike
  s.actor.riding='bike';v.speed=-.46;v.support=0
  const a=actorState(s,{phone:true})
  assert.equal(a.mode,'ride')
  assert.equal(a.hands,'handlebar')
  assert.equal(a.feet,'deck')
  assert.equal(a.sample.speed,-.46)
  for(const type of ['use','dismount'] as const)assert.equal(a.permissions[type].requires,'landing')
  for(const type of ['recover','travel'] as const)assert.equal(a.permissions[type].recover,'dismount')
  assert.deepEqual(releaseInputs(s),[{type:'move',...rest(),brake:true}])
  assert(actorDecision(s,{type:'action',id:journey.id},{action:journey}).ok)
  for(const action of [{...journey,at:'start'},{...journey,item:'parcel'},{...journey,steps:undefined}])
    assert.equal(actorDecision(s,'action',{action}).reason,'dismount-first')
  assert.equal(actorDecision(s,'action',{action:null}).reason,'unknown-action')
  assert.equal(actorDecision(s,'action',{action:{...journey,zone:'room'}}).reason,'outside-zone')
  v.speed=0;v.pitch=.216;v.support=1
  assert.equal(actorState(s).feet,'planted')
  assert.equal(actorDecision(s,'use').requires,'landing')
  v.pitch=0;v.roll=.006
  assert.equal(actorDecision(s,'dismount').requires,'landing')
  v.roll=0
  assert.equal(actorDecision(s,'recover').recover,'dismount')
  assert.equal(actorDecision(s,'dismount').requires,'landing')
  v.lastBell=45
  assert.equal(actorDecision(s,'bell').retryAt,70)
  s.tick=70
  assert(actorDecision(s,'bell').ok)
})

test('shared sampling is independent of frame scheduling, weather cover and target identity',()=>{
  const s=fixture()
  s.actor.yaw=Math.PI/2;s.actor.v=[-4,0,0]
  assert.equal(actorSample(s).speed,4)
  assert.equal(actorSample(s,{velocity:[0,0,0]}).speed,0)
  s.weather.rain=.6
  assert.equal(actorSample(s).rain,.6)
  s.weather.covered=true
  assert.equal(actorSample(s).rain,0)
  s.challenge={id:'journey',start:12,count:0,stage:0}
  const active={...journey,item:'parcel'}
  s.returnAt=82
  assert.equal(actorDecision(s,'serve',{active}).retryAt,82)
  s.tick=82;s.actor.held='box'
  assert.equal(actorDecision(s,'serve',{active}).recover,'drop')
  assert.equal(actorDecision(s,'action',{action:active}).recover,'drop')
  assert.equal(actorDecision(s,'action',{action:{...active,at:'start'}}).recover,'drop')
  s.actor.held=active.item
  assert(actorDecision(s,'action',{action:{...active,at:'start'}}).ok)
})

test('invalid save combinations are rejected before occupying hands, a seat or a vehicle',()=>{
  const original=fixture()
  assert.equal(actorIssue(original),undefined)
  const faults:((s:TravelState)=>void)[]=[
    s=>{s.actor.charge=.5},s=>{s.actor.turn=.2},s=>{s.actor.lastThrow=s.tick+1},
    s=>{s.actor.motion.right=NaN},s=>{s.actor.motion.forward=1.3},
    s=>{s.actor.held='parcel';s.actor.riding='bike'},
    s=>{s.actor.riding='bike';s.actor.grounded=false},
    s=>{s.actor.seated=chair;s.actor.v[0]=2},
    s=>{s.actor.transition=transfer('stand')},
    s=>{s.actor.transition={...transfer('mount'),blocked:'gate'}},
    s=>{s.actor.transition=transfer('dismount');s.actor.riding='bike';s.vehicles.bike.speed=3},
    s=>{s.actor.transition=transfer('sit');s.actor.held='parcel'},
    s=>{s.vehicles.bike.speed=1},s=>{s.vehicles.bike.lastBell=s.tick+1}
  ]
  for(const fault of faults){
    const s=structuredClone(original)
    fault(s)
    const untouched=structuredClone(s)
    assert(actorIssue(s))
    assert.deepEqual(s,untouched)
  }
})
