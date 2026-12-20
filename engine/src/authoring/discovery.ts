// SPDX-License-Identifier: MIT
import {z} from 'zod'
import type {Input} from '../content/compiler'
import {hasPort,portRoles} from '../content/addons'
import {PackSchema,type Entity,type Pack,type WorldDef} from '../content/schema'
import {matchesPlace,placeEvidence,placeMatcher} from '../content/places'
import {HZ,specs} from '../kernel/protocol'
import {eventCatalog} from '../kernel/catalog'
import {runLimits} from './contract'
import {ruleLimits} from '../kernel/rules'
import {dist} from '../kernel/math'
import type {World} from '../kernel/world'
import {climates,seasons} from '../systems/weather'
import {id,residentOwners,restriction} from './edits'
import {apps,channels,compatibility,graph,kinds,nodes,packages,resources} from './inventory'
import {digest} from './storage'
import {ensure,limits} from './rehearse'

const commands=Object.fromEntries(Object.entries(specs).filter(([name])=>!name.startsWith('debug.')))
const operations={
  discover:'maps, protocols and capabilities',schema:'JSON Schemas for proposals, queries, manifests and CI',
  portraits:'read resolved NPC profiles, author presets and live overrides by optional resident ID',
  portrait:'apply an NPC portrait patch or reset to an isolated snapshot',
  characters:'inspect registered skinned actors, resident links, head fingerprints and swap commands',
  components:'trace a Blender object, material, instance, building or picked source ID',
  models:'reconcile Blender sites, shots, survey status and compiled plot identities',
  ground:'resolve instanced trees, road, ground, bridge and water sources',
  geometry:'resolve a picked face, section, cover and levels of physical support',
  parts:'trace rendered parts to physics, registered slots, occupancy and missing bindings',
  context:'filter logical objects and follow incoming/outgoing references',catalog:'commands, events, activities and entity names',
  validate:'compile package dependencies and model bindings',nearby:'objects near spawn',
  inspect:'one native definition and source',probe:'point clearance, support, nearby items and seats',
  actor:'current posture, control, reachability and available actions',
  space:'describe support or trace, resolve and route by mode, point or object ID',
  environment:'simulated time, sun, season, weather, road and shelter at spawn',route:'compute a route to an ID',
  run:'ordinary player input recording',replay:'play a versioned recording',manifest:'portable branch inventory',
  verify:'check assertions and replay an isolated input trial without editing the world',
  integrate:'read-only multi-author merge check',preview:'read-only single-pack rehearsal',
  rebase:'refresh a reviewed proposal after unrelated changes',history:'local receipts and workspace events',
  inverse:'preview selective undo from a local receipt, preserving unrelated later edits',
  commit:'publish one reviewed package',rollback:'restore one unchanged publication'
}
export function discover(inputs:Input[],d?:WorldDef){
  const data=inputs.map(x=>x.data as Pack)
  const maps=[...new Set(data.map(p=>p.map))].sort().map(id=>{
    const base=data.find(p=>p.map===id&&p.spawn)
    return {id,title:base?.title,spawn:base?.spawn,packs:data.filter(p=>p.map===id).map(p=>p.id).sort()}
  })
  const client={schema:1,install:'npm ci',cli:'npm run -s agent -- <map> <operation> [id]',documentation:'docs/authoring.md',
    repository:['discover','schema','schema --only=<key>','manifest','ci','ci --baseline','ci --config'],maps,operations,writes:['commit','rollback'],
    // An argument follows the operation. stdin values name schemas in the
    // repository schema response, or a previous operation's JSON output.
    arguments:{schema:'key?',portraits:'id? --snapshot?',inspect:'id',nearby:'radius?',history:'transaction?',route:'id'},
    stdin:{portrait:'portrait','portraits --snapshot':'run.data.snapshot',components:'components',ground:'ground',geometry:'geometry',models:'models',context:'context',parts:'parts',probe:'probe',space:'space',run:'run',replay:'run.data.recording',
      integrate:'integrate',verify:'verifyRequest',preview:'proposal',commit:'plan',rebase:'plan',rollback:'receipt',inverse:'inverse',
      'ci --config':'ci','ci --baseline':'manifest.data'},
    project:{pack:'content/packs/<id>.json',addon:'content/addons/<id>.json',ports:portRoles,
      mount:'content/installs/<map>.<addon>.json',example:'docs/examples/authoring/haven.json',resident:'docs/examples/authoring/classmate.json'},
    units:{position:'metres',axes:['east','up','south'],angle:'radians',hz:HZ},
    verification:{schema:'verification',assertions:['count','order','cause','flag','held','gate','inBasket'],
      checkpoint:'verify accepts snapshot. cause.from=checkpoint may include retained ancestors before the last fact.',
      input:'At most one of cmd or cmds. An ordered cmds array runs once on the first tick of this step.',
      ticks:'inclusive intervals relative to step 1, tick 1',reject:'exact reason on a single cmd only'},
    commands,climates,seasons,kinds,limits,runLimits,ruleLimits}
  if(!d)return client
  const abilities=new Map<string,number>()
  for(const e of d.entities)for(const cap of capabilities(e))abilities.set(cap,(abilities.get(cap)??0)+1)
  return {...client,map:d.id,version:d.version,compatibility:compatibility(d),spawn:d.spawn,
    packs:packages(d,inputs),capabilities:Object.fromEntries(abilities),events:eventCatalog(d),
    applications:apps(d).map(a=>a.id),channels:channels(d),cost:resources(d).counts}
}

