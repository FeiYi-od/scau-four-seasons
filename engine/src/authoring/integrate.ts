// A read-only merge gate for proposed edits and checked-out branches.
import {compile,CompileError,type Input} from '../content/compiler'
import type {Pack,WorldDef} from '../content/schema'
import {matches} from '../kernel/events'
import type {Save} from '../kernel/protocol'
import {replay} from '../kernel/replay'
import {World} from '../kernel/world'
import {assemble,batchLimits,batchSchema,order,type Claims} from './batch'
import {blocksTravel,retainedSupport,rules,space} from './diagnose'
import {inspectable} from './edits'
import {channelConflicts,delta,manifest,packages} from './inventory'
import {digest} from './storage'
import {EditError,ensure,rehearse,type Trial} from './rehearse'

const advice:Record<string,string>={
  'target-conflict':'Compare the two proposals and agree on one edit of this ID, including its slots.',
  'space-conflict':'Probe the contact position and change placement or dimensions.',
  'resident-path-blocked':'Check the blocking source. Route the walk around it, including the last leg back home.',
  'resident-kind':'Keep the resident ID for the same person. Use a new ID for an unrelated object.',
  'support-conflict':'Another object rests on this support. Relocate it or supply a replacement surface before removal.',
  'inverse-pack-conflict':'Stage one inverse for this pack and keep removed packs out of other edits.',
  'anchor-blocked':'Keep the arrival capsule clear and supported.',
  'missing-provider':'Keep a writer for every consumed flag or custom event when removing an add-on.',
  'missing-pack':'Restore the required pack or remove its dependants in the same review.',
  'missing-reference':'Restore the referenced ID or update every consumer before removing it.',
  'undeclared-dependency':'Add the provider to the consuming package requirements.',
  'rule-conflict':'Use disjoint event selectors, exclusive state guards or one owner.',
  'state-kind-conflict':'Assign a single state type to each key.',
  'signal-cycle':'Break the unguarded signal chain.',
  'rule-feedback':'Check the cycle period and cooldown in ticks. Rehearse the actual trigger and inspect its trace.',
  'rule.limit':'Trace the initiating event and the last rule. Check depth and outstanding timer budgets independently.',
  'cost-budget':'Review the per-map cost change and split or reduce the affected content.',
  'version-conflict':'Refresh discovery and rebase independent proposals.',
  'incompatible-save':'Keep the old contract or publish a migration with a new baseline.',
  'assertion-count':'Check the event IDs, relative tick interval, repeated emission and cooldown.',
  'assertion-order':'Compare the matched prefix with the next expected event and the allowed tick gap.',
  'assertion-cause':'Follow the observed cause IDs to the originating rule and compare the missing stage.',
  'assertion-state':'Inspect the final value and the last related facts for the identified entity or flag.',
  'expected-rejection':'This command succeeded. Check why its intended precondition no longer holds.',
  'unknown-assertion-event':'Refresh discovery and check the installed event producers.',
  'unknown-assertion-field':'Choose a scalar data field from the event catalog.',
  'unknown-assertion-origin':'Inspect the origins listed for this event.',
  'unknown-event-origin':'Use the origin of this event, which may differ from its cause.',
  'invalid-event-source':'Bind a matching water body or a rule that emits this fact.',
  'missing-event':'Replay ordinary inputs and inspect the last facts and actor position.'
}
function diagnostics(claims:Claims){
  const errors:Record<string,unknown>[]=[],warnings:Record<string,unknown>[]=[]
  let failed=0,advisories=0
  let inputs:Input[]=[],def:WorldDef|undefined
  function add(code:string,detail:Record<string,unknown>,ids:string[],files:string[]=[],severity='error'){
    const items=severity==='error'?errors:warnings
    if(severity==='error')failed++
    else advisories++
    if(items.length>=batchLimits.issues)return
    const sources=ids.map(key=>def?.index[key]).filter(x=>x!==undefined)
    const refs=[...new Set([...files,...sources.map(s=>s.file)])]
    const packs=new Set(sources.map(s=>s.pack))
    for(const src of inputs)if(refs.some(file=>[src.file,src.mount?.source].includes(file.split('#')[0]))||ids.includes((src.data as Pack).id))
      packs.add((src.data as Pack).id)
    if(typeof detail.pack==='string')packs.add(detail.pack)
    for(const id of ids){
      const tx=claims.owners.get(id)
      if(tx)packs.add(tx.pack)
    }
    const authors=claims.authors.filter(a=>packs.has(a.pack)||a.id===detail.check)
    items.push({code,severity,id:ids[0],related:ids.slice(1),packs:[...packs],authors,
      sources,files:refs,detail,hint:advice[code]})
  }
  function capture(error:unknown,extra:Record<string,unknown>={}){
    if(error instanceof CompileError){
      for(const i of error.issues)add(i.code,{message:i.message,...extra},i.objects,i.files)
    }else if(error instanceof EditError){
      const info={...error.detail,...extra}
      const many=Array.isArray(info.ids)?info.ids:Array.isArray(info.chain)?info.chain:[]
      const keys=[info.id,info.blockedBy,info.other,...many].filter((x):x is string=>typeof x==='string')
      add(error.code,info,[...new Set(keys)])
    }else throw error
  }
  // Bound the report, never the checks. Earlier advisories must not
  // suppress a later collision, failed proof or source conflict.
  function report(){
    const limit=batchLimits.issues,items=[...errors,...warnings]
    if(failed+advisories<=limit)return items
    const omittedErrors=Math.max(0,failed-(limit-1))
    const omittedWarnings=advisories-Math.max(0,limit-1-failed)
    return [...items.slice(0,limit-1),{code:'issue-budget',severity:omittedErrors?'error':'warning',
      detail:{limit,omittedErrors,omittedWarnings}}]
  }
  return {report,add,capture,bind(rows:Input[],d?:WorldDef){inputs=rows;def=d},failed:()=>failed>0}
}

