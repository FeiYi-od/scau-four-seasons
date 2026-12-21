// One logical index for discovery, dependency traversal and branch-to-branch
// comparisons. Only native WorldDef identifiers and source pointers leave it.
import {gzipSync} from 'node:zlib'
import {z} from 'zod'
import type {Input} from '../content/compiler'
import {activeModels} from '../content/modelRefs'
import type {Entity,Match,Pack,WorldDef} from '../content/schema'
import {cost} from './diagnose'
import {id} from './edits'
import {digest} from './storage'
import {ensure} from './rehearse'

export const apps=(d:WorldDef)=>d.apps??[]
export const compatibility=(d:WorldDef)=>d.compatibility??null
export const kinds=['entity','slot','activity','rule','path','asset','app','entry','milestone'] as const
type Node={kind:typeof kinds[number];name:string;value:unknown;host?:Entity;parent?:string}
export function nodes(d:WorldDef){
  const index=new Map<string,Node>()
  for(const e of d.entities){
    index.set(e.id,{kind:'entity',name:e.name,value:e,host:e})
    for(const slot of e.seat?.slots??[])
      index.set(e.id+'.'+slot.id,{kind:'slot',name:e.name,value:slot,host:e,parent:e.id})
  }
  for(const m of d.milestones??[])index.set(m.id,{kind:'milestone',name:m.title,value:m})
  for(const a of d.actions)index.set(a.id,{kind:'activity',name:a.title,value:a})
  for(const r of d.rules)index.set(r.id,{kind:'rule',name:r.on.type,value:r})
  for(const p of d.paths)index.set(p.id,{kind:'path',name:p.id,value:p})
  for(const [k,a] of Object.entries(d.models))index.set('asset.'+k,{kind:'asset',name:a.path,value:a})
  for(const a of apps(d)){
    index.set(a.id,{kind:'app',name:a.title,value:a})
    for(const entry of a.entries)index.set(a.id+'.'+entry.id,{kind:'entry',name:entry.title,value:entry,parent:a.id})
  }
  return index
}
export function packages(d:WorldDef,inputs:Input[]){
  const sources=new Map(inputs.filter(src=>(src.data as Pack).map===d.id).map(src=>[(src.data as Pack).id,src]))
  const rows=d.packs.map(id=>{
    const src=sources.get(id)!,p=src.data as Pack
    return {id,title:p.title,requires:p.requires??[],file:src.file,generated:!!src.generated,mount:src.mount,
      writable:!src.generated&&src.file==='content/packs/'+id+'.json',base:!!p.spawn}
  })
  return rows.map(row=>({...row,requiredBy:rows.filter(p=>p.requires.includes(row.id)).map(p=>p.id)}))
}
export function graph(d:WorldDef){
  const outgoing=new Map<string,string[]>()
  for(const [target,ids] of Object.entries(d.refs))for(const key of ids){
    if(!outgoing.has(key))outgoing.set(key,[])
    outgoing.get(key)!.push(target)
  }
  return {outgoing:(id:string)=>outgoing.get(id)??[],incoming:(id:string)=>d.refs[id]??[]}
}

// Flags and custom signals are not entity IDs. Keep their producers and
// consumers visible too, including reads made by a phone launcher.
export function channels(d:WorldDef){
  const records=new Map<string,{writers:string[];readers:string[]}>()
  function link(key:string,side:'writers'|'readers',id:string){
    const item=records.get(key)??{writers:[],readers:[]}
    if(!item[side].includes(id))item[side].push(id)
    records.set(key,item)
  }
  function listen(id:string,on:Match){
    if(on.type.startsWith('custom.'))link(on.type,'readers',id)
    if(on.type==='state.changed'&&typeof on.where?.key==='string')link('flag.'+on.where.key,'readers',id)
  }
  for(const r of d.rules){
    listen(r.id,r.on)
    if(r.when)link('flag.'+r.when.key,'readers',r.id)
    for(const op of r.do){
      if(op.op==='flag'||op.op==='increment'||op.op==='measure')link('flag.'+op.key,'writers',r.id)
      if(op.op==='signal')link(op.type,'writers',r.id)
    }
  }
  for(const a of d.actions){
    if(a.result)link('flag.'+a.result.key,'readers',a.id)
    if(a.progress)listen(a.id,a.progress)
    for(const s of a.steps??[])listen(a.id,s.on)
  }
  for(const m of d.milestones??[])listen(m.id,m.on)
  for(const app of apps(d))for(const e of app.entries){
    if(e.when)link('flag.'+e.when.key,'readers',app.id+'.'+e.id)
  }
  return Object.fromEntries(records)
}

