// JSON-only headless client. Uses exactly the player queue, with agent origin.
import {readSync} from 'node:fs'
import {PackSchema,PortraitPatchSchema} from '../src/content/schema'
import {roster} from '../src/systems/community/portraits'
import {compile,packSchema} from '../src/content/compiler'
import {AddonSchema,MountSchema} from '../src/content/addons'
import {eventCatalog} from '../src/kernel/catalog'
import {availableAddons,loadSources as loadEngine} from '../src/content/load'
import {communityInputs} from '../src/content/community'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import {characterDirectory} from '../src/systems/characterDirectory'
import {fleetKinds,fleetLimits,vehicleDirectory} from '../src/systems/vehicleDirectory'
import {specs,type Save} from '../src/kernel/protocol'
import {replay} from '../src/kernel/replay'
import {ContentWorkspace,inverseSchema,planSchema,receiptSchema} from '../src/authoring/project'
import {probeSchema,runSchema,spaceSchema} from '../src/authoring/requests'
import {schema,verification} from '../src/authoring/edits'
import {batchLimits,batchSchema} from '../src/authoring/batch'
import {context,contextSchema,discover} from '../src/authoring/discovery'
import {mapComponents,mapComponentsRequest} from '../src/adapters/mapComponents'
import {mapArt,mapArtRequest} from '../src/adapters/mapArt'
import {mapLibrary,mapLibraryRequest} from '../src/adapters/mapLibrary'
import {mapAscent,mapAscentRequest} from '../src/adapters/mapAscent'
import {mapModels,mapModelsRequest} from '../src/adapters/mapModels'
import {mapGeometry,mapGeometryRequest} from '../src/adapters/mapGeometry'
import {mapGround,mapGroundRequest} from '../src/adapters/mapGround'
import {parts,partsRequest} from '../src/authoring/parts'
import {manifest,manifestSchema} from '../src/authoring/inventory'
import {integrate,prove} from '../src/authoring/integrate'
import {ci,ciSchema,repositoryManifest} from '../src/authoring/ci'
import {limits,readTrial,commandFrames} from '../src/authoring/rehearse'
import {runLimits} from '../src/authoring/contract'
import {z} from 'zod'
import {dropRequest,dropTest} from '../src/authoring/drop'
import {placement,placementSchema} from '../src/authoring/placement'

const placementRequest=placementSchema.extend({snapshot:z.record(z.string(),z.unknown()).optional()})

const portraitRequest=z.strictObject({
  id:PackSchema.shape.entities.element.shape.id,appearance:PortraitPatchSchema.nullable(),
  version:z.string().optional(),snapshot:z.record(z.string(),z.unknown()).optional()
})
const fleetRequest=z.strictObject({
  text:z.string().max(fleetLimits.text).optional(),
  kind:z.enum(fleetKinds).optional(),
  recent:z.boolean().optional(),
  offset:z.number().int().nonnegative().optional(),
  limit:z.number().int().min(1).max(fleetLimits.items).optional(),
  snapshot:z.record(z.string(),z.unknown()).optional()
})
const [requested,operation='catalog',id='']=process.argv.slice(2)
// Checkpoint input is confined to a read-only operation. Package proposals
// and CI must always start from the actual candidate world.
const verifyRequest=verification.extend({snapshot:z.record(z.string(),z.unknown()).optional()
  .describe('Optional exact-version snapshot from run, replay or wushan.data(). Validated by World.load.')})
function input(){
  const bytes=Buffer.alloc((requested==='ci'||['run','replay','integrate','verify','placement','portraits','portrait'].includes(operation)?16:2)*1024*1024+1)
  let offset=0
  while(offset<bytes.length){
    const n=readSync(0,bytes,offset,bytes.length-offset,null)
    if(!n)break
    offset+=n
  }
  if(offset===bytes.length)throw Error('input-budget')
  const value=JSON.parse(bytes.toString('utf8',0,offset))
  return value?.ok===true?value.data:value
}
function loadSources(map?:string){
  const inputs=loadEngine(map)
  if(!map||map==='campus')inputs.push(...communityInputs())
  return inputs
}

