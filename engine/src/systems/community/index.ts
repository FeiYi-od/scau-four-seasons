// SPDX-License-Identifier: MIT
import type {Entity} from '../../content/schema'
import {practiceKit} from '../../content/loads'
import type {World} from '../../kernel/world'
import type {Fact} from '../../kernel/events'
import {dist,dot,forward,plane,right,yawQ} from '../../kernel/math'
import {HZ} from '../../kernel/protocol'
import {openingStride,stride} from '../stride'
import {assemblyTicks,bench,cue,locate,objective,signal,walkIn} from './arrival'
import {answerAside} from './asides'
import {dismiss,invitation,line,picture,rematch,respond,socialDistance,speak} from './conversation'
import {exchange,interrupt,keepLoan} from './handoff'
import {Errands} from '../errands'
import {Stories} from '../story'
import {lineup,players} from './squads'
import {incoming,promise,returnToDuty} from './relief'
import {anticipateBound,feet,lift} from './bound'
import {callout} from './banter'
import {routine} from './habits'
import {beginLesson,finishLesson,lessons} from '../courtMentor/lesson'
import {cue as courtCue} from '../courtMentor/cue'
import {hear,lookAtPlayer,project,projectHeight} from './motion'
import {referee} from './referee'
import {arrive,depart,done,finish,play,registerContact,start} from './game'
import {isResident,spawnSocial,type Emit,type Person,type Resident,type MatchDefinition,type Social} from './state'
import {spent} from './impact'

