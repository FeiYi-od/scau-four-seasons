// SPDX-License-Identifier: GPL-3.0-only
// Sample *the existing* view selection. A scene without distant-course
// transfers is the input to the authoring pass, even on subsequent bakes.
import type {SurfaceData,Atlas} from '../../../src/content/surface'
import type {Entity} from '../../../src/content/schema'
import type {Fragment} from '../../../src/view/pageGeometry'
import {GateFit} from '../../../src/view/gateFit'
import {groundCourses} from '../../../src/view/grounds/lanes'
import {hasReturns,returnIndex} from '../../../src/view/grounds/returnCourses'
import type {seatTurf} from '../../../src/view/grounds/xiyuanTurf'
import plan from '../../../src/view/grounds/xiyuanCourt.json'

type Index=Uint16Array|Uint32Array

// Planting masks index three individual corners. The leading vertex of a
// re-triangulated turf wedge still identifies the source triangle.
function faces(index:Index){
  const ids=new Set<number>()
  for(let i=0;i<index.length;i+=3)ids.add(Math.floor(index[i]/3))
  return [...ids]
}

export function courseMasks(atlas:Atlas,s:SurfaceData,entities:Entity[],world:string){
  const relief=s.layers?.relief,geometry=atlas.geometry.sha256
  if(!relief)throw Error('A course survey needs the mounted terrain')
  const edges=relief.groundEdges,courses=groundCourses(relief.spec.entries,relief)
  const approach=new GateFit(geometry,atlas,entities).distances(atlas,entities)
  const transferred:[string,number,number][]=[]
  if(plan.geometry===geometry)for(const host of plan.hosts){
    for(const [id,k,,,start,n] of host.spans){
      for(let j=0;j<n;j++)transferred.push([plan.pages[id],k,start+j])
    }
  }
  const records:unknown[]=[]
  return {
    data:{profile:2,world,geometry,relief:relief.file.sha256,transferred,records},
    add(key:string,chunk:number,band:number,part:Fragment,position:Int16Array,ink:Uint8Array,
        planting?:Index,bough?:Index,turf?:ReturnType<typeof seatTurf>){
      if(band===0)return
      const n=position.length/9,mask=planting??bough
      const named=courses(key,band)?.includes(chunk),projected=approach?.get(key)?.has(chunk)
      const kept=!named&&!projected&&hasReturns(edges,key,band)?
        returnIndex(s,edges?.get(key,chunk),part,position,ink):undefined
      if(!named&&!kept&&!projected&&!mask)return
      // [] = the entire batch. null = no signed course.
      records.push([key,chunk,band,n,+!!named,+!!projected,turf?faces(turf.far):kept?faces(kept):null,
        mask?faces(mask):null,+!!bough])
    }
  }
}
