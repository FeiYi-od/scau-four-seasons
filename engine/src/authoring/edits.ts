// The authoring format addresses stable IDs. Arrays, JSON paths and filesystem
// paths are implementation details, never client-supplied mutation targets.
import {z} from 'zod'
import {command,chord} from './requests'
import {PackSchema,PortraitPatchSchema,type Entity,type Pack,type WorldDef} from '../content/schema'
import {hash} from '../content/compiler'
import {envelope} from '../content/lathe'
import {ensure,isKey,limits} from './rehearse'

const entity=PackSchema.shape.entities.element
const slot=entity.shape.seat.unwrap().shape.slots.element
const rule=PackSchema.shape.rules.unwrap().element
const action=PackSchema.shape.actions.unwrap().element
const path=PackSchema.shape.paths.unwrap().element
const milestone=PackSchema.shape.milestones.unwrap().element
const app=PackSchema.shape.apps.unwrap().element
export const id=entity.shape.id
const section=z.enum(['entities','rules','actions','paths','apps','milestones'])
const put=z.enum(['add','replace'])
const edit=z.union([
  z.strictObject({op:put,section:z.literal('entities'),value:entity}),
  z.strictObject({op:put,section:z.literal('rules'),value:rule}),
  z.strictObject({op:put,section:z.literal('actions'),value:action}),
  z.strictObject({op:put,section:z.literal('paths'),value:path}),
  z.strictObject({op:put,section:z.literal('apps'),value:app}),
  z.strictObject({op:put,section:z.literal('milestones'),value:milestone}),
  z.strictObject({op:z.literal('remove'),section,id}),
  z.strictObject({op:z.literal('portrait'),id,appearance:PortraitPatchSchema.nullable(),
    replace:z.literal(true).optional().describe('Replace the authored appearance layer instead of merging fields')}),
  z.strictObject({op:z.literal('move'),id,p:entity.shape.p,yaw:entity.shape.yaw}),
  z.strictObject({op:z.literal('physics'),id,mode:z.enum(['fixed','dynamic']).optional(),
    mass:z.number().positive().max(10000).optional(),friction:z.number().min(0).max(3).optional(),
    restitution:z.number().min(0).max(1).optional(),reach:z.number().positive().max(3).optional()}),
  z.strictObject({op:z.enum(['seat.add','seat.replace']),id,slot}),
  z.strictObject({op:z.literal('seat.remove'),id,slotId:id})
])
const tick=z.int().positive().max(limits.ticks)
const window=z.tuple([tick,tick]).optional().describe('Inclusive ticks relative to this rehearsal. First tick is 1.')
const label={id:id.optional()}
const sequence={...label,events:z.array(rule.shape.on).min(2).max(limits.path),ticks:window,
  within:z.int().min(0).max(limits.ticks).optional().describe('Maximum ticks between first and last facts')}
const assertion=z.discriminatedUnion('kind',[
  z.strictObject({...label,kind:z.literal('count'),on:rule.shape.on,equals:z.int().min(0).max(limits.events),ticks:window}),
  z.strictObject({...sequence,kind:z.literal('order')}),
  z.strictObject({...sequence,kind:z.literal('cause'),from:z.literal('checkpoint').optional()
    .describe('Allow retained ancestors as a prefix. The last fact must be new.')}),
  z.strictObject({...label,kind:z.literal('flag'),key:id,equals:z.union([z.boolean(),z.number(),z.null()])}),
  z.strictObject({...label,kind:z.literal('held'),equals:id.nullable()}),
  z.strictObject({...label,kind:z.literal('inBasket'),vehicle:id,item:id,equals:z.boolean()}),
  z.strictObject({...label,kind:z.literal('gate'),entity:id,open:z.boolean()})
])
export type Assertion=z.infer<typeof assertion>
export const verification=z.strictObject({
  steps:z.array(z.union([
    z.strictObject({ticks:tick.optional()}),
    z.strictObject({cmd:command,ticks:tick.optional(),
      reject:z.string().min(1).max(80).optional().describe('Exact reason required for this command to be rejected on its own tick')}),
    z.strictObject({cmds:chord(limits.commands),ticks:tick.optional()})
  ])).min(1).max(limits.steps),
  expect:z.array(rule.shape.on).max(limits.expect).optional(),
  assertions:z.array(assertion).max(limits.assertions).optional()
})
export const proposal=z.strictObject({
  schema:z.literal(1),map:id,id,author:z.string().trim().min(1).max(80),pack:id,
  version:z.string().regex(/^[a-f0-9]{64}$/).optional(),
  create:z.strictObject({title:PackSchema.shape.title,requires:z.array(id).max(64)}).optional(),
  edits:z.array(edit).min(1).max(64),
  verify:verification.optional(),
  budget:z.strictObject({
    dynamic:z.number().int().nonnegative().optional(),props:z.number().int().nonnegative().optional(),
    zonePairs:z.number().int().nonnegative().optional(),slots:z.number().int().nonnegative().optional()
  }).optional()
})
export type Proposal=z.infer<typeof proposal>
type Edit=Proposal['edits'][number]
type Section=z.infer<typeof section>
type Row=Entity|z.infer<typeof rule>|z.infer<typeof action>|z.infer<typeof path>|z.infer<typeof app>|z.infer<typeof milestone>
export const schema=()=>z.toJSONSchema(proposal,{target:'draft-2020-12',unrepresentable:'any'})

