// SPDX-License-Identifier: MIT
import R from '@dimforge/rapier3d-compat'
import test from 'node:test'
import assert from 'node:assert/strict'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {ready} from '../src/kernel/physics'
import {replay} from '../src/kernel/replay'
import {World} from '../src/kernel/world'
import {forward,vadd} from '../src/kernel/math'
import {toVehicle} from '../src/systems/riding'
import {bikeWitness} from '../src/systems/glancing'

await ready()
const campus=compile(loadSources('campus'),'campus')
const look=(yaw:number)=>({type:'look',yaw:yaw*Math.PI/180,pitch:-.085} as const)
const move=(forward:number,sprint=false,brake=false)=>({type:'move',forward,right:0,sprint,brake} as const)

function inlet(w:World,id:string,slope:boolean){
  w.run({type:'travel',id:'arena.point.north'})
  w.run({type:'travel',id:'campus.ningyin'});w.advance(34)
  if(slope){
    w.request(look(54));w.request(move(1,true));w.advance(682)
    w.request(move(0));w.advance(40)
  }
  w.request(look(slope?57:118));w.advance(34)
  w.request({type:'summon',id});w.advance(9)
  w.request({type:'ride',id});w.advance(300)
  assert.equal(w.actor.riding,id)
}

for(const id of ['fleet.blue','fleet.yellow'])test(id+' crosses a real bank, brakes waist deep and reverses out under power',()=>{
  const w=new World(campus)
  try{
    inlet(w,id,true)
    const v=w.state.vehicles[id],s=w.defs.get(id)!.ride!
    const from=w.events.seq,water=()=>w.actor.water
    let dry=0,wet=0,peak=0
    w.request(move(1))
    for(let i=0;i<390;i++){
      w.step()
      const depth=water()?.depth??0
      if(!depth)dry=Math.max(dry,v.speed)
      else{
        assert.equal(water()?.swimming,false)
        assert.equal(w.actor.riding,id)
        wet=v.speed;peak=Math.max(peak,depth)
      }
      // An unloaded tyre can be above the road. Loaded tyres must touch
      // the actual collision mesh; neither may intersect a lip or slope.
      for(const [n,hub] of [s.frontHub!,s.rearHub!].entries()){
        const centre=vadd(w.actor.p,toVehicle(hub,v.yaw,v.pitch,v.roll))
        const r=s.wheelRadius,air=!!((v.axles?.air??0)&1<<n)
        assert(!w.physics.blocked(centre,new R.Ball(r-.009),[id,'player']),JSON.stringify({i,n,centre}))
        if(!air)assert(w.physics.blocked(centre,new R.Ball(r+.013),[id,'player']),JSON.stringify({i,n,centre}))
      }
      if(depth>1.01)break
    }
    assert(peak>1&&dry>6&&wet>1&&wet<dry*.56,JSON.stringify({dry,wet,peak,p:w.actor.p}))
    w.request(move(0,false,true));w.advance(48)
    assert.equal(v.speed,0)
    assert.equal(v.support,1)
    const wetSave=w.save()
    assert.equal(wetSave.state.actor.riding,id)
    assert((wetSave.state.actor.water?.depth??0)>1)
    w.request(move(-1))
    // Brake in the last 5 cm of shallows, leaving a dry stop before the
    // same raised edge that carried the wheel into the water.
    for(let i=0;i<460&&(water()?.depth??0)>.052;i++)w.step()
    w.request(move(0,false,true));w.advance(64)
    assert(!water())
    assert.equal(w.actor.riding,id)
    assert.equal(v.speed,0)
    const events=w.events.since(from).events
    assert(!events.some(e=>['actor.recovered','actor.blocked','swim.started','vehicle.impact'].includes(e.type)))
    for(const type of ['water.entered','water.exited']){
      const pair=events.filter(e=>e.type===type&&(e.subject==='player'||e.subject===id))
      assert.equal(pair.length,2)
      assert.equal(pair[0].tick,pair[1].tick)
    }
    assert.deepEqual(replay(campus,w.recording).snapshot,w.save())
  }finally{w.dispose()}
})

