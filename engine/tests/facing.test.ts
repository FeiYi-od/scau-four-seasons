// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import {Playback} from '../src/kernel/replay'
import {dist,plane,wave} from '../src/kernel/math'
import {actorSample} from '../src/systems/actor'
import {validFacing} from '../src/systems/facing'
import type {Cmd} from '../src/kernel/protocol'
import type {Pack} from '../src/content/schema'

await ready()
const room:Pack={schema:1,id:'studio',map:'studio',spawn:'studio.entry',title:'角色试验台',entities:[
  {id:'studio.floor',name:'地面',p:[0,-.1,0],body:{mode:'fixed',shape:'box',size:[34,.2,34]}},
  {id:'studio.entry',name:'正面',p:[0,0,-1.22],anchor:{target:[0,1.6,0]}},
  {id:'studio.seat',name:'坐凳',p:[0,.23,0],body:{mode:'fixed',shape:'box',size:[1.7,.46,.46]},
    seat:{slots:[{id:'centre',at:[0,.23,0],height:.46,depth:.46}]}}
]}
const lab=compile([{file:'studio',data:room}],'studio')
const campus=compile(loadSources('campus'),'campus')
const deg=Math.PI/180
const close=(a:number,b:number,eps=1e-6)=>assert.ok(Math.abs(wave(a-b))<eps,JSON.stringify([a,b,eps]))
const look=(yaw:number,pitch=0):Cmd=>({type:'look',yaw,pitch})
function run(w:World,c:Cmd,t=1){
  const events=w.run(c,'agent')
  const error=events.find(e=>e.type==='command.rejected')
  assert(!error,JSON.stringify(error))
  if(t>1)w.advance(t-1)
}
function record(w:World,t:number){
  const frames=[]
  for(let i=0;i<t;i++){
    const prev=actorSample(w.state)
    w.step()
    const s=actorSample(w.state)
    assert.ok(validFacing(w.actor.facing!))
    assert.ok(Math.abs(wave(s.bodyYaw-prev.bodyYaw))<5*deg,'snapped')
    assert.ok(s.pivotWeight>=0&&s.pivotWeight<=1)
    frames.push(s)
  }
  return frames
}
test('facing / gaze crosses ±π in both directions while planted feet and the support stay still',()=>{
  const w=new World(lab)
  try{
    w.advance(22)
    const yaw=w.actor.yaw,foot=w.actor.p
    for(const delta of [25,-34,46,-15,0]){
      run(w,look(yaw+delta*deg,-.2),96)
      const s=actorSample(w.state)
      close(s.looking,delta*deg);close(s.bodyYaw,yaw);close(s.pitch,-.2)
      assert.equal(s.turnPhase,0);assert.equal(s.turnRate,0);assert.equal(s.pivotWeight,0)
      assert.ok(dist(foot,w.actor.p)<.004)
    }
    run(w,look(yaw+65*deg),4)
    run(w,look(yaw),40)
    assert.equal(w.actor.facing?.steps,0)
    assert.equal(w.events.since(0,{type:'actor.turned'}).events.length,0)
  }finally{w.dispose()}
})

