// SPDX-License-Identifier: MIT
// Read-only Blender sessions. A generated JSON file is the only mutable
// publication. Every referenced binary is immutable and installed first.
import {spawnSync} from 'node:child_process'
import {copyFileSync,existsSync,linkSync,lstatSync,mkdirSync,mkdtempSync,readFileSync,rmSync,symlinkSync,writeFileSync} from 'node:fs'
import {basename,join,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {parseArgs} from 'node:util'
import {blenderSource} from '../../src/content/blender'
import {panelChecks} from './panels'
import {compile,hash,type Input} from '../../src/content/compiler'
import {loadSources} from '../../src/content/load'
import {PackSchema,type Pack} from '../../src/content/schema'
import {ready} from '../../src/kernel/physics'
import {World} from '../../src/kernel/world'
import {blocksTravel,space} from '../../src/authoring/diagnose'
import {integrate} from '../../src/authoring/integrate'
import {manifest} from '../../src/authoring/inventory'
import {verification} from '../../src/authoring/edits'
import {ensure,isKey} from '../../src/authoring/rehearse'
import {exclusive,folder,read,replace,sourceHash} from '../../src/authoring/storage'

const root=process.cwd()
const source=(id:string)=>'content/generated/'+id+'.json'
const json=(path:string)=>JSON.parse(readFileSync(path,'utf8'))
const exporter=fileURLToPath(new URL('./pack.py',import.meta.url))
const executable=process.env.BLENDER??(process.platform==='darwin'?'/Applications/Blender.app/Contents/MacOS/Blender':'blender')
type Product=ReturnType<typeof blenderSource>

function run(blend:string,dir:string,request:object){
  const file=resolve(blend)
  ensure(file.endsWith('.blend')&&lstatSync(file).isFile(),'expected-blend')
  writeFileSync(join(dir,'request.json'),JSON.stringify(request),{flag:'wx'})
  const result=spawnSync(executable,['--factory-startup','--background','--disable-autoexec','--python-exit-code','1',
    file,'--python',exporter,'--',dir],{encoding:'utf8',timeout:600000,maxBuffer:8*1024*1024})
  if(result.error)throw result.error
  if(result.status!==0){
    const lines=(result.stdout+'\n'+result.stderr).split('\n')
    const problem=lines.filter(s=>/^(?:ValueError|KeyError|TypeError): /.test(s)).at(-1)
    throw Error(problem?.replace(/^.*?Error: /,'').slice(0,420)??'blender-export-failed')
  }
  return json(join(dir,'result.json'))
}

function trace(pack:string,query?:string){
  ensure(isKey(pack),'invalid-pack')
  const file=source(pack),product=blenderSource(file,json(file))
  const {meta,input,model}=product
  const links=Object.entries(meta.links).filter(([id,link])=>!query||
    id===query||link.object===query||link.node===query||link.marker?.object===query||link.pieces.includes(query))
    .map(([id,link])=>({id,...link,node:link.node??(link.host?meta.links[link.host].node:undefined),origin:input.origins![id]}))
  ensure(links.length,'unknown-source')
  return {schema:1,map:product.pack.map,pack,file,model,blend:meta.blend,collection:meta.collection,links}
}

function stage(dir:string,next:Product,inputs:Input[]){
  const pub=join(dir,'public')
  mkdirSync(join(pub,'models'),{recursive:true})
  linkSync(join(dir,'model.glb.gz'),join(pub,next.model))
  for(const input of inputs){
    const p=PackSchema.parse(input.data)
    for(const path of Object.values(p.models??{})){
      const dest=join(pub,path)
      if(!existsSync(dest))copyFileSync(join(root,'public',path),dest)
    }
    if(input.atlas){
      // The compiler only reads these optional volumes. The Blender
      // subprocess has already exited before any read-only links exist.
      mkdirSync(join(dir,'content'),{recursive:true})
      for(const kind of ['content','public'])symlinkSync(join(root,kind,'campus'),join(dir,kind,'campus'),'dir')
    }
  }
}
function validate(next:Product,dir:string,verify?:string){
  const {pack,input}=next,{map}=pack
  const inputs=loadSources(map)
  const current=inputs.some(i=>(i.data as Pack).spawn)?compile(inputs,map):undefined
  const candidate=[...inputs.filter(row=>row.file!==input.file),input]
  stage(dir,next,candidate)
  const checks=verify?[{id:'import.play',...verification.parse(json(verify))}]:undefined
  const report=integrate(map,candidate,{schema:1,baseline:current&&manifest(current,inputs),checks},dir)
  const def=compile(candidate,map,{root:dir}),world=new World(def)
  try{
    const checked:Array<ReturnType<typeof space>|ReturnType<typeof panelChecks>[number]>=panelChecks(world,pack.entities)
    for(const e of pack.entities)if(e.anchor||e.seat||e.ride||e.body?.mode==='dynamic')checked.push(space(world,e))
    if(current)blocksTravel(world,current,pack.entities)
    return {version:def.version,compatibility:def.compatibility,previous:current?.version??null,
      compatible:current?report.impact.compatible:null,checked,
      checks:report.checks.map(({id,ticks,events,proof,evidence,assertions})=>({id,ticks,events,proof,evidence,assertions}))}
  }finally{world.dispose()}
}

function prepare(dir:string,apply:boolean,verify?:string,expected?:string){
  const data=json(join(dir,'result.json')),pack=PackSchema.parse(data)
  const file=source(pack.id),bytes=readFileSync(join(dir,'model.glb.gz'))
  const next=blenderSource(file,data,bytes)
  const models=folder(root,'public','models'),generated=folder(root,'content','generated')
  const target=join(generated,pack.id+'.json'),model=join(models,basename(next.model))
  const old=read(target),previous=old===null?null:blenderSource(file,JSON.parse(old))
  if(previous)ensure(previous.pack.map===pack.map&&previous.meta.blend===next.meta.blend&&
    previous.meta.collection===next.meta.collection,'different-owner',{file})
  ensure(!existsSync(join(root,'content','packs',pack.id+'.json')),'handwritten-pack',{id:pack.id})
  const state=validate(next,dir,verify)
  if(expected)ensure(state.version===expected,'version-conflict',{expected,actual:state.version})
  const reused=lstatSync(model,{throwIfNoEntry:false})
  if(reused)ensure(reused.isFile()&&hash(readFileSync(model))===next.digest,'immutable-conflict')
  const changed=previous?.digest!==next.digest
  if(apply&&changed){
    mkdirSync(models,{recursive:true})
    mkdirSync(generated,{recursive:true})
    if(!reused)linkSync(join(dir,'model.glb.gz'),model)
    replace(target,JSON.stringify(pack,null,2)+'\n',sourceHash(old))
  }
  return {schema:1,applied:apply&&changed,changed,map:pack.map,pack:pack.id,file,model:next.model,
    bytes:next.bytes,newModelBytes:reused?0:next.bytes,previousModel:previous?.model??null,
    blend:next.meta.blend,collection:next.meta.collection,origins:next.input.origins,...state}
}

async function main(){
  const {positionals:[op,arg,item,...extra],values}=parseArgs({allowPositionals:true,options:{
    collection:{type:'string'},annotations:{type:'string'},verify:{type:'string'},expect:{type:'string'}
  }})
  ensure(op&&arg&&!extra.length,'usage: list FILE | trace PACK [ID] | preview/apply FILE --collection NAME')
  if(op==='trace')return trace(arg,item)
  ensure(!item&&['list','preview','apply'].includes(op),'unknown-operation')
  ensure(op==='list'||values.collection,'collection-required')
  const cache=folder(root,'local','blender')
  mkdirSync(cache,{recursive:true})
  const dir=mkdtempSync(join(cache,'job-'))
  try{
    const result=run(arg,dir,{op,collection:values.collection,annotations:values.annotations&&json(values.annotations)})
    if(op==='list')return result
    await ready()
    const task=()=>prepare(dir,op==='apply',values.verify,values.expect)
    return op==='apply'?exclusive(root,task):task()
  }finally{rmSync(dir,{recursive:true,force:true})}
}
main().then(data=>console.log(JSON.stringify({ok:true,data}))).catch(error=>{
  console.log(JSON.stringify({ok:false,error:error.message,detail:error.detail,issues:error.issues}))
  process.exitCode=1
})
