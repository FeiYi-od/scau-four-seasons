// SPDX-License-Identifier: MIT
// Second survey, in film order. A given section is assembled once for
// support and once for display. Both passes sample the installed surface.
import type {Group} from 'three'
import type {ContactPage,SurfaceData} from './surface'
import type {Point,WestGrade} from './xiyuanWest'
import type {Place} from './huashanGate'
import type {ParkedCar} from './huashanParking'
import type {Lot} from '../view/xiyuanWest'
import {surveyedBed,surveyedFine} from './hs2StreetGrade'
import * as origin from './hs2Origin'
import * as checkpoint from './hs2Checkpoint'
import * as vet from './hs2Vet'
import * as east from './hs2East'
import * as music from './hs2Music'
import * as food from './hs2Food'
import {third} from './hs2Third'
import * as teaching from './hs2Teaching'
import * as canopy from './hs2Canopy'
import * as boulevard from './hs2Boulevard'
import * as engineering from './hs2Engineering'
import * as pool from './hs2Pool'
import * as outer from './hs2Outer'
import * as hall from './hs2Hall'
import * as dorm from './hs2Dorm'
import * as inner from './hs2Inner'
import * as bays from './hs2Bays'
import * as lab from './hs2Lab'
import * as rise from './hs2Rise45'
import * as lamp45 from './hs2Lamp45'
import * as screen from './hs2Screen'


type Mark=(m:Lot,text:string,at:(u:number,v:number)=>Point,ink:number,vertical?:boolean)=>void
type Lots=(pivot:Point,label:string)=>Lot|undefined
type Transplant=[number,number,number,number,number,number?]
export interface Section{
  build:(s:SurfaceData,lot:Lots,place?:Place,write?:Mark)=>void
  parcel?:(p:number[],row:{key:string;base:number;shape:number[][][][];floorsHint?:string})=>void
  grade?:(x:number,z:number,h:number,s:SurfaceData)=>number
  tree?:(x:number,z:number)=>Transplant|undefined
  paint?:(s:SurfaceData,heights:Map<number,number>)=>void
  crowns?:(s:SurfaceData,trees:{p:Point;radius:number;h:number;code:number;white:number}[])=>void
  meshes?:(root:Group,grade:WestGrade)=>void
  contact?:(row:ContactPage,p:Float32Array,grade:WestGrade)=>void
  drape?:(s:SurfaceData,p:Int16Array,ink:Uint8Array,ox:number,oy:number,oz:number,q:number,band:number)=>void
  pavement?:(s:SurfaceData,x:number,z:number)=>number|undefined
  parking?:(s:SurfaceData)=>ParkedCar[]
}

export const circuit:[name:string,road:string,hosts:string[],part:Section][]=[
  ['origin','871201137.0',['north','yard'],origin],
  ['checkpoint','871201136.0',['north','yard'],checkpoint],
  ['vet','871350035.0',['animal','science'],vet],
  ['east','613986261.0',['science','east'],east],
  ['music','613986261.0',['east','science'],music],
  ['food','858352690.0',['east','south'],food],
  ['third','858352690.0',['science','activity'],third],
  ['teaching','613986266.0',['activity','south'],teaching],
  ['canopy','852603769.0',['activity','south','lane'],canopy],
  ['boulevard','858352690.0',['activity','south','east'],boulevard],
  ['engineering','693341415.0',['engineering','farm'],engineering],
  ['pool','865860586.0',['pool','track','porch'],pool],
  ['outer','613986271.0',['porch','lane','courts'],outer],
  ['hall','693294865.0',['activity','courts'],hall],
  ['dorm','614119191.0',['porch','lane','lake'],dorm],
  ['inner','614119191.0',['porch','lane','courts'],inner],
  ['bays','693383719.0',['lane','courts','parcel','quay'],bays],
  ['lab','613986269.0',['apron','courts','parcel'],lab],
  ['rise','693294867.0',['apron','courts','parcel'],rise],
  ['lamp45','613986269.0',['apron','courts','parcel'],lamp45],
  ['screen','693294868.0',['apron','courts','parcel'],screen]
]
export const sections=circuit.map(row=>row[3])
export const routeParcels=sections.flatMap(part=>part.parcel?[part.parcel]:[])
const changes=sections.flatMap(part=>part.grade?[part.grade]:[])
const transfers=sections.flatMap(part=>part.tree?[part.tree]:[])

// Fine samples are signed residuals in centimetres on the original 50 cm
// grid. Use the same bounds for modifying them and moving the old skin.
export function routeCorrection(data:SurfaceData,x:number,z:number){
  if(boulevard.avenueArea(x,z))return boulevard.avenueFine
  if(bays.returnArea(x,z))return bays.returnFine
  if(east.approachArea(x,z))return east.approachFine
  if(origin.originArea(x,z))return origin.originFine
  if(outer.outerArea(x,z))return outer.outerFine
  if(inner.doorLane(x,z))return inner.doorFine
  if(pool.formerWall(x,z))return pool.poolFine
  if(engineering.engArea(x,z))return engineering.engFine
  if(teaching.teachArea(x,z)||teaching.civilRim(x,z))return teaching.teachFine
  return surveyedFine(data,x,z)
}
export function routeLevel(data:SurfaceData,x:number,z:number,h:number){
  for(const f of changes)h=f(x,z,h,data)
  return surveyedBed(data,x,z,h)
}
export function routeTree(x:number,z:number){
  if(x< -1420||x> -550||z< -650||z>22)return
  for(const f of transfers){
    const move=f(x,z)
    if(move)return move
  }
}

// Attach compact, spatially bounded pages. Large disjoint walls must
// not turn every nearby step query into a scan of a whole street.
export function routeContacts(s:SurfaceData,place:Place){
  const noLot=()=>undefined
  for(const part of sections)part.build(s,noLot,(kind,points,support)=>{
    if(!points.length)return
    if(points.length%9!==0)throw Error('Incomplete triangle in '+kind)
    // The road samples on the two sides can be traced in opposite
    // directions. Keep all walkable faces upward for physics and raycasts.
    if(support)for(let i=0;i<points.length;i+=9){
      const nx=(points[i+5]-points[i+2])*(points[i+6]-points[i])
      const nz=(points[i+3]-points[i])*(points[i+8]-points[i+2])
      if(nx>=nz)continue
      for(let j=i+3;j<i+6;j++){
        const value=points[j];points[j]=points[j+3];points[j+3]=value
      }
    }
    if(points.length<=9*384){
      place(kind,points,support)
      return
    }
    const pages=new Map<number,number[]>()
    for(let i=0;i<points.length;i+=9){
      const x=Math.floor((points[i]+points[i+3]+points[i+6])/96)
      const z=Math.floor((points[i+2]+points[i+5]+points[i+8])/96)
      const cell=x*4096+z
      let p=pages.get(cell)
      if(!p)pages.set(cell,p=[])
      for(let j=0;j<9;j++)p.push(points[i+j])
    }
    let n=0
    for(const p of pages.values())place(kind+'-'+n++,p,support)
  })
}
