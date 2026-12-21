// SPDX-License-Identifier: MIT
// Portable definitions are JSON documents. Mounts bind ports to stable IDs.
// Substitution is restricted to a whole value, with neither code execution
// nor interpolation into identifiers, filenames or expressions.
import {z} from 'zod'
import {PackSchema,type Entity,type Pack} from './schema'
import type {Input} from './compiler'
import {looseRadius} from './basket'
import {pairedGrip} from './grips'

const id=PackSchema.shape.id
export const MountSchema=z.strictObject({
  schema:z.literal(1),map:id,addon:id,requires:z.array(id).max(64),
  bindings:z.record(id,id)
})
export const portRoles=['anchor','travel','grip','ride','seat','zone','slide','entity','body','water','ride.basket','cargo.ball',
  'tool.prop','tool.blaster','tool.racket','tool.camera','pair.prop','pair.blaster'] as const
export const AddonSchema=z.strictObject({
  schema:z.literal(1),id,ports:z.record(id,z.enum(portRoles)),
  content:z.strictObject({
    title:PackSchema.shape.title,
    actions:z.array(z.unknown()).max(128).optional(),
    rules:z.array(z.unknown()).max(512).optional(),
    milestones:z.array(z.unknown()).max(32).optional(),
    apps:z.array(z.unknown()).max(32).optional()
  })
})
export type Port=z.infer<typeof AddonSchema>['ports'][string]
// Discovery and validation must agree even for roles with nested predicates.
export function hasPort(target:Entity,role:Port){
  switch(role){
    case 'entity':return true
    case 'ride.basket':return !!target.ride?.basket
    case 'cargo.ball':return !!target.grip&&looseRadius(target)!==undefined
    case 'travel':return !!target.anchor?.travel
    case 'pair.prop':case 'pair.blaster':return pairedGrip(target)&&target.grip?.tool===role.slice(5)
    case 'tool.camera':case 'tool.racket':case 'tool.prop':case 'tool.blaster':
      return target.grip?.tool===role.slice(5)
    default:return !!target[role]
  }
}
export function mountAddon(input:unknown,source:unknown,file:string,origin:string):Input{
  const link=MountSchema.parse(input),addon=AddonSchema.parse(source)
  if(addon.id!==link.addon)throw Error('addon-id '+origin)
  const used=new Set<string>(),ports:Record<string,Port>=Object.create(null)
  for(const [key,role] of Object.entries(addon.ports)){
    if(!Object.hasOwn(link.bindings,key))throw Error('missing-binding '+file+' '+key)
    ports[key]=role
  }
  for(const key of Object.keys(link.bindings))if(!Object.hasOwn(ports,key))throw Error('unknown-binding '+file+' '+key)
  const content=JSON.parse(JSON.stringify(addon.content),(_k,v)=>{
    if(typeof v!=='string'||!v.startsWith('$'))return v
    const name=v.slice(1)
    if(!Object.hasOwn(ports,name))throw Error('unknown-port '+origin+' '+name)
    used.add(name)
    return link.bindings[name]
  })
  for(const key of Object.keys(ports))if(!used.has(key))throw Error('unused-port '+origin+' '+key)
  const data:Pack=PackSchema.parse({schema:1,id:addon.id,map:link.map,requires:link.requires,entities:[],...content})
  const origins:Record<string,string>={}
  for(const table of ['apps','actions','rules','milestones'] as const){
    data[table]?.forEach((row,i)=>{origins[row.id]=origin+'#/content/'+table+'/'+i})
  }
  return {file,origins,data,generated:true,mount:{source:origin,bindings:link.bindings,ports}}
}
