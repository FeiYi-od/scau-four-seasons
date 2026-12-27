// SPDX-License-Identifier: MIT
import type {SurfaceData} from './surface'
import type {Point as P} from './xiyuanWest'
import type {Place} from './huashanGate'
import {shoreSection} from './huashanLake'

// Actual joints and top of the existing 170 mm kerb on hslane-streets-0.
// Keep the same XZ alignment. Only the ground behind the coping and the
// dry crossfall are affected. The distance to the water exceeds 4 metres.
const joints=[
  [0,-1118.2762,-385.0941,-1.7882],[5,-1115.1527,-382.4427,-1.812],
  [13,-1110.3541,-378.1752,-2.142],[47,-1090.9451,-357.1654,-2.992],
  [75,-1073.1025,-341.5202,-2.28325]
]
const ease=(n:number)=>n<=0?0:n>=1?1:n*n*(3-2*n)
function section(k:number){
  const i=k<=5?0:k<=13?1:k<=47?2:3
  const [l,x,z,y]=joints[i],[r,u,v,h]=joints[i+1],f=(k-l)/(r-l)
  return {x:x+(u-x)*f,z:z+(v-z)*f,old:y+(h-y)*f}
}
function nearest(x:number,z:number){
  if(x< -1116.6||x> -1066||z< -390||z> -338)return
  let best=Infinity,k=0,d=0
  for(let i=0;i<4;i++){
    const [l,a,b]=joints[i],[r,u,v]=joints[i+1]
    const p=u-a,q=v-b,f=((x-a)*p+(z-b)*q)/(p*p+q*q)
    const t=Math.min(1,Math.max(0,f)),dx=x-a-t*p,dz=z-b-t*q
    const m=dx*dx+dz*dz
    if(m<best){
      best=m;k=l+(r-l)*t
      d=Math.sign(p*dz-q*dx)*Math.sqrt(m)
    }
  }
  if(k<=4||k>=75||d< -7.89||d>2.53)return
  return {k,d}
}
function course(s:SurfaceData,k:number,d:number,x:number,z:number){
  const h=shoreSection(x,z).y
  // At the far end the original road climbs away from the bank.
  const end=ease((k-57)/18)
  const guide=section(k).old-.194
  const base=h+end*(guide-h)
  const side=ease((-d-4.76)/1.24)
  return base+side*(s.height(x,z)-base)
}
export function quaySurface(s:SurfaceData,x:number,z:number){
  const q=nearest(x,z)
  if(!q||q.k<8||q.k>74.98||q.d>-.085||q.d< -5.96)return
  return course(s,q.k,q.d,x,z)+.099
}
export function quayVertex(s:SurfaceData,x:number,y:number,z:number,rgb:number){
  const q=nearest(x,z)
  if(!q||q.d>.22)return
  const {k,d}=q,old=section(k).old,h=course(s,k,d,x,z)
  if((rgb===74||rgb===154)&&d>-.24&&k>=8&&k<=74.98)
    return Math.min(y,h+.071)
  // Retain the two different vertical returns of the original curb.
  const l=rgb===74?h+.194+(y<old-.88?-1.638:y<old-.136?-.232:0):
    h+(rgb===154?.194:rgb===55||rgb===17?.124:rgb===64?.11:.102)
  const f=ease((k-4)/4)*ease((d+7.82)/1.52)
  // The contact strip ends at -5.96 m. The outside concrete courses
  // run on the court grid between the first brick joint and the first
  // covered bay. Bring the drains and both kerb returns with them.
  const source=y+(l-y)*f
  if(s.west?.court&&d< -6.3&&k>19.7&&k<43.7){
    const edge=ease((-d-6.56)/.925),road=h+.016-.015*edge
    const top=rgb===154||rgb===74?l-.194+.037:
      road+(rgb===17?.011:rgb===55?.017:rgb===64?.006:0)
    const join=ease((k-19.7)/.7)
    return source+(top-source)*join
  }
  return source
}
function point(s:SurfaceData,k:number,d:number):P{
  const a=section(k),b=section(k-.33),c=section(k+.33)
  const dx=c.x-b.x,dz=c.z-b.z,n=Math.hypot(dx,dz)
  const arc=ease((k-8)/9)*ease((75-k)/10)*
    (.055+.33*ease((k-15)/11)*ease((42-k)/13)+.158*ease((k-43)/6)*ease((59-k)/9))
  const cross=d+arc*ease((d+2.55)/2.1)
  const x=a.x-dz*cross/n,z=a.z+dx*cross/n
  const h=course(s,k,d,x,z)
  if(d< -.084)return [x,h+.099,z]
  if(d<=.084)return [x,h+.191,z]
  const slope=ease((d-.48)/2.3),side=h+.159-.101*d
  const y=side+(Math.min(side,s.height(x,z)+.075)-side)*slope
  return [x,y,z]
}
type Panel=(a:P,b:P,c:P,d:P,side:number)=>void
// Each face starts at a joint on the source model. A car cannot lose
// contact in the last 60 cm of pavement where a survey cell slopes down.
export function quayPanels(s:SurfaceData,draw:Panel,withRoad:boolean){
  const offsets=[-5.96,-4.77,-4,-3.27,-2.55,-1.84,-1.12,-.086,-.083,.083,.107,.32,.64,.98,1.31,1.63,1.95,2.26]
  for(let i=16;i<150;i++){
    const k=i/2
    for(let j=withRoad?0:6;j<offsets.length-1;j++){
      const a=offsets[j],b=offsets[j+1]
      const u=point(s,k,a),v=point(s,k+.5,a),w=point(s,k+.5,b),t=point(s,k,b)
      if(!withRoad&&j<7){
        const start=(p:P,q:P):P=>[p[0]+(q[0]-p[0])*.48,p[1]+.008,p[2]+(q[2]-p[2])*.48]
        const raised=([x,y,z]:P):P=>[x,y+.009,z]
        draw(start(u,t),raised(t),raised(w),start(v,w),j)
      }else draw(u,t,w,v,j)
    }
  }
}
export function quayContacts(s:SurfaceData,place:Place){
  const pts:number[]=[]
  quayPanels(s,(a,b,c,d,j)=>{
    if(j!==7&&j!==9)pts.push(...a,...b,...c,...a,...c,...d)
  },true)
  place('huashan-quay-deck',pts,true)
}
