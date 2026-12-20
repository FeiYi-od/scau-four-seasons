// SPDX-License-Identifier: MIT
import {z} from 'zod'
import {PackSchema,type Vec} from '../content/schema'
import {partKinds,readParts,type Part} from '../content/parts'
import type {World} from '../kernel/world'
import type {Input} from '../content/compiler'
import {dist,euler} from '../kernel/math'
import {id} from './edits'
import {ensure} from './rehearse'
import {digest} from './storage'

const states=['registered','passive','gap','reserved','occupied','moving'] as const
type Status=typeof states[number]
const point=PackSchema.shape.entities.element.shape.p
export const partsSchema=z.strictObject({
  schema:z.literal(1),id:id.optional(),pack:id.optional(),asset:id.optional(),kind:z.enum(partKinds).optional(),
  state:z.enum(states).optional(),reason:z.string().trim().min(1).max(120).optional(),
  query:z.string().trim().min(1).max(128).optional(),
  around:z.strictObject({center:z.union([point,id]),radius:z.number().positive().max(500)}).optional(),
  limit:z.number().int().positive().max(128).optional(),
  cursor:z.strictObject({version:z.string(),tick:z.number().int().nonnegative(),filter:z.string(),
    offset:z.number().int().nonnegative()}).optional()
})
// Only the isolated CLI instance accepts a snapshot. Live queries inspect
// their caller's World exactly as it stands, without loading physics pages.
export const partsRequest=partsSchema.extend({snapshot:z.record(z.string(),z.unknown()).optional()})
type Row={part:Part;pack:string;status:Status;p:Vec;distance?:number;reason?:string}
const normalized=(s:string)=>s.normalize('NFKC').toLowerCase()
function occupancy(w:World,host?:string,slots?:string[]):Status|undefined{
  if(!host)return
  const a=w.actor,move=a.transition
  if(move?.host===host&&(!slots||slots.includes(move.id)))return 'reserved'
  if(a.seated?.host===host&&slots?.includes(a.seated.slot))return 'occupied'
  if(a.riding===host)return 'occupied'
  if(a.held===host||slots?.length&&w.defs.get(host)?.body?.mode==='dynamic'&&!w.seats.resolve(slots[0])?.stable)return 'moving'
}
function location(w:World,key:string){
  if(w.defs.has(key)||key==='player')return w.position(key)
  return w.seats.resolve(key)?.p
}
function expand(w:World,row:Row){
  const {part,pack,status,p,distance,reason}=row
  const {host,slots,render,...rest}=part,e=host?w.defs.get(host):undefined
  const d=w.def
  const gates=e?.slide?w.state.gates[e.id]:undefined
  const pose=e?.body&&e.body.mode!=='fixed'?w.physics.pose(e.id):undefined
  const rotation=pose?.q??(e?.body?.rotation?euler(e.body.rotation):undefined)
  const capabilities=e?['seat','ride','grip','slide','ring','anchor','zone','plot'].filter(k=>k in e):[]
  return structuredClone({...rest,pack,p,distance,status,reason,capabilities,
    render:render&&{...render,sha256:render.asset?d.models[render.asset]?.sha256:undefined},
    host:e&&{id:e.id,source:d.index[e.id],p:w.position(e.id),body:e.body,yaw:rotation?undefined:e.yaw??0,rotation,gate:gates,panel:e.slide},
    slots:slots?.map(id=>{
      const seat=w.seats.resolve(id)
      return {id,source:d.index[id],p:seat?.p,yaw:seat?.yaw,height:seat?.height,depth:seat?.depth,
        status:!seat?'gap':occupancy(w,host,[id])??(seat.stable?'registered':'moving')}
    })})
}

/** Query visual instances, physical hosts and occupancy together. The
 * result is a detached snapshot. A registered slot is not a guarantee of
 * present reachability: route by its ID, then use the normal transfer. */
