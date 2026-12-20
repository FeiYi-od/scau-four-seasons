// SPDX-License-Identifier: MIT
import {stature} from '../community/stature'
import type {World} from '../../kernel/world'
import type {Fact} from '../../kernel/events'
import type {Save} from '../../kernel/protocol'
import {HZ} from '../../kernel/protocol'
import {dist,plane} from '../../kernel/math'
import type {Vec} from '../../content/schema'
import {basketPoint} from '../basket'
import {gripTime,guestGrip,holds,restTicks} from './receipt'
import type {Job,Notebook} from './state'

const record=(v:unknown)=>!!v&&typeof v==='object'&&Object.getPrototypeOf(v)===Object.prototype
const keys=(v:unknown,allowed:string[])=>record(v)&&Object.keys(v!).every(k=>allowed.includes(k))
const count=(value:number,max:number,min=0)=>Number.isSafeInteger(value)&&value>=min&&value<=max
const vec=(p:Vec)=>Array.isArray(p)&&p.length===3&&p.every(Number.isFinite)
const member=(n:Notebook,id:string)=>typeof id==='string'&&Object.hasOwn(n.jobs,id)

function validJob(w:World,data:Save,facts:Map<number,Fact>,id:string,j:Job){
  const def=w.society.errands.offers.get(id),tick=data.state.tick
  if(!def||!keys(j,['id','start','cause','stage','step','carrier','photo','finished','receipt','seen'])||
    j.id!==id||!count(j.start,tick)||!count(j.cause,data.seq,1)||!count(j.step,data.seq,j.cause))return false
  const r=def.errand,yes=facts.get(j.cause),step=facts.get(j.step)
  if(!yes||!step||yes.type!=='errand.accepted'||yes.subject!==id||yes.target!==r.host||yes.tick!==j.start||
    yes.data?.kind!==r.kind||step.subject!==id||step.tick<j.start||step.tick>tick)return false
  const done=j.stage==='done'
  if(done){
    if(j.receipt!==j.step||j.finished!==step.tick||step.type!=='errand.completed'||step.data?.kind!==r.kind||
       step.target!==(r.kind==='deliver'?r.recipient:r.host))return false
  }else if(j.receipt!==undefined||j.finished!==undefined||j.step===j.cause&&j.stage!==(r.kind==='deliver'?'collect':'frame')||
    j.step!==j.cause&&(step.type!=='errand.changed'||step.target!=='player'||step.data?.stage!==j.stage||step.data?.carrier!==j.carrier))return false
  if(r.kind==='sketch'){
    if(j.seen!==undefined||j.carrier!==undefined||!['frame','show','done'].includes(j.stage))return false
    const p=j.photo
    if(!p)return p===undefined&&j.stage==='frame'&&j.step===j.cause
    if(j.stage==='frame'||!keys(p,['id','shutter','index','at','distance','coverage','water'])||
      !count(p.at,step.tick,j.start)||!count(p.index,data.state.devices?.[r.frame.camera]?.uses??0,1)||
      !count(p.id,j.step-1,j.cause+1)||!count(p.shutter,p.id-1,j.cause+1)||!count(p.water,512,4)||
      !(p.coverage>=.1&&p.coverage<=.81)||!(p.distance>0&&p.distance<=r.frame.height*12))return false
    const shot=facts.get(p.shutter),judgement=facts.get(p.id),e=judgement?.data
    return shot?.type==='camera.captured'&&shot.target===r.frame.camera&&shot.tick===p.at&&shot.origin==='physics'&&
      shot.data?.index===p.index&&judgement?.type==='errand.frame'&&judgement.tick===p.at&&judgement.subject===j.id&&
      judgement.target===r.frame.landmark&&judgement.cause===shot.id&&step.cause===judgement.id&&e?.accepted===j.cause&&
      e.ok===true&&e.index===p.index&&e.distance===p.distance&&e.coverage===p.coverage&&e.water===p.water
  }
  if(j.photo!==undefined||j.seen!==undefined&&!count(j.seen,tick,j.start)||
    !['collect','recover','carry','basket','done'].includes(j.stage))return false
  const body=data.objects?.[r.parcel]
  if(!body||!vec(body.p)||!done&&(data.state.actor.held===r.parcel)!==(j.stage==='carry'))return false
  if(j.stage==='basket'){
    if(!j.carrier||typeof j.carrier!=='string')return false
    const spec=w.defs.get(j.carrier)?.ride,v=data.state.vehicles[j.carrier],bike=data.objects?.[j.carrier]
    if(!spec?.basket||!v||v.fall||!bike||!vec(bike.p))return false
    const floor=basketPoint(spec,v,bike.p)
    return dist(body.p,floor)<=Math.hypot(...spec.basket.rim,spec.basket.height+.2)
  }
  return j.carrier===undefined&&(j.stage!=='collect'||dist(body.p,w.defs.get(r.parcel)!.p)<.631)
}

