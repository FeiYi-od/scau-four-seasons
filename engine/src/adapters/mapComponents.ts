// SPDX-License-Identifier: MIT
// Immutable Blender provenance pages. A component is an address, not a body.
import {existsSync,readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {join} from 'node:path'
import {z} from 'zod'
import {hash} from '../content/compiler'
import {PackSchema,type Vec,type WorldDef} from '../content/schema'
import {placeMatcher} from '../content/places'
import {ensure} from '../authoring/contract'
import {digest} from '../authoring/storage'

const point=PackSchema.shape.entities.element.shape.p
const text=z.string().trim().min(1).max(255)
const hit=z.object({point,glb:z.object({node:text,sourceId:text.optional(),ordinal:z.int().nonnegative().optional(),primitive:z.int().nonnegative().optional(),face:z.int().nonnegative().optional(),sha256:text})})
export const mapComponentsRequest=z.strictObject({
  schema:z.literal(1),id:text.optional(),site:text.optional(),role:text.optional(),query:text.optional(),
  source:text.optional(),material:text.optional(),hit:hit.optional(),
  floor:z.int().min(-32).max(256).optional(),room:text.optional(),
  around:z.strictObject({center:z.union([point,text]),radius:z.number().positive().max(500)}).optional(),
  limit:z.int().min(1).max(100).optional(),
  cursor:z.strictObject({filter:text,offset:z.int().nonnegative()}).optional()
})
type Bounds=[Vec,Vec]
type Site={id:string;status?:'game-addition';prefix?:string;asset?:string;name:string;zone:string;codes:string[];collection:string;counts:{objects:number;meshes:number};
  glbSHA256?:string;parcel:string|null;pivot:Vec;bounds:Bounds;sha256:string;digest:string;bytes:number}
type Draw={node:string;primitive?:number;instance?:number;firstFace?:number;faces?:number}
type Label={id:string;name:string;text:string;font:string;sourceId:string;bounds:Bounds;start:number;triangles:number}
type Derivation={id:string;first:number;count:number;packet?:string;text?:string;linear?:number[][];offset?:number[]}
type Part={floors?:number[];room?:string;derivedFrom?:Derivation[];contacts?:string[];labels?:Label[];draw?:Draw[];units?:number;host?:string;id:string;name:string;role:string;type:string;mesh:string|null;materials:number[];
  parent?:string;collection?:string;instanceOf?:number;start:number;triangles:number;bounds:Bounds;source?:string;spatial?:boolean}
type Page={glbSHA256?:string;schema:number;id:string;objects:Part[];materials:(string|null)[]}
function distance(p:Vec,[a,b]:Bounds){
  return Math.hypot(...p.map((v,i)=>Math.max(a[i]-v,v-b[i],0)))
}
function center([a,b]:Bounds):Vec{return a.map((x,i)=>(x+b[i])/2) as Vec}
function page(root:string,site:Site){
  ensure(/^[a-z][a-z0-9-]+$/.test(site.id),'bad-model-key')
  const bytes=readFileSync(join(root,site.id+'.json.gz'))
  ensure(bytes.length===site.bytes&&hash(bytes)===site.digest,'stale-blender-page',{site:site.id})
  const data:Page=JSON.parse(gunzipSync(bytes,{maxOutputLength:16*1024*1024}).toString())
  ensure(data.schema===1&&data.glbSHA256===site.glbSHA256&&data.id===site.id&&data.objects.length===site.counts.objects,'bad-blender-page')
  return data
}
export function mapComponents(d:WorldDef,input:unknown,root='content/authoring/blender'){
  const {cursor,limit=16,...q}=mapComponentsRequest.parse(input)
  const path=join(root,'index.json')
  if(!existsSync(path)||!d.packs.includes('campus.world')&&!['eastlab','ts13'].includes(d.id))
    return {available:false as const,reason:'no-blender-register'}
  const index:{schema:number;sites:Site[]}=JSON.parse(readFileSync(path,'utf8'))
  ensure(index.schema===1,'bad-model-index')
  const unmounted:string[]=[]
  const sources=new Map(index.sites.map(s=>[s.id,root]))
  if(root==='content/authoring/blender')for(const shop of ['content/authoring/shop','content/authoring/signs','content/authoring/banner','content/authoring/roof','content/authoring/dorm9']){
    if(!existsSync(join(shop,'index.json')))continue
    const extra:{schema:number;sites:Site[]}=JSON.parse(readFileSync(join(shop,'index.json'),'utf8'))
    ensure(extra.schema===1,'bad-model-index')
    for(const s of extra.sites){
      ensure(!sources.has(s.id)&&(!!s.glbSHA256||s.id==='taishan-eastlab-signs'),'bad-model-index')
      if(shop==='content/authoring/roof'){
        ensure(s.status==='game-addition'&&s.id==='taishan-eastlab-roof'&&s.prefix===s.id+'.'&&s.asset==='eastlab','bad-model-index')
        // A derived page is optional and only describes a subset of this GLB.
        if(d.models[s.asset]?.sha256!==s.glbSHA256)continue
      }
      if(shop==='content/authoring/dorm9'){
        ensure(s.id==='taishan-dorm-09'&&s.asset==='dorm9'&&s.parcel==='205502451'&&!s.status,'bad-model-index')
        if(d.models[s.asset]?.sha256!==s.glbSHA256){
          unmounted.push(s.id+'.')
          continue
        }
      }
      sources.set(s.id,shop);index.sites.push(s)
    }
  }
  const filter=digest({version:d.version,index,q})
  if(cursor)ensure(cursor.filter===filter,'stale-cursor')
  const at=q.around?.center,glb=q.hit?.glb
  let id=glb?.sourceId??q.id
  const names=new Map(d.entities.map(e=>[e.id,e]))
  const slots=new Map<string,{id:string;host:string;collision?:string}>()
  for(const e of d.entities)for(const s of e.seat?.slots??[]){
    if(s.source)slots.set(s.source,{id:e.id+'.'+s.id,host:e.id,collision:e.body?.shape})
  }
  const byKey=(s:Site,k:string)=>[s.id,s.name,s.parcel,...s.codes].includes(k)
  const prefixes=index.sites.filter(s=>s.prefix).sort((a,b)=>b.prefix!.length-a.prefix!.length)
  function host(s:Site,k:string){
    const owner=prefixes.find(v=>k.startsWith(v.prefix!))
    return owner?s.id===owner.id:k.startsWith(s.id+'.')||k.startsWith(s.id+'-lift.')
  }
  const pages=new Map<string,Page>()
  function read(s:Site){
    if(!pages.has(s.id))pages.set(s.id,page(sources.get(s.id)!,s))
    return pages.get(s.id)!
  }
  if(glb){
    // Some authored props share a static primitive. Resolve the original
    // face or instance only on its exact exported GLB, before spatial checks.
    const owner=index.sites.find(s=>s.glbSHA256===glb.sha256&&
      (!s.status||host(s,glb.node)||!!id&&host(s,id)))
    if(owner){
      const hits=read(owner).objects.filter(o=>o.draw?.some(a=>a.node===glb.node&&
        (a.primitive===undefined||a.primitive===glb.primitive)&&
        (a.instance!==undefined?a.instance===glb.ordinal:glb.ordinal===undefined&&glb.face!==undefined)&&
        (a.instance!==undefined&&(a.faces===undefined||glb.face===undefined)||
          glb.face!==undefined&&a.firstFace!==undefined&&a.faces!==undefined&&glb.face>=a.firstFace&&glb.face<a.firstFace+a.faces)))
      ensure(hits.length===1&&(!id||hits[0].id===id),'unlinked-model-pick')
      id=hits[0].id
    }else ensure(!!glb.sourceId&&!unmounted.some(p=>glb.sourceId!.startsWith(p))&&!index.sites.some(s=>s.glbSHA256&&host(s,glb.sourceId!)),'unlinked-model-pick')
    ensure(!!id&&(!q.id||q.id===id),'unlinked-model-pick')
  }
  function position(k:string){
    const e=names.get(k)
    if(e)return e.p
    const s=index.sites.find(site=>byKey(site,k))
    if(s)return s.pivot
    const p=index.sites.find(site=>host(site,k))
    const item=p&&read(p).objects.find(o=>o.id===k)
    if(p&&!item){
      const label=read(p).objects.flatMap(o=>o.labels??[]).find(v=>v.id===k)
      if(label)return center(label.bounds)
    }
    if(item&&item.spatial!==false)return center(item.bounds)
  }
  const origin=typeof at==='string'?position(at):at
  if(at)ensure(origin,'not-spatial',{id:at})
  const query=q.query&&placeMatcher(q.query),source=q.source&&placeMatcher(q.source),material=q.material&&placeMatcher(q.material)
  const roles:Record<string,number>=Object.create(null)
  const rows=[]
  for(const s of index.sites){
    if(q.site&&!byKey(s,q.site)||id&&!host(s,id)||origin&&distance(origin,s.bounds)>q.around!.radius)continue
    if(s.id==='taishan-eastlab-signs'&&q.role&&q.role!=='sign')continue
    const {objects,materials}=read(s)
    const parent=s.parcel&&names.get('campus.plot.'+s.parcel)
    for(const o of objects){
      if(id&&id!==o.id&&!o.labels?.some(l=>l.id===id)||q.role&&q.role!==o.role||origin&&o.spatial===false)continue
      if(q.floor!==undefined&&!o.floors?.includes(q.floor)||q.room!==undefined&&o.room!==q.room)continue
      const metres=origin?distance(origin,o.bounds):undefined
      if(metres!==undefined&&metres>q.around!.radius)continue
      if(query&&![o.name,o.id,o.mesh??'',o.collection,o.room,...(o.floors??[]).map(f=>f+'F'),s.name,s.id,...s.codes,...(o.labels??[]).flatMap(l=>[l.name,l.text,l.id])].some(query))continue
      if(source&&![o.id,s.id,s.collection,o.collection,o.parent,o.mesh??'',s.sha256,...(o.derivedFrom??[]).map(r=>r.id)].some(source))continue
      if(material&&!o.materials.some(i=>material(materials[i]??'')))continue
      if(glb)ensure(o.spatial!==false&&distance(q.hit!.point,o.bounds)<.02,'model-pick-position')
      roles[o.role]=(roles[o.role]??0)+1
      rows.push({s,o,parent,metres,materials,objects})
    }
  }
  const offset=cursor?.offset??0
  const items=rows.sort((a,b)=>(a.metres??0)-(b.metres??0)||a.o.id.localeCompare(b.o.id,'en'))
    .slice(offset,offset+limit).map(({s,o,parent,metres,materials,objects})=>{
      // A study host is a candidate until installed in this world.
      const labels=o.labels?.filter(l=>(!id||id===o.id||l.id===id)&&(!origin||distance(origin,l.bounds)<=q.around!.radius))
      const mounted=o.host&&s.glbSHA256===d.models[s.asset??'ts13']?.sha256?names.get(o.host):undefined
      const seat=mounted?.seat?.slots
      const slot=slots.get(o.id)??(mounted&&seat?.length===1?
        {id:mounted.id+'.'+seat[0].id,host:mounted.id,collision:mounted.body?.shape}:undefined)
      return {id:o.id,name:o.name,type:o.type,role:o.role,site:s.id,building:parent?parent.id:undefined,
        p:o.spatial===false?undefined:center(o.bounds),bounds:o.bounds,distance:metres,spatial:o.spatial!==false,
        source:{sha256:s.sha256,collection:o.collection??s.collection,parent:o.parent,mesh:o.mesh,
          template:o.instanceOf===undefined?undefined:objects[o.instanceOf].id,materials:o.materials.map(i=>materials[i]),
          packet:o.source??s.id,first:o.start,triangles:o.triangles,draw:o.draw,units:o.units,previewHost:o.host,labels,
          ...(o.floors?{floors:o.floors,room:o.room}:{}),
          ...(o.contacts?{contacts:o.contacts.filter(key=>names.has(key))}:{}),
          ...(s.status?{status:s.status,derivedFrom:o.derivedFrom}:{})},
        binding:slot?{...slot,capabilities:['sit']}:mounted?{host:mounted.id,collision:mounted.body?.shape,capabilities:[]}:{capabilities:[],reason:o.spatial===false?'prototype':'source-only'}}
    })
  return {available:true as const,version:d.version,origin,total:rows.length,roles,items,
    pages:[...pages.keys()],next:offset+limit<rows.length?{offset:offset+limit,filter}:undefined}
}
