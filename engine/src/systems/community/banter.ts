// SPDX-License-Identifier: MIT
import {residentPoint} from './stature'
import type {CallCue} from '../../content/schema'
import type {Fact} from '../../kernel/events'
import {delta,dist,dot,forward,right} from '../../kernel/math'
import {HZ} from '../../kernel/protocol'
import type {World} from '../../kernel/world'
import {lowered} from './motion'
import type {Emit,PlayerSlot,SoftMatch} from './state'

const cues=new Set(['scrimmage.tagged','scrimmage.reloading','toy.reloading','resident.footstep','resident.intent'])

// No radio. Both the listener and a teammate addressed by name have to be
// within ordinary speaking distance. Capsule motion follows the same clock.
function ear(w:World,id:string){
  return id==='player'?w.eye:residentPoint(w,id,w.position(id),1.52-lowered(w.state.social!.people[id]))
}
function near(w:World,a:string,b:string,range:number){
  const from=ear(w,a),to=ear(w,b)
  return dist(from,to)<range&&!w.physics.cast(from,to,.025,[],true)
}
function crossing(w:World,who:string){
  const a=w.actor,m=w.state.social!.people[who],offset=delta(m.p,a.p)
  const axis=right(a.yaw),x=dot(offset,axis),vx=dot(m.v,axis),z=dot(offset,forward(a.yaw))
  return z>.55&&z<3.8&&x*vx<0&&Math.abs(vx)>1.05&&Math.abs(x/vx)<.68
}

// Only the latest remark is state. Replaying a frame or restoring a save
// can't change the choice, reopen the cooldown or queue an obsolete line.
export function callout(w:World,b:SoftMatch,events:readonly Fact[],emit:Emit):void{
  const t=w.state.tick,s=w.state.social,previous=b.call,elapsed=t-(previous?.tick??b.start)
  if(!s||s.reply||b.away!==undefined||b.end-t<2*HZ||
    elapsed<(previous?5.6:3)*HZ||!events.some(f=>cues.has(f.type)))return
  const player=b.slots[0],lookup=(key?:string)=>b.slots.find(slot=>slot.id===key)
  const home=(v:PlayerSlot)=>v.team===player.team
  const available=(v:PlayerSlot)=>v.reload===undefined&&v.invulnerable<=t
  const nickname=(v:PlayerSlot)=>{
    const name=w.defs.get(v.id)?.name
    return name&&name.length<=6?name:'搭档'
  }
  const people=s.people
  const [ours,theirs]=b.score
  const match=w.society.games.get(b.id)?.scrimmage
  if(!match||Math.max(ours,theirs)>=match.points)return
  let chosen:{who:string;line:string;rank:number;parent:number;cue:CallCue}|undefined
  function say(f:Fact,v:PlayerSlot,priority:number,cue:CallCue,to?:PlayerSlot){
    const ally=home(v),who=v.id
    // Direct help can interrupt the longer quiet interval for asides.
    // Two enemy voices never take successive turns over the player's team.
    if(v.role!=='bot'||(!ally&&(!previous||elapsed<8*HZ||lookup(previous.who)?.team===v.team))||
      priority<8&&elapsed<(previous?6.8:3.8)*HZ||
      f.type==='toy.reloading'&&previous?.who===who&&elapsed<7*HZ)return
    const lines=w.defs.get(who)?.resident?.calls?.[cue]??match?.calls?.[cue]
    if(!lines?.length)return
    const rank=priority+(previous?.who===who?0:.36)-dist(w.actor.p,people[who].p)*.04
    if(chosen&&chosen.rank>=rank||!near(w,who,'player',ally?8.8:5.6))return
    const seed=Math.floor(t/HZ)+v.throws+ours+2*theirs
    const prefix=to?nickname(to)+'，':''
    const index=seed%lines.length
    for(let i=0;i<lines.length;i++){
      const line=prefix+lines[(index+i)%lines.length]
      if(line===previous?.line)continue
      chosen={who,line,rank,parent:f.id,cue}
      break
    }
  }
  function partner(v:PlayerSlot){
    return b.slots.find(o=>o!==v&&o.role==='bot'&&o.team===v.team&&available(o)&&near(w,v.id,o.id,7))
  }
  for(const f of events){
    if(f.tick!==t||f.id<=b.cause)continue
    if(f.type==='scrimmage.tagged'){
      const by=lookup(f.subject),hit=lookup(f.target)
      if(!by||!hit||by.team===hit.team||hit.tag!==t)continue
      // The score is public. Don't call an enemy position or turn a
      // simultaneous trade into a false lead change.
      const swing=f.data?.jade===ours&&f.data.amber===theirs&&
        !events.some(row=>row!==f&&row.type===f.type)
      for(const v of b.slots){
        if(v.role!=='bot')continue
        if(!home(v)){
          if(v!==by)continue
          const pal=partner(v)
          if(pal)say(f,v,5,'enemyPoint',pal)
        }else if(by===player){
          if(swing&&ours===theirs)say(f,v,11,'playerTie')
          else if(swing&&ours===theirs+1&&theirs)say(f,v,11,'playerLead')
          else if(v.tag!==undefined&&t-v.tag<2.8*HZ)say(f,v,10,'payback')
          else say(f,v,10,'praise')
        }else if(hit===player&&available(v)){
          say(f,v,9,swing&&theirs===ours+1?'oneBehind':'comfort')
        }else if(by===v){
          if(swing&&ours===theirs)say(f,v,6,'selfTie')
          else if(swing&&ours===theirs+1&&theirs)say(f,v,6,'selfLead')
          else if(by.tags===1)say(f,v,5,'firstPoint')
        }else if(home(by)&&available(v)&&near(w,v.id,by.id,7)){
          if(swing&&ours===theirs+1&&theirs)say(f,v,7,'palLead',by)
          else if(swing&&ours===theirs)say(f,v,7,'palTie',by)
          else say(f,v,7,by.tags>1?'palAgain':'palFirst',by)
        }else if(hit===v){
          say(f,v,4,'tagged')
        }
      }
      continue
    }
    if(f.type==='toy.reloading'&&f.subject==='player'&&f.target&&
      (f.target===w.actor.held||f.target===w.actor.device?.offhand?.id)){
      for(const v of b.slots)if(home(v)&&v.role==='bot'&&available(v)&&dist(people[v.id].p,w.actor.p)<6.2)
        say(f,v,10,'playerReload')
      continue
    }
    if(f.type!=='scrimmage.reloading'&&f.type!=='resident.intent'&&f.type!=='resident.footstep')continue
    const v=lookup(f.subject)
    if(!v||v.role!=='bot'||v.invulnerable>t)continue
    if(f.type==='scrimmage.reloading'&&v.reload===t){
      const pal=partner(v)
      if(pal)say(f,v,home(v)?8:3,'allyReload',pal)
      else if(home(v))say(f,v,8,'reload')
    }else if(home(v)&&available(v)){
      const m=people[v.id]
      if(f.type==='resident.footstep'&&crossing(w,v.id))say(f,v,8,'crossing')
      if(f.type!=='resident.intent')continue
      if(f.data?.reason==='make-room'&&dist(m.p,w.actor.p)<1.2)say(f,v,8,'yield')
      if(f.data?.reason==='break-sight'&&m.retreat&&dot(m.v,delta(w.actor.p,m.p))>0)
        say(f,v,5,'retreat')
    }
  }
  if(!chosen)return
  const {who,line,parent,cue}=chosen
  const cause=emit('scrimmage.call',who,b.id,{line,cue},parent).id
  b.call={who,tick:t,line,cause}
}