export function parts(w:World,inputs:Input[],raw:unknown){
  const {limit=32,cursor,...filter}=partsSchema.parse(raw)
  const d=w.def,version=d.version,tick=w.state.tick,stamp=digest(filter)
  if(cursor)ensure(cursor.version===version&&cursor.tick===tick&&cursor.filter===stamp,'stale-cursor',{version,tick})
  if(filter.pack)ensure(d.packs.includes(filter.pack),'unknown-pack',{pack:filter.pack})
  const around=filter.around?.center,center=typeof around==='string'?location(w,around):around
  if(around)ensure(center,'not-spatial',{id:around})
  const q=filter.query&&normalized(filter.query)
  const rows:Row[]=[],ids=new Set<string>(),targets=new Set<string>(),instances=new Map<string,Set<string>|null>()
  const states:Record<string,number>=Object.create(null),reasons:Record<string,number>=Object.create(null)
  let slotCount=0
  for(const {pack,part} of readParts(d,inputs)){
    const {id,kind,render,host,slots}=part
    ensure(!ids.has(id),'duplicate-part',{id})
    ids.add(id)
    const e=host?w.defs.get(host):undefined
    let reason=part.reason
    if(render?.instance!==undefined){
      const key=JSON.stringify([render.asset,render.node,render.instance])
      const used=instances.get(key),component=render.component
      if(component===undefined){
        ensure(used===undefined,'duplicate-instance',{id,key})
        instances.set(key,null)
      }else{
        ensure(typeof component==='string'&&/^[a-z][a-zA-Z0-9._-]{0,99}$/.test(component),'invalid-component',{id,key})
        ensure(used!==null&&!used?.has(component),'duplicate-instance',{id,key,component})
        instances.set(key,(used??new Set<string>()).add(component))
      }
    }
    if(render?.asset&&!d.models[render.asset])reason='missing-render-asset'
    if(host&&!e)reason='missing-host'
    if(kind==='seat'&&!reason){
      if(!e?.body)reason='missing-collider'
      else if(!slots?.length)reason='missing-slot'
    }
    for(const slot of slots??[]){
      ensure(!targets.has(slot),'duplicate-slot-binding',{id,slot})
      targets.add(slot)
      ensure(!!e&&w.seats.byKey.get(slot)?.e.id===host,'slot-host-mismatch',{id,slot,host})
    }
    const status:Status=reason?'gap':occupancy(w,host,slots)??
      (kind==='solid'||kind==='visual'?'passive':'registered')
    if(filter.asset&&render?.asset!==filter.asset||filter.pack&&pack!==filter.pack||filter.kind&&filter.kind!==kind||filter.state&&filter.state!==status||
       filter.reason&&filter.reason!==reason||filter.id&&filter.id!==id&&host!==filter.id&&!slots?.includes(filter.id))continue
    if(q&&![id,part.name,host,render?.source,render?.node,render?.component,render?.marker?.object,part.obstacle,...render?.pieces??[],...slots??[]]
      .some(k=>k&&normalized(k).includes(q)))continue
    const origin=part.p??(e&&w.position(e.id))
    ensure(origin,'missing-part-location',{id})
    const p=origin!,distance=center?dist(center,p):undefined
    if(filter.around&&(distance===undefined||distance>filter.around.radius))continue
    rows.push({part,pack,status,p,distance,reason})
    states[status]=(states[status]??0)+1
    if(reason)reasons[reason]=(reasons[reason]??0)+1
    slotCount+=slots?.length??0
  }
  for(const slot of w.seats.byKey.keys())ensure(targets.has(slot),'missing-part-binding',{slot})
  rows.sort((a,b)=>(a.distance??0)-(b.distance??0)||(a.part.id<b.part.id?-1:a.part.id>b.part.id?1:0))
  const start=cursor?.offset??0,end=start+limit
  return {schema:1,map:d.id,version,tick,center:center&&[...center],total:rows.length,slotCount,states,reasons,
    items:rows.slice(start,end).map(row=>expand(w,row)),
    next:end<rows.length?{version,tick,filter:stamp,offset:end}:null}
}
