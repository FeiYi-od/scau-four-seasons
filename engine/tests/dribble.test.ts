// SPDX-License-Identifier: MIT
import {strict as assert} from 'node:assert'
import test from 'node:test'
import {compile} from '../src/content/compiler'
import type {Entity,Pack,Vec} from '../src/content/schema'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import {checkCommand,HZ,type Cmd} from '../src/kernel/protocol'
import {replay} from '../src/kernel/replay'
import {canDribble,dribblePose,isLoose} from '../src/systems/dribble'

await ready()
const id='track.ball'
const slab=(id:string,p:Vec,size:Vec):Entity=>({id,name:id,p,body:{mode:'fixed',shape:'box',size}})
const ball:Entity={id,name:'练习球',p:[.27,.2,-.63],
  body:{mode:'dynamic',shape:'ball',radius:.122,mass:.61,restitution:.79,friction:.52},
  grip:{reach:.46,dribble:true}}
function track(extra:Entity[]=[],length=240,item=ball){
  const data:Pack={schema:1,id:'track',map:'relay',title:'平地运球',spawn:'track.start',entities:[
    {id:'track.start',name:'入口',p:[0,0,0],anchor:{target:[0,1.61,-3],travel:true}},
    slab('track.floor',[0,-.1,0],[26,.2,length]),item,...extra
  ]}
  return compile([{file:'track.json',data}],'relay')
}
const flat=track()
function command(w:World,cmd:Cmd){
  const facts=w.run(cmd,'agent')
  const rejected=facts.find(x=>x.type==='command.rejected')
  assert(!rejected,JSON.stringify(rejected))
  return facts
}
function player(def=flat){
  const w=new World(def)
  w.advance(8)
  command(w,{type:'grab',id})
  return w
}
const run={type:'move',forward:1,right:0,sprint:true} as const
const stop={type:'move',forward:0,right:0} as const
function until(w:World,label:string,n=110){
  for(let i=0;i<n;i++){
    const event=w.step().find(e=>e.type===label)
    if(event)return event
  }
  assert.fail('No '+label+' in '+n+' ticks, state '+JSON.stringify(w.actor))
}
const count=(w:World,type:string)=>w.events.since(0,{type}).events.length

test('capability is explicit, opt-out overrides a tag and a box cannot declare a bounce',()=>{
  assert(canDribble(ball))
  const tagged={...ball,tags:['basketball'],grip:{reach:.42}}
  assert(canDribble(tagged))
  assert(!canDribble({...tagged,grip:{reach:.42,dribble:false}}))
  assert(!canDribble({...ball,grip:{reach:.46}}))
  assert.throws(()=>track([],20,{...ball,body:{mode:'dynamic',shape:'box',size:[.24,.24,.24],mass:.61}}))
  assert.equal(checkCommand({type:'dribble',mode:'auto',side:0}),'invalid-side')
  assert.equal(checkCommand({type:'dribble',mode:'bounce'}),'invalid-mode')
  const w=player(track([],20,{...tagged,grip:{reach:.42,dribble:false}}))
  try{
    assert(!w.describeActor().permissions.dribble.ok)
    assert(w.run({type:'dribble',mode:'auto'}).some(x=>x.data?.reason==='not-dribblable'))
    command(w,run)
    w.advance(91)
    assert.equal(count(w,'dribble.released'),0)
  }finally{w.dispose()}
})

test('a single left-hand push leaves the hand, hits the real slab, returns and can be held still',()=>{
  const w=player()
  try{
    w.advance(35)
    command(w,{type:'dribble',mode:'once',side:-1})
    const release=until(w,'dribble.released')
    assert.equal(dribblePose(w.actor)?.side,-1)
    assert(isLoose(w.actor.dribble))
    assert.equal(w.physics.object(id).gravityScale(),1)
    assert(w.physics.velocity(id)[1]<-2)
    assert(w.position(id)[0]<-.28)
    const contact=until(w,'body.impact')
    assert.equal(contact.subject,id)
    assert.equal(contact.target,'track.floor')
    assert(w.physics.velocity(id)[1]>0)
    assert(w.position(id)[1]<.19)
    const bounce=until(w,'dribble.bounced')
    const caught=until(w,'dribble.caught')
    assert(release.tick<contact.tick&&contact.tick<bounce.tick&&bounce.tick<caught.tick)
    assert.equal(w.physics.object(id).gravityScale(),0)
    w.advance(4*HZ)
    assert.equal(w.actor.dribble?.mode,'hold')
    assert.equal(count(w,'dribble.released'),1)
    assert.equal(dribblePose(w.actor),undefined)
    assert.equal(w.actor.held,id)
  }finally{w.dispose()}
})