export function channelConflicts(d:WorldDef,inputs:Input[],before:ReturnType<typeof channels>,after=channels(d)){
  const findings:{code:string;detail:Record<string,unknown>;ids:string[];severity:string}[]=[]
  function report(code:string,detail:Record<string,unknown>,ids:string[],severity='error'){
    findings.push({code,detail,ids,severity})
  }
  const types=new Map<string,{op:string;id:string}>()
  for(const r of d.rules)for(const op of r.do)if(op.op==='flag'||op.op==='increment'||op.op==='measure'){
    const earlier=types.get(op.key)
    const kind=op.op==='measure'?op.op+'/'+op.keep+'/'+op.field:op.op
    if(earlier&&earlier.op!==kind)report('state-kind-conflict',{key:op.key},[earlier.id,r.id])
    else types.set(op.key,{id:r.id,op:kind})
  }
  const deps=new Map(packages(d,inputs).map(p=>[p.id,new Set([p.id,...p.requires])]))
  for(const [key,row] of Object.entries(after)){
    if(!row.readers.length)continue
    if(!row.writers.length){
      const previous=before[key]?.writers??[]
      report('missing-provider',{key,previous},row.readers,previous.length?'error':'warning')
      continue
    }
    for(const reader of row.readers){
      const bound=deps.get(d.index[reader].pack)!
      if(!row.writers.some(id=>bound.has(d.index[id].pack)))
        report('undeclared-dependency',{key},[reader,...row.writers])
    }
  }
  return findings
}

// Count transfer objects using the build's cache keys: two tiles sharing
// identical geometry are one browser request. Excludes player, shell and LOD
// detail attachments. This cannot measure frame time or actual GPU residency.
export function resources(d:WorldDef){
  const items=new Map<string,number>()
  const logicBytes=gzipSync(JSON.stringify(d),{level:9}).byteLength
  items.set('definition.'+d.version,logicBytes)
  const media=(a:{path:string;sha256:string;bytes:number})=>items.set(a.path+'@'+a.sha256,a.bytes)
  const models=activeModels(d).map(([,m])=>m)
  for(const m of models)media(m)
  const a=d.atlas
  if(a){
    media(a.contact)
    if(a.navigation)media(a.navigation)
    if(a.cover)media(a.cover)
  }
  const total=()=>[...items.values()].reduce((n,b)=>n+b,0)
  const coreMapBytes=total()
  if(a)for(const texture of a.textures)media(texture)
  let largestPageBytes=0
  for(const page of a?.pages??[]){
    items.set('page.'+page[11],page[10])
    largestPageBytes=Math.max(largestPageBytes,page[10])
  }
  const counts={...cost(d),logicBytes,coreMapBytes,assetBytes:total(),largestPageBytes,
    atlasPages:a?.pages.length??0,contactFaces:a?.triangles??0,
    modelTriangles:models.reduce((n,m)=>n+m.triangles,0),
    rules:d.rules.length,actions:d.actions.length,apps:apps(d).length,milestones:d.milestones?.length??0,entities:d.entities.length}
  return {files:Object.fromEntries(items),counts}
}
const amount=z.number().int().nonnegative().safe()
const sha=z.string().regex(/^[a-f0-9]{64}$/)
const metrics=z.strictObject({
  dynamic:amount,props:amount,slots:amount,zonePairs:amount,logicBytes:amount,coreMapBytes:amount,
  assetBytes:amount,largestPageBytes:amount,atlasPages:amount,contactFaces:amount,modelTriangles:amount,
  rules:amount,actions:amount,apps:amount,milestones:amount.optional(),entities:amount
})
export const budgetSchema=metrics.extend({deltaBytes:amount,deltaPages:amount}).partial()
export const manifestSchema=z.strictObject({
  schema:z.literal(1),map:id,version:sha,compatibility:sha.nullable(),counts:metrics,
  packs:z.record(id,sha),objects:z.record(id,z.strictObject({pack:id,hash:sha})),
  channels:z.record(z.string(),z.strictObject({writers:z.array(id),readers:z.array(id)})),
  files:z.record(z.string(),amount),digest:sha
})
export type Manifest=z.infer<typeof manifestSchema>
export function manifest(d:WorldDef,inputs:Input[]):Manifest{
  const packs=Object.fromEntries(inputs.filter(row=>(row.data as Pack).map===d.id&&d.packs.includes((row.data as Pack).id))
    .map(row=>[(row.data as Pack).id,digest({data:row.data,mount:row.mount})]))
  const objects=Object.fromEntries([...nodes(d)].map(([id,n])=>[id,{
    pack:d.index[id].pack,hash:digest({kind:n.kind,value:n.value})
  }]))
  const body={schema:1 as const,map:d.id,version:d.version,compatibility:compatibility(d),packs,objects,channels:channels(d),...resources(d)}
  return {...body,digest:digest(body)}
}
export function delta(before:Manifest,after:Manifest){
  const {digest:stamp,...body}=before
  ensure(before.map===after.map&&stamp===digest(body),'baseline-mismatch')
  function diff<T>(a:Record<string,T>,b:Record<string,T>){
    return {
      added:Object.keys(b).filter(id=>!Object.hasOwn(a,id)).sort(),
      removed:Object.keys(a).filter(id=>!Object.hasOwn(b,id)).sort(),
      changed:Object.keys(b).filter(id=>Object.hasOwn(a,id)&&digest(a[id])!==digest(b[id])).sort()
    }
  }
  const fresh=Object.keys(after.files).filter(k=>before.files[k]!==after.files[k])
  const compatible=before.version===after.version||!!before.compatibility&&after.compatibility===before.compatibility
  return {before:before.version,after:after.version,compatible,packs:diff(before.packs,after.packs),
    objects:diff(before.objects,after.objects),previous:before.counts,
    costs:{...after.counts,deltaBytes:fresh.reduce((n,key)=>n+after.files[key],0),
      deltaPages:fresh.filter(k=>k.startsWith('page.')).length}}
}
