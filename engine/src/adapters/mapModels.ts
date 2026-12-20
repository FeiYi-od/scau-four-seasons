// SPDX-License-Identifier: MIT
// Node-only evidence, never added to render, simulation or save data.
import {existsSync,readFileSync} from 'node:fs'
import {z} from 'zod'
import {PackSchema,type WorldDef} from '../content/schema'
import {surfaceFor} from '../content/surface'
import {placeMatcher} from '../content/places'
import {ensure} from '../authoring/contract'
import {digest} from '../authoring/storage'

const point=PackSchema.shape.entities.element.shape.p
const text=z.string().trim().min(1).max(256)
export const mapModelsRequest=z.strictObject({
  schema:z.literal(1),layer:z.enum(['sites','survey','additional','plots','rooms']).optional(),
  id:text.optional(),query:text.optional(),area:text.optional(),source:text.optional(),
  gap:text.optional(),frame:z.number().int().positive().optional(),
  around:z.strictObject({center:z.union([point,text]),radius:z.number().positive().max(2000)}).optional(),
  limit:z.number().int().min(1).max(100).optional(),
  cursor:z.strictObject({filter:text,offset:z.number().int().nonnegative()}).optional()
})
type Survey={name:string;survey:string;outlineHint?:string;pending?:{reason:string;source:string}
  engine?:{entity:string;plot?:string;outline:string;entries:string[];status:string;evidence:string[]}}
type Register={ref:string;inventorySHA256:string;upstream:string;coverage:unknown
  districts:Record<string,{name:string;inventory:Record<string,Survey>}>}
type Study={revision:string;blend:string;survey:string;areas:unknown[];files:Record<string,string>
  changes:Record<string,{model:string;revision:string}>
  additional:{code:string;name:string;area:string;row:number;outlineHint:string;reason:string;survey:string}[]
  sites:{id:string;codes:string[];name:string;zone:string;source:string;keys:string[];candidate:boolean;xz:XZ;
    review:string;views:{frame:number;key:string;title:string;eye:number[];target:number[];lens:number}[]}[]}
type Room={id:string;name:string;codes:string[];parcel?:string;plot?:string;source:string;status:string
  rooms:string[];coverage:string;assets:string[];gaps:string[];components?:string
  views:{frame?:number;name:string}[];routes:{name:string}[]
  extensions?:{rooms?:string[]}[]}
type Catalogue={schema:number;coordinates:string;survey:{sha256:string;plots:number};sites:Room[]
  assets:Record<string,{source:string;version:string}>}
type Pivot={id:string;pivotSource:string;pivot:number[];sha256:string;counts:object}
type Installation={id:string;name:string;area:string;codes:string[];collection:string;asset:string;owner:string;anchors:string[];
  source:string;sha256:string;glbSHA256:string;objects:number;bounds:[number[],number[]];parcel?:string;note?:string
  bindings?:{source:string;entity:string;kind:'water';name:string;triangles:number}[]}
const districtsFile='content/authoring/districts/index.json'
const roomsFile='content/authoring/rooms.json',partsFile='content/authoring/blender/index.json'
type XZ=[number,number]
type Row={id:string;name:string;area:string;source:string;keys:string[];xz?:XZ;gap?:string
  search:string[];detail:object;frames?:number[];distance?:number;shape?:XZ[][][]}
const studyFile='content/authoring/r79.json',registerFile='content/campus/index.json'
const xz=(p:number[]):XZ=>[p[0],p[2]]

// XZ distance to solid footprint, keeping holes and multipart outlines.
// Vertical support and entrances require a separate geometry / route query.
export function footprintDistance(shape:XZ[][][],[x,z]:XZ){
  let best=Infinity
  for(const poly of shape){
    let inside=false
    for(const ring of poly){
      for(let i=0,j=ring.length-1;i<ring.length;j=i++){
        const [a,b]=ring[j],[c,d]=ring[i],u=c-a,v=d-b
        const t=Math.max(0,Math.min(1,((x-a)*u+(z-b)*v)/(u*u+v*v||1)))
        best=Math.min(best,Math.hypot(x-a-u*t,z-b-v*t))
        if((b>z)!==(d>z)&&x<a+u*(z-b)/v)inside=!inside
      }
    }
    if(inside)return 0
  }
  return best
}

