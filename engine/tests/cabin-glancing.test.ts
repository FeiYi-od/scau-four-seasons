// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {ready} from '../src/kernel/physics'
import {HZ,rest} from '../src/kernel/protocol'
import {dot,forward,plane} from '../src/kernel/math'
import type {Vec} from '../src/content/schema'
import {cueFor} from '../src/systems/acoustics'
import {departingChassis} from '../src/systems/chassis'
import {driveLane,driver,witness} from '../scripts/qa/cabin-lane'
import {designs} from '../scripts/qa/vehicle-designs'

await ready()
const cars=designs(compile(loadSources('campus'),'campus').entities).filter(e=>e.ride?.cabin)
assert(cars.length>0)
for(const [index,car] of cars.entries()){
  test(car.id+' / brush a wall left and right, forwards and backwards without clipping or stopping',()=>{
    for(const dir of [1,-1] as const)for(const side of [-1,1] as const){
      const degrees=side===dir?5:20,w=driveLane(car,{dir,degrees,side})
      try{
        let prev=witness(w),touch=0
        for(let step=1;step<=HZ*9;step++){
          const events=w.step(),now=witness(w)
          assert(!now.collision&&!events.some(e=>e.type==='vehicle.impact'||e.type==='actor.blocked'))
          assert(dir*now.speed>0&&now.metres>=prev.metres)
          assert(plane(now.p,prev.p)<.18)
          const hit=events.find(e=>e.type==='vehicle.scraped')
          if(hit&&!touch){
            assert.equal(hit.target,'lane.wall')
            assert.equal(hit.origin,'physics')
            assert.equal(hit.data?.otherSurface,'solid')
            const cue=cueFor(w,hit)
            assert(cue&&cue.parts.length>=5)
            assert(cue.distance>0&&cue.distance<20)
            const {normal,normalSpeed,speed}=hit.data as {normal:Vec;normalSpeed:number;speed:number}
            assert(Math.abs(Math.hypot(...normal)-1)<1e-6&&side*normal[0]<-.9)
            assert(Math.abs(normalSpeed+dot(forward(prev.yaw),normal)*speed)<.025)
            assert(Math.abs(now.speed)<=Math.abs(speed)+1e-6&&Math.abs(now.speed)>.8*Math.abs(prev.speed))
            touch=step
          }
          if(!touch){
            assert(Math.abs(now.pitch)<1e-5&&Math.abs(now.roll)<1e-5&&Math.abs(now.p[1]-.003)<1e-5)
          }else if(step===touch+HZ)w.request({type:'move',forward:dir,right:-side},'player')
          else if(step===touch+2*HZ)break
          prev=now
        }
        assert(touch)
      }finally{w.dispose()}
    }
  })
  test(car.id+' / a perpendicular hit stops at the bumper; a departure forecast cannot spin the wheels',()=>{
    const dir=index%2?-1:1,distance=dir<0?4:12,w=driveLane(car,{dir,degrees:90,distance})
    try{
      const v=w.state.vehicles[driver],body=w.defs.get(driver)!
      let impacts=0
      for(let i=0;i<HZ*7;i++){
        const prev=witness(w)
        if(prev.metres>distance-.2){
          const corners=v.corners?.slice()
          departingChassis(w.physics,body,{...v},prev.p,{...rest(),forward:dir},0,()=>undefined)
          assert.deepEqual(v.corners,corners)
        }
        const batch=w.step()
        assert(!batch.some(e=>e.type==='vehicle.scraped'))
        const impact=batch.find(e=>e.type==='vehicle.impact')
        if(!impact)continue
        impacts++
        assert.equal(impact.target,'lane.wall')
        const data=impact.data as {normal:Vec;at:Vec;speed:number;normalSpeed:number}
        assert(data.at.every(Number.isFinite))
        assert(Math.abs(Math.hypot(...data.normal)-1)<.001)
        assert(Math.abs(data.normalSpeed-Math.abs(data.speed))<.025)
        assert.equal(impact.data?.otherSurface,'solid')
        const cue=cueFor(w,impact)
        assert(cue&&cue.parts.length>=5)
        assert.equal(v.speed,0)
        assert(distance-v.odometer>=-.0001&&distance-v.odometer<.003)
        assert(!witness(w).collision)
        w.advance(24)
        assert(!witness(w).collision&&v.odometer<distance+.0001)
        break
      }
      assert.equal(impacts,1)
    }finally{w.dispose()}
  })
}

