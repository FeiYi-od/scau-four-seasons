// SPDX-License-Identifier: MIT
import type {Vec} from '../../content/schema'
import {dist,forward,look,vadd} from '../../kernel/math'
import {HZ} from '../../kernel/protocol'
import type {World} from '../../kernel/world'
import {lookAtPlayer,projectHeight} from '../community/motion'
import {invitation,respond as brief} from '../community/conversation'
import type {Emit,Person,Resident} from '../community/state'
import {remembers,responses,roots,spoken,storyPage,type Chapter,type Journal,type Page,type Scene} from './state'
import {accompany} from './walk'
import {laceDuration} from './lace'

/** Choices live in the world journal. A view may go away between any
 * two lines, even when a different person speaks next. */
export class Stories{
  readonly scenes=new Map<string,Scene>()
  private cast=new Map<string,Scene[]>()
  private topics=new Map<string,Scene>()
  dirty=false
  constructor(private w:World,private emit:Emit){
    for(const a of w.def.actions)if(a.story){
      this.scenes.set(a.id,a as Scene)
      if(a.story.topic){
        this.topics.set(a.story.topic.activity,a as Scene)
        continue
      }
      for(const {id} of a.story.cast)this.cast.set(id,[...this.cast.get(id)??[],a as Scene])
    }
  }
  /** Side conversations are opt-in. An unfinished story keeps its place
   * between visits. Once it is over the host remembers the last answer. */
  topic(activity:string){
    const scene=this.topics.get(activity)
    if(!scene)return
    const j=this.chapter(scene)
    if(j?.finished!==undefined)return {id:scene.id,recall:storyPage(scene,j.page).memory![0]}
    return {id:scene.id,question:j?'接着说？':scene.story.topic!.question}
  }
  private get s(){return this.w.state.social!}
  get journal(){return this.w.state.social?.journal}
  private chapter(scene:Scene){return this.journal?.chapters[scene.id]}
  causes(){return roots(this.journal)}
  private speaking(scene:Scene){
    const story=this.chapter(scene),page=storyPage(scene,story?.page)
    return {story,page,role:scene.story.cast.find(v=>v.id===page.who)!}
  }
  /** If the player left halfway through a walk, approach the person
   * where they waited. Keep both the old and new camera in the same world. */
  describe(id:string){
    const scene=this.scenes.get(id)
    if(!scene)return
    const {story:j,page,role}=this.speaking(scene),guide=scene.story.cast[0].id
    const active=j?.journey&&j.journey.arrived===undefined
    const at=j?.journey&&page.who===guide?scene.story.walk!.arrival:role.at
    const name=this.w.defs.get(role.id)!.name
    const done=j?.finished!==undefined
    return {id,at,who:role.id,stage:done?'done':active?'walking':j?'talk':'new',
      label:done?page.ending!:active?'陪'+name+'走到'+this.w.defs.get(at)!.name:
        j?'找'+name+' · '+this.w.defs.get(at)!.name:scene.description}
  }
  /** A heard lead is not a task. It has no authority over a route and
   * disappears when the player takes up that conversation. */
  leads(){
    const list:{id:string;who:string;at:string;hint:string}[]=[]
    if(this.s)for(const scene of this.scenes.values()){
      if(this.chapter(scene)||this.s.reply?.story?.id===scene.id)continue
      const first=scene.story.pages[0]
      const hint=first.variants?.find(v=>remembers(this.s,v.when,Infinity))?.hint
      if(hint)list.push({id:scene.id,who:first.who,at:scene.story.cast[0].at,hint})
    }
    return list
  }
  inspect(){
    const n=this.journal
    if(n)return {cue:n.cue,chapters:Object.values(n.chapters).map(j=>({...j,next:this.describe(j.id)}))}
  }
  /** Make room for both knees and a forward reach. A conversation is
   * still valid when the available floor is too small for this gesture. */
  private tie(j:Chapter,id:string,cause:number){
    const w=this.w,m=this.s.people[id],p=w.physics
    if(m.lace||m.handling||m.retreat||Math.hypot(m.v[0],m.v[2])>.13)return false
    const end=vadd(m.p,forward(m.yaw),.53)
    const floor=p.support(end,.155,.145,[id])
    if(!floor||p.waterAt(end)||p.traceWalk(m.p,end,[id]))return false
    m.lace={at:w.state.tick,cause,story:j.id}
    m.v=[0,0,0];m.headYaw=0
    return true
  }
  private cue(j:Chapter,id:string,text:string,urgent=false,gesture?:'laces'){
    const n=this.journal!,t=this.w.state.tick
    if(!urgent&&n.cue&&t-n.cue.tick<3.48*HZ)return false
    const cause=this.emit('story.spoken',id,j.id,{text},j.journey?.cause??j.history.at(-1)!.cause).id
    n.cue={story:j.id,who:id,tick:t,text,cause}
    if(gesture==='laces')this.tie(j,id,cause)
    this.dirty=true
    return true
  }
  note(){
    const n=this.journal?.cue,s=this.s
    if(!n||s.reply||s.intro||s.match||s.coaching||this.w.state.challenge||this.w.state.badminton||
      this.w.state.tick-n.tick>4*HZ||dist(this.w.actor.p,s.people[n.who].p)>10)return
    return {phase:'story' as const,label:n.text,speaker:this.w.defs.get(n.who)!.name,
      target:s.people[n.who].p,action:undefined}
  }
  private present(scene:Scene,page:Page,parent?:number){
    const variant=page.variants?.find(v=>remembers(this.s,v.when,Infinity))?.id
    const ref={id:scene.id,page:page.id,...variant&&{variant}}
    const m=this.s.people[page.who],t=this.w.state.tick,text=spoken(this.s,page,variant)
    const cause=this.emit('resident.replied',page.who,'player',
      {line:0,story:scene.id,page:page.id,text,at:m.p,...variant&&{variant}},parent).id
    if(this.journal?.cue)delete this.journal.cue
    m.wave=t;m.chats++
    this.s.reply={id:page.who,tick:t,kind:'story',line:0,cause,story:ref}
    this.dirty=true
  }
  dialogue(){
    const r=this.s.reply,ref=r?.story
    if(!ref)return
    const scene=this.scenes.get(ref.id)!,p=storyPage(scene,ref.page),menu=responses(p,ref.variant),other=menu?.[1]
    return {id:p.who,name:this.w.defs.get(p.who)!.name,text:spoken(this.s,p,ref.variant,r!.cause),title:scene.title,
      offer:scene.id,auto:false,voice:null,at:r!.tick,page:'story' as const,
      ...p.ending&&!scene.story.topic?{farewell:true as const}:{},
      answer:menu?.[0].label??scene.story.topic?.join??'回头见',other:other&&{choice:other.id,label:other.label},
      accept:{type:'talk' as const,id:p.who},decline:{type:'cancel' as const}}
  }
  continues(choice?:string){
    const ref=this.s.reply?.story
    if(!ref)return false
    const scene=this.scenes.get(ref.id)!,p=storyPage(scene,ref.page)
    const menu=responses(p,ref.variant),a=choice?menu?.find(v=>v.id===choice):menu?.[0]
    return !a?!!p.ending&&!!scene.story.topic:!a.walk&&storyPage(scene,a.next).who===p.who
  }
  private closeReply(){
    delete this.s.reply
    this.dirty=true
  }
  private recall(scene:Scene,j:Chapter,id:string){
    const p=storyPage(scene,j.page),slot=scene.story.cast.findIndex(v=>v.id===id)
    this.cue(j,id,p.memory![slot],true)
    if(!j.recalled?.includes(id))(j.recalled??=[]).push(id)
    const m=this.s.people[id]
    m.wave=this.w.state.tick;m.chats++
  }
  private show(scene:Scene){
    const {page,story:j}=this.speaking(scene)
    if(j?.finished!==undefined){this.recall(scene,j,page.who);return}
    if(j?.journey&&j.journey.arrived===undefined)return
    this.present(scene,page,j?.history.at(-1)?.cause)
  }
  respond(id:string,choice?:string){
    const r=this.s.reply,ref=r?.story
    if(!ref||r!.id!==id)return 'unknown-choice'
    const scene=this.scenes.get(ref.id)!,page=storyPage(scene,ref.page),topic=scene.story.topic
    if(topic?!invitation(this.w,this.w.defs.get(id) as Resident,true):!lookAtPlayer(this.w,this.s.people,id))
      return 'nothing-in-reach'
    const t=this.w.state.tick
    const j=this.chapter(scene)
    if(page.ending&&j?.finished!==undefined&&!choice){
      if(topic)brief(this.w,this.w.society.games.get(topic.activity)!,'brief',this.emit)
      else this.closeReply()
      return
    }
    if(j?.finished!==undefined||j&&j.page!==page.id)return 'unknown-choice'
    const menu=responses(page,ref.variant),a=choice?menu?.find(v=>v.id===choice):menu?.[0]
    if(!a)return 'unknown-choice'
    const n=this.s.journal??={chapters:{}} as Journal
    const job=n.chapters[scene.id]??={id:scene.id,history:[],page:page.id} as Chapter
    const branch=ref.variant?{variant:ref.variant}:{}
    const cause=this.emit('story.chosen','player',scene.id,
      {speaker:id,page:page.id,choice:a.id,label:a.label,next:a.next,...branch},r!.cause).id
    const next=storyPage(scene,a.next)
    job.history.push({page:page.id,choice:a.id,cause,...branch})
    job.page=next.id
    if(!j&&(!next.ending||a.walk||next.who!==id))this.w.followMission(scene.id,cause)
    this.closeReply()
    if(a.walk){
      const m=this.s.people[id]
      m.step=0;delete m.wave;delete m.retreat;delete m.seen;delete m.heard
      job.journey={at:t,next:1,line:0,cause}
      this.cue(job,id,scene.story.walk!.start,true)
      return
    }
    if(next.who!==id){
      this.w.storyRoute(scene.id,next.who,cause)
      return
    }
    this.finishOrSpeak(scene,job)
  }
  private finishOrSpeak(scene:Scene,j:Chapter){
    const p=storyPage(scene,j.page),parent=j.history.at(-1)!.cause
    if(!p.ending){this.present(scene,p,parent);return}
    j.finished=this.w.state.tick
    j.receipt=this.emit('story.completed',scene.id,p.who,{page:p.id,ending:p.ending},parent).id
    this.present(scene,p,j.receipt)
    if(p.gesture==='laces')this.tie(j,p.who,j.receipt)
  }
  private meeting(scene:Scene,id:string){
    const j=this.chapter(scene)
    if(!j){this.show(scene);return}
    if(j.finished!==undefined){this.recall(scene,j,id);return}
    if(j.journey&&j.journey.arrived===undefined)return
    this.finishOrSpeak(scene,j)
  }
  /** Do not override a planned delivery, a coaching session or a
   * conversation that is already in progress. */
  interact(id:string){
    const candidates=this.cast.get(id)
    if(!candidates||this.w.state.challenge||this.w.state.badminton||this.s.coaching||this.s.errands?.exchange)return false
    const scene=candidates.find(v=>{
      const j=this.chapter(v)
      return j&&j.finished===undefined&&j.page&&storyPage(v,j.page).who===id
    })??candidates.find(v=>!this.chapter(v)&&v.story.cast[0].id===id)
      // A completed chapter must not consume every future Use at an
      // activity host. Opening the story explicitly still recalls it.
      ??(this.w.defs.get(id)?.resident?.offer?undefined:candidates.find(v=>{
        const j=this.chapter(v)
        return j?.finished!==undefined&&!j.recalled?.includes(id)
      }))
    if(!scene)return false
    this.meeting(scene,id)
    return true
  }
  /** Give the carried parcel to its intended owner before changing topic. */
  pending(id:string){
    const offers=this.cast.get(id)
    if(!offers)return false
    return offers.some(scene=>{
      const j=this.chapter(scene)
      return j&&j.finished===undefined&&(!j.journey||j.journey.arrived!==undefined)&&storyPage(scene,j.page).who===id
    })
  }
  open(id:string,travel:(id:string)=>string|undefined,visit:(p:Vec,yaw:number)=>string|undefined){
    const scene=this.scenes.get(id)!,w=this.w,s=this.s
    if(s.match||s.intro)return 'already-playing'
    const {page,story:j}=this.speaking(scene),who=page.who
    const target=this.describe(id)!
    if(scene.story.topic){
      const offer=scene.story.topic.activity,host=w.defs.get(who) as Resident
      if(s.reply?.kind!=='offer'||s.reply.id!==who||s.reply.page||host.resident.offer!==offer||
         !invitation(w,host,true)||j?.finished!==undefined)return 'nothing-in-reach'
      this.present(scene,page,s.reply.cause)
      return
    }
    if(target.stage==='walking'){
      const m=s.people[who],p=w.physics
      if(dist(m.p,w.actor.p)<4.2)return
      // Approaching a waiting friend is opt-in. Never warp a character
      // onto a flight of stairs or into a parked vehicle.
      // Waiting turns a guide around. Rejoin behind the direction of
      // travel so that facing the visitor won't put them on his path.
      const heading=look(m.p,scene.story.walk!.path[j!.journey!.next])
      for(const offset of [Math.PI,-2.36,2.36,-1.57,1.57,0]){
        const at=vadd(m.p,forward(heading+offset),2.05)
        p.ensure(at)
        const support=p.support(at,.47,.49)
        if(!support)continue
        at[1]=support.y+.012
        if(!p.canStand(at)||p.traceWalk(at,m.p,[who,'player']))continue
        const error=visit(at,look(at,m.p))
        if(!error)return
        if(error!=='cargo-blocked'&&error!=='no-clearance')return error
      }
      if(!w.actor.destination)w.storyRoute(scene.id,who,j!.history.at(-1)!.cause)
      return
    }
    if(!lookAtPlayer(w,s.people,who)){
      const error=travel(target.at)
      if(error)return error
    }
    if(!lookAtPlayer(w,s.people,who)){
      if(j)w.storyRoute(scene.id,who,j.history.at(-1)!.cause)
      else if(!w.actor.destination)w.errandNavigation(who)
      return
    }
    if(w.society.errands.target()?.id===who)return
    if(s.reply?.story?.id===id)return
    if(!j||j.finished!==undefined)this.show(scene)
    else this.finishOrSpeak(scene,j)
  }
  /** Keep idle behaviour, look-at and collision avoidance at the actual
   * end of a completed walk. The authored starting post is unchanged. */
  post(e:Resident):Resident{
    for(const scene of this.cast.get(e.id)??[]){
      if(scene.story.cast[0].id!==e.id)continue
      const j=this.chapter(scene)
      if(!j?.journey||j.journey.arrived===undefined)continue
      return {...e,p:scene.story.walk!.path.at(-1)!,resident:{...e.resident,walk:undefined}}
    }
    return e
  }
  step(e:Resident,m:Person){
    if(m.lace){
      if(this.w.state.tick-m.lace.at<laceDuration*HZ)return true
      delete m.lace
      // Restore capsule height even if the player has already travelled.
      projectHeight(this.w,e.id,m)
    }
    const list=this.cast.get(e.id)
    if(!list)return false
    for(const scene of list){
      const j=this.chapter(scene)
      if(!j?.journey||j.journey.arrived!==undefined||scene.story.cast[0].id!==e.id)continue
      const k=j.journey
      if(accompany(this.w,e.id,m,scene.story.walk!,k,this.emit,(text,urgent,gesture)=>this.cue(j,e.id,text,urgent,gesture))){
        k.arrived=this.w.state.tick
        m.wave=k.arrived
        k.cause=this.emit('story.arrived',scene.id,e.id,{at:m.p},k.cause).id
        this.cue(j,e.id,scene.story.walk!.arrive,true)
        this.dirty=true
      }
      return true
    }
    return false
  }
}
