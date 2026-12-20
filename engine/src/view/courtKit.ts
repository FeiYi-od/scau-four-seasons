// SPDX-License-Identifier: MIT
import type {Mesh,MeshStandardMaterial} from 'three'
import type {Portrait} from '../content/portrait'
import type {builds} from './residentsPose'

/** Keep the same recognisable kit when an idle resident takes a moving slot.
 * The field uniform and a fitted costume still take precedence. */
export function residentKit(row:{outfit:keyof typeof builds;face?:string;camo?:boolean},portrait=false,attire?:Portrait['attire']){
  if(row.camo)return 'varsity'
  if(portrait&&attire&&attire!=='authored')return attire
  // Outfit belongs to the authored identity, not to the current face preset.
  if(portrait&&row.face==='qiao')return 'sprig'
  if(portrait&&row.face==='lin')return 'relay'
  return row.face==='he'&&row.outfit==='varsity'?'track':row.outfit
}

export function residentHeadwear(style:ReturnType<typeof residentKit>,name:string){
  return name==='team-cap'||name==='storm-hood'||(style==='track'&&name==='court-band')
}

/** The court headband and both towelling cuffs share the actor's own trim.
 * The dark piping stays dark while the cream yarn takes on colour. Restore
 * the same material when this pool slot is re-used for another student. */
export function courtKit(){
  let trim:MeshStandardMaterial|undefined,original=0xffffff
  return (coach:boolean,garments:Mesh[])=>{
    if(coach===!!trim)return
    if(!coach){trim!.color.set(original);trim=undefined;return}
    trim=garments.find(piece=>piece.name==='court-band')?.material as MeshStandardMaterial|undefined
    if(trim){original=trim.color.getHex();trim.color.set(0xff933e)}
  }
}
