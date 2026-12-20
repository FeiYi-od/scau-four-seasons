// SPDX-License-Identifier: MIT
import type {Activity} from '../../content/schema'
import type {Social} from '../community/state'

export type Story=NonNullable<Activity['story']>
export type Scene=Activity&{story:Story}
export type Page=Story['pages'][number]
export type Journey={
  at:number;next:number;line:number;cause:number
  wait?:number;missing?:number;blocked?:number;passed?:true;stalled?:true;arrived?:number
}
export type Chapter={
  id:string;page:string;history:{page:string;choice:string;cause:number;variant?:string}[]
  journey?:Journey;finished?:number;receipt?:number;recalled?:string[]
}
export type Journal={
  chapters:Record<string,Chapter>
  cue?:{story:string;who:string;tick:number;text:string;cause:number}
}

export function roots(n?:Journal){
  return n?[n.cue?.cause,...Object.values(n.chapters).flatMap(j=>[
    ...j.history.map(h=>h.cause),j.receipt,j.journey?.cause
  ])]:[]
}

export const storyPage=(s:Scene,key?:string)=>key?s.story.pages.find(p=>p.id===key)!:s.story.pages[0]

type Condition=NonNullable<Page['variants']>[number]['when']
/** Use a causal cutoff, not a time check. Two decisions can be made
 * during one tick; a later discovery cannot justify an earlier reply. */
export function remembers(s:Social,c:Condition,until:number){
  if('job' in c){
    const job=s.errands?.jobs?.[c.job]
    return job?.finished!==undefined&&job.receipt!==undefined&&job.receipt<until
  }
  if('story' in c){
    const list=s.journal?.chapters?.[c.story]?.history
    return Array.isArray(list)&&list.some(h=>h?.page===c.page&&h.cause<until&&(!c.choice||c.choice===h.choice))
  }
  const h=c.heard
  return !!s.contacts?.some(v=>v.who===h.who&&v.topic===h.topic&&v.cause<until&&(!h.choice||v.choice===h.choice))
}

export function take(p:Page,variant?:string){
  return variant?p.variants?.find(v=>v.id===variant):undefined
}
export function responses(p:Page,variant?:string){
  return take(p,variant)?.answers??p.answers
}
export function spoken(s:Social,p:Page,variant?:string,until=Infinity){
  return take(p,variant)?.text??(p.known&&remembers(s,{job:p.known.job},until)?p.known.text:p.text)
}
