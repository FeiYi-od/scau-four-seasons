// SPDX-License-Identifier: MIT
// Read-only, Node-side inverse of the static model placement graph.
import {z} from 'zod'
import type {WorldDef} from '../content/schema'
import {placeMatcher} from '../content/places'
import {ensure} from '../authoring/contract'
import {digest} from '../authoring/storage'
import {catalog,type Catalog,type Instance} from '../../scripts/inspection/library/catalog'

const label=z.string().trim().min(1).max(255)
export const mapLibraryRequest=z.strictObject({
  schema:z.literal(1),layer:z.enum(['prototypes','instances','assets','sources']).optional(),
  id:label.optional(),asset:label.optional(),prototype:label.optional(),instance:label.optional(),
  source:label.optional(),host:label.optional(),node:label.optional(),ordinal:z.int().nonnegative().optional(),
  site:label.optional(),floor:z.int().optional(),room:label.optional(),role:label.optional(),
  query:label.optional(),shared:z.boolean().optional(),limit:z.int().min(1).max(100).optional(),
  cursor:z.strictObject({filter:label,offset:z.int().nonnegative()}).optional()
})
type Request=z.infer<typeof mapLibraryRequest>
export function mapLibrary(d:WorldDef,input:unknown,root='.'){
  const request=mapLibraryRequest.parse(input)
  return searchLibrary(catalog(d,root,request.asset),d,request)
}

export function searchLibrary(c:Catalog,d:WorldDef,request:Request){
  const {layer='prototypes',cursor,limit=16,...q}=request
  const query=q.query&&placeMatcher(q.query)
  const filter=digest({version:d.version,layer,q,origins:[...c.assets.values()].map(a=>[a.id,a.model.sha256,a.pages])})
  if(cursor)ensure(cursor.filter===filter,'stale-cursor')
  type Row={item:Instance;matches:Instance['sources']}
  const rows:Row[]=[],byPrototype=new Map<string,Row[]>(),byAsset=new Map<string,Row[]>()
  const needingSource=q.source!==undefined||q.site!==undefined||q.floor!==undefined||q.room!==undefined||q.role!==undefined
  for(const item of c.instances.values()){
    const {asset,node,ordinal,host,prototype,id}=item
    if(q.asset&&asset!==q.asset||q.instance&&id!==q.instance||q.prototype&&prototype!==q.prototype||
      q.host&&host!==q.host&&item.attachment!==q.host||q.node&&node!==q.node||q.ordinal!==undefined&&ordinal!==q.ordinal)continue
    if(q.id&&![asset,id,prototype].includes(q.id)&&layer!=='sources')continue
    const p=c.prototypes.get(prototype)!
    if(q.shared!==undefined&&q.shared!==(p.uses.length>1))continue
    const info=c.assets.get(asset)!
    const baseMatch=!query||[asset,node,item.renderGroup,item.attachment,host,id,prototype,info.owner.pack,info.model.sha256].some(query)
    const matches=item.sources.filter(s=>(layer!=='sources'||!q.id||q.id===s.id)&&
      (!q.source||s.id===q.source||s.sha256===q.source)&&(!q.site||q.site===s.site||s.codes?.includes(q.site))&&
      (!q.role||q.role===s.role)&&(!q.room||q.room===s.room)&&(q.floor===undefined||s.floors?.includes(q.floor))&&
      (baseMatch||query&&[s.id,s.name,s.mesh,s.collection,s.role,s.site,s.room,...s.codes??[],...s.materials?.map(m=>m??undefined)??[]].some(query)))
    if((needingSource||!baseMatch||layer==='sources')&&!matches.length)continue
    const row={item,matches}
    rows.push(row)
    for(const [map,key]of [[byPrototype,prototype],[byAsset,asset]]as const){
      const group=map.get(key)??[]
      group.push(row)
      map.set(key,group)
    }
  }
  function entry({item,matches}:Row){
    const {sources,...fields}=item,asset=c.assets.get(item.asset)!
    return {...fields,pivot:item.matrix.slice(12,15),owner:asset.owner,modelSHA256:asset.model.sha256,
      sourceCount:sources.length,sources:matches.slice(0,3),merged:sources.length>1}
  }
  const start=cursor?.offset??0
  const page=<T>(list:T[])=>list.slice(start,start+limit)
  const sort=(a:string,b:string)=>a<b?-1:a>b?1:0
  const base={schema:1 as const,available:c.assets.size>0,map:d.id,version:d.version,layer,
    counts:{assets:byAsset.size,prototypes:byPrototype.size,instances:rows.length,
      sources:rows.reduce((n,r)=>n+r.matches.length,0),shared:[...byPrototype.keys()].filter(k=>c.prototypes.get(k)!.uses.length>1).length}}
  function result<T>(total:number,items:T[]){
    return {...base,total,items,next:start+limit<total?{offset:start+limit,filter}:undefined}
  }
  if(layer==='assets'){
    return result(byAsset.size,page([...byAsset.keys()].sort()).map(id=>{
      const all=byAsset.get(id)!
      return {...c.assets.get(id)!,instances:all.length,prototypes:new Set(all.map(r=>r.item.prototype)).size}
    }))
  }
  if(layer==='instances')return result(rows.length,page(rows.sort((a,b)=>sort(a.item.id,b.item.id))).map(entry))
  if(layer==='sources'){
    const sources=rows.flatMap(({item,matches})=>matches.map(source=>({source,item})))
    return result(sources.length,page(sources.sort((a,b)=>sort(a.source.id,b.source.id)||sort(a.item.id,b.item.id))).map(({source,item})=>({
      ...source,instance:item.id,prototype:item.prototype,asset:item.asset,host:item.host,node:item.node,ordinal:item.ordinal,
      owner:c.assets.get(item.asset)!.owner
    })))
  }
  const order=[...byPrototype.keys()].sort((a,b)=>byPrototype.get(b)!.length-byPrototype.get(a)!.length||sort(a,b))
  return result(order.length,page(order).map(id=>{
    const {scope,signature,uses}=c.prototypes.get(id)!,matched=byPrototype.get(id)!
    return {id,scope,signature,instances:uses.length,matched:matched.length,assets:[...new Set(uses.map(i=>i.asset))],
      example:entry(matched[0])}
  }))
}
