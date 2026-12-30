// SPDX-License-Identifier: MIT
import type {EntryPlan} from './entrance'
import type {ContactRow} from './surface'

type Site=EntryPlan['sites'][number]
type Section={pages:ContactRow[];supports:string[];materials?:Record<string,string>
  relief?:{entries?:{sites:Site[]}}}
export const bridgeKind='relief-steps-693383709',railKind='relief-rail-693383709'
export const bridgeSite=(s:Site)=>s?.kind===bridgeKind&&s.host==='campus.landmark.ningyin'&&
  s.source==='src/campus/bridge.py#install'&&s.fillCM===undefined&&s.count===1064&&
  Array.isArray(s.anchor)&&s.anchor.length===4&&s.anchor[0]==='7b8e5a43d92c0c1e'&&
  s.anchor[1]===24&&s.anchor[2]===922&&s.anchor[3]===1189

// Only these two unwalkable rows may accompany the 136 original stones.
// Check the data in transport order, before filtering rows or changing offsets.
// The full-file signature belongs to the atlas. The individual page hashes
// also allow the checkpoint builder to bind each added row independently.
const pages:[ContactRow,number,string][]=[
  [[-19,-11,railKind,856,-585,-338,-576,-337],2595915142,'22ef092e23af8ed3c1c98dfeaf565bc4a72410bfb62ce2064363ed94b7e3b091'],
  [[-18,-11,railKind,688,-577,-338,-569,-337],3748982641,'75649aaef9a9009cdce5ac41fb41d1f2a49db0881ffb60f32b07fb9a481cfaf5'],
]
export const railDigest=(row:ContactRow)=>pages.find(([r])=>r.every((v,i)=>v===row[i]))?.[2]

export function validateNingyinRail(h:Section,bytes:Uint8Array){
  const sites=h.relief?.entries?.sites
  const site=Array.isArray(sites)?sites.find(s=>s?.kind===bridgeKind):undefined
  if(!site&&!h.pages.some(r=>r[2]===railKind))return h.pages
  if(!site||!bridgeSite(site)||!h.supports.includes(bridgeKind)||h.supports.includes(railKind)||
     h.materials?.[railKind]!=='stone'||h.materials[bridgeKind]!=='stone')
    throw Error('Unbound Ningyin rail')
  let at=0,used=0
  for(const row of h.pages){
    const end=at+18*row[3]
    if(row[2]===railKind){
      const entry=pages[used++]
      if(!entry||entry[0].some((v,i)=>row[i]!==v)||end>bytes.length)
        throw Error('Unknown Ningyin rail page')
      let stamp=0
      for(let i=at;i<end;i++)stamp=(Math.imul(31,stamp)+bytes[i])>>>0
      if(stamp!==entry[1])throw Error('Stale Ningyin rail contacts')
    }
    at=end
  }
  if(used!==pages.length)throw Error('Incomplete Ningyin rail')
  return h.pages.filter(r=>r[2]!==railKind)
}
