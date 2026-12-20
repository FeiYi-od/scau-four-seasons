// SPDX-License-Identifier: MIT
// The evidence file stays in the repository. A world's own delivery gets
// only registered entities, compact signed spans and the two transform poses.
import type {Atlas,StockProjection} from '../../src/content/surface'
type Source={geometry:string;units:Array<{
  id:string;faces:number;p:number[];bakedP:number[];yaw:number;pitch:number;bakedPitch:number;bakedAxis:number;bakedYaw?:number
  spans:[string,number,number,number][]
}>}
export function projectStock(source:Source,atlas:Atlas,entities:Set<string>):StockProjection|undefined{
  const selected=source.units.filter(u=>entities.has(u.id))
  if(!selected.length)return
  if(source.geometry!==atlas.geometry.sha256)throw Error('Rebuild vehicle page masks for this WSP revision')
  const known=new Set(atlas.pages.map(p=>p[11]))
  const pages:string[]=[]
  const units=selected.map(u=>{
    const spans:number[]=[]
    for(const [hash,chunk,first,n] of u.spans){
      if(!known.has(hash))throw Error('Missing parked vehicle page '+u.id)
      let i=pages.indexOf(hash)
      if(i<0)i=pages.push(hash)-1
      spans.push(i,chunk,first,n)
    }
    const row:StockProjection['units'][number]=[u.id,u.p,u.bakedP,u.yaw,u.pitch,u.bakedAxis,u.bakedPitch,u.faces,spans]
    if(u.bakedYaw!==undefined){
      if(!Number.isFinite(u.bakedYaw))throw Error('Invalid baked bearing '+u.id)
      row[9]=u.bakedYaw
    }
    return row
  })
  return {geometry:source.geometry,pages,units}
}
