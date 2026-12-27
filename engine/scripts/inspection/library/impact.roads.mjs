// SPDX-License-Identifier: MIT
// An authored axis, the route in the navigation packet, and a paint or
// support projection are separate evidence. None of them proves foot contact.
import {createHash} from 'node:crypto'
import {isDeepStrictEqual as equal} from 'node:util'
import {header} from './assembly-impact.mjs'

const geo='src/campus/terrain74/inputs/geo/base.json'
const nav='engine/public/campus/navigation.bin.gz'
const kit='engine/src/content/landscape-kit.json'
const huashan='game/roads/huashan'
const card=/^engine\/content\/authoring\/roads\/[a-z0-9-]+\.json$/
const json=b=>b?JSON.parse(b):{}
const hash=b=>b&&createHash('sha256').update(b).digest('hex')
const en=line=>line.map(([x,north])=>{
  if(!Number.isFinite(north))throw Error('Invalid EN survey')
  return [x,-north]
})
const pair=v=>Array.isArray(v)&&v.length===2&&v.every(Number.isFinite)

function footprint(points,width=0){
  if(!points?.length)return null
  if(!points.every(pair)||!Number.isFinite(width)||width<0)throw Error('Invalid road coordinates or width')
  const lo=[Infinity,Infinity],hi=[-Infinity,-Infinity]
  for(const p of points)for(let i=0;i<2;i++){
    lo[i]=Math.min(lo[i],p[i]-width/2)
    hi[i]=Math.max(hi[i],p[i]+width/2)
  }
  return [...lo,...hi].map(v=>Number(v.toFixed(6)))
}

// Use the same keys and signs as tools/gamekit/huashan{,_entries}.py.
// Only fields labelled EN or sourced from the geo file need a sign change.
export function axes(path,data){
  const result=new Map()
  function add(way,input,line,width,scope='roads'){
    // The two Tea Hill links are the only context axes imported by
    // scripts/campus/navigation.py. Other context parts can share an
    // id.part with a different, clipped segment inside the boundary.
    const outside=scope==='context_roads'&&!['400487951.0','902721296.0'].includes(way)
    const id=(outside?'context.':'way.')+way
    if(typeof way!=='string'||!/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,82}$/.test(way)||result.has(id))
      throw Error('Invalid or duplicated road address in '+path)
    result.set(id,{way,scope,input,bounds:footprint(line,width)})
  }
  if(!data)return result
  if(path===nav){
    for(const row of header(data).roads)add(row[0],row,row[4],row[2])
    return result
  }
  const d=json(data)
  if(path===geo){
    for(const scope of ['roads','context_roads'])for(const r of d[scope]??[])
      add(r.id+'.'+r.part,r,en(r.xy),r.width_m,scope)
  }else if(path===huashan+'.json'){
    for(const id of d.ways){
      const k=id+'.0',w=d.pavement[k],bend=d.bendsEN[k],detour=d.detours[k],lamps=d.lampsEN[k]
      add(k,{w,bend,detour,lamps},[...en(bend??[]),...(detour??[]).filter(Array.isArray),...en(lamps??[])],w)
    }
    for(const [k,v] of Object.entries(d.pathsEN))add('hs.path.'+k,v,en(v[3]),v[2])
    for(const [k,v] of Object.entries(d.approaches))add('hs.link.'+k,v,v[1])
  }else if(card.test(path)){
    if(path!==('engine/content/authoring/roads/'+d.id+'.json'))throw Error('Different road card ID: '+path)
    add(d.way,d,[...(d.line??[]),...(d.before??[]),...(d.straight??[])],d.width)
  }else for(const [k,pts] of Object.entries(d.walksEN))add('hs.walk.'+k,pts,en(pts))
  return result
}

function readNavigation(read){
  const atlas=json(read('engine/content/campus/atlas.json'))
  if(!atlas.navigation)return new Map()
  const data=read(nav)
  if(!data||atlas.navigation.sha256!==hash(data)||atlas.navigation.bytes!==data.length)
    throw Error('Mismatched navigation survey')
  return axes(nav,data)
}

