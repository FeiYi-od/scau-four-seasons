// SPDX-License-Identifier: MIT
import type {Input} from './compiler'
import type {Entity,Vec,WorldDef} from './schema'

/** Offline evidence about a source object. A rendered instance can exist
 * without a usable host; a host can serve many individually named instances.
 * Slot strings are stable command addresses, not indexes into a draw call. */
export const partKinds=['seat','ride','grip','slide','ring','anchor','zone','plot','solid','visual'] as const
export type PartKind=typeof partKinds[number]
export type PartRender={
  source:string
  asset?:string
  node?:string
  instance?:number
  component?:string // a named disjoint part of this instance
  marker?:{kind:'hinge'|'end';object:string;p:Vec}
  pieces?:string[]
}
export type Part={
  id:string
  name:string
  kind:PartKind
  render?:PartRender
  host?:string
  slots?:string[]
  p?:Vec
  reason?:string
  obstacle?:string
}
type ReadParts=(def:WorldDef)=>Iterable<Part>
// Keep large unbound or inaccessible inventories out of the web bundle,
// simulation digests, save files and normal compilation. Adapters provide
// observations only; they cannot add colliders or edit a World here.
const readers=new WeakMap<Input,ReadParts>()
export function partReader(input:Input,read:ReadParts){
  readers.set(input,read)
  return input
}
export function partKind(e:Entity):PartKind{
  if(e.seat||e.view?.kind==='bench')return 'seat'
  for(const key of ['ride','grip','slide','ring','anchor','zone','plot'] as const)if(e[key])return key
  return e.body?'solid':'visual'
}
export function nativePart(e:Entity):Part{
  const id=e.id
  const slots=e.seat?.slots.map(s=>id+'.'+s.id)
  const texture=e.view
  const source=e.seat?.slots.find(s=>s.source)?.source
  return {id,host:id,name:e.name,kind:partKind(e),slots,
    render:texture?{source:texture.kind,asset:texture.asset,node:texture.node}:source?{source}:undefined}
}
export function* readParts(def:WorldDef,inputs:Input[]){
  const seen=new Set<string>()
  for(const input of inputs){
    const read=readers.get(input)
    if(!read)continue
    const pack=(input.data as {id:string}).id
    if(!def.packs.includes(pack))continue
    for(const part of read(def)){
      if(part.host)seen.add(part.host)
      yield {pack:part.host?def.index[part.host]?.pack??pack:pack,part}
    }
  }
  for(const e of def.entities)if(!seen.has(e.id))
    yield {pack:def.index[e.id].pack,part:nativePart(e)}
}
