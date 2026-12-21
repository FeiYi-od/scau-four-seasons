// SPDX-License-Identifier: MIT
import type {Match} from '../content/schema'
export type Origin='player'|'agent'|'rule'|'physics'|'system'|'debug'
export type Fact={id:number; tick:number; type:string; subject:string; target?:string;
  origin:Origin; cause?:number; data?:Record<string,unknown>}
export function matches(e:Fact,m:Partial<Match>){
  if(m.type&&m.type!==e.type||m.subject&&m.subject!==e.subject||m.target&&m.target!==e.target||m.origin&&m.origin!==e.origin)return false
  if(m.where)for(const [key,term] of Object.entries(m.where)){
    if(!e.data||!Object.hasOwn(e.data,key))return false
    const v=e.data[key]
    if(typeof term==='object'){
      if(!term||typeof v!=='number'||!Number.isFinite(v)||term.gte===undefined&&term.lte===undefined||
        v<(term.gte??-Infinity)||v>(term.lte??Infinity))return false
    }else if(v!==term)return false
  }
  return true
}

function lock(obj:unknown){
  if(obj&&typeof obj==='object'&&!Object.isFrozen(obj)){
    Object.freeze(obj)
    for(const v of Object.values(obj))lock(v)
  }
}

/** Retained range is (oldest-1, cursor]. A restore starts a different
 * timeline; clients can detect both cursor loss and a save being loaded. */
export class History {
  private records:Fact[]=[]
  private parents=new Map<number,Fact>()
  private retained=new Map<number,Fact>()
  private batch:Fact[]=[]
  private listeners=new Set<(events:readonly Fact[])=>void>()
  private sequence=0
  private revision=0
  private notifying=false
  get seq(){return this.sequence}
  get epoch(){return this.revision}
  constructor(readonly capacity=4096){
    if(!Number.isSafeInteger(capacity)||capacity<1||capacity>65536)throw Error('history-capacity')
  }
  emit(event:Omit<Fact,'id'>):Fact {
    if(this.notifying)throw Error('observer-read-only')
    if(event.cause!==undefined&&(!Number.isSafeInteger(event.cause)||event.cause<1||event.cause>this.seq))throw Error('invalid-cause')
    const fact={...event,data:event.data&&structuredClone(event.data),id:++this.sequence}
    lock(fact)
    this.batch.push(fact)
    return fact
  }
  flush():readonly Fact[]{
    if(this.notifying)throw Error('observer-read-only')
    if(!this.batch.length)return []
    const events=Object.freeze(this.batch)
    this.batch=[]
    this.records.push(...events)
    if(this.records.length>this.capacity)this.records.splice(0,this.records.length-this.capacity)
    this.notifying=true
    try{
      for(const fn of [...this.listeners]){
        try{fn(events)}catch(error){console.error('World observer failed',error)}
      }
    }finally{this.notifying=false}
    return events
  }
  subscribe(fn:(events:readonly Fact[])=>void){this.listeners.add(fn);return ()=>{this.listeners.delete(fn)}}
  since(cursor=0,filter?:Partial<Match>,limit=this.capacity){
    if(!Number.isSafeInteger(cursor)||cursor<0||!Number.isSafeInteger(limit)||limit<1||limit>65536)throw Error('invalid-cursor')
    const oldest=this.records[0]?.id??this.seq+1
    const end=this.records.at(-1)?.id??this.seq
    let next=end
    const events:Fact[]=[]
    for(const e of this.records){
      if(e.id<=cursor||filter&&!matches(e,filter))continue
      if(events.length===limit){next=events[events.length-1].id;break}
      events.push(e)
    }
    return {epoch:this.epoch,oldest,cursor:next,more:next<end,truncated:cursor<oldest-1||cursor>end,events}
  }
  private fact(id:number):Fact|undefined{
    const first=this.records[0]?.id??this.seq+1
    return this.records[id-first]??this.retained.get(id)??this.parents.get(id)
  }
  // Spend the bounded budget on active facts first. Following each chain
  // to its root before the next could starve a second, unrelated job.
  private lineage(ids:readonly (number|undefined)[]){
    const found=new Map<number,Fact>(),budget=256
    const add=(id?:number)=>{
      if(id===undefined||found.has(id))return
      const event=this.fact(id)
      if(event?.id===id)found.set(id,event)
    }
    for(const id of ids){
      if(found.size===budget)break
      add(id)
    }
    // Map iterators visit newly appended parents in breadth-first order.
    for(const event of found.values()){
      if(found.size===budget)break
      add(event.cause)
    }
    return found
  }
  /** Replace the active causes after flushing. Facts are already immutable.
   * A checkpoint's parents can also belong to other pending systems, so
   * they have a separate lifetime until the next restore. */
  retain(ids:readonly (number|undefined)[]):void{
    if(this.notifying)throw Error('observer-read-only')
    this.retained=this.lineage(ids)
  }
  /** Read provenance on the hot path without scanning the history for children. */
  automated(event:Fact){
    let current:Fact|undefined=event
    for(let n=0;current&&n<64;n++){
      if(current.origin==='agent'||current.origin==='debug')return true
      current=current.cause===undefined?undefined:this.fact(current.cause)
    }
    return false
  }
  /** Chronological causal path. An absent root is explicit, not inferred. */
  trace(id:number,limit=64){
    if(!Number.isSafeInteger(id)||id<1||!Number.isSafeInteger(limit)||limit<1||limit>256)throw Error('invalid-event')
    const oldest=this.records[0]?.id??this.seq+1
    const path:Fact[]=[]
    let next:number|undefined=id
    while(next!==undefined&&path.length<limit){
      const event:Fact|undefined=this.fact(next)
      if(!event||event.id!==next)break
      path.push(event);next=event.cause
    }
    const children=this.records.filter(e=>e.cause===id).map(e=>e.id)
    if(id<oldest&&(this.retained.size||this.parents.size)){
      for(const e of this.parents.values())if(e.id<oldest&&e.cause===id)children.push(e.id)
      for(const e of this.retained.values())if(e.id<oldest&&e.cause===id&&!this.parents.has(e.id))children.push(e.id)
      children.sort((a,b)=>a-b)
    }
    return {epoch:this.epoch,id,path:path.reverse(),missing:next??null,children}
  }
  // Save only the ancestors needed by pending simulation work. Loading
  // these must never publish old events, grant another reward or fill since().
  ancestors(causes:readonly (number|undefined)[]){
    const found=this.lineage(causes)
    return structuredClone([...found.values()].sort((a,b)=>a.id-b.id))
  }
  restore(seq:number,parents:Fact[]=[]){
    if(this.notifying)throw Error('observer-read-only')
    if(!Number.isSafeInteger(seq)||seq<0)throw Error('invalid-cursor')
    this.sequence=seq;this.revision++;this.records=[];this.batch=[]
    this.parents.clear();this.retained.clear()
    for(const e of parents){lock(e);this.parents.set(e.id,e)}
  }
}
