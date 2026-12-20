// SPDX-License-Identifier: MIT
// The retired facade is not the envelope of the new building. Keep its cut and
// collisions exact, while prefetch and eviction use the union of both extents.
import type {RegionalSource} from '../view/siteStream'
import type {PlacedModel} from '../content/modelRegions'
import raw from './regionEnvelopes.json'

const records:Record<string,typeof raw.ts13>=raw

export function withEnvelope(r:PlacedModel):PlacedModel{
  const v=records[r.asset]
  if(!v||r.owner.id!==v.owner||r.sha256!==v.sha256||r.owner.yaw||r.owner.body?.rotation||
    v.p.some((a,i)=>a!==r.owner.p[i])||v.fromBox.some((a,i)=>a!==r.bounds[i]))return r
  const [x,z,u,t]=v.visible
  if(!(v.visible.length===4&&v.visible.every(Number.isFinite)&&x<=r.bounds[0]&&z<=r.bounds[1]&&u>=r.bounds[2]&&t>=r.bounds[3]))
    throw Error('Incomplete visible region '+r.asset)
  return {...r,bounds:[x,z,u,t]}
}

export function displayRegions(source:RegionalSource):RegionalSource{
  return {entries:source.entries.map(withEnvelope),load:(key,signal)=>source.load(key,signal)}
}
