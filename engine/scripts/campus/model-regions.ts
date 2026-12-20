// SPDX-License-Identifier: MIT
// Use the actual retired source triangles, not the origin of a Blender
// assembly (often [0,0,0]) and not a city-sized bounding box for a whole page.
import {modelOwner,regionSources,type ModelRegion} from '../../src/content/modelRegions'
import {surfaceFor} from '../../src/content/surface'
import type {WorldDef} from '../../src/content/schema'
import {SpatialPages} from '../../src/adapters/mapGeometryPages'

export function modelRegions(def:WorldDef,root='.'){
  const sites=surfaceFor(def)?.layers?.regionSites
  if(!sites?.length||!def.atlas)return
  const pages=new SpatialPages(def.atlas,root),regions:ModelRegion[]=[]
  for(const site of sites){
    const owner=modelOwner(def,site.asset)
    // Keep small fittings and node-driven assemblies in the ordinary path.
    if(!owner||sites.filter(s=>s.asset===site.asset).length!==1)continue
    if('bounds' in site){
      regions.push({site:site.site,asset:site.asset,entity:owner.id,sha256:site.sha256,bounds:site.bounds})
      continue
    }
    if(def.models[site.asset].bytes<512*1024)continue
    const bounds:ModelRegion['bounds']=[Infinity,Infinity,-Infinity,-Infinity]
    for(const r of site.render){
      if(!r.drop.length)continue
      const b=pages.blocks(pages.locate({page:r.page,chunk:r.chunk,sourceFace:0}))[r.chunk]
      if(!b||b.fragment!==r.fragment||b.part[0]!==r.faces)throw Error('Stale model region '+site.site)
      const [,x,,z,step]=b.part
      for(const [start,count] of r.drop)for(let i=start*9;i<(start+count)*9;i+=3){
        const u=x+b.position[i]*step,v=z+b.position[i+2]*step
        bounds[0]=Math.min(bounds[0],Math.floor(u));bounds[1]=Math.min(bounds[1],Math.floor(v))
        bounds[2]=Math.max(bounds[2],Math.ceil(u));bounds[3]=Math.max(bounds[3],Math.ceil(v))
      }
    }
    if(!bounds.every(Number.isFinite))continue
    regions.push({site:site.site,asset:site.asset,entity:owner.id,sha256:site.sha256,bounds})
  }
  regionSources(def,sites,regions)
  if(regions.length)return regions
}
