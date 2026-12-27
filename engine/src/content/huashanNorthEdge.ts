// SPDX-License-Identifier: MIT
import type {SurfaceData} from './surface'
import type {Place} from './huashanGate'
import {onRoad} from './huashanAvenue'
import {turnWidth19} from './huashanNineteen'
import {left,right,stoneHeight,xz,type Point} from './xiyuanWest'

const smooth=(a:number)=>a<=0?0:a>=1?1:a*a*(3-2*a)
const mix=(a:number,b:number,f:number)=>a+(b-a)*f
// Chainage on the existing west-lake road, eastbound to Xiyuan.
export const bayWidth=(s:number)=>2.081+1.39*smooth((s-92.65)/5.15)*smooth((126.19-s)/4.12)
// B098–104 and A075–080. Continue the footway behind the four cars.
// Widen the back edge past the existing trunk, leaving a walkable bypass.
const pathWidth=(s:number)=>(mix(turnWidth19-.013,1.72,smooth((s-74)/3.72))+1.02*smooth((2.76-Math.abs(s-111.15))/1.84))*smooth((129.51-s)/5.35)
export const wallStart=87.2,wallEnd=131.55
export function northEdge(data:SurfaceData){
  const road=onRoad(data,'613986274.0')
  const connector=xz(3.55,left(3.55))
  const y=data.height(...connector)+.066+stoneHeight(3.55)
  const points=(s:number)=>{
    const wide=bayWidth(s),walk=wide+pathWidth(s)
    // In B097–103 the wall sweeps round behind the parking bay.
    // One continuous arc through both end tangents, shared by contacts.
    const u=Math.min(1,Math.max(0,(s-wallStart)/(123.84-wallStart)))
    // B099–100. Start the bend earlier to put the full wall behind
    // the trunk at (-1237.10, -379.60). Preserve both end tangents.
    const sweep=u+2.65*u*(1-u)**4
    const toeT=-6.64-2.14*Math.sin(Math.PI*sweep)**2-.62*(1-smooth(u))
    const a=road.at(s,toeT)
    const f=smooth((s-123.84)/(wallEnd-123.84))
    const stop=road.at(wallEnd,-6.64)
    const x=a[0]+f*(connector[0]-stop[0]),z=a[2]+f*(connector[1]-stop[2])
    const bottom=road.at(s,-walk)[1]+.139
    const top=mix(-3.963+.23*smooth(u)+.63*smooth((s-112)/13),y,f)
    const toe=(h:number,d=0):Point=>{
      const q=road.at(s,toeT+d),b=road.at(s,toeT)
      return [x+q[0]-b[0],bottom+h,z+q[2]-b[2]]
    }
    const shoulder=(t:number,h=0)=>road.at(s,-t,.096+h)
    const deck=(v:number,h=0):Point=>{
      const p=shoulder(wide+v*pathWidth(s),.113+h+.012*v)
      if(s>=76.5)return p
      const f=smooth((s-74)/2.5),start=road.at(74,-wide-v*pathWidth(74),.209+h+.012*v)
      // The last slab of walkway19 has a skew cut at X = -1251.43.
      const y=data.height(-1251.43,-366.35)+.261+h+.012*v
      return [p[0]+(-1251.43-start[0])*(1-f),p[1]+(y-start[1])*(1-f),p[2]+(-366.752808-pathWidth(74)*v/.91155-start[2])*(1-f)]
    }
    return {wide,walk,toe,bottom,top,h:top-bottom,shoulder,deck}
  }
  return {road,points}
}
// Shared joint between the straight and the retained arch. The dry
// approach flares to meet the existing stone landing, then narrows to
// the original deck between the two parapets. No change to the span.
export function northApron(data:SurfaceData,quad:(a:Point,b:Point,c:Point,d:Point,apron:boolean)=>void,contacts=false){
  const road=onRoad(data,'613986274.0')
  // Cut at the original Xiyuan apron joint. Do not stack a second
  // visible concrete surface across the last two parking spaces.
  const joint=(x:number,v:number):Point=>{
    const a=x+1196.63,axis=-387.91-a*(a<0?13.09/31.87:9.24/14.91)
    const left=axis-2.264-.113*smooth(a/3)-.257*smooth((x+1188.76)/2.38)
    const right=axis+2.259+.273*smooth((a+1.6)/4)-.259*smooth((x+1188.76)/2.38)
    const z=mix(left,right,v)
    const h=.096+.014*smooth((x+1211.86)/2.86)-.011*smooth((x+1187.65)/1.27)
    return [x,data.height(x,z)+h,z]
  }
  const cross=(s:number,i:number):Point=>{
    const t=-2.065+i*4.112/10,p=road.at(s,t)
    if(s>110){
      const end=road.at(114,t),a=joint(-1214.10,i/10),f=smooth((s-110)/4)
      p[0]+=f*(a[0]-end[0]);p[2]+=f*(a[2]-end[2])
      p[1]=data.height(p[0],p[2])
    }
    p[1]+=.096*(contacts?smooth((s-74)/4):1)
    return p
  }
  for(let k=148;k<228;k++){
    const a=k*.5,b=a+.5
    for(let i=0;i<10;i++)quad(cross(a,i),cross(a,i+1),cross(b,i+1),cross(b,i),false)
  }
  if(contacts)for(let k=0;k<90;k++){
    const a=mix(-1214.1,-1186.38,k/90),b=mix(-1214.1,-1186.38,(k+1)/90)
    for(let i=0;i<16;i++)quad(joint(a,i/16),joint(a,(i+1)/16),joint(b,(i+1)/16),joint(b,i/16),false)
  }
  const at=(i:number,j:number):Point=>{
    const v=j/16,t=2.038+4.982*v
    const c=97.37-.126*(t-2.038),r=1.174+3.246*(1-smooth(v/.29))
    const s=c+(i/10-1)*r,p=road.at(s,t)
    const top=road.at(s,2.037)[1]+.096
    p[1]=mix(top,-5.166,.44*v+.56*smooth(v))
    return p
  }
  for(let i=0;i<20;i++)for(let j=0;j<16;j++)
    quad(at(i,j),at(i,j+1),at(i+1,j+1),at(i+1,j),true)
  // Close the two exposed edges of the flared slab across the low
  // planting beds. The dry crossing itself stays level and unobstructed.
  if(!contacts){
    const below=([x,y,z]:Point):Point=>[x,y-.34,z]
    for(const i of [0,20])for(let j=0;j<16;j++){
      const a=at(i,j),b=at(i,j+1)
      if(i===0)quad(a,below(a),below(b),b,true)
      else quad(b,below(b),below(a),a,true)
    }
  }
}
export function northContacts(s:SurfaceData,place:Place){
  const {points}=northEdge(s)
  const foot:number[]=[],wall:number[]=[]
  const paving:number[]=[]
  northApron(s,(a,b,c,d)=>paving.push(...a,...b,...c,...a,...c,...d),true)
  // Follow the visible ramp out of the junction, tapering to its
  // original ground contact beyond the first two speed humps.
  const rise=(i:number,k:number):Point=>{
    const u=1.172+i*.32,[x,z]=xz(u,mix(left(u),right(u),k/11))
    const h=(.11+.021*smooth((u-1.172)/2.1))*smooth((15.572-u)/7.85)
    return [x,s.height(x,z)+h,z]
  }
  for(let i=0;i<45;i++)for(let k=0;k<11;k++){
    const a=rise(i,k),b=rise(i+1,k),c=rise(i+1,k+1),d=rise(i,k+1)
    paving.push(...a,...b,...c,...a,...c,...d)
  }
  place('huashan-north-concrete',paving,true)
  for(let a=74;a<129.46;a+=.5){
    const p=points(a),q=points(a+.5)
    foot.push(...p.deck(0),...q.deck(0),...q.deck(1),
              ...p.deck(0),...q.deck(1),...p.deck(1))
    if(p.wide>2.083||q.wide>2.083){
      // All four parked cars have their inner tyres at 1.50–1.52 m.
      // Match the existing 96 mm visible course under both axles and
      // taper back to the old support before reaching the travel line.
      const patch=(v:typeof p,u:number)=>{
        const t=smooth((u-95.5)/3)*smooth((123.5-u)/3)
        return [v.shoulder(1.075,-.096),v.shoulder(2.051-.652*t),v.shoulder(v.wide)]
      }
      const A=patch(p,a),B=patch(q,a+.5)
      for(let k=0;k<2;k++)foot.push(...A[k],...B[k],...B[k+1],...A[k],...B[k+1],...A[k+1])
    }
  }
  for(let a=wallStart;a<wallEnd-.001;a+=.6){
    const p=points(a),q=points(Math.min(a+.6,wallEnd))
    wall.push(...p.toe(-.35),...q.toe(-.35),...q.toe(q.h+1.4),
              ...p.toe(-.35),...q.toe(q.h+1.4),...p.toe(p.h+1.4))
  }
  place('huashan-north-walk',foot,true)
  place('huashan-north-stone',wall)
}
