// SPDX-License-Identifier: MIT
import type {Milestone} from '../systems/milestones'
import {ico,hasIcon} from './icons'

export type Rank=NonNullable<Milestone['rarity']>
export const rankName:Record<Rank,string>={normal:'普通',rare:'稀有',legendary:'典藏'}
declare const __FOOTPRINT_TILE__:string
const images:Record<string,string>=Object.create(null)
if(typeof __FOOTPRINT_TILE__!=='undefined'&&__FOOTPRINT_TILE__)images.app=__FOOTPRINT_TILE__
const places:Record<string,string>={
  garage:'parking',car:'parking',walk:'lobby',ball:'court',timer:'court',badminton:'hall',
  bus:'station',hand:'station',goal:'pitch',golden:'pitch',box:'canteen',pavilion:'garden'
}
export function landscape(icon:string){return images[places[icon]]??images.bridge}
const cache=new Map<string,string>()

/** Not on the critical path. Use the HUD symbols on failure. The resource
 * reader has already verified the compressed bytes against the manifest. */
export async function loadJournal(request:Promise<ArrayBuffer>){
  try{
    const artwork=JSON.parse(new TextDecoder().decode(await request))
    const entries=Object.entries(artwork)
    if(!entries.length||entries.some(([k,v])=>!/^[a-z]+$/.test(k)||k==='app'||
      typeof v!=='string'||!/^UklGR[A-Za-z0-9+/]+=*$/.test(v)||v.length>256000))return false
    for(const [k,v] of entries)images[k]='data:image/webp;base64,'+v
    cache.clear()
    return true
  }catch{return false}
}
export function refreshPrints(root:HTMLElement){
  for(const img of root.querySelectorAll<HTMLImageElement>('.stamp-art[data-print]')){
    const src=images[img.dataset.print!]
    if(src&&img.src!==src)img.src=src
  }
}
export function medallion(item:Milestone,hidden:boolean){
  return stampImage(hidden?'secret':item.art??item.icon??'medal')
}

// Community packs can also use the standard engine vocabulary. Only trusted
// templates are encoded, never strings supplied by the pack.
function pictogram(icon:string){
  const drawing=ico(hasIcon(icon)?icon:'medal')
    .replace('viewBox="0 0 24 24"','width="160" height="160" viewBox="-6 -6 36 36"')
    .replace('currentColor','#194d55')
    .replace('><','><rect x="-5" y="-5" width="34" height="34" rx="10" stroke="none" fill="#fff5df"/><')
  return 'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(drawing)
}
export function stampImage(icon:string){
  let img=cache.get(icon)
  if(!img){
    const src=Object.hasOwn(images,icon)?images[icon]:pictogram(icon)
    img='<img class="stamp-art" alt="" draggable="false"'+(/^[a-z]+$/.test(icon)?' data-print="'+icon+'"':'')+' src="'+src+'">'
    cache.set(icon,img)
  }
  return img
}
