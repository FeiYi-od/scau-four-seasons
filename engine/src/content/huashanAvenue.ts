// SPDX-License-Identifier: MIT
// Use the existing two travel lines on Huashan Road. The small removable
// planting boxes in the film fit only where the two wheel paths separate.
import type {SurfaceData} from './surface'
import type {Place} from './huashanGate'
import {forkSurvey} from './xiyuanNavigation'
import type {Point} from './xiyuanWest'
const dx=104.10,dz=93.66,d=Math.hypot(dx,dz),u=dx/d,v=dz/d
export function avenueFrame(x:number,z:number):[number,number]{
  return [(x+1185.83)*u+(z+531.42)*v,-(x+1185.83)*v+(z+531.42)*u]
}
export const median:[number,number][]=[
  [106.68,1.131],[112.77,1.152],[118.81,1.476],[124.18,1.973],
  [127.21,6.89],[128.15,6.93],[129.09,6.97],[130.03,7.01],[130.97,7.05]
]
export function roadPoint(data:SurfaceData,s:number,t:number,h=0):Point{
  const x=-1185.83+u*s-v*t,z=-531.42+v*s+u*t
  return [x,data.height(x,z)+h,z]
}
export function avenueContacts(data:SurfaceData,place:Place){
  const box:number[]=[]
  for(const [s,t] of median){
    const p=roadPoint(data,s,t)
    const corner=(i:number,h:number):Point=>{
      const [x,,z]=roadPoint(data,s+(i===0||i===1?-.33:.33),t+(i===0||i===3?-.212:.212))
      return [x,p[1]+h,z]
    }
    for(let i=0;i<4;i++){
      const j=(i+1)%4,a=corner(i,-.04),b=corner(j,-.04),c=corner(j,.55),d=corner(i,.55)
      box.push(...a,...b,...c,...a,...c,...d)
    }
  }
  place('huashan-planters',box)
  const west=longBank(data),bed:number[]=[]
  for(let s=222;s<298;s+=.5){
    const a=west.at(s,-2.145),b=west.at(s,-.82)
    const c=west.at(s+.5,-2.145),d=west.at(s+.5,-.82)
    bed.push(...a,...b,...c,...c,...b,...d)
  }
  place('huashan-lakeside',bed,true)
}
// Arc length on a signed campus line. The signed offset is positive on the
// right in the order of the polyline. Interpolate directions at corners so
// neighbouring kerb segments share a single endpoint.
export function onRoad(data:SurfaceData,id:string){
  const path=(id==='613986273.0'?forkSurvey(data):undefined)??data.roads!.meta.roads.find(row=>row[0]===id)![4]
  const station=[0],right:[number,number][]=[]
  for(let i=1;i<path.length;i++){
    const dx=path[i][0]-path[i-1][0],dz=path[i][1]-path[i-1][1]
    const l=Math.hypot(dx,dz)
    station.push(station[i-1]+l)
    right.push([-dz/l,dx/l])
  }
  const n=path.map((_,i)=>{
    const [a,b]=right[Math.max(0,i-1)],[c,d]=right[Math.min(i,right.length-1)]
    const w=1+a*c+b*d
    return [(a+c)/w,(b+d)/w]
  })
  const at=(s:number,t:number,h=0):Point=>{
    const match=station.findIndex(a=>a>s),j=match<0?station.length-1:Math.max(1,match),i=j-1
    const f=Math.min(1,Math.max(0,(s-station[i])/(station[j]-station[i])))
    const at=(k:number)=>(path[i][k]+n[i][k]*t)*(1-f)+(path[j][k]+n[j][k]*t)*f
    const x=at(0),z=at(1)
    return [x,data.height(x,z)+h,z]
  }
  const project=(x:number,z:number)=>{
    let dist=Infinity,s=0,t=0
    for(let i=1;i<path.length;i++){
      const [a,b]=path[i-1],[u,v]=right[i-1]
      const m=Math.max(0,Math.min(station[i]-station[i-1],(x-a)*v-(z-b)*u))
      const r=(x-a-m*v)**2+(z-b+m*u)**2
      if(r<dist){dist=r;s=station[i-1]+m;t=(x-a)*u+(z-b)*v}
    }
    return {s,t,d:Math.sqrt(dist)}
  }
  return {at,project}
}
// West-facing road traversed in reverse in the footage. On the lake side
// use support from the dry carriageway, independent of submerged corners.
export function longBank(data:SurfaceData){
  const road=onRoad(data,'613986272.0')
  const ease=(t:number)=>t<0?0:t>1?1:t*t*(3-2*t)
  const weight=(s:number,t:number)=>ease((s-222)/12)*ease((298-s)/7)*ease((-.51-t)/.82)
  const at=(s:number,t:number,h=0):Point=>{
    const p=road.at(s,t,h),y=road.at(s,0)[1]+h-.011*Math.abs(t)
    p[1]+=(y-p[1])*weight(s,t)
    return p
  }
  return {at,project:road.project,weight}
}
