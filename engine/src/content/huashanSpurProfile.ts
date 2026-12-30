// SPDX-License-Identifier: MIT
import type {SurfaceData} from './surface'
import {divisions,type AmendedSample,type RoadRefinement} from './roadRefinement'
import {onRoad} from './huashanAvenue'

const smooth=(x:number)=>x<=0?0:x>=1?1:x*x*(3-2*x)
const soil=new WeakMap<SurfaceData,Map<number,number>>()
const footings=new WeakMap<SurfaceData,RoadRefinement>()
// F1425–45. The marked cushion and the stripe by the drain give about
// two metres of rise. The existing yard and the upper road leave more
// to climb. Share the adjustment with the adjoining road and keep the
// old save landing, delivery wheels, stair landings and doors in place.
const grades=new WeakMap<SurfaceData,(x:number,z:number,bed?:number)=>number>()
export function spurDelta(s:SurfaceData){
  const known=grades.get(s)
  if(known)return known
  const axis=onRoad(s,'865860595.0'),main=onRoad(s,'613986269.0')
  // Invert the same mitred cross sections as onRoad.at. Projecting to
  // the closest polyline segment skips up to 14 cm at a kerb joint.
  const path=s.roads!.meta.roads.find(p=>p[0]==='865860595.0')![4]
  let length=0
  const rows=path.map(([x,z],i)=>{
    if(i)length+=Math.hypot(x-path[i-1][0],z-path[i-1][1])
    const [a,,b]=axis.at(length,1)
    return {x,z,nx:a-x,nz:b-z,u:length}
  })
  const rise=(x:number,z:number,bed?:number)=>{
    if(x< -1008||x> -927||z< -366||z> -278.5)return 0
    const {s:m,t:n}=main.project(x,z)
    // The broad crest uses a tangent to the two lanes. Fading along
    // individually projected polygon segments puts a crease under one
    // tyre. Leave the stair bank and the lamp on their surveyed ground.
    const s1=70-.61*(x+964.7)-.7924*(z+304.18)
    const rim=13.65-3.13*smooth((m-73)/7)
    const apron=-.24*smooth((m-56)/11)*smooth((115-s1)/37)*smooth((4.6-n)/1.54)*smooth((n+rim)/(rim-7.87))
    if(x< -992.5||x> -959||z< -306)return apron
    let i=1
    for(;i<rows.length-1;i++){
      const r=rows[i]
      if((x-r.x)*r.nz-(z-r.z)*r.nx<0)break
    }
    const a=rows[i-1],b=rows[i],w=b.u-a.u
    const tx=(b.x-a.x)/w,tz=(b.z-a.z)/w
    const v=-(x-a.x)*tz+(z-a.z)*tx
    const dx=x-a.x-a.nx*v,dz=z-a.z-a.nz*v
    const d=dx*tx+dz*tz
    const u=d<0&&i===1?d:a.u+d/(1+((b.nx-a.nx)*tx+(b.nz-a.nz)*tz)*v/w)
    if(u<=-3.65||u>=22.29||v<=-6.4||v>=6.3)return apron
    const side=v<0?4.05+2.2*smooth((u+.9)/6):3.98+1.76*smooth((u-.65)/3.85)
    // The signed tree pit on the left is above the bank, outside
    // the running surface. Keep its paving and root on one datum.
    const pit=v< -3.5?smooth((Math.hypot(x+982.85,z+296.39)-1)/.95):1
    const weight=pit*smooth((side-Math.abs(v))/(side-2.84))*smooth((-284.72-z)/.53)*smooth((22.29-u)/1.08)
    if(!weight)return apron
    // Two parabolic transitions out of the forecourt. The long bend
    // keeps the measured crossfall and eases onto the upper crossing.
    const initial=u< -2.65?(u+3.65)**2/2:u+3.15
    const trim=u<2.35?0:u>5.73?u-4.04:(u-2.35)**2/6.76
    const camber=v*(.012*smooth((u+1.5)/6)-.011*smooth((u-9)/11))
    let y=.23+.110*initial+.091*trim+.034*smooth((u-7)/9)+camber
    if(u>19.4){
      const d=Math.min(1,(u-19.4)/3.25)
      const h=.23+.110*22.55+.091*15.36+.034+camber
      y=h+(4.571-.019*v-h)*smooth(d)+3.25*d*(1-d)*(.201*(1-d)-.018*d)
    }
    // Preserve the crown and the raised kerbs of the old asset. Only
    // the tyre bed supplies an absolute height for the new centre.
    const survey=priorBed(s,x,z)+.08+.033*smooth((u+.25)/2.6)
    const local=bed??survey
    const outer=u<3?Math.max(.23,.103+.225*u):Math.min(.103+.225*u,4.81-.018*v)
    const h=outer+(local-outer)*smooth((3.57-Math.abs(v))/.7)
    const correction=Math.max(-.5,Math.min(.5,y-h))
    return apron+(correction-apron)*weight
  }
  grades.set(s,rise)
  return rise
}

