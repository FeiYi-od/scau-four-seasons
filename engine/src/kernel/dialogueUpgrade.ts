// SPDX-License-Identifier: MIT
import type {Fact} from './events'
import type {Save} from './protocol'
import type {World} from './world'
import {previousLines} from './dialogueRevisions'

// Only authored ids occur in these keys. The content grammar excludes / # ! >.
// Never derive a replacement from a label alone (several pages reuse choices).
function replace(f:Fact,field:'label'|'text'|'ending',key:string,next?:string){
  const value=f.data?.[field]
  if(!next||typeof value!=='string'||value===next||!previousLines[key]?.includes(value))return false
  f.data={...f.data,[field]:next}
  return true
}

/** Runs on the trial copy after the checkpoint rule matched. The event ids,
 * causes, selected edges, contacts and receipts stay intact. Old answers do
 * not acquire a newly unlocked variant. The usual validators still run. */
export function upgradeDialogue(w:World,save:Save){
  const social=save.state.social,log=save.transient?.parents
  if(!social||w.def.id!=='campus'||!Array.isArray(log)||log.length>256)return
  const scenes=w.society.stories.scenes
  for(const f of log){
    const d=f?.data
    if(!d||typeof d!=='object'||Array.isArray(d)||d.variant!==undefined)continue
    if(f.type==='story.spoken'&&f.target){
      const s=scenes.get(f.target)?.story
      if(!s?.walk||s.cast[0].id!==f.subject)continue
      const cue=social.journal?.cue
      const paired=cue?.cause===f.id
      if(paired&&(cue.story!==f.target||cue.who!==f.subject||cue.tick!==f.tick||cue.text!==d.text))
        throw Error('invalid-community')
      if(replace(f,'text',f.target+'/'+f.subject+'/!wait',s.walk.wait)&&paired)cue.text=s.walk.wait
      continue
    }
    if(typeof d.page==='string'){
      const id=f.type==='story.chosen'?f.target:f.type==='story.completed'?f.subject:d.story
      const page=typeof id==='string'&&scenes.get(id)?.story.pages.find(p=>p.id===d.page)
      if(!page)continue
      const key=id+'/'+page.who+'/'+page.id
      if(f.type==='story.chosen'&&f.subject==='player'&&d.speaker===page.who){
        const a=page.answers?.find(v=>v.id===d.choice)
        if(a&&a.next===d.next)replace(f,'label',key+'/'+a.id+'>'+a.next,a.label)
      }else if(f.type==='resident.replied'&&f.target==='player'&&f.subject===page.who&&d.line===0){
        const job=page.known&&social.errands?.jobs?.[page.known.job]
        if(page.known&&job?.finished!==undefined&&job.receipt!==undefined&&job.receipt<f.id)
          replace(f,'text',key+'#'+page.known.job,page.known.text)
        else replace(f,'text',key,page.text)
      }else if(f.type==='story.completed'&&f.target===page.who&&social.journal?.chapters?.[f.subject]?.receipt===f.id)
        replace(f,'ending',key+'!',page.ending)
      continue
    }
    const question=f.type==='resident.asked'&&f.subject==='player'
    if(typeof d.topic!=='string'||!question&&(f.type!=='resident.replied'||f.target!=='player'))continue
    const who=question?f.target:f.subject
    const resident=who?w.defs.get(who)?.resident:undefined
    const a=resident?.asides?.find(v=>v.id===d.topic)
    if(!a||!resident)continue
    if(!question&&(typeof d.line!=='number'||!Number.isSafeInteger(d.line)||d.line<0||d.line>=resident.lines.length||
      a.when?.line!==undefined&&a.when.line!==d.line||d.offer!==undefined&&d.offer!==resident.offer))continue
    const key=who+'/'+a.id+'/',choice=a.answers.find(v=>v.id===d.choice)
    if(question){
      if(d.choice===undefined)replace(f,'label',key+'ask',a.ask)
      else if(choice)replace(f,'label',key+'ask/'+choice.id,choice.label)
    }else if(d.turn==='end'&&choice)replace(f,'text',key+'end/'+choice.id,choice.reply)
    else if(d.turn==='reply'&&d.choice===undefined)replace(f,'text',key+'reply',a.reply)
    else if(d.turn==='open'&&d.choice===undefined&&a.lead){
      // A newly explicit lead can supersede a former rotating greeting.
      if(!replace(f,'text',key+'open',a.lead))replace(f,'text',key+'open#'+(d.offer??d.line),a.lead)
    }
  }
}
