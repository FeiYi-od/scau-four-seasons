// SPDX-License-Identifier: MIT
// Observe a live round after World.step. No solver hooks, warps or synthetic
// launches. Keep references to the last slots so the winning hit is counted.
import assert from 'node:assert/strict'
import {capacity} from '../../src/content/loads'
import type {Entity} from '../../src/content/schema'
import type {Fact} from '../../src/kernel/events'
import {plane} from '../../src/kernel/math'
import {HZ} from '../../src/kernel/protocol'
import type {World} from '../../src/kernel/world'
import {atHeight,lowered} from '../../src/systems/community/motion'
import type {SoftMatch} from '../../src/systems/community/state'
import {crouchDepth} from '../../src/systems/stance'

export function trackRound(w:World,b:SoftMatch,playerKit:Entity){
  const sampleEvery=Math.round(HZ/10),stallThreshold=Math.ceil(.75*HZ)
  const actors=b.slots.map(slot=>{
    const {id,team}=slot,player=slot.role==='player',kit=player?playerKit:w.society.kit(id)!
    const row={id,team,name:player?'玩家':w.defs.get(id)?.name,kit:player?kit.id:w.defs.get(kit.id)?.resident?.kit,
      stance:kit.grip?.handling?.stance==='long'?'long':'compact',capacity:capacity(kit),
      metres:0,movingTicks:0,steps:0,shots:0,reloadsStarted:0,reloads:0,jumps:0,tags:0,tagged:0,
      coverTicks:0,crouchedTicks:0,samples:0,screened:0,hidden:0,blockedTicks:0,stalls:0,longestHold:0,holdAt:0}
    const p=w.position(id)
    return {row,slot,player,previous:p,anchor:p,hold:0,reloading:false}
  })
  const byId=new Map(actors.map(a=>[a.row.id,a.row]))
  const hero=actors[0].row
  let ticks=0,finishedAt:number|undefined
  const exits=new Map<string,number>()
  function observe(batch:readonly Fact[],walking=false){
    if(finishedAt!==undefined){
      for(const a of actors)if(!a.player&&!exits.has(a.slot.id)&&!w.physics.object(a.slot.id).isEnabled())
        exits.set(a.slot.id,w.state.tick-finishedAt)
      return
    }
    ticks++
    let playerBlocked=false
    for(const f of batch){
      const r=f.type==='toy.launched'?hero:byId.get(f.subject)
      if(f.type==='scrimmage.finished')finishedAt=w.state.tick
      if(!r)continue
      switch(f.type){
        case 'actor.blocked':playerBlocked=true;break
        case 'resident.footstep':case 'actor.footstep':r.steps++;break
        case 'scrimmage.launched':case 'toy.launched':r.shots++;break
        case 'scrimmage.reloading':case 'toy.reloading':r.reloadsStarted++;break
        case 'toy.reloaded':r.reloads++;break
        case 'resident.jumped':case 'actor.jumped':r.jumps++;break
        case 'scrimmage.tagged':r.tags++;byId.get(f.target!)!.tagged++;break
      }
    }
    for(const a of actors){
      const {player,row,slot}=a,id=slot.id,m=w.state.social!.people[id]
      const at=w.position(id),step=plane(at,a.previous)
      a.previous=at
      row.metres+=step
      if(step*HZ>.12)row.movingTicks++
      if(!player&&m.intent==='cover')row.coverTicks++
      if((player?crouchDepth(w.actor):m.crouch??0)>.5)row.crouchedTicks++
      if(a.reloading&&slot.reload===undefined&&!slot.spent)row.reloads++
      a.reloading=slot.reload!==undefined
      // Count sustained lack of progress while trying to travel, not a
      // planted aim, an intentional pause, a tag reaction or a stationary hero.
      const going=player?walking:m.intent!=='play'&&m.intent!=='recover'&&
        (slot.path.length>0||!!m.retreat||m.reason==='make-room')
      if(!going||plane(a.anchor,at)>.18){a.anchor=at;a.hold=0}
      else{
        if(player?playerBlocked:slot.blocked>0)row.blockedTicks++
        if(++a.hold===stallThreshold)row.stalls++
        if(a.hold>row.longestHold){row.longestHold=a.hold;row.holdAt=w.state.tick-a.hold+1}
      }
      if(ticks%sampleEvery||finishedAt!==undefined)continue
      // 10 Hz physical occlusion, independent of intent, gaze and other
      // moving bodies. Screened means at least one opposing eye is blocked.
      const drop=player ? .43*crouchDepth(w.actor) : lowered(m)
      const chest=atHeight(at,1.14-drop)
      let blocked=0
      for(const other of actors){
        if(other.slot.team===slot.team)continue
        const key=other.slot.id,peer=w.state.social!.people[key]
        const eye=other.player?w.eye:atHeight(w.position(key),1.53-lowered(peer))
        if(w.physics.cast(eye,chest,.015,[],true))blocked++
      }
      row.samples++
      if(blocked)row.screened++
      if(blocked*2===actors.length)row.hidden++
    }
  }
  function report(){
    assert(finishedAt!==undefined,'no end event for the scrimmage')
    for(const {slot,row} of actors){
      assert.equal(row.tags,slot.tags,row.id+' tag ledger')
      assert.equal(row.shots,slot.throws,row.id+' launch ledger')
    }
    const remaining=actors.filter(a=>!a.player&&w.physics.object(a.slot.id).isEnabled()).map(({slot})=>{
      const travel=w.state.social?.transit?.members[slot.id]
      return {id:slot.id,at:w.position(slot.id),node:travel?.node,next:travel?.path[0],blocked:travel?.blocked}
    })
    return {start:b.start,ticks,score:b.score,reason:w.state.social?.result?.reason,
      exit:{elapsed:w.state.tick-finishedAt,hiddenAt:Object.fromEntries(exits),remaining},
      sampleEvery,stallThreshold,players:actors.map(({row})=>({...row,metres:+row.metres.toFixed(3)}))}
  }
  return {observe,report}
}
