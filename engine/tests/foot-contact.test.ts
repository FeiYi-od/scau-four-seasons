// SPDX-License-Identifier: MIT
import test from 'node:test'
import assert from 'node:assert/strict'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import {replay} from '../src/kernel/replay'
import {norm} from '../src/kernel/math'
import type {Entity,Vec} from '../src/content/schema'
import {ball,box,lab} from '../scripts/qa/loose'

await ready()
function walk(w:World,sprint:boolean,back:boolean,angle=0){
  w.advance(25)
  w.run({type:'look',yaw:angle+(back?Math.PI:0),pitch:0})
  w.request({type:'move',forward:1,right:0,sprint})
}

for(const sprint of [false,true])test('foot / clearance, trace, travel and actual passage agree at '+(sprint?'sprint':'walk'),()=>{
  for(const back of [false,true])for(const [gap,head] of [[.56,2.1],[.58,2.1],[.594,2.1],[.65,1.72],[.65,1.76],[.65,1.782],[.72,1.84]]){
    const clear=gap>.58&&head>1.76
    const note=JSON.stringify({gap,head,sprint,back})
    const entry:Entity={id:'door',name:'door',p:[0,0,-2],anchor:{target:[0,1.6,-6],travel:true}}
    const w=new World(lab([entry,
      box('left',[-gap/2-.5,1.5,-2],[1,3,.4]),box('right',[gap/2+.5,1.5,-2],[1,3,.4]),
      box('lintel',[0,head+.3,-2],[gap,.6,.4])],[0,.015,back?-4.28:0]))
    try{
      const pose:Vec=[0,.012,-2],before=w.save()
      assert.equal(w.space.describe(pose).status==='clear',clear,note)
      assert.equal(w.space.trace([0,.012,0],[0,.012,-4]).status==='clear',clear,note)
      assert.equal(w.space.resolve({id:'door'},'travel').allowed,clear,note)
      assert.deepEqual(w.save(),before)
      assert.equal(w.physics.canStand(pose),clear,note)
      walk(w,sprint,back)
      let drift=0,low=1
      for(let tick=0;tick<(sprint?106:157);tick++){
        w.step()
        const [x,y]=w.actor.p
        drift=Math.max(drift,Math.abs(x));low=Math.min(low,y)
      }
      assert.equal(back?w.actor.p[2]>-.8:w.actor.p[2]<-3.2,clear,note)
      assert(w.physics.canStand(w.actor.p),note)
      assert(drift<.007&&low>.001,note+' '+JSON.stringify({drift,low}))
      const blocked=w.events.since(0,{type:'actor.blocked'}).events
      assert.equal(blocked.length,clear?0:1,note+' '+JSON.stringify(blocked))
      if(!clear){
        const at=w.actor.p[2]
        w.run({type:'move',forward:-1,right:0})
        assert((w.actor.p[2]-at)*(back?-1:1)>.001,note+' stored speed at jam')
      }
      w.run({type:'move',forward:0,right:0})
      const events=w.run({type:'travel',id:'door'})
      assert.equal(events.some(e=>e.type==='command.rejected'),!clear,note)
    }finally{w.dispose()}
  }
})

test('foot / a tagged flight and a sloping slab stay valid during bidirectional traversal, braking and restart',()=>{
  for(const stairs of [false,true])for(const sprint of [false,true])for(const back of [false,true]){
    const h=stairs?2.16:2,length=stairs?3.12:4
    const shapes=[box('upper',[0,h-.2,-14-length],[8,.4,24])]
    if(stairs){
      for(let i=0;i<12;i++){
        const t=box('step'+i,[0,.09*(i+1),-2-.26*(i+.5)],[8,.18*(i+1),.26])
        t.stair='flight'
        shapes.push(t)
      }
    }else{
      const a=Math.atan(h/length)
      const slope=box('incline',[0,h/2-Math.cos(a)*.1,-2-length/2-Math.sin(a)*.1],[8,.2,Math.hypot(length,h)])
      slope.body!.rotation=[a,0,0]
      shapes.push(slope)
    }
    const w=new World(lab(shapes,[.37,back?h+.015:.015,back?-4-length:0]))
    const note=JSON.stringify({stairs,sprint,back})
    try{
      walk(w,sprint,back,.125)
      let rest=false,peak=0
      for(let i=0;i<445;i++){
        const previous=w.actor.p[1]
        w.step()
        const a=w.actor
        peak=Math.max(peak,Math.abs(a.p[1]-previous))
        const at=w.space.describe(a.p)
        assert.equal(at.status,'clear',note+' '+JSON.stringify(at.reason))
        assert(w.physics.canStand(a.p)&&a.grounded,note+' '+JSON.stringify(a.p))
        if(!rest&&Math.abs(a.p[1]-h*.5)<.32){
          w.run({type:'move',forward:0,right:0})
          w.advance(32)
          const before=w.actor.p[2]
          w.advance(20)
          assert(Math.abs(w.actor.p[2]-before)<.012,note+' slides while at rest')
          w.request({type:'move',forward:1,right:0,sprint})
          rest=true
        }
        if(back?a.p[2]>-.65:a.p[2]<-3.35-length)break
      }
      assert(rest&&peak<.054&&Math.abs(w.actor.p[1]-(back?0:h))<.025,note)
      assert(!w.events.since().events.some(e=>['actor.blocked','actor.landed','actor.recovered'].includes(e.type)),note)
    }finally{w.dispose()}
  }
})

