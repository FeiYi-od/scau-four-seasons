// SPDX-License-Identifier: MIT
import {residentPoint} from './stature'
import type {Vec} from '../../content/schema'
import type {World} from '../../kernel/world'
import type {Fact} from '../../kernel/events'
import {HZ} from '../../kernel/protocol'
import {delta,dist,dot,plane} from '../../kernel/math'
import type {Emit,MatchDefinition,Reply,Resident,Social} from './state'
import {visible} from './motion'
import {asideText,question} from './asides'
import {roundLine,type LineKey} from './roundLines'

export function invitation(w:World,e:Resident,keep=false){
  const s=w.state,m=s.social!.people[e.id],r=e.resident,a=s.actor
  if(!r.offer||!r.inviteRange||s.badminton||s.social!.match||s.social!.intro||a.transition||
     a.riding||a.seated||a.righting||a.flight||a.tether||a.water?.swimming||
     a.held&&a.held!==w.def.actions.find(t=>t.id===r.offer)?.item)return false
  const d=plane(a.p,m.p)
  if(d>r.inviteRange+(keep?.66:0)||Math.abs(a.p[1]-m.p[1])>1.4)return false
  return visible(w,w.eye,residentPoint(w,e.id,m.p,1.45),['player',e.id,...a.held?[a.held]:[]])
}

// The referee can call across the court after the last point. This
// window closes on departure, a new activity or an incompatible held prop.
export const rematchTicks=12*HZ
export function rematch(w:World,game:MatchDefinition){
  const {actor:a,social:s,tick}=w.state,r=s?.result
  return !!r&&r.id===game.id&&r.reason==='completed'&&tick-r.at<rematchTicks&&
    !a.riding&&!a.seated&&!a.transition&&!a.righting&&!a.tether&&!a.flight&&!a.water?.swimming&&
    (!a.held||a.held===game.item)&&dist(a.p,game.scrimmage.walk.at(-1)!)<14
}