test('after an actual dismount, the unattended car can graze a wall and coast to a stop in either direction',()=>{
  for(const dir of [1,-1] as const){
    const w=driveLane(cars[0],{degrees:12,dir,distance:dir>0?31:10})
    try{
      const v=w.state.vehicles[driver]
      let released=false,metres=0,parked=false
      for(let i=0;i<20*HZ;i++){
        if(!released&&v.odometer>(dir===1?9:3)){
          w.request({type:'dismount'},'player');released=true
        }
        const speed=Math.abs(v.speed)
        const batch=w.step()
        assert(!batch.some(e=>['command.rejected','vehicle.impact','actor.recovered'].includes(e.type)))
        const hit=batch.find(e=>e.type==='vehicle.scraped')
        if(hit&&!metres){
          assert.equal(w.actor.riding,null)
          assert(v.coast&&v.speed*dir>0)
          assert.equal(hit.cause,v.coast.cause)
          metres=v.odometer
        }
        if(metres){
          assert(Math.abs(v.speed)<=speed+.00001)
          assert(!witness(w).collision)
        }
        if(batch.some(e=>e.type==='vehicle.parked')){
          parked=true
          break
        }
      }
      assert(parked&&metres&&v.odometer>metres+1&&v.speed===0&&!v.coast)
    }finally{w.dispose()}
  }
})

test('a long overhang hits a steep convex obstacle before the tyres, but still crosses a flat lip',()=>{
  const car=cars.find(e=>e.ride!.wheelRadius>.5&&e.body?.shape==='box'&&e.body.size[2]>8)!
  assert(car?.body?.shape==='box')
  const radius=.26,half=car.body.size[2]*.5
  // Compare a true sphere with a faceted surface, including a grazing
  // leading edge where the sample just behind the contact misses the mesh.
  const profile=Array.from({length:17},(_,i):[number,number]=>[
    -radius*Math.cos(i*Math.PI/16),i===16?0:radius*Math.sin(i*Math.PI/16)])
  for(const dir of [1,-1] as const)for(const shape of ['ball','lathe','box'] as const){
    const flat=shape==='box',distance=dir>0&&shape==='ball'?32:3
    const h=shape==='ball'?.35:.32
    const w=driveLane(car,{degrees:90,dir,fixture:{
      id:'lane.block',name:'障碍',p:[0,flat?.22:h,-half-distance-(flat?20:radius)],
      body:flat?{mode:'fixed',shape,size:[7,.44,40]}:shape==='ball'?
        {mode:'fixed',shape,radius}:{mode:'fixed',shape,sides:24,profile}
    }})
    try{
      const v=w.state.vehicles[driver]
      let impact=false,scrape=false
      for(let i=0;i<HZ*8;i++){
        const batch=w.step()
        if(v.odometer<distance-.1)continue
        const now=witness(w)
        assert(!now.collision)
        scrape||=batch.some(e=>e.type==='vehicle.scraped')
        impact||=batch.some(e=>e.type==='vehicle.impact'&&e.target==='lane.block')
        if(impact||v.odometer>distance+9)break
      }
      assert.equal(impact,!flat)
      assert.equal(scrape,flat)
      if(flat){
        assert(v.odometer>distance+9&&dir*v.speed>3)
        assert(Math.abs(witness(w).p[1]-.443)<.01)
      }else{
        w.advance(24)
        assert.equal(v.speed,0)
        assert(Math.abs(v.odometer-distance)<.03)
        assert(!witness(w).collision)
      }
    }finally{w.dispose()}
  }
})

test('driving / a wall changes the ringing, not the source location. A soft brush is quieter than a direct hit',()=>{
  const contacts=(['stone','wood','grass','metal'] as const).map(surface=>{
    const w=driveLane(cars[0],{degrees:90,dir:1,surface})
    try{
      w.advance(HZ*6)
      const hit=w.events.since(0).events.find(e=>e.type==='vehicle.impact')
      assert(hit)
      assert.equal(hit.data?.otherSurface,surface)
      const cue=cueFor(w,hit)!
      const quiet=cueFor(w,{...hit,data:{...hit.data,normalSpeed:.4}})!
      const power=(c:typeof cue)=>c.parts.reduce((sum,p)=>sum+p.level*p.level*p.duration,0)
      assert(power(quiet)<power(cue))
      assert(cue.parts.every(p=>p.duration>0&&p.level>=0&&p.hz>0&&p.end>0))
      return {at:hit.data!.at,ring:cue.parts[4].hz,power:power(cue)}
    }finally{w.dispose()}
  })
  assert.equal(new Set(contacts.map(c=>c.ring)).size,contacts.length)
  for(const c of contacts)assert.deepEqual(c.at,contacts[0].at)
  assert(contacts[2].power<contacts[0].power)
})
