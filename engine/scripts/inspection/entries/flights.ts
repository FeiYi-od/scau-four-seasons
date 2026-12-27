// SPDX-License-Identifier: MIT
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import type {WorldDef} from '../../../src/content/schema'
import {surfaceFor,type SurfaceData} from '../../../src/content/surface'
import {crossSections,type Sample} from './cover'
import {capture,steps,type Source,type Tread} from './treads'

type Portal={row:number;key:string;name:string;index:number;status:string;faces?:number[]}
type History={row:number;id:string;error?:string;stage?:string;blockedBy?:string[]}
type Registration={id:string;row:number;name:string;groundFaces:number[];walk?:History}
export const address=(f:Source)=>[f.page,f.chunk,f.sourceFace].join('/')

/** Ledger numbers belong to the Blender ground collection, not the
 * WSP stream. Only the actual placed entry component binds the two.
 * A nearby building or matching integer alone cannot assign a door. */
export function directory(def:WorldDef,prior?:string){
  const atlas=def.atlas!,s=surfaceFor(def)!
  const table=JSON.parse(gunzipSync(readFileSync('content/authoring/structures/entrances.json.gz')).toString())
  if(table.schema!==1||table.source!==atlas.source||table.geometry!==atlas.geometry.sha256||
     table.contact!==atlas.contact.sha256)throw Error('Stale entry ledger')
  const registration=new Map<string,Registration>()
  const live=new Map<number,Registration>()
  const retired=new Set(s.layers?.cuts?.renewal?.entries.map(e=>e.row))
  for(const e of table.items as Portal[]){
    if(e.status!=='exterior'||retired.has(e.row))continue
    const id='campus.plot.'+e.key+'.entry-'+e.index
    if(!e.faces?.length||live.has(e.row)||registration.has(id))throw Error('Invalid entrance row '+id)
    const record={id,row:e.row,name:e.name,groundFaces:e.faces}
    live.set(e.row,record)
    registration.set(id,record)
  }
  if(prior){
    const data=JSON.parse(readFileSync(prior,'utf8'))
    if(data.source!==table.source||data.version!==def.version||data.before||!Array.isArray(data.results))
      throw Error('Stale entrance walk')
    for(const {row,id,error,stage,blockedBy} of data.results as History[]){
      const item=live.get(row)
      if(!item||item.id!==id||item.walk)throw Error('Unknown or repeated entrance walk '+row)
      item.walk={row,id,error,stage,blockedBy}
    }
  }
  return {live,retired,lookup:(id:string)=>registration.get(id)}

}

function inspect(s:SurfaceData,column:Sample){
  const {p,ground,cover}=column,[x,y,z]=p
  let nearest:{id:string;y:number}|undefined
  for(const level of s.levels(x,z))
    if(!nearest||Math.abs(y-level.y)<Math.abs(y-nearest.y))nearest=level
  const dy=nearest?y-nearest.y:undefined
  return {p,ground,cover,terrain:s.height(x,z),level:nearest,dy,
    missing:dy===undefined||Math.abs(dy)>.08,grass:!!ground&&ground.y>y+.012}
}

export function describe(s:SurfaceData,run:Tread[],sections:Sample[][],lookup:ReturnType<typeof directory>['lookup']){
  const entries=new Set<Registration>()
  const owners=new Set<string>(),surfaces=new Set<string>()
  for(const tread of run)for(const {source} of tread.faces){
    const {page,fragment,sourceFace}=source
    const part=s.layers?.component(page,fragment+sourceFace)
    if(!part||s.layers?.cuts?.supersedes(part.id))continue
    owners.add(part.id)
    const portal=lookup(part.id)
    if(portal)entries.add(portal)
  }
  const samples=sections.map(row=>row.map(c=>inspect(s,c)))
  for(const sample of samples.flat())if(sample.level&&!sample.missing)surfaces.add(sample.level.id)
  const contacts=[...surfaces].map(id=>{
    const source=s.layers?.source(id)
    return {id,host:source?.entrance?.host??source?.component?.host,
      source:source?.entrance?.source??source?.component?.source,asset:source?.path}
  })
  const tread=(t:Tread)=>({p:t.p,width:t.width,depth:t.depth,
    axis:[t.ux,t.uz],faces:t.faces.map(({source,rgb,paint})=>({...source,rgb,paint}))})
  const first=samples[0][0],missing=samples.filter(r=>r[0].missing).length
  const shoulders=samples.filter(r=>r[1].missing||r[2].missing).length
  const grass=samples.filter(r=>r.some(c=>c.grass)).length
  const covered=samples.filter(row=>row.every(c=>c.cover)).length
  const upper=first.p[1]-first.terrain>1.2
  const registered=!!entries.size||contacts.some(c=>c.host!==undefined)
  // A matching secondary skin does not erase an observation. Keep it
  // separately in the report with both layers and every source address.
  const kind=covered>=Math.ceil(samples.length*.8)?'overlaid':grass?'soil':
    upper?'raised':missing>=2?'support':shoulders>=2?'margin':registered?'indexed':'other'
  const id=address(run[0].faces[0].source)
  return {id,kind,registered,missing,shoulders,grass,covered,upper,
    owners:[...owners],contacts,entries:[...entries],treads:run.map(tread),samples}
}

export type Flight=ReturnType<typeof describe>

export function survey(def:WorldDef,folder:string,prior?:string){
  const s=surfaceFor(def)!,c=capture(def,folder),book=directory(def,prior)
  const {flights:candidates,...counts}=steps(c.visit)
  const [west,north,east,south]=c.meta.rect
  // Coarse pages may straddle the capture bounds by hundreds of metres.
  // Retain a whole flight only if a real tread centre was sampled here.
  const flights=candidates.filter(run=>run.some(({p:[x,,z]})=>x>=west&&x<=east&&z>=north&&z<=south))
  const sections=crossSections(flights,c.visit)
  const rows=flights.map((run,i)=>describe(s,run,sections[i],book.lookup))
  const byId=new Set(rows.map(r=>r.id))
  if(byId.size!==rows.length)throw Error('Duplicated run source')
  const seen=new Set(rows.flatMap(r=>r.entries.map(e=>e.row)))
  const portals=[...book.live.values()].map(e=>({...e,matched:seen.has(e.row)}))
  return {schema:1,version:def.version,source:def.atlas!.source,geometry:c.meta.geometry,
    contact:c.meta.contact,rect:c.meta.rect,visible:c.total,counts,rows,portals,retired:[...book.retired]}
}
