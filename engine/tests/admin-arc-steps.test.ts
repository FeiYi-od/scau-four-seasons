// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import {Ray,Vector3} from 'three'
import {traverse} from '../scripts/inspection/entries/replay'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import type {Vec} from '../src/content/schema'
import {surfaceFor} from '../src/content/surface'
import {clamp,forward,look,plane,vadd,wave} from '../src/kernel/math'
import {Physics,ready} from '../src/kernel/physics'
import {HZ,rest,type Vehicle} from '../src/kernel/protocol'
import {World} from '../src/kernel/world'
import {advanceChassis,parkingPose} from '../src/systems/chassis'
import {pursuitCurve,steerCurve} from '../src/systems/driveLane'

const def=compile(loadSources('campus'),'campus'),surface=surfaceFor(def)!
const X=-491.27,kind='relief-steps-614119172',prefix='surface.'+kind+'.'

// src/seasons/places.py#landmarks. Follow the paired driveways from
// the street, cross the portico, then leave via the opposite driveway.
function section(side:number,t:number,d=0):Vec{
  const a=t*Math.PI/64
  return [X+side*(11.5+(27+d)*Math.sin(a)),0,225.82-(14.4+d)*Math.cos(a)]
}
function bend(side:number){
  const path:Vec[]=[]
  for(let t=32;t>=0;t--)path.push(section(side,t))
  for(let i=1;i<=20;i++)path.push([X+side*(11.5-i*23/21),.95,211.42])
  for(let t=0;t<=32;t++)path.push(section(-side,t))
  const street=(x:number):Vec=>[x,surface.height(x,227.9),227.9]
  return [street(path[0][0]),...path,street(path.at(-1)![0])]
}

// SurfaceData.levels merges contacts less than 5 mm apart at a flush
// join. Check the original ramp surface as well as its resolved level.
function roadAt(x:number,z:number){
  const ray=new Ray(new Vector3(x,5,z),new Vector3(0,-1,0))
  const a=new Vector3(),b=new Vector3(),c=new Vector3(),hit=new Vector3()
  for(const row of surface.pages.get(surface.cell(x,z))??[])if(row.kind===kind){
    const v=surface.triangles(row)
    for(let k=0;k<v.length;k+=9)
      if(ray.intersectTriangle(a.fromArray(v,k),b.fromArray(v,k+3),c.fromArray(v,k+6),true,hit))return hit.y
  }
  assert.fail('missing driveway at '+[x,z])
}

test('the paired drives meet the plaza and the elevated porch with a continuous shallow crossfall',()=>{
  const walls=surface.layers?.relief?.entries?.spec.walls
  assert(walls)
  const pages=walls.filter(([, ,items])=>items.some(([,owner])=>owner===kind))
  assert.deepEqual(pages.map(([id])=>id).sort(),[-15,-16,-17].map(i=>'surface.wall-built.'+i+'.6'))
  for(const side of [-1,1]){
    let last=.95
    for(let t=1;t<=27;t++){
      const ys=[-2.4,0,2.4].map(d=>{
        const [x,,z]=section(side,t,d)
        const levels=surface.levels(x,z)
        const y=roadAt(x,z)
        assert(levels.some(h=>Math.abs(h.y-y)<.005),'missing section '+[side,t,d])
        // High portions are filled retaining walls, not underpasses.
        if(y-surface.height(x,z)>1.76)
          assert(!levels.some(h=>h.id.startsWith('surface.ground.')))
        return y
      })
      assert(Math.max(...ys)-Math.min(...ys)<.04,'crossfall '+[side,t,ys])
      assert(ys[1]<=last+.008&&last-ys[1]<.17,'longitudinal grade '+[side,t,ys])
      last=ys[1]
    }
    assert(Math.abs(last+1.68)<.035)
  }
})

test('walk the west ramp, portico and east ramp out and back, without falling into the plinth',async()=>{
  await ready()
  const w=new World(def,true),path=bend(-1)
  try{
    const result=traverse(w,path[0],path.at(-1)!,true,path.slice(1,-1))
    assert.equal(result.stage,'complete',result.error+' at '+result.end.p)
    assert.deepEqual(result.blockedBy,[])
    assert.equal(result.air,0)
    assert(result.peak<.05&&result.rise<.025)
    assert(result.landing?.support?.startsWith('surface.ground.'))
    assert(result.end.support?.startsWith('surface.ground.'))
    const frames=result.frames!.filter(a=>a.p[2]<222)
    assert(frames.length>1000&&frames.every(a=>a.support?.startsWith(prefix)))
    assert(frames.some(a=>Math.abs(a.p[0]-X)<.2&&Math.abs(a.p[1]-.94)<.02))
  }finally{w.dispose()}
})

test('a ridden two-wheeler can climb, cross the porch and descend in either direction',async()=>{
  await ready()
  const e=def.entities.find(e=>e.id==='fleet.blue')!,spec=e.ride!
  for(const side of [-1,1]){
    const path=bend(side),end=path.at(-1)!
    const p=new Physics(def,vadd(path[0],[6,0,6]))
    try{
      p.ensure(path[0])
      const pose=parkingPose(p,e,path[0],0)
      assert(pose)
      let foot=pose.p,j=0,crossed=false
      const v:Vehicle={yaw:0,speed:0,support:0,roll:pose.roll,pitch:pose.pitch,steer:0,steerRate:0,
        side:1,lastBell:-HZ,odometer:0,wheelTravel:0,frontTravel:0}
      for(let i=0;i<40*HZ&&plane(foot,end)>.16;i++){
        p.ensure(foot)
        const rear=vadd(foot,forward(v.yaw),-(spec.rearHub?.[2]??spec.wheelbase/2))
        while(j+1<path.length&&plane(rear,path[j+1])<plane(rear,path[j]))j++
        assert(plane(rear,path[j])<1.2,'off lane at '+foot)
        let k=j
        while(k+1<path.length&&plane(rear,path[k])<3.3)k++
        const curve=pursuitCurve(wave(look(rear,path[k])-v.yaw),plane(rear,path[k]))
        const right=steerCurve(spec,Math.abs(v.speed),curve)
        const move={...rest(),forward:clamp((4.2-v.speed)*.97),right,brake:v.speed>5.4}
        const q=advanceChassis(p,e,v,foot,move,0,true,()=>undefined)
        p.world.step()
        assert(!q.blocked,q.blocked?.id+' at '+foot)
        assert(Math.abs(q.foot[1]-foot[1])<.009,'vertical impact at '+foot)
        assert(Math.abs(v.roll)<.12&&Math.abs(v.pitch)<.15,'tilted at '+foot)
        assert(!v.axles?.air,'tyre lost the road at '+foot)
        foot=q.foot
        if(Math.abs(foot[0]-X)<1&&Math.abs(foot[1]-.935)<.03)crossed=true
      }
      assert(crossed&&plane(foot,end)<.17&&Math.abs(foot[1]-end[1])<.03,'stalled at '+foot)
    }finally{p.dispose()}
  }
})
