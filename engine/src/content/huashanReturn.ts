// SPDX-License-Identifier: MIT
// The 197–209 return down the west side of No. 13, in game metres.
// The two old trunk routes meet the lake by a single, already paved fork.
// Keep that apron and the public foot of the canteen steps fixed.
import type {SurfaceData} from './surface'
import type {Place} from './huashanGate'
import type {Point as P} from './xiyuanWest'
import {onRoad} from './huashanAvenue'
import {inner,limit,north,paved,streetY} from './huashanFork'
import {approachGrade,ascentGrade,westEnds,westPier13} from './huashanLake'

export const centre=-2.665,wall=-1104
const ease=(f:number)=>f<=0?0:f>=1?1:f*f*(3-2*f)
const line=[
  [-1108.11,-408.69,24.38,-1.48],[-1104.32,-410.85,28.542,-1.087],
  [-1099.35,-413.67,34.513,-.573],[-1094.31,-416.54,40.683,-.051],
  [-1090.02,-418.99,45.98,.393],[-1088.238,-419.998,48.18,.578],
  [-1086.506,-421.995,50.817,.996],[-1085.49,-424.89,53.885,1.516],
  [-1085.03,-428.24,57.267,2.02],[-1084.9,-430.96,59.99,2.248]
]
// Fade out the local reversal between 32 and 38 metres. The sill and
// upper landing remain at their source levels outside this one road bed.
export function returnBlend(x:number,z:number){
  if(x< -1108.08||x> -1080||z< -429.8||z> -404)return {w:0,y:0}
  let best=Infinity,station=0,lateral=0,y=0
  for(let i=1;i<line.length;i++){
    const [a,b,s,p]=line[i-1],[c,d,t,q]=line[i],u=c-a,v=d-b
    const f=Math.min(1,Math.max(0,((x-a)*u+(z-b)*v)/(u*u+v*v)))
    const m=x-a-f*u,n=z-b-f*v,rr=m*m+n*n
    if(rr>=best)continue
    best=rr;station=s+f*(t-s);lateral=(u*n-v*m)/Math.hypot(u,v)
    y=p+(q-p)*f
  }
  const inside=4.42+1.08*ease((station-43.82)/5.1)
  const w=ease((station-26.9)/5.13)*ease((57.65-station)/5.16)*
    ease(((lateral<0?inside:4.95)-Math.sqrt(best))/1.47)
  // At the inside of the sharp bend the nearest station jumps by four
  // metres in a single grid cell. Match the tangent under the old stairs.
  const turn=ease((x+1092)/2)*ease((-1088-x)/1.8)*ease((z+426)/1.8)*ease((-420-z)/1.95)
  const tangent=1.29-.225*(z+424)+.05*(x+1087)
  // Use the actual road chord, including the parked side. Interpolating
  // heights of successive old spline knots put a hollow in the descent.
  const grade=ascentGrade(x,z)-.102
  const fit=ease((station-29)/3.3)*ease((52.62-station)/3.88)
  const oldProfile=y+(tangent-y)*turn-.008*Math.abs(lateral)
  return {w,y:oldProfile+(grade-oldProfile)*fit}
}
const bedStart=-1106.15
const bedRear=westEnds[0].z+westPier13+.021
const sillLevel=(x:number,z:number)=>-.665+.077*(x-bedStart)+.014*(z-bedRear)
export function returnLevel(x:number,z:number,old:number){
  const {w,y}=returnBlend(x,z)
  const base=old+(y-old)*w
  // Suppress the buried corner of the old ramp under the exposed arcade.
  if(x< -1105||x> -1100.1||z< -406.4||z> -401.26)return base
  const f=ease((-1100.1-x)/1.18)*ease((-401.26-z)/.76)*ease((z+406.4)/1.42)*ease((x+1105)/1.28)
  return base+f*Math.min(0,sillLevel(x,z)-.155-base)
}
export const inReturn=(x:number,z:number)=>x> -1108.08&&x< -1080&&z> -429.8&&
  (z< -404||x> -1105&&x< -1100.1&&z< -401.26)

