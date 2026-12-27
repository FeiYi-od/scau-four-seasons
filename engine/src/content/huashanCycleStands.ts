// SPDX-License-Identifier: MIT
// Shared positions for the last sheltered bays at the 12/11 passage.
import {apronY} from './huashanCycleBay'
import type {Point as P} from './xiyuanWest'
export const cameraFoot=[-1053.835,-1.547,-336.506] as const
export const piers=[
  [-1053.525,-340.107],[-1053.525,-337.314],
  [-1050.758,-340.107],[-1050.758,-337.314]
] as const
export const scooters=[
  [-1052.505,-339.778,-1.557,-1.45],[-1052.335,-339.06,-1.555,-1.42],
  [-1052.218,-338.350,-1.554,-1.33],[-1052.134,-337.645,-1.546,-1.48],
  [-1086.554,-365.380,0,.083],[-1085.816,-365.34,0,.036],[-1085.076,-365.33,0,-.057]
] as const
export function scooterPose(i:number){
  const [x,z,y,a]=scooters[i],c=Math.cos(a),s=Math.sin(a)
  const floor=(v:number)=>i<4?y-.012*v:apronY(x+s*v,z+c*v)+.005
  const lo=floor(-.51),hi=floor(.51)
  const point=(u:number,t:number,h:number):P=>[
    x+c*u+s*t,(lo+hi)*.5+(hi-lo)*t/1.02+h,z-s*u+c*t
  ]
  return {c,s,point}
}
// A native dark lamp occupied the grassy toe beyond the white mast.
// The film shows a second, slimmer light further back by the parking row.
// Keep the source light and collider, both within the original 32 m cell.
export function innerLamp(x:number,y:number,z:number):P|undefined{
  if(Math.abs(x+1056.01)>1.75||Math.abs(z+323.78)>1.62)return
  const u=x+1056.01,v=z+323.78,h=y+1.55
  const k=h<.44?.362:h<5.2?.71:.825
  return [-1050.985+v*k,-1.55+(h<.18?-.147:h<=.44?.043:(h-.401)*1.163),-344.182-u*k]
}
export function innerLampContact(key:string,p:Float32Array){
  if(key!=='surface.hsreal-lamp.-33.-11')return
  for(let j=0;j<p.length;j+=3){
    const q=innerLamp(p[j],p[j+1],p[j+2])
    if(q)p.set(q,j)
  }
}

export function standWalls(place:(key:string,p:number[])=>void){
  const low:number[]=[],high:number[]=[]
  const walls=(a:number[],points:P[],h:number)=>{
    for(let k=0;k<points.length;k++){
      const [x,y,z]=points[k],[u,v,w]=points[(k+1)%points.length]
      a.push(x,y,z,u,v,w,u,v+h,w,x,y,z,u,v+h,w,x,y+h,z)
    }
  }
  for(let i=0;i<scooters.length;i++){
    const {point}=scooterPose(i)
    walls(i<4?high:low,[point(-.263,-.702,-.054),point(.263,-.702,-.054),point(.263,.694,-.054),point(-.263,.694,-.054)],1.008)
  }
  for(const [x,z]of piers){
    walls(high,[[x-.052,-1.721,z-.052],[x+.052,-1.721,z-.052],[x+.052,-1.721,z+.052],[x-.052,-1.721,z+.052]],2.874)
  }
  const [x,y,z]=cameraFoot
  walls(high,Array.from({length:8},(_,i):P=>[x+.078*Math.cos(i*Math.PI/4),y-.18,z+.078*Math.sin(i*Math.PI/4)]),3.535)
  walls(high,[[-1053.532,-1.632,-340.146],[-1050.717,-1.632,-340.146],[-1050.717,-1.632,-340.091],[-1053.532,-1.632,-340.091]],1.827)
  place('huashan-eleven-rack',high)
  place('huashan-twelve-cycles',low)
}
