// SPDX-License-Identifier: MIT
// No renderer, Node, or schema compiler in the browser-facing evaluator.
import type {Match} from '../content/schema'
import {basketPair} from '../content/basket'
import {eventCatalog,invalidSelector} from '../kernel/catalog'
import {matches,type Fact} from '../kernel/events'
import type {World} from '../kernel/world'
import type {Assertion} from './edits'
import {EditError,ensure,fields,isKey,limits} from './contract'

const integer=(n:unknown,max:number)=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0&&n<=max
export function checkMatch(q:unknown):asserts q is Match{
  fields(q,['type','subject','target','origin','where'])
  ensure(isKey(q.type)&&[q.subject,q.target].every(k=>k===undefined||isKey(k)),'invalid-expectation')
  if(q.origin!==undefined)ensure(typeof q.origin==='string'&&
    ['player','agent','rule','physics','system','debug'].includes(q.origin),'invalid-expectation')
  if(q.where===undefined)return
  const tests=q.where
  ensure(tests&&typeof tests==='object'&&!Array.isArray(tests)&&Object.keys(tests).length<=12,'invalid-expectation')
  const number=(n:unknown):n is number=>typeof n==='number'&&Number.isFinite(n)&&Math.abs(n)<=1e5
  for(const [key,v] of Object.entries(tests)){
    ensure(isKey(key),'invalid-expectation')
    if(typeof v==='boolean'||typeof v==='string'&&v.length<=160||number(v))continue
    fields(v,['gte','lte'])
    ensure(Object.keys(v).length&&Object.values(v).every(number)&&
      Number(v.gte??-Infinity)<=Number(v.lte??Infinity),'invalid-expectation')
  }
}

export function readAssertions(value:unknown=[],ticks:number):Assertion[]{
  ensure(Array.isArray(value)&&value.length<=limits.assertions,'assertion-budget',limits)
  const ids=new Set<string>()
  for(const [index,a] of value.entries()){
    const detail={index}
    ensure(a&&typeof a==='object','invalid-assertion',detail)
    if(a.id!==undefined){
      ensure(isKey(a.id)&&!ids.has(a.id),'invalid-assertion-id',detail)
      ids.add(a.id)
    }
    switch(a.kind){
      case 'flag':
        fields(a,['id','kind','key','equals'])
        ensure(isKey(a.key)&&(a.equals===null||typeof a.equals==='boolean'||Number.isFinite(a.equals)),'invalid-assertion',detail)
        break
      case 'inBasket':
        fields(a,['id','kind','vehicle','item','equals'])
        ensure(isKey(a.vehicle)&&isKey(a.item)&&typeof a.equals==='boolean','invalid-assertion',detail)
        break
      case 'held':
        fields(a,['id','kind','equals'])
        ensure(a.equals===null||isKey(a.equals),'invalid-assertion',detail)
        break
      case 'gate':
        fields(a,['id','kind','entity','open'])
        ensure(isKey(a.entity)&&typeof a.open==='boolean','invalid-assertion',detail)
        break
      case 'count':
        fields(a,['id','kind','on','equals','ticks'])
        ensure(integer(a.equals,limits.events),'invalid-count',detail)
        checkMatch(a.on)
        break
      case 'order':case 'cause':
        fields(a,['id','kind','events','within','ticks',...(a.kind==='cause'?['from']:[])])
        ensure(a.from===undefined||a.from==='checkpoint','invalid-cause-origin',detail)
        ensure(Array.isArray(a.events)&&a.events.length>=2&&a.events.length<=limits.path,'path-budget',detail)
        ensure(a.within===undefined||integer(a.within,limits.ticks),'invalid-interval',detail)
        for(const q of a.events)checkMatch(q)
        break
      default:throw new EditError('invalid-assertion',detail)
    }
    if(a.ticks!==undefined){
      const t=a.ticks
      ensure(Array.isArray(t)&&t.length===2&&t.every(n=>integer(n,ticks)&&n>0)&&t[0]<=t[1],
        'invalid-assertion-window',{index,ticks})
    }
  }
  return value
}

/** Observed subjects need not be the rules that produced them. Include
 * declared writers even when a missing stage never emitted its fact. */
export function attribution(w:World,events:readonly Fact[],expected:Match[]=[]){
  const objects=new Set<string>()
  function add(id:unknown){
    if(typeof id==='string'&&Object.hasOwn(w.def.index,id)&&objects.size<32)objects.add(id)
  }
  for(const f of events){add(f.data?.rule);add(f.data?.water);add(f.subject);add(f.target)}
  for(const q of expected){
    add(q.where?.rule);add(q.where?.water);add(q.subject);add(q.target)
    if(q.type.startsWith('custom.')||q.type==='state.changed'&&typeof q.where?.key==='string'){
      for(const r of w.def.rules)if(r.do.some(op=>op.op==='signal'?op.type===q.type:
        (op.op==='flag'||op.op==='increment'||op.op==='measure')&&op.key===q.where?.key))add(r.id)
    }
  }
  const ids=[...objects]
  return {ids,sources:ids.map(id=>({id,...w.def.index[id]}))}
}

