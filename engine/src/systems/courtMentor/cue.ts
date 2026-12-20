// SPDX-License-Identifier: MIT
import {residentPoint} from '../community/stature'
import type {World} from '../../kernel/world'
import {DT,HZ} from '../../kernel/protocol'
import {approach,clamp,look,plane,wave} from '../../kernel/math'
import type {Emit,Person,Resident} from '../community/state'
import {decide,face} from '../community/motion'
import type {Lesson} from './lesson'
import type {ShotReport} from './assessment'

export type MentorCue={kind:'idle'|'greet'|'demo'|'watch'|'made'|'retry';age:number;line?:string}
const rest:MentorCue={kind:'idle',age:0}
const watching:MentorCue={kind:'watch',age:0}
const asked=(l:Lesson)=>l.why==='practice'||l.why==='asked'

function advice(l:Lesson,s:ShotReport){
  if(l.streak===2)return '连进两球了！想不想退一步试试？'
  if(l.streak>2)return '第'+l.streak+'球。手感不错啊。'
  if(s.made&&s.trend==='closer'&&s.contact!=='board')return '这回进了。就照刚才那样，再来。'
  if(s.trend==='closer'&&s.verdict==='short')return '越来越近了，再多蓄一点力。'
  if(s.trend==='closer'&&s.verdict==='long')return '差一点点了，力再收一点。'
  if(s.trend==='closer'&&s.verdict==='right')return '比上球准，再往左一点点。'
  if(s.trend==='closer'&&s.verdict==='left')return '比上球准，再往右一点点。'
  return s.tip
}

/** Sight and speech come from the same recorded attempt. A new shot
 * always interrupts a celebration. A passing player sees no modal UI. */
export function cue(w:World,id:string):MentorCue{
  const s=w.state.social!,l=s.coaching
  if(!l||l.host!==id||l.obscured!==undefined)return rest
  const t=w.state.tick,m=s.people[id],a=w.actor
  if(m.retreat||s.reply)return rest
  const {flight,last}=l.assessment
  if(flight||a.charge>.01)return watching
  const demo=l.demo!==undefined&&l.interrupted===undefined
  const response=last&&(!demo||l.demo!<last.tick)
  if(response){
    const age=(t-last.tick)/HZ-.16
    if(age<0)return watching
    const line=age<2.94&&asked(l)?advice(l,last):undefined
    if(m.handling||m.intent==='help')return line?{...rest,line}:rest
    if(age<1.6)return {kind:last.made?'made':'retry',age,line}
    return line?{...rest,line}:rest
  }
  if(m.handling||m.intent==='help')return rest
  if(demo){
    const age=(t-l.demo!)/HZ
    if(age<2.55)return {kind:'demo',age,line:'膝盖松一点。伸手，最后压腕。'}
    if(age<5.54){
      const ball=w.defs.get(id)!.resident!.returnItem!
      return {kind:'watch',age,line:a.held===ball?'对准篮筐，按住蓄力，松手投。':'拿颗球试试，我帮你看。'}
    }
  }
  const age=(t-l.start)/HZ
  if(age<1.48&&l.interrupted===undefined&&l.why!=='shot')return {kind:'greet',age,
    line:asked(l)?'看我，先来一球。':undefined}
  return rest
}

/** Reserve only the feet while demonstrating. A real pickup, sidestep,
 * pass or a bell can take precedence. Tracking follows the real ball,
 * then shifts to the basket or back to the shooter. */
export function teach(w:World,e:Resident,m:Person,emit:Emit){
  const s=w.state.social!,l=s.coaching
  if(!l||l.host!==e.id||l.obscured!==undefined||m.handling||m.retreat)return false
  const t=w.state.tick,c=cue(w,e.id),r=e.resident.courtMentor!
  const flight=l.assessment.flight,show=c.kind==='demo'&&c.age<2.15
  const target=flight?w.position(flight.ball):show?w.position(r.ring):w.eye
  const active=show||!!flight||c.kind!=='idle'
  if(plane(m.p,e.p)>(active?2.5:.23)){m.step=0;return false}
  if(Math.hypot(m.v[0],m.v[2])>.18)return false
  m.v=[0,0,0]
  const what=show?'demonstrate':flight?'flight':c.kind==='made'||c.kind==='retry'?'feedback':'ready'
  decide(m,e.id,t,'watch','court-'+what,emit,show?r.ring:flight?.ball??'player',l.feedback??l.cause)
  const eyes=residentPoint(w,e.id,m.p,1.54),d=plane(eyes,target)
  if(d>.11){
    const yaw=wave(look(eyes,target)-m.yaw)
    if(show||Math.abs(yaw)>.43)face(m,target,show?3.66:2.65)
    m.headYaw=approach(m.headYaw??0,clamp(wave(look(eyes,target)-m.yaw),-.7,.7),6.5*DT)
  }
  const pitch=clamp(Math.atan2(target[1]-eyes[1],Math.max(.3,d)),-.53,.64)
  m.pitch=approach(m.pitch,pitch,3.12*DT)
  return true
}
