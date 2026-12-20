// SPDX-License-Identifier: MIT
import type {Social} from '../systems/community/state'

type Channel='dialogue'|'walk'|'errand'|'lesson'|'lineup'|'match'
export type Subtitle=Readonly<{
  speakerId:string;name:string;text:string;channel:Channel;cause:number;tick:number;clip:string
}>
type Visible={speaker?:string;who?:string;label:string;phase:string;action?:string}

/** A content key for offline audio variants. The exporter checks collisions.
 * Identical lines from different actors must not share a recording. */
export function clipKey(speaker:string,text:string){
  let n=2166136261
  for(let i=0;i<text.length;i++)n=Math.imul(n^text.charCodeAt(i),16777619)
  return speaker+'.'+(n>>>0).toString(16).padStart(8,'0')
}

/** Only what the player can actually hear. No answer buttons, objectives,
 * hidden casts, queued lines or frame polling. This never starts audio. */
export class SubtitleChannel{
  private value:Subtitle|null=null
  constructor(private target:EventTarget){}
  get current(){return this.value}
  private publish(value:Subtitle|null){
    this.value=value
    this.target.dispatchEvent(new CustomEvent('wushan:subtitle',{detail:value}))
  }
  clear(){if(this.value)this.publish(null)}
  show(speakerId:string,name:string,text:string,channel:Channel,cause:number,tick:number){
    const old=this.value
    if(old&&old.cause===cause&&old.text===text&&old.speakerId===speakerId&&old.channel===channel&&old.tick<=tick)return
    this.publish(Object.freeze({speakerId,name,text,channel,cause,tick,clip:clipKey(speakerId,text)}))
  }
  goal(s:Social,v:Visible|undefined,tick:number){
    if(v?.speaker&&!v.action){
      if(v.phase==='story'&&s.journal?.cue)
        return this.show(s.journal.cue.who,v.speaker,v.label,'walk',s.journal.cue.cause,tick)
      if(v.phase==='errand'&&s.errands?.note?.who)
        return this.show(s.errands.note.who,v.speaker,v.label,'errand',s.errands.note.cause,tick)
      if(v.phase==='lesson'&&s.coaching)
        return this.show(s.coaching.host,v.speaker,v.label,'lesson',s.coaching.feedback??s.coaching.cause,tick)
      if(s.intro&&v.who&&v.who!=='player')
        return this.show(v.who,v.speaker,v.label,'lineup',s.intro.cause,tick)
    }
    this.clear()
  }
}