test('running increases cadence, the lowered palm follows stance and an ordinary stop retains possession',()=>{
  const results=[]
  for(const mode of ['idle','walk','run','low']){
    const w=player()
    try{
      if(mode==='low')command(w,{type:'crouch',low:true})
      w.advance(32)
      if(mode!=='idle')command(w,{...run,sprint:mode!=='walk'})
      w.advance(860)
      const strikes=w.events.since(0,{type:'dribble.released'}).events
      results.push(strikes.length)
      const heights=strikes.map(e=>(e.data?.at as Vec)[1])
      assert(heights.every(y=>mode==='low'?y>.37&&y<.67:y>.72&&y<1.06),mode+' '+heights)
      command(w,stop)
      w.advance(100)
      assert.equal(w.actor.held,id)
      assert.equal(count(w,'grip.lost'),0)
    }finally{w.dispose()}
  }
  assert(results[0]>0&&results[0]<5)
  assert(results[1]>results[0]&&results[2]>results[1]&&results[3]>results[2])
})

test('an airborne tap queues one causal shot after recovery, even across save, load and replay',()=>{
  const w=player(),copy=new World(flat)
  try{
    w.advance(30)
    command(w,run)
    until(w,'dribble.released')
    w.advance(3)
    const request=command(w,{type:'throw',charge:.77,assist:false}).find(e=>e.type==='command.requested')!
    assert(w.actor.dribble?.pending)
    const saved=JSON.parse(JSON.stringify(w.save()))
    copy.resume(saved)
    assert.equal(copy.physics.object(id).gravityScale(),1)
    for(const world of [w,copy]){
      const caught=until(world,'dribble.caught')
      const shot=until(world,'grip.thrown')
      assert(shot.tick>caught.tick&&shot.tick-request.tick<HZ)
      assert.equal(shot.cause,request.id)
      assert.equal(shot.data?.charge,.77)
      assert.equal(world.actor.held,null)
      assert.equal(world.actor.dribble,undefined)
      assert(world.position(id)[1]>1.5)
      assert.equal(count(world,'grip.thrown'),1)
    }
    assert.equal(copy.state.tick,w.state.tick)
    assert.deepEqual(replay(flat,w.recording).snapshot.state,w.save().state)
    saved.state.actor.dribble.cycle.phase=2
    const before=copy.save()
    assert.throws(()=>copy.resume(saved),/invalid-dribble/)
    assert.deepEqual(copy.save(),before)
  }finally{w.dispose();copy.dispose()}
})

test('the free ball can miss the hand against a real obstacle or off the edge of a support',()=>{
  for(const ledge of [false,true]){
    const w=player(ledge?track([],3.1):track([slab('track.wall',[.45,.875,-1.5],[.17,1.75,.1])]))
    try{
      w.advance(32);command(w,run)
      if(ledge){w.advance(20);command(w,{type:'dribble',mode:'once'})}
      const loss=until(w,'grip.lost',140)
      assert.equal(loss.target,id)
      assert.equal(w.actor.held,null)
      assert.equal(w.physics.object(id).gravityScale(),1)
      if(ledge){
        assert.equal(loss.data?.reason,'unsupported')
        assert(w.physics.velocity(id)[1]<0)
      }else{
        assert(w.events.since(0,{type:'body.impact',subject:id,target:'track.wall'}).events.length)
        assert(w.position(id)[2]>-1.5,'The ball must not warp through the blocker')
      }
    }finally{w.dispose()}
  }
})

test('a continuous 22-tread ascent and descent uses the same ball before, over and after the stairs',()=>{
  const stairs=Array.from({length:22},(_,i)=>{
    const h=(11.5-Math.abs(10.5-i))*.17
    return slab('track.step'+i,[0,h/2,-3.5-i*.68],[4,h,.68])
  })
  const def=track(stairs)
  for(const sprint of [false,true]){
    const w=player(def)
    try{
      w.advance(32);command(w,{...run,sprint})
      let peak=0,before=0,after=0
      for(let i=0;i<995&&w.actor.p[2]>-23;i++){
        for(const e of w.step())if(e.type==='dribble.caught'){
          if(w.actor.p[2]>-3)before++
          if(w.actor.p[2]<-18.2)after++
        }
        peak=Math.max(peak,w.actor.p[1])
        assert.equal(w.actor.held,id)
      }
      assert(before&&after,'The player should resume naturally on the lower landing')
      assert(peak>1.82&&w.actor.p[1]<.06&&w.actor.p[2]<-22)
    }finally{w.dispose()}
  }
})

test('a running about-face after pickup plants first, then dribbles without stranding the ball',()=>{
  for(const sign of [-1,1]){
    const w=player()
    try{
      w.advance(58)
      command(w,{type:'look',yaw:sign*3.07,pitch:-.06})
      command(w,run)
      w.advance(290)
      assert.equal(w.actor.held,id)
      assert.equal(count(w,'grip.lost'),0)
      assert.ok(count(w,'dribble.caught')>=3)
      assert.ok(w.actor.p[2]>11)
    }finally{w.dispose()}
  }
})