const keyOf=(op:Edit)=>'value' in op?op.value.id:op.id
const tableOf=(op:Edit):Section=>'section' in op?op.section:'entities'
const signature=(value:unknown)=>value===undefined?null:hash(JSON.stringify(value))
export function fingerprints(pack:Pack|undefined,tx:Proposal){
  // A seat edit reads the entire host. Two authors modifying different chairs
  // can rebase; a simultaneous change to this chair's geometry needs review.
  const entries=new Map<string,string|null>()
  for(const op of tx.edits){
    const section=tableOf(op),id=keyOf(op)
    entries.set(section+'/'+id,signature(pack?.[section]?.find(r=>r.id===id)))
  }
  entries.set('pack',signature(pack&&{map:pack.map,id:pack.id,requires:pack.requires,spawn:pack.spawn,sky:pack.sky}))
  return Object.fromEntries(entries)
}

// Source primitives outside the editing budget still need collision checks in CI.
export function inspectable(e:Entity){
  if(e.plot||e.stair||e.slide||e.ride||e.ring||e.view?.asset||e.view?.node||e.view?.offset)return false
  const r=e.resident
  if(r)return !r.kit&&!r.offer&&!r.returnItem&&!r.courtMentor&&!r.portrait
  if(e.body)return !e.body.rotation&&e.body.mode!=='kinematic'&&
    !!e.view&&['box','bench','crate','sphere','ball','lathe'].includes(e.view.kind)
  return !e.view&&!!(e.anchor||e.zone)&&!e.zone?.door
}
export function restriction(e:Entity){
  if(!inspectable(e))return 'source-owned'
  if(!e.body)return
  const v=e.view!.kind
  if((v==='ball'||v==='sphere')!==(e.body.shape==='ball'))return 'shape-mismatch'
  if((v==='lathe')!==(e.body.shape==='lathe'))return 'shape-mismatch'
  const lengths=envelope(e.body)
  if(Math.min(...lengths)<.08||Math.max(...lengths)>10)return 'prop-size'
  if(e.grip&&e.grip.reach>3)return 'grip-range'
  if(e.zone||e.anchor)return 'mixed-entity'
  if(e.seat&&e.seat.slots.length>64)return 'slot-budget'
}
export const editable=(e:Entity)=>!restriction(e)
// Rules may observe a reply without owning a character's post. Any other
// incoming link (story cast, meeting point, recipient…) needs its author.
export function residentOwners(d:WorldDef,id:string){
  return (d.refs[id]??[]).filter(ref=>!d.rules.some(r=>r.id===ref))
}
export function protectResidents(d:WorldDef,tx:Proposal){
  const removed=new Set(tx.edits.filter(e=>e.op==='remove').map(keyOf))
  for(const op of tx.edits){
    if(op.op==='portrait'||tableOf(op)!=='entities')continue
    const id=keyOf(op)
    const was=d.entities.find(e=>e.id===id)
    if(!was||d.index[id].pack!==tx.pack)continue
    if('value' in op&&op.section==='entities')
      ensure(!!op.value.resident===!!was.resident,'resident-kind',{id})
    if(!was.resident)continue
    const owners=residentOwners(d,id)
    // Undoing a new actor and their meeting point together is safe.
    if(op.op==='remove'&&owners.every(ref=>removed.has(ref)))continue
    ensure(!owners.length,'source-owned',{id,referencedBy:owners,source:d.index[id]})
  }
}
function checkPrimitive(e:Entity){
  const reason=restriction(e)
  if(reason)ensure(false,reason,{id:e.id})
}

