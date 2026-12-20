// SPDX-License-Identifier: MIT
import {isPortraitPatch,neutral,resolvePortrait,type Portrait} from '../content/portrait'
import type {TravelState} from '../kernel/protocol'
import {initialPersona,wearing,type Persona} from './persona'
import type {Emit} from './community/state'

// One physical skeleton drives driving, sitting, contact and eye height.
// A cosmetic head must not resize the collision capsule behind those systems.
export const playerHeight=176
export function playerKit(p:Persona=initialPersona):Portrait['attire']{
  return p.outfit==='weave'?'authored':p.outfit
}

export function isPlayerPortrait(p:unknown):p is Portrait{
  return isPortraitPatch(p)&&p.model==='atelier'&&p.height===playerHeight&&
    Object.keys(neutral).every(k=>Object.hasOwn(p,k))
}

export function wearPlayerKit(state:TravelState){
  const portrait=state.playerPortrait,attire=playerKit(state.appearance)
  if(portrait&&portrait.attire!==attire)state.playerPortrait={...portrait,attire}
}

/** Apply the same validated patch dialect as the residents. The base student
 * persists under a helmet or imported costume. The wardrobe owns the outfit. */
export function editPlayerPortrait(s:TravelState,patch:Partial<Portrait>|null,emit:Emit,replace:boolean){
  if(patch===null){
    delete s.playerPortrait
    emit('portrait.changed','player',undefined,{reset:true})
    return
  }
  if(patch.height!==undefined&&patch.height!==playerHeight)return 'player-rig-height'
  if(patch.model!==undefined&&patch.model!=='atelier')return 'use-appearance-model'
  if(patch.attire&&patch.attire!=='authored'&&patch.attire!==(s.appearance??initialPersona).outfit){
    s.appearance=wearing(s.appearance,{outfit:patch.attire})
    emit('appearance.changed','player',undefined,{...s.appearance})
  }
  const previous=replace?undefined:s.playerPortrait
  s.playerPortrait={...resolvePortrait(previous,patch),height:playerHeight,attire:playerKit(s.appearance)}
  emit('portrait.changed','player',undefined,{...s.playerPortrait,reset:false})
}
