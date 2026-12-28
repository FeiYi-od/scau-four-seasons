// SPDX-License-Identifier: MIT
// East entrance of the athletics field. Approach follows hs.path.track-gate.
// Only the street side climbs. The inside of the turnstile opens
// directly onto the running track's level concourse.
import {sportsLanding as landing,fenceX} from './huashanSports'
export {fenceX}
import type {Point} from './xiyuanWest'
import {fieldDrive,fieldGrade} from './huashanAthletics'
// B076–078. Translate the whole pedestrian entrance along the wall
// normal. Keep the vehicle opening and the inner track edge fixed.
const slope=fenceX(-291)-fenceX(-290)
const cos=1/Math.hypot(1,slope),sin=slope*cos
export const gateAxis=7.645
const centerZ=-290.39
const smooth=(a:number)=>a<0?0:a>1?1:a*a*(3-2*a)
// Use the outside of the 4.60 m carriageway on 865860594.0, not the
// paint stripe. The two metres are measured normal to the kerb at the
// centre of the first riser. The road and the fence have different axes.
const roadSlope=.21/16.41,roadNorm=Math.hypot(1,roadSlope)
const curbX=(z:number)=>-1325.99+roadSlope*(z+284.59)-2.3*roadNorm
const toe=3.98,top=6.76
const wallAxis=toe+(curbX(centerZ)-fenceX(centerZ)-2*roadNorm)/(cos-roadSlope*sin)
const X=fenceX(centerZ)+wallAxis*cos,Z=centerZ+wallAxis*sin
export const nearGate=(x:number,z:number)=>x> -1346&&x< -1325&&z> -334&&z< -260
export const gateFrame=(x:number,z:number):[number,number]=>[-cos*(x-X)-sin*(z-Z),sin*(x-X)-cos*(z-Z)]
const lower=-5.025
export const flights=[{a:toe,b:top,floor:lower,top:landing,n:8,half:4.04}]
export const gateY=(s:number)=>lower+(landing-lower)*Math.min(1,Math.max(0,(s-toe)/(top-toe)))
export const gatePoint=(s:number,t:number,dy=0):Point=>[X-cos*s+sin*t,gateY(s)+dy,Z-sin*s-cos*t]
export const gateSideZ=(x:number,t:number)=>Z+((x-X)*sin-t)/cos
// Continue horizontally behind the projecting gate to the unchanged
// green safety strip, 2.21 m inside the original fence in world X.
export function innerApron(t:number,u:number,h=0):Point{
  return gatePoint(8.28+(wallAxis+2.21*cos-8.28)*u,t,h)
}
// Short square returns from the brick piers. The first joins the
// vehicle-side end post. Continue the second along the original wall.
export function gateReturn(side:number):Point[]{
  const t=side*(-286.7-centerZ)/cos
  const points=[gatePoint(gateAxis,side*3.42),gatePoint(gateAxis,t),gatePoint(wallAxis,t)]
  if(side>0)points.push([fenceX(-300.37),landing,-300.37])
  return points
}
export function gateApron(t:number,height:(x:number,z:number)=>number):Point{
  const z=gatePoint(toe,t)[2]
  const x=curbX(z)
  // F0892–93. Three matching joints expose about 100 mm above the
  // finished road. The driving deck already sits 68 mm above grade.
  return [x,height(x,z)+.068+.102,z]
}
// F0896–97. The tubes level off at the last riser, then continue
// alongside the landing. Share the two spans with the side barriers.
export const gateRailHeights=[.18,.37,.56,.75,.94] as const
export function gateRail(side:number):[Point,Point,Point]{
  const {a,b,n,half,floor,top}=flights[0],d=side*(half-.084)
  const run=(b-a)/n,rise=(top-floor)/n
  const foot=gatePoint(a+.082,d),bend=gatePoint(b-run+.082,d)
  foot[1]=floor+rise+.055
  bend[1]=top+.055
  return [foot,bend,gatePoint(8.28,d,.055)]
}
const fade=(z:number)=>smooth((z+334)/14)*smooth((-260-z)/15)
export function gateLevel(x:number,z:number,old:number){
  const [s,t]=gateFrame(x,z),w=fade(z)
  if(w===0||x>=-1328.35)return old
  const r=x-fenceX(z)
  const apron=smooth((r+2.04)/1.81)*smooth((-1328.35-x)/5.24)
  let ground=old+(landing-.055-old)*apron*w
  // Leave the last decimetres to the sloping contact under the treads.
  const k=smooth((curbX(z)-x-.05)/1.24)*smooth((wallAxis+1.65-s)/1.65)*smooth((5.83-Math.abs(t))/1.49)
  const foundation=gateY(s)-.119-.16*smooth((7.38-s)/1.27)
  if(k>0)ground+=(foundation-ground)*k
  return fieldGrade(x,z,ground)
}
export type Place=(id:string,points:number[],support?:boolean)=>void
export function gateContacts(place:Place,height:(x:number,z:number)=>number){
  fieldDrive(height,undefined,place)
  const deck:number[]=[],rails:number[]=[],piers:number[]=[]
  for(let j=0;j<32;j++){
    const a=-4.04+j*.2525,b=a+.2525
    const l=gateApron(a,height),r=gateApron(b,height),u=gatePoint(toe,a,.055),v=gatePoint(toe,b,.055)
    deck.push(...l,...r,...u,...u,...r,...v)
  }
  const spans=[[toe,top,4.04],[top,8.28,4.04]]
  for(const [a,b,w] of spans){
    const lip=a===toe?.055:0
    const l=gatePoint(a,-w,lip),r=gatePoint(a,w,lip),u=gatePoint(b,-w),v=gatePoint(b,w)
    deck.push(...l,...r,...u,...u,...r,...v)
  }
  const a=innerApron(-4.04,0),b=innerApron(4.04,0),c=innerApron(-4.04,1),d=innerApron(4.04,1)
  deck.push(...a,...b,...c,...c,...b,...d)
  for(const sign of [-1,1]){
    const t=sign*2.19,u=sign*3.61
    for(const s of [7.35,7.94]){
      const a=gatePoint(s,t,-.3),b=gatePoint(s,u,-.3)
      const c=gatePoint(s,t,2.5),d=gatePoint(s,u,2.5)
      piers.push(...a,...b,...c,...c,...b,...d)
    }
  }
  for(const side of [-1,1]){
    const rail=gateRail(side),h=gateRailHeights[gateRailHeights.length-1]+.027
    for(let i=1;i<rail.length;i++){
      const [x,y,z]=rail[i-1],[u,v,w]=rail[i]
      rails.push(x,y-.35,z,u,v-.35,w,u,v+h,w,x,y-.35,z,u,v+h,w,x,y+h,z)
    }
    const path=gateReturn(side)
    for(let i=1;i<path.length;i++){
      const [x,,z]=path[i-1],[u,,v]=path[i]
      const low=landing-2.65,high=landing+1.86
      rails.push(x,low,z,u,low,v,x,high,z,x,high,z,u,low,v,u,high,v)
    }
  }
  place('huashan-entry',deck,true)
  place('huashan-handrail',rails)
  // The compact access-control bank is to the left of the through lane.
  for(const a of [7.17,8.11]){
    const l=gatePoint(a,-2.25),r=gatePoint(a,-.53),u=gatePoint(a,-2.25,2.41),v=gatePoint(a,-.53,2.41)
    piers.push(...l,...r,...u,...u,...r,...v)
  }
  for(const t of [-.53,2.18]){
    const l=gatePoint(7.17,t),r=gatePoint(8.11,t),u=gatePoint(7.17,t,2.46),v=gatePoint(8.11,t,2.46)
    piers.push(...l,...r,...u,...u,...r,...v)
  }
  place('huashan-pillars',piers)
}