export function editPack(source:Pack|undefined,tx:Proposal){
  ensure(isKey(tx.pack)&&Boolean(source)!==Boolean(tx.create),source?'pack-exists':'pack-not-found',{pack:tx.pack})
  const result:Pack=source?structuredClone(source):{
    schema:1,id:tx.pack,map:tx.map,title:tx.create!.title,requires:tx.create!.requires,entities:[]
  }
  const touched=new Set<string>()
  for(const op of tx.edits){
    const key=keyOf(op),section=tableOf(op)
    const rows:Row[]=result[section]??(result[section]=[])
    const i=rows.findIndex(row=>row.id===key)
    ensure(op.op==='add'?i<0:i>=0,i<0?'unknown-id':'duplicate-id',{section,id:key})
    // A portrait is the only permitted edit to a source-owned resident.
    // Retain the same full-row fingerprint as seat edits for rebase/undo.
    if(op.op==='portrait'){
      const owner=(rows[i] as Entity).resident
      ensure(owner,'not-a-resident',{id:key})
      if(op.appearance===null)delete owner.appearance
      else owner.appearance=op.replace?{...op.appearance}:{...owner.appearance,...op.appearance}
      touched.add(key)
      continue
    }
    if(i>=0&&section==='entities')checkPrimitive(rows[i] as Entity)
    if(op.op==='remove'){
      rows.splice(i,1)
    }else if('value' in op){
      const value=structuredClone(op.value)
      if(op.section==='entities')checkPrimitive(op.value)
      if(i<0)rows.push(value)
      else rows[i]=value
    }else{
      const e=rows[i] as Entity
      if(op.op==='move'){
        ensure(e.body||e.resident,'not-a-prop',{id:key})
        // Walk waypoints are absolute foot coordinates. Preserve the route
        // relative to home on a move. Replace can redraw individual points.
        for(const point of e.resident?.walk??[])
          for(let j=0;j<3;j++)point[j]+=op.p[j]-e.p[j]
        e.p=op.p
        if(op.yaw!==undefined)e.yaw=op.yaw
      }else if(op.op==='physics'){
        const b=e.body
        ensure(b,'not-a-prop',{id:key})
        if(op.mode)b.mode=op.mode
        if(op.friction!==undefined)b.friction=op.friction
        if(op.restitution!==undefined)b.restitution=op.restitution
        if(b.mode==='fixed'){
          ensure(op.reach===undefined&&op.mass===undefined,'fixed-body',{id:key})
          delete b.mass
          delete e.grip
        }else{
          if(op.mass!==undefined)b.mass=op.mass
          // A reach adjustment must preserve authored grips, ports and hand relationships.
          if(op.reach!==undefined)e.grip={...e.grip,reach:op.reach}
        }
      }else{
        ensure(e.body?.shape==='box','seat-host',{id:key})
        const slots=(e.seat??={slots:[]}).slots
        const slotId='slot' in op?op.slot.id:op.slotId
        const index=slots.findIndex(r=>r.id===slotId)
        ensure(op.op==='seat.add'?index<0:index>=0,index<0?'unknown-seat':'duplicate-seat',{id:key+'.'+slotId})
        if(op.op==='seat.remove'){
          slots.splice(index,1)
          if(!slots.length)delete e.seat
        }else if(index<0)slots.push(op.slot)
        else slots[index]=op.slot
      }
      checkPrimitive(e)
    }
    touched.add(key)
  }
  PackSchema.parse(result)
  ensure(JSON.stringify(result)!==JSON.stringify(source),'no-changes')
  return {result,touched}
}

// Keep unrelated lines unchanged on the common edit-in-place path. Do not
// guess offsets: only substitute exact standalone rows, then reparse and
// compare with the validated package. Structural edits use the normal writer.
export function formatPack(original:string|null,pack:Pack,touched:Set<string>){
  const full=()=>JSON.stringify(pack,null,2)+'\n'
  if(original===null)return full()
  const source=JSON.parse(original) as Pack
  let next=original
  for(const table of ['entities','actions','rules','paths','apps','milestones'] as const){
    const old=source[table]??[],rows=pack[table]??[]
    if(old.length!==rows.length)return full()
    for(const [i,row] of rows.entries()){
      if(row.id!==old[i].id)return full()
      if(!touched.has(row.id))continue
      const single=(v:unknown)=>JSON.stringify(v)
      const pretty=(v:unknown)=>JSON.stringify(v,null,2).replaceAll('\n','\n    ')
      const render=[single,pretty].find(f=>next.includes(f(old[i])))
      if(!render)return full()
      next=next.replace(render(old[i]),()=>render(row))
    }
  }
  const same=JSON.stringify(PackSchema.parse(JSON.parse(next)))===JSON.stringify(PackSchema.parse(pack))
  return same?next:full()
}
