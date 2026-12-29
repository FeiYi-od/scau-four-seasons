// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import R from '@dimforge/rapier3d-compat'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import type {Vec} from '../src/content/schema'
import {surfaceFor} from '../src/content/surface'
import {look,plane} from '../src/kernel/math'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'

const def=compile(loadSources('campus'),'campus')
await ready()
const s=surfaceFor(def)!
const at=(x:number,z:number):Vec=>[x,s.roadHeight(x,z),z]
const foot=(u:number,v:number)=>at(-990.33+.950736*u-.31*v,-389.67-.31*u-.950736*v)
const low=at(-999.84,-386.57),high=at(-979.50,-397.27),mid=foot(3.18,1.086)
const turns=[foot(-.12,0),foot(2.776,1.086),foot(3.586,1.086),foot(5.76,1.42)]

test('Huashan 45 / route turns stop at the chosen landing and exclude the bank and stacked floors',()=>{
  for(const [start,goal,points]of [
    [low,high,turns],[low,mid,turns.slice(0,2)],[mid,high,turns.slice(2)],
    [turns[0],turns[3],turns.slice(1,3)]
  ] as const){
    assert.deepEqual(s.walkVia?.(start,goal),{points,preferred:true})
    assert.deepEqual(s.walkVia?.(goal,start),{points:points.slice().reverse(),preferred:true})
  }
  const [x,,z]=foot(-7.308,.012)
  const apron=s.levels(x,z).find(q=>q.id.startsWith('surface.hsreal-lower-paving.'))
  assert(apron)
  assert(s.walkVia?.([x,apron.y,z],high))
  assert(s.walkVia?.(high,[x,apron.y,z]))
  assert.equal(s.walkVia?.(foot(-6.6,.55),high),undefined)
  assert.equal(s.walkVia?.(mid,turns[1]),undefined)
  for(const p of [foot(3.18,.68),foot(3.18,1.5),foot(5.16,1.97),
    [mid[0],mid[1]-.14,mid[2]] as Vec,[mid[0],mid[1]+.14,mid[2]] as Vec,at(-978.77,-397.9)]){
    assert.equal(s.walkVia?.(p,low),undefined)
    assert.equal(s.walkVia?.(low,p),undefined)
  }
})

test('Huashan 45 / all 25 risers keep their heights across the steering strip',()=>{
  const w=new World(def,true)
  try{
    w.physics.refresh(mid)
    // Probe halfway back from each nose, away from the 47 mm bevel.
    const run=[-5.1,-4.76,-4.41,-4.06,-3.71,-3.36,-3.01,-2.66,-2.31,-1.96,-1.61].map(u=>[u,0])
    for(let i=0;i<9;i++){
      const u=.536+2.154*(i+.5)/9
      run.push([u,1.086*u/2.69])
    }
    for(let i=0;i<6;i++){
      const t=(i+.5)/6
      run.push([3.62+1.42*t,1.086+.334*t])
    }
    let last=0
    for(const [i,[u,v]] of run.entries()){
      const h=foot(u,v)[1]
      if(i)assert(h-last>.14&&h-last<.18,'rise at '+u+' = '+(h-last))
      for(const offset of [-.30,0,.30]){
        const p=foot(u,v+offset),tread=w.physics.support(p,.045,.045)
        assert(tread&&Math.abs(tread.y-h)<.002,'tread at '+p)
        assert.match(tread.id,/^surface\.(hsreal-east-steps|hs2-rise45-treads)\./)
      }
      last=h
    }
    assert(Math.abs(last-10.464)<.001)
    const rail=w.space.trace(mid,foot(3.18,1.77),'walk')
    assert.equal(rail.status,'blocked')
    assert.match(rail.reason?.id??'',/^surface\.hs2-rise45-guard\./)
  }finally{w.dispose()}
})