// During surface assembly the native road pages are still in their
// original positions. Once installed, levels() includes their new rise.
export function spurBed(s:SurfaceData){
  const delta=s.west?undefined:spurDelta(s)
  return (x:number,z:number)=>{
    const y=s.levels(x,z).find(q=>q.id.startsWith('surface.hsreal-lower-paving.'))?.y??s.height(x,z)+.096
    return delta?y+delta(x,z,y):y
  }
}

// The laboratory already seats both its old asphalt and its contacted
// paving on the survey grid. Reconstruct the earlier grid at the corners
// so the upper-road change reaches each surface exactly once.
export function priorBed(s:SurfaceData,x:number,z:number){
  const h=s.height(x,z,s.grid,soil.get(s))
  const detail=footings.get(s)
  if(!detail||x< -965||x> -962||z< -314||z> -312)return h
  const u=(x-s.shape.x)/s.shape.step,v=(z-s.shape.z)/s.shape.step
  return h-.01*detail.offset(Math.floor(v)*s.cols+Math.floor(u),u%1,v%1)
}
// WSP stores a second copy of the former carriageway and footway.
// The cut is installed after the district's terrain pass. Carry the
// same signed grid displacement, including at shared triangle corners.
export function drapeSpur(s:SurfaceData,p:Int16Array,ink:Uint8Array,ox:number,oy:number,oz:number,q:number){
  const span=32768*q
  if(ox+span< -1010||ox-span> -926||oz+span< -368||oz-span> -278||!soil.has(s))return
  for(let k=0,j=0;k<p.length;k+=3,j+=4){
    const x=ox+p[k]*q,z=oz+p[k+2]*q
    if(x< -995||x> -938||z< -331||z> -281)continue
    const rgb=ink[j]*65536+ink[j+1]*256+ink[j+2]
    if(rgb!==0xb5ad99&&rgb!==0x797b77)continue
    const old=priorBed(s,x,z)
    if(Math.abs(oy+p[k+1]*q-old)>.95)continue
    const to=p[k+1]+Math.round((s.height(x,z)-old)/q)
    if(to>=-32768&&to<=32767)p[k+1]=to
  }
}
// The depot lamp stands above the upper road on a separate verge.
// Its 420 mm square rotated plinth straddles two half-metre rows.
// Restore its surveyed ground on just the intersecting triangles.
// Raising the two-metre road corner instead lifts a wheel track.
function retainLamp(s:SurfaceData){
  const road=s.layers?.roadbed
  if(!road?.grade?.revised)return
  const {x:x0,z:z0,step}=s.shape
  const width=(s.cols-1)*divisions+1,rows:AmendedSample[]=[]
  for(let z=-313.5;z<=-312.5;z+=.5)for(let x=z===-312.5?-963.5:-964;x<=-963;x+=.5){
    const u=(x-x0)/step,v=(z-z0)/step
    const amount=Math.round((priorBed(s,x,z)-s.height(x,z))*100)
    if(!amount)continue
    const old=road.grade.offset(Math.floor(v)*s.cols+Math.floor(u),u%1,v%1)
    rows.push([(v*width+u)*divisions,old,old+amount])
  }
  if(!rows.length)return
  const {grade,change}=road.grade.revised(s,rows)
  road.grade=grade
  footings.set(s,change)
}
// Carry the cut under the ramp and its shoulders, retaining the original
// clearance on the raised apron and the independent two-metre soil grid.
export function seatSpur(s:SurfaceData){
  const fill=new Map<number,number>(),delta=spurDelta(s)
  const {step,x:x0,z:z0}=s.shape
  for(let z=-366;z<=-280;z+=step)for(let x=-1008;x<=-928;x+=step){
    // The two adjoining corners of the signed grove at No. 9 support
    // tree 603 on both the original and relief-equipped surveys.
    if(z===-292&&(x===-962||x===-960))continue
    const lift=Math.round(100*Math.min(0,delta(x,z)))
    if(!lift)continue
    const k=(z-z0)/step*s.cols+(x-x0)/step
    if(s.wet[k>>3]&(1<<(k&7))||s.roads?.bridge(x,z))continue
    fill.set(k,lift)
  }
  for(const [k,lift] of fill)s.grid[k]+=lift
  soil.set(s,fill)
  retainLamp(s)
}
