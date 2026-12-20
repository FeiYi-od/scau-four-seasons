// SPDX-License-Identifier: MIT
// Optional author-side route evidence. Never ship the catalogue in player
// bundles or infer reachability from a roof polygon or fast-travel anchor.
import {existsSync,readFileSync} from 'node:fs'
import {join} from 'node:path'
import {z} from 'zod'
import {ensure} from '../authoring/contract'
import {digest} from '../authoring/storage'
import type {WorldDef} from '../content/schema'

export const accessFile='content/authoring/roof-access.json'
const key=z.string().trim().min(1).max(256)
const sha=z.string().regex(/^[a-f0-9]{64}$/)
const vec=z.tuple([z.number(),z.number(),z.number()])
const kinds=['main-roof','terrace','upper-floor','gallery','bridge','platform','entrance'] as const
const kind=z.enum(kinds)
const route=z.strictObject({
  // Retired row addresses name survey sources, not current interaction IDs.
  entrances:z.array(z.strictObject({site:key,plot:key,row:z.number().int().positive(),stationSha256:sha})).min(1).max(16).optional(),
  id:key,kind,plot:key,name:key,origin:z.enum(['authored','restored','game-addition']),
  file:key,sha256:sha,ticks:z.number().int().positive(),metres:z.number().positive(),
  coverage:z.enum(['every-tick','checkpoints']),start:vec,end:vec,support:key,points:z.array(vec).min(2)
})
const plot=z.strictObject({
  id:key,name:key,area:key,parcel:key,inventory:z.array(key),entries:z.array(key),source:key,
  routes:z.array(key),roofFaces:z.number().int().nonnegative(),planes:z.array(z.tuple([z.number(),z.number()])),
  reason:key
})
const schema=z.strictObject({
  schema:z.literal(1),version:sha,revision:key,geometry:sha,layers:z.array(sha),
  plots:z.array(plot),routes:z.array(route)
})
export type Access=z.infer<typeof schema>
export type VerifiedRoute=z.infer<typeof route>
export const mapAscentRequest=z.strictObject({
  schema:z.literal(1),id:key.optional(),query:key.optional(),route:key.optional(),area:key.optional(),
  kind:z.enum([...kinds,'unverified']).optional(),limit:z.number().int().min(1).max(100).optional(),
  cursor:z.strictObject({filter:sha,offset:z.number().int().nonnegative()}).optional()
})

export function validateAscent(d:WorldDef,raw:unknown){
  const record=schema.parse(raw)
  const plots=new Map(d.entities.filter(e=>e.plot).map(e=>[e.id,e.plot!]))
  const rows=new Map(record.plots.map(r=>[r.id,r]))
  const paths=new Map(record.routes.map(r=>[r.id,r]))
  ensure(record.version===d.version&&record.revision===d.atlas?.source&&record.geometry===d.atlas.geometry.sha256&&
    digest(record.layers)===digest(d.atlas.layers?.map(f=>f.sha256)??[]),'stale-ascent')
  ensure(rows.size===plots.size&&rows.size===record.plots.length&&paths.size===record.routes.length,'incomplete-ascent')
  for(const p of record.plots){
    ensure(plots.get(p.id)?.key===p.parcel&&new Set(p.routes).size===p.routes.length&&
      p.routes.every(id=>paths.get(id)?.plot===p.id||paths.get(id)?.entrances?.some(e=>e.plot===p.id)),'invalid-ascent-plot',{id:p.id})
  }
  for(const r of record.routes){
    ensure(rows.get(r.plot)?.routes.includes(r.id),'invalid-ascent-route',{id:r.id})
    if(r.entrances)ensure(r.origin==='restored'&&r.kind!=='main-roof'&&r.entrances[0].plot===r.plot&&
      new Set(r.entrances.map(e=>e.row)).size===r.entrances.length&&
      r.entrances.every(e=>rows.get(e.plot)?.routes.includes(r.id)),'invalid-ascent-entrances',{id:r.id})
    if(r.kind==='main-roof')ensure(
      r.id==='jsrf'&&r.plot==='campus.plot.205503549'&&r.support.startsWith('surface.architecture-roof-205503549.')||
      ['eastlab.steps','eastlab.ramp'].includes(r.id)&&r.plot==='campus.plot.205381523'&&r.support.startsWith('east.access.deck.'),'invalid-roof-landing',{id:r.id})
  }
  return record
}

export function readAscent(d:WorldDef,root='.'){
  const file=join(root,accessFile)
  if(d.id!=='campus'||!d.atlas||!existsSync(file))return
  return validateAscent(d,JSON.parse(readFileSync(file,'utf8')))
}

export function mapAscent(d:WorldDef,input:unknown,root='.'){
  return searchAscent(readAscent(d,root),input)
}

export function searchAscent(index:Access|undefined,input:unknown){
  const {cursor,limit=16,...q}=mapAscentRequest.parse(input)
  if(!index)return {available:false as const,reason:'no-ascent-evidence'}
  const filter=digest({q,index})
  if(cursor)ensure(cursor.filter===filter,'stale-cursor')
  const paths=new Map(index.routes.map(r=>[r.id,r]))
  const plotRows=index.plots.filter(row=>{
    const routes=row.routes.map(id=>paths.get(id)!)
    const sources=routes.flatMap(t=>(t.entrances??[]).filter(e=>e.plot===row.id)
      .flatMap(e=>[e.site,'doorfinal.csv#'+e.row,e.stationSha256]))
    const tags=[row.id,row.parcel,...row.inventory,...row.entries,...row.routes,...sources]
    return (!q.id||tags.includes(q.id))&&(!q.area||row.area===q.area)&&(!q.route||row.routes.includes(q.route))&&
      (!q.query||[row.name,...tags,...routes.map(r=>r.name)].some(t=>t.toLowerCase().includes(q.query!.toLowerCase())))&&
      (!q.kind||(q.kind==='unverified'?!row.routes.length:row.routes.some(id=>paths.get(id)?.kind===q.kind)))
  })
  const offset=cursor?.offset??0
  ensure(offset<=plotRows.length,'stale-cursor')
  const rows=plotRows.slice(offset,offset+limit).map(row=>({...row,
    planes:q.id||q.route?row.planes:undefined,
    mainRoof:row.routes.some(id=>paths.get(id)?.kind==='main-roof'),
    routes:row.routes.filter(id=>!q.route||id===q.route).map(id=>{
      const {points,...meta}=paths.get(id)!
      return q.route?{...meta,points}:meta
    })
  }))
  const next=offset+rows.length
  return {available:true as const,version:index.version,total:plotRows.length,rows,
    cursor:next<plotRows.length?{filter,offset:next}:undefined}
}