/** A receipt is a consequence, never a flag accepted on trust. Validate
 * with the saved actors, rigid bodies and retained facts only. Looking at
 * the current live scene during a restore can load the wrong region. */
export function validNotebook(w:World,data:Save,facts:Map<number,Fact>,claimed:Set<string>){
  const s=data.state,z=s.social!,n=z.errands,t=s.tick
  if(n===undefined)return true
  if(!keys(n,['jobs','focus','route','note','exchange'])||!record(n.jobs))return false
  for(const [id,j] of Object.entries(n.jobs))if(!validJob(w,data,facts,id,j))return false
  if(n.focus!==undefined?(!member(n,n.focus)||n.jobs[n.focus].stage==='done'):
    Object.values(n.jobs).some(j=>j.stage!=='done'))return false
  if(n.route!==undefined){
    const r=n.route
    if(!keys(r,['job','target','cause'])||!member(n,r.job)||r.job!==n.focus||!w.defs.has(r.target)||
      s.actor.destination!==r.target||r.cause!==data.transient?.causes?.navigation)return false
    const f=facts.get(r.cause)
    if(f?.type!=='navigation.marked'||f.target!==r.target)return false
  }
  if(n.note!==undefined){
    const a=n.note
    if(!keys(a,['job','who','text','cause','tick'])||!member(n,a.job)||!count(a.tick,t,Math.max(t-5*HZ,n.jobs[a.job].start))||
      typeof a.text!=='string'||a.text.length>160||a.who!==undefined&&!Object.hasOwn(z.people,a.who))return false
    const f=facts.get(a.cause)
    if(f?.type!=='errand.cue'||f.subject!==a.job||f.target!==(a.who??'player')||f.data?.text!==a.text||f.tick!==a.tick)return false
  }
  const x=n.exchange
  if(x===undefined)return true
  if(!keys(x,['job','person','item','start','cause','reach','taken','source','yaw','placed'])||!member(n,x.job))return false
  const j=n.jobs[x.job],r=w.society.errands.offers.get(x.job)!.errand
  if(r.kind!=='deliver'||x.person!==r.recipient||x.item!==r.parcel||!count(x.start,t,Math.max(j.start,t-6*HZ)))return false
  const m=z.people[x.person],event=facts.get(x.cause)
  if(x.reach!==undefined&&!count(x.reach,t,x.start))return false
  if(x.taken===undefined){
    return j.stage==='carry'&&x.placed===undefined&&x.source===undefined&&x.yaw===undefined&&t-x.start<=3*HZ&&
      event?.type==='errand.offered'&&event.target===x.person&&event.data?.item===x.item&&event.tick===x.start
  }
  if(j.stage!=='done'||j.finished!==x.taken||x.cause!==j.receipt||x.reach===undefined||
    !count(x.taken,t,Math.max(x.reach+Math.round(.45*HZ),t-restTicks))||!Number.isFinite(x.yaw)||Math.abs(x.yaw!)>Math.PI*2||
    !vec(x.source!)||plane(x.source!,guestGrip(m,.82))>.411||x.source![1]-m.p[1]<.479||x.source![1]-m.p[1]>1.601)return false
  if(!holds(x))return count(x.placed!,t,Math.max(x.taken,t-Math.round(.43*HZ)))
  if(claimed.has(x.item))return false
  claimed.add(x.item)
  const palm=guestGrip(m,gripTime(x,t)!,stature(w,x.person,m))
  const shown=data.objects[x.item].p
  return dist(shown,palm)<=.14||t-x.taken<=.24*HZ&&dist(shown,palm)<.96
}
