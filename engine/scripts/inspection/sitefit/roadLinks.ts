// SPDX-License-Identifier: MIT
// From engine/  node --import tsx scripts/inspection/sitefit/roadLinks.ts NEW.json
// [--road id]... [--box minX,minZ,maxX,maxZ] [--before FULL_OR_SAME_SCOPE.json] [--archive FULL.json]
// Use --source to supply an alternate roads/context_roads archive. The survey
// does not alter the map. Use detours.ts for route windows and actor replay.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync,writeFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {compile} from '../../../src/content/compiler'
import {loadSources} from '../../../src/content/load'
import type {XZ} from '../../../src/content/roads'
import {surfaceFor} from '../../../src/content/surface'
import {RoadPlanner} from '../../../src/systems/roadPlanner'
import {mm,reach,roadGeometry,separation,type Joint,type Pin} from './roadLinksGeometry'
import {decide,gate,roadProbe,roadSources} from './roadLinksSupport'

type Box=[number,number,number,number]
type Scope={ids?:string[];box?:Box}
export const settings={schema:1,kind:'road-links',reach,...gate}
function counts(items:string[]){
  const n:Record<string,number>={}
  for(const label of items)n[label]=(n[label]??0)+1
  return n
}

// Inclusive Liang–Barsky clipping. Include a segment or connector crossing
// the chosen district even if both extremities lie outside it.
function touches(box:Box,a:XZ,b:XZ=a){
  let lo=0,hi=1
  for(let d=0;d<2;d++){
    const t=b[d]-a[d]
    if(!t){if(a[d]<box[d]||a[d]>box[d+2])return false;continue}
    const l=(box[d]-a[d])/t,r=(box[d+2]-a[d])/t
    lo=Math.max(lo,Math.min(l,r))
    hi=Math.min(hi,Math.max(l,r))
  }
  return hi>=lo
}
function selectors({ids,box}:Scope){
  const wanted=(id:string)=>!ids||ids.includes(id)
  const link=({a,b,along}:Joint)=>(wanted(a.id)||wanted(b.id))&&(!box||touches(box,a.xz,along?.[0].xz??b.xz))
  const end=(p:Pin)=>wanted(p.id)&&(!box||touches(box,p.xz))
  const road=(id:string,line:XZ[])=>wanted(id)&&(!box||line.some((p,i)=>i>0&&touches(box,line[i-1],p)))
  return {link,end,road}
}
const byKey=<T>(rows:T[],key:(item:T)=>string)=>{
  const result=new Map(rows.map(row=>[key(row),row]))
  assert.equal(result.size,rows.length,'Duplicate road or contact key')
  return result
}
function endpoints(j:Joint){
  return [j.a,j.b,...j.along??[]].filter(p=>p.end)
}
const endpoint=(p:Pin)=>p.id+'@'+p.end

