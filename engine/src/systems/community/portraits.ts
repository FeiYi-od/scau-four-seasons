// SPDX-License-Identifier: MIT
import {resolvePortrait,type Portrait} from '../../content/portrait'
import type {World} from '../../kernel/world'
import {editPlayerPortrait} from '../playerPortrait'
import {boundPose} from './bound'
import {heightBlocker,projectHeight} from './motion'
import type {Emit} from './state'

/** Snapshot of the permanent roster, including the players waiting off
 * court. No caller receives a writable reference to a pack or checkpoint. */
export function roster(w:World,id?:string){
  const people=w.state.social?.people
  return w.society.rows.filter(e=>id===undefined||e.id===id).map(e=>{
    const authored=e.resident.appearance,overlay=people?.[e.id]?.appearance
    return {id:e.id,name:e.name,active:w.society.active(e.id),
      authored:{...authored},overlay:overlay?{...overlay}:null,appearance:resolvePortrait(authored,overlay)}
  })
}

/** One atomic edit. A held object or a committed landing belongs to the
 * old skeleton until contact ends. Cosmetic changes remain independent. */
export function editPortrait(w:World,id:string,patch:Partial<Portrait>|null,emit:Emit,replace=false){
  if(id==='player')return editPlayerPortrait(w.state,patch,emit,replace)
  const s=w.state.social,m=s?.people[id],resident=w.defs.get(id)?.resident
  if(!s||!m||!resident)return 'not-a-resident'
  const authored=resident.appearance,next=patch===null?undefined:{...(replace?undefined:m.appearance),...patch}
  const height=next?.height??authored?.height
  const resize=height!==(m.appearance?.height??authored?.height)
  if(resize){
    const parcel=s.errands?.exchange,offer=s.intro?.handoff??s.loan
    if(m.lace||boundPose(m,w.state.tick)||m.handling&&!m.handling.sent||
      offer?.host===id&&offer.taken===undefined||
      parcel?.person===id&&parcel.reach!==undefined&&parcel.placed===undefined)return 'portrait-busy'
    if(heightBlocker(w,id,height))return 'portrait-blocked'
  }
  if(next)m.appearance=next
  else delete m.appearance
  if(resize)projectHeight(w,id,m)
  emit('portrait.changed',id,undefined,{...resolvePortrait(authored,next),reset:patch===null})
}