export function returnRoad(s:SurfaceData){
  const upper=onRoad(s,'613986269.0'),down=onRoad(s,'613986273.0')
  const up=(station:number,t:number,h=0)=>upper.at(station,t+centre,.102+h)
  const toTop=(x:number,z:number,h:number):P=>[x,s.height(x,z)+.102+h,z]
  // 28.93 is the centre at the exact x=-1104 construction joint.
  // Align both ends of the skew seam with the existing fork slab.
  const right=(u:number)=>-2.23-.17*ease((u-29)/5)-.48*ease((u-47.6)/5.15)-.39*ease((u-57.12)/2.62)
  // Follow the intact tactile ramp where it curves into the zebra.
  // The inset starts at the original 2.35 m toe, then opens to the junction.
  const left=(u:number)=>2.67+.24*ease((u-32)/5)+.58*ease((u-50)/5.4)+.32*ease((u-57)/3.2)-
    1.086*ease((u-55.82)/1.63)*(1-ease((u-58.23)/2.53))+
    .228*ease((u-57.45)/.83)*(1-ease((u-58.45)/.81))
  const at=(u:number,t:number,h=0):P=>{
    const [a,,b]=down.at(u,t)
    if(u<25.07)return [a,(paved(a,b)?streetY(s,a,b):s.height(a,b)+.102)+h,b]
    const t0=limit(north,wall),width0=limit(inner,wall)-t0
    if(u<28.93){
      const k=ease((u-26.1)/2.83)
      const x=a+(wall+.83*(u-28.93)-a)*k
      const z=b+(t0+width0*(t-right(u))/(left(u)-right(u))-.47*(u-28.93)-b)*k
      return [x,streetY(s,x,z)+h,z]
    }
    if(u<48.79){
      // Straight pavement edges from the skew toe to the start of the
      // uphill bend. Use the same section for the kerbs and ground hits.
      const j=(t-right(u))/(left(u)-right(u)),k=(u-28.93)/19.86
      const [endX,,endZ]=down.at(48.79,right(48.79)+j*(left(48.79)-right(48.79)))
      const toeZ=t0+width0*j,x=wall+(endX-wall)*k,z=toeZ+(endZ-toeZ)*k
      const height=approachGrade(x,z,s.height(x,z)+.102)
      const join=ease((u-45.79)/3)
      return [x,height+join*(s.height(x,z)+.102-height)+h,z]
    }
    return toTop(a,b,h)
  }
  // Terminate the minor road against the actual outer edge of the main
  // slab. Use its station and tangent beyond the short signed polyline.
  const outer=up(266.375,-4.1),prev=up(265.375,-4.1)
  const dx=outer[0]-prev[0],dz=outer[2]-prev[2]
  const tail=(u:number,t:number,h=0):P=>{
    const p=up(266.375,t)
    return toTop(p[0]+(u-266.375)*dx,p[2]+(u-266.375)*dz,h)
  }
  const main=(u:number,t:number,h=0)=>u>266.375?tail(u,t,h):up(u,t,h)
  const strip=(u:number,l:number,h=0)=>{
    const t=right(u)+(left(u)-right(u))*l,p=at(u,t,h)
    if(u<=58.2)return p
    const a=at(58.2,right(58.2)+(left(58.2)-right(58.2))*l,h)
    const k=(u-58.2)/(60.76-58.2)
    const x=p[0],z=a[2]+(outer[2]+(x-outer[0])*dz/dx-a[2])*k
    return toTop(x,z,h)
  }
  const slot=(u:number,t:number,h=0)=>u>58.2?strip(u,(t-right(u))/(left(u)-right(u)),h):at(u,t,h)
  return {at:slot,strip,main,right,left,down}
}
type Visit=(a:P,b:P,c:P,d:P,s:number,l:number,avenue:boolean)=>void
// A199–201. The low curb at the dormitory entrance leads onto a concrete
// apron between the existing tree and the upper crossing.
export function returnCurb(u:number){
  const gap=(c:number,r:number)=>Math.min(1,Math.max(0,(Math.abs(u-c)-r)/.66))
  return .09+.91*Math.min(gap(48.37,1.19),gap(57.46,1.26),gap(31.24,.96))
}
export function entranceWalk(s:SurfaceData,visit:(a:P,b:P,c:P,d:P,part:number)=>void){
  const {at,left}=returnRoad(s)
  const section=(u:number)=>{
    const width=1.09*ease((u-42.7)/1.32)*ease((54.69-u)/1.64)
    const t=left(u),rise=returnCurb(u)
    const lip=at(u,t+.005,.118*rise),heel=at(u,t+.181,.124*rise)
    const [x,y,z]=at(u,t+.181+width)
    // The outer edge meets the grass bank. Keep the lowered entrance
    // flush, and follow the actual curb grade instead of the steep bank.
    const outside:P=[x,Math.max(heel[1]+width*.018,y-.068),z]
    return [lip,heel,outside]
  }
  const steps=42
  for(let i=0;i<steps;i++){
    const a=section(42.7+11.99*i/steps),b=section(42.7+11.99*(i+1)/steps)
    visit(a[0],a[1],b[1],b[0],0)
    visit(a[1],a[2],b[2],b[1],1)
  }
}
// A201–203. Join the original fork rim to the uphill kerb. The former
// wing wall occupied this open bed between the trees and the arcade.
export function returnBed(s:SurfaceData,visit:(a:P,b:P,c:P,d:P,part:number)=>void){
  const {at,left}=returnRoad(s)
  const row=(i:number)=>{
    const u=28.93+2.448*(i-8)/10
    let lip:P,heel:P
    if(i<8){
      const x=bedStart+(wall-bedStart)*i/8,z=limit(inner,x),y=streetY(s,x,z)
      lip=[x,y+.123,z+.005]
      heel=[x,y+.133,z+.18]
    }else{
      lip=at(u,left(u)+.005,.118*returnCurb(u))
      heel=at(u,left(u)+.181,.124*returnCurb(u))
    }
    const [x,y,z]=heel,points=[lip,heel],edge=bedRear-1.06
    for(let j=1;j<=16;j++){
      const b=j<=11?z+(edge-z)*j/11:edge+1.06*(j-11)/5
      const level=sillLevel(x,b)
      const bank=y+(level-y)*ease((b-z)/(edge-z))
      points.push([x,j>=11?level:bank,b])
    }
    return points
  }
  const close=(row:P[])=>{
    const bottom=([x,y,z]:P):P=>[x,Math.min(y,s.height(x,z))-.36,z]
    for(let j=1;j<17;j++)visit(row[j],bottom(row[j]),bottom(row[j+1]),row[j+1],-1)
  }
  let a=row(0)
  close(a)
  for(let i=1;i<=18;i++){
    const b=row(i)
    for(let j=i<=8?0:1;j<17;j++)visit(a[j],a[j+1],b[j+1],b[j],j)
    a=b
  }
  close(a)
  // A200–202. Continue the narrow strip behind the kerb to the
  // entrance paving. At the first joint, sample the same section as
  // the preceding tree bed. Preserve the unobstructed concrete ramp.
  const shoulder=(u:number)=>{
    const ramp=1.09*ease((u-42.7)/1.32)
    const heel=at(u,left(u)+.181,.124*returnCurb(u))
    const [x,h,z]=at(u,left(u)+.181+ramp)
    const y=Math.max(heel[1]+ramp*.018,h-.068)
    const tie=ease((u-31.378)/2.7),end=Math.max(.012,ease((44.02-u)/1.32))
    return [0,.32,.62,.95,1.34,1.76,2.18,2.59,3.10,3.53].map(d=>{
      const v=z+d*end
      const lip=y+.004*Math.min(d/.32,1)
      const low=y+(sillLevel(x,v)-y)*ease((v-z)/(bedRear-1.06-z))
      const edge=s.height(x,v)+.019
      const turf=lip+.053*Math.max(0,d-.32)
      const bank=turf+(edge-turf)*ease((d-1.39)/2.12)
      return [x,low+(bank-low)*tie*end,v] as P
    })
  }
  let prev=shoulder(31.378)
  for(let i=1;i<=44;i++){
    const next=shoulder(31.378+(44.02-31.378)*i/44)
    for(let j=1;j<prev.length;j++)visit(prev[j-1],prev[j],next[j],next[j-1],j===1?12:1)
    prev=next
  }
}
export function returnSlabs(s:SurfaceData,visit:Visit){
  const {strip,main}=returnRoad(s)
  const cuts=[28.93,33.02,34.513,40.683,45.98,48.18,48.79,50.817,53.885,57.267,58.2,59.99,60.76]
  for(let i=1;i<cuts.length;i++){
    const a=cuts[i-1],b=cuts[i],n=Math.ceil((b-a)/.33)
    for(let j=0;j<n;j++)for(let k=0;k<19;k++){
      const u=a+(b-a)*j/n,v=a+(b-a)*(j+1)/n,l=k/19,r=(k+1)/19
      visit(strip(u,l),strip(u,r),strip(v,r),strip(v,l),u,k,false)
    }
  }
  // Shoulder only. Leave the 8.20 m travel lanes and the existing
  // tactile curb where they are. Carry the grade out to its vertical face.
  const edge=(u:number,d:number)=>main(u,-4.10-d,.010*d/.666)
  for(let i=0;i<27;i++)for(let j=0;j<3;j++){
    const u=255.40+8.41*i/27,v=255.40+8.41*(i+1)/27,a=.222*j,b=.222*(j+1)
    visit(edge(u,b),edge(u,a),edge(v,a),edge(v,b),u,-j-1,true)
  }
  for(let i=0;i<42;i++)for(let j=0;j<22;j++){
    const u=257+i*.325,v=u+.325,t=-4.1+8.2*j/22,r=t+8.2/22
    visit(main(u,t),main(u,r),main(v,r),main(v,t),u,j,true)
  }
}
// The four galvanized planters in A196–198 stand clear of both street
// edges. Each row gives X,Z then the four surveyed paving corners in
// order (-X,-Z), (+X,-Z), (-X,+Z), (+X,+Z).
const beds=[
  [-1089.32,-429.05,2.204,2.206,2.076,2.061],
  [-1089.39,-431.01,2.226,2.290,2.236,2.230],
  [-1089.46,-433.09,2.327,2.338,2.262,2.268],
  [-1089.56,-435.78,2.395,2.398,2.347,2.375]
]
export const returnPots=beds.map(([x,z,a,b,c,d])=>{
  const y=(a+b+c+d)/4
  return (u:number,v:number,h:number):P=>{
    const t=.5+u/.61,k=.5+v/1.45
    const edge=(a*(1-t)+b*t)*(1-k)+(c*(1-t)+d*t)*k
    return [x+u,h+(h<.035?edge-.014:y),z+v]
  }
})
function planterContacts(place:Place){
  const f:number[]=[]
  for(const p of returnPots){
    const a=p(-.305,-.725,0),b=p(.305,-.725,0),c=p(.305,.725,0),d=p(-.305,.725,0)
    const e=p(-.305,-.725,.48),h=p(.305,-.725,.48),j=p(.305,.725,.48),k=p(-.305,.725,.48)
    for(const [i,l,m,n]of [[a,e,h,b],[b,h,j,c],[c,j,k,d],[d,k,e,a],[e,k,j,h]]){
      f.push(...i,...l,...m,...i,...m,...n)
    }
  }
  place('huashan-return-pots',f)
}
export function returnContacts(s:SurfaceData,place:Place){
  planterContacts(place)
  const walk:number[]=[]
  entranceWalk(s,(a,b,c,d)=>{
    if(a[0]!==b[0]||a[2]!==b[2])walk.push(...a,...b,...c)
    if(c[0]!==d[0]||c[2]!==d[2])walk.push(...a,...c,...d)
  })
  returnBed(s,(a,b,c,d,j)=>{if(j>=0)walk.push(...a,...b,...c,...a,...c,...d)})
  place('huashan-return-walk',walk,true)
  const groups=[[],[],[],[]] as number[][]
  // The old fork is drawn to -1104, but the original contact stops at
  // -1107.49. Complete only that upper arm, leaving the lower court intact.
  const joint=(x:number,i:number):P=>{
    const z=limit(north,x)+(limit(inner,x)-limit(north,x))*i/19
    return [x,streetY(s,x,z)-.003*(wall-x)/3.49,z]
  }
  const keys=[-1107.49,-1106.15,-1106,wall]
  for(let k=1;k<keys.length;k++){
    const from=keys[k-1],to=keys[k],n=Math.ceil((to-from)/.335)
    for(let j=0;j<n;j++)for(let i=0;i<19;i++){
      const x=from+(to-from)*j/n,z=from+(to-from)*(j+1)/n
      const a=joint(x,i),b=joint(x,i+1),c=joint(z,i+1),d=joint(z,i)
      groups[0].push(...a,...b,...c,...a,...c,...d)
    }
  }
  returnSlabs(s,(a,b,c,d,u)=>{
    const list=groups[u>200?3:u>=51?2:u>=39?1:0]
    list.push(...a,...b,...c,...a,...c,...d)
  })
  groups.forEach((a,j)=>place('huashan-return-'+j,a,true))
}