export function roadLinks(planner:RoadPlanner,src:ReturnType<typeof roadSources>,scope:Scope={}){
  const ways=planner.roads.meta.roads,{roads,ends,links}=roadGeometry(ways),probe=roadProbe(planner)
  const source=byKey(roads.map(road=>({road,source:src.identify(road)})),r=>r.road.id)
  const take=selectors(scope)
  const inspect=(p:Pin)=>{
    const {road,source:{scope,id,part,layer}}=source.get(p.id)!
    return {...probe.inspect(road,p),source:{scope,id,part,layer}}
  }
  const found=links.filter(take.link).map(j=>{
    const x=source.get(j.a.id)!,y=source.get(j.b.id)!
    const a=inspect(j.a),b=inspect(j.b),across=probe.across(j)
    return {...j,a,b,across,...decide(j,a,b,x.source,y.source,across)}
  })
  const index=new Map<string,typeof found>(),terminal=new Map<string,typeof found>(),places=new Map<string,typeof found>()
  function add(table:typeof index,k:string,row:typeof found[number]){
    const v=table.get(k)??[]
    v.push(row)
    table.set(k,v)
  }
  for(const row of found){
    add(index,row.a.id,row)
    if(row.b.id!==row.a.id)add(index,row.b.id,row)
    for(const k of new Set(endpoints(row).map(endpoint)))add(terminal,k,row)
    if(row.kind!=='near'&&row.kind!=='overlap')add(places,row.a.xz.join(','),row)
  }
  const terminals=ends.filter(take.end).map(p=>{
    const key=endpoint(p),near=terminal.get(key)??[]
    const state=near.some(r=>r.state==='shared')?'shared':near.some(r=>r.kind!=='near')?'review':
      near.some(r=>r.state==='gap')?'gap':near.length?'near':'isolated'
    return {...p,key,state,links:near.map(r=>r.key),anchor:probe.sample(p.id,p.xz)}
  })
  const rows=roads.flatMap(({id,name,width,type,length,closed,at,edges})=>{
    const contacts=index.get(id)??[],line=[edges[0].a,...edges.map(e=>e.b)]
    if(!contacts.length&&!take.road(id,line))return []
    const [district,area]=planner.roads.district(...at(length/2))
    const neighbours=new Set<string>()
    const joints=contacts.flatMap(c=>{
      const other=c.a.id===id?c.b.id:c.a.id
      if(c.state==='shared'&&other!==id)neighbours.add(other)
      return [c.a,c.b,...c.along??[]].filter(q=>q.id===id).map(q=>({m:q.m,key:c.key}))
    }).sort((a,b)=>a.m-b.m)
    return [{id,agent:'ground.road.'+id,name,type,width,length:mm(length),closed,line,district,area,
      source:source.get(id)!.source,owner:probe.owner(id),neighbours:[...neighbours].sort(),joints}]
  })
  // A location is for spatial lookup only. It may contain mutually
  // incompatible floors; topology is always decided for a particular pair.
  const locations=[...places.values()].map(group=>{
    const xz=group[0].a.xz,[district,area]=planner.roads.district(...xz)
    return {xz,district,area,links:group.map(m=>m.key)}
  })
  return {settings,scope,counts:{roads:rows.length,segments:rows.reduce((n,r)=>n+r.line.length-1,0),
    locations:locations.length,geometry:counts(found.map(r=>r.kind)),
    sources:counts(rows.map(r=>r.source.note??r.source.scope)),ends:counts(terminals.map(r=>r.state)),
    links:counts(found.map(r=>r.state)),reasons:counts(found.map(r=>r.reason))},
    roads:rows,ends:terminals,locations,links:found}
}

type Report=ReturnType<typeof roadLinks>
type Link=Report['links'][number]
const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b)
const info=(r:Link)=>({key:r.key,ids:[r.a.id,r.b.id],xz:[r.a.xz,r.b.xz],dy:r.dy,
  anchors:[r.a,r.b].map(p=>({source:p.source,floor:p.anchor.floor,walk:p.anchor.walk})),
  state:r.state,reason:r.reason,failures:r.failures})
const sourceInfo=(r:Report['roads'][number])=>[r.name,r.type,r.owner,r.width,r.line,r.source]
/** Compare only like-for-like evidence. Reordered rows do not change a key.
 * Match the closest address on each pair first: adding a bend or a second
 * intersection must not rename an existing crossing in a change report. */
export function roadChanges(old:Report,current:Report){
  assert(same(old.settings,current.settings),'Incompatible road survey settings')
  assert(same(old.scope,{})||same(old.scope,current.scope),'Use a full or same-scope reference')
  const take=selectors(current.scope)
  const prev=old.links.filter(take.link)
  const wanted=new Set(prev.flatMap(q=>[q.a.id,q.b.id]))
  const left=byKey(old.roads.filter(r=>wanted.has(r.id)||take.road(r.id,r.line)),r=>r.id)
  const right=byKey(current.roads,r=>r.id)
  const removed=byKey(prev,r=>r.key),added=byKey(current.links,r=>r.key)
  const pair=(q:Link)=>JSON.stringify([q.a.id,q.a.source.scope,q.b.id,q.b.source.scope])
  const pairs=new Map<string,Link[]>()
  for(const b of current.links){
    const k=pair(b),group=pairs.get(k)??[]
    group.push(b)
    pairs.set(k,group)
  }
  const distances=prev.flatMap(a=>(pairs.get(pair(a))??[]).flatMap(b=>{
    const d=Math.max(separation(a.a.xz,b.a.xz),separation(a.b.xz,b.b.xz))
    return d<=reach?[{d,a,b}]:[]
  })).sort((a,b)=>a.d-b.d)
  const changed:{before:ReturnType<typeof info>;after:ReturnType<typeof info>}[]=[]
  const lost:ReturnType<typeof info>[]=[]
  for(const {a,b} of distances)if(removed.has(a.key)&&added.has(b.key)){
    removed.delete(a.key)
    added.delete(b.key)
    if(!same({...a,key:''},{...b,key:''}))changed.push({before:info(a),after:info(b)})
    if(a.state==='shared'&&b.state!=='shared')lost.push(info(a))
  }
  for(const q of removed.values())if(q.state==='shared')lost.push(info(q))
  const oldEnds=byKey(old.ends.filter(take.end),r=>r.key),newEnds=byKey(current.ends,r=>r.key)
  const endpoints=[...new Set([...oldEnds.keys(),...newEnds.keys()])].flatMap(key=>{
    const pick=(e:typeof old.ends[number]|undefined)=>e&&{xz:e.xz,state:e.state,anchor:e.anchor}
    const a=pick(oldEnds.get(key)),b=pick(newEnds.get(key))
    return same(a,b)?[]:[{key,before:a,after:b}]
  })
  return {roads:{added:[...right.keys()].filter(k=>!left.has(k)),removed:[...left.keys()].filter(k=>!right.has(k)),
    changed:[...right.keys()].filter(k=>left.has(k)&&!same(sourceInfo(left.get(k)!),sourceInfo(right.get(k)!)))},
    added:[...added.values()].map(info),removed:[...removed.values()].map(info),changed,lost,endpoints}
}

