// SPDX-License-Identifier: MIT
// Built offline. Keep the complete version for tools and exact replays.
// A save can survive a visual rebake if all simulation inputs still agree.
import {createHash} from 'node:crypto'
import type {WorldDef} from './schema'
export function simulationKey(def:WorldDef){
  const {contact,navigation,cover,finishes,layers}=def.atlas??{}
  const entities=def.entities.map(// Portable courts add no permanent collision. A save with an installed net
    // additionally checks its exact location on restore.
    ({view,name,plot,seat,court,...rest})=>({
    // Art-only screen placement, lettering and conversation must not
    // invalidate a player's save. Match rules and physics still do.
    ...rest,...rest.pitch&&{pitch:{...rest.pitch,talk:undefined,board:undefined,teams:undefined}},...(rest.anchor?{anchor:{...rest.anchor,aliases:undefined,plan:undefined,shortLabel:undefined}}:{}),...(seat?{seat:seat.slots.map(({source,...slot})=>slot)}:{})
  }))
  const actions=def.actions.map(({title,description,icon,steps,...rest})=>({
    ...rest,steps:steps?.map(({label,...goal})=>goal)
  }))
  // Array order is significant for contact creation and rule scheduling.
  return createHash('sha256').update(JSON.stringify({
    protocol:1,map:def.id,spawn:def.spawn,cycle:def.sky?.cycle,entities,actions,rules:def.rules,paths:def.paths,
    contacts:contact?.sha256,navigation:navigation?.sha256,cover:cover?.sha256,finishes:finishes?.sha256,
    layers:layers?.length?layers.map(f=>f.sha256):undefined
  })).digest('hex')
}
