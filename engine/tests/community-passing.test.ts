// SPDX-License-Identifier: MIT
import test from 'node:test'
import assert from 'node:assert/strict'
import {compile} from '../src/content/compiler'
import type {Vec} from '../src/content/schema'
import {dist,forward,look,plane,vadd,wave} from '../src/kernel/math'
import {ready} from '../src/kernel/physics'
import {HZ} from '../src/kernel/protocol'
import {World} from '../src/kernel/world'

await ready()
const point=(x:number,z:number):Vec=>[x,.014,z]
const origin=point(0,0)
const wall=(x:number,z:number,width:number,depth:number)=>({
  id:'wall',name:'Wall',p:[x,1,z],body:{mode:'fixed',shape:'box',size:[width,2,depth]}
})
const student=(id:string,p:Vec,dest?:Vec)=>({
  id,name:id,p,yaw:dest?look(p,dest):0,
  resident:{outfit:'trail',voice:null,lines:['你好呀'],walk:dest?[dest]:undefined}
})
function crossing(spawn:Vec,...rows:unknown[]){
  return new World(compile([{file:'demo',data:{
    schema:1,id:'demo',map:'demo',spawn:'home',title:'Campus',entities:[
      {id:'ground',name:'Floor',p:[0,-.1,0],body:{mode:'fixed',shape:'box',size:[38,.2,38]}},
      {id:'home',name:'Home',p:spawn,anchor:{target:vadd(spawn,[0,0,-5])}},...rows
    ]
  }}],'demo'))
}

test('pedestrians / no unprompted turn to someone behind or beyond a wall',t=>{
  const anne=student('anne',origin)
  for(const w of [crossing(point(0,1.55),anne),crossing(point(1,-1.67),anne,wall(0,-.85,4,.16))]){
    t.after(()=>w.dispose())
    const m=w.state.social!.people.anne
    for(let i=0;i<HZ*2;i++){
      w.step()
      assert(!m.seen&&!m.headYaw&&m.intent==='rest')
      assert.equal(m.yaw,0)
    }
  }
})

test('pedestrians / a brief glance settles, an explicit greeting still holds attention',t=>{
  const w=crossing(point(1.3,-1.74),student('anne',origin))
  t.after(()=>w.dispose())
  const m=w.state.social!.people.anne
  w.advance(35)
  assert(m.seen&&Math.abs(m.headYaw??0)>.5)
  assert.equal(m.yaw,0)
  w.advance(130)
  assert.equal(m.intent,'rest')
  assert.equal(m.headYaw,0)
  const facts=w.run({type:'talk',id:'anne'})
  assert(facts.some(f=>f.type==='resident.replied'))
  assert.equal(w.society.dialogue?.text,'你好呀')
  assert.equal(w.society.dialogue?.voice,null)
  w.advance(98)
  assert.equal(m.intent,'greet')
  assert(Math.abs(m.yaw-look(m.p,w.actor.p))<.02)
})

test('pedestrians / a runner gets the clear side, a save keeps the sidestep, the host steps back home',t=>{
  const w=crossing(point(0,5.7),student('anne',origin),wall(.77,0,.22,4.1))
  t.after(()=>w.dispose())
  const run=()=>w.request({type:'move',forward:1,right:0,orient:'travel'})
  run()
  let saved=false,side=0
  for(let i=0;i<515;i++){
    if(i===340)w.request({type:'move',forward:0,right:0})
    const head=w.state.social!.people.anne.headYaw??0
    w.step()
    const m=w.state.social!.people.anne
    assert(Math.abs(head-(m.headYaw??0))*HZ<3.21)
    assert(Math.abs(m.yaw)<.01)
    assert(plane(w.actor.p,m.p)>.84)
    assert(dist(w.physics.p('anne'),m.p)<.002)
    side=Math.min(side,m.p[0])
    if(!saved&&m.retreat&&side<-.1){
      assert(w.actor.p[2]>1.2)
      w.load(JSON.parse(JSON.stringify(w.save())))
      assert.deepEqual(w.state.social!.people.anne.retreat,m.retreat)
      saved=true
      run()
    }
  }
  assert(saved&&side<-.9)
  assert(w.actor.p[2]<-4.85&&Math.abs(w.actor.p[0])<.03)
  assert(plane(w.position('anne'),origin)<.04)
})

test('pedestrians / a bystander can be greeted without freezing a route, a blocked waypoint is kept',t=>{
  const end=point(0,-2.5)
  for(const spawn of [point(1.6,0),origin,end]){
    const w=crossing(spawn,student('anne',point(0,2.5),end))
    t.after(()=>w.dispose())
    const m=w.state.social!.people.anne
    m.step=1
    let available=false
    for(let i=0;i<550;i++){
      if(spawn===end&&i===340)w.request({type:'look',yaw:Math.PI,pitch:-.1})
      if(spawn===end&&i===410){
        w.request({type:'look',yaw:0,pitch:-.1})
        w.request({type:'move',forward:1,right:0,orient:'travel'})
      }
      const yaw=m.yaw
      w.step()
      assert(Math.abs(wave(m.yaw-yaw))*HZ<2.69)
      assert(plane(m.p,w.actor.p)>.77)
      if(w.society.touch()==='anne')available=true
      if(spawn===end&&i===400)assert(m.step===1&&m.intent==='yield')
    }
    assert(available,JSON.stringify({spawn,end:m.p,at:w.actor.p,reason:m.reason}))
    if(spawn!==end)assert(plane(w.actor.p,spawn)<.01)
    assert(plane(m.p,end)<.13)
  }
})

test('pedestrians / a walker brakes before crossing a moving player and then resumes',t=>{
  const end=point(2.03,0)
  const w=crossing(point(0,4.88),student('anne',point(-2.03,0),end))
  t.after(()=>w.dispose())
  const m=w.state.social!.people.anne
  m.step=1
  w.request({type:'move',forward:1,right:0,orient:'travel'})
  let waited=false
  for(let i=0;i<530;i++){
    if(i===325)w.request({type:'move',forward:0,right:0})
    const velocity=m.v
    w.step()
    assert(plane(velocity,m.v)*HZ<21.3)
    assert(plane(m.p,w.actor.p)>.8)
    if(m.reason==='waiting'&&w.actor.p[2]>1&&m.p[0]<-.8)waited=true
  }
  assert(waited)
  assert(plane(m.p,end)<.13)
  assert(w.actor.p[2]<-5)
})

test('pedestrians / converging paths clear the crossing and reach their own stop',t=>{
  for(const count of [2,4,8]){
    const rows=Array.from({length:count},(_,i)=>{
      const heading=forward(i*Math.PI*2/count)
      return student('n'+i,vadd(origin,heading,-3),vadd(origin,heading,3))
    })
    const w=crossing(point(9,9),...rows)
    t.after(()=>w.dispose())
    const people=rows.map(row=>w.state.social!.people[row.id])
    for(const m of people)m.step=1
    const arrived=new Set<number>()
    for(let tick=0;tick<HZ*9&&arrived.size<count;tick++){
      w.step()
      for(const [i,m] of people.entries()){
        if(plane(m.p,rows[i].resident.walk![0])<.13)arrived.add(i)
        for(let j=0;j<i;j++)assert(plane(m.p,people[j].p)>.74)
      }
    }
    assert.equal(arrived.size,count)
  }
})
