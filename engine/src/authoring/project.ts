// A workspace publishes one pack at a time. Everything else is an input to
// compile(), including other authors' packages and the Blender adapters.
import {readdirSync} from 'node:fs'
import {join} from 'node:path'
import {z} from 'zod'
import {compile,hash,type Input} from '../content/compiler'
import {loadSources} from '../content/load'
import {PackSchema} from '../content/schema'
import {World} from '../kernel/world'
import {diagnose} from './diagnose'
import {editPack,fingerprints,formatPack,id,proposal,protectResidents,type Proposal} from './edits'
import {ensure,isKey,readTrial,rehearse} from './rehearse'
import {channelConflicts,channels} from './inventory'
import {digest,exclusive,folder,packPath,read,replace,sourceHash} from './storage'
import {inversePatch} from './inverse'

const sha=z.string().regex(/^[a-f0-9]{64}$/)
export const receiptSchema=z.strictObject({schema:z.literal(1),map:id,id,digest:sha})
export const inverseSchema=proposal.pick({schema:true,id:true,author:true,verify:true,budget:true}).extend({receipt:receiptSchema})
type Inverse=z.infer<typeof inverseSchema>
const revision=z.strictObject({version:sha,source:sha.nullable()})
export const planSchema=z.strictObject({
  schema:z.literal(1),proposal,base:revision,targets:z.record(z.string(),sha.nullable()),
  next:revision,proof:sha,digest:sha,inverseOf:receiptSchema.optional()
})
type Plan=z.infer<typeof planSchema>
const ledger=z.strictObject({
  plan:planSchema,original:z.string().nullable(),
  phase:z.enum(['preparing','committed','reverting','rolled-back']),
  committed:z.string(),reverted:z.string().optional()
})
type Entry=z.infer<typeof ledger>

export function verify(plan:Plan){
  const {digest:submitted,...body}=plan
  ensure(submitted===digest(body),'plan-mismatch')
  return plan
}
function events(row:Entry){
  const {plan,phase}=row,{id,author,map,pack}=plan.proposal
  const header={id,author,map,pack,digest:plan.digest,...(plan.inverseOf?{inverseOf:plan.inverseOf}: {})}
  const items=[{...header,type:phase==='preparing'?'content.preparing':'content.committed',at:row.committed,from:plan.base,to:plan.next}]
  if(phase==='rolled-back'||phase==='reverting')items.push({...header,type:'content.'+phase,at:row.reverted!,from:plan.next,to:plan.base})
  return items
}
function result(row:Entry){
  const event=events(row).at(-1)!
  return {receipt:{schema:1,map:event.map,id:event.id,digest:event.digest},event}
}