function exchange(w:World,s:Social,game:MatchDefinition,page?:Reply['page']){
  const g=game.scrimmage,partner=w.defs.get(g.roster[0])!.name
  const say=(key:LineKey,fallback:string)=>roundLine(w,g,key,fallback)
  if(page==='brief'&&g.extra)return {text:say('brief','你跟'+partner+'搭档，先到 '+g.points+' 分。想打三对三？我把'+
    w.defs.get(g.extra.roster[0])!.name+'、'+w.defs.get(g.extra.roster[1])!.name+'也喊下来。'),answer:'两人一队'}
  if(page==='brief')return {text:say('pair','你跟'+partner+'一队。打中橙队算一分，先拿 '+g.points+' 分就赢。'),answer:'行，算我一个'}
  const r=s.result?.id===game.id?s.result:undefined
  if(page==='again'&&r){
    const lead=r.score[0]-r.score[1]
    const line=w.society.relief(game)?say('substitute','你没走啊。下局我跟你。'):
      r.relief?say('played','刚才差点喊了声“记分的”。行，笔还我吧。'):
      !lead?say('draw','平了，再来一局？'):
      lead===-1?say('oneShort','差一分。再来？'):
      lead===1?say('byOne','险胜。这分我看得可清楚了。'):
      lead<0?say('loss','换根柱子再来？'):r.tags===0?say('quiet','赢了。还跟'+partner+'搭档吗？'):
      say('win','你们拿下了。再来吗？')
    return {text:r.score.join(' 比 ')+'。'+line,answer:g.extra?'两人一队':'再来一局'}
  }
  const memory=w.society.stories.topic(game.id)?.recall
  if(r?.reason==='cancelled')return {text:say('quit','刚才有事？要不重新分一回队？'),answer:'再分一次队'}
  if(r?.relief)return {text:say('reserve','这回换我歇一会儿。还打吗？'),answer:'来，分个队'}
  if(r?.reason==='completed'&&g.lines?.return)
    return {text:say('return','还来一局？'),answer:'来，分个队'}
  const invite=w.defs.get(g.host)?.resident?.invitation
  return {text:memory?memory+' 今天也来一局？':invite??'同学，打局软弹吗？还差一个。',answer:memory?'来，分个队':'怎么玩？'}
}
type Speech={
  id:string;name:string;text:string;title?:string;offer?:string;auto:boolean;at:number;voice:null;farewell?:true
  page?:'story'|'invite'|'brief'|'again';answer?:string;other?:{label:string;choice:string}
  accept?:{type:'talk';id:string;choice?:string};decline?:{type:'cancel'};aside?:Reply['aside']
}
export function line(w:World,s:Social):Speech|undefined{
  const reply=s.reply
  if(!reply)return
  if(reply.story)return w.society.stories.dialogue()
  const e=w.defs.get(reply.id)!,r=e.resident!
  const offer=reply.kind==='offer'?r.offer:undefined
  const title=offer?w.def.actions.find(t=>t.id===offer)?.title:undefined
  const game=offer?w.society.games.get(offer):undefined
  const prompt=game&&exchange(w,s,game,reply.page)
  const topic=game&&!reply.page?w.society.stories.topic(game.id):undefined
  const task=offer?w.society.errands.offers.get(offer)?.errand:undefined
  const repeat=offer&&s.errands?.jobs[offer]?.stage==='done'
  const ref=reply.aside,a=ref&&r.asides?.find(v=>v.id===ref.topic)
  const choice=ref?.step==='reply'?a?.answers[0]:undefined
  const alt=ref?.step==='reply'?a?.answers[1]:undefined
  const text=(a&&ref?asideText(a,ref):undefined)??prompt?.text??(repeat?task?.recall:undefined)??(reply.kind==='offer'?r.invitation:reply.kind==='thanks'?r.thanks:undefined)??r.lines[reply.line]
  return {id:e.id,name:e.name,text,offer,title,auto:!!r.inviteRange&&!!offer,at:reply.tick,voice:null,
    ...a&&ref?.step==='open'?{other:{label:a.ask,choice:'ask.'+a.id}}:
       alt?{other:{label:alt.label,choice:alt.id}}:
       game?.scrimmage.extra&&reply.page?{other:{label:'三人一队',choice:'extra'}}:
       topic?.question?{other:{label:topic.question,choice:'chat'}}:{},
    ...ref?{aside:{...ref}}:{},
    ...choice?{answer:choice.label,accept:{type:'talk' as const,id:e.id,choice:choice.id},decline:{type:'cancel' as const}}:
       offer?{page:reply.page??'invite',answer:prompt?.answer??task?.answer??'好啊',accept:{type:'talk' as const,id:e.id},decline:{type:'cancel' as const}}:{}}
}
export function respond(w:World,game:MatchDefinition,page:'brief'|'again',emit:Emit){
  const s=w.state.social!,id=game.scrimmage.host,m=s.people[id],tick=w.state.tick,slot=0
  const {text}=exchange(w,s,game,page)
  const cause=emit('resident.replied',id,'player',{line:slot,text,offer:game.id,at:m.p,page},
    page==='again'&&!s.result?.relief?s.result?.cause:s.reply?.cause).id
  s.reply={id,tick,kind:'offer',line:slot,cause,page}
  m.wave=tick;m.declined=true
}
export function speak(w:World,e:Resident,emit:Emit,auto=false){
  const s=w.state.social!,m=s.people[e.id],r=e.resident,tick=w.state.tick
  const active=!!w.state.challenge||!!w.state.badminton
  const thanks=r.offer&&s.thanks[r.offer]!==undefined&&tick-s.thanks[r.offer]<HZ*15&&r.thanks
  const delivered=r.offer&&s.errands?.jobs[r.offer]?.stage==='done'&&w.society.errands.offers.get(r.offer)?.errand.kind==='deliver'
  const kind=!auto&&thanks?'thanks':r.offer&&!active&&!delivered?'offer':'hello'
  const slot=m.chats%r.lines.length
  const game=kind==='offer'&&r.offer?w.society.games.get(r.offer):undefined
  const q=!auto&&!active&&!game&&kind!=='thanks'&&!s.coaching&&!s.errands?.exchange
    ?question(w,e,slot):undefined
  const again=kind==='offer'&&r.offer&&s.errands?.jobs[r.offer]?.stage==='done'
    ?w.society.errands.offers.get(r.offer)?.errand.recall:undefined
  const text=q?.lead??again??(game?exchange(w,s,game).text:((kind==='offer'?r.invitation:kind==='thanks'?r.thanks:undefined)??r.lines[slot]))
  if(kind==='hello')m.chats++
  if(kind==='thanks')delete s.thanks[r.offer!]
  m.wave=tick
  const cause=emit(auto?'resident.invited':'resident.replied',e.id,'player',
    {...auto?{}:{line:slot,text},...kind==='offer'&&{offer:r.offer},...q&&{topic:q.id,turn:'open'},at:m.p}).id
  s.reply={id:e.id,tick,kind,line:slot,cause,...q&&{aside:{topic:q.id,step:'open'}}}
  if(auto)m.declined=true
}
export function dismiss(w:World,emit:Emit){
  const s=w.state.social!,reply=s.reply
  if(!reply)return
  if(reply.kind==='offer'){
    s.people[reply.id].declined=true
    emit('resident.declined','player',reply.id,{offer:w.defs.get(reply.id)!.resident!.offer},reply.cause)
  }
  delete s.reply
}
// Let the player read a choice while they remain next to the speaker.
// Ordinary one-liners still clear on their own.
export function expires(q:Reply){
  return q.aside?.step==='reply'||q.kind==='offer'?Infinity:q.aside?8*HZ:3.7*HZ
}
export function socialDistance(w:World,rows:Resident[],emit:Emit){
  const s=w.state.social!,a=w.actor,q=s.reply
  if(q){
    const e=w.defs.get(q.id) as Resident,person=s.people[e.id]
    const hold=(q.kind==='offer'||q.story)&&e.resident.inviteRange
    if(q.page==='again'?!rematch(w,w.society.games.get(e.resident.offer!)!):hold?!invitation(w,e,true):
      !q.story&&w.state.tick-q.tick>expires(q)||dist(person.p,a.p)>(q.story||q.aside?2.86:4.25)||
      !!q.aside&&(a.riding||a.transition||a.seated||a.righting||a.flight||a.tether||a.water?.swimming)||
      w.state.tick%9===0&&!visible(w,w.eye,residentPoint(w,e.id,person.p,1.42),['player',e.id,...a.held?[a.held]:[]]))delete s.reply
  }
  if(s.intro||s.match)return
  for(const r of rows){
    const radius=r.resident.inviteRange
    if(!radius)continue
    const m=s.people[r.id]
    // A host returning from the far wing has not met a new visitor.
    // Keep a declined replay closed while he crosses the invite radius.
    if(m.homeward)continue
    if(plane(m.p,a.p)>radius+1.85)delete m.declined
    if(w.state.tick%6!==1||m.declined||s.reply||w.state.challenge||!a.grounded||!invitation(w,r))continue
    speak(w,r,emit,true)
  }
}
/** Mark a portrait from the real optical centre, not from the orbit
 * camera. The person must occupy the inner part of the picture and
 * their face and upper body both need clear lines of sight. */
export function picture(w:World,people:Resident[],f:Fact,emit:Emit){
  const d=f.data!,at=d.at as Vec,axis=d.axis as Vec
  const half=Number(d.fov)*Math.PI/360
  for(const e of people){
    if(!e.resident.portrait)continue
    const feet=w.state.social!.people[e.id].p,centre=residentPoint(w,e.id,feet,1.34),gap=dist(centre,at)
    if(gap<.68||gap>12||dot(delta(centre,at),axis)/gap<Math.cos(Math.min(.48,half*.85)))continue
    const ignore=['player',e.id,f.target!]
    if(![1.57,1.13].every(y=>visible(w,at,residentPoint(w,e.id,feet,y),ignore)))continue
    emit('resident.portrait','player',e.id,{camera:f.target,distance:gap,hour:d.hour,index:d.index,at},f.id)
  }
}
