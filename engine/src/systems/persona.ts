// SPDX-License-Identifier: MIT
import {bottoms,shoes,headwear,headColors,hairPin,pinSides,type Separates,type HeadStyle} from './garments'
/** Character and equipment are independent. Switching a rig preserves the
 * actor's body, seat, vehicle, held objects, trajectory and input. Local
 * bytes and filenames never enter a save, command, event or recording. */
export const models=['human','kite','custom'] as const
export const outfits=['home','court','trail','weave','varsity','expedition','scholar','kapok','mist','sprig','relay','pine'] as const
export type Persona=Separates&HeadStyle&{
  model:typeof models[number]
  outfit:typeof outfits[number]
  reel:boolean
  mask?:boolean
  maskStyle?:'silk'|'visor'
  asset?:string
}
export const initialPersona:Readonly<Persona>=Object.freeze({model:'human',outfit:'home',reel:false})
export const personalHelmet=(p?:Persona)=>p?.model==='kite'
// The fitted cowl belongs to the local student skeleton. A custom GLB has
// its own head proportions, the flight rig its own integral helmet.
export const masked=(p:Persona)=>p.model==='human'&&(p.mask??p.outfit==='weave')
export function digestId(x:unknown):x is string{
  return typeof x==='string'&&/^[a-f0-9]{64}$/.test(x)
}
export function validPersona(x:unknown):x is Persona{
  if(!x||typeof x!=='object'||Array.isArray(x))return false
  const a=x as Persona
  return Object.keys(a).every(k=>['asset','model','outfit','reel','mask','maskStyle','bottom','shoes','headwear','headColor','pinSide'].includes(k))&&models.includes(a.model)&&
    (a.headwear===undefined||a.model==='human'&&headwear.includes(a.headwear))&&
    (a.headColor===undefined||a.model==='human'&&!!a.headwear&&a.headwear!=='auto'&&a.headwear!=='none'&&headColors.includes(a.headColor))&&
    (a.pinSide===undefined||hairPin(a.headwear)&&pinSides.includes(a.pinSide))&&
    (a.bottom===undefined||a.model==='human'&&bottoms.includes(a.bottom))&&
    (a.shoes===undefined||a.model==='human'&&shoes.includes(a.shoes))&&
    outfits.includes(a.outfit)&&typeof a.reel==='boolean'&&
    (a.maskStyle===undefined||a.model==='human'&&['silk','visor'].includes(a.maskStyle))&&
    (a.mask===undefined||typeof a.mask==='boolean'&&a.model==='human')&&(a.model==='custom'?digestId(a.asset):a.asset===undefined)
}
export function wearing(current:Persona|undefined,c:Partial<Persona>):Persona{
  const before=current??initialPersona
  const model=c.model??before.model
  const outfit=c.outfit??before.outfit
  const reel=c.reel??(before.model===model?before.reel:model==='kite')
  const maskStyle=c.maskStyle??(model===before.model?before.maskStyle:undefined)
  const mask=c.mask??(outfit===before.outfit&&model===before.model?before.mask:undefined)??(outfit==='weave'?true:undefined)
  // Selecting a whole kit clears unmentioned separates. A partial command
  // (e.g. just shoes, or just a wrist attachment) preserves all other slots.
  const keep=model===before.model&&c.outfit===undefined
  const bottom=model==='human'?(c.bottom??(keep?before.bottom:undefined)):undefined
  const shoes=model==='human'?(c.shoes??(keep?before.shoes:undefined)):undefined
  const hat=model==='human'?(c.headwear??before.headwear):undefined
  const tint=c.headColor??(c.headwear===undefined||hat===before.headwear?before.headColor:undefined)
  const worn:HeadStyle={}
  if(hat&&hat!=='auto'){
    worn.headwear=hat
    if(hat!=='none'&&tint)worn.headColor=tint
    if(hairPin(hat))worn.pinSide=c.pinSide??before.pinSide??'right'
  }
  return {model,outfit,reel,...worn,...(bottom&&bottom!=='match'?{bottom}:{}),...(shoes&&shoes!=='match'?{shoes}:{}),...(model==='human'&&maskStyle?{maskStyle}:{}),...(model==='human'&&mask!==undefined?{mask}:{}),...(model==='custom'?{asset:c.asset??before.asset}:{})}
}
