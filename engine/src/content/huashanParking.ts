// SPDX-License-Identifier: MIT
import type {ContactPage,SurfaceData} from './surface'
import {streetY,paved} from './huashanFork'
import {quaySurface} from './huashanQuay'
import {parkingBed} from './huashanCourtStreet'
import {courtY} from './huashanLakeside'
import {wagon19,westPad19} from './huashanNineteen'
// Stationary cars on the two verges. The motor pool, keys and driveable
// vehicle identities are independent. Dimensions use the existing GLBs.
// The No. 14 return crosses the original navigation line.
const sedan14=['sedan',-1063.413,-431.412,290.30,1.853,5.008,1.465,1.393,0xf3f2ef] as const
const stalls=[
  ['wagon',-1126.09,-405.32,240.45,1.938,4.841,1.799,1.3605,0xf2f2ef],
  ['hatch',-1117.01,-392.47,139.90,1.824,4.658,1.536,1.326,0xcc3433],
  ['sedan',-1113.60,-388.22,137.58,1.853,5.008,1.465,1.393,0xebebe7],
  ['fastback',-1105.87,-380.56,317.37,1.837,4.838,1.438,1.36,0xeeeeec],
  ['sedan',-1102.24,-376.61,137.84,1.853,5.008,1.465,1.393,0x84929c],
  ['sedan',-1098.47,-372.65,138.01,1.853,5.008,1.465,1.393,0xe4e7e6],
  ['sedan',-1093.94,-367.92,135.93,1.853,5.008,1.465,1.393,0xf2f2ef],
  ['sedan',-1156.238,-406.747,88.4,1.853,5.008,1.465,1.393,0x494a49],
  ['sedan',-1226.752,-378.024,67.67,1.853,5.008,1.465,1.393,0x63676a],
  ['wagon',-1221.558,-380.158,247.67,1.938,4.841,1.799,1.3605,0xe4e9ea],
  ['sedan',-1216.336,-382.303,247.67,1.853,5.008,1.465,1.393,0xbcbfc1],
  ['wagon',-1211.197,-384.413,247.67,1.938,4.841,1.799,1.3605,0xd3d5d5],
  ['wagon',-1028.46,-296.81,327.00,1.938,4.841,1.799,1.3605,0x8d3135],
  ['sedan',-1022.43,-296.92,327.00,1.853,5.008,1.465,1.393,0x353b41],
  ['sedan',-1036.464,-319.365,89.69,1.853,5.008,1.465,1.393,0x23252a],
  ['wagon',-1036.421,-316.145,88.85,1.938,4.841,1.799,1.3605,0x171a20],
  // Return footage A198–208 and the kerbside car in A222.
  ['hatch',-1120.907,-406.513,251.38,1.824,4.658,1.536,1.326,0xe7e7e4],
  ['sedan',-1114.95,-407.2,257,1.853,5.008,1.465,1.393,0x30343d],
  ['wagon',-1100.32,-414.76,240.4,1.938,4.841,1.799,1.3605,0xc0c0b7],
  ['wagon',-1095.122,-417.72,240.4,1.938,4.841,1.799,1.3605,0x6a6b6b],
  ['hatch',-1090.239,-420.47,240.4,1.824,4.658,1.536,1.326,0x4b4e51],
  ['sedan',-1086.748,-426.022,189.61,1.853,5.008,1.465,1.393,0x454648],
  ['hatch',-1181.500,-401.300,59.52,1.824,4.658,1.536,1.326,0x56575a],
  ['sedan',-1009.5,-297.52,274,1.853,5.008,1.465,1.393,0x777974],
  sedan14,
  ['wagon',-1083.879,-358.187,126.5,1.938,4.841,1.799,1.3605,0x202327],
  // A123–129. The silver car faces east beyond the white lamp.
  ['wagon',-1128.675,-329.109,100.582,1.938,4.841,1.799,1.3605,0x9b9da1],
  // Original three spaces against Hall 11. Keep the centre aisle clear.
  ['hatch',-1035.782,-325.818,179.53,1.824,4.658,1.536,1.326,0x942d28],
  ['hatch',-1038.282,-325.817,180.17,1.824,4.658,1.536,1.326,0x253445],
  ['hatch',-1040.78,-325.861,179.96,1.824,4.658,1.536,1.326,0x1e2731],
  wagon19,
] as const
// At the cycle bay the left tyres are on the apron, the right tyres on
// the adjoining concrete. Both sets of triangles have already been
// attached here, before SurfaceData can query the completed WestGrade.
function tyrePatch(p:Float32Array,x:number,z:number){
  for(let i=0;i<p.length;i+=9){
    const a=p[i],b=p[i+2],u=p[i+3]-a,v=p[i+5]-b,w=p[i+6]-a,t=p[i+8]-b
    const det=u*t-v*w
    if(Math.abs(det)<1e-8)continue
    const l=((x-a)*t-(z-b)*w)/det,r=((z-b)*u-(x-a)*v)/det
    if(l>=-1e-6&&r>=-1e-6&&l+r<=1.000001)
      return p[i+1]*(1-l-r)+p[i+4]*l+p[i+7]*r
  }
}
// A surveyed bay can be derived from a road station. Keep the asset
// vocabulary fixed while allowing positions measured along that edge.
export type ParkedCar={
  asset:typeof stalls[number][0]|'cove'
  x:number;y:number;z:number;color:number;yaw:number;tilt:number;roll:number
  hull:number[];width:number;length:number;axle:number;w:number
  slab?:boolean;atCourt?:boolean;inLane?:boolean;crossover?:boolean;silverEstate?:boolean;rearSpare?:boolean
}
export function lakeParking(s:SurfaceData,edges?:ReadonlyMap<ContactPage,Float32Array>):ParkedCar[]{
  const drive:Float32Array[]=[]
  if(edges)for(const [row,p] of edges){
    if(row.kind==='huashan-12-deck'||row.kind==='huashan-quay-deck')drive.push(p)
  }
  return stalls.map(([asset,x,z,degrees,width,length,height,axle,color])=>{
    const yaw=-degrees*Math.PI/180,dx=-Math.sin(yaw),dz=-Math.cos(yaw)
    const atCourt=x> -1042&&x< -1034&&z> -327&&z< -316
    const atBay=x===-1083.879&&z===-358.187
    function pavement(u:number,v:number){
      const a=x+dx*u-dz*v,b=z+dz*u+dx*v
      if(x===wagon19[1]&&z===wagon19[2])return westPad19(a,b)
      if(x===-1211.197&&v<0){
        const k=Math.max(0,Math.min(1,(a+1211.86)/2.86))
        return s.height(a,b)+.096+.014*k*k*(3-2*k)
      }
      if(x===-1128.675&&z===-329.109)return courtY([a,0,b])-.004
      if(atBay)for(const p of drive){
        const h=tyrePatch(p,a,b)
        if(h!==undefined)return h
      }
      // The two black cars share the fine block-paved apron at 10.
      // Compute pitch and crossfall from the four original wheel patches.
      if(atCourt)return parkingBed(s,a,b)+.003
      if(x> -1033&&x< -1004&&z> -300&&z< -293){
        const yard=s.levels(a,b).find(v=>v.id.includes('hsreal-lower-paving'))
        if(yard)return yard.y+.012
      }
      if(x===-1181.5&&z===-401.3)return s.height(a,b)+.114
      const deck=quaySurface(s,a,b)
      return deck!==undefined?deck-.004:paved(a,b)?streetY(s,a,b)-.008:s.height(a,b)+.096
    }
    const w=asset==='wagon'?.8025:asset==='hatch'?.767:asset==='sedan'?.7815:.7735
    const lf=pavement(axle,-w),rf=pavement(axle,w),lr=pavement(-axle,-w),rr=pavement(-axle,w)
    const rear=(lr+rr)*.5,front=(lf+rf)*.5,cross=(rf+rr-lf-lr)/(4*w)
    // The rigid body rests on the lower diagonal of the four patches.
    const compression=(atBay||atCourt)?Math.abs(lf-lr-rf+rr)*.25:0
    const gradient=(front-rear)/(2*axle),y=(rear+front)*.5-compression
    const tilt=Math.atan(gradient)
    const p=(u:number,v:number,h:number)=>[x+dx*u-dz*v,y+gradient*u+cross*v+h,z+dz*u+dx*v]
    // Chamfer the bumper corners so a pedestrian can round the end.
    const b=width*.479,a=length*.477
    const outline=[[a-.25,-b],[a,-b+.27],[a,b-.27],[a-.25,b],[-a+.25,b],[-a,b-.27],[-a,-b+.27],[-a+.25,-b]]
    const hull:number[]=[]
    for(let j=0;j<outline.length;j++){
      const [u,v]=outline[j],[r,t]=outline[(j+1)%outline.length]
      const l=p(u,v,-.19),m=p(r,t,-.19),n=p(r,t,height*.88),d=p(u,v,height*.88)
      hull.push(...l,...m,...n,...l,...n,...d)
    }
    return {asset,x,y,z,color,yaw,tilt,roll:Math.atan(cross),hull,width,length,axle,w,atCourt,
      inLane:x===sedan14[1]&&z===sedan14[2]}
  })
}
