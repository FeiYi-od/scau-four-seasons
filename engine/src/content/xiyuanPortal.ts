// SPDX-License-Identifier: MIT
// Xiyuan's signed street entrance. The WSP planter (1/-18/-8, 61,
// faces 1073..1111) still climbs to the old curb. Its blades live in
// different fragments. Use the same local plane for both and for walking.
import type {Place} from './huashanGate'
import {avenueFrame} from './huashanAvenue'

type P=[number,number,number]
type Quad=(a:P,b:P,c:P,d:P,color:number,finish?:number)=>void
const low=2.165,high=2.493
const corner=(depth:number,side:number):P=>[
  -1113.554+1.3235*depth-1.308*side,low+(high-low)*depth,-452.506-1.418*depth-1.223*side
]
const curb=corner(1,0),back=corner(1,1)
const end=avenueFrame(curb[0],curb[2])[0],start=avenueFrame(back[0],back[2])[0]
const mix=(a:P,b:P,u:number):P=>[a[0]+(b[0]-a[0])*u,a[1]+(b[1]-a[1])*u,a[2]+(b[2]-a[2])*u]

export function settleEntranceGrass(x:number,y:number,z:number,color:number){
  if((color!==0x849258&&color!==0x69824a)||x< -1115||x> -1112||z< -455.4||z> -452.3)return y
  const a=x+1113.554,b=z+452.506
  const det=1.3235*1.223+1.418*1.308
  const depth=(1.223*a-1.308*b)/det,side=(-1.418*a-1.3235*b)/det
  if(depth< -.06||depth>1.06||side< -.06||side>1.06||Math.abs(y-(low+.734*depth))>.24)return y
  return y-(2.899-high)*Math.max(0,Math.min(1,depth))
}

// Match the actual half-metre paving chords, not a resampled curve.
// Only the narrow sill is new. The green surface stays in the atlas.
export function entranceSill(edge:(s:number)=>P,quad:Quad){
  const rim=(s:number)=>mix(back,curb,(s-start)/(end-start))
  const road=(s:number)=>{
    const a=Math.floor(s*2)*.5
    return mix(edge(a),edge(a+.5),(s-a)*2)
  }
  for(let a=start;a<end;){
    const b=Math.min(end,Math.floor(2*a+1)*.5)
    quad(rim(a),rim(b),road(b),road(a),0xc6bfb0,106)
    a=b
  }
}
export function entranceContacts(place:Place){
  const soil:number[]=[],cabinet:number[]=[]
  const quad=(list:number[],a:P,b:P,c:P,d:P)=>list.push(...a,...b,...c,...a,...c,...d)
  quad(soil,corner(0,0),curb,back,corner(0,1))
  place('xy-portal-garden',soil,true)
  // Four sides of the louvred housing beside the inner flight, WSP
  // 0/-9/-4, 6, faces 1295..1304. Leave the stair and doorway open.
  const base:P[]=[[-1121.66,2.184,-456.594],[-1121.082,2.184,-457.214],
    [-1121.15,2.184,-457.278],[-1121.728,2.184,-456.658]]
  const top=base.map(([x,,z]):P=>[x,3.828,z])
  for(let i=0;i<4;i++){
    const j=(i+1)%4
    quad(cabinet,base[i],base[j],top[j],top[i])
  }
  quad(cabinet,top[0],top[1],top[2],top[3])
  place('xy-portal-louvre',cabinet,true)
}
