// SPDX-License-Identifier: MIT
import type {Milestone} from '../systems/milestones'
import {medalArt} from './medalArt'

export type Rank=NonNullable<Milestone['rarity']>
export const rankName:Record<Rank,string>={normal:'普通',rare:'稀有',legendary:'典藏'}
// A list of coins should not instantiate hundreds of paths or competing
// gradient IDs. Small, immutable local SVGs also work in the offline HTML.
const cache=new Map<string,string>()
export function medallion(item:Milestone,hidden:boolean){
  return stampImage(hidden?'':item.art??item.icon??'medal',item.rarity??'normal')
}
export function stampImage(icon:string,rank:Rank){
  const hidden=!icon
  const key=rank+'.'+icon
  let img=cache.get(key)
  if(!img){
    const svg=medalArt(icon,rank,hidden)
    img='<img class="stamp-art" alt="" draggable="false" src="data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg)+'">'
    cache.set(key,img)
  }
  return img
}
