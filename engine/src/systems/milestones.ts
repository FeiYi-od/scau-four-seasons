// SPDX-License-Identifier: MIT
import type {Fact} from '../kernel/events'
import type {World} from '../kernel/world'

export interface Milestone {
  readonly id:string
  readonly title:string
  readonly hint:string
  readonly group:string
  readonly event:string
  readonly goal?:number
  readonly secret?:string
  readonly accepts:(event:Fact,world:World)=>boolean
}
export interface Stamp {readonly count:number;readonly at?:number}
type Shelf=Pick<Storage,'getItem'|'setItem'>

/** One collection per browser and world, independent of a checkpoint's timeline.
 * Only bounded progress and first completion times leave the observer. */
export class Milestones{
  private readonly records=new Map<string,Stamp>()
  private readonly rules=new Map<string,Milestone[]>()
  private readonly storageKey:string
  private cursor=0
  private epoch=-1
  private changed=0
  get revision(){return this.changed}
  get persistent(){return !!this.storage}
  constructor(readonly list:readonly Milestone[],map:string,private storage?:Shelf,private now=Date.now){
    this.storageKey='wushan.milestones.1.'+map
    const ids=new Set<string>()
    for(const rule of list){
      const goal=rule.goal??1
      if(ids.has(rule.id)||!Number.isSafeInteger(goal)||goal<1)throw Error('Invalid milestone '+rule.id)
      ids.add(rule.id)
      const bucket=this.rules.get(rule.event)??[]
      bucket.push(rule)
      this.rules.set(rule.event,bucket)
    }
    this.refresh()
  }
  refresh(){
    let raw:string|null
    try{raw=this.storage?.getItem(this.storageKey)??null}catch{this.storage=undefined;return}
    if(!raw)return
    let data:unknown
    try{data=JSON.parse(raw)}catch{return}
    if(!data||typeof data!=='object')return
    for(const {id,goal=1} of this.list){
      if(!Object.hasOwn(data,id))continue
      const item=(data as Record<string,Stamp>)[id]
      if(!item||!Number.isSafeInteger(item.count)||item.count<=0||item.count>goal)continue
      const prev=this.records.get(id)
      if(item.count===goal){
        const at=item.at
        if(typeof at!=='number'||!Number.isSafeInteger(at)||at<=0||at>8640000000000000)continue
        if(!prev?.at||at<prev.at){this.records.set(id,{count:goal,at});this.changed++}
      }else if(!prev||item.count>prev.count){this.records.set(id,{count:item.count});this.changed++}
    }
  }
  stamp(id:string):Stamp{return this.records.get(id)??{count:0}}
  get earned(){return this.list.filter(rule=>this.stamp(rule.id).at)}
  /** Subscribe to committed, immutable facts only. Loading a checkpoint resets
   * the event cursor, never the collection. No per-frame or position log. */
  observe(world:World,batch:readonly Fact[]):Milestone[]{
    if(this.epoch!==world.events.epoch){
      this.epoch=world.events.epoch
      this.cursor=0
    }
    const awards:Milestone[]=[]
    let dirty=false
    for(const event of batch){
      if(event.id<=this.cursor)continue
      this.cursor=event.id
      const bucket=this.rules.get(event.type)
      if(!bucket||event.origin==='debug'||event.origin==='agent')continue
      for(const rule of bucket){
        if(this.stamp(rule.id).at||!rule.accepts(event,world))continue
        // A different tab may have earned this while this one was suspended.
        if(!dirty)this.refresh()
        const prev=this.stamp(rule.id)
        if(prev.at)continue
        const count=prev.count+1,done=count===(rule.goal??1)
        this.records.set(rule.id,done?{count,at:this.now()}:{count})
        if(done)awards.push(rule)
        this.changed++
        dirty=true
      }
    }
    if(dirty&&this.storage){
      try{this.storage.setItem(this.storageKey,JSON.stringify(Object.fromEntries(this.records)))}
      catch{this.storage=undefined}
    }
    return awards
  }
}
