// SPDX-License-Identifier: MIT
import type {Atlas} from '../content/surface'
import {RoadOverlay,type RoadProjection} from './roadOverlay'
import gate from './gateApron.json'
import pavement from './roadSurfaces.json'

export type RoadParcel=RoadProjection&{id:string;way:string;layers:Record<string,string|undefined>}
export const roadParcels:readonly RoadParcel[]=pavement.parcels

/** A compiled local road may only attach to the exact supporting campus
 * layer. A clean source export is available separately to the compiler. */
export function roadSurfaces(atlas:Pick<Atlas,'geometry'|'layers'>,includeGate=true){
  const geometry=atlas.geometry.sha256
  const chunks:RoadProjection['chunks']=[]
  if(includeGate&&gate.geometry===geometry)chunks.push(...gate.chunks)
  const active=new Map(atlas.layers?.map(row=>[row.path,row.sha256]))
  for(const group of roadParcels){
    if(geometry===group.geometry&&Object.entries(group.layers).every(([path,h])=>h&&active.get(path)===h))chunks.push(...group.chunks)
  }
  return new RoadOverlay(geometry,{geometry,chunks})
}
