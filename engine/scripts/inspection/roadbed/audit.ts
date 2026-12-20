// SPDX-License-Identifier: MIT
import type {WorldDef} from '../../../src/content/schema'
import {surfaceFor} from '../../../src/content/surface'
import {WaterField} from '../../../src/content/water'
import {divisions as n} from '../../../src/content/roadRefinement'
import {shoreline,quays} from './dry'
import {Rays,provenance,type Observation} from '../../qa/support-pages'
import {edgeAudit} from './edgeAudit'
import {pavement,substrate,turf} from './source'

// Recompute all NET changes independently, including adjacent survey fans
// and compensating samples. No trust in the compiler's list of dry cells.
export function audit(def:WorldDef){
  const s=surfaceFor(def)!,h=s.shape,layer=s.layers!.roadbed!,spec=layer.spec
  const width=(s.cols-1)*n+1,step=h.step/n,water=WaterField.for(def,s)
  const triangles=quays(s),dry=shoreline(water.bodies,triangles)
  const delta=new Map<number,number>(),changed=new Set<number>(),tiles=new Map<number,number>()
  const add=(k:number,v:number)=>delta.set(k,(delta.get(k)??0)+v)
  for(const [k,from,to] of spec.grid){
    const pivot=(k%s.cols+Math.floor(k/s.cols)*width)*n
    for(let i=1-n;i<n;i++)for(let j=1-n;j<n;j++){
      const a=Math.max(Math.abs(i),Math.abs(j),Math.abs(i+j))
      if(a<n)add(pivot+i+j*width,(to-from)*(n-a))
    }
  }
  for(const [p,cm] of spec.refine??[]){
    add(p,cm*n)
    const x=(p%width)/n,z=Math.floor(p/width)/n
    for(const i of [Math.ceil(x)-1,Math.floor(x)])for(const j of [Math.ceil(z)-1,Math.floor(z)])changed.add(i+j*s.cols)
  }
  for(const k of changed){
    const tile=s.cell(h.x+(k%s.cols)*h.step,h.z+Math.floor(k/s.cols)*h.step)
    tiles.set(tile,(tiles.get(tile)??0)+1)
  }
  const protectedHits=[],observations:Observation[]=[]
  let effective=0
  for(const [k,v] of delta){
    if(!v)continue
    const x=h.x+k%width*step,z=h.z+Math.floor(k/width)*step,y=s.height(x,z)
    effective++
    if(!dry(x,z,step)||water.at(x,z)||Math.abs(y-s.height(x,z,water.floor))>1e-6)
      protectedHits.push([x,z,v/n])
    observations.push({p:[x,y,z],tick:k,air:false,part:'feet',faces:[]})
  }
  const edge=spec.edges?edgeAudit(def,s,water):undefined
  new Rays(def,edge?observations.concat(edge.taps):observations,false).read()
  const masking=[]
  let asphalt=0
  for(const {p,faces} of observations){
    const road=faces.filter(f=>f.kind===5&&f.rgb===pavement).at(-1)
    if(!road)continue
    asphalt++
    const upper=faces.find(f=>f.y>road.y+.001&&(f.kind===4&&f.rgb===turf||f.kind===0&&f.rgb===substrate))
    if(upper)masking.push({p,dy:upper.y-road.y,source:provenance(def.atlas!.pages[upper.page],upper)})
  }
  const factor=(n*n-1)*2
  return {source:def.atlas!.source,sha256:layer.file!.sha256,grid:spec.grid.length,anchors:spec.roots.length,
    refinements:spec.refine?.length,changedCells:changed.size,tiles:tiles.size,
    extraTriangles:changed.size*factor,maxExtraPerTile:Math.max(0,...tiles.values())*factor,
    netSamples:effective,asphalt,basins:water.bodies.length,quays:triangles.length,protectedHits,masking,edge:edge?.report()}
}
