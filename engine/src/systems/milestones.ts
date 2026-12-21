// SPDX-License-Identifier: MIT
import type {MilestoneSpec} from '../content/schema'
import type {Fact} from '../kernel/events'
import type {World} from '../kernel/world'
import {MilestoneInput} from './milestoneInput'

export interface Milestone extends Readonly<Omit<MilestoneSpec,'on'|'proof'>> {
  readonly event:string
  readonly accepts:(event:Fact,world:World)=>boolean
}
export interface Stamp {readonly count:number;readonly at?:number}
type Shelf=Pick<Storage,'getItem'|'setItem'>
const empty:Stamp=Object.freeze({count:0})
const keyPattern=/^[a-z][a-zA-Z0-9_-]*(?:\.[a-zA-Z0-9_-]+)*$/
const timestamp=(n:unknown):n is number=>typeof n==='number'&&Number.isSafeInteger(n)&&n>0&&n<=8640000000000000

/** One local collection per world. Checkpoints and replays do not own it.
 * Only bounded counts and the first completion time are stored. No path,
 * profile, roster or input history is persisted or sent to a service. */
export class Milestones{
  private readonly records=new Map<string,Stamp>()
  private readonly goals=new Map<string,number>()
  private readonly rules=new Map<string,Milestone[]>()
  readonly storageKey:string
  private cursor=0
  private epoch=-1
  private controls=new MilestoneInput()
  private changed=0
  get revision(){return this.changed}
  get persistent(){return !!this.storage}
  constructor(readonly list:readonly Milestone[],map:string,private storage?:Shelf,private now=Date.now){
    this.storageKey='wushan.milestones.1.'+map
    for(const rule of list){
      const goal=rule.goal??1
      if(!keyPattern.test(rule.id)||rule.id.length>100||this.goals.has(rule.id)||!Number.isSafeInteger(goal)||goal<1||goal>10000)
        throw Error('Invalid milestone '+rule.id)
      this.goals.set(rule.id,goal)
      const bucket=this.rules.get(rule.event)??[]
      bucket.push(rule)
      this.rules.set(rule.event,bucket)
    }
    this.refresh()
  }
  private merge(raw:string|null){
    if(!raw)return
    let data:unknown
    try{data=JSON.parse(raw)}catch{return}
    if(!data||typeof data!=='object'||Array.isArray(data))return
    for(const [id,value] of Object.entries(data)){
      // An optional pack may be absent in this build. Preserve its receipts
      // across writes, without listing them or counting them towards totals.
      if(id.length>100||!keyPattern.test(id)||!value||typeof value!=='object'||Array.isArray(value))continue
      const {count,at}=value as Stamp
      if(!Number.isSafeInteger(count)||count<1||count>10000)continue
      const prev=this.records.get(id),goal=this.goals.get(id)
      if(at!==undefined){
        if(!timestamp(at)||prev?.at&&prev.at<=at)continue
        this.records.set(id,Object.freeze({count:goal??count,at}))
      }else{
        if(goal!==undefined&&count>=goal||prev?.at||prev&&count<=prev.count)continue
        this.records.set(id,Object.freeze({count}))
      }
      if(goal!==undefined)this.changed++
    }
  }
  refresh(){
    try{this.merge(this.storage?.getItem(this.storageKey)??null)}
    catch{this.storage=undefined}
  }
  private save(){
    if(!this.storage)return
    try{this.storage.setItem(this.storageKey,JSON.stringify(Object.fromEntries(this.records)))}
    catch{this.storage=undefined}
  }
  /** A storage event can be late. Merge the event AND the latest value;
   * repair a concurrent overwrite once, without replaying any celebration. */
  sync(raw:string|null){
    if(!this.storage||!raw)return
    this.merge(raw)
    let current:string|null
    try{current=this.storage.getItem(this.storageKey)}catch{this.storage=undefined;return}
    if(!current)return
    if(current!==raw)this.merge(current)
    let data:Record<string,Stamp>
    try{data=JSON.parse(current)}catch{return}
    if(!data||typeof data!=='object'||Array.isArray(data))return
    for(const [id,stamp] of this.records){
      const other=Object.hasOwn(data,id)?data[id]:undefined
      if(!other||(stamp.at?(!timestamp(other.at)||stamp.at<other.at):!other.at&&stamp.count>other.count)){
        this.save();return
      }
    }
  }
  stamp(id:string):Stamp{return this.goals.has(id)?this.records.get(id)??empty:empty}
  get earned(){return this.list.filter(rule=>this.stamp(rule.id).at)}
  /** Player-facing, serializable view. Do not leak a secret via its id,
   * artwork, counter, predicate, location or accessibility label. */
  describe(){
    return this.list.map(m=>{
      const {at,count}=this.stamp(m.id),rarity=m.rarity??'normal'
      if(m.secret&&!at)return {group:m.group,hidden:true,hint:m.secret,rarity}
      return {id:m.id,group:m.group,title:m.title,hint:m.hint,hidden:false,rarity,
        icon:m.icon??'medal',guide:m.guide??null,count,goal:m.goal??1,at:at??null}
    })
  }
  /** Consume committed, immutable facts once per timeline. */
  observe(world:World,batch:readonly Fact[]):Milestone[]{
    if(this.epoch!==world.events.epoch){
      this.epoch=world.events.epoch
      this.cursor=0
      this.controls=new MilestoneInput()
    }
    const awards:Milestone[]=[]
    let dirty=false
    for(const event of batch){
      if(event.id<=this.cursor)continue
      this.cursor=event.id
      const bucket=this.rules.get(event.type)
      if(this.controls.blocked(world,event,!!bucket)||!bucket)continue
      for(const rule of bucket){
        if(this.stamp(rule.id).at||!rule.accepts(event,world))continue
        if(!dirty)this.refresh()
        const prev=this.stamp(rule.id)
        if(prev.at)continue
        const count=prev.count+1,done=count===(rule.goal??1)
        this.records.set(rule.id,Object.freeze(done?{count,at:this.now()}:{count}))
        if(done)awards.push(rule)
        this.changed++
        dirty=true
      }
    }
    this.controls.trim(world,this.cursor)
    if(dirty)this.save()
    return awards
  }
}
