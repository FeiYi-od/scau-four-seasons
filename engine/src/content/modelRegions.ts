// SPDX-License-Identifier: MIT
// Rendering hints only. Sources, colliders, ownership and state always
// belong to the signed world, regardless of which render cells are visible.
import type {WorldDef,Entity} from './schema'
import type {SiteCut} from './siteCuts'
export type ModelRegion={asset:string;entity:string;site:string;sha256:string;bounds:[number,number,number,number]}
export type AdditiveRegion=Pick<ModelRegion,'site'|'asset'|'bounds'|'sha256'>&Pick<SiteCut,'render'|'fallback'>
export type RegionSource=SiteCut|AdditiveRegion
export type PlacedModel=ModelRegion&{owner:Entity;bytes:number;source:RegionSource}

export function modelOwner(def:WorldDef,asset:string){
  const owners=def.entities.filter(e=>e.view?.asset===asset)
  const [owner]=owners
  if(owners.length!==1||owner.view?.kind!=='model'||owner.ride||owner.body&&owner.body.mode!=='fixed')return
  return owner
}

export function regionSources(def:WorldDef,sites:RegionSource[],rows:ModelRegion[]):PlacedModel[]{
  if(!Array.isArray(rows)||rows.length>sites.length)throw Error('Invalid model region count')
  const used=new Set<string>()
  return rows.map(r=>{
    const site=sites.find(s=>s.site===r.site&&s.asset===r.asset&&s.sha256===r.sha256)
    const owner=modelOwner(def,r.asset),ref=def.models[r.asset],b=r.bounds
    if(!site||!owner||owner.id!==r.entity||used.has(r.asset)||!ref||ref.sha256!==r.sha256||
       !Array.isArray(b)||b.length!==4||'bounds' in site&&b.some((x,i)=>x!==site.bounds[i])||b.some(x=>!Number.isFinite(x)||Math.abs(x)>1e5)||b[2]<b[0]||b[3]<b[1])
      throw Error('Invalid model region '+r.asset)
    used.add(r.asset)
    return {...r,owner,bytes:ref.bytes,source:site}
  })
}