const point=PackSchema.shape.entities.element.shape.p
export const contextSchema=z.strictObject({
  schema:z.literal(1),id:id.optional(),pack:id.optional(),query:z.string().trim().max(100).optional(),
  kind:z.enum(kinds).optional(),capability:id.optional(),writable:z.boolean().optional(),
  fitsBasket:id.optional().describe('Given a grippable ball ID find compatible carriers, or vice versa. Sizes are metres. Fit does not imply present, empty or reachable.'),
  around:z.strictObject({center:z.union([id,point]),radius:z.number().positive().max(500)}).optional(),
  limit:z.number().int().positive().max(128).optional(),
  cursor:z.strictObject({version:z.string(),filter:z.string(),offset:z.number().int().nonnegative()}).optional()
})
function capabilities(e:Entity){
  const list:string[]=portRoles.filter(role=>hasPort(e,role))
  if(e.ride?.cart)list.push('cart','sit')
  if(e.resident)list.push('portrait')
  if(e.plot)list.push('plot')
  if(e.ring)list.push('ring')
  if(e.body)list.push(e.body.shape,e.body.mode)
  return list
}
// A page is only valid for the same query on the same compiled map. Slot
// centres use the engine's actual seat frame, including the host's rotation.
export function context(w:World,inputs:Input[],raw:unknown){
  const {cursor,limit=24,...filter}=contextSchema.parse(raw),d=w.def
  const stamp=digest(filter),version=d.version
  if(cursor)ensure(cursor.version===version&&cursor.filter===stamp,'stale-cursor',{version})
  const items=nodes(d),refs=graph(d),packs=new Map(packages(d,inputs).map(p=>[p.id,p]))
  const pos=(id:string)=>id==='player'||w.defs.has(id)?w.position(id):w.seats.resolve(id)?.p
  const at=filter.around?.center,center=typeof at==='string'?pos(at):at
  if(at)ensure(center,'not-spatial',{id:at})
  if(filter.id)ensure(items.has(filter.id),'unknown-id',{id:filter.id})
  if(filter.pack)ensure(packs.has(filter.pack),'unknown-pack',{pack:filter.pack})
  const q=filter.query?.normalize('NFC').toLowerCase(),match=q?placeMatcher(q):undefined
  const partner=filter.fitsBasket?w.defs.get(filter.fitsBasket):undefined
  if(filter.fitsBasket)ensure(partner&&(hasPort(partner,'ride.basket')||hasPort(partner,'cargo.ball')),
    'not-basket-partner',{id:filter.fitsBasket,expected:['ride.basket','cargo.ball']})
  const rows=[]
  for(const [id,node] of items){
    const source=d.index[id],host=node.host
    if(filter.id&&id!==filter.id||filter.pack&&source.pack!==filter.pack||filter.kind&&node.kind!==filter.kind)continue
    if(q&&![id,node.name,source.origin,...host?.tags??[]].some(s=>s?.normalize('NFC').toLowerCase().includes(q))&&
      !(host&&match&&matchesPlace(d,host,match)))continue
    let basket
    if(partner){
      if(node.kind!=='entity'||!host)continue
      const [vehicle,item]=partner.ride?.basket?[partner,host]:[host,partner]
      if(!hasPort(item,'cargo.ball')||!hasPort(vehicle,'ride.basket'))continue
      const relation=w.cargo(item.id,vehicle.id)
      if(relation?.kind!=='item'||!relation.fits)continue
      basket=relation
    }
    const caps=node.kind==='slot'?['sit']:host?capabilities(host):[]
    if(filter.capability&&!caps.includes(filter.capability))continue
    const portrait=host?.resident&&node.kind==='entity'&&packs.get(source.pack)?.writable
    const reason=portrait?undefined:!packs.get(source.pack)?.writable||node.kind==='asset'?'source-owned':host&&restriction(host)
    const writable=!reason
    if(filter.writable!==undefined&&writable!==filter.writable)continue
    const p=pos(id),distance=p&&center?dist(center,p):undefined
    if(filter.around&&(distance===undefined||distance>filter.around.radius))continue
    rows.push({id,kind:node.kind,name:node.name,parent:node.parent,p,distance,
      ...(basket?{basket}:{}),...portrait&&{allowedEdits:!restriction(host)&&!residentOwners(d,id).length?
        ['portrait','move','replace','remove']:['portrait']},
      place:host&&placeEvidence(d,host,match),
      capabilities:caps,writable,restriction:reason,writeTarget:writable?(node.parent??id):undefined,
      source,uses:refs.outgoing(id),usedBy:refs.incoming(id)})
  }
  rows.sort((a,b)=>(a.distance??0)-(b.distance??0)||(a.id<b.id?-1:a.id>b.id?1:0))
  const start=cursor?.offset??0,end=start+limit
  return {schema:1,map:d.id,version,center,total:rows.length,items:rows.slice(start,end),
    next:end<rows.length?{version,filter:stamp,offset:end}:null}
}
