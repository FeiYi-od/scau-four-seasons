// SPDX-License-Identifier: MIT
// Shared by the original GLB nodes, the added trim and the registered
// contact pages. Distances are in metres. Keep the eastern stairs, garage
// access and parcel-room entrance at their surveyed coordinates.
import type {ContactPage,SurfaceData} from './surface'
import type {Point} from './xiyuanWest'
import {wellFace} from './huashanWingStair'
import {eastSiteContact,nineToe} from './huashanEastGround'
type Place=(kind:string,p:number[],support?:boolean)=>void
const unit=(v:number)=>v<0?0:v>1?1:v
// The 10 and 11 classroom wings are a single GLB. Translate the entire
// footprint, all column bays and the matching contact faces rigidly.
// Only the open upper bridge spans the 929 mm difference between wings.
export const hallAxis=[
  {n:11,x:-1049.836,z:-339.991,w:11.397,run:49.215,k:.00473,dx:1.746,bays:13},
  {n:10,x:-1035.725,z:-313.201,w:12.182,run:47.186,k:.00422,dx:2.675,bays:12}
]
export function wingX(x:number,z:number){
  if(x< -1051.462||x> -985.42||z<=-343.606||z>=-296.56)return x
  const blend=unit((z+326.44)/11.42)
  return x+hallAxis[0].dx+(hallAxis[1].dx-hallAxis[0].dx)*blend
}
export function eastX(x:number,z:number){
  if(x< -1051.462||x> -984.61)return x
  if(z> -343.606&&z<=-325.32)return x+hallAxis[0].dx
  if(z> -317.68&&z< -298.28&&x> -1037.52)return x+hallAxis[1].dx
  if(x> -1033.384&&x<=-1016.1&&z> -284.52&&z< -267.22)return x+1.252*unit((-1018.68-x)/11.07)
  return x
}
export function eastZ(_x:number,z:number){return z}
// Original window centres were laid out independently on both sides of
// each wing. Keep the 5/4/3 rhythm of the ten and 9/4 of the eleven.
export function bayStation(n:number,south:boolean,i:number){
  if(n===10&&!south)return i<5?i*19.989/5:i<9?19.989+(i-5)*15.227/4:35.216+(i-9)*11.97/3
  if(n===11&&south)return i<9?i*33.966/9:33.966+(i-9)*15.249/4
  return n===11?i*49.215/13:i*47.186/12
}
export function hallPoint(h:typeof hallAxis[number],s:number,t:number,y:number):Point{
  // Use the end points of each long brick wall, including the subtle
  // transverse bearings at the junction with the centre bridge.
  const n=h.n===10?
    .078*unit(s/19.989)+.033*unit((s-19.989)/15.227)+.044*unit((s-35.216)/11.97):
    .233*s/h.run
  const b=h.n===11?.166*unit(s/33.966)+.178*unit((s-33.966)/15.249):.199*s/h.run
  return [h.x+h.dx+s+h.k*t,y,h.z+t-n-(b-n)*unit(t/h.w)]
}
export function hallLevel(n:number,level:number){
  return level===7?25.39:n===11&&level===0?2.135:2.67+level*3.15
}
export function hallGallery(h:typeof hallAxis[number],south:boolean,level:number,s:number,d:number,y:number):Point{
  const p=hallPoint(h,s,south?h.w+d:-d,y)
  // At X −1021 the north court's two original straight galleries end
  // exactly at Z −341.400. Take up the slight bearing over the next bay.
  if(!south&&h.n===11&&level<2)p[2]+=.233*s/h.run*unit((32.623-s)/3.787)
  return p
}
export function endSeven(x:number,z:number){
  if(x> -1059.31||x< -1091.02||z> -259.03||z< -279.43)return 0
  return unit((x+1091)/16.7)*unit((-259.03-z)/5.84)
}
// The first gallery soffit in F1364–67 is about 4.2 m above the
// survey datum. Register the south arcade, leaving the rear frontage,
// the street, the base slab and the roof survey at their own levels.
export function sevenLevel(x:number,z:number,y:number){
  if(x< -1091||x> -1059.31||z< -279.43||z> -267.7||y<2.14||y>23)return y
  const face=unit((x+1091)/5.4)*unit((-267.7-z)/4.9)
  return y-1.148*face*unit((y-2.14)/3.18)*unit((23-y)/14.1)
}
// Preserve all source identifiers. The high wing, screen walls and the
// lower returns are authored in different batches of the same parcel.
export function eastContact(row:ContactPage,p:Float32Array){
  if(row.x< -1120||row.x> -928||row.z< -384||row.z> -256)return
  const id=row.kind
  if(id==='hsreal-lower-paving'){
    for(let i=0;i<p.length;i+=3)p[i+1]=nineToe(p[i],p[i+1],p[i+2])
    return
  }
  const wall=id==='wall-ground'||id==='wall-walls'
  const low=id==='hsreal-1113-court-floor'||id==='hsreal-1113-court-wall'
  const lower=id==='hsreal-east-rail'
  const pair=id.endsWith('-614119150')
  const court=wall||low||lower||pair||id.endsWith('-614119148')
  const seven=wall||id.endsWith('-693341424')
  if(!court&&!seven)return
  for(let j=0;j<p.length;j+=9){
    if(wall&&wellFace(p,j))continue
    // Keep the parking boxes and the stair flight where they are. These
    // only share a page with the 11 gallery, never a triangle.
    if(lower){
      const cx=(p[j]+p[j+3]+p[j+6])/3,cz=(p[j+2]+p[j+5]+p[j+8])/3
      // The east landing is part of the other side's entrance group.
      if(cx> -1001||cx> -1012.4&&cz>=-327.45&&cz<=-313.89&&Math.max(p[j+1],p[j+4],p[j+7])>=5.88)continue
    }
    if(low&&Math.min(p[j+1],p[j+4],p[j+7])<1.40)continue
    // The original three cars stay in the parking court below the garden.
    if(lower&&p[j]>=-1040.59&&p[j]<=-1033.46&&p[j+2]>=-327.58&&p[j+2]<=-323.39)continue
    const lowPlinth=lower&&p[j]< -1035.15&&p[j]> -1035.64&&p[j+2]>=-314.4&&p[j+2]<=-300.61
    if(lower&&!lowPlinth&&Math.max(p[j+1],p[j+4],p[j+7])<3.7)continue
    for(let i=j;i<j+9;i+=3){
      const x=p[i],z=p[i+2]
      if(pair)p[i]=wingX(x,z)
      else if(court)p[i]=eastX(x,z)
      if(seven){
        const a=endSeven(x,z)
        if(a){p[i]=x-1.53*a;p[i+1]=sevenLevel(x,z,p[i+1]);p[i+2]=z+2.14*a}
      }
    }
  }
}
// 9, bicycle lane. The ends of this rank sit on the authored block paving
// outside the parcel-room queue. Keep each wheel pair on its local level.
export const cycleRow=Array.from({length:14},(_,i)=>[-1041.28+i*.658,-282.956-.024*i+.052*Math.sin(i*8)] as const)
export function cyclePose(g:SurfaceData,i:number){
  const [x,z]=cycleRow[i],angle=.29+.093*Math.sin(i*11)
  const cs=Math.cos(angle),sn=Math.sin(angle)
  const h=(d:number)=>{
    const a=x+sn*d,b=z+cs*d
    // The finished forecourt is attached after the original hulls.
    // On this survey the two tyres meet its crossfall independently.
    if(g.west?.court){
      const tile=g.levels(a,b).find(q=>q.id.startsWith('surface.xiyuan-parcel-parking.'))
      if(tile)return tile.y
    }
    return g.height(a,b)+.099
  }
  const a=h(-.51),b=h(.51)
  return (u:number,t:number,y:number):Point=>[x+cs*u+sn*t,(a+b)*.5+(b-a)*t/1.02+y,z-sn*u+cs*t]
}
export function sevenPoint(s:number,t:number,y:number):Point{
  const x=-1063.557-.98648*s+.187*t,z=-276.72+.16376*s+.98236*t
  const a=endSeven(x,z)
  return [x-1.53*a,sevenLevel(x,z,y),z+2.14*a]
}
// Wall toe in world space, followed by the local u,v station on the
// open undercroft. The original wall stopped several metres uphill.
export const sevenLine=[
  [-1061.447,-265.662,.06,9.35],[-1061.752,-275.312,.06,.4],
  [-1062.249,-277.18,.06,.03],[-1063.107,-278.882,.06,.03],
  [-1064.368,-280.287,.06,.03],[-1065.786,-281.228,.45,.03],
  [-1067.322,-281.576,2.35,.03],[-1071.224,-280.614,6.74,.03],
  // F1363–68. Recess the toe behind the two whitewashed trees and
  // the charging cabinets. The last return meets the end of the bank.
  [-1077.427,-275.43,12.77,.03],[-1081.91,-274.67,17.24,.03],
  [-1087.125,-275.45,20.8,.03]]
