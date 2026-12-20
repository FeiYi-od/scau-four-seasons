// SPDX-License-Identifier: MIT
import {dist,look,plane,wave} from '../../kernel/math'
import type {Fact} from '../../kernel/events'
import {HZ} from '../../kernel/protocol'
import type {World} from '../../kernel/world'
import {speak} from '../community/conversation'
import {lookAtPlayer,notices} from '../community/motion'
import type {Emit,Resident} from '../community/state'
import {photograph} from './photograph'
import {holds,receive} from './receipt'
import {objective} from './plans'
import {remembers} from '../story/state'
import {notebook,parents,type Advice,type Job,type Offer,type Stage} from './state'

type Do=(id:string)=>string|undefined
type Help={travel:Do;take:Do;supply:Do}

/** Only consequences and current goals live in the simulation. Ordinary
 * campus activities, map changes and picking up other objects can interrupt
 * any job. There is no exclusive mission mode or second inventory. */
export class Errands{
  readonly offers=new Map<string,Offer>()
  readonly hosts=new Map<string,Offer>()
  dirty=false
  constructor(private w:World,private emit:Emit){
    for(const a of w.def.actions)if(a.errand){
      this.offers.set(a.id,a as Offer)
      this.hosts.set(a.errand.host,a as Offer)
    }
  }
  get book(){return this.w.state.social?.errands}
  get exchange(){return this.book?.exchange}
  holds(id:string){const x=this.exchange;return x?.item===id&&holds(x)?x.person:undefined}
  describe(id:string){
    const offer=this.offers.get(id),j=this.book?.jobs[id]
    if(!offer||!j)return
    return {...objective(this.w,offer,j),stage:j.stage,focus:this.book?.focus===id}
  }
  inspect(){
    const n=this.book
    if(n)return {focus:n.focus,route:n.route,exchange:n.exchange,note:n.note,
      jobs:Object.values(n.jobs).map(j=>({...j,next:this.describe(j.id)}))}
  }
  private say(j:Job,text:string,who?:string,parent=j.step){
    const n=this.book!,tick=this.w.state.tick
    const cause=this.emit('errand.cue',j.id,who??'player',{text},parent).id
    n.note={job:j.id,who,text,tick,cause}
    this.dirty=true
  }
  private change(j:Job,stage:Stage,carrier?:string,parent=j.cause){
    if(j.stage===stage&&j.carrier===carrier)return
    j.stage=stage
    if(carrier)j.carrier=carrier
    else delete j.carrier
    j.step=this.emit('errand.changed',j.id,'player',{stage,carrier},parent).id
    this.dirty=true
  }
  private guide(j:Job,explicit=false){
    const n=this.book!,w=this.w,owned=n.route?.job===j.id&&n.route.target===w.actor.destination
    if(n.focus!==j.id||j.stage==='done'||!explicit&&!owned)return
    if(!owned&&(w.state.mission!==j.id||w.actor.destination))return
    const next=this.describe(j.id)!
    if(n.route?.target===next.target&&owned)return
    const cause=w.errandNavigation(next.target,j.step)
    n.route={job:j.id,target:next.target,cause}
    this.dirty=true
  }
  private releaseRoute(j:Job){
    const n=this.book!
    if(n.route?.job!==j.id)return
    if(this.w.actor.destination===n.route.target)this.w.errandNavigation(null,j.step)
    delete n.route
  }
  // Old directions have no authority over a subsequent map selection.
  relinquish(){if(this.book?.route){delete this.book.route;this.dirty=true}}
  private next(j:Job){
    const n=this.book!
    this.releaseRoute(j)
    if(n.focus===j.id){
      const next=Object.values(n.jobs).filter(row=>row!==j&&row.stage!=='done').at(-1)
      if(next)n.focus=next.id
      else delete n.focus
    }
    this.dirty=true
  }
  cancel(){
    const n=this.book,j=n?.focus&&n.jobs[n.focus]
    if(!n||!j||j.stage==='done')return false
    if(n.exchange?.job===j.id)delete n.exchange
    this.emit('errand.cancelled',j.id,'player',{stage:j.stage},j.step)
    this.next(j)
    if(n.note?.job===j.id)delete n.note
    delete n.jobs[j.id]
    return true
  }
  private finish(j:Job,who:string,parent:number){
    const w=this.w,n=this.book!,t=w.state.tick,r=this.offers.get(j.id)!.errand
    const seconds=(t-j.start)/HZ
    const receipt=this.emit('errand.completed',j.id,who,{seconds,kind:r.kind,index:j.photo?.index},parent)
    j.step=j.receipt=receipt.id;j.finished=t;j.stage='done';delete j.carrier
    this.next(j)
    const s=w.state.social!
    s.thanks[j.id]=t
    s.people[who].chats++
    const reply=r.reactions?.find(v=>remembers(s,v.when,receipt.id))
    this.say(j,r.kind==='deliver'&&seconds>225?reply?.late??r.late:reply?.received??r.received,who)
    if(n.exchange?.job===j.id)n.exchange.cause=receipt.id
    else s.people[who].wave=t
  }
  /** First click travels to a real person. Only a reply at conversation
   * distance can authorise a new job. A second click on an active job
   * looks up its physical destination instead of reinitialising it. */
  open(id:string,help:Help){
    const offer=this.offers.get(id)!,w=this.w,s=w.state.social!,r=offer.errand
    if(s.match||s.intro)return 'already-playing'
    const old=s.errands?.jobs[id],isReply=s.reply?.id===r.host&&s.reply.kind==='offer'
    if(old&&old.stage!=='done'){
      const next=this.describe(id)!
      if(next.stop&&dist(w.actor.p,w.position(next.stop))>2.65){
        const problem=help.travel(next.stop)
        if(problem)return problem
      }
      const n=s.errands!
      if(n.route&&n.route.job!==id)this.releaseRoute(n.jobs[n.route.job])
      n.focus=id;this.guide(old,true)
      if(!next.stop)this.say(old,next.label)
      return
    }
    const e=w.defs.get(r.host)! as Resident,m=s.people[r.host]
    if(!isReply){
      if(!lookAtPlayer(w,s.people,r.host)){
        const problem=help.travel(offer.at)
        if(problem)return problem
      }
      if(lookAtPlayer(w,s.people,r.host)){
        if(!this.interact(e))speak(w,e,this.emit)
      }else{
        // The host may already be halfway through an ordinary stroll.
        // Direct the player to the real feet, never warp the person.
        if(!w.actor.destination)w.errandNavigation(r.host)
      }
      return
    }
    if(!lookAtPlayer(w,s.people,r.host))return 'nothing-in-reach'
    if(w.state.challenge||w.state.badminton)return 'actor-busy'
    const cause=this.emit('errand.accepted',id,r.host,{kind:r.kind,at:m.p},s.reply!.cause).id
    delete s.reply;delete s.thanks[id];m.chats++
    const n=s.errands??=notebook()
    const j:Job={id,start:w.state.tick,cause,step:cause,stage:r.kind==='deliver'?'collect':'frame'}
    n.jobs[id]=j;n.focus=id;this.dirty=true
    w.followMission(id,cause)
    this.say(j,r.request,r.host)
    if(r.kind==='deliver'){
      const box=w.defs.get(r.parcel)!
      // A nearby parcel can be picked up normally. Never conjure one
      // from a remote table, throw, parked bicycle or another carrier.
      const cargo=w.cargo(r.parcel)
      if(!w.actor.held&&cargo?.kind==='item'&&cargo.state==='loose'&&!w.physics.looseBounds(r.parcel).held&&
        dist(w.position(r.parcel),box.p)<.63)
        help.take(r.parcel)
      this.track(offer,j)
    }else if(!w.actor.held)help.supply(r.frame.camera)
    this.guide(j,true)
  }
  /** Conversation and use are distinct. Looking down at another prop
   * must never surrender a package. The prompt and the E command agree. */
  greeting(){
    const w=this.w,s=w.state.social,a=w.actor
    if(!s||s.intro||s.reply||s.match||a.riding||a.seated||a.pitch<-.43||w.state.challenge||w.state.badminton)return
    for(const [id,offer] of this.hosts){
      const r=offer.errand
      if(this.book?.jobs[offer.id]||plane(a.p,s.people[id].p)>2.67||
        a.held&&a.held!==(r.kind==='deliver'?r.parcel:r.frame.camera)||
        Math.abs(wave(a.yaw-look(a.p,s.people[id].p)))>1||!lookAtPlayer(w,s.people,id))continue
      // A requested cart at the player's hands takes precedence over
      // a nearby unsolicited greeting, never over an active handoff.
      if(a.preferred&&!a.held&&w.defs.get(a.preferred)?.ride?.cart&&w.focus()?.id===a.preferred)return
      if(a.held&&w.defs.get(w.storageFocus()?.id??'')?.ride?.cart)return
      return {id,text:'和'+w.defs.get(id)!.name+'聊聊'}
    }
  }
  target(){
    const n=this.book,w=this.w,s=w.state.social,a=w.actor
    if(!n||!s||s.reply||s.intro||s.match||n.exchange||a.riding||a.transition||a.seated||a.device?.raised||a.device?.pending)return
    for(const j of Object.values(n.jobs)){
      if(j.stage==='done')continue
      const r=this.offers.get(j.id)!.errand
      if(r.kind==='deliver'?a.held!==r.parcel:!j.photo)continue
      const id=r.kind==='deliver'?r.recipient:r.host,p=s.people[id].p
      if(plane(a.p,p)>2.76||Math.abs(wave(look(a.p,p)-a.yaw))>.86||Math.abs(a.pitch)>.84||
        !lookAtPlayer(w,s.people,id))continue
      return {id,text:r.kind==='deliver'?'把餐袋递给'+w.defs.get(id)!.name:'给'+w.defs.get(id)!.name+'看照片'}
    }
  }
  interact(e:Resident){
    const n=this.book,w=this.w,s=w.state.social!,t=w.state.tick
    if(!n)return false
    if(n.exchange?.person===e.id)return true
    for(const j of Object.values(n.jobs)){
      const r=this.offers.get(j.id)!.errand
      if(e.id!==r.host&&(r.kind!=='deliver'||e.id!==r.recipient))continue
      if(j.stage==='done'){
        // The physical parcel has been delivered. Its receipt stays in
        // the notebook, but cannot occupy either person's next greeting.
        if(r.kind==='deliver'||e.id===r.host&&t-j.finished!>HZ*15)continue
        const text=e.id===r.host?w.defs.get(e.id)!.resident!.thanks??r.recall:r.recall
        this.say(j,text,e.id);s.people[e.id].wave=t
        return true
      }
      if(r.kind==='deliver'&&e.id===r.recipient&&w.actor.held===r.parcel){
        if(n.exchange||this.target()?.id!==e.id){
          this.say(j,'转过身来，我接一下。',e.id);return true
        }
        n.exchange={job:j.id,person:e.id,item:r.parcel,start:t,
          cause:this.emit('errand.offered','player',e.id,{job:j.id,item:r.parcel},j.step).id}
        delete n.note;this.dirty=true
        return true
      }
      if(r.kind==='sketch'&&j.photo){
        this.finish(j,e.id,j.photo.id)
        return true
      }
      s.people[e.id].wave=t
      if(r.kind==='deliver'&&e.id===r.recipient){
        const carrier=j.carrier&&w.defs.get(j.carrier)
        const inSight=carrier&&notices(w,e.id,s.people[e.id],carrier.id,w.position(carrier.id),.62)
        this.say(j,inSight?'袋子还在前筐里，我来接吧。':w.defs.get(r.host)!.name+'托你带的饭到了吗？',e.id)
      }else this.say(j,r.request,e.id)
      return true
    }
    return false
  }
  private track(offer:Offer,j:Job){
    const r=offer.errand
    if(r.kind!=='deliver'||j.stage==='done')return
    const w=this.w,cargo=w.cargo(r.parcel)
    if(cargo?.kind!=='item')return
    const carrier=cargo.state==='loaded'?cargo.carrier??undefined:undefined
    const stage:Stage=carrier?'basket':w.actor.held===r.parcel?'carry':
      j.stage==='collect'&&dist(w.position(r.parcel),w.defs.get(r.parcel)!.p)<.63?'collect':'recover'
    if(j.stage===stage&&carrier===j.carrier){
      // The carrier may have crossed the last turn while ownership stayed
      // unchanged. Keep only a still-managed basket route up to date.
      if(carrier&&w.state.tick%12===0)this.guide(j)
      return
    }
    const prev=j.stage
    this.change(j,stage,carrier)
    if(stage==='recover')this.say(j,prev==='basket'?'餐袋从车筐掉出来了。':'餐袋落在身后了。')
    else if(prev==='recover'||prev==='basket'&&stage==='carry'){
      if(this.book?.note?.job===j.id)delete this.book.note
    }
    if(prev==='basket'&&stage==='recover'||prev==='recover'&&stage==='carry'||prev==='collect'&&stage==='carry')
      this.guide(j,!w.actor.destination)
    else this.guide(j)
  }
  before(release:()=>void){
    const n=this.book,x=n?.exchange
    if(!n||!x)return
    const s=this.w.state.social!,m=s.people[x.person],j=n.jobs[x.job]
    const out=receive(this.w,x,m,this.emit,release)
    if(out==='received'){
      const took=this.emit('resident.received',x.person,x.item,{at:this.w.position(x.item)},x.cause)
      this.finish(j,x.person,took.id)
    }else if(out==='rest'||out==='aborted'){
      if(out==='aborted'){
        const failed=this.emit('errand.interrupted',x.job,x.person,{item:x.item},x.cause)
        if(plane(m.p,this.w.actor.p)<2.9)this.say(j,'我没接住，靠近一点再递给我。',x.person,failed.id)
      }
      delete n.exchange;this.dirty=true
    }
  }
  observe(events:readonly Fact[]){
    const n=this.book,w=this.w
    if(!n)return
    if(n.note&&(w.state.tick-n.note.tick>4.9*HZ||
      n.note.who&&dist(w.actor.p,w.state.social!.people[n.note.who].p)>8)){
      delete n.note;this.dirty=true
    }
    if(n.route&&n.route.target!==w.actor.destination)this.relinquish()
    for(const j of Object.values(n.jobs)){
      if(j.stage==='done')continue
      const offer=this.offers.get(j.id)!,r=offer.errand
      if(r.kind==='deliver'){
        this.track(offer,j)
        const m=w.state.social!.people[r.recipient]
        if(j.seen===undefined&&j.stage==='carry'&&!m.retreat&&plane(m.p,w.actor.p)<7.5&&
          notices(w,r.recipient,m,'player',w.actor.p)){
          j.seen=w.state.tick;m.wave=j.seen
          this.emit('errand.noticed',r.recipient,'player',{job:j.id,at:m.p},j.step)
        }
      }else if(!j.photo){
        for(const fact of events){
          if(fact.type!=='camera.captured'||fact.target!==r.frame.camera||fact.id<=j.cause)continue
          const proof=photograph(w,fact,r.frame)
          const index=Number(fact.data!.index)
          const result=this.emit('errand.frame',j.id,r.frame.landmark,
            {...proof,index,accepted:j.cause},fact.id)
          if(!proof.ok){
            // The board can guide a composition near the intended shore.
            // An unrelated snapshot elsewhere on campus is just a photo.
            if(proof.distance>0&&proof.distance<r.frame.height*13)this.say(j,proof.tip,undefined,result.id)
            continue
          }
          j.photo={id:result.id,shutter:fact.id,index,at:w.state.tick,distance:proof.distance,
            coverage:proof.coverage,water:proof.water}
          this.change(j,'show',undefined,result.id)
          this.say(j,'这张拍到了。回去给'+w.defs.get(r.host)!.name+'看看。')
          this.guide(j,!w.actor.destination)
          break
        }
      }
    }
    if(n.focus&&events.some(f=>f.type==='actor.travelled'||f.type==='vehicle.mounted'||f.type==='vehicle.dismounted')){
      const job=n.jobs[n.focus]
      if(job&&job.stage!=='done'&&!w.actor.destination)this.guide(job,true)
    }
  }
  cue():Advice|undefined{
    const w=this.w,n=this.book,s=w.state.social!
    if(!n||!s||s.reply||s.intro||s.match||s.coaching||w.state.badminton||w.state.challenge)return
    const goal=this.target()
    if(goal)return {phase:'errand',action:'use',label:goal.text,target:s.people[goal.id].p}
    if(n.note){
      const {text,who}=n.note
      if(who&&dist(w.actor.p,s.people[who].p)>8)return
      return {phase:'errand',label:text,speaker:who?w.defs.get(who)!.name:undefined,
        target:who?s.people[who].p:w.actor.p}
    }
  }
  causes(){return parents(this.book)}
}
