// SPDX-License-Identifier: MIT
import type {Vec,WorldDef} from './schema'
import {streetPaths,type SourceAccess,type StreetAccess} from './reliefAccess'
import {simulationKey} from './compatibility'

type SiteRelease={from:string;positions:Record<string,Vec>}
type Alignment=SiteRelease&{parent:string;previews?:SiteRelease[];earlier?:{parent:string;playable:SiteRelease[]}}

// A site adjustment can only move an unassigned plot marker or correct
// a travel stop on its existing column. No body, bay, route or other
// component is taken from a receipt. Sign the entire reconstructed map.
export function sitePositions(out:WorldDef,positions:Record<string,Vec>,allowed=positions){
  const invalid=()=>Error('invalid-checkpoint-site')
  if(!positions||typeof positions!=='object'||Array.isArray(positions))throw invalid()
  const edits=new Map(Object.entries(positions))
  if(!edits.size)throw invalid()
  const entities=out.entities.map(e=>{
    if(!edits.has(e.id))return e
    const p=edits.get(e.id)!
    edits.delete(e.id)
    if(!Object.hasOwn(allowed,e.id)||!Array.isArray(p)||p.length!==3||!p.every(Number.isFinite)||
       Object.keys(e).some(k=>!['id','name','p','tags','plot','anchor'].includes(k)))throw invalid()
    if(e.plot){
      if(e.anchor||e.plot.entries.length||e.plot.inventory.length||e.plot.site)throw invalid()
      return {...e,p,plot:{...e.plot,base:p[1]}}
    }
    if(!e.anchor?.travel||e.anchor.transfer||p[0]!==e.p[0]||p[2]!==e.p[2]||
       Math.abs(p[1]-e.p[1])>.2)throw invalid()
    return {...e,p}
  })
  if(edits.size)throw invalid()
  return entities
}

// Rebuild both official baselines and each playable preview independently.
// The mounted saves already include relief. Only the old unmounted parent
// needs that operation when restored in the fully mounted world.
export function siteReleases(out:WorldDef,r:Alignment,mounted:boolean){
  const invalid=()=>Error('invalid-checkpoint-site')
  const entities=sitePositions(out,r.positions),atlas=out.atlas
  if(!atlas?.layers?.length||r.previews!==undefined&&!Array.isArray(r.previews))throw invalid()
  const base=mounted?{...atlas,layers:atlas.layers.slice(0,-1)}:atlas
  if(simulationKey({...out,entities,atlas:base})!==r.parent)throw invalid()
  if(!mounted)return [r.parent]
  if(simulationKey({...out,entities})!==r.from)throw invalid()
  const playable=[r.from]
  for(const preview of r.previews??[]){
    if(!preview||simulationKey({...out,entities:sitePositions(out,preview.positions,r.positions)})!==preview.from)
      throw invalid()
    playable.push(preview.from)
  }
  return playable
}


// A relocated entrance changes both the view target and its last walk
// segment. Reconstruct ONLY that segment for the previous map digest.
// The runtime always sees the new route. No old physics state is accepted
// unless the complete predecessor (including the relief file) hashes back.
export type PriorApproach={id:string;target:Vec;tail:Vec[]}
export function priorApproaches(out:WorldDef,rows?:PriorApproach[]):SourceAccess|undefined{
  if(rows===undefined)return
  const invalid=()=>Error('invalid-checkpoint-entry-parent')
  if(!Array.isArray(rows)||!rows.length||rows.length>128)throw invalid()
  const entities=out.entities.slice(),paths=out.paths.slice(),seen=new Set<string>()
  const valid=(p:Vec)=>Array.isArray(p)&&p.length===3&&p.every(Number.isFinite)
  for(const row of rows){
    if(!row||typeof row.id!=='string'||seen.has(row.id)||!valid(row.target)||
      !Array.isArray(row.tail)||!row.tail.length||!row.tail.every(valid))throw invalid()
    seen.add(row.id)
    const i=entities.findIndex(e=>e.id===row.id),e=entities[i]
    const j=paths.findIndex(p=>p.id==='walk.'+row.id),path=paths[j]
    if(!e?.anchor?.travel||e.body||!path?.walkOnly||path.destination!==row.id||
      row.tail.length>=path.points.length||path.points.at(-1)!.some((n,k)=>n!==e.p[k]))throw invalid()
    entities[i]={...e,p:row.tail.at(-1)!,anchor:{...e.anchor,target:row.target}}
    paths[j]={...path,points:[...path.points.slice(0,-row.tail.length),...row.tail]}
  }
  return {entities,paths}
}

// Compiler input only. Reconstruct the two independently signed releases
// on either side of the former street edit. The new map has that street
// baked into the survey, so applying the old plan in play would lift it twice.
export type ReliefRevision={
  parent:string;from:string;cover:string;layers:Record<string,string>
  alignment?:Alignment
  entities:Record<string,{p:Vec;target?:Vec;entry?:Vec;stand?:Vec}>
  paths:Record<string,number[]>;points:Vec[];access:StreetAccess
}
export function priorSurvey(out:WorldDef,r:ReliefRevision){
  const invalid=()=>Error('invalid-checkpoint-relief-revision')
  const atlas=out.atlas
  if(!atlas?.cover||!atlas.layers||!r.access||!r.entities||!r.paths||!Array.isArray(r.points))throw invalid()
  const revisions=new Map(Object.entries(r.layers))
  const layers=atlas.layers.map(file=>{
    const sha256=revisions.get(file.path)
    if(!revisions.delete(file.path))return file
    if(!sha256||!/^[0-9a-f]{64}$/.test(sha256))throw invalid()
    return {...file,sha256}
  })
  if(revisions.size)throw invalid()
  const previous={...atlas,cover:{...atlas.cover,sha256:r.cover},layers}
  const edits=new Map(Object.entries(r.entities)),routes=new Map(Object.entries(r.paths))
  const after:SourceAccess={
    entities:(r.alignment?sitePositions(out,r.alignment.positions):out.entities).map(e=>{
      const row=edits.get(e.id)
      if(!row)return e
      edits.delete(e.id)
      const old=structuredClone(e)
      old.p=row.p
      if(row.target&&old.anchor)old.anchor.target=row.target
      if(row.entry&&row.stand&&old.ride?.access){
        old.ride.access.entry=row.entry
        old.ride.access.stand=row.stand
      }
      return old
    }),
    paths:out.paths.map(path=>{
      const points=routes.get(path.id)
      if(!points)return path
      routes.delete(path.id)
      return {...path,points:points.map(i=>r.points[i])}
    })
  }
  if(edits.size||routes.size||simulationKey({...out,...after,atlas:previous})!==r.from)throw invalid()
  const plan=r.access,arrivals=new Map([[plan.arrival,plan.before[0]]])
  for(const site of plan.adjacent??[])arrivals.set(site.id,site.p)
  const before:SourceAccess={
    entities:after.entities.map(e=>arrivals.has(e.id)?{...e,p:arrivals.get(e.id)!}:e),
    paths:after.paths.map(path=>plan.paths.includes(path.id)?
      {...path,points:path.points.map((p,i)=>plan.before[i+1]??p)}:path)
  }
  const mounted=layers.slice(0,-1)
  if(simulationKey({...out,...before,atlas:{...previous,layers:mounted}})!==r.parent)throw invalid()
  if(JSON.stringify(after.paths)!==JSON.stringify(streetPaths(before.paths,plan))||
     JSON.stringify(after.entities.find(e=>e.id===plan.arrival)?.p)!==JSON.stringify(plan.after[0]))throw invalid()
  return {before,after,atlas:previous,mounted}
}