export function mapModels(d:WorldDef,input:unknown){
  const {cursor,limit=16,layer='sites',...q}=mapModelsRequest.parse(input)
  if(d.id!=='campus'||!d.packs.includes('campus.world')||!existsSync(registerFile)||!existsSync(studyFile))
    return {available:false as const,reason:'no-model-register'}
  const r:Register=JSON.parse(readFileSync(registerFile,'utf8'))
  const s:Study=JSON.parse(readFileSync(studyFile,'utf8'))
  ensure(r.inventorySHA256===s.survey&&r.ref===d.atlas?.source,'stale-model-register')
  const rooms:Catalogue|undefined=existsSync(roomsFile)?JSON.parse(readFileSync(roomsFile,'utf8')):undefined
  if(layer==='rooms'&&!rooms)return {available:false as const,reason:'no-room-register'}
  if(rooms)ensure(rooms.schema===1&&rooms.survey.sha256===s.survey,'stale-room-register')
  const parts:{sites:Pivot[]}|undefined=existsSync(partsFile)?JSON.parse(readFileSync(partsFile,'utf8')):undefined
  const pivots=new Map(parts?.sites.map(site=>[site.id,site]))
  const districts:{schema:1;sites:Installation[]}|undefined=existsSync(districtsFile)?
    JSON.parse(readFileSync(districtsFile,'utf8')):undefined
  if(districts)ensure(districts.schema===1&&Array.isArray(districts.sites),'bad-district-register')
  const filter=digest({version:d.version,s,layer,q,rooms:rooms??null,parts:parts??null,districts:districts??null})
  if(cursor)ensure(filter===cursor.filter,'stale-cursor')
  const changes=new Map(Object.entries(s.changes)),places=new Map(d.entities.map(e=>[e.id,e]))
  const plots=new Map(d.entities.filter(e=>e.plot).map(e=>[e.plot!.key,e]))
  const locate=new Map<string,XZ>()
  for(const e of d.entities)locate.set(e.id,xz(e.p))
  for(const [k,e] of plots){
    locate.set(k,xz(e.p))
    for(const code of e.plot!.inventory)locate.set(code,xz(e.p))
  }
  const allRooms=rooms?.sites??[]
  for(const t of allRooms){
    const p=t.plot&&places.get(t.plot)
    if(p)locate.set(t.id,xz(p.p))
  }
  for(const site of s.sites){
    const anchor=pivots.get(site.id)
    if(anchor)ensure(anchor.sha256===s.blend,'stale-blender-index')
    locate.set(site.id,anchor?xz(anchor.pivot):site.xz)
    if(!site.candidate)for(const code of site.codes)if(!locate.has(code))locate.set(code,locate.get(site.id)!)
  }
  const installed=new Map<string,Installation>()
  for(const m of districts?.sites??[]){
    if(!d.models[m.asset]||!places.has(m.owner))continue
    ensure(d.models[m.asset].sha256===m.glbSHA256&&places.get(m.owner)?.view?.asset===m.asset&&
      m.anchors.every(k=>places.get(k)?.anchor)&&!installed.has(m.id),'stale-district-installation',{id:m.id})
    for(const link of m.bindings??[]){
      const native=places.get(link.entity)
      ensure(link.kind==='water'&&native?.water&&link.source.startsWith(m.id+'.')&&
        Number.isSafeInteger(link.triangles)&&link.triangles>0,'stale-native-binding',{id:m.id})
      locate.set(link.source,xz(native!.p))
    }
    installed.set(m.id,m)
    const [a,b]=m.bounds
    const point:XZ=[(a[0]+b[0])/2,(a[2]+b[2])/2]
    locate.set(m.id,point);locate.set(m.owner,point);locate.set(m.asset,point)
  }
  // A signed installation proves a mesh is available. It cannot settle a contested
  // survey number or turn a multi-site survey reference into a unique location.
  const byCode=new Map<string,Installation[]>(),byPlot=new Map<string,Installation[]>()
  for(const m of installed.values()){
    for(const code of m.codes)byCode.set(code,[...byCode.get(code)??[],m])
    if(m.parcel)byPlot.set(m.parcel,[...byPlot.get(m.parcel)??[],m])
  }
  const installations=(items:Installation[]=[])=>items.map(({id,owner,asset,anchors})=>({id,owner,asset,anchors}))
  const at=q.around?.center,center=typeof at==='string'?locate.get(at):at&&xz(at)
  if(at)ensure(center,'not-spatial',{id:at})
  const rows:Row[]=[]
  if(layer==='rooms'&&rooms)for(const t of allRooms){
    const e=t.plot?places.get(t.plot):undefined
    if(t.plot)ensure(e?.plot?.key===t.parcel,'stale-room-plot',{id:t.id})
    const assets=t.assets.map(key=>({key,...rooms.assets[key]}))
    const area=e?.plot?.area??'unplaced'
    const keys=[t.id,...t.codes,...t.assets,...(t.parcel&&t.plot?[t.parcel,t.plot]:[])]
    const {id,name,source,...rest}=t
    const slots=assets.flatMap(f=>[f.source,f.version])
    const search=[...t.rooms,t.coverage,...t.gaps,...slots,...t.views.map(v=>v.name),
      ...t.routes.map(v=>v.name),...(t.extensions??[]).flatMap(w=>w.rooms??[])]
    rows.push({id,name,source,area,keys,xz:locate.get(id),shape:e?.plot?.shape,search,
      frames:t.views.flatMap(v=>v.frame?[v.frame]:[]),
      detail:{...rest,assets,coordinates:rooms.coordinates,location:e?'plot':'unplaced',
        componentSite:t.components,entries:e?.plot?.entries,installed:t.components==='ts-shop-13'?
          !!d.models.ts13:t.components==='taishan-eastlab'?!!d.models.eastlab:undefined}})
  }
  const totals={survey:0,bound:0,dedicated:0,sites:s.sites.length,places:0,plots:plots.size,additional:s.additional.length}
  for(const [area,group] of Object.entries(r.districts)){
    for(const [id,v] of Object.entries(group.inventory)){
      const change=changes.get(id),dedicated=!!change||v.survey==='专项'
      totals.survey++
      if(dedicated)totals.dedicated++
      if(v.engine)totals.bound++
      if(layer!=='survey')continue
      const model=s.sites.find(f=>f.codes.includes(id)),live=installations(byCode.get(id))
      rows.push({area,id,name:v.name,source:registerFile+'#/districts/'+area+'/inventory/'+id,
        keys:[id,...live.flatMap(m=>[m.id,m.asset,m.owner,...m.anchors])],search:[v.outlineHint??'',v.engine?.entity??'',change?.model??'',model?.id??''],
        xz:locate.get(id),gap:v.pending?.reason,detail:{original:v.survey,
          exterior:dedicated?'专项':v.survey,credit:change,site:model?.id??(live.length===1?live[0].id:undefined),installations:live,
          engine:v.engine,pending:v.pending,outlineHint:v.outlineHint,roomSources:allRooms.filter(t=>t.codes.includes(id)).map(t=>t.id)}})
    }
  }
  for(const site of s.sites){
    totals.places+=site.codes.length
    if(layer!=='sites'||installed.has(site.id))continue
    const references=site.keys.flatMap(k=>plots.get(k)??[])
    const gap=site.candidate?'number-conflict':!references.length?'no-plot':'not-exported'
    const keys=[site.id,...site.codes,...site.keys,...references.map(e=>e.id)]
    const area=site.zone,source=site.source
    rows.push({id:site.id,name:site.name,source,area,keys,xz:locate.get(site.id),gap,
      search:[...references.map(e=>e.name),...site.views.flatMap(v=>[v.key,v.title])],
      frames:site.views.map(v=>v.frame),
      detail:{codes:site.codes,outlines:site.keys,review:site.review,exported:false,
        placement:pivots.get(site.id),planningXZ:site.xz,
        sourceSHA256:s.files[source as keyof Study['files']],
        related:references.map(e=>({id:e.id,name:e.name,p:e.p,relation:site.candidate?'candidate':'earlier-outline',
          entries:e.plot!.entries})),views:site.views}})
  }
  if(layer==='additional')for(const {code,name,area,row,...extra} of s.additional){
    const site=s.sites.find(f=>f.codes.includes(code)),live=installations(byCode.get(code))
    rows.push({id:code,name,area,keys:[code,...live.flatMap(m=>[m.id,m.asset,m.owner,...m.anchors])],source:'docs/progress/districts/additional.csv#row='+row,
      xz:locate.get(code),search:[extra.outlineHint,extra.reason,site?.name??''],detail:{...extra,site:site?.id??(live.length===1?live[0].id:undefined),installations:live}})
  }
  const surface=layer==='plots'?surfaceFor(d):undefined
  if(layer==='plots')for(const [key,e] of plots){
    const p=e.plot!,names=p.aliases??[]
    const sites=s.sites.filter(f=>f.keys.includes(key)),live=installations(byPlot.get(key))
    const interiors=allRooms.filter(t=>t.plot===e.id)
    const components=surface?.layers?.components(e.id)??[]
    rows.push({id:e.id,name:e.name,area:p.area,keys:[key,e.id,...p.inventory,...live.flatMap(m=>[m.id,m.asset,m.owner,...m.anchors]),...components.map(c=>c.id),...interiors.map(t=>t.id)],xz:xz(e.p),shape:p.shape,
      search:[...p.patches,...interiors.flatMap(t=>[t.name,...t.rooms]),...names.flatMap(n=>[n.name,n.code??'']),...sites.map(f=>f.name)],
      source:d.index[e.id].origin??'',
      gap:!p.inventory.length?(p.candidates.length?'candidate-only':'outside-survey'):undefined,
      detail:{p:e.p,outline:key,sourceType:p.source,inventory:p.inventory,candidates:p.candidates,
        names,entries:p.entries.map(id=>({id,p:places.get(id)?.p,name:places.get(id)?.name})),
        patches:p.patches,site:p.site,modelFaces:p.model,contactFaces:p.contacts,
        components,installations:live,note:surface?.layers?.note(e.id),
        levels:surface?.levels(e.p[0],e.p[2]),roomSources:interiors.map(t=>t.id),
        related:sites.map(f=>({id:f.id,candidate:f.candidate}))}})
  }
  for(const m of installed.values()){
    const old=s.sites.find(v=>v.id===m.id)
    if(!old){totals.sites++;totals.places+=m.codes.length}
    if(layer!=='sites')continue
    const {id,name,area,source,asset,owner,anchors}=m
    const bindings=m.bindings?.map(b=>({...b,p:places.get(b.entity)!.p}))
    const outlines=old?.keys??[],references=outlines.flatMap(k=>plots.get(k)??[])
    const gap=old?.candidate?'number-conflict':old&&!references.length?'no-plot':undefined
    const parcel=m.parcel&&plots.get(m.parcel)
    rows.push({id,name,area,source,xz:locate.get(id),gap,keys:[id,asset,owner,...m.codes,...anchors,...(m.parcel?[m.parcel]:[]),
      ...outlines,...references.map(e=>e.id),...parcel?[parcel.id]:[],...bindings?.flatMap(b=>[b.source,b.entity])??[]],
      search:[name,m.collection,...anchors.map(k=>places.get(k)!.name),...bindings?.map(b=>b.name)??[],
        ...references.map(e=>e.name),...old?.views.flatMap(v=>[v.key,v.title])??[]],frames:old?.views.map(v=>v.frame),
      detail:{exported:true,installed:true,asset,owner,anchors,bindings,codes:m.codes,bounds:m.bounds,objects:m.objects,
        parcel:m.parcel,outlines,review:old?.review,planningXZ:old?.xz,
        related:references.map(e=>({id:e.id,name:e.name,p:e.p,relation:old?.candidate?'candidate':'earlier-outline',
          entries:e.plot!.entries})),
        sourceSHA256:m.sha256,glbSHA256:m.glbSHA256,note:m.note,views:old?.views}})
  }
  const match=q.query&&placeMatcher(q.query),lower=(v:string)=>v.toLowerCase()
  const hits=rows.filter(a=>{
    if(q.id&&!a.keys.some(k=>lower(q.id!)===lower(k))||q.gap&&q.gap!==a.gap||
      q.area&&a.area!==q.area&&r.districts[a.area]?.name!==q.area||
      q.frame&&!a.frames?.includes(q.frame)||q.source&&!a.source.includes(q.source)||
      match&&![a.name,a.source,...a.keys,...a.search].some(match))return false
    if(!center)return true
    if(!a.xz)return false
    a.distance=a.shape?footprintDistance(a.shape,center):Math.hypot(a.xz[0]-center[0],a.xz[1]-center[1])
    return a.distance<=q.around!.radius
  }).sort((a,b)=>(a.distance??0)-(b.distance??0)||(a.id<b.id?-1:a.id>b.id?1:0))
  const offset=cursor?.offset??0
  const items=hits.slice(offset,offset+limit).map(({id,name,area,source,xz,distance,gap,detail})=>
    ({id,name,area,source,xz,distance,gap,...detail}))
  return {available:true as const,version:d.version,layer,total:hits.length,items,
    next:offset+limit<hits.length?{offset:offset+limit,filter}:undefined,
    revisions:{upstream:r.upstream,atlas:r.ref,study:s.revision,blend:s.blend,survey:s.survey},
    totals,...(layer==='rooms'?{roomAssets:Object.keys(rooms!.assets).length}:{}),...(!cursor&&!q.id?{areas:s.areas,bindings:r.coverage}:{})}
}