export class Community{
  readonly rows:Resident[]
  readonly kits=new Map<string,Entity>()
  readonly games=new Map<string,MatchDefinition>()
  readonly neighbours:Resident[]
  readonly mentors:Resident[]
  readonly errands:Errands
  readonly stories:Stories
  constructor(private w:World,private emit:Emit){
    this.errands=new Errands(w,emit)
    this.stories=new Stories(w,emit)
    this.rows=w.def.entities.filter(isResident)
    this.neighbours=this.rows.filter(e=>!e.resident.kit)
    this.mentors=this.neighbours.filter(e=>e.resident.courtMentor)
    for(const a of w.def.actions)if(a.scrimmage)this.games.set(a.id,a as MatchDefinition)
    if(!this.rows.length)return
    const people=spawnSocial(this.rows)
    w.state.social=people
    for(const e of this.rows){
      const kit=practiceKit(e,w.defs.get(e.resident.kit??''))
      if(kit){this.kits.set(e.id,kit);bench(w,people,e.id,false)}
    }
  }
  /** A step belongs to a successful ground displacement. Use the same
   * contact phase for the rig, sound and observers. No render clock. */
  footfall(id:string,m:Person,ground:string){
    const speed=Math.hypot(m.v[0],m.v[2])
    if(speed<.075)return
    const next=stride(m.stride??openingStride(m.v,m.yaw),speed,m.v,m.yaw,m.crouch)
    m.stride=next.phase
    if(!next.foot||lift(m,this.w.state.tick)>0)return
    const w=this.w
    this.emit('resident.footstep',id,ground,{at:[...m.p],surface:w.surfaceAt(ground,m.p),foot:next.foot,speed,
      longitudinal:dot(forward(m.yaw),m.v),lateral:dot(right(m.yaw),m.v)})
  }
  /** The registry is permanent. Only the current round borrows a kit. */
  kit(id:string,s=this.w.state.social){
    const r=s?.match?.relief
    return id===r?.out?undefined:this.kits.get(id===r?.in?r.out:id)
  }
  relief(game:MatchDefinition,extra=false){
    const w=this.w,s=w.state.social,r=s?.result
    if(!s||!r?.cause||r.relief||!rematch(w,game))return
    const chapter=promise(w,s,game.id)
    if(chapter?.receipt&&chapter.finished!<=r.at)return incoming(game.scrimmage,extra,chapter.receipt)
  }
  active(id:string,s=this.w.state.social){
    if(!this.kits.has(id))return true
    if(s?.transit)return !!s.transit.members[id]?.active
    if(s?.match)return s.match.relief?.out===id||s.match.slots.some(v=>v.id===id)
    const q=s?.intro,g=q&&this.games.get(q.id)?.scrimmage
    return !!g&&q.spawned!==undefined&&players(g,q.extra).includes(id)
  }
  objective(){
    const q=this.w.state.social?.intro
    return q&&objective(this.w,this.games.get(q.id)!.scrimmage,q)
  }
  signal(){
    const q=this.w.state.social?.intro
    if(q)return signal(this.w,this.games.get(q.id)!.scrimmage,q,this.emit)
    return 'nothing-in-reach'
  }
  inspect(){
    const s=this.w.state.social
    if(!s)return {people:[]}
    return structuredClone({tick:this.w.state.tick,reply:line(this.w,s),intro:s.intro,objective:this.objective(),
      transit:s.transit,match:s.match,result:s.result,loan:s.loan,
      errands:this.errands.inspect(),stories:this.stories.inspect(),contacts:s.contacts??[],
      coaching:s.coaching&&{...s.coaching,cue:courtCue(this.w,s.coaching.host)},
      // Keep p as the supporting foothold used by existing route tools.
      // feet follows the raised physics capsule, including between saves.
      people:this.rows.map(e=>({id:e.id,name:e.name,active:this.active(e.id),...s.people[e.id],
        feet:feet(s.people[e.id],this.w.state.tick),definition:e.resident}))})
  }
  get coaching(){
    const s=this.w.state.social,l=s?.coaching
    if(!l)return
    const line=courtCue(this.w,l.host).line
    if(line)return {speaker:this.w.defs.get(l.host)!.name,label:line,target:this.w.position(l.host),
      action:undefined,phase:'lesson' as const}
  }
  get dialogue(){const s=this.w.state.social;return s&&line(this.w,s)}
  touch(){
    const w=this.w,s=w.state.social
    if(!s||s.match||s.intro)return
    if(s.reply?.kind==='offer'||s.reply?.story||s.reply?.aside?.step==='reply')return s.reply.id
    const target=this.errands.target()??this.errands.greeting()
    if(target)return target.id
    if(!w.actor.held)return lookAtPlayer(w,s.people)
  }
  talk(id:string,invoke:(id:string)=>string|undefined,choice?:string){
    const w=this.w,s=w.state.social
    if(!s||s.match||s.intro)return 'nothing-in-reach'
    const e=w.defs.get(id)
    if(!e||!isResident(e)||e.resident.kit||s.people[id].impact)return 'nothing-in-reach'
    if(s.reply?.story)return this.stories.respond(id,choice)
    const turn=s.reply?.aside
    if(turn&&(turn.step==='reply'||choice&&turn.step==='open')){
      if(s.reply!.id!==id)return 'unknown-choice'
      if(!lookAtPlayer(w,s.people,id))return 'nothing-in-reach'
      return answerAside(w,e,s.reply!,choice,this.emit)
    }
    const again=e.resident.offer&&this.games.get(e.resident.offer)
    if(choice){
      if(choice==='chat'&&again&&s.reply?.id===id){
        const scene=this.stories.topic(again.id)
        if(scene?.question)return invoke(scene.id)
      }
      if(choice!=='extra'||!again||!again.scrimmage.extra||s.reply?.id!==id||
        s.reply.kind!=='offer'||!s.reply.page)return 'unknown-choice'
      if(s.reply.page==='again'?!rematch(w,again):!invitation(w,e,true))return 'nothing-in-reach'
      return this.meet(again,()=> 'nothing-in-reach',true)
    }
    if(s.reply?.id===id&&s.reply.page==='again'&&again&&rematch(w,again))return invoke(again.id)
    if(!lookAtPlayer(w,s.people,id)&&!invitation(w,e,true))return 'nothing-in-reach'
    if(s.reply?.id===id&&s.reply.kind==='offer'&&e.resident.offer)return invoke(e.resident.offer)
    if(this.stories.pending(id)&&this.errands.target()?.id!==id&&this.stories.interact(id))return
    if(this.errands.interact(e)||this.stories.interact(id))return
    if(e.resident.courtMentor&&beginLesson(w,e,this.emit,'asked'))return
    speak(w,e,this.emit)
  }
  meet(game:MatchDefinition,travel:(id:string)=>string|undefined,extra=false){
    const w=this.w,s=w.state.social!,e=w.defs.get(game.scrimmage.host) as Resident
    if(s.match)return 'already-playing'
    if(s.reply?.kind==='offer'&&s.reply.id===e.id&&
      (s.reply.page==='again'?rematch(w,game):invitation(w,e,true))){
      if(w.state.challenge||!w.actor.grounded)return 'actor-busy'
      if(game.item&&w.physics.stored.has(game.item))return 'in-device'
      if(!s.reply.page){respond(w,game,'brief',this.emit);return}
      cue(w,game,this.emit,extra)
      return
    }
    if(!invitation(w,e)){
      const error=travel(game.scrimmage.meet)
      if(error)return error
    }
    if(invitation(w,e))speak(w,e,this.emit,true)
    else delete s.people[e.id].declined
  }
  decline(){dismiss(this.w,this.emit)}
  before(supply:(id:string)=>string|undefined,receive:(id:string)=>string|undefined,release:()=>void){
    const w=this.w,s=w.state.social
    if(!s)return
    const t=w.state.tick,q=s.intro,b=s.match
    if(s.transit?.mode==='out'&&q?.signal===undefined&&!(q&&this.games.get(q.id)?.scrimmage.entrance))
      depart(w,this.games.get(s.transit.id)!,this.emit)
    const receiving=this.errands.exchange?.person
    if(receiving)this.errands.before(release)
    for(const e of this.neighbours){
      const id=e.id,m=s.people[id]
      if(m.impact){
        const r=m.impact
        if(!spent(r,t)){project(w,id,m);continue}
        if(r.response==='fall')this.emit('ragdoll.recovered',id,undefined,{duration:(t-r.at)/HZ},r.cause)
        delete m.impact
        projectHeight(w,id,m)
        project(w,id,m)
      }
      if(id===receiving){project(w,id,m);continue}
      if(q?.host===id)continue
      if(m.homeward&&returnToDuty(w,this.games.get(e.resident.offer!)!.scrimmage,m,this.emit))continue
      if(b&&id===this.games.get(b.id)!.scrimmage.host){
        const g=this.games.get(b.id)!.scrimmage
        if(b.relief){
          const ref=b.relief.out,officer=s.people[ref]
          referee(w,g,b,officer,this.emit)
          project(w,ref,officer)
          continue
        }
        referee(w,g,b,m,this.emit)
      }else if(!this.stories.step(e,m))routine(w,this.stories.post(e),m,this.emit,receive,s.coaching)
      if(plane(w.actor.p,m.p)<55||m.lace)project(w,id,m)
    }
    if(s.loan)keepLoan(w,s.loan)
    if(q){
      const game=this.games.get(q.id)!
      const failure=q.handoff?exchange(w,game,q,supply,this.emit):walkIn(w,game,q,this.emit)
      if(failure){this.clear('cancelled',q.cause,failure);return}
      // A teammate is already on the way during the exchange. Keep the two
      // approaches moving when the scoreboard takes over from the greeting.
      const staged=game.scrimmage.entrance&&(q.spawned===undefined||q.partner)
      if((staged||q.signal!==undefined&&q.spawned===undefined)&&arrive(w,game,q,this.emit)&&
        q.signal!==undefined&&q.spawned===undefined){
        if(q.relief)this.stories.dirty=true
        q.spawned=t
        q.assemblyCause=this.emit('scrimmage.assembled',q.id,'player',
          {members:lineup(game.scrimmage,q.extra,q.relief),at:[...w.actor.p]},q.signalCause).id
      }
      if(q.spawned!==undefined&&t-q.spawned>=assemblyTicks){
        const error=supply(game.item!)
        // A toy would overlap the column. Keep the team and the player's
        // camera intact. The next valid hand pose starts the round once.
        if(error==='no-clearance'&&q.assemblyCause!==undefined)return
        if(error){this.clear('cancelled',q.signalCause??q.cause,error);return}
        const cause=this.emit('activity.started',game.id,'player',undefined,q.assemblyCause??q.cause).id
        w.state.challenge={id:game.id,start:t,count:0,stage:0,cause}
        start(w,game,cause,this.emit)
      }
    }else if(b){
      const game=this.games.get(b.id)!
      for(const [i,slot] of b.slots.entries())if(slot.role==='bot'){
        anticipateBound(w,b,slot,i,this.emit)
        play(w,game,b,slot,i,this.kit(slot.id)!,this.emit)
      }
      for(const [id,shot] of Object.entries(b.shots))if(t-shot.at>HZ*1.54)delete b.shots[id]
    }
  }
  contact(i:string,j:string,speed:number){
    const b=this.w.state.social?.match
    if(!b)return
    if(b.shots[i])registerContact(this.w,b,i,j,speed,this.emit)
    if(b.shots[j])registerContact(this.w,b,j,i,speed,this.emit)
  }
  observe(events:readonly Fact[]){
    const w=this.w,s=w.state.social
    if(!s)return
    const b=s.match,t=w.state.tick
    for(const f of events){
      // A round ceases to be a live shot the moment it is taken or
      // snapped into the magazine. Its old flight cannot score again.
      if(b&&f.type==='toy.reloaded'&&Array.isArray(f.data?.returned)){
        for(const id of f.data.returned)if(typeof id==='string')delete b.shots[id]
      }else if(b&&f.type==='grip.taken'&&f.target)delete b.shots[f.target]
      else if(f.type==='camera.captured')picture(w,this.neighbours,f,this.emit)
      else if(f.type==='grip.released'||f.type==='grip.lost'||f.type==='grip.thrown'){
        const item=f.type==='grip.thrown'?f.subject:f.target
        for(const e of this.neighbours)if(item&&item===e.resident.returnItem&&dist(w.actor.p,s.people[e.id].p)<12)
          s.people[e.id].approach={item,cause:f.id,until:t+12*HZ}
      }else if(f.type==='vehicle.bell'||f.type==='toy.launched'||f.type==='scrimmage.launched'){
        const bell=f.type==='vehicle.bell',shooter=f.type==='toy.launched'?'player':f.subject
        if(b&&f.type==='toy.launched'&&f.target&&f.id>b.cause){
          b.shots[f.target]={by:'player',at:t,cause:f.id,index:Number(f.data!.index)}
          b.slots[0].throws++;b.slots[0].fire=t
        }
        const point=w.position(shooter)
        const side=b?.slots.find(v=>v.id===shooter)?.team
        for(const e of this.rows){
          if(!this.active(e.id)||shooter===e.id||side&&side===b?.slots.find(v=>v.id===e.id)?.team)continue
          hear(w,e.id,s.people[e.id],point,f.id,bell?17:11)
        }
      }
    }
    if(s.intro)locate(w,this.games.get(s.intro.id)!.scrimmage,s.intro)
    socialDistance(w,this.neighbours,this.emit)
    lessons(w,this.mentors,events,this.emit)
    this.errands.observe(events)
    if(b)callout(w,b,events,this.emit)
    if(b)return done(w,this.games.get(b.id)!,b)
  }
  clear(reason:string,cause?:number,failure?:string){
    const w=this.w,s=w.state.social
    if(!s)return
    finishLesson(w,this.emit,reason)
    delete s.reply
    const key=s.match?.id??s.intro?.id
    if(s.match)finish(w,s.match,reason,this.emit,cause)
    if(s.intro){
      interrupt(w,s.intro)
      this.emit('scrimmage.interrupted',s.intro.id,'player',{reason:failure??reason},cause??s.intro.cause)
      delete s.intro
    }
    if(key){
      const game=this.games.get(key)!
      depart(w,game,this.emit)
      if(reason==='completed'&&rematch(w,game))respond(w,game,'again',this.emit)
    }
  }
  causes(){
    const s=this.w.state.social
    if(!s)return []
    const l=s.coaching
    return [...this.stories.causes(),...this.errands.causes(),l?.cause,l?.feedback,l?.assessment.flight?.throwId,l?.assessment.last?.throwId,s.reply?.cause,s.match?.cause,s.match?.call?.cause,s.result?.cause,s.intro?.cause,s.intro?.handoff?.cause,s.intro?.handoff?.receipt,s.loan?.cause,s.intro?.partner?.cause,s.intro?.signalCause,s.intro?.assemblyCause,
      ...Object.values(s.match?.shots??{}).map(v=>v.cause),
      ...Object.values(s.people).flatMap(m=>[m.heard?.cause,m.approach?.cause,m.handling?.cause,m.jump?.cause,m.lace?.cause,m.homeward,m.impact?.cause]),...(s.contacts?.map(v=>v.cause)??[])]
  }
  restore(next?:Social,tick=this.w.state.tick){
    if(!next)return
    const w=this.w,p=w.physics
    const donor=w.state.social?.loan??w.state.social?.intro?.handoff
    const receipt=this.errands.exchange
    if(receipt&&this.errands.holds(receipt.item))p.hold(receipt.item,false)
    if(donor&&donor.taken===undefined)p.hold(donor.item,false)
    for(const e of this.rows){
      const m=next.people[e.id],last=w.state.social?.people[e.id]?.handling
      if(last?.held)p.hold(last.item,false)
      const kit=this.kit(e.id,next)
      if(kit)p.loadRounds(kit,m.spent)
      if(this.kits.has(e.id))bench(w,next,e.id,this.active(e.id,next),tick)
      else{projectHeight(w,e.id,m,tick);p.warp(e.id,feet(m,tick),yawQ(m.yaw))}
    }
  }
}