function exact(w:World,a:Vec,b:Vec){
  const plan=w.space.route({point:b},'walk',a)
  assert(plan.reachable&&!plan.approach,JSON.stringify(plan.reasons))
  assert.deepEqual(plan.arrival,b)
  assert(plan.distance<plane(a,b)*1.12)
  checkLegs(w,plan.points)
}

function checkLegs(w:World,points:Vec[]){
  for(let i=1;i<points.length;i++){
    const q=w.space.trace(points[i-1],points[i],'walk')
    assert.equal(q.status,'clear',JSON.stringify(q.reason))
    assert.equal(q.evidence,'live')
  }
}

test('Huashan 45 / live replans on either flight reach both pins without clipping a rail',()=>{
  const w=new World(def,true)
  try{
    w.physics.refresh(mid)
    for(const p of [foot(-6.6,-.49),foot(-6.6,.49),foot(1.61,.65),mid,
      foot(3.18,.786),foot(4.24,1.532),foot(5.16,1.72)]){
      for(const pin of [low,high])for(const [a,b] of [[p,pin],[pin,p]]){
        exact(w,a,b)
      }
    }
    // A live barrier invalidates the preferred stair legs. It cannot
    // turn the hint into a straight-line override of the collision test.
    const [x,y,z]=foot(1.72,.694)
    const wall=w.physics.world.createCollider(R.ColliderDesc.cuboid(.82,.85,.28).setTranslation(x,y+.9,z))
    w.physics.step(()=>{})
    assert.equal(w.space.trace([x,y,z],[x,y,z],'walk').status,'blocked')
    const plan=w.space.route({point:mid},'walk',low)
    assert(!plan.reachable||plan.approach||plan.via.length>0)
    w.physics.world.removeCollider(wall,false)
    w.physics.step(()=>{})
    assert.deepEqual(w.space.route({point:mid},'walk',low).via,[])
  }finally{w.dispose()}
})

test('Huashan 45 / a walker can turn back while stepping over each flight',()=>{
  const w=new World(def,true)
  try{
    w.physics.refresh(mid)
    for(const [a,b] of [[low,high],[high,low]]){
      w.actor.p=[...a];w.actor.v=[0,0,0];w.actor.grounded=true
      w.physics.place(w.actor.p)
      w.run({type:'move',forward:0,right:0},'agent');w.advance(3)
      // The lower tile can stream out at the fork. Keep the original
      // plan for movement, then check it and a fresh fully live replan.
      const plan=w.space.route({point:b},'walk',w.actor.p)
      assert(plan.reachable&&!plan.approach)
      assert.deepEqual(plan.arrival,b)
      w.physics.ensure(b)
      checkLegs(w,plan.points)
      exact(w,w.actor.p,b)
      const steps=plan.points,flights=new Set<number>()
      let j=1
      for(let i=0;i<260&&plane(w.actor.p,b)>.18;i++){
        const p=w.actor.p
        while(j<steps.length-1&&plane(p,steps[j])<.21)j++
        w.request({type:'look',yaw:look(p,steps[j]),pitch:-.1},'agent')
        w.run({type:'move',forward:1,right:0},'agent');w.advance(3)
        assert(w.actor.grounded)
        const at=w.actor.p,[x,y,z]=at,u=.950736*(x+990.33)-.31*(z+389.67)
        const flight=u<0?0:u<3.18?1:2
        const floor=w.physics.support(at,.025,.24,['player'])
        assert(floor)
        if(y-floor.y<=.095||flights.has(flight))continue
        // Only a moving start may be above the stone under its centre.
        const goal=flight===2?low:high
        assert(s.walkVia?.(at,goal),'missing replan at '+at)
        assert.equal(s.walkVia?.(goal,at),undefined)
        w.physics.ensure(goal)
        exact(w,at,goal)
        flights.add(flight)
      }
      assert(plane(w.actor.p,b)<.18)
      assert.equal(flights.size,3)
    }
  }finally{w.dispose()}
})
