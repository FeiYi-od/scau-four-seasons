// SPDX-License-Identifier: MIT
import {publishes,unconditionalSignal} from '../content/emissions'
import type {Rule,WorldDef} from '../content/schema'
import {HZ} from '../kernel/protocol'
import {ruleLimits} from '../kernel/rules'
import {Subscribers} from '../kernel/subscribers'
import {ensure} from './contract'

export const delayTicks=(r:Rule)=>Math.max(1,Math.round((r.delay??0)*HZ))
const cooldownTicks=(r:Rule)=>Math.round((r.cooldown??0)*HZ)

// Only inspect feedback through declared signals and state writes. A
// configured threshold, one-shot flag or other changing value can stop a
// route. Do not turn a possible interaction into a publication veto.
function feeds(from:Rule,to:Rule){
  const on=to.on
  if(!publishes(from,on))return false
  const depth=on.where?.depth
  if(depth!==undefined&&(typeof depth!=='object'||(depth.lte??Infinity)<ruleLimits.depth))return false
  const guard=to.when
  if(guard&&from.do.some(e=>e.op==='flag'&&e.key===guard.key&&e.value!==guard.equals))return false
  if(on.type==='state.changed'&&on.where?.value!==undefined){
    return from.do.some(e=>e.op==='flag'&&e.value===on.where?.value&&
      (on.where?.key===undefined||e.key===on.where.key))
  }
  return true
}
export function feedback(d:WorldDef,changed:Rule[]){
  const warnings:{code:string;severity:'warning';ids:string[];detail:Record<string,unknown>}[]=[]
  if(!changed.length)return warnings
  const subscribers=new Subscribers(d.rules.filter(r=>r.on.type==='state.changed'||r.on.type.startsWith('custom.')))
  const edges=new Map<string,Rule[]>()
  function outgoing(r:Rule){
    const cached=edges.get(r.id)
    if(cached)return cached
    const candidates=new Set<Rule>()
    for(const op of r.do){
      const address=op.op==='signal'?
        {type:op.type,subject:op.subject??r.id,target:op.target,data:{rule:r.id}}:
        op.op==='flag'||op.op==='increment'||op.op==='measure'?
          {type:'state.changed',subject:r.id,data:{rule:r.id,key:op.key}}:null
      if(address)for(const next of subscribers.candidates(address)??[])candidates.add(next)
    }
    const list=[...candidates].filter(next=>feeds(r,next))
    edges.set(r.id,list)
    return list
  }

  function scan(strict:boolean){
    const complete=new Set<string>(),active=new Map<string,number>(),stack:Rule[]=[]
    function visit(r:Rule){
      // Stop expanding speculative paths beyond the executable depth.
      // Dense graphs of wildcard listeners must not flood CI reports.
      if(!strict&&(warnings.length>=8||stack.length>ruleLimits.depth))return
      if(complete.has(r.id))return
      const head=active.get(r.id)
      if(head!==undefined){
        const loop=stack.slice(head),ids=loop.map(n=>n.id),chain=[...ids,r.id]
        ensure(!strict,'signal-cycle',{chain})
        const period=loop.reduce((sum,n)=>sum+delayTicks(n),0)
        // The runtime compares tick < cooldown. At equality the next
        // traversal is eligible. Each delay is rounded separately.
        if(loop.some(n=>cooldownTicks(n)>period))return
        const steps=loop.map(n=>({id:n.id,event:n.on.type,delay:delayTicks(n),cooldown:cooldownTicks(n)}))
        warnings.push({code:'rule-feedback',severity:'warning',ids,detail:{chain,period,steps,
          depth:ruleLimits.depth,sources:ids.map(id=>d.index[id])}})
        return
      }
      active.set(r.id,stack.length);stack.push(r)
      for(const next of outgoing(r))if(!strict||unconditionalSignal(next))visit(next)
      stack.pop();active.delete(r.id);complete.add(r.id)
    }
    changed.forEach(visit)
  }
  // Run these independently so a guarded route never masks an existing
  // unguarded signal cycle when the two routes share a vertex.
  scan(true)
  scan(false)
  return warnings
}