export class ContentWorkspace{
  private root:string
  private load:()=>Input[]
  constructor(readonly map:string,options?:{root:string;load:()=>Input[]}){
    ensure(isKey(map),'invalid-map')
    this.root=options?.root??process.cwd()
    this.load=options?.load??(()=>loadSources(map))
  }
  private journal(id:string){
    ensure(isKey(id),'invalid-transaction')
    return join(folder(this.root,'local','authoring'),this.map+'-'+hash(id)+'.json')
  }
  private current(pack:string){
    const file='content/packs/'+pack+'.json',path=packPath(this.root,pack)
    const original=read(path),inputs=this.load()
    const src=inputs.find(row=>(row.data as {id?:string})?.id===pack)
    ensure(!src||!src.generated&&src.file===file,'source-owned',{pack,source:src?.file})
    if(src)ensure(original!==null&&JSON.stringify(JSON.parse(original))===JSON.stringify(src.data),'source-conflict')
    else ensure(original===null,'path-conflict',{file})
    const data=src?PackSchema.parse(src.data):undefined
    const world=compile(inputs,this.map,{root:this.root})
    const base={version:world.version,source:sourceHash(original)}
    const stage=(next:string|null):Input[]=>[
      ...inputs.filter(row=>row!==src),
      ...(next===null?[]:[{file,data:JSON.parse(next)}])
    ]
    const withPack=(next:string|null)=>compile(stage(next),this.map,{root:this.root})
    return {path,file,original,data,world,base,stage,withPack}
  }
  private prepare(request:Proposal|Inverse,old?:Plan,rebase=false){
    const inverseOf='receipt' in request?request.receipt:old?.inverseOf
    const row=inverseOf&&this.available(inverseOf)
    const pack=row?.plan.proposal.pack??('pack' in request?request.pack:null)
    ensure(pack&&(!('map' in request)||request.map===this.map),'map-conflict')
    const trial=readTrial(request.verify??{steps:[{ticks:3}]})
    const c=this.current(pack)
    const inverse=row&&this.reverse(row,c.original)
    const tx=inverse?proposal.parse({schema:1,map:this.map,pack,id:request.id,author:request.author,
      edits:inverse.edits,verify:request.verify,budget:request.budget}):request as Proposal
    const targets=fingerprints(c.data,tx)
    if(old&&rebase){
      const conflicts=Object.keys(targets).filter(key=>targets[key]!==old.targets[key])
      ensure(!conflicts.length,'target-conflict',{conflicts,current:c.base})
    }else{
      const expected=old?.base.version??tx.version
      ensure(!expected||c.base.version===expected,'version-conflict',{expected,current:c.base})
      ensure(!old||old.base.source===c.base.source,'source-conflict',{current:c.base})
    }
    protectResidents(c.world,tx)
    const change=inverse??editPack(c.data,tx),{touched}=change
    const text='text' in change?change.text:formatPack(c.original,change.result,touched)
    const candidate=c.withPack(text)
    ensure(candidate.version!==c.world.version,'no-changes')
    const {warnings,...impact}=diagnose(c.world,candidate,touched,tx.budget)
    const findings=[...warnings,...channelConflicts(candidate,c.stage(text),channels(c.world))]
    for(const f of findings)ensure(f.severity!=='error',f.code,{...f.detail,ids:f.ids})
    const simulation=new World(candidate)
    try{
      const {snapshot,recording,history,changes,assertions}=rehearse(simulation,trial)
      const body={schema:1 as const,proposal:{...tx,version:c.base.version},
        base:c.base,targets,next:{version:candidate.version,source:sourceHash(text)},proof:digest({snapshot,history}),
        ...(inverseOf?{inverseOf}:{})}
      const plan={...body,digest:digest(body)}
      const review={plan,file:c.file,impact,changes,history,recording,assertions,warnings:findings,
        inverse:inverse&&{exact:inverse.exact,removePack:text===null}}
      return {original:c.original,path:c.path,text,review}
    }finally{simulation.dispose()}
  }
  preview(value:unknown){return this.prepare(proposal.parse(value)).review}
  inverse(value:unknown){
    const request=inverseSchema.parse(value)
    ensure(!read(this.journal(request.id)),'duplicate-transaction')
    return this.prepare(request).review
  }
  rebase(value:unknown){
    const plan=verify(planSchema.parse(value))
    return this.prepare(plan.proposal,plan,true).review
  }
  // Journal the inverse before publication. If completing the receipt fails,
  // restore exact bytes, conditional on the file still matching our write.
  private publish(path:string,next:string|null,row:Entry,previous:string|null,rollback:boolean){
    const file=this.journal(row.plan.proposal.id)
    const old=rollback?read(file):null
    const prepared=JSON.stringify(row)
    replace(file,prepared,sourceHash(old))
    try{replace(path,next,sourceHash(previous))}
    catch(error){
      replace(file,old,hash(prepared))
      throw error
    }
    try{
      row.phase=rollback?'rolled-back':'committed'
      replace(file,JSON.stringify(row),hash(prepared))
    }catch(error){
      // A conflicting external edit must preserve both the edit and the inverse.
      replace(path,previous,sourceHash(next))
      replace(file,old,hash(prepared))
      throw error
    }
    return result(row)
  }
  commit(value:unknown){
    const plan=verify(planSchema.parse(value))
    return exclusive(this.root,()=>{
      ensure(read(this.journal(plan.proposal.id))===null,'duplicate-transaction')
      const {original,path,text,review}=this.prepare(plan.proposal,plan)
      ensure(plan.digest===review.plan.digest,'plan-mismatch')
      const record:Entry={plan,original,phase:'preparing',committed:new Date().toISOString()}
      return {...this.publish(path,text,record,original,false),recording:review.recording}
    })
  }
  private entry(id:string){
    const bytes=read(this.journal(id))
    ensure(bytes,'unknown-transaction')
    return this.decode(bytes,this.journal(id))
  }
  private decode(bytes:string,path:string){
    const row=ledger.parse(JSON.parse(bytes)),plan=verify(row.plan)
    ensure(plan.proposal.map===this.map&&this.journal(plan.proposal.id)===path&&sourceHash(row.original)===plan.base.source,
      'journal-mismatch')
    return row
  }
  private available(receipt:Inverse['receipt']){
    ensure(receipt.map===this.map,'map-conflict')
    const row=this.entry(receipt.id)
    ensure(row.plan.digest===receipt.digest,'receipt-mismatch')
    ensure(row.phase==='committed','not-committed',{phase:row.phase})
    return row
  }
  private guardLaterWriters(row:Entry){
    const {plan}=row,tx=plan.proposal
    // Block later adoption of the same target even when two subsequent
    // edits happen to restore its previous JSON value (the ABA case).
    for(const candidate of this.entries()){
      const other=candidate.plan.proposal
      if(other.id===tx.id||candidate.committed<row.committed||candidate.phase==='rolled-back'||other.pack!==tx.pack)continue
      const conflicts=Object.keys(plan.targets).filter(key=>key!=='pack'&&Object.hasOwn(candidate.plan.targets,key))
      ensure(!conflicts.length,'target-conflict',{pack:tx.pack,conflicts,transaction:other.id,author:other.author})
    }
  }
  private reverse(row:Entry,source:string|null){
    const {plan}=row,tx=plan.proposal
    ensure(!plan.inverseOf,'use-rollback',{id:tx.id})
    this.guardLaterWriters(row)
    return inversePatch({tx,before:row.original,afterHash:plan.next.source},source)
  }
  // Multi-author integration is read only. Reconstruct the same inverse
  // locally, including optional whole-pack removal and original rule order.
  stageInverse(plan:Plan){
    ensure(plan.inverseOf,'missing-receipt')
    const row=this.available(plan.inverseOf)
    ensure(plan.proposal.pack===row.plan.proposal.pack,'plan-mismatch')
    const source=read(packPath(this.root,plan.proposal.pack))
    ensure(sourceHash(source)===plan.base.source,'source-conflict')
    const patch=this.reverse(row,source)
    ensure(digest(patch.edits)===digest(plan.proposal.edits)&&sourceHash(patch.text)===plan.next.source,'plan-mismatch')
    return patch.text===null?null:PackSchema.parse(JSON.parse(patch.text))
  }
  rollback(value:unknown){
    const receipt=receiptSchema.extend({map:z.literal(this.map)}).parse(value)
    return exclusive(this.root,()=>{
      const row=this.available(receipt),{plan}=row
      const c=this.current(plan.proposal.pack)
      ensure(c.base.version===plan.next.version,'version-conflict',{current:c.base})
      ensure(c.base.source===plan.next.source,'source-conflict',{current:c.base})
      this.guardLaterWriters(row)
      ensure(c.withPack(row.original).version===plan.base.version,'restore-conflict')
      row.phase='reverting';row.reverted=new Date().toISOString()
      return this.publish(c.path,row.original,row,c.original,true)
    })
  }
  history(id?:string){
    const describe=(row:Entry)=>({
      ...result(row),phase:row.phase,events:events(row),...(id?{plan:row.plan}:{})
    })
    if(id)return describe(this.entry(id))
    return Array.from(this.entries(),describe).sort((a,b)=>b.event.at.localeCompare(a.event.at))
  }
  // Each journal contains the old package bytes. Keep just one in memory.
  private *entries():Generator<Entry>{
    const dir=folder(this.root,'local','authoring')
    let names:string[]
    try{names=readdirSync(dir)}
    catch(error){
      if((error as NodeJS.ErrnoException).code==='ENOENT')return
      throw error
    }
    for(const name of names){
      if(!name.startsWith(this.map+'-')||!/^[a-f0-9]{64}\.json$/.test(name.slice(this.map.length+1)))continue
      const path=join(dir,name)
      yield this.decode(read(path)!,path)
    }
  }
}