async function main(){
  let map=requested
  if(!map||map==='discover'&&process.argv.length===3){
    const inputs=loadSources(),repo=discover(inputs)
    // Preserve the legacy no-argument catalog for an existing campus. A
    // sole independent world works the same way. Never guess among peers.
    const selected=repo.maps.find(m=>m.id==='campus')??(repo.maps.length===1?repo.maps[0]:undefined)
    if(map||!selected)return {...repo,addons:availableAddons(inputs)}
    map=selected.id
  }
  if(map==='manifest'&&process.argv.length===3)return repositoryManifest(loadSources())
  if(map==='ci'&&(process.argv.length===3||operation.startsWith('--'))){
    if(process.argv.length>3&&!['--baseline','--config'].includes(operation))throw Error('unknown-argument')
    const config=operation==='--config'?input():operation==='--baseline'?{schema:1,baseline:input()}:{schema:1}
    await ready()
    return ci(loadSources(),config)
  }
  if(operation==='schema'||map==='schema'&&(process.argv.length===3||operation.startsWith('--only='))){
    const json=(s:z.ZodType,io:'input'|'output'='output')=>()=>z.toJSONSchema(s,{target:'draft-2020-12',unrepresentable:'any',io})
    const formats={
      portrait:json(portraitRequest),portraitPatch:json(PortraitPatchSchema),
      pack:packSchema,proposal:schema,verification:json(verification),plan:json(planSchema),receipt:json(receiptSchema),
      inverse:json(inverseSchema),verifyRequest:json(verifyRequest),
      models:json(mapModelsRequest),components:json(mapComponentsRequest),ascent:json(mapAscentRequest),library:json(mapLibraryRequest),art:json(mapArtRequest),
      geometry:json(mapGeometryRequest),
      'drop-test':json(dropRequest,'input'),ground:json(mapGroundRequest),placement:json(placementRequest,'input'),
      limits:()=>limits,runLimits:()=>runLimits,batchLimits:()=>batchLimits,context:json(contextSchema),parts:json(partsRequest),space:json(spaceSchema),fleet:json(fleetRequest),
      probe:json(probeSchema),run:json(runSchema,'input'),manifest:json(manifestSchema),integrate:json(batchSchema),
      ci:json(ciSchema),addon:json(AddonSchema),mount:json(MountSchema),
      commands:()=>Object.fromEntries(Object.entries(specs).filter(([op])=>!op.startsWith('debug.')))
    }
    const key=(operation==='schema'?id:process.argv[3]??'').replace(/^--only=/,'')
    if(!key)return Object.fromEntries(Object.entries(formats).map(([k,get])=>[k,get()]))
    if(!Object.hasOwn(formats,key))throw Error('unknown-schema')
    return formats[key as keyof typeof formats]()
  }
  if(map==='drop-test'&&process.argv.length===3)return dropTest(input())
  if(operation==='history')return new ContentWorkspace(map).history(id)
  if(['preview','commit','rollback','rebase','inverse'].includes(operation)){
    const data=input(),workspace=new ContentWorkspace(map)
    await ready()
    if(operation==='preview')return workspace.preview(data)
    if(operation==='inverse')return workspace.inverse(data)
    if(operation==='commit')return workspace.commit(data?.plan??data)
    if(operation==='rollback')return workspace.rollback(data?.receipt??data)
    return workspace.rebase(data?.plan??data)
  }
  const sources=loadSources(map)
  if(operation==='integrate'){
    await ready()
    return integrate(map,sources,input())
  }
  const def=compile(sources,map)
  if(operation==='discover')return {...discover(sources,def),addons:availableAddons(sources)}
  if(operation==='characters'){
    const installed=map==='campus'&&def.packs.includes('campus.people')
    const list=installed?(await import('./art/cast.mjs')).shipCast(path=>path):[]
    return {schema:1,map,version:def.version,characters:characterDirectory(list,def.entities)}
  }
  if(operation==='art')return mapArt(def,input())
  if(operation==='library')return mapLibrary(def,input())
  if(operation==='ascent')return mapAscent(def,input())
  if(operation==='components')return mapComponents(def,input())
  if(operation==='models')return mapModels(def,input())
  if(operation==='geometry')return mapGeometry(def,input())
  if(operation==='ground')return mapGround(def,input())
  if(operation==='manifest')return manifest(def,sources)
  if(operation==='validate')return {version:def.version,models:def.models,packs:def.packs}
  if(operation==='catalog')return {map,version:def.version,events:eventCatalog(def),apps:def.apps,commands:Object.fromEntries(Object.entries(specs).filter(([op])=>!op.startsWith('debug.'))),actions:def.actions,entities:def.entities.map(x=>({id:x.id,name:x.name}))}
  await ready()
  if(operation==='verify'){
    const {snapshot,...trial}=verifyRequest.parse(input())
    return prove(def,'agent.verify',readTrial(trial),snapshot as Save|undefined)
  }
  if(operation==='replay'){
    const data=input()
    return replay(def,data?.recording??data)
  }
  const w=new World(def)
  try{
    w.step()
    if(operation==='environment')return w.conditions
    if(operation==='portraits'){
      if(process.argv.slice(4).includes('--snapshot')){
        const data=input()
        w.load(data?.snapshot??data)
      }
      const filter=id&&id!=='--snapshot'?id:undefined
      const portraits=roster(w,filter)
      if(filter&&!portraits.length)throw Error('not-a-resident')
      return {schema:1,map,version:def.version,portraits}
    }
    if(operation==='portrait'){
      const edit=portraitRequest.parse(input())
      if(edit.version!==undefined&&edit.version!==def.version)throw Error('version-conflict')
      if(edit.snapshot)w.load(edit.snapshot as Save)
      const cursor=w.events.seq
      const facts=w.run({type:'portrait',id:edit.id,appearance:edit.appearance},'agent')
      const rejected=facts.find(f=>f.type==='command.rejected')
      if(rejected)throw Error(String(rejected.data?.reason))
      return {schema:1,map,version:def.version,portrait:roster(w,edit.id)[0],
        snapshot:w.save(),history:w.events.since(cursor),recording:w.recording}
    }
    if(operation==='context')return context(w,sources,input())
    if(operation==='placement'){
      const {snapshot,...query}=placementRequest.parse(input())
      if(snapshot)w.load(snapshot as Save)
      return placement(w,query)
    }
    if(operation==='fleet'){
      const {snapshot,...query}=fleetRequest.parse(input())
      if(snapshot)w.load(snapshot as Parameters<World['load']>[0])
      return vehicleDirectory(w)(query)
    }
    if(operation==='parts'){
      const {snapshot,...filter}=partsRequest.parse(input())
      if(snapshot)w.load(snapshot as Parameters<World['load']>[0])
      return parts(w,sources,filter)
    }
    if(operation==='inspect'){
      if(!Object.hasOwn(def.index,id))throw Error('unknown-id')
      const info=w.explain(id)!,seat=w.seats.resolve(id)
      const node=context(w,sources,{schema:1,id}).items[0]
      const pack=node.source.pack,src=sources.find(s=>(s.data as {id:string}).id===pack)
      const definition=seat?w.seats.byKey.get(id)?.slot:info.definition??(node.kind==='asset'?def.models[id.slice(6)]:undefined)
      return {...info,definition,seat,parent:node.parent,uses:node.uses,authoring:{
        version:def.version,pack,writable:node.writable,restriction:node.restriction,allowedEdits:node.allowedEdits,writeTarget:node.writeTarget,generated:!!src?.generated,mount:src?.mount
      }}
    }
    if(operation==='probe'){
      const {p,radius}=probeSchema.parse(input())
      w.physics.ensure(p)
      return {map,version:def.version,p,edge:w.physics.outside(p),support:w.physics.support(p,.38,8),
        clear:w.physics.canStand(p),nearby:w.nearby(radius,p).slice(0,128),seats:w.seats.near(p,radius).slice(0,128)}
    }
    if(operation==='nearby')return w.nearby(z.coerce.number().positive().max(500).parse(id||6))
    if(operation==='route')return w.space.route({id})
    if(operation==='actor')return w.describeActor()
    if(operation==='space'){
      const query=spaceSchema.parse(input())
      if(query.op==='describe')return w.space.describe(query.point,query.mode)
      if(query.op==='trace')return w.space.trace(query.from,query.to,query.mode)
      return w.space[query.op](query.target,query.mode,query.from)
    }
    if(operation==='run'){
      const script=runSchema.parse(input())
      if(script.version&&script.version!==def.version)throw Error('version-conflict')
      if(script.steps.reduce((n,r)=>n+r.ticks,0)>runLimits.ticks)throw Error('step-budget')
      const frames=commandFrames(script.steps,runLimits.commands)
      for(const [index,s] of script.steps.entries()){
        for(const cmd of frames[index])w.request(cmd,'agent')
        w.advance(s.ticks)
      }
      return {snapshot:w.save(),history:w.events.since(0),recording:w.recording}
    }
    throw Error('unknown-operation')
  }finally{w.dispose()}
}
main().then(data=>console.log(JSON.stringify({ok:true,data}))).catch(error=>{
  const invalid=error instanceof z.ZodError
  const issues=invalid?error.issues.slice(0,64).map(({code,path,message})=>({code,path,message})):error.issues
  console.log(JSON.stringify({ok:false,error:invalid?'schema':error.message,issues,detail:error.detail}));process.exitCode=1
})
