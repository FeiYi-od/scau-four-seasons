// SPDX-License-Identifier: MIT
import {roadWelds} from './grounds/roadWelds'
import type {Atlas,SurfaceData} from '../content/surface'
import {RoadOverlay,type RoadProjection} from './roadOverlay'
import {eastRoadJoints} from './grounds/eastRoadJoints'
import gate from './gateApron.json'
import pavement from './roadSurfaces.json'
import gateJoints from './grounds/huijingJoints.json'

export type RoadParcel=RoadProjection&{id:string;way:string;layers:Record<string,string|undefined>}
export const gateJointParcels:readonly RoadParcel[]=gateJoints
export const roadParcels:readonly RoadParcel[]=[...pavement.parcels,...gateJointParcels]

/** A compiled local road may only attach to the exact supporting campus
 * layer. A clean source export is available separately to the compiler. */
export function activeRoads(atlas:Pick<Atlas,'geometry'|'layers'>,includeGate=true){
  const geometry=atlas.geometry.sha256
  const chunks:RoadProjection['chunks']=[]
  if(includeGate&&gate.geometry===geometry)chunks.push(...gate.chunks)
  const active=new Map(atlas.layers?.map(row=>[row.path,row.sha256]))
  for(const group of roadParcels){
    if(geometry===group.geometry&&Object.entries(group.layers).every(([path,h])=>h&&active.get(path)===h)){
      chunks.push(...(group.id==='eastapproach'?group.chunks.map(eastRoadJoints):group.chunks))
    }
  }
  return chunks
}

export function roadSurfaces(atlas:Pick<Atlas,'geometry'|'layers'>&Partial<Pick<Atlas,'pages'>>,includeGate=true,s?:SurfaceData){
  const geometry=atlas.geometry.sha256,chunks=activeRoads(atlas,includeGate)
  return new RoadOverlay(geometry,{geometry,chunks:s?roadWelds(atlas,s,chunks):chunks})
}