test('foot / yielding and wall-pinned loads have distinct, replayable contacts',()=>{
  for(const sprint of [false,true])for(const sphere of [false,true])for(const wall of [false,true]){
    const q=sphere?ball('load',[0,.121,-2],.12):box('load',[0,.101,-2],[.33,.2,.27],.46)
    const w=new World(lab([q,...wall?[box('stop',[0,1.1,-2.48],[8,2.2,.04])]:[]],[0,.015,0]))
    const p=w.physics,note=JSON.stringify({sprint,sphere,wall})
    try{
      w.advance(38)
      w.request({type:'move',forward:1,right:0,sprint})
      let speed=0,penetration=0,behind=0
      for(let i=0;i<145;i++){
        w.step()
        const item=p.pose(q.id),hit=p.object('player').collider(0).contactCollider(p.object(q.id).collider(0),.001)
        speed=Math.max(speed,norm(item.v))
        penetration=Math.max(penetration,-(hit?.distance??0))
        behind=Math.max(behind,p.extent(q)[2]-item.p[2]-2.46)
      }
      const impacts=w.events.since(0,{type:'body.impact',target:'player'}).events
      const blocks=w.events.since(0,{type:'actor.blocked'}).events
      const first=impacts[0]
      assert(first?.subject==='load'&&Number(first.data?.impulse)>.1&&Number(first.data?.energy)>.1,note)
      const mass=sphere?.56:.46,approach=Number(first.data?.speed),normal=first.data?.normal as Vec
      assert(Math.abs(approach-(sprint?5.7:2.92))<.05&&normal[2]<-.6,note)
      assert(Math.abs(Number(first.data?.energy)-.5*(mass*56/(mass+56))*approach**2)<.0001,note)
      assert(Number(first.data?.normalSpeed)<=approach+.0001,note)
      assert(speed>1&&speed<7&&penetration<.019,note+' '+JSON.stringify({speed,penetration}))
      if(wall){
        assert.deepEqual(blocks.map(e=>e.target),['load'],note)
        assert(behind<.018&&w.actor.p[2]>-2.1&&Math.abs(w.actor.v[2])<.4,note+' '+JSON.stringify({behind,p:w.actor.p,v:w.actor.v}))
        assert.deepEqual(replay(w.def,w.recording).snapshot,w.save())
        const at=w.actor.p[2]
        w.run({type:'move',forward:-1,right:0})
        assert(w.actor.p[2]>at+.001,note)
      }else{
        assert(!blocks.length&&w.actor.p[2]<-2.7&&p.p(q.id)[2]<-3,note)
      }
    }finally{w.dispose()}
  }
})

test('foot / an oblique wall keeps the tangential displacement and brakes without sinking into the slab',()=>{
  for(const sprint of [false,true])for(const sign of [-1,1]){
    const w=new World(lab([box('wall',[0,1.3,-2.02],[60,2.6,.04])],[.175,.015,0]))
    try{
      w.advance(24)
      w.request({type:'move',forward:1,right:sign*.55,sprint})
      let fastest=0
      for(let tick=0;tick<154;tick++){
        w.step()
        if(tick<99)continue
        const [,y,z]=w.actor.p
        assert(y>.001&&y<.022&&z>-1.711&&z<-1.684)
        fastest=Math.max(fastest,sign*w.actor.v[0])
      }
      const [x]=w.actor.p
      assert(sign*(x-.175)>2&&fastest>(sprint?2.65:1.36))
      assert.equal(w.events.since(0,{type:'actor.blocked'}).events.length,1)
      w.run({type:'move',forward:0,right:0})
      w.advance(35)
      assert(Math.abs(w.actor.p[0]-x)<.18&&norm(w.actor.v)<.001)
    }finally{w.dispose()}
  }
})