function main([out,...rest]:string[]){
  assert(out&&!out.startsWith('-'),'Expected NEW.json [--road id] [--box minX,minZ,maxX,maxZ] [--before OLD.json] [--source base.json] [--archive FULL.json]')
  const ids=new Set<string>()
  let box:Box|undefined,before:string|undefined,source:string|undefined,archive:string|undefined
  while(rest.length){
    const flag=rest.shift(),v=rest.shift()
    assert(v&&!v.startsWith('--'),'Missing value after '+flag)
    if(flag==='--road')ids.add(v.replace(/^ground\.road\./,''))
    else if(flag==='--before'&&!before)before=v
    else if(flag==='--source'&&!source)source=v
    else if(flag==='--archive'&&!archive)archive=v
    else if(flag==='--box'&&!box){
      const pieces=v.split(',')
      assert(pieces.length===4&&pieces.every(a=>a.trim()&&Number.isFinite(+a)),'Expected minX,minZ,maxX,maxZ')
      box=pieces.map(Number) as Box
      assert(box[0]<=box[2]&&box[1]<=box[3],'Inverted box')
    }else throw Error('Unknown or repeated flag '+flag)
  }
  const prior=before&&readFileSync(before)
  const base=prior?JSON.parse(prior.toString()) as Report&{world:string}:undefined
  const game=compile(loadSources('campus'),'campus'),s=surfaceFor(game)!,atlas=game.atlas!
  assert(s?.roads&&atlas.navigation,'Campus has no installed roads')
  for(const id of ids)assert(s.roads.meta.roads.some(r=>r[0]===id)||base?.roads.some(r=>r.id===id),'Unknown road '+id)
  const src=roadSources(source),planner=new RoadPlanner(s,game.entities)
  const result=roadLinks(planner,src,{...(ids.size?{ids:[...ids].sort()}:{}),...box&&{box}})
  const diff=base&&prior?{world:base.world,sha256:createHash('sha256').update(prior).digest('hex'),...roadChanges(base,result)}:undefined
  const report={world:game.version,geometry:atlas.geometry.sha256,contact:atlas.contact.sha256,
    navigation:atlas.navigation.sha256,source:atlas.source,layers:atlas.layers,base:src.sha256,...result,diff,
    note:'XZ and chainages in metres. A shared node has a common vertex and local static evidence only. No turn, access, walking or driving guarantee. No snapping. Inspect both arms and use detours.ts for nearby routes. In regional reports neighbours and joints are scoped.'}
  if(archive){
    // A future move may expand the local box. Keep a true previous network
    // for the union of the two footprints without reloading the whole game.
    const full=box||ids.size?roadLinks(planner,src):result
    writeFileSync(archive,JSON.stringify({...report,...full,diff:undefined})+'\n',{flag:'wx'})
  }
  writeFileSync(out,JSON.stringify(report)+'\n',{flag:'wx'})
  console.log(JSON.stringify({world:game.version,...result.counts,diff:diff&&{
    added:diff.added.length,removed:diff.removed.length,changed:diff.changed.length,lost:diff.lost.length}}))
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)main(process.argv.slice(2))
