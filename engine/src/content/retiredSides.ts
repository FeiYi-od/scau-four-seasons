// SPDX-License-Identifier: MIT
import type {ContactPage,SurfaceData} from './surface'
import {archiveSides} from './stoneCourse'
import {foldedPaving} from './foldedPaving'

// Runs address s.triangles(row,true) after the earlier district cuts. Keep
// that row readable, including the physical coordinates used by old saves.
export type RetiredSide={row:ContactPage;drop:[first:number,count:number][]}
export const economicsSide='surface.wall-ground.1.12'

export function fitRetiredSides(s:SurfaceData,changes:Map<ContactPage,Float32Array>,
    retired:Map<string,RetiredSide>,rows=foldedPaving(s)){
  const pending=new Map<string,RetiredSide>(),whole=new Map<string,ContactPage>()
  for(const item of rows){
    const {row,drop}=item,id=row.key
    if(row.layer||row.support||!row.kind.startsWith('wall-')||!drop.length||
       changes.has(row)||retired.has(id)||pending.has(id))throw Error('Invalid retired side '+id)
    const before=s.triangles(row,true)
    let kept=0,first=0
    for(const [index,count]of drop){
      if(!Number.isSafeInteger(index)||!Number.isSafeInteger(count)||index<first||count<1||
         index+count>before.length/9)throw Error('Invalid retired side span '+id)
      kept+=index-first
      first=index+count
    }
    kept+=before.length/9-first
    if(!Number.isInteger(kept)||kept<0)throw Error('Invalid original side count '+id)
    pending.set(id,item)
    if(!kept){
      whole.set(id,row)
      continue
    }
    const data=new Float32Array(kept*9)
    let offset=0
    first=0
    for(const [index,count]of drop){
      data.set(before.subarray(first*9,index*9),offset)
      offset+=(index-first)*9
      first=index+count
    }
    data.set(before.subarray(first*9),offset)
    changes.set(row,data)
  }
  // Never pass an empty trimesh to Rapier. The same retained row is
  // already in pending, including all removed spans in original order.
  if(whole.size)archiveSides(s,whole,new Map())
  for(const [id,item]of pending)retired.set(id,item)
}