export function roadImpact(files,paths,models,frame,projections=[]){
  const targets=paths.filter(p=>[nav,geo,huashan+'.json',huashan+'-entries.json',huashan+'-parcel.json'].includes(p)||card.test(p))
  const parcels=models.filter(m=>m.kind==='road')
  const recipes=[]
  for(const row of models)if(['apron','road'].includes(row.kind)&&paths.includes('engine/'+row.detail.recipe)){
    const owner=row.kind==='road'?row:parcels.find(r=>r.id==='road.'+row.id.slice(6))
    if(owner?.detail.way)recipes.push([owner.detail.way,'engine/'+row.detail.recipe])
  }
  const surfaces=[],handled=[],gaps=[]
  if(!targets.length&&!recipes.length&&!paths.includes(kit)&&!projections.some(r=>r.way))return {surfaces,handled,gaps}
  const current=readNavigation(files.latest),previous=readNavigation(files.prior)
  const land=axes(geo,files.latest(geo)),oldLand=files.revision&&paths.includes(geo)?axes(geo,files.prior(geo)):land
  const groups=new Map()
  function describe(id,way){
    const origin=land.get(id)??oldLand.get(id),tags=origin?.input.tags??{}
    const live=current.get(id)
    const refs=id.startsWith('context.')?[]:parcels.filter(r=>r.detail.way===way)
    return {scope:origin?.scope,highway:live?.input[3]??tags.highway,width:live?.input[2],
      priorTags:paths.includes(geo)?oldLand.get(id)?.input.tags:undefined,
      layer:tags.layer,bridge:tags.bridge,tunnel:tags.tunnel,foot:tags.foot,surface:tags.surface,
      projections:refs.map(r=>({id:r.id,assets:r.assets,layers:Object.keys(r.detail.layers??{}),
        resources:r.detail.resources,definition:r.detail.definition,pages:r.detail.pages}))}
  }
  function select(id,way,path,old,now){
    if(!groups.has(id))groups.set(id,{id,way,path,inputs:[]})
    const inputs=groups.get(id).inputs
    if(!inputs.some(v=>v.path===path))inputs.push({path,previous:old?.bounds??null,current:now?.bounds??null})
  }
  const registry=json(files.latest('engine/content/authoring/huashan/index.json'))
  for(const path of targets){
    const a=path===nav?previous:axes(path,files.prior(path)),b=path===nav?current:axes(path,files.latest(path))
    let count=0
    for(const id of new Set([...a.keys(),...b.keys()])){
      const left=a.get(id),right=b.get(id)
      if(equal(left?.input,right?.input))continue
      select(id,(right??left).way,path,left,right)
      count++
    }
    // The base map also owns buildings, water etc. Navigation contains
    // cost cells and portals beyond its axes. Never silently clear them.
    if(path===geo||path===nav)gaps.push({path,reason:path===geo?'shared-map':'grid-and-portals'})
    if(path.startsWith(huashan)){
      const expected=Array.from(new Set(Object.values(registry).map(d=>d?.[path]).filter(Boolean)))
      const actual=hash(files.latest(path))
      if(expected.length!==1||expected[0]!==actual)gaps.push({path,reason:'check-export',expected,actual})
    }
    if(count)handled.push(path)
  }
  if(paths.includes(kit)){
    const before=json(files.prior(kit)),after=json(files.latest(kit))
    if(!equal(before.finishes,after.finishes)||!equal(before.streets,after.streets))
      for(const r of parcels)if(r.detail.way)select('way.'+r.detail.way,r.detail.way,kit)
    // Procedural colour and untagged WSP users have no one-to-one receipts.
    gaps.push({path:kit,reason:'shared-palette'})
  }
  for(const [way,path] of recipes){
    select('way.'+way,way,path)
    handled.push(path)
  }
  for(const row of groups.values()){
    const {id,way,inputs}=row
    const old=previous.get(id),live=current.get(id)
    const bounds=[old?.bounds,live?.bounds,...inputs.flatMap(i=>[i.previous,i.current])].filter(Boolean)
    const b=bounds.length?[0,1,2,3].map(i=>i<2?Math.floor(Math.min(...bounds.map(a=>a[i]))-14):
        Math.ceil(Math.max(...bounds.map(a=>a[i]))+14)):null
    const outside=b&&frame&&[0,1].some(i=>b[i]<frame[i]||b[i+2]>frame[i+2])
    const installed=files.revision&&inputs.some(x=>x.path===nav)
    const status=installed?(inputs.length>1?'check-export':live?'assembled':'retired'):
      inputs.every(x=>x.path===nav)?'site-only':'source-only'
    surfaces.push({...row,status,previous:old?.bounds??null,current:live?.bounds??null,
      box:outside?null:b,reason:outside?'outside-frame':!b?'missing-extent':!live?'no-navigation':undefined,
      ...describe(id,way),chunks:[]})
  }
  const details=new Map(projections.filter(p=>p.way).map(p=>[p.way,describe('way.'+p.way,p.way)]))
  return {surfaces,handled,gaps,details}
}
