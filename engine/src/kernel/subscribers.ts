// SPDX-License-Identifier: MIT
import type {Rule} from '../content/schema'

type Field='subject'|'target'|'rule'|'key'
type Topic={fallback:Rule[];field?:Field;exact?:Map<string,Rule[]>;rank?:Map<Rule,number>}
type Address={type:string;subject:string;target?:string;data?:Record<string,unknown>}
const fields:Field[]=['subject','target','rule','key']

// Index a single discriminating literal per topic, leaving numeric ranges
// and all other predicates to the real matcher. Sparse topics stay arrays.
function partition(rows:Rule[]):Topic{
  if(rows.length<16)return {fallback:rows}
  let best=0,field:Field|undefined
  for(const k of fields){
    const counts=new Map<string,number>()
    let gain=0
    for(const {on} of rows){
      const tag=k==='subject'||k==='target'?on[k]:on.where?.[k]
      if(typeof tag!=='string')continue
      const n=counts.get(tag)??0
      // Sum of bucketSize * (total - bucketSize), updated in one pass.
      gain+=rows.length-2*n-1
      counts.set(tag,n+1)
    }
    if(gain>best){best=gain;field=k}
  }
  if(!field)return {fallback:rows}
  const fallback:Rule[]=[],exact=new Map<string,Rule[]>()
  for(const row of rows){
    const tag=field==='subject'||field==='target'?row.on[field]:row.on.where?.[field]
    if(typeof tag!=='string')fallback.push(row)
    else{
      const list=exact.get(tag)
      if(list)list.push(row)
      else exact.set(tag,[row])
    }
  }
  const rank=fallback.length?new Map(rows.map((r,i)=>[r,i])):undefined
  return {fallback,field,exact,rank}
}

export class Subscribers{
  private topics=new Map<string,Topic>()
  constructor(rules:readonly Rule[]){
    const grouped=new Map<string,Rule[]>()
    for(const r of rules){
      const list=grouped.get(r.on.type)
      if(list)list.push(r)
      else grouped.set(r.on.type,[r])
    }
    for(const [type,rows] of grouped)this.topics.set(type,partition(rows))
  }
  candidates(e:Address){
    const topic=this.topics.get(e.type)
    if(!topic)return
    const {field,fallback,rank}=topic
    if(!field)return fallback
    const tag=field==='subject'||field==='target'?e[field]:e.data?.[field]
    const exact=typeof tag==='string'?topic.exact!.get(tag):undefined
    if(!exact)return fallback.length?fallback:undefined
    if(!rank)return exact
    // Preserve declaration order, including when the final available
    // timer goes to a wildcard listener. No Cartesian cache of matches.
    const ordered:Rule[]=[]
    let j=0
    for(const row of exact){
      const at=rank.get(row)!
      while(j<fallback.length&&rank.get(fallback[j])!<at)ordered.push(fallback[j++])
      ordered.push(row)
    }
    while(j<fallback.length)ordered.push(fallback[j++])
    return ordered
  }
}
