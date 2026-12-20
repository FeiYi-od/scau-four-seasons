// SPDX-License-Identifier: MIT
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Scene} from 'three'
import {enterWorld} from '../src/app/entry'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {look,plane,wave} from '../src/kernel/math'
import {ready} from '../src/kernel/physics'
import {DT,HZ} from '../src/kernel/protocol'
import {World} from '../src/kernel/world'
import {referee} from '../src/systems/community/referee'
import {start} from '../src/systems/community/game'
import type {Emit} from '../src/systems/community/state'
import {createAvatar} from '../src/view/avatar'
import {Neighbours} from '../src/view/community'

await ready()
const campus=compile(loadSources('campus'),'campus')

test('referee / shots behind the actual pillars cannot steer his gaze; a sound is only a fixed bearing',t=>{
  const w=new World(campus)
  t.after(()=>w.dispose())
  enterWorld(w,'dorm')
  const game=w.society.games.get('town.round')!,g=game.scrimmage
  const social=w.state.social!,m=social.people[g.host]
  const emit:Emit=(type,subject,target,data,cause)=>w.events.emit({type,subject,target,data,cause,tick:w.state.tick,origin:'system'})
  m.p=[...g.guide.at(-1)!]
  for(const p of g.nodes)w.physics.ensure(p)
  w.physics.step(()=>{})
  start(w,game,emit('activity.started',game.id).id,emit)
  const b=social.match!,wall=g.nodes.filter(p=>plane(m.p,p)>3&&plane(m.p,p)<18&&
    w.physics.cast([m.p[0],m.p[1]+1.53,m.p[2]],[p[0],p[1]+1.36,p[2]],.015,
      [g.host,'player',...g.roster]))
  assert(wall.length>=2)
  const away=wall[0],other=wall.find(p=>Math.abs(wave(look(m.p,p)-look(m.p,away)))>.4)!
  assert(other)
  w.actor.p=[...away]
  for(const id of g.roster)social.people[id].p=[...away]
  const baseline=structuredClone(m)
  const sample=(moving:boolean,sound=false)=>{
    const host=structuredClone(baseline),history:number[]=[]
    host.yaw=look(host.p,away)
    if(sound)host.heard={tick:10,cause:b.cause,at:[host.p[0]+2,host.p[1],host.p[2]-2]}
    for(let n=1;n<=85;n++){
      w.state.tick=n
      social.people[g.roster[0]].p=[...(moving&&n>8?other:away)]
      b.slots[1].fire=n>12?12:undefined
      referee(w,g,b,host,emit)
      history.push(host.yaw,host.headYaw!)
    }
    assert.deepEqual(host.p,baseline.p)
    return history
  }
  assert.deepEqual(sample(false),sample(true))
  assert.deepEqual(sample(false,true),sample(true,true))
  assert.notDeepEqual(sample(true),sample(true,true))

  // A fast reply arrives during the first arm's ascent. Finish pointing
  // to the initial side before changing hands, with no extra greeting.
  const order:string[]=[]
  for(let n=100;n<400;n++){
    w.state.tick=n
    if(n===110)b.marker={at:n,target:g.roster[2],out:false}
    if(n===132)b.marker={at:n,target:g.roster[0],out:false}
    referee(w,g,b,m,emit)
    if(m.reason!==order.at(-1))order.push(m.reason)
    assert(Math.abs(m.headYaw!)<.8)
  }
  assert.deepEqual(order,['officiating','point-jade','point-amber','officiating'])
  assert.equal(m.wave,undefined)
})

test('referee / the live score cues one arm, survives restore, then settles without a second invitation',t=>{
  const w=new World(campus),scene=new Scene()
  const avatar=createAvatar(Uint8Array.from(gunzipSync(readFileSync('public/models/player.bin.gz'))).buffer)
  const view=new Neighbours(w,scene,avatar,false)
  t.after(()=>{view.dispose();avatar.dispose();w.dispose()})
  enterWorld(w,'dorm')
  w.advance(30);w.run({type:'use'});w.step();w.run({type:'use'});w.advance(338)
  const social=()=>w.state.social!,g=w.society.games.get('town.round')!.scrimmage
  const official=()=>social().people[g.host]
  for(let i=0;i<140;i++){
    const goal=w.society.objective()!
    if(goal.phase==='signal')break
    w.run({type:'look',yaw:look(w.actor.p,goal.target),pitch:.12})
    w.run({type:'move',forward:goal.phase==='cover'?.48:.73,right:0})
    w.advance(7)
  }
  w.run({type:'move',forward:0,right:0});w.advance(21)
  assert.equal(w.society.objective()?.phase,'signal')
  w.run({type:'use'})
  for(let i=0;i<16*HZ&&!social().match;i++)w.step()
  assert(social().match)
  const home=[...official().p],heading=official().yaw
  let change=0
  for(let i=0;i<24*HZ&&!social().match?.marker;i++){
    w.step()
    change=Math.max(change,Math.abs(wave(official().yaw-heading)))
  }
  assert(change>.65)
  const b=social().match!,hit=b.marker!
  assert(hit)
  const jade=b.slots.find(slot=>slot.id===hit.target)!.team==='amber'
  const pose=()=>{
    view.update(w.state,DT)
    const host=scene.getObjectByName('participant:'+g.host)!
    const hand=(side:string)=>host.getObjectByName('hand'+side)!.position.y
    return [hand(jade?'R':'L'),hand(jade?'L':'R')]
  }
  w.advance(46)
  assert.equal(official().reason,jade?'point-jade':'point-amber')
  const raised=pose(),at=official().wave!
  assert(raised[0]>1.26&&raised[1]<1.02)
  const save=JSON.parse(JSON.stringify(w.save()))
  w.load(save)
  assert.equal(official().wave,at)
  assert.deepEqual(official().p,home)
  w.advance(15)
  assert(pose()[0]>1.26)
  w.advance(HZ)
  assert(official().wave===undefined&&official().reason==='officiating')
  assert(pose().every(v=>v<1.02))
  assert.deepEqual(official().p,home)
  assert.equal(w.events.since(0,{type:'scrimmage.tagged'}).events.length,0)
})