// F1363–68. The coping drops on the west return behind the lockers.
// Keep the corner facing the main street at its surveyed height.
export function sevenDrop(x:number){
  return .616*unit((-1067.322-x)/3.902)+.073*unit((-1081.91-x)/5.215)
}
export function eastExtras(g:SurfaceData,place:Place){
  eastSiteContact(g,place)
  const ledges:number[]=[],balustrades:number[]=[]
  for(const h of hallAxis)for(const south of h.n===11?[false,true]:[false]){
    for(let level=0;level<7;level++){
      const height=hallLevel(h.n,level)
      const start=Math.max(0,level-4)*4.85
      const end=h.run
      const d=south?(level===0?.416:1.859):h.n===10?2.015:1.409
      const pt=(s:number,t:number,y:number)=>hallGallery(h,south,level,s,t,y)
      const strip=(dst:number[],p:Point,q:Point,r:Point,s:Point)=>dst.push(...p,...q,...r,...p,...r,...s)
      const original=h.n===11&&!south&&level<2
      const a=original?28.836:!south&&level<=4?start+.846:start,b=end-.056
      // The first two north floors on eleven retain their original
      // contact page. Join to its exact lip rather than an extra bay.
      const mid=original?32.623:b
      strip(ledges,pt(a,d,height),pt(mid,d,height),pt(mid,.079,height),pt(a,.079,height))
      if(mid<b)strip(ledges,pt(mid,d,height),pt(b,d,height),pt(b,.079,height),pt(mid,.079,height))
      if(!south&&level<=4&&!original){
        const arc=(j:number,y:number)=>{
          const t=j<10?Math.PI*(1.5-j/20):Math.PI*(1-(j-10)/30),r=j<10?1.03:1.77
          return pt((j<10?.106:.846)+r*Math.cos(t),d-1.77+Math.sin(t)*r,y)
        }
        const inside=(j:number)=>j<11?pt(.166,d-2.8+j*.11,height):
          pt(.166+.68*(j-10)/15,d-1.7+.329*(j-10)/15,height)
        for(let j=0;j<25;j++){
          const u=arc(j,height),v=arc(j+1,height)
          strip(ledges,inside(j),u,v,inside(j+1))
          strip(balustrades,u,v,arc(j+1,height+1.028),arc(j,height+1.028))
        }
      }
      // The interior gallery meets the bridge on every level.
      const passage=!south&&h.n!==10?[]:[-1012.11-h.x,-1009.56-h.x]
      const doorA=-1012.48-h.x-h.dx,doorB=-1010.994-h.x-h.dx
      const spans=passage.length?[[a,doorA],[doorB,passage[0]],[passage[1],b]]:[[a,b]]
      for(const [u,v] of spans){
        if(v<=u)continue
        strip(balustrades,pt(u,d,height),pt(v,d,height),pt(v,d,height+1.01),pt(u,d,height+1.01))
      }
    }
  }
  for(const h of hallAxis)for(let i=0;i<3;i++){
    const edge=i*4.85,height=15.27+i*3.15
    const north=h.n===10?-2.015:-1.409,south=h.w+(h.n===10?1.341:1.859)
    const a=hallPoint(h,edge,north,height),b=hallPoint(h,edge,south,height)
    const c=hallPoint(h,edge,south,height+1.036),d=hallPoint(h,edge,north,height+1.036)
    balustrades.push(...a,...b,...c,...a,...c,...d)
  }
  place('huashan-east-halls-floor',ledges,true)
  // Slender palm present along the west verge in B027, B028 and B029.
  for(const [x,z,r] of [[-1034.195,-306.845,.062],[-1049.26,-331.65,.128]])for(let i=0;i<8;i++){
    const base=(j:number):Point=>[x+r*Math.cos(j*Math.PI/4),g.height(x,z)-.02,z+r*Math.sin(j*Math.PI/4)]
    const a=base(i),b=base(i+1)
    balustrades.push(...a,...b,b[0],2.21,b[2],...a,b[0],2.21,b[2],a[0],2.21,a[2])
  }

  place('huashan-east-halls-rail',balustrades)
  const ranks:number[]=[],garden:number[]=[]
  const wall=(dst:number[],a:Point,b:Point,h:number)=>{
    const c=[b[0],b[1]+h,b[2]],d=[a[0],a[1]+h,a[2]]
    dst.push(...a,...b,...c,...a,...c,...d)
  }
  for(let index=0;index<cycleRow.length;index++){
    const pt=cyclePose(g,index)
    const p:Point[]=[]
    for(const [u,t] of [[-.283,-.789],[.283,-.789],[.283,.751],[-.283,.751]])
      p.push(pt(u,t,-.05))
    for(let i=0;i<4;i++)wall(ranks,p[i],p[(i+1)%4],1.057)
  }
  place('huashan-east-scooters',ranks)
  // The stone return is outside both the carriageway and the original
  // veranda. Retain the accessible approach at the end of its short arm.
  const line=sevenLine
  const q=(i:number):Point=>[line[i][0],-2.154,line[i][1]]
  for(let i=1;i<line.length;i++){
    const a=q(i-1),b=q(i)
    const top=([x,,z]:Point):Point=>[x,2.156-sevenDrop(x),z]
    garden.push(...a,...b,...top(b),...a,...top(b),...top(a))
  }
  place('huashan-east-stone',garden)
}
