// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {compile} from '../src/content/compiler'
import type {Pack,Vec} from '../src/content/schema'
import {World} from '../src/kernel/world'
import {ready} from '../src/kernel/physics'
import {forward,delta,dot,right,vadd} from '../src/kernel/math'
import {RADIUS} from '../src/kernel/protocol'

await ready()

function wall(origin:Vec,yaw:number,moving:boolean,corner=false){
  const pack:Pack={schema:1,id:'lab',map:'lab',title:'lab',spawn:'lab.start',entities:[
    {id:'lab.start',name:'start',p:vadd(origin,right(yaw),3),anchor:{target:[...origin]}},
    {id:'lab.floor',name:'floor',p:vadd(origin,[0,-.1,0]),body:{mode:'fixed',shape:'box',size:[42,.2,42]}},
    {id:'lab.side',name:'side',p:vadd(origin,[0,.6,0]),body:{mode:moving?'kinematic':'fixed',shape:'box',size:[.6,1.2,12]},yaw},
  ]}
  if(corner)pack.entities.push({id:'lab.end',name:'end',p:vadd(origin,[0,.9,0]),body:{mode:'fixed',shape:'box',size:[7,1.8,.2]},yaw})
  return new World(compile([{file:'lab',data:pack}],'lab'),true)
}
test('an oblique walk next to a parked flank or static face preserves tangential travel and clearance',()=>{
  const cases:[Vec,number][]=[[[158.583,.1,546.598],-Math.PI/2],[[0,0,0],.041],[[-1048,-3.18,-437],-.865]]
  for(const [p,yaw] of cases)for(const moving of [true,false]){
    const f=forward(yaw),r=right(yaw),w=wall(p,yaw,moving)
    try{
      for(const side of [-1,1])for(const gap of [.001,.00425,.0121,.204])for(const angle of [11.61,35]){
        const start=vadd(vadd(p,r,(.3+RADIUS+gap)*side),f,-1.4)
        start[1]+=.012
        w.run({type:'debug.pose',p:start,yaw:yaw+side*angle*Math.PI/180},'debug')
        w.advance(3)
        w.request({type:'move',forward:1,right:0,sprint:true})
        let stationary=0,last=w.actor.p
        for(let i=0;i<47;i++){
          w.step()
          const travel=dot(delta(w.actor.p,last),f)
          stationary=travel<.0003?stationary+1:0
          assert.ok(stationary<=3,'continuous forward input jammed')
          assert.ok(dot(delta(w.actor.p,p),r)*side>=.3+RADIUS-.0002,'capsule crossed the surface')
          last=w.actor.p
        }
        assert.ok(dot(delta(w.actor.p,start),f)>1.65)
      }
    }finally{w.dispose()}
  }
})
test('a second wall still stops the slide and emits real obstruction events',()=>{
  const w=wall([0,0,0],0,true,true)
  try{
    w.run({type:'debug.pose',p:[.605,.012,1.4],yaw:.2},'debug')
    w.request({type:'move',forward:1,right:0,sprint:true})
    let blocked=false
    for(let i=0;i<100;i++){
      if(w.step().some(e=>e.type==='actor.blocked'&&e.target==='lab.end'))blocked=true
      assert.ok(w.actor.p[0]>=.3+RADIUS-.0002)
      assert.ok(w.actor.p[2]>=.1+RADIUS-.0002)
    }
    assert.ok(blocked)
    assert.ok(w.actor.p[2]<.45)
  }finally{w.dispose()}
})
test('crouched turns along either flank stop at the cross wall and can back out without snagging',()=>{
  const p:Vec=[-1048,-3.18,-437],yaw=-.865,f=forward(yaw),r=right(yaw)
  for(const side of [-1,1])for(const moving of [false,true]){
    const w=wall(p,yaw,moving,true)
    try{
      const start=vadd(vadd(p,r,.605*side),f,-1.4)
      start[1]+=.012
      w.run({type:'debug.pose',p:start,yaw:yaw+side*.2},'debug')
      w.run({type:'crouch',low:true},'agent')
      w.advance(22)
      w.request({type:'move',forward:1,right:0,sprint:true})
      let end=false
      for(let i=0;i<100;i++){
        if(w.step().some(e=>e.type==='actor.blocked'&&e.target==='lab.end'))end=true
        const offset=delta(w.actor.p,p)
        assert.ok(side*dot(offset,r)>=.3+RADIUS-.0002)
        assert.ok(-dot(offset,f)>=.1+RADIUS-.0002)
      }
      assert.ok(end)
      const stopped=w.actor.p
      assert.ok(-dot(delta(stopped,p),f)<.45)
      w.advance(18)
      assert.ok(Math.hypot(...delta(w.actor.p,stopped))<.002)
      w.request({type:'move',forward:-1,right:0})
      w.advance(36)
      assert.ok(dot(delta(w.actor.p,stopped),f)<-.4)
    }finally{w.dispose()}
  }
})
