// SPDX-License-Identifier: MIT
import type {SurfaceData,ContactPage} from './surface'
import type {RetiredSide} from './retiredSides'

// The old obstacle exporter collapsed a shallow paving triangle in XZ
// but kept the third height. Resolve only signed donors, never all shallow
// walls. The compiler checks the WSP paint and original float projection.
type Projection=[ordinal:number,cm:number[],page:string,chunk:number,face:number]
export type FoldedPaving={sha256:string;pages:[id:string,count:number,faces:Projection[]][]}
export const foldedReceipt='7a5081593907d98bb1c19fd833732d06f577e65da8f55243937608ddf4c54d7e'

export function foldedPaving(s:SurfaceData):RetiredSide[]{
  const plan=s.layers?.relief?.spec?.groundEdges
  if(!plan||Array.isArray(plan)||!plan.folded)return []
  const {pages,sha256}=plan.folded
  if(!Array.isArray(pages)||sha256!==foldedReceipt)throw Error('Unverified paving projections')
  // Quick consistency check in the browser. The signed artifact and
  // full SHA-256 of this list are checked at build time.
  let stamp=2166136261
  for(const ch of JSON.stringify(pages))stamp=Math.imul(stamp^ch.charCodeAt(0),16777619)>>>0
  if(stamp!==1632483229)throw Error('Stale paving projections')
  const targets=new Map<string,ContactPage|undefined>(pages.map(([id])=>[id,undefined]))
  for(const bucket of s.pages.values())for(const row of bucket){
    if(!targets.has(row.key))continue
    const prior=targets.get(row.key)
    if(prior&&prior!==row)throw Error('Duplicate paving wall '+row.key)
    targets.set(row.key,row)
  }
  return pages.map(([id,count,faces])=>{
    const row=targets.get(id)
    if(!row||row.kind!=='wall-ground'||row.layer||row.support)
      throw Error('Missing paving wall '+id)
    const before=s.triangles(row,true)
    if(before.length!==9*count)throw Error('Changed paving wall count '+id)
    const drop:RetiredSide['drop']=[]
    for(const [index,cm] of faces){
      if(cm.length!==9||cm.some((v,j)=>Math.round(before[9*index+j]*100)!==v))
        throw Error('Changed paving wall '+id+'/'+index)
      const last=drop[drop.length-1]
      if(last&&last[0]+last[1]===index)last[1]++
      else drop.push([index,1])
    }
    return {row,drop}
  })
}
