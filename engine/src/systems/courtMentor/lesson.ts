// SPDX-License-Identifier: MIT
import {residentPoint} from '../community/stature'
import type {Fact} from '../../kernel/events'
import {look,plane,wave} from '../../kernel/math'
import {HZ} from '../../kernel/protocol'
import type {World} from '../../kernel/world'
import type {Emit,Person,Resident} from '../community/state'
import {visible} from '../community/motion'
import {assess,createAssessment,type AssessmentState} from './assessment'

export type Lesson={
  host:string;start:number;why:'practice'|'asked'|'pickup'|'shot';cause:number
  demo?:number;obscured?:number;interrupted?:number
  attempts:number;streak:number;hits:number;feedback?:number
  assessment:AssessmentState
}

export function finishLesson(w:World,emit:Emit,reason:string){
  const s=w.state.social!,l=s.coaching
  if(!l)return
  const m=s.people[l.host]
  if(reason==='cancelled'){
    // A withdrawn request never lets the passer run off after a loose
    // ball. Finish a return already in the hands, without auto-catching.
    delete m.approach
    if(m.handling&&!m.handling.held&&!m.handling.sent)delete m.handling
  }
  delete s.coaching
  emit('mentor.ended',l.host,'player',{reason,count:l.attempts,hits:l.hits},l.feedback??l.cause)
}

function near(w:World,e:Resident){
  const {p,held,riding,seated,transition,tether,flight,water}=w.actor
  const s=w.state,social=s.social!,r=e.resident,c=r.courtMentor!
  if(social.match||social.intro||social.reply||s.badminton||
    s.challenge&&s.challenge.id!==c.practice||held&&held!==r.returnItem||
    transition||tether||flight||riding||seated||water?.swimming)return false
  const m=social.people[e.id]
  return plane(p,e.p)<=c.range&&plane(m.p,p)<=c.range+2&&Math.abs(p[1]-m.p[1])<1.76
}
function sees(w:World,e:Resident){
  return visible(w,residentPoint(w,e.id,w.state.social!.people[e.id].p,1.57),w.eye,[e.id,'player',e.resident.returnItem!],.018)
}

export function beginLesson(w:World,e:Resident,emit:Emit,why:Lesson['why'],source?:number){
  const t=w.state.tick,s=w.state.social!,r=e.resident,c=r.courtMentor!
  if(!near(w,e)||!sees(w,e))return false
  const m=s.people[e.id]
  if(why==='asked'&&(m.handling||m.retreat))return false
  const last=s.coaching
  // Asking a bystander for a demonstration is explicit consent to a
  // practice pass. Replace passive observation only between shots.
  if(last?.host===e.id&&why==='asked'&&(last.why==='pickup'||last.why==='shot')&&!last.assessment.flight)
    finishLesson(w,emit,'invited')
  if(s.coaching?.host===e.id){
    // Another conversation is a request to demonstrate again. Keep
    // the outcomes of earlier attempts, and never interrupt a live ball.
    const l=s.coaching
    if(!l.assessment.flight&&!m.handling){
      l.demo=t
      delete l.interrupted
      emit('mentor.demonstrated',e.id,c.ring,{at:[...m.p]},l.cause)
    }
    return true
  }
  if(s.coaching)finishLesson(w,emit,'changed')
  const cause=emit('mentor.began',e.id,'player',{why,practice:c.practice,ring:c.ring,ball:r.returnItem,at:[...m.p]},source).id
  s.coaching={host:e.id,start:t,cause,why,attempts:0,streak:0,hits:0,assessment:createAssessment()}
  m.chats++;m.step=0;m.restUntil=t
  delete m.wave
  return true
}

function joined(w:World,e:Resident,f:Fact,emit:Emit){
  const c=e.resident.courtMentor!,ball=e.resident.returnItem!
  if(f.type==='activity.started'&&f.subject===c.practice)return beginLesson(w,e,emit,'practice',f.id)
  if(f.type==='grip.taken'&&f.subject==='player'&&f.target===ball&&w.actor.held===ball){
    if(w.state.challenge?.id===c.practice)return false
    return beginLesson(w,e,emit,'pickup',f.id)
  }
  if(f.type==='grip.thrown'&&f.subject===ball){
    const r=w.position(c.ring)
    if(Math.abs(wave(look(w.actor.p,r)-w.actor.yaw))<.65)return beginLesson(w,e,emit,'shot',f.id)
  }
  return false
}

/** Runs on journal facts after the physics step. No camera dependence,
 * auto-aim, time scaling, duplicate score or direct changes to the ball. */
export function lessons(w:World,rows:Resident[],events:readonly Fact[],emit:Emit){
  const s=w.state.social!,t=w.state.tick
  if(!s.coaching&&rows.length){
    for(const f of events){
      if(f.type!=='activity.started'&&f.type!=='grip.taken'&&f.type!=='grip.thrown')continue
      if(rows.some(e=>joined(w,e,f,emit)))break
    }
  }
  const l=s.coaching
  if(!l)return
  const e=w.defs.get(l.host) as Resident,m=s.people[e.id],c=e.resident.courtMentor!
  if(!near(w,e)){finishLesson(w,emit,'left');return}
  if((t-l.start)%9===0){
    if(sees(w,e))delete l.obscured
    else l.obscured??=t
  }
  if(l.obscured!==undefined&&t-l.obscured>1.6*HZ){finishLesson(w,emit,'lost-sight');return}
  const a=l.assessment,ball=e.resident.returnItem!
  const prev=a.flight?.throwId
  const report=assess(w,a,events,{balls:[ball],rings:[c.ring]})
  if(a.flight&&a.flight.throwId!==prev){
    emit('mentor.watching',l.host,ball,{ring:c.ring,at:a.flight.at,distance:a.flight.distance},a.flight.throwId)
  }
  if(report){
    l.attempts++;l.streak=report.made?l.streak+1:0
    if(report.made)l.hits++
    l.feedback=emit('mentor.feedback',l.host,ball,{ring:report.ring,made:report.made,verdict:report.verdict,
      text:report.tip,trend:report.trend,side:report.side,depth:report.depth,contact:report.contact,
      count:l.attempts,streak:l.streak,hits:l.hits},report.throwId).id
    if(l.streak===2)emit('mentor.pair',l.host,'player',{ring:c.ring,hits:l.hits},l.feedback)
  }
  // If the player shoots straight away, skip the demonstration. An
  // ordinary bystander carrying a ball past us never gets a tutorial.
  const age=t-l.start
  if(w.actor.charge>.01||a.flight||report||m.retreat||m.handling)l.interrupted??=t
  if(l.demo===undefined&&l.interrupted===undefined&&l.obscured===undefined&&
    (l.why==='practice'||l.why==='asked')&&age>=HZ*1.32&&age<6*HZ&&plane(m.p,e.p)<.25&&
    Math.abs(wave(look(w.actor.p,m.p)-w.actor.yaw))<1.08){
    l.demo=t
    emit('mentor.demonstrated',l.host,c.ring,{at:[...m.p]},l.cause)
  }
}
