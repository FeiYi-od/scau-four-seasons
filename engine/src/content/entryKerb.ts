// SPDX-License-Identifier: MIT
import type {ReliefSpec} from './relief'

// The replacement footpath between Huashan 2 and 3 uses the same material
// class as the lake landing. Its surveyed parent already contains the lake
// landing, so only this reviewed page and source can change under it.
export const huashanPath={
  parent:'8bf8ffb1cad92bce953a5f25b1599554afd121c47811f757fff106f08ca8c715',
  id:'surface.relief-kerb.-37.-10',
  source:['b3405fd77b75ca5d',15,'relief-kerb',132]
} as const

export function entryKerb(s:ReliefSpec,id:string){
  const {parent,id:key,source}=huashanPath
  return id===key&&s.entries?.previous===parent&&
    s.verges?.some(row=>source.every((v,i)=>row[i]===v))
}