// Each prefix keeps the most recent feasible start. A later start always
// dominates an earlier one for the same suffix under an upper time bound.
// Read the parent's prefixes for causation, the previous fact's for order.
// Never reuse the same fact twice, even if it matches consecutive selectors.
function sequence(events:Fact[],test:Extract<Assertion,{events:Match[]}>,parents:Fact[]){
  const byId=new Map<number,Fact[][]>()
  let previous:Fact[][]=[],best:Fact[]=[]
  const first=events[0]?.id??Infinity
  for(const fact of parents.length?[...parents,...events]:events){
    const from=test.kind==='order'?previous:fact.cause?byId.get(fact.cause)??[]:[]
    const next=[...from]
    for(const [index,q] of test.events.entries()){
      // Checkpoint facts can explain new work, never substitute for it.
      if(fact.id<first&&index===test.events.length-1)continue
      const prefix=index?from[index-1]:[]
      if(!prefix||!matches(fact,q))continue
      const start=prefix[0]??fact
      if(test.within!==undefined&&fact.tick-start.tick>test.within)continue
      if(next[index]&&next[index][0].id>=start.id)continue
      const path=next[index]=[...prefix,fact]
      if(path.length===test.events.length)return path
      if(path.length>=best.length)best=path
    }
    if(test.kind==='order')previous=next
    else byId.set(fact.id,next)
  }
  return best
}

const brief=(e:Fact)=>({id:e.id,tick:e.tick,type:e.type,subject:e.subject,target:e.target,origin:e.origin,
  cause:e.cause,rule:e.data?.rule})
export function verifyAssertions(w:World,events:Fact[],base:number,checks:Assertion[],parents:Fact[]=[]){
  if(!checks.length)return []
  const catalog=eventCatalog(w.def)
  return checks.map((a,index)=>{
    const tag={index,id:a.id,kind:a.kind}
    const queries:Match[]=a.kind==='count'?[a.on]:'events' in a?a.events:[]
    const interval='ticks' in a?a.ticks:undefined
    const scope=interval?events.filter(e=>e.tick-base>=interval[0]&&e.tick-base<=interval[1]):events
    const fail=(code:string,detail:Record<string,unknown>,related:Fact[]=[])=>{
      throw new EditError(code,{assertion:tag,expected:a,...detail,...attribution(w,related,queries)})
    }
    // A typo in a forbidden event must not turn into a passing zero count.
    for(const q of queries){
      const kind=catalog[q.type]
      if(!Object.hasOwn(catalog,q.type))fail('unknown-assertion-event',{query:q})
      if(kind.origins&&q.origin&&!kind.origins.includes(q.origin))
        fail('unknown-assertion-origin',{query:q,origins:kind.origins})
      for(const [field,value] of Object.entries(q.where??{})){
        if(!kind.fields.includes(field))fail('unknown-assertion-field',{query:q,field,fields:kind.fields})
        const allowed=invalidSelector(kind,field,value)
        if(allowed)fail('invalid-assertion-value',{query:q,field,allowed})
      }
    }
    if(a.kind==='count'){
      const hits=scope.filter(e=>matches(e,a.on))
      const sample=hits.length<=8?hits:[...hits.slice(0,4),...hits.slice(-4)]
      const result={...tag,actual:hits.length,facts:sample.map(brief)}
      if(hits.length!==a.equals)fail('assertion-count',{actual:result.actual,facts:result.facts},sample)
      return {...result,...attribution(w,sample,queries)}
    }
    if('events' in a){
      const prior=a.kind==='cause'&&a.from==='checkpoint'?parents:[]
      const path=sequence(scope,a,prior),missing=queries[path.length]
      const describe=(f:Fact)=>f.tick<=base?{...brief(f),from:'checkpoint'}:brief(f)
      if(missing){
        const exact=scope.filter(e=>matches(e,missing))
        const nearby=(exact.length?exact:scope.filter(e=>e.type===missing.type)).slice(-3)
        const traces=nearby.map(e=>w.events.trace(e.id,32))
        fail(a.kind==='cause'?'assertion-cause':'assertion-order',{
          missingIndex:path.length,missing,prefix:path.map(describe),observed:nearby,
          traces:traces.map(t=>({id:t.id,missing:t.missing,path:t.path.map(describe)}))
        },[...path,...traces.flatMap(t=>t.path)])
      }
      return {...tag,facts:path.map(describe),elapsed:path.at(-1)!.tick-path[0].tick,...attribution(w,path,queries)}
    }
    let actual:unknown,ok:boolean
    if(a.kind==='flag'){
      actual=Object.hasOwn(w.state.flags,a.key)?w.state.flags[a.key]:null
      ok=actual===a.equals
      queries.push({type:'state.changed',where:{key:a.key}})
    }else if(a.kind==='inBasket'){
      const {vehicle,item}=a
      queries.push({type:'basket.entered',subject:vehicle,target:item},{type:'basket.left',subject:vehicle,target:item})
      if(!basketPair(w.defs.get(vehicle),w.defs.get(item)))fail('invalid-basket-pair',{vehicle,item})
      actual=w.basketContents(vehicle).includes(item)
      ok=actual===a.equals
    }else if(a.kind==='gate'){
      const door=w.state.gates[a.entity]
      actual=door??null;ok=!!door&&!door.dir&&!door.blocked&&door.fraction===Number(a.open)
      queries.push({type:'gate.'+(a.open?'opened':'closed'),subject:a.entity})
    }else{
      actual=w.actor.held;ok=actual===a.equals
      queries.push({type:'grip.taken',target:a.equals??undefined})
    }
    const nearby=events.filter(e=>a.kind==='gate'?e.subject===a.entity&&e.type.startsWith('gate.'):
      a.kind==='held'?e.type.startsWith('grip.'):queries.some(q=>matches(e,q))).slice(-4)
    if(!ok)fail('assertion-state',{actual,observed:nearby},nearby)
    return {...tag,actual,facts:nearby.map(brief),...attribution(w,nearby,queries)}
  })
}
