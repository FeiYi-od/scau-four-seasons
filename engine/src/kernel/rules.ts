import type {WorldDef,Rule} from '../content/schema'
import {matches,type Fact} from './events'
import {HZ,type Causes,type TravelState} from './protocol'
import {Subscribers} from './subscribers'

export const ruleLimits={depth:16,timers:512} as const
export function consequenceDepth(e:Fact){
  // Only rule effects carry a chain depth. A weather transition can
  // complete or be interrupted later under another origin. Physical
  // facts (e.g. a footstep or dive) report immersion in metres.
  const linked=e.origin==='rule'||e.type==='weather.changed'||e.type==='weather.interrupted'
  return linked?Number(e.data?.depth??0)+1:1
}
export function ruleLimit(s:TravelState,r:Rule,depth:number){
  return depth>ruleLimits.depth?'depth':s.timers.length+r.do.length>ruleLimits.timers?'timers':null
}

/** Rules never recurse into publishers. Every consequence has a later tick
 * and a traceable cause. Work and chain length are bounded independently. */
export class Rules{
  private dispatch:Subscribers
  constructor(def:WorldDef){
    this.dispatch=new Subscribers(def.rules)
  }
  schedule(s:TravelState,events:readonly Fact[],causes?:Causes){
    for(const e of events){
      const listeners=this.dispatch.candidates(e)
      if(!listeners)continue
      const depth=consequenceDepth(e)
      for(const r of listeners){
        if(!matches(e,r.on)||s.tick<(s.cooldowns[r.id]??0))continue
        if(r.when&&s.flags[r.when.key]!==r.when.equals)continue
        const reason=ruleLimit(s,r,depth)
        if(reason){
          if(causes)causes.rule={event:e.id,reason}
          return r.id
        }
        const at=s.tick+Math.max(1,Math.round((r.delay??0)*HZ))
        for(const effect of r.do){
          const job={at,rule:r.id,effect,cause:e.id,depth}
          if(effect.op==='measure'){
            const sample=e.data?.[effect.field]
            // Capture the scalar now. An optional/missing measurement is
            // never a zero score, even after the event journal rolls over.
            if(typeof sample==='number'&&Number.isFinite(sample))s.timers.push({...job,sample})
          }else s.timers.push(job)
        }
        if(r.cooldown)s.cooldowns[r.id]=s.tick+Math.round(r.cooldown*HZ)
      }
    }
    return null
  }
}