for(const id of ['fleet.blue','fleet.yellow'])test(id+' carries momentum over the exposed edge of a descending bank',()=>{
  const w=new World(campus)
  try{
    inlet(w,id,false)
    const from=w.events.seq,v=w.state.vehicles[id],start=w.actor.p
    let free=0,peak=0
    w.request(move(1))
    for(let i=0;i<490&&(w.actor.water?.depth??0)<1.34;i++){
      w.step()
      if(v.axles?.air===3)free++
      peak=Math.max(peak,v.speed)
    }
    assert(free>6&&peak===w.defs.get(id)!.ride!.maxSpeed)
    assert(w.actor.water&&w.actor.water.depth>=1.34)
    assert(w.actor.p[1]<start[1]-3&&v.speed>0)
    // While reversing, the trailing tyre must clear the same thin rim
    // after the deck has crossed it. Clearing the waterline alone is not
    // enough: drive a further four metres until the whole frame is on land.
    w.request(move(-1))
    for(let i=0;i<850&&w.actor.water;i++)w.step()
    assert(!w.actor.water)
    const crossing=v.odometer
    for(let i=0;i<220;i++){
      const before=v.odometer
      w.step()
      assert(v.speed<0&&v.odometer>before,'Interrupted reverse climb at '+w.state.tick)
    }
    assert(v.speed<0&&v.odometer-crossing>4)
    assert(!w.actor.water)
    w.request(move(0,false,true));w.advance(55)
    assert.equal(v.speed,0)
    assert(!w.events.since(from).events.some(e=>['actor.recovered','actor.blocked','vehicle.impact'].includes(e.type)))
    assert.deepEqual(replay(campus,w.recording).snapshot,w.save())
  }finally{w.dispose()}
})

function steepBank(w:World,id:string){
  w.request({type:'travel',id:'campus.lake'});w.advance(25)
  w.request(look(270));w.advance(15)
  w.request({type:'summon',id});w.advance(12)
  w.run({type:'ride',id});w.advance((w.actor.transition?.duration??0)+4)
  assert.equal(w.actor.riding,id)
  w.request(move(1))
  for(let i=0;i<740&&(w.actor.water?.depth??0)<1.34;i++)w.step()
  assert((w.actor.water?.depth??0)>=1.34)
  const start=w.actor.p
  w.request(move(-1))
  let blocked
  for(let i=0;i<850&&!blocked;i++)blocked=w.step().find(e=>e.type==='actor.blocked')
  return {start,blocked}
}

for(const id of ['fleet.blue','fleet.yellow'])test(id+' crosses a submerged ground seam and stops at the vertical retaining wall',()=>{
  const w=new World(campus)
  try{
    const {start,blocked}=steepBank(w,id)
    assert(blocked?.target)
    assert.equal(blocked?.data?.reason,'contact')
    assert(w.actor.p[0]<start[0]-4.5&&w.actor.p[1]>start[1]+1.2)
    assert.equal(w.state.vehicles[id].speed,0)
    // This coping projects a few centimetres in front of the still
    // vertical retaining wall. Prove both surfaces and locate the actual
    // strike on the loaded rear profile, not just a matching page label.
    const v=w.state.vehicles[id],e=w.defs.get(id)!,p=w.actor.p
    const along=forward(v.yaw),under=vadd(p,[0,.38,0])
    const wall=w.physics.cast(under,vadd(under,along,-1.5),.021,[],true)
    assert(wall&&wall.distance>.8&&wall.distance<1.1)
    assert.match(wall.id,/^surface\.wall-/)
    const top=w.physics.support(vadd(p,along,-wall.distance),.81,.31,['player',id])
    assert(top&&top.y-p[1]>.4)
    assert.equal(blocked.target,top.id)
    const contact=(d:number)=>bikeWitness(w.physics,e,top.id,{p:vadd(p,along,-d),
      yaw:v.yaw,pitch:v.pitch,roll:v.roll,steer:v.steer},true)
    assert((contact(0)?.distance??0)>=0)
    const strike=contact(.03)
    assert(strike&&strike.distance<0&&Math.abs(strike.at[1]-top.y)<.003)
    // Release by riding away. A blocking face must not latch the vehicle.
    w.request(move(1));w.advance(130)
    assert(v.speed>0&&w.actor.p[0]-p[0]>2.5&&w.actor.riding===id)
  }finally{w.dispose()}
})

test('a chassis grazing a vertical face can settle back onto both tyres after longitudinal speed reaches zero',()=>{
  const w=new World(campus),id='fleet.blue'
  try{
    const {blocked}=steepBank(w,id)
    assert(blocked?.target)
    const from=w.actor.p,v=w.state.vehicles[id]
    // Keep backing along the same edge. An early graze turns the frame
    // nearly parallel to it. The next downward step used to freeze both
    // airborne flags, leaving even forward throttle without traction.
    for(let i=0;i<220;i++){
      const prev=w.actor.p
      w.step()
      assert(Math.hypot(prev[0]-w.actor.p[0],prev[2]-w.actor.p[2])<.03)
    }
    assert(!v.axles?.air&&v.speed<0)
    const along=w.actor.p
    assert(along[0]<from[0]-1&&along[1]<from[1]+.4)
    w.request(move(1));w.advance(130)
    assert(v.speed>3&&w.actor.p[0]>along[0]+1.4&&w.actor.riding===id)
    assert.deepEqual(replay(campus,w.recording).snapshot,w.save())
  }finally{w.dispose()}
})