test('facing / a quarter turn uses one planted step and a half turn distributes weight across three',()=>{
  for(const [angle,count] of [[90,1],[-90,1],[180,3],[-179,3]]){
    const w=new World(lab)
    try{
      w.advance(22)
      const yaw=w.actor.yaw
      run(w,look(yaw+angle*deg))
      const frames=record(w,150),end=frames.at(-1)!
      const events=w.events.since(0,{type:'actor.turned'}).events
      assert.equal(events.length,count)
      assert.equal(end.turnPhase,Math.PI*count);assert.equal(end.pivotWeight,0)
      assert.ok(Math.abs(end.looking)<=22.01*deg)
      assert.ok(frames.some(f=>f.pivotWeight===1&&Math.abs(f.turnRate)>1))
      assert.ok(frames.every((f,i)=>!i||f.turnPhase>=frames[i-1].turnPhase))
      for(const e of events)assert.ok(Math.abs(Number(e.data?.angle))<68.01*deg)
      close(end.bodyYaw+end.looking,yaw+angle*deg)
    }finally{w.dispose()}
  }
})
test('facing / reversal midway, save, validation and replay agree on the active foot and root heading',()=>{
  const w=new World(lab),copy=new World(lab),play=new World(lab)
  try{
    w.advance(24)
    const yaw=w.actor.yaw
    run(w,look(yaw+90*deg),15)
    const mid=w.save()
    assert.ok(mid.state.actor.facing?.pivot)
    copy.load(mid)
    const invalid=structuredClone(mid)
    invalid.state.actor.facing!.pivot!.duration=0
    assert.throws(()=>copy.load(invalid),/invalid-facing/)
    assert.deepEqual(copy.actor.facing,w.actor.facing)
    for(const q of [w,copy])run(q,look(yaw-82*deg))
    const a=record(w,170),b=record(copy,170)
    assert.deepEqual(a.map(f=>[f.bodyYaw,f.pivotWeight]),b.map(f=>[f.bodyYaw,f.pivotWeight]))
    assert.ok(a.some(f=>f.turnRate>0)&&a.some(f=>f.turnRate<0))
    const playback=new Playback(play,w.recording)
    while(playback.remaining)playback.advance(Math.min(7,playback.remaining))
    assert.deepEqual(play.actor.facing,w.actor.facing)
    assert.ok(Math.abs(a.at(-1)!.looking)<.42)
  }finally{w.dispose();copy.dispose();play.dispose()}
})

test('facing / sit begins from hips, seated free look never turns the seat, locomotion eases the body',()=>{
  const w=new World(lab)
  try{
    w.advance(22)
    const yaw=w.actor.yaw
    run(w,look(yaw+.64),15)
    run(w,{type:'sit',id:'studio.seat.centre'})
    const t=w.actor.transition!
    close(t.initialBody!,yaw);close(t.initialYaw,yaw+.64)
    close(actorSample(w.state).bodyYaw,yaw,.03)
    w.advance(t.duration)
    const dock=w.actor.p
    run(w,look(.91),90)
    close(actorSample(w.state).bodyYaw,0);close(actorSample(w.state).looking,.91)
    assert.equal(plane(dock,w.actor.p),0)
    run(w,{type:'stand'},120)
    const start=actorSample(w.state).bodyYaw
    run(w,look(start-.65))
    run(w,{type:'move',forward:1,right:0})
    close(actorSample(w.state).bodyYaw,start,.10)
    const samples=record(w,55)
    close(samples.at(-1)!.looking,0,.005)
    assert.ok(samples.every(f=>!f.pivotWeight))
  }finally{w.dispose()}
})

test('facing / mounted look leaves steering and tyres alone, a glance does not throw a held ball',()=>{
  const w=new World(campus)
  try{
    w.advance(24)
    const id='fleet.blue'
    run(w,{type:'summon',id})
    run(w,{type:'ride',id},300)
    assert.equal(w.actor.riding,id)
    const yaw=w.state.vehicles[id].yaw,p=w.position(id)
    for(const a of [-.8,.85]){
      run(w,look(yaw+a),64)
      close(actorSample(w.state).bodyYaw,yaw);close(actorSample(w.state).looking,a)
      assert.equal(w.state.vehicles[id].speed,0)
      assert.ok(plane(p,w.position(id))<.01)
    }
    run(w,{type:'dismount'},230)
    run(w,{type:'travel',id:'arena.point.court'},40)
    run(w,{type:'action',id:'sport.sprint'},50)
    const ball=w.actor.held!,before=w.position(ball),initial=w.actor.yaw
    assert.ok(ball)
    run(w,look(initial+32*deg,w.actor.pitch),48)
    assert.equal(w.actor.held,ball)
    close(actorSample(w.state).bodyYaw,initial)
    assert.ok(plane(before,w.position(ball))<.15)
  }finally{w.dispose()}
})
