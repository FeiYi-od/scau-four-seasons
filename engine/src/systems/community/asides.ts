// SPDX-License-Identifier: MIT
import type {Aside} from '../../content/schema'
import type {Fact} from '../../kernel/events'
import type {World} from '../../kernel/world'
import type {AsideTurn,Contact,Emit,Reply,Resident,Social} from './state'

/** The player remembers a conversation. A second speaker can only react to
 * that knowledge if the player actually chooses to bring it up. */
const key=(who:string,topic:string)=>who+'/'+topic
function heard(s:Social,h:NonNullable<Aside['when']>['heard']){
  return !h||s.contacts?.some(v=>v.who===h.who&&v.topic===h.topic&&(!h.choice||v.choice===h.choice))
}

export function question(w:World,e:Resident,line:number){
  const {hour,weather,social:s}=w.state
  if(!s)return
  return e.resident.asides?.find(a=>{
    const c=a.when
    if(s.contacts?.some(v=>v.who===e.id&&v.topic===a.id))return false
    return (!c||((c.line===undefined||c.line===line)&&
      (!c.time||c.time===(hour>=6&&hour<18.5?'day':'night'))&&
      (c.rain===undefined||c.rain===(weather.rain>=.18))&&
      (!c.job||s.errands?.jobs[c.job]?.stage==='done')&&(!c.before||!s.errands?.jobs[c.before])&&heard(s,c.heard)))
  })
}

export function asideText(a:Aside,r:AsideTurn){
  if(r.step==='open')return a.lead
  return r.step==='reply'?a.reply:a.answers.find(v=>v.id===r.choice)?.reply
}

export function answerAside(w:World,e:Resident,reply:Reply,choice:string|undefined,emit:Emit){
  const {id,resident:r}=e,s=w.state.social!,m=s.people[id],tick=w.state.tick
  const ref=reply.aside!,a=r.asides!.find(v=>v.id===ref.topic)!
  const opening=ref.step==='open'
  const selected=choice?a.answers.find(v=>v.id===choice):a.answers[0]
  if(opening?choice!=='ask.'+a.id:ref.step!=='reply'||!selected)return 'unknown-choice'
  const pick=opening?undefined:selected!
  // Only a player answer commits this conversation. Leaving mid-question
  // keeps the topic available and never accepts an errand by accident.
  const asked=emit('resident.asked','player',id,
    {topic:a.id,label:pick?.label??a.ask,...pick&&{choice:pick.id}},reply.cause)
  const turn:AsideTurn=pick?{topic:a.id,step:'end',choice:pick.id}:{topic:a.id,step:'reply',...reply.kind==='offer'&&{resume:true}}
  const offer=pick&&reply.aside?.resume&&!w.state.challenge&&!w.state.badminton?r.offer:undefined
  const cause=emit('resident.replied',id,'player',{line:reply.line,text:asideText(a,turn),at:m.p,
    topic:a.id,turn:turn.step,...pick&&{choice:pick.id},...offer&&{offer}},asked.id).id
  if(pick)(s.contacts??=[]).push({who:id,topic:a.id,choice:pick.id,tick,cause})
  m.wave=tick
  s.reply={id,tick,cause,line:reply.line,kind:offer?'offer':'hello',aside:turn}
}

type Cause=(id:number,test:(f:Fact)=>boolean)=>boolean
const fields=(v:unknown,names:string[])=>!!v&&typeof v==='object'&&Object.getPrototypeOf(v)===Object.prototype&&
  Object.keys(v).every(k=>names.includes(k))

/** One entry per authored exchange, never a transcript. Check chronology
 * and prerequisites as well as the reply facts on the retained timeline. */
export function validContacts(w:World,s:Social,tick:number,cause:Cause){
  const remembered=new Map<string,Contact>()
  if(s.contacts!==undefined){
    if(!Array.isArray(s.contacts)||!s.contacts.length)return false
    let last=0,at=0
    for(const c of s.contacts){
      if(!fields(c,['who','topic','choice','tick','cause'])||!Number.isSafeInteger(c.tick)||
         c.tick<at||c.tick>tick||c.cause<=last)return false
      const a=w.defs.get(c.who)?.resident?.asides?.find(v=>v.id===c.topic)
      const response=a?.answers.find(v=>v.id===c.choice)
      if(!a||!response||remembered.has(key(c.who,c.topic)))return false
      const h=a.when?.heard
      if(h){
        const prev=remembered.get(key(h.who,h.topic))
        if(!prev||h.choice&&h.choice!==prev.choice)return false
      }
      if(!cause(c.cause,f=>f.type==='resident.replied'&&f.subject===c.who&&f.target==='player'&&
        f.tick===c.tick&&f.data?.topic===c.topic&&f.data.turn==='end'&&f.data.choice===c.choice&&f.data.text===response.reply))return false
      remembered.set(key(c.who,c.topic),c)
      last=c.cause;at=c.tick
    }
  }
  const r=s.reply,ref=r?.aside
  if(!r||ref===undefined)return true
  if(!fields(ref,['topic','step','choice','resume'])||r.page!==undefined||r.story!==undefined||
    r.kind!=='offer'&&r.kind!=='hello'||!['open','reply','end'].includes(ref.step))return false
  const a=w.defs.get(r.id)?.resident?.asides?.find(v=>v.id===ref.topic)
  const source=w.defs.get(r.id)?.resident?.offer
  if(ref.resume!==undefined&&(ref.step!=='reply'||ref.resume!==true||!source))return false
  if(!a||a.when?.line!==undefined&&a.when.line!==r.line||!heard(s,a.when?.heard))return false
  const prev=remembered.get(key(r.id,a.id))
  if(ref.step==='end'?(!prev||prev.cause!==r.cause||prev.choice!==ref.choice||prev.tick!==r.tick):
    (prev||ref.choice!==undefined||ref.step==='reply'&&r.kind!=='hello'))return false
  const text=asideText(a,ref)
  return cause(r.cause,f=>f.type==='resident.replied'&&f.data?.topic===a.id&&f.data.turn===ref.step&&
    f.data.choice===ref.choice&&(!text||f.data.text===text))
}
