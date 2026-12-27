// SPDX-License-Identifier: MIT
import {strict as assert} from 'node:assert'
import {start,stepFlight,sonic,profiles,onRunway} from './physics.mjs'
import {FlightPointer} from './pointer.mjs'
const site={height:()=>0,safe:()=>true}
const sim=(m,sec,i={},terrain=site)=>stepFlight(m,i,sec,terrain)
for(const kind of ['f','u','z']){
 const land=start(kind,'approach')
 sim(land,43)
 assert.equal(land.fault,'');assert(land.grounded);assert(land.speed<.001)
 assert(!land.y)
 console.log(kind,'land',land.x.toFixed(2),'speed',land.speed)
 if(kind==='f'){assert(onRunway(land.x,land.z));continue}
 const h=start(kind,'start')
 sim(h,4,{boost:true})
 assert(h.y>13&&h.speed===0&&!h.fault,JSON.stringify(h))
 h.throttle=.5
 sim(h,49,{pull:-1})
 console.log(kind,'forward',Math.round(h.speed*3.6),'km/h')
 assert(h.speed>profiles[kind].max*.99)
 sim(h,11,{brake:true});assert(h.speed<.01)
 h.throttle=.4
 sim(h,28)
 assert(h.grounded&&!h.fault)
}
for(const high of [false,true]){
 const m=start('f',high?'high':'tour')
 m.mode='manual'
 if(!high)m.y=15
 sim(m,96,{boost:true})
 const mach=m.speed/sonic(m.y)
 console.log(high?'altitude':'sea',mach.toFixed(3),Math.round(m.speed*3.6),'km/h')
 assert(!m.fault&&m.afterburner&&mach>(high?1.97:1.2)&&mach<(high?2.01:1.23))
 sim(m,1,{reduce:true});assert(!m.afterburner&&m.throttle<.5)
}
const f=start('f','start')
f.gearDown=false
sim(f,2,{boost:true})
assert(f.gear===1&&f.grounded&&f.speed>0&&f.speed<65)
sim(f,7,{boost:true,pull:1})
assert(!f.grounded&&f.y>1&&!f.fault,JSON.stringify(f))
f.gearDown=f.flapDown=false
sim(f,3)
assert(!f.gear&&!f.flaps)
console.log('takeoff',f.y.toFixed(2),f.speed.toFixed(1))
const crash=start('f','approach')
crash.mode='manual';crash.x=-1000;crash.y=.25;crash.gearDown=false
sim(crash,.15)
assert(crash.fault.includes('起落架'))
const m=start('f','approach')
m.mode='manual';m.x=-1300;m.gear=1;m.flaps=1;m.pitch=0;m.y=.3;m.vs=-1
sim(m,1);assert(m.grounded&&!m.fault,JSON.stringify(m))
sim(m,16,{reduce:true,brake:true})
assert(m.speed<.1&&m.grounded&&!m.fault)
console.log('manual landing and braking PASS')

for(const kind of ['u','z']){
 const h=start(kind,'start')
 sim(h,3.5,{altitudeHold:true,boost:true})
 sim(h,2.5,{altitudeHold:true})
 const y=h.y
 sim(h,12,{altitudeHold:true,aimYaw:.52,speedGoal:16})
 assert(h.y>6&&Math.abs(h.y-y)<.03&&Math.abs(h.yaw-.52)<.002&&Math.abs(h.speed-16)<.2)
 sim(h,5,{altitudeHold:true,speedGoal:0})
 assert(Math.abs(h.speed)<.2)
 sim(h,15,{altitudeHold:true,reduce:true})
 assert(!h.fault&&h.grounded&&h.y===0)
 console.log(kind,'assisted hold, hover, low-altitude braking and touchdown PASS')
}

for(const kind of ['u','z']){
 const pointer=new FlightPointer()
 const h=start(kind,'start')
 const fly=(seconds,controls={})=>{
   const input={altitudeHold:true,...controls}
   pointer.controls(h,input)
   sim(h,seconds,input)
   assert(!h.fault,h.fault)
 }
 // A brief press lifts off. On release the residual rise is small and
 // bounded, and no manual altitude reset is needed.
 fly(.2,{boost:true})
 assert(!h.grounded&&h.vs>0&&h.vs<2)
 fly(1.8,{boost:true})
 const released=h.y
 fly(1)
 assert(h.y>10&&h.y-released<1&&h.vs===0)
 const held=h.y
 fly(3)
 assert.equal(h.y,held)

 // Single-pixel drags split across pointer events and render frames should
 // have the same net effect as a single deliberate movement, even zoomed in.
 for(const zoom of [.4,1]){
    pointer.reset(h)
    for(let i=0;i<32;i++){
       pointer.point(1,-1,1440,zoom,h);pointer.controls(h,{})
       pointer.point(-1,1,1440,zoom,h);pointer.controls(h,{})
    }
    assert(!pointer.active)
    for(let i=0;i<40;i++){
       pointer.point(1,-1,1440,zoom,h)
       pointer.controls(h,{})
    }
    const single=new FlightPointer()
    single.point(40,-40,1440,zoom,h)
    assert(pointer.vertical&&pointer.horizontal&&pointer.speedGoal>1)
    assert(Math.abs(pointer.speedGoal-single.speedGoal)<1e-8)
    assert(Math.abs(pointer.yaw-single.yaw)<1e-8)
 }
 // Cruise takeover and a mouse-set speed are not momentary key presses.
 h.speed=profiles[kind].cruise
 pointer.reset(h)
 fly(2)
 assert.equal(h.speed,profiles[kind].cruise)
 pointer.level(h);pointer.speedGoal=0
 const x0=h.x,z0=h.z
 for(let j=0;j<240;j++){
    const initial=h.speed
    pointer.point(j%2?1:-1,j%2?-1:1,850,1,h)
    fly(1/60)
    assert(h.speed>=0&&h.speed<=initial)
 }
 assert.equal(h.speed,0)
 const stop=Math.hypot(h.x-x0,h.z-z0)
 assert(stop<(kind==='z'?90:55))
 assert.equal(h.y,held)
 pointer.point(0,-51,850,1,h)
 fly(7);const selected=h.speed
 fly(4)
 assert(selected>5&&Math.abs(h.speed-selected)<.01)

 // Keyboard takeover cancels the old speed target. Releasing either key
 // requests hover, rather than restoring that old target or drifting.
 for(const pull of [-1,1]){
    fly(2,{pull})
    assert(h.speed*pull<-4)
    fly(4)
    assert.equal(h.speed,0)
    assert.equal(h.y,held)
 }
 // Limits on attitude slew apply through reversals, not only at trim.
 for(const sign of [1,-1,1]){
    for(let j=0;j<90;j++){
       const {pitch,roll}=h
       fly(1/60,{bank:sign,pull:-sign})
       assert(Math.abs(h.roll-roll)*60<.83)
       assert(Math.abs(h.pitch-pitch)*60<.54)
    }
 }
 fly(4)
 assert.equal(h.speed,0)
 assert(Math.abs(h.roll)+Math.abs(h.pitch)<.01)
 assert.equal(h.y,held)
 console.log(kind,'keyboard release, one-pixel drag, attitude and cruise hover PASS',stop.toFixed(1),'m')
}
