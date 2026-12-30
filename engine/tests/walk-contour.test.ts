// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import type {Vec} from '../src/content/schema'
import {registerSurface,surfaceFor} from '../src/content/surface'
import {clamp,look,plane} from '../src/kernel/math'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import {bareGround} from '../src/systems/bareGround'
import {RouteTracker} from '../src/ui/navigation'

const campus=compile(loadSources('campus'),'campus'),s=surfaceFor(campus)!
await ready()

function follow(site:typeof campus){
  const surface=surfaceFor(site)!
  const at=(x:number,z:number):Vec=>[x,surface.height(x,z)+.015,z]
  const low=at(-1349,-225.5),high=at(-1359,-206)
  const w=new World(site,true),ui=new RouteTracker(w),a=w.actor
  try{
    const stream=w.physics.stream!,road=ui.nav.outdoor!,g=road.roads
    // Both banks must retain the original road cell and driving route.
    const k=g.cell(-1349,-225)
    assert(road.allowed(k)&&road.allowed(k,{riding:true}))
    w.run({type:'weather',mode:'clear',seconds:0})
    w.run({type:'cycle',pace:'paused'})
    assert(w.run({type:'visit',p:low,yaw:look(low,high)}).some(e=>e.type==='actor.travelled'))
    w.advance(35)
    assert(plane(a.p,low)<.03)
    let arrivals=0
    const step=(count:number)=>{
      for(let i=0;i<count;i++){
        const y=a.p[1]
        for(const event of w.step()){
          if(event.type==='navigation.arrived')arrivals++
          if(['actor.blocked','actor.travelled','actor.recovered','command.rejected'].includes(event.type))assert.fail(JSON.stringify(event))
        }
        assert(a.grounded&&Math.abs(y-a.p[1])<.04,JSON.stringify(a.p))
      }
    }
    for(const [i,q] of [high,low].entries()){
      const point=ui.point(q[0],q[2])
      if(i)assert(!stream.active.has('surface.ground.-43.-8'))
      const ride=w.space.route({point},'ride')
      const stats=stream.stats,before=JSON.stringify(w.state)
      const plan=ui.plan('navigation.pin',point)
      assert(plan.reachable&&!plan.approach&&plan.distance<50)
      assert.deepEqual(plan.arrival,point)
      // The former cut required a contour past the stands. The raised
      // shoulder now carries the same walk without that western detour.
      if(surface===s)assert(plan.distance<30&&plan.points.every(p=>p[0]>=-1360))
      else assert(plan.points.some(p=>p[0]<-1366))
      assert.deepEqual(stream.stats,stats)
      assert.equal(JSON.stringify(w.state),before)
      assert.deepEqual(w.space.route({point},'ride'),ride)
      assert(road.allowed(k)&&road.allowed(k,{riding:true}))
      w.run({type:'pin',p:point})
      for(let j=0;j<600&&plane(a.p,point)>.135;j++){
        ui.update()
        const next=ui.guidance()
        if(a.destination)assert(next?.reachable)
        const target=next?.target??point
        w.request({type:'look',yaw:look(a.p,target),pitch:-.15})
        w.request({type:'move',forward:clamp(1.8*plane(a.p,point),.16,1),right:0})
        step(3)
      }
      w.request({type:'move',forward:0,right:0})
      step(30)
      assert(plane(a.p,point)<.16&&Math.abs(a.p[1]-point[1])<.05,JSON.stringify(a.p))
      assert.equal(arrivals,i+1)
    }
  }finally{w.dispose()}
}

test('Huashan west bank / follow the phone both ways, including live replans and tile eviction',()=>{
  follow(campus)
})

test('Huashan west bank / retain the contour round the original excavated slope',()=>{
  const site={...campus}
  registerSurface(site,s.west!.survey)
  follow(site)
})

test('archived pin approach / no substitute for a resident collision, another floor or a tree',()=>{
  const low:Vec=[-1349,s.height(-1349,-225.5)+.015,-225.5]
  const [x,y,z]=low,ground='surface.ground.-43.-8'
  assert.equal(bareGround(s,new Map())(low)?.id,ground)
  assert(!bareGround(s,new Map([[ground,{}]]))(low))
  assert(!bareGround(s,new Map())([x,y+1,z]))
  const forest=Object.assign(Object.create(s),{
    trees:Float32Array.of(x,y,z,1,6,0),forest:new Map([[s.cell(x,z),[0]]])
  })
  assert(!bareGround(forest,new Map())(low))
  const gallery=Object.assign(Object.create(s),{
    levels:()=>[...s.levels(x,z),{id:'floor',y:y+4}]
  })
  assert(!bareGround(gallery,new Map())(low))
  const wall=Object.assign(Object.create(s),{
    pages:new Map([[s.cell(x,z),[{}]]]),
    triangles:()=>Float32Array.of(x,y,z-1,x,y+2,z+1,x,y,z+1)
  })
  assert(!bareGround(wall,new Map())(low))
})
