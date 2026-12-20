// Merge proposals in memory. This API never writes several packages and
// calls the result atomic. Git owns the publication of a multi-file change.
import {z} from 'zod'
import type {Input} from '../content/compiler'
import {AddonSchema,MountSchema,mountAddon} from '../content/addons'
import {PackSchema,type Pack,type WorldDef} from '../content/schema'
import {editPack,fingerprints,id,proposal,protectResidents,verification} from './edits'
import {budgetSchema,manifestSchema,packages} from './inventory'
import {ContentWorkspace,planSchema,verify} from './project'
import {ensure,readTrial} from './rehearse'
import {digest,packPath,read,sourceHash} from './storage'

const revision=z.string().regex(/^[0-9a-f]{64}$/)
const addition=z.strictObject({schema:z.literal(1),id,author:proposal.shape.author,
  package:PackSchema,verify:verification.optional()})
const binding=z.strictObject({schema:z.literal(1),id,author:proposal.shape.author,
  mount:MountSchema,addon:AddonSchema,verify:verification.optional()})
export const batchSchema=z.strictObject({
  schema:z.literal(1),map:id.optional(),base:revision.optional(),expected:revision.optional(),
  baseline:manifestSchema.optional(),requireCompatible:z.boolean().optional(),
  changes:z.array(z.union([proposal,planSchema,addition,binding])).max(16).optional(),
  disabled:z.array(id).max(32).optional(),budget:budgetSchema.optional(),
  checks:z.array(verification.extend({id})).max(8).optional()
})
export type Batch=z.infer<typeof batchSchema>
export type Author={id:string;author:string;pack:string}
export type Claims={owners:Map<string,Author>;authors:Author[]}
export const batchLimits={changes:16,edits:256,ticks:7200,checks:8,inspected:1024,issues:64}

// A package may be created and extended in the same review. Dependencies
// are checked once on the complete candidate by the engine's own compiler.
export function assemble(d:WorldDef,inputs:Input[],batch:Batch,claims:Claims,root:string){
  ensure(!batch.map||batch.map===d.id,'map-conflict')
  ensure(!batch.base||batch.base===d.version,'version-conflict',{expected:batch.base,current:d.version})
  const disabled=new Set(batch.disabled)
  for(const pack of disabled)ensure(d.packs.includes(pack),'unknown-pack',{pack})
  const sources=new Map(inputs.map(row=>[(row.data as Pack).id,row]))
  const inverses=new Map<string,Pack|null>()
  const txs=(batch.changes??[]).map(row=>{
    const plan='proposal' in row?verify(row):undefined
    const tx='proposal' in row?row.proposal:row
    const pack='package' in tx?tx.package.id:'mount' in tx?tx.mount.addon:tx.pack
    const create='package' in tx||'mount' in tx||!!tx.create
    const actor={pack,id:tx.id,author:tx.author}
    ensure(!claims.authors.some(a=>a.id===actor.id),'duplicate-transaction',{transaction:actor.id})
    claims.authors.push(actor)
    ensure(('package' in tx?tx.package.map:'mount' in tx?tx.mount.map:tx.map)===d.id,'map-conflict',{pack})
    ensure(!disabled.has(pack),'disabled-target',{pack})
    const version='version' in tx?tx.version:undefined
    ensure(!version||version===d.version,'version-conflict',{pack,expected:version,current:d.version})
    if(plan){
      const source=sources.get(pack)
      ensure(plan.base.version===d.version,'version-conflict',{pack})
      ensure(plan.base.source===sourceHash(read(packPath(root,pack))),'source-conflict',{pack})
      const before=source&&PackSchema.parse(source.data)
      ensure(digest(plan.targets)===digest(fingerprints(before,plan.proposal)),'target-conflict',{pack})
      if(plan.inverseOf){
        ensure(!inverses.has(pack),'inverse-pack-conflict',{pack})
        inverses.set(pack,new ContentWorkspace(d.id,{root,load:()=>inputs}).stageInverse(plan))
      }
    }
    return {actor,pack,tx,create,inverse:!!plan?.inverseOf}
  }).sort((a,b)=>Number(b.inverse)-Number(a.inverse)||Number(b.create)-Number(a.create)||(a.tx.id<b.tx.id?-1:1))
  claims.authors=txs.map(t=>t.actor)
  const edits=txs.reduce((n,{tx})=>n+('edits' in tx?tx.edits.length:1),0)
  ensure(edits<=batchLimits.edits,'edit-budget',{edits})
  for(const {actor,tx,pack,inverse} of txs){
    const src=sources.get(pack),file='content/packs/'+pack+'.json'
    ensure(inverse||inverses.get(pack)!==null,'inverse-pack-conflict',{pack})
    if('mount' in tx){
      ensure(!src,'pack-exists',{pack})
      const path='content/installs/'+d.id+'.'+pack+'.json'
      const origin='content/addons/'+pack+'.json'
      sources.set(pack,mountAddon(tx.mount,tx.addon,path,origin))
      continue
    }
    ensure(!src||!src.generated&&src.file===file,'source-owned',{pack,source:src?.file})
    if(!src)ensure(read(packPath(root,pack))===null,'path-conflict',{file})
    let data:Pack
    if('package' in tx){
      ensure(!src,'pack-exists',{pack})
      data=tx.package
    }else{
      protectResidents(d,tx)
      const keys=new Set(tx.edits.map(op=>'value' in op?op.value.id:op.id))
      for(const key of keys){
        const other=claims.owners.get(key)
        ensure(!other,'target-conflict',{id:key,pack,authors:[other,actor]})
        claims.owners.set(key,actor)
      }
      if(inverse){
        const restored=inverses.get(pack)
        if(!restored){sources.delete(pack);continue}
        data=restored
      }else data=editPack(src&&PackSchema.parse(src.data),tx).result
    }
    sources.set(pack,{file,data})
  }
  const checks=[
    ...txs.flatMap(({tx})=>tx.verify?[{id:tx.id,...tx.verify}]:[]),
    ...batch.checks??[]
  ]
  if(!checks.length)checks.push({id:'check.start',steps:[{ticks:3}]})
  ensure(new Set(checks.map(c=>c.id)).size===checks.length,'duplicate-check')
  const trials=checks.map(({id,...body})=>({id,trial:readTrial(body)}))
  const ticks=trials.reduce((n,t)=>n+t.trial.steps.reduce((v,s)=>v+s.ticks,0),0)
  ensure(ticks<=batchLimits.ticks,'batch-step-budget',{ticks})
  const budgets=txs.flatMap(({tx})=>'budget' in tx&&tx.budget?[{id:tx.id,limits:tx.budget}]:[])
  if(batch.budget)budgets.push({id:'batch',limits:batch.budget})
  return {inputs:[...sources.values()],trials,budgets}
}
export function order(d:WorldDef,inputs:Input[],authors:Author[]){
  const rows=packages(d,inputs),byId=new Map(rows.map(r=>[r.id,r])),done=new Set<string>()
  const ordered:(typeof rows[number]&{authors:Author[]})[]=[]
  // The compiler has already rejected missing or cyclic pack dependencies.
  function add(pack:string){
    if(done.has(pack))return
    const p=byId.get(pack)!
    for(const dep of p.requires)add(dep)
    done.add(pack)
    ordered.push({...p,authors:authors.filter(a=>a.pack===pack)})
  }
  for(const p of rows)if(p.base)add(p.id)
  for(const p of rows)add(p.id)
  return ordered
}
