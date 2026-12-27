// SPDX-License-Identifier: MIT
import {zhiyuanSite,type EntryPlan} from './entrance'
import type {ContactRow} from './surface'

type Section={pages:ContactRow[];supports:string[];materials?:Record<string,string>
  relief?:{entries?:{sites:EntryPlan['sites']}}}
const stair='relief-steps-205495147'
export const glassKind='relief-glass-205495147'
const pane:ContactRow=[23,13,glassKind,4,760,441,761,447]
export const glassDigest=(row:ContactRow)=>row.length===pane.length&&pane.every((v,i)=>v===row[i])?
  '9d6e487428805032d4f3064f3557c5b4372f185e041e27ef170b6a19ad7f0a83':undefined

/** Check the whole stream before excluding the four window faces from
 * bearing spans. Offsets include the other non-bearing pages as well. */
export function validateZhiyuanGlass(h:Section,bytes:Uint8Array){
  const sites=h.relief?.entries?.sites
  const site=Array.isArray(sites)?sites.find(s=>s?.kind===stair):undefined
  if(!site&&!h.pages.some(row=>row[2]===glassKind))return
  if(!site||!zhiyuanSite(site)||!h.supports.includes(stair)||h.supports.includes(glassKind)||
     h.materials?.[glassKind]!=='glass'||h.materials[stair]!=='stone')
    throw Error('Unbound Zhiyuan window')
  let at=0,used=false
  for(const row of h.pages){
    const end=at+18*row[3]
    if(row[2]===glassKind){
      if(used||!glassDigest(row)||end>bytes.length)throw Error('Unknown Zhiyuan window page')
      let stamp=0
      for(let i=at;i<end;i++)stamp=(Math.imul(31,stamp)+bytes[i])>>>0
      if(stamp!==4261567952)throw Error('Stale Zhiyuan window contacts')
      used=true
    }
    at=end
  }
  if(!used)throw Error('Missing Zhiyuan window')
}
