// SPDX-License-Identifier: MIT
// Keep authorship and placement separate from visual similarity. These
// development records never become part of the player's initial download.
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {z} from 'zod'
import {compile,hash} from '../../../src/content/compiler'
import {loadSources} from '../../../src/content/load'
import {digest} from '../../../src/authoring/storage'
import {catalog,type Catalog,type Instance} from './catalog'
import {exportBundle} from './export'
import recipes from './components.json'

const id=z.string().regex(/^[a-z][a-z0-9-]{0,63}$/)
const title=z.string().min(1).max(80)
const base={key:id,label:title,category:title,mount:z.enum(['ceiling','floor','root']),
  view:z.object({turn:z.number().finite().optional(),tilt:z.number().min(.01).max(1.5).optional()}).strict().optional()}
export const selection=z.object({
  schema:z.literal(1),
  sources:z.record(id,z.object({title,file:title,sha256:z.string().regex(/^[a-f0-9]{64}$/),reference:z.string().min(1)}).strict()),
  components:z.array(z.union([
    z.object({...base,asset:id,objects:z.array(z.string().min(1)).min(1)}).strict(),
    z.object({...base,source:id,object:title,include:z.array(title).min(1).optional(),align:z.literal('local').optional()}).strict(),
    z.object({...base,source:id,collection:title,pivot:z.tuple([z.number(),z.number(),z.number()])}).strict()
  ])).min(1)
}).strict().superRefine(({components,sources},ctx)=>{
  const keys=new Set<string>()
  for(const c of components){
    if(keys.has(c.key)||'object' in c&&c.include&&(c.align||new Set([c.object,...c.include]).size!==1+c.include.length)||'source' in c&&!Object.hasOwn(sources,c.source)||
      'asset' in c&&new Set(c.objects).size!==c.objects.length||('pivot' in c)!==(c.mount==='root'))
      ctx.addIssue({code:'custom',message:'Invalid selection or duplicate key '+c.key})
    keys.add(c.key)
  }
})

export function partsFor(index:Catalog,asset:string,keys:string[]){
  const refs=[...index.instances.values()].filter(i=>i.asset===asset)
  return keys.map(key=>{
    const rows=refs.filter(i=>i.sources.some(s=>s.id===key))
    // A source ID shared by several draws is not a licence to silently
    // export part of a multi-material object, or an entire joined facade.
    if(rows.length!==1||rows[0].sources.length!==1)throw Error('Missing or merged source '+key+' in '+asset)
    return rows[0]
  })
}

export function candidates(index:Catalog){
  const same=new Map<string,{assets:Set<string>;ids:string[]}>()
  const groups=[...index.prototypes.values()].map(({id,signature,scope,uses})=>{
    const assets=[...new Set(uses.map(i=>i.asset))].sort()
    const key=digest([signature.geometry,signature.material,signature.uv])
    let pair=same.get(key)
    if(!pair)same.set(key,pair={assets:new Set(),ids:[]})
    for(const asset of assets)pair.assets.add(asset)
    pair.ids.push(id)
    const first=uses[0],source=first.sources[0]
    const state=uses.some(i=>i.sources.length>1)?'merged':uses.some(i=>!i.sources.length)?'unattributed':'inspect'
    return {id,scope,assets,state,signature,uses:uses.length,instance:first.id,
      key:source?.id,name:source?.name??first.node,role:source?.role,node:first.node}
  })
  const comparisons=[...same].filter(([,p])=>p.assets.size>1).map(([key,p])=>({key,assets:[...p.assets].sort(),prototypes:p.ids}))
  return {assets:index.assets.size,instances:index.instances.size,repeated:groups.filter(p=>p.uses>1).length,
    groups,comparisons}
}

function piece(row:Instance,index:Catalog){
  const source=row.sources[0],part=index.prototypes.get(row.prototype)!,owner=index.assets.get(row.asset)!
  return {instance:row.id,prototype:row.prototype,asset:row.asset,node:row.node,host:row.host,
    name:source.name,role:source.role,object:source.id,packet:source.packet,site:source.site,scope:part.scope,
    sourceSHA256:source.sha256,modelSHA256:owner.model.sha256,owner:owner.owner,uses:part.uses.length,
    signature:part.signature,matrix:row.matrix}
}

export function writeSelection(dest:string,recipe:unknown=recipes,only:string[]=[]){
  const plan=selection.parse(recipe)
  const picked=plan.components.filter(c=>!only.length||only.includes(c.key))
  if(only.length&&picked.length!==new Set(only).size)throw Error('Unknown component')
  const world=compile(loadSources('campus'),'campus')
  const assets=new Set(picked.flatMap(c=>'asset' in c?[c.asset]:[]))
  const index:Catalog=only.length&&!assets.size?{assets:new Map(),prototypes:new Map(),instances:new Map()}:
    catalog(world,'.',only.length&&assets.size===1?[...assets][0]:undefined)
  const items=picked.map(row=>{
    if(!('asset' in row))return {...row,sourceRecord:plan.sources[row.source]}
    const parts=partsFor(index,row.asset,row.objects)
    return {...row,parts:parts.map(r=>piece(r,index))}
  })
  mkdirSync(dest)
  const write=(name:string,value:unknown)=>writeFileSync(join(dest,name),JSON.stringify(value,null,2)+'\n',{flag:'wx'})
  if(!only.length)write('candidates.json',{schema:1,version:world.version,...candidates(index)})
  for(const item of items){
    if(!('parts' in item))continue
    mkdirSync(join(dest,item.key))
    for(const [i,p] of item.parts.entries()){
      const folder=join(dest,item.key,String(i))
      exportBundle(index,world,p.instance,'.',folder)
      Object.assign(p,{placedSHA256:hash(readFileSync(join(folder,'placed.glb')))})
    }
  }
  write('selection.json',{schema:1,version:world.version,items})
  console.log(items.length,'component recipes,',assets.size,'compiled assets selected')
}

if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const [dest,...options]=process.argv.slice(2)
  if(!dest)throw Error('components.ts NEW_DIR [--recipes=file.json] [key ...]')
  const path=options.find(k=>k.startsWith('--recipes='))?.slice(10)
  writeSelection(resolve(dest),path?JSON.parse(readFileSync(path,'utf8')):recipes,options.filter(k=>!k.startsWith('--recipes=')))
}