export function prove(d:WorldDef,id:string,trial:Trial,checkpoint?:Save){
  const w=new World(d)
  try{
    if(checkpoint!==undefined)w.load(checkpoint)
    const {snapshot,history,recording,assertions}=rehearse(w,trial)
    const proof=digest({snapshot,history})
    ensure(proof===digest(replay(d,recording)),'replay-drift',{check:id})
    const evidence=trial.expect.map(query=>{
      const fact=history.events.find(e=>matches(e,query))!
      return {query,fact,path:w.events.trace(fact.id).path.map(e=>({id:e.id,type:e.type}))}
    })
    const start=checkpoint?{checkpoint:{tick:checkpoint.state.tick,seq:checkpoint.seq}}:{}
    return {id,...start,ticks:recording.ticks,events:history.events.length,proof,evidence,assertions,recording}
  }finally{w.dispose()}
}

export class IntegrationFailure extends Error{
  constructor(readonly issues:Record<string,unknown>[],readonly detail:Record<string,unknown>){super('integration-failed')}
}
export function integrate(map:string,source:Input[],input:unknown,root=process.cwd()){
  const batch=batchSchema.parse(input)
  const claims:Claims={authors:[],owners:new Map()}
  const diag=diagnostics(claims)
  const partial:Record<string,unknown>={schema:1,map}
  diag.bind(source)
  try{
    const current=compile(source,map,{root})
    diag.bind(source,current)
    const {inputs,budgets,trials}=assemble(current,source,batch,claims,root)
    diag.bind(inputs,current)
    const candidate=compile(inputs,map,{root,disabled:batch.disabled})
    diag.bind(inputs,candidate)
    const before=batch.baseline??manifest(current,source),after=manifest(candidate,inputs)
    const impact=delta(before,after),activation=order(candidate,inputs,claims.authors)
    Object.assign(partial,{version:candidate.version,impact,order:activation})
    if(batch.expected&&batch.expected!==candidate.version)
      diag.add('version-conflict',{expected:batch.expected,current:candidate.version},[])
    if(batch.requireCompatible&&!impact.compatible)
      diag.add('incompatible-save',{before:before.compatibility,after:after.compatibility},[])
    for(const {id,limits} of budgets)for(const [key,limit] of Object.entries(limits)){
      const actual=impact.costs[key as keyof typeof impact.costs]??0
      if(typeof limit==='number'&&actual>limit)diag.add('cost-budget',{check:id,key,actual,limit},[])
    }

    // Re-check the whole active rule graph. Two independently valid
    // contributions may write different values to one state or door.
    let feedback:ReturnType<typeof rules>=[]
    try{feedback=rules(candidate,new Set(candidate.rules.map(r=>r.id)))}catch(e){diag.capture(e)}
    for(const f of channelConflicts(candidate,inputs,before.channels,after.channels))diag.add(f.code,f.detail,f.ids,[],f.severity)
    const writable=new Set(packages(candidate,inputs).filter(p=>p.writable).map(p=>p.id))
    const previous=new Map(current.entities.map(e=>[e.id,e]))
    const inspect=candidate.entities.filter(e=>writable.has(candidate.index[e.id].pack)&&
      (e.resident?(!previous.has(e.id)||claims.owners.has(e.id)):inspectable(e)&&!!(e.body||e.anchor)))
    ensure(inspect.length<=batchLimits.inspected,'inspection-budget',{actual:inspect.length,limit:batchLimits.inspected})
    const w=new World(candidate)
    try{
      for(const e of inspect){
        try{space(w,e,previous.get(e.id))}catch(error){diag.capture(error)}
      }
      try{blocksTravel(w,current,inspect)}catch(error){diag.capture(error)}
      const changed=new Set([...claims.owners.keys(),...candidate.entities.filter(e=>
        !current.index[e.id]).map(e=>e.id),...current.entities.filter(e=>
        !candidate.index[e.id]).map(e=>e.id)])
      try{retainedSupport(w,current,changed)}catch(error){diag.capture(error)}
    }finally{w.dispose()}
    const checks:ReturnType<typeof prove>[]=[]
    Object.assign(partial,{inspected:inspect.length,checks})
    if(!diag.failed())for(const t of trials){
      try{checks.push(prove(candidate,t.id,t.trial))}catch(error){diag.capture(error,{check:t.id})}
    }
    for(const f of feedback)diag.add(f.code,f.detail,f.ids,[],f.severity)
    if(!diag.failed())return {schema:1,map,version:candidate.version,impact,order:activation,
      inspected:inspect.length,checks,issues:diag.report()}
  }catch(error){diag.capture(error)}
  throw new IntegrationFailure(diag.report(),partial)
}
