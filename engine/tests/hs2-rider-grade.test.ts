// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import type {Vec} from '../src/content/schema'
import {surfaceFor} from '../src/content/surface'
import {dist,plane} from '../src/kernel/math'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import {pilot} from '../src/systems/cabin'
import {parkingPose} from '../src/systems/chassis'
import {face} from '../src/systems/facing'
import {vehicleBody,vehicleClearance,vehicleFoot,vehicleQ} from '../src/systems/riding'

const def=compile(loadSources('campus'),'campus'),s=surfaceFor(def)!
await ready()

// Former chassis origins and suspension deflections in metres. Rebuild
// just the occupied pose in a fresh world, without a stored checkpoint.
type Sample={site:string,id:'fleet.blue'|'fleet.so7',foot:Vec,yaw:number,pitch:number,roll:number,spring?:number,speed?:number}
const samples:Sample[]=[
  {site:'engineering',id:'fleet.blue',foot:[-1284.40878,.92559,-90.26130],yaw:2.62812982,pitch:-.04036925,roll:0},
  {site:'engineering',id:'fleet.so7',foot:[-1286.70978,1.07446,-92.62830],yaw:2.62812982,pitch:-.03973430,roll:.03898461,spring:-.00922347},
  {site:'pool',id:'fleet.blue',foot:[-1366.26141,-1.12933,-154.92478],yaw:-.16470429,pitch:-.06288069,roll:0},
  {site:'pool',id:'fleet.so7',foot:[-1366.96960,-1.09863,-154.09819],yaw:-.16470429,pitch:-.05946558,roll:.04813253,spring:.00389128},
  // The northern turn lost height while the two approaches rose.
  {site:'north turn',id:'fleet.so7',foot:[-1363.10228,2.13874,-77.03092],yaw:.02548528,pitch:.00699563,roll:-.03362871,spring:-.00202815},
  {site:'rolling',id:'fleet.so7',foot:[-1286.87601,1.06196,-92.33326],yaw:2.62812982,pitch:-.03714546,roll:.04198326,spring:-.01193794,speed:1.32479}
]

test('Huashan / resume refits occupied vehicles without moving the driver along the road',()=>{
  const w=new World(def,true)
  try{
    const base=w.save()
    for(const {site,id,foot,yaw,pitch,roll,spring,speed=0} of samples){
      const label=site+' '+id,e=w.defs.get(id)!,r=e.ride!
      const save=structuredClone(base),a=save.state.actor,v=save.state.vehicles[id]
      Object.assign(v,{yaw,pitch,roll,speed,steer:0,support:speed?0:1})
      if(spring!==undefined)v.springs=[spring,-spring,-spring,spring]
      const driver=pilot(foot,r,v)
      a.riding=id
      a.p=[...driver]
      a.yaw=yaw
      a.facing=face(yaw)
      a.grounded=true
      Object.assign(save.objects[id],{p:vehicleBody(foot,r,yaw,pitch,roll),q:vehicleQ(yaw,pitch,roll),sleep:false})

      // Replay must keep the historical pose. Only a player resume may
      // correct the elevation, even for a map with the same version.
      w.load(save)
      assert(dist(w.actor.p,driver)<.0001,label)
      assert(Math.abs(foot[1]-s.roadHeight(foot[0],foot[2]))>.2,label)
      assert.equal(w.resume(save),'exact')
      const check=()=>{
        const rider=w.actor,ride=w.state.vehicles[id]
        assert.equal(rider.riding,id,label)
        assert(rider.grounded&&!ride.axles?.air,label)
        assert.equal(ride.speed,speed,label)
        assert.equal(ride.yaw,yaw,label)
        assert.equal(plane(rider.p,driver),0,label)
        const body=w.position(id),p=vehicleFoot(body,r,yaw,ride.pitch,ride.roll)
        assert(plane(p,foot)<.005,label)
        assert(dist(rider.p,pilot(p,r,ride))<.001,label)
        const [x,,z]=p,h=s.roadHeight(x,z)
        w.physics.ensure(p)
        const fit=parkingPose(w.physics,e,[x,h,z],yaw)
        assert(fit&&Math.abs(p[1]-fit.p[1])<.001,label+' wheel height')
        assert(Math.abs(ride.pitch-fit.pitch)<.001&&Math.abs(ride.roll-fit.roll)<.001,label+' attitude')
        if(spring!==undefined){
          const springs=ride.springs
          assert(springs&&fit.springs&&fit.springs.every((d,i)=>Math.abs(d-springs[i])<.001),label+' wheel springs')
        }
        assert.equal(vehicleClearance(w.physics,e,p,yaw,ride.pitch,ride.steer,true,ride.roll),null,label)
        return {body:[...body],driver:[...rider.p],pitch:ride.pitch,roll:ride.roll,springs:ride.springs?.slice()}
      }
      const first=check()
      assert.equal(w.resume(w.save()),'exact')
      assert.deepEqual(check(),first,label)
      for(let i=0;i<6;i++){
        for(const event of w.step()){
          assert(event.type!=='vehicle.impact'&&event.type!=='actor.recovered',label+' '+event.type)
        }
        assert(w.actor.riding===id&&w.actor.grounded&&!w.state.vehicles[id].axles?.air,label)
      }
    }
  }finally{w.dispose()}
})
