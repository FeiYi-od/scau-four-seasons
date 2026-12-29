// SPDX-License-Identifier: MIT
// Engineering, 05:42–06:34. Use the installed rotunda centre, the two
// gable planes and the skew of the farm wing as the three survey frames.
// Radii of the entrance bays, stair rise and eaves heights are estimates.
import type {Group,Mesh,BufferGeometry} from 'three'
import type {SurfaceData,ContactPage} from './surface'
import type {Point as P,WestGrade} from './xiyuanWest'
import type {Lot} from '../view/xiyuanWest'
import type {Place} from './huashanGate'
import type {ParkedCar} from './huashanParking'
import {roadFillets} from './hs2Pool'
import {engineeringFork,formerSole} from './hs2StreetGrade'

type Factory=(pivot:P,label:string)=>Lot|undefined
type Lettering=(m:Lot,text:string,at:(u:number,v:number)=>P,ink:number,vertical?:boolean)=>void
const rad=Math.PI/180, cx=-1280.46,cz=-146.32
const polar=(a:number,r:number,y:number):P=>[cx+r*Math.cos(a*rad),y,cz+r*Math.sin(a*rad)]
// Frontage fit from the column feet, sill bands and vertical name in
// f0690, f0693, f0696, f0699. Keep the survey centre and the low drum.
const surveyPolar=polar
const bayAngle=(a:number)=>-32.78+(a+25)*1.23
const fasciaScale=.9875
const limit=(k:number)=>Math.max(0,Math.min(1,k))
const mix=(a:number,b:number,k:number)=>a+(b-a)*k
const lift=(a:P,h:number):P=>[a[0],a[1]+h,a[2]]
const interpolate=(a:P,b:P,t:number):P=>[mix(a[0],b[0],t),mix(a[1],b[1],t),mix(a[2],b[2],t)]
const concrete=0xeeeae3,ivory=0xfffcf2,brick=0xba7868,bronze=0xcbb694
const steel=0xd6d4cb,shadow=0x544d47,glass=0x526268
const angle=(x:number,z:number)=>Math.atan2(z-cz,x-cx)/rad
// Inside edge of 693341415.0 sampled radially at the two bends. The
// asphalt and the lamps outside the inner kerb keep their road datums.
const edge=[30.65,29.36,28.24,27.39,26.92,26.62,26.44,26.52,25.89,25.42,25.15,25.01,25.03,25.21,25.18,24.79,24.55]
function curb(a:number){
  const t=limit((a+50)/80)*16,j=Math.min(15,Math.floor(t))
  return mix(edge[j],edge[j+1],t-j)
}
// The whitewashed tree beside the condenser is on the paved return.
// f0690/91 show a level walk continuing behind it along the north wall.
// The silver wagon stands parallel to the kerb in all five views.
// Feather its narrow bay into the same pavement as the other cars.
const bayDepth=(a:number)=>1.06*limit(Math.min((a+21)/4,(-a-3)/3))
function apronLimit(a:number){
  if(a>30)return 24.55-.06*ease((a-30)/3)+.56*ease((a-35)/12)
  if(a>=-42)return curb(a)+bayDepth(a)
  return mix(curb(-42),29.44,ease((-42-a)/12))-3.84*ease((-58-a)/19)
}
// f0711–f0729. The posts of the outer pergola follow a shallow arc,
// independent of the straight gallery and the set-back upper truss.
const stairNorth=-117.84,stairSouth=-87.36,upperNorth=-123.44,upperSouth=-95.86
const high=5.61,mid=3.86
// Six soffit bearings seen on the approach and on the reverse turn,
// f0710..13 / f0716..29. Keep the posts on the same curve as the rim.
const pergolaX=(z:number)=>-1302.115-.03929*(z+82.62)+.00391*(z+82.62)**2
const crestX=(z:number)=>pergolaX(z)+.76
// The lower flight meets a descending street. Its step noses remain
// horizontal as individual treads run out into the forecourt.
// f0711 at u=728,834 gives thirteen successive upper nosings and
// ten to eleven on the nearer lower section. The bottom of the lower
// flight runs out at the sloping court. All full risers are 136 mm.
const rise=.136,upperDepth=3.58,upperSteps=13
// f0712..23. The handrail turns at (-1281.75,4.67,-117.80).
// Keep the landing broad at the north end and retain the parking bay.
const lowerX=(z:number)=>Math.max(crestX(z)+1.46+upperDepth*(1-ease((z-upperSouth)/3.41)),
  -1297.22+11.98*limit((-z-96.48)/21.36)**1.42)+3.51*ease((-z-102)/15.84)
// Two more exposed courses at the south end of the lower flight.
const toeFall=2*rise/(stairSouth-stairNorth)
// Keep the verge beyond the north end at its original level.
const toeY=(z:number,fall=toeFall)=>2.50-(z<stairNorth?.044:fall)*(z-stairNorth)
const going=(z:number)=>.272+.076*ease((-z-106)/11)
const risers=(z:number,fall=toeFall)=>(mid-toeY(z,fall))/rise
const toeX=(z:number,fall=toeFall)=>lowerX(z)+risers(z,fall)*going(z)
const apronEdge=(z:number)=>z< -105.43?-1286.55-.935*(z+105.43):-1288.11+1.56*limit((-z-95)/10.43)
// The lower landing follows the paving down to the signed road.
function stairCourt(s:SurfaceData,x:number,z:number,fall=toeFall){
  const a=toeX(z,fall),c=apronEdge(z)
  return mix(toeY(z,fall),s.height(c,z)+.093,limit((x-a)/(c-a)))
}
const platform=3.66
const porchY=(a:number)=>platform-.315*limit((a-26.26)/9)
const arcadeX=(z:number)=>-1315.13+.02345*(z+37.15)
// Keep the existing trees beside the new treads and outside the spaces
// for cars. The trunk just north of the stair is visible in f0711/16.
export function tree(x:number,z:number):[number,number,number,number,number,number]|undefined{
  if(Math.abs(x+1297.6)<.03&&Math.abs(z+98.2)<.03)return [-1293.74,-79.24,3.42,8.41,1,-.04]
  if(Math.abs(x+1292.5)<.03&&Math.abs(z+90.8)<.03)return [-1292.92,-85.14,3.41,8.72,1,-.04]
  if(Math.abs(x+1294.4)<.03&&Math.abs(z+79.5)<.03)return [-1294.39,-74.09,3.84,9.71,0,-.04]
  if(Math.abs(x+1292.5)<.03&&Math.abs(z+110.4)<.03)return [-1275.44,-120.54,4.87,12.43,0,-.04]
  if(Math.abs(x+1309)<.03&&Math.abs(z+16.4)<.03||
     Math.abs(x+1308.19)<.03&&Math.abs(z+15.38)<.03)return [-1303.56,-16.62,5.38,13.67,2,-.04]
  if(Math.abs(x+1310.3)<.03&&Math.abs(z+4.1)<.03)return [-1305.62,-4.31,3.44,17.25,5,-.04]
  if(Math.abs(x+1243.4)<.03&&Math.abs(z+161)<.03)return [-1249.52,-154.78,8.81,13.52,0,-.04]
  if(Math.abs(x+1242.6)<.03&&Math.abs(z+153)<.03)return [-1248.43,-157.37,6.72,11.69,1,-.04]
  if(Math.abs(x+1243.2)<.03&&Math.abs(z+142.1)<.03)return [-1250.09,-147.67,7.34,13.67,0,-.04]
  // f0687 and f0694: the return tree only overlaps the end lights.
  if(Math.abs(x+1263)<.03&&Math.abs(z+168.2)<.03)return [-1263.14,-168.33,3.92,15.72,1,-.04]
}
export function paint(s:SurfaceData,heights:Map<number,number>){
  for(const [id,x,z,h] of [[8394,-1249.52,-154.78,1.26],[4322,-1248.43,-157.37,1.18],
    [11901,-1250.09,-147.67,1.13],[11903,-1263.14,-168.33,1.22],[11856,-1275.44,-120.54,1.09]]){
    if(Math.hypot(s.trees[id*6]-x,s.trees[id*6+2]-z)<.03)heights.set(id,h)
  }
}
// f0730–35. The whitewashed trunk is behind the warning plates.
// Its foot stays on the grass as the east branch opens to the south.
export function crowns(s:SurfaceData,trees:{p:P;radius:number;h:number;code:number;white:number}[]){
  const x=-1280.94,z=-77.99
  trees.push({p:[x,s.height(x,z)-.045,z],radius:3.87,h:9.82,code:0,white:.73})
  // f0741–54. White trunks on the descending bank frame the bridge.
  // The existing tree at (-1291.70,-55.10) stays on the near shoulder.
  // Depths under the overlapping crowns are estimates from trunk parallax.
  for(const [u,v,radius,h,white] of [
    [-1288.98,-55.12,3.86,10.74,.98],[-1294.13,-50.92,5.23,13.06,1.22],
    [-1298.97,-48.89,4.48,11.75,1.11],[-1301.32,-51.15,4.4,11.36,1.08],
    [-1304.92,-49.77,4.84,12.46,1.15],[-1306.75,-51.28,3.97,10.69,.97],
    [-1310.49,-50.87,4.57,11.29,1.13],[-1313.45,-49.87,3.94,10.18,.95]
  ])trees.push({p:[u,s.height(u,v)-.045,v],radius,h,code:0,white})
}
// 852603769.0 meets 693341415.0 at the engineering forecourt.
// f0666–0687: the right stripe and the centre dashes have nearly the
// same bearing on both sides of the junction. The old survey had two
// abrupt changes of direction at -1187.98 and -1202.92. Fit one tangent
// through the warnings and crossing, preserving the line at the teaching
// planter and the engineering car bays. The easing lengths leave room
// for both fixed lamp bases at the junction.
const ease=(x:number)=>{const t=limit(x);return t*t*(3-2*t)}
const eastJoin=-1174.213,westJoin=-1216,run=eastJoin-westJoin
const entryLength=9.5,exitLength=12
const eastSlope=-1.24/64.35,westSlope=14.32/53.99
const oldAxis=(x:number)=>x<=-1202.92?-180.59-(x+1202.92)*westSlope:
  x<=-1187.98?-182.96-(x+1187.98)*2.37/14.94:-182.96-(x+1187.98)*eastSlope
const eastZ=oldAxis(eastJoin),westZ=oldAxis(westJoin)
const tangent=(westZ-eastZ-.5*(entryLength*eastSlope+exitLength*westSlope))/
  (run-.5*(entryLength+exitLength))
export function approachZ(x:number){
  if(x>=eastJoin||x<=westJoin)return oldAxis(x)
  const s=eastJoin-x,t=x-westJoin
  if(s<entryLength)return eastZ+s*(eastSlope+.5*s*(tangent-eastSlope)/entryLength)
  if(t<exitLength)return westZ-t*(westSlope-.5*t*(westSlope-tangent)/exitLength)
  return eastZ+s*tangent+.5*entryLength*(eastSlope-tangent)
}
// Project original vertices only. The bank and side street blend back
// to the survey beyond the coping, before the first building wall.
export function approachShift(x:number,z:number){
  if(x>=eastJoin||x<=westJoin)return 0
  const axis=oldAxis(x)
  return (approachZ(x)-axis)*ease((7.5-Math.abs(z-axis))/2.74)
}
// At the teaching end the new walk already contains a raised edge.
// The exposed run from there to the engineering tree retains its lip.
export function bankLip(x:number,h:number){
  return Math.min(h-3.03,.22-.30*ease((x+1198.18)/.86))
}
const binX=-1202.87,binZ=oldAxis(binX)-4.04
export const binShift=approachShift(binX,binZ)
export const engArea=(x:number,z:number)=>x< -1204&&x> -1260&&z> -192&&z< -155
function roadWeight(x:number,z:number){
  const d=Math.abs(z-approachZ(x))
  const core=4.94+1.11*ease((-x-1204)/7)
  return ease((x+1260)/5.7)*ease((core+4.6-d)/4.6)
}
export function engFine(x:number,z:number,old:number){
  return Math.round(old*(1-roadWeight(x,z)))
}
// The asphalt observations flatten at f0679. The fixed thresholds still
// require a rise here. Round off the low point and spread the steepest
// two panels across the adjacent panels in the wearing course. The bed
// is stored in whole centimetres, while the paving retains millimetres.
const courseTrim=[0,4,8,8,1,-6,-4,-2,0]
function courseHeight(x:number){
  const u=limit((-1226-x)/16)*8,i=Math.min(7,Math.floor(u))
  const low=Math.max(0,1-Math.abs(x+1212))
  return .068*ease((-1207-x)/23)+.0044*low*low+.001*mix(courseTrim[i],courseTrim[i+1],u-i)
}
// Bed in centimetres every 2 m west of the common x=-1204 section.
// Subtract the growing wearing course once. Its surface reaches 1.84 m
// at f0679 and meets the existing 3.448 m island before the turn.
const approachBed=[200,194,189,185,183,186,191,196,203,210,218,226,
  235,245,256,268,280,291,302,313,323,332,338]
function roadDatum(x:number){
  const u=limit((-1204-x)/44)*22,i=Math.min(21,Math.floor(u))
  return .01*mix(approachBed[i],approachBed[i+1],u-i)
}
// The base, mast and luminaire belong to one rigid object. The iron
// base overlaps the original 2.89 m verge at the survey centre.
const lampRise=(s:SurfaceData)=>s.height(-1206.43,-174.87)-2.89
const stairLampRise=(s:SurfaceData)=>s.height(-1280.8,-96.42)-1.2234
const roadGap=(x:number)=>.003+.052*ease((-1205.68-x)/2.4)
const downhill=[
  [-1256.91,-166.27,2.30],[-1252.36,-152.97,2.30],[-1253.91,-137.91,2.30],
  [-1261.3,-126.72,2.30],[-1272.61,-117.31,2.30],[-1282.79,-106.1,2.30],
  [-1285.58,-95.01,2.30],[-1285.76,-81.55,2.30],[-1297.78,-60.34,2.30]
]
// Fit the shallow changes of bearing to both kerbs. The terminal
// section belongs to 871201138.0 and is normal to that road.
const centreSweep=roadFillets(downhill,[3.8,4.76,3.71,3.57,4.88,3.64,3.71])
// f0730–34: the east edge peels away from the 4.6 m lane after
// the lamp. The camera sees the far wall through a paved bellmouth.
// Keep the west edge, lamp base and both cross-street joins fixed.
function eastApron(x:number,z:number){
  if(z<=-98.32||z>=-74.43||x<=-1285.64)return x
  const side=limit((x+1285.64)/2.12)
  // Start widening the branch beyond the tree. Apply the same return
  // to the imported kerb, drive surface and contact triangles.
  const verge=1.32*limit((x+1285.64)/4.2)*ease((z+82.74)/3.57)*ease((-74.43-z)/3.28)
  // Keep the mouth at its full width through z=-86.88. The return
  // starts beyond the lamp and still ends at the same tree island.
  return x+6.42*side*ease((z+98.32)/9.12)*ease((-78.46-z)/8.42)-verge
}
function sweep(x:number,z:number):[number,number]{
  const [u,v]=centreSweep(x,z)
  return [eastApron(u,v),v]
}
const legs=downhill.slice(1).map(([x,z],i)=>{
  const dx=x-downhill[i][0],dz=z-downhill[i][1],l=Math.hypot(dx,dz)
  return {dx:dx/l,dz:dz/l,l}
})
const ends=downhill.map(([x,z,r],i)=>{
  const a=legs[Math.max(0,i-1)],b=legs[Math.min(i,legs.length-1)]
  const w=r/(1+a.dx*b.dx+a.dz*b.dz)
  return {x,z,u:i===8?.111978*r:w*(a.dz+b.dz),v:i===8?.993711*r:-w*(a.dx+b.dx)}
})
const driveZone=(x:number,z:number)=>x< -1204&&x>=-1302.6&&z> -184.22&&z< -57.98&&
  (z< -161.48&&x> -1260&&Math.abs(z-approachZ(x))<4.96||
    x> -1264&&x< -1253&&z> -177&&z< -164||
    x< -1247&&z> -168&&Math.abs(x+1253.52+.47*Math.max(0,z+142))<17)
export function pavement(s:SurfaceData,x:number,z:number){
  const frontage=x>cx&&x<cx+30&&z>cz-30&&z<cz+19
  if(!driveZone(x,z)&&!frontage&&engineeringFork(x,z)===undefined)return
  // SurfaceData coalesces support within 5 mm of bare earth. Keep the
  // short feather at the teaching-road join continuous through that band.
  if(x>=-1211&&Math.abs(z-approachZ(x))<=3.724)return s.height(x,z)+courseHeight(x)
  const hits=s.levels(x,z)
  const island=x>=-1257&&z>=-168&&z<=-145
  for(let i=hits.length-1;i>=0;i--){
    const {id,y}=hits[i]
    if(id.startsWith('surface.hs2-engineering-road')||
       x< -1297&&id.startsWith('surface.hs2-pool-drive-deck'))return y
    if(!id.startsWith('surface.hs2-engineering-deck'))continue
    // f0702–09. The rider passes the wagon on the sloping forecourt.
    // Follow the slab back to the lobby, even where the graded ground
    // is well below it. The raised island and door steps share its ID.
    if(frontage&&y<=platform+.001){
      const a=angle(x,z)
      if(a>=-77.01&&a<=46.01&&Math.hypot(x-cx,z-cz)<=apronLimit(a)+.24)return y
    }
    if(island&&Math.abs(y-s.height(x,z)-.069)<.032)return y
  }
}
// The original GLB contains the asphalt between the two junctions,
// but only edge paint at the ends of the route. Both use precisely
// the same station coordinates for their contact strip.
function roads(s:SurfaceData,lot:Factory,place?:Place,verge=false){
  const deck:number[]=[]
  const entry=lot([-1230,3,-172],'工程学院 · 林荫路口')
  const exit=lot([-1291,1,-71],'农业工程楼 · 下坡转弯')
  const ribbon=(m:Lot|undefined,n:number,section:(t:number,d:number)=>P,shade:number)=>{
    // The last 1.8 m lateral chord used to cut through the bank as
    // the approach meets the old grade. Sample both sides of that lip
    // in display and collision; keep the branches on their own profile.
    const offsets=section===approach?[-1,-.51,0,.51,.64,.77,.84,.91,.96,1]:[-1,-.51,0,.51,1]
    const row=(i:number)=>offsets.map(d=>section(i/n,d))
    let a=row(0)
    for(let i=1;i<=n;i++){
      const b=row(i)
      for(let j=1;j<b.length;j++){
        const l=a[j-1],r=b[j],u=b[j-1],v=a[j]
        const up=(u[2]-l[2])*(r[0]-l[0])>(u[0]-l[0])*(r[2]-l[2])
        const p=up?u:v,q=up?v:u
        if(m)m.quad(l,p,r,q,shade,107)
        else if(place)deck.push(...l,...p,...r,...l,...r,...q)
      }
      a=b
    }
  }
  const approach=(t:number,d:number):P=>{
    // Half-metre stations hit each break in the bed and the centre
    // of the rounded low point. The last 18 strips finish at the fork.
    const row=106*t,x=row<=88?-1204-.5*row:-1248-(row-88)*8.92/18
    const z=approachZ(x)+d*3.724
    return [x,s.height(x,z)+courseHeight(x),z]
  }
  ribbon(entry,106,approach,0x55585a)
  // The concrete gutter ends against the radial cut of the island
  // apron. Run it up to the apron over the last two metres instead
  // of leaving a 6 cm step immediately outside the asphalt.
  ribbon(entry,12,(t,d)=>{
    const x=-1242-4*t,z=approachZ(x)+3.724+.46*(d+1)
    const h=.061*ease(t*2)*ease((1-t)*4)*ease(1-d)
    return [x,s.height(x,z)+h,z]
  },0xa39f93)
  if(entry){
    // The coarse concrete skin is recessed to clear the asphalt.
    // Continue the narrow gutter out to the footway on the same bare
    // earth that supports it. Never extend the driving deck or lift the
    // gutter to the top of the wearing course at the fork.
    for(const side of [-1,1]){
      const gutter=(x:number,outer:boolean):P=>{
        const width=x>=-1204?(outer?3.84:3.50):(outer?4.74:3.69)
        const z=approachZ(x)+side*width
        return [x,s.height(x,z)-.012,z]
      }
      for(let x=-1173.5;x> -1246;x-=.5){
        const a=gutter(x,false),b=gutter(x-.5,false),c=gutter(x-.5,true),d=gutter(x,true)
        if(side>0)entry.quad(a,b,c,d,0xa39f93,104)
        else entry.quad(a,d,c,b,0xa39f93,104)
      }
    }
    // f0686..91. The yield triangle and the opposing straight arrow
    // have separate tips, on opposite sides of the longitudinal line.
    const mark=(x:number,z:number,u:number,v:number):P=>{
      const X=x-.96658*u+.25636*v,Z=z+.25636*u+.96658*v
      return [X,s.height(X,Z)+courseHeight(X)+.017,Z]
    }
    const y=(u:number,v:number)=>mark(-1244.33,-170.803,u,v)
    const arrow=(u:number,v:number)=>mark(-1245.043,-166.709,u,v)
    const paint=0xd7d6cc
    entry.quad(y(0,0),y(1.75,-.68),y(1.65,-.53),y(.29,0),paint,104)
    entry.quad(y(0,0),y(.29,0),y(1.65,.53),y(1.75,.68),paint,104)
    entry.quad(y(1.65,-.53),y(1.75,-.68),y(1.75,.68),y(1.65,.53),paint,104)
    entry.tri(arrow(0,0),arrow(1.27,-.338),arrow(1.27,.338),paint,104)
    entry.quad(arrow(1.27,-.102),arrow(3.58,-.102),arrow(3.58,.102),arrow(1.27,.102),paint,104)
  }
  // The same crown must run out on the other arm at each fork.
  // 693294861.0 already has a surfaced strip in the road GLB.
  // 865860591.0 and 693294864.0 have only the lower WSP roadbed.
  for(const [i,X,Z] of [[0,-1275.06,-213.98],[7,-1279.51,-66.65],[8,-1279.51,-66.65]]){
    const a=ends[i],l=Math.hypot(X-a.x,Z-a.z),dx=(X-a.x)/l,dz=(Z-a.z)/l
    if(!i&&!place)continue
    // The imported porch strip meets the lowered walk at No. 4.
    // Carry contact to the asphalt there, across the GLB page seam.
    const run=i?10:l-2.82
    ribbon(i?exit:undefined,i?18:Math.ceil(run/.56),(t,d)=>{
      const w=i?2.28+1.25*ease(t*2):2.25
      const u=i?-dz*w:mix(a.u,-dz*w,ease(t*3)),v=i?dx*w:mix(a.v,dx*w,ease(t*3))
      const z=a.z+run*t*dz+d*v,base=a.x+run*t*dx+d*u
      const x=i===7?eastApron(base,z):base
      const y=s.height(x,z)+(i?(.068-.003*ease(t*10)*ease((.45-t)/.17))*ease((1-t)*2):.068)
      return [x,y,z]
    },0x545759)
  }
  for(let j=0;j<legs.length;j++){
    if(!place&&j<6)continue
    const a=ends[j],b=ends[j+1],n=Math.ceil(legs[j].l/.594)
    const row=(t:number,d:number):P=>{
      const r=j===7?1-.13*ease(t*6)*ease((1-t)*4):1
      const [x,z]=sweep(mix(a.x+d*r*a.u,b.x+d*r*b.u,t),mix(a.z+d*r*a.v,b.z+d*r*b.v,t))
      return [x,s.height(x,z)+.068,z]
    }
    if(j===6&&exit){
      // The stock asphalt ends on a chord across the turnout. Its
      // inside corner misses the start of the next fan by 8 cm.
      // Back the gap with the last contact panel, just below the GLB.
      const back=(t:number,d:number)=>lift(row(t,d),-.003)
      const t=1-1/n
      exit.quad(back(t,0),back(1,0),back(1,.51),back(t,.51),0x545759,107)
    }
    if(place||j===7)ribbon(j===7?exit:undefined,n,row,0x545759)
    if(j===7){
      // f0744: the right-hand kerb rolls into the farm road. The
      // outside front wheel cuts inside the polygonal survey corner.
      const k=Math.ceil(n*.56)
      const turn=(t:number,d:number):P=>{
        const [X,,Z]=row((k+t*(n-k))/n,-1)
        const offset=(.023+4.47*t*t)*(1+d)/2
        const x=X-offset,z=Z+offset*7.39/65.58
        return [x,s.height(x,z)+.068,z]
      }
      ribbon(exit,n-k,turn,0x545759)
      // F0743–46. The skew end chords left two slits inside the
      // 4 m lane. Follow the existing edge and its widening fan,
      // then run the opposite edge into the lower cross-road apron.
      if(verge){
        const {dx,dz}=legs[j]
        for(const side of [-1,1]){
          const edge=(i:number)=>side<0&&i>k?turn((i-k)/(n-k),1):row(i/n,side)
          const lip=(p:P):P=>{
            const [X,,Z]=p,t=(X-a.x)*dx+(Z-a.z)*dz
            const gap=1.86-side*((X-a.x)*dz-(Z-a.z)*dx)
            if(gap<=0||t<3)return p
            const x=X+side*gap*dz,z=Z-side*gap*dx
            const drop=side>0?.027*ease((t-15.7)/1.45):0
            return [x,s.height(x,z)+.068-drop,z]
          }
          const patch=(p:P,q:P,r:P)=>{
            const u=side>0?q:r,v=side>0?r:q
            if(exit)exit.tri(p,u,v,0x545759,107)
            else if(place)deck.push(...p,...u,...v)
          }
          // Clip both edges to the existing 3.53 m half-width
          // of the incoming cross-road strip at 693294864.0.
          const rim=(p:P)=>3.53+((p[0]-b.x)*6.31+(p[2]-b.z)*18.27)/Math.hypot(6.31,18.27)
          const stop=(p:P,q:P)=>interpolate(p,q,rim(p)/(rim(p)-rim(q)))
          let p=edge(0),q=lip(p)
          for(let i=1;i<=n;i++){
            let u=edge(i),v=lip(u)
            const end=side>0&&rim(u)>=0
            if(end)v=u=stop(p,u)
            else if(side>0&&rim(v)>=0)v=stop(q,v)
            if(u!==v)patch(p,u,v)
            if(p!==q)patch(p,v,q)
            if(end)break
            p=u;q=v
          }
        }
      }
      if(exit){
        // f0739–44. Trace the outer paint along the widening shoulder,
        // then break it before the through lane. Keep it off the grass.
        const paint=0xd7d6cc
        const point=(x:number,z:number):P=>[x,s.height(x,z)+.086,z]
        const line=(i:number,d:number)=>{
          const [x,,z]=i<=k?row(i/n,-1):turn((i-k)/(n-k),1)
          return point(x+d*.88,z+d*.475)
        }
        for(let i=4;i<Math.floor(n*.78);i++)
          exit.quad(line(i,.17),line(i+1,.17),line(i+1,.28),line(i,.28),paint,104)
        // Elbow, arrowhead and transverse bar measured separately so the
        // arrow points into the farm road and stops short of its edge.
        const arrow=(u:number,v:number)=>point(-1290.694-.276*u-.961*v,-71.276+.961*u-.276*v)
        exit.quad(arrow(-1.155,.076),arrow(.076,.076),arrow(.076,-.076),arrow(-1.155,-.076),paint,104)
        exit.quad(arrow(-.076,.36),arrow(.076,.36),arrow(.076,.076),arrow(-.076,.076),paint,104)
        exit.tri(arrow(.24,.36),arrow(-.24,.36),arrow(0,.606),paint,104)
        exit.quad(arrow(1.48,1.45),arrow(1.59,1.45),arrow(1.59,-.35),arrow(1.48,-.35),paint,104)
      }
    }
  }
  // f0710–16. Beyond the round hall the apron narrows into the
  // shoulder before the whitewashed tree. Start on the actual end
  // chord of the slab and run out beneath the existing asphalt.
  const endRadius=apronLimit(46)+.12
  const outer=apron(s,46,endRadius),inner=apron(s,46,19.2)
  const {dx,dz,l}=legs[3],reach=l-2.4
  const returnEdge=(t:number,d:number):P=>{
    const width=.03+2.4*(1-t*t)
    const p=interpolate(outer,inner,.5*(1-d)*width/(endRadius-19.2))
    const x=p[0]+reach*t*dx+.16*t*t*dz,z=p[2]+reach*t*dz-.16*t*t*dx
    const h=mix(p[1]-s.height(p[0],p[2]),.064,ease(t*2.7))
    return [x,s.height(x,z)+h,z]
  }
  ribbon(entry,24,returnEdge,0x56595b)
  if(entry)for(let j=0;j<24;j++){
    const a=returnEdge(j/24,-1),b=returnEdge((j+1)/24,-1)
    entry.quad(a,b,lift(b,-.42),lift(a,-.42),0x817d79,104)
  }
  if(deck.length)place?.('hs2-engineering-road',deck,true)
}
// The entrance stays nearly level beyond the first landing. W06G
// shows the steeper descent beside the inscription stone. Carry it
// down both arms of the fork before meeting Huaihe West Road.
const descent=[
  [-118,0,0],[-114,.09,.034],[-108,.427,.059],[-100,.901,.058],
  [-94,1.222,.046],[-90,1.362,.024],[-88,1.39,0],[-84,1.304,-.043],
  [-80,1.058,-.069],[-76,.78,-.066],[-72,.52,-.062],[-68,.27,-.055],
  [-64,.075,-.032],[-60,0,0]
]
function dropOffset(v:number){
  if(v<=-118||v>=-60)return 0
  let i=1
  while(i<descent.length-1&&descent[i][0]<v)i++
  const [a,h,m]=descent[i-1],[b,k,n]=descent[i]
  const t=(v-a)/(b-a)
  return mix(h,k,ease(t))+(b-a)*t*(1-t)*(m*(1-t)-n*t)
}
function descentLift(x:number,z:number){
  if(z<=-118||z>=-60||x<=-1300||x>=-1256)return 0
  // Leave the west wing footings and the final turning bay in place.
  const left=-1294+.82*Math.max(0,-z-100)+4*ease((z+74)/6)
  const right=-1275+.47*Math.max(0,-z-104)-4*ease((z+82)/14)
  const w=ease((x-left+6)/6)*ease((right+10-x)/10)
  if(!w)return 0
  // On the slant approach and on both arms the kerbs reach each
  // section at different Z. Measure the run along the lane.
  const offset=x+1282.79+Math.min(.905*(z+106.1),.247*(z+106.1))
  const lead=(.194+.32*ease((-z-103)/5))*ease((z+118)/6)*ease((-z-93)/5)
  const across=x+1285.76
  const bend=Math.sqrt(across*across+2.25)-1.5
  const split=.47*bend-.049*across
  const v=z-lead*Math.max(-5,Math.min(5,offset))+split*ease((z+87)/10)
  const street=-60.34-6.31*limit((x+1297.78)/18.27)-.06766*Math.max(0,x+1279.51)
  const tail=dropOffset(street+split)*ease((z+90)/17)
  return w*Math.max(0,dropOffset(v)-tail)
}
export function grade(x:number,z:number,old:number){
  old+=descentLift(x,z)
  if(engArea(x,z))old=mix(old,roadDatum(x),roadWeight(x,z))
  // The survey surface climbed almost to the balustrade and buried
  // the long return flight. Keep both the terrace and road at grade.
  if(x> -1322&&x< -1303&&z> -38.21&&z<11.85){
    const u=x-arcadeX(z)
    const w=limit(Math.min((u+6.34)/3.36,(10.07-u)/3.68,
      (z+38.21)/9.13,(11.85-z)/6.02))
    old=mix(old,Math.min(old,-3.73),w)
  }
  // A planted shoulder curves up to the eastern side of the farm
  // entrance. Fade out before both the signed road and old balustrade.
  if(x> -1328&&x< -1318&&z> -52.37&&z< -34.4){
    const w=limit(Math.min((x+1328)/3.3,(-1318-x)/5.4,(z+52.37)/1.85,(-34.4-z)/3.05))
    old=mix(old,1.41,w)
  }
  if(x> -1358&&x< -1322&&z> -52.6&&z< -36){
    const edge=-52.95-.112687*(x+1363.36)+2.315
    const w=limit(Math.min((x+1358)/1.75,(-1322-x)/2,(z-edge-2.23)/1.25,(-36-z)/2))
    return mix(old,Math.min(old,1.394),w)
  }
  if(x< -1310||x> -1253||z< -179||z> -85)return old
  if(z< -128){
    const a=angle(x,z)
    if(a>=-88&&a<=56){
      const r=Math.hypot(x-cx,z-cz)
      // Extend the cut under the last triangular terrain cell of the
      // return. Its inner corner is inside the drum at r=16.16, a=49.7.
      const end=52+4*limit((21-r)/2)*limit((r-12)/2)
      const w=limit(Math.min((r-10.76)/2.2,(apronLimit(a)+3.16-r)/2.36,
        (a+88)/7,(end-a)/6,(-128-z)/1.9))
      // The far shoulder used to rise above the first row of panes.
      // Feather into the existing north branch beyond the white trunk.
      const north=ease((-a-42)/8)
      const trim=limit((curb(a)-2.43-r)/.96)
      const bed=mix(Math.min(old,porchY(a)-.42),3.365,north)
      return mix(old,bed,w*mix(trim,1,north))
    }
  }
  // Keep the terrain below the treads. Trim the old bank only
  // underneath the two runs and the paved recess beside the rotunda.
  return x> -1308&&z>=-128&&z<=-85.1?stairBed(x,z,old,toeFall):old
}
function stairBed(x:number,z:number,old:number,fall:number){
  const toe=toeX(z,fall),lower=toeY(z,fall)
  const shoulder=limit(Math.min((z+128)/3.4,(stairSouth+2.18-z)/1.85,
    (x-crestX(z)+3.8)/3.34,(apronEdge(Math.max(stairNorth,z))-x)/1.64))
  const cut=toe-4.21*limit((stairNorth+2.81-z)/2.52)
  const bed=Math.min(mid-.16,lower-.314+.382*Math.max(0,cut-x))
  return mix(old,Math.min(old,bed),shoulder)
}

// One unnamed generic EAB occupied the actual forecourt marker. Restrict
// the replacement to that little footprint, including its projecting cap.
const inMarker=(x:number,z:number)=>x> -1344.6&&x< -1332.69&&z> -50.34&&z< -44.21
export function wsp(p:Int16Array,ink:Uint8Array|Float32Array,x:number,y:number,z:number,step:number,material:number){
  const radius=32768*step
  // The little condenser grille survived replacement of the generic
  // 27.70 m roof. Lower its whole assembly onto the actual 20.66 m slab.
  if(material===0&&x+radius>-1286&&x-radius< -1283&&z+radius> -161&&z-radius< -159&&y+radius>27.6){
    const grille=(j:number)=>Math.abs(x+p[j]*step+1284.5)<1.12&&Math.abs(z+p[j+2]*step+160.2)<.72&&
      Math.abs(y+p[j+1]*step-28.21)<.551
    const dy=Math.round(7.04/step)
    for(let i=0;i<p.length;i+=9)if(grille(i)&&grille(i+3)&&grille(i+6))
      for(const j of [i+1,i+4,i+7])p[j]=Math.max(-32768,p[j]-dy)
  }
  // f0754. Only the eight top strips of the old equipment cabinet
  // survived above the open terrace. Match its already folded carcass.
  if(material===0&&x+radius> -1323&&x-radius< -1321&&z+radius> -14&&z-radius< -12&&y+radius>15.5){
    const grille=(j:number)=>Math.abs(x+p[j]*step+1321.70)<.515&&Math.abs(z+p[j+2]*step+13.1)<.796&&
      Math.abs(y+p[j+1]*step-15.57)<.043
    for(let i=0;i<p.length;i+=9)if(grille(i)&&grille(i+3)&&grille(i+6)){
      p.copyWithin(i+3,i,i+3);p.copyWithin(i+6,i,i+3)
    }
  }
  if(material>1||x+radius< -1345||x-radius> -1332||z+radius< -51||z-radius> -44)return
  for(let i=0;i<p.length;i+=9){
    const k=i/9*12
    if(ink[k+3]===4)continue
    if(!inMarker(x+step*p[i],z+step*p[i+2])||!inMarker(x+step*p[i+3],z+step*p[i+5])||
      !inMarker(x+step*p[i+6],z+step*p[i+8]))continue
    // Collapse just these faces. Retain page and primitive identities.
    p.copyWithin(i+3,i,i+3);p.copyWithin(i+6,i,i+3)
  }
}
const edited=new WeakSet<BufferGeometry>()
// Move the old envelope behind the replacement bays. The inner court,
// service entrance and south wall remain at the original coordinates.
function recess(x:number,y:number,z:number):P|undefined{
  const a=angle(x,z),r=Math.hypot(x-cx,z-cz)
  const w=limit(Math.min((a+104)/12,(54-a)/13))
  if(w===0||r<12)return
  const door=limit(Math.min((a+42)/8,(33-a)/6))
  const s=limit((r-12)/10.72)
  return polar(a,r-w*s*(5.19+2.2*door),y-w*Math.max(0,y-18.6))
}
const farmY=(y:number)=>y+3.99*limit((y-.33)/4.8)
// Only the south block has the short upper storey and the recessed
// end wall. f0711..13 and f0728..29 constrain its two corners, the two
// projecting balconies and the tall post. Keep every floor horizontal.
const southX=(x:number,z:number)=>x-.302*Math.max(0,x+1321.1)*ease((z+94.4)/10.7)
const southY=(y:number)=>y-.71*limit((y-9.13)/14.67)-1.42*limit((y-23.8)/3.75)
  -.51*Math.max(0,y-27.55)
export function meshes(root:Group,west?:WestGrade){
  root.traverse(node=>{
    const o=node as Mesh
    if(!o.isMesh)return
    if(o.name==='hsengineering-693341416-0'&&!edited.has(o.geometry)){
      // The shallow hood belongs to the side entrance. The north end
      // went through the corner of the stair tower in f0728.
      const g=o.geometry,p=g.getAttribute('position')
      if(p.count!==37727||g.index?.count!==56589)return
      for(let k=16324;k<16348;k++)if(p.getZ(k)<-91.12)p.setZ(k,-91.07)
      // The first 13,938 faces form a complete, disconnected wing.
      // Window frames, air conditioners and their brackets move together.
      for(let k=0;k<27876;k++){
        const z=p.getZ(k)
        p.setXYZ(k,southX(p.getX(k),z),southY(p.getY(k)),z)
      }
      p.needsUpdate=true
      g.computeBoundingBox();g.computeBoundingSphere()
      edited.add(g)
      return
    }
    if(o.name==='hsengineering-lamp-0'&&!edited.has(o.geometry)){
      const g=o.geometry,p=g.getAttribute('position'),n=g.getAttribute('normal'),ink=g.getAttribute('color')
      if(p.count!==2160)return
      if(west){
        const dy=lampRise(west.surface)
        for(let i=1440;i<1800;i++)p.setY(i,p.getY(i)+dy)
      }
      // The lamp is opposite the open stair (f0711), with its head
      // pointing back into the road. Keep its signed contact owner.
      const rise=west?stairLampRise(west.surface):0
      for(let i=1080;i<1440;i++){
        p.setXYZ(i,-1280.8-(p.getX(i)+1286.88),p.getY(i)-.396+rise,-96.42-(p.getZ(i)+103.48))
        if(n)n.setXYZ(i,-n.getX(i),n.getY(i),-n.getZ(i))
        if(ink&&ink.getX(i)<.3)ink.setXYZ(i,.53,.54,.52)
      }
      p.needsUpdate=true
      if(n)n.needsUpdate=true
      if(ink)ink.needsUpdate=true
      g.computeBoundingBox();g.computeBoundingSphere();edited.add(g)
      return
    }
    if(o.name==='hsengineering-road_mesh-0'&&!edited.has(o.geometry)){
      const g=o.geometry,p=g.getAttribute('position'),ink=g.getAttribute('color')
      if(!ink||p.count!==6426)return
      for(let i=0;i<p.count;i++){
        const x=p.getX(i),z=p.getZ(i),r=Math.round(ink.getX(i)*255)
        if(west&&x< -1204&&x> -1256.89&&Math.abs(z-approachZ(x))<3.68&&(r===177||r===217)){
          const y=west.surface.height(x,z)+courseHeight(x)
          // The old southern edge ran straight across the turning mouth.
          const buried=x< -1247.35&&z>approachZ(x)+2
          p.setY(i,y+(buried?-.08:.012))
          continue
        }
        if(west&&x< -1254.52&&x> -1264&&z< -165.46&&z> -177&&
           (r===32||r===48||r===106||r===172||r===177)){
          const t=-(x+1256.91)*.35555-(z+166.27)*.93464
          if(t>0&&t<10.07){
            const y=west.surface.height(x,z)+.068
            const skirt=r===48||r===106&&p.getY(i)<y-.41
            p.setY(i,y+(r===32?0:skirt?-.75:r===106?.037:.012))
            if(r===32)ink.setXYZ(i,.084,.092,.103)
            continue
          }
        }
        // f0743–47. Remove the nine disconnected zebra bars opposite
        // the bridge, and the old straight stroke under the curved line.
        // Both runs are confined to the 6426-vertex survey mesh above.
        if(west&&r===177&&(i>=5385&&i<5529||i>=6296&&i<6346)){
          p.setY(i,west.surface.height(x,z)-.24)
          continue
        }
        if(x< -1298.08||x> -1248||z< -172||z> -58)continue
        if(west&&driveZone(x,z)&&z> -168.3){
          // The old zebra ran over both fork arms. f0735–42 show
          // unbroken asphalt here and the thin longitudinal stripe.
          if(r===177&&z> -79.3&&z< -75&&x> -1291.35&&x< -1279.35){
            p.setY(i,west.surface.height(x,z)-.24)
            continue
          }
          const [u,v]=sweep(x,z)
          const y=west.surface.height(u,v)+.068
          const inside=x> -1255.6&&z< -156.78&&(z< -162.1||Math.hypot(x+1246,z+159.4)<8.82)
          if(r===32)p.setXYZ(i,u,y-(z< -162.6?.019:0),v)
          if(r===106||r===48||r===172){
            // Classify the stock kerb against its own datum. A raised
            // road can sit higher than the original top and reveal.
            const skirt=r===48||p.getY(i)<y-descentLift(u,v)-.41
            // f0702 and f0710 show an unbroken paved bay at the
            // passenger side. Keep the opposite kerb at full height.
            const bay=r===106&&v> -159&&v< -121&&Math.hypot(u-cx,v-cz)<28.2
            p.setXYZ(i,u,y+(skirt?-.75:inside?-.084:bay?-.009:r===106?.037:.015),v)
          }
          if((r===177||r===217)&&z> -84.5&&z< -59.3){
            // The two older stripes continue through the taper and
            // beyond it on the unraised 7.2 m cross road.
            const h=pavement(west.surface,u,v)??west.surface.height(u,v)
            // F0740. Four bars cross the long WSP asphalt faces at
            // the near edge of the island. Those faces crest up to
            // 18.5 mm above the contact grid after the descent.
            const zebra=r===177&&i>=5609&&i<5673
            p.setXYZ(i,u,h+(zebra?.0205:.011),v)
          }
        }
        if(r===32)ink.setXYZ(i,.084,.092,.103)
      }
      p.needsUpdate=true;ink.needsUpdate=true;g.computeBoundingBox();g.computeBoundingSphere();edited.add(g)
      return
    }
    const wing=o.name==='hsfarm-865860587-0',rotunda=o.name==='hsengineering-693341416-1'
    if(!wing&&!rotunda)return
    const g=o.geometry,idx=g.index
    if(!idx||edited.has(g)||idx.count!==3*(wing?16305:18863))return
    const p=g.getAttribute('position'),ink=g.getAttribute('color'),seen=new Uint8Array(p.count)
    // Both roof hips, including the little ridge finials, move as one.
    // The rear hall and the plinth are different primitives in this GLB.
    for(let i=3*(wing?8926:10049);i<3*(wing?15794:18863);i++){
      const k=idx.getX(i)
      if(seen[k])continue
      seen[k]=1
      const x=p.getX(k),y=p.getY(k),z=p.getZ(k)
      if(wing){
        const face=Math.floor(i/3)
        if(face>=9658&&face<9874){
          // The old six pillars and their brackets follow the actual
          // five window openings. Retain the shaped stone pedestals.
          const bay=Math.floor((face-9658)/36)
          const du=(2.5-bay)*3.14-(bay<3?3-bay:2-bay)*3.48+.015
          const Y=y<1?1.52+(y-.29)*.823:y<5.12?7.98+(y-3.51)*.75:farmY(y)
          p.setXYZ(k,x+du*.999726,Y,z-du*.02341)
        }else p.setY(k,farmY(y))
        // Preserve the tile profile and the original alternation between
        // the green glazed pans, dark overlaps and the vermilion rafters.
        if(ink&&y>5.29){
          const r=Math.round(ink.getX(k)*255),v=Math.round(ink.getY(k)*255)
          if(r===34&&v===55)ink.setXYZ(k,.104,.22,.193)
          if(r===13&&v===28)ink.setXYZ(k,.047,.113,.098)
          if(r===9&&v===19)ink.setXYZ(k,.032,.073,.067)
          if(r===44&&v===17)ink.setXYZ(k,.368,.069,.046)
        }
      }
      else{
        const q=recess(x,y,z)
        if(q)p.setXYZ(k,...q)
      }
    }
    // This 900-face group alone is the closed ground-storey infill and
    // enclosed high bridge. Retain both long wings and their roof plant.
    if(rotunda)g.setIndex([...idx.array.slice(0,8969*3),...idx.array.slice(9869*3)])
    if(wing){
      // The original east plinth contains one 90 m wall. Keep its
      // southern end, bringing the five painted recesses behind piers.
      for(let j=6*3;j<8*3;j++){
        const i=idx.getX(j)
        if(p.getZ(i)<-36)p.setXYZ(i,arcadeX(3.88),p.getY(i),3.88)
      }
      for(let face=1920;face<=1976;face+=14)for(let j=face*3;j<(face+2)*3;j++){
        const i=idx.getX(j)
        if(seen[i])continue
        seen[i]=1
        p.setX(i,p.getX(i)-2.77)
      }
      if(ink)ink.needsUpdate=true
    }
    p.needsUpdate=true;g.computeBoundingBox();g.computeBoundingSphere()
    edited.add(g)
  })
}
export function contact(row:ContactPage,p:Float32Array,west?:WestGrade){
  if(west&&row.key==='surface.hsreal-lamp.-38.-6'){
    const dy=lampRise(west.surface)
    let changed=false
    for(let i=0;i<p.length;i+=3){
      if(Math.hypot(p[i]+1206.43,p[i+2]+174.87)>.32)continue
      p[i+1]+=dy
      changed=true
    }
    return changed
  }
  if(west&&(row.key==='surface.wall-streets.-38.-6'||row.key==='surface.wall-streets.-37.-6')){
    // Match the bin on the north walk and the original coping.
    for(let i=0;i<p.length;i+=3){
      const x=p[i],z=p[i+2],d=oldAxis(x)-z
      if(x< -1203.23||x> -1175.68||d<3.79||d>4.52||p[i+1]>4.1)continue
      const bin=x<=-1202.51&&d<4.29
      if(!bin&&d<4.27)continue
      const v=z+(bin?binShift:approachShift(x,z))
      p[i+2]=v
      if(bin)p[i+1]+=west.surface.height(binX,binZ+binShift)+.038-2.974
      else p[i+1]=west.surface.height(x,v)+bankLip(x,p[i+1])
    }
  }
  if(row.key==='surface.wall-streets.-39.-6'||row.key==='surface.wall-streets.-38.-6'){
    // Match only the two ruled, vertical road skirts in f3acedfbd25e5231.
    // Other faces on these two pages include tree trunks and street lamps.
    const selected:number[]=[],tops=new Map<number,number>()
    const key=(i:number)=>Math.round(100*p[i])*100000+Math.round(100*p[i+2])
    const edge=(i:number)=>Math.abs(p[i+2]-oldAxis(p[i]))
    const side=(i:number)=>p[i]< -1204&&p[i]> -1255&&
      (Math.abs(edge(i)-3.724)<.024||Math.abs(edge(i)-4.754)<.024)
    for(let i=0;i<p.length;i+=9){
      if(!side(i)||!side(i+3)||!side(i+6))continue
      for(const j of [i,i+3,i+6]){
        selected.push(j)
        tops.set(key(j),Math.max(tops.get(key(j))??-Infinity,p[j+1]))
      }
    }
    for(const i of selected){
      const x=p[i],top=roadDatum(x)+(edge(i)>4?courseHeight(x)-.085:-roadGap(x))
      p[i+1]=top+p[i+1]-tops.get(key(i))!
      p[i+2]+=approachShift(x,p[i+2])
    }
    return selected.length>0
  }
  if(row.x< -1408||row.x> -1248||row.z< -192||row.z>0)return false
  if(row.key==='surface.hsreal-lamp.-41.-4'){
    const rise=west?stairLampRise(west.surface):0
    let moved=false
    for(let j=0;j<p.length;j+=3){
      const x=p[j]+1286.88,z=p[j+2]+103.48
      if(Math.abs(x)>.17||Math.abs(z)>.17)continue
      p.set([-1280.8-x,p[j+1]-.396+rise,-96.42-z],j)
      moved=true
    }
    return moved
  }
  const k=row.kind,wall=k==='wall-ground'||k==='wall-walls'
  if(k==='hsreal-roof-693341416'||k==='hsreal-rim-693341416'){
    // Only the south wing (the first 13,938 GLB faces) was shortened
    // and lowered. Apply the identical transform to its slab and rim.
    // The north wing starts beyond the open gallery and stays surveyed.
    let touched=false
    for(let i=0;i<p.length;i+=9){
      const z=(p[i+2]+p[i+5]+p[i+8])/3
      if(z< -121)continue
      if(z> -103){
        for(const j of [i,i+3,i+6]){
          p[j]=southX(p[j],p[j+2])
          p[j+1]=southY(p[j+1])
        }
      }else{
        // gallery() replaces the enclosed bridge with an open truss.
        // Its deck has its own contacts at 23.38. The four old cap
        // strips now follow the two side beams and end cross-members,
        // leaving clear space over that deck between the beams.
        for(const j of [i,i+3,i+6]){
          const x=p[j],y=p[j+1],south=p[j+2]> -112
          if(y<27.7){
            const west=x< -1309.27
            p[j]=(west?-1310.35:-1305.79)+(x<(west?-1311.40:-1307.14)?-.06:.06)
            p[j+1]=26.35+.059
            p[j+2]=south?-101.1:-122.72
          }else{
            p[j]=x< -1309.27?-1310.29:-1305.85
            p[j+1]=26.35+.033
            p[j+2]=-122.72+(y>27.85?11*1.801:0)+(south?.043:-.043)
          }
        }
      }
      touched=true
    }
    return touched
  }
  const roof=k==='hsreal-roof-865860587'||k==='hsreal-rim-865860587'
  const marker=k.endsWith('ea496a3f-e445-4b4a-8e63-d412e0318465')
  const entry=k==='architecture-entry-8-693341416'||k==='architecture-entry-3-693341416'
  if(!wall&&!marker&&!roof&&!entry&&k!=='hsreal-steps'&&k!=='hsreal-terrace-wall')return false
  let changed=false
  for(let i=0;i<p.length;i+=9){
    const x=(p[i]+p[i+3]+p[i+6])/3,z=(p[i+2]+p[i+5]+p[i+8])/3
    if((k==='wall-ground'||k==='hsreal-terrace-wall')&&Math.abs(x+1314)<1.2&&
      Math.min(p[i+2],p[i+5],p[i+8])< -37&&Math.max(p[i+2],p[i+5],p[i+8])>6.1){
      for(const j of [i,i+3,i+6])if(p[j+2]< -37){p[j]=arcadeX(3.88);p[j+2]=3.88}
      changed=true
      continue
    }
    if(row.z> -32)continue
    if(roof){
      if(z< -12.02){
        for(let j=i+1;j<i+9;j+=3)p[j]=farmY(p[j])
        changed=true
      }
      continue
    }
    const front=x> -1358.1&&x< -1314.3&&z> -37.54&&z< -30.9
    const passage=x> -1316&&x< -1298.6&&z> -122.31&&z< -101.78
    // A single old diagonal ran four metres into the new breezeway.
    // Replace the long wall and its cornice with the two gable returns
    // in gallery(), keeping the short wall panels on both sides.
    const diagonal=x> -1304&&x< -1301.7&&Math.min(p[i+2],p[i+5],p[i+8])< -105.5&&
      Math.max(p[i+2],p[i+5],p[i+8])> -71.6
    const arc=wall&&x> -1287&&x< -1256&&z> -170.5&&z< -129&&angle(x,z)>-97&&angle(x,z)<36
    if(marker||entry||wall&&(inMarker(x,z)||passage||diagonal||arc)||front&&(wall||k==='hsreal-steps')){
      // Preserve the page's face addresses. A vertical foundation below
      // the bed cannot become a second navigable floor in levels().
      p.set([x-.05,-5,z,x+.05,-5,z,x,-5.12,z],i)
      changed=true
    }else if(wall&&x> -1361&&x< -1301.6&&z> -103.4&&z< -66.6){
      for(const j of [i,i+3,i+6]){
        p[j]=southX(p[j],p[j+2])
        p[j+1]=southY(p[j+1])
      }
      changed=true
    }
  }
  return changed
}

class LotSurfaces {
  constructor(readonly m:Lot|undefined,readonly deck:number[],readonly walls:number[]){
    if(m)m.finishKind=105
  }
  quad(a:P,b:P,c:P,d:P,color:number,kind=106,contact?:'deck'|'wall'){
    this.m?.quad(a,b,c,d,color,kind)
    if(contact&&!this.m){
      const faces=contact==='deck'?this.deck:this.walls
      faces.push(...a,...b,...c,...a,...c,...d)
    }
  }
  floor(a:P,b:P,c:P,d:P,col:number,kind=107){this.quad(a,b,c,d,col,kind,'deck')}
  wall(a:P,b:P,h:number,col:number,kind=105){this.quad(a,b,lift(b,h),lift(a,h),col,kind,'wall')}
  post(a:P,h:number,w:number,col:number){
    this.m?.box(lift(a,h*.5),w,h,w,col)
    if(this.m)return
    for(const sign of [-1,1]){
      const u=a[0]+w*.5*sign,v=a[2]+w*.5*sign
      this.wall([u,a[1],v],[u,a[1],v-w*sign],h,col)
      this.wall([u,a[1],v],[u-w*sign,a[1],v],h,col)
    }
  }
}
function apron(s:SurfaceData,a:number,r:number){
  const out=apronLimit(a),k=limit((r-19.2)/(out-19.2))
  const [x,,z]=polar(a,out+.1,0)
  return polar(a,r,mix(porchY(a),s.height(x,z)+.069,k))
}
// At the turn off Yangzijiang Road the two kerbs follow concentric
// radii. The low dark boulder is on the inside, behind the pavement.
function island(s:SurfaceData,b:LotSurfaces){
  const m=b.m
  const p=(a:number,r:number,h:number):P=>{
    const x=-1246+r*Math.cos(a*rad),z=-159.4+r*Math.sin(a*rad)
    // The island apron laps over the carriageway beside the yield
    // triangle. Bury its outer fan there, keeping the painted ring
    // above it and the raised kerb at its original height.
    if(r>=4.52&&h>=.073&&h<=.089){
      const weight=ease((5.68-(z-approachZ(x)))/1.45)
      h=mix(h,courseHeight(x)+(h>.08?.011:-.007),weight)
    }
    return [x,s.height(x,z)+h,z]
  }
  // The road-facing white stripe triangulates at radius 4.76 m in
  // f0687..92. Sweep the entire visible bend and cap both tangencies.
  const curbInner=2.43,curbOuter=4.52
  for(let j=-6;j<32;j++){
    const a=161+3.9*j,u=a+3.9
    const ring=(inner:number,outer:number,h:number,H:number,col:number,kind=104)=>{
      b.floor(p(a,inner,h),p(u,inner,h),p(u,outer,H),p(a,outer,H),col,kind)
    }
    const curb=(r:number,h:number,col:number)=>{
      const l=p(a,r,h),q=p(u,r,h)
      b.quad(l,q,lift(q,-.56),lift(l,-.56),col,104)
      b.quad(p(u,r-.144,h),p(a,r-.144,h),p(a,r-.144,h-.46),p(u,r-.144,h-.46),col,104)
      ring(r-.144,r,h,h,j%4?0xc9c6bb:0xbebbae)
    }
    const dark=j%3===0
    ring(curbInner,3.22,.245,.237,dark?0xb6afa4:0xbdb6ac)
    ring(3.22,4.376,.237,.229,j%4===0?0xc2bbaa:0xbeb9ae)
    curb(curbOuter,.229,0x918f87)
    curb(curbInner,.364,0xa7a395)
    ring(1.87,2.286,.26,.33,0x778254,4)
    const hub=p(0,0,.259),left=p(a,1.87,.26),right=p(u,1.87,.26)
    if(m)m.tri(hub,right,left,0x748255,4)
    else b.deck.push(...hub,...right,...left)
    if(j===-6||j===31){
      const f=j===-6?a:u
      let prev=hub
      for(const [r,h] of [[1.87,.26],[2.286,.33],[2.286,.364],[2.43,.364],[2.43,.245],
        [3.22,.237],[4.376,.229],[4.52,.229],[4.52,.078],[6.31,.074]]){
        const q=p(f,r,h)
        if(prev[0]!==q[0])b.quad(prev,q,lift(q,-.68),lift(prev,-.68),0x8e8779,104)
        prev=q
      }
    }
    // A narrow strip of asphalt joins the old straight kerb tangencies.
    // Keep the through lanes, crown and the original longitudinal line.
    ring(curbOuter,6.31,.078,.074,0x55585a,107)
    // The edge overlaps both asphalt ribbons on the wagon side.
    // Let the fan meet the 68 mm course before it ends, so a wheel
    // crossing its diagonal edge never drops off a second 5 mm lip.
    const extension=(t:number)=>{
      const r=6.324+2.8*ease((t-154)/29)*ease((271-t)/36)+1.16*ease((t-236)/29)
      const q=p(t,r,.073)
      q[1]-=.0065*ease((t-154)/8)*ease((202-t)/9)
      return q
    }
    b.floor(p(a,6.31,.074),p(u,6.31,.074),extension(u),extension(a),0x55585a,107)
    if(m){
      // Close both the visible outside rim and its transverse returns
      // against the older, lower WSP asphalt. Keep the drive faces intact.
      const skirt=(l:P,r:P)=>m.quad(l,r,lift(r,-.62),lift(l,-.62),0x535557,107)
      skirt(extension(a),extension(u))
      if(j===31)skirt(p(u,6.31,.074),extension(u))
      if(j===-6)skirt(extension(a),p(a,6.31,.074))
      const line=(a:number,r:number)=>interpolate(p(a,curbOuter,.089),p(a,6.31,.085),(r-curbOuter)/1.79)
      m.quad(line(a,4.687),line(u,4.687),line(u,4.784),line(a,4.784),0xe5e3d9,104)
      if(j%2!==0)m.beam(p(a,2.44,.248),p(a,4.375,.233),.011,.008,0x837e76)
    }
  }
  // Finish the back of the stone bed, retaining its grass through the
  // unexposed sector. No open slice behind the kerbstones at f0690.
  for(let i=0;i<24;i++){
    const a=285.8+i*8.825,u=a+8.825,h=p(0,0,.259),l=p(a,1.87,.26),r=p(u,1.87,.26)
    if(m)m.tri(h,r,l,0x748255,4)
    else b.deck.push(...h,...r,...l)
    b.quad(l,r,lift(r,-.61),lift(l,-.61),0x77785d,4)
  }
  // The grass by the far white trunk is below the signed root level.
  // Taper from the actual seating level into that grass, clear of the lane.
  if(m){
    const x=-1249.52,z=-154.78,h=s.height(x,z)
    const pt=(i:number,r:number,y:number):P=>[x+Math.cos(i*Math.PI/9)*r,y,z+Math.sin(i*Math.PI/9)*r]
    for(let i=0;i<18;i++){
      const a=pt(i,.49,h+.015),c=pt(i+1,.49,h+.015)
      m.tri([x,h+.018,z],c,a,0x81875d,4)
      m.quad(a,c,pt(i+1,1.49,h-.59),pt(i,1.49,h-.59),0x848b5f,4)
    }
  }
  const X=-1246.34,Z=-159.97,Y=s.height(X,Z)+.28
  const sections=[[-.44,.81],[-.03,.98],[.64,1],[1.43,.94],[1.99,.79],[2.22,.54]]
  const point=(k:number,j:number):P=>{
    const a=Math.PI*j/9,[y,r]=sections[k],u=1.545*r*Math.cos(a),v=.903*r*Math.sin(a)
    return [X+.965*u+.263*v,Y+y+.113*Math.cos(a*3+k*.56),Z-.263*u+.965*v]
  }
  for(let j=0;j<18;j++){
    for(let k=0;k<sections.length-1;k++){
      const col=[0x67605c,0x635c5a,0x69615c,0x6b6460,0x635f5e][(j+k*3)%5]
      b.quad(point(k,j),point(k,j+1),point(k+1,j+1),point(k+1,j),col,105,'wall')
    }
    const t:P=[X+.11,Y+2.317,Z+.015],l=point(5,j),q=point(5,j+1)
    if(m)m.tri(l,q,t,0x746c64)
    else b.deck.push(...l,...q,...t)
  }
}
// The coarse WSP verge also has longer fans than the heightfield.
// Keep their shared tips underneath the forecourt even at distant LOD.
export function drape(s:SurfaceData,p:Int16Array,ink:Uint8Array,ox:number,oy:number,oz:number,q:number,band=0){
  const span=32768*q
  if(ox+span> -1260&&ox-span< -1204&&oz+span> -192&&oz-span< -155){
    for(let i=0,j=0;i<p.length;i+=3,j+=4){
      const x=ox+q*p[i],z=oz+q*p[i+2]
      if(!engArea(x,z))continue
      const d=Math.abs(z-approachZ(x))
      if(d>5.21)continue
      const c=ink[j]*65536+ink[j+1]*256+ink[j+2],kind=ink[j+3]
      const h=oy+q*p[i+1],y=s.height(x,z),survey=s.west?.survey.height(x,z)??y
      // The old shoulder is a separate layer from the asphalt and is
      // not draped by WestGrade. Its vertical skirt shares the kerb.
      let value:number
      if(c===0xa39f93&&kind===0){
        value=y+courseHeight(x)-(band&&h<survey-.11?.308:.085)
      }else if(c===0x747775&&kind===5){
        // WestGrade applies the terrain correction AFTER this hook.
        // Two triangles of f3acedfbd25e5231/11 straddle X=-1204.
        // Leave their shared end at the same datum as the teaching road.
        value=survey-(band&&h<survey-.12?.32:roadGap(x))
      }else if(kind===4&&d<4.41){
        value=Math.min(h,survey-.082)
      }else continue
      const to=Math.round((value-oy)/q)
      if(to>=-32768&&to<32768)p[i+1]=to
    }
  }
  if(ox+span< -1283||ox-span> -1251||oz+span< -179||oz-span> -126)return
  const isNorth=(i:number,j:number)=>{
    const x=ox+q*p[i],z=oz+q*p[i+2]
    if(x< -1283||x> -1251||z< -179||z> -126)return false
    const rgb=ink[j]*65536+ink[j+1]*256+ink[j+2]
    if(rgb!==0xaeaa99&&rgb!==0x8d867a)return false
    const a=angle(x,z),r=Math.hypot(x-cx,z-cz)
    return a< -43&&a> -89&&r<31.2&&r>14
  }
  for(let t=0,u=0;t<p.length;t+=9,u+=12){
    const allNorth=isNorth(t,u)&&isNorth(t+3,u+4)&&isNorth(t+6,u+8)
    for(let v=0;v<3;v++){
      const i=t+v*3,j=u+v*4
      const x=ox+q*p[i],z=oz+q*p[i+2]
      if(x< -1283||x> -1251||z< -179||z> -126)continue
      const rgb=ink[j]*65536+ink[j+1]*256+ink[j+2]
      if(ink[j+3]!==4&&rgb!==0xaeaa99&&rgb!==0xb5ad99&&rgb!==0x797b77&&rgb!==0x8d867a)continue
      if(allNorth){
        ink[j]=0x7b;ink[j+1]=0x79;ink[j+2]=0x74
      }
      const a=angle(x,z),r=Math.hypot(x-cx,z-cz)
      if(r<14||a< -83||a>49.5||r>apronLimit(a)+.65)continue
      // The recoloured paving is outside the automatic terrain pass.
      // The still-native ground receives its height delta after this hook.
      const delta=rgb===0x8d867a||allNorth&&ink[j+3]!==4?0:s.west?.delta(x,z)??0
      const top=Math.min(s.height(x,z)-.04,apron(s,a,r)[1]-.113)
      const cap=Math.round((top-delta-oy)/q)
      if(cap>=-32768&&cap<p[i+1])p[i+1]=cap
    }
  }
}
function roundHall(s:SurfaceData,b:LotSurfaces,write?:Lettering){
  const m=b.m
  const polar=(a:number,r:number,y:number):P=>a>30?surveyPolar(a,r,y):
    surveyPolar(bayAngle(a),r+.30,platform+(y-platform)*fasciaScale)
  const course=(a:number)=>a===-33?bayAngle(-25):a===26?bayAngle(23):a
  for(let j=-77;j<46;j++){
    const a=course(j),u=course(j+1)
    const point=(t:number,r:number)=>apron(s,t,r)
    const l=point(a,apronLimit(a)+.12),r=point(u,apronLimit(u)+.12)
    const p=point(a,19.2),q=point(u,19.2)
    if(a>=-21&&a< -3){
      // The outer strip of dark pavement continues under the wagon.
      const i=point(a,22.98),k=point(u,22.98)
      b.floor(p,q,k,i,0x888582,107)
      b.floor(i,k,r,l,0x56595b,107)
      if(m)m.beam(lift(i,.009),lift(k,.009),.077,.014,0xe5dfcf)
    }else b.floor(p,q,r,l,0x817d79,107)
    // The inside road fillets pull away from the radial paving by up
    // to 6 cm. Back those two slits with asphalt, just under the road
    // at the far edge. Keep both surveyed outlines in place.
    if(j===-36||j===-35||j>=15&&j<19){
      const under=(t:number):P=>{
        const [x,,z]=surveyPolar(t,apronLimit(t)+.22,0)
        return [x,s.height(x,z)+.064,z]
      }
      b.floor(l,r,under(u),under(a),0x56595b,107)
    }
    const inner=j< -33?18.82:j<26?17.57:15.89
    b.floor(point(a,inner),point(u,inner),q,p,0x817e76,107)
    if(a===-77||a===45){
      const f=a===45?u:a,x=point(f,inner),y=point(f,apronLimit(f))
      b.quad(x,y,lift(y,-.85),lift(x,-.85),shadow)
    }
    if(a< -42){
      b.quad(l,r,lift(r,-.91),lift(l,-.91),0x938c7a)
      m?.beam(lift(l,.009),lift(r,.009),.095,.025,0x9f998f)
      if(m){
        const verge=(f:number):P=>{
          const [x,,z]=surveyPolar(f,apronLimit(f)+2.26,0)
          return [x,s.height(x,z)-.084,z]
        }
        m.quad(lift(l,-.092),lift(r,-.092),verge(u),verge(a),0x807e77,107)
      }
    }
  }
  // Eight structural bays. Four full-depth columns stand clear of the
  // curved lobby glazing. Keep the gallery soffits level around the bend.
  const face=(a:number,u:number,r:number,y:number,h:number,col:number,k=105)=>{
    m?.quad(polar(a,r,y),polar(u,r,y),polar(u,r,h),polar(a,r,h),col,k)
  }
  const beam=(a:number,u:number,r:number,y:number,w:number,h:number,col:number)=>
    m?.beam(polar(a,r,y),polar(u,r,y),w,h,col)
  const R=18.93
  // f0692–99. The name panel ends a full metre before the first
  // freestanding pier. The door leaves and the vent lights follow a
  // separate grid from the column centres and the upper office bays.
  const reveal=-27.56
  const lights=[reveal,-23.02,-19.24,-15.47,-12.38,-9.28,-6.19,-3.09,-.07,3.21,6.36,9.51]
  const lobby=15.86
  b.wall(polar(reveal,15.83,3.19),polar(-25,15.83,3.19),5.77,brick,106)
  b.wall(polar(reveal,15.83,3.19),polar(reveal,18.59,3.19),5.77,brick,106)
  // The narrow stone plinth closes the exposed end of the existing
  // landing. It stops short of the clear passage behind pier one.
  b.wall(polar(reveal,17.58,3.32),polar(-25,17.58,3.32),(4.125-3.32)*fasciaScale,0x8e7c6a)
  b.wall(polar(-25,17.58,3.32),polar(-25,16.18,3.32),(4.125-3.32)*fasciaScale,0x8e7c6a)
  if(m){
    m.quad(polar(reveal,15.83,4.125),polar(-25,15.83,4.125),
      polar(-25,17.58,4.125),polar(reveal,17.58,4.125),0xaba395,104)
    m.pipe(polar(reveal+.082,18.409,6.533),polar(reveal+.418,18.409,6.622),.034,steel,6)
    m.beam(polar(reveal+.41,18.409,6.632),polar(reveal+.783,18.438,6.573),.102,.089,0x786e5e)
    const frame=0xa58b69
    for(let i=0;i<lights.length-1;i++){
      const a=lights[i],u=lights[i+1],t=a+.068,v=u-.068
      const top=i<4?6.85:6.92
      const pane=(y:number,h:number,r:number,ink:number)=>face(t,v,lobby+r,y,h,ink)
      // Warm bronze clerestory, narrow horizontal bars above the
      // opening transoms and a continuous red soffit behind the piers.
      face(a,u,lobby,4.105,8.92,0xe1d3bb)
      pane(7.73,8.61,.008,[0xe4d7c4,0xcdb697,0xdecbb1,0xf3e5d5][i%4])
      for(let n=0;n<5;n++)beam(a,u,lobby+.035,7.73+n*.216,.036,.024,frame)
      beam(a,u,lobby+.044,8.762,.176,.32,0x804537)
      m.pipe(polar(a,lobby+.04,4.111),polar(a,lobby+.04,8.61),.034,bronze,5)
      for(const h of [4.183,top,7.733])beam(a,u,lobby+.056,h,.061,.071,frame)
      const open=i===7||i===8
      const r=lobby+(open?.208:.051)
      m.quad(polar(t,r,top+.037),polar(v,r,top+.037),polar(v,lobby+.04,7.7),
        polar(t,lobby+.04,7.7),open?0xb59779:i<4?0xd5baaa:0xf3dec7)
      for(const f of [t,v])
        m.pipe(polar(f,r+.012,top+.037),polar(f,lobby+.047,7.712),.023,frame,5)
      beam(t,v,r+.017,top+.037,.04,.05,bronze)
      // f0696–99. The narrow clerestory catches the pale soffit,
      // while the two hinged lights show a dark gap below the sash.
      if(open)beam(t,v,lobby+.073,top+.012,.235,.021,0x604f40)
      else face(t+.083,v-.09,r+.006,7.603,7.684,0xe7d6c4)
      if(i<4){
        // Paired doors flank the central stile. Tree and sky reflections
        // break at each stile but continue through both narrow transoms.
        pane(4.205,6.073,.008,[0x908775,0x655e4d,0xc8ab8a,0x9c9074][i])
        pane(6.08,top-.044,.014,i===1?0xd1b6a0:0xded1be)
        face(t+.18,t+.583,lobby+.024,4.26,top-.043,i===1?0x352f25:0xf2e6d1)
        face(t+.724,v-.463,lobby+.024,6.164,6.388,0xb29d88)
        face(v-.731,v-.091,lobby+.024,4.265,6.051,i===1?0xe7dfc6:0x8a8873)
        for(const y of [6.065,6.46,7.291])beam(a,u,lobby+.081,y,.058,.053,bronze)
        for(const edge of [t+.075,v-.075]){
          m.pipe(polar(edge,lobby+.067,4.207),polar(edge,lobby+.067,6.061),.018,bronze,5)
        }
        beam(t,v,lobby+.065,4.255,.053,.101,0x756951)
        if(i===1||i===2){
          const pull=i===1?v-.225:t+.225
          for(const y of [4.887,5.68])
            m.pipe(polar(pull,lobby+.07,y),polar(pull,lobby+.17,y),.021,frame,5)
          m.pipe(polar(pull,lobby+.17,4.887),polar(pull,lobby+.17,5.68),.026,bronze,6)
        }
        if(i===1)face(t+.13,t+1.02,lobby+.044,5.21,5.78,0x416557)
        if(i===2){
          // The upright notice board is visible behind the left glass.
          face(t+.82,v-.828,lobby+.036,4.213,5.72,0x543b31)
          face(t+.895,v-.91,lobby+.047,4.267,5.682,0xd7b89d)
          face(t+.929,v-.946,lobby+.055,5.365,5.581,0x3d5759)
          for(let k=0;k<8;k++)face(t+.953,v-.964,lobby+.057,4.391+k*.119,4.429+k*.119,0x927562)
        }
      }else{
        // A printed campus skyline spans seven lites. Keep the metal
        // kick rail and clear strip under it visible in the flank view.
        const j=i-4,roof=[5.48,5.39,5.34,5.145,5.135,5.41,5.39][j]
        pane(4.204,4.72,.011,j%2?0x7f7061:0x9e9182)
        pane(4.72,top-.04,.011,[0xc9b8a2,0xd8c5ab,0xe1cbb7,0xdbc8b2][j%4])
        pane(4.72,5.665,.02,0xb2a47a)
        // Pale hill silhouettes in the film behind the brick-red print.
        const ridge=[5.76,5.86,6.01,6.08,6.19,6.106,6.21,6.106]
        const hill=(f:number,h:number)=>polar(mix(t,v,f),lobby+.028,h)
        const peak=.5*(ridge[j]+ridge[j+1])+(j%2?.035:-.028)
        m.quad(hill(0,5.586),hill(.5,5.586),hill(.5,peak),hill(0,ridge[j]),0xb9b496)
        m.quad(hill(.5,5.586),hill(1,5.586),hill(1,ridge[j+1]),hill(.5,peak),0xb9b496)
        pane(4.729,roof,.034,j===2||j===6?0x914546:0x963f41)
        pane(roof,roof+.059,.041,0x50765b)
        beam(a,u,lobby+.058,4.714,.046,.034,steel)
        beam(a,u,lobby+.067,4.177,.154,.087,0x985947)
        for(let n=0;n<5;n++)for(let k=0;k<3;k++){
          const l=t+.219+n*.532,y=4.783+k*(roof-4.765)/3
          face(l,l+.209,lobby+.05,y,y+(roof-4.772)*.19,0xe3b799)
        }
        if(j===1||j===2||j===4)
          m.tri(polar(t,lobby+.047,roof+.046),polar(v,lobby+.047,roof+.046),
            polar((t+v)/2,lobby+.047,roof+.186),0x426854)
        if(j>=2&&j<=4)for(let k=0;k<4;k++)for(let n=0;n<6;n++){
          const x=t+.092+n*.461,y=6.775-k*.096
          face(x,x+.292,lobby+.04,y-.053,y,0x96714b)
        }
      }
    }
    // Past the last glass bay the wall turns into the recessed red
    // service alcove, behind the fourth pier and out of the stair run.
    for(let j=0;j<5;j++){
      const a=9.51+j*2.698,u=a+2.698
      face(a,u,lobby,4.07,8.946,0xaf6657,106)
      if(j<2){
        face(a,u,lobby+.027,4.16,7.822,0x756451)
        face(a+.16,u-.158,lobby+.044,4.383,6.825,0xb8ac96)
        for(let k=0;k<6;k++)beam(a,u,lobby+.054,6.867+k*.185,.062,.039,steel)
        m.pipe(polar(a,lobby+.05,4.14),polar(a,lobby+.05,7.829),.039,ivory,5)
      }
    }
  }
  for(let j=1;j<9;j++){
    const a=-85+j*12,u=a+12,door=j>=5
    const radius=door?15.83:18.59
    // f0690/94/97: five lights above each pair of red spandrels and
    // sidelights. Their mullions run independently of the four doors.
    if(m)for(const start of [12.73,16.06])for(let k=0;k<5;k++){
      const t=a+2.4*k,v=t+2.4,id=5*(j-1)+k,upper=start>14
      // Looking across the curved facade: wine curtain, pale blinds,
      // sheer drapes then the dark, open office behind the central pier.
      const wine=!upper&&id===14
      const blind=id>=15&&id<=18
      const sheer=id===19||id===20||upper&&(id===13||id===14)
      const shade=wine?0x744d5b:blind?0xe6e6e4:sheer?0xbec7c7:
        id>=21&&id<=23?0x293035:[0x465255,0x525c59,0x646964,0x4d5555][id%4]
      face(t,v,18.91,start,start+2.84,shade)
      if(blind){
        // The white blinds hang behind the outer five-row glazing.
        for(let n=1;n<28;n++){
          const y=start+.099*n
          face(t+.06,v-.06,18.934,y,y+.012,0xc5c5bf)
        }
      }else if(wine||sheer){
        for(let n=0;n<4;n++){
          const f=t+.09+.56*n
          face(f,f+.23,18.923,start+.05,start+2.74,wine?0x976f81:0xe9eeed)
          face(f+.25,f+.35,18.925,start+.05,start+2.74,wine?0x603848:0x9da8ac)
        }
      }else{
        const sky=blind?0xf9f9f7:id>=21&&id<=23?0x414749:0x788581
        face(t,v,18.925,start+(upper?1.65:1.1),start+2.19,sky)
        face(t,v,18.925,start+.05,start+.57,blind?0xc7c8c6:0x384441)
        if(!upper&&id>=21&&id<=23)
          for(const h of [.26,.43])face(t,v,18.942,start+h,start+h+.027,steel)
      }
      m.pipe(polar(t,18.966,start),polar(t,18.966,start+2.84),.042,ivory,4)
      for(const h of [.05,.57,1.1,1.65,2.19,2.74])beam(t,v,18.969,start+h,.064,.055,ivory)
      // Projecting top-hung lights, identifiable again around the bend.
      if(upper?id===13:id===12||id===22){
        const lo=start+1.1,hi=start+1.65
        m.quad(polar(t,19.19,lo),polar(v,19.19,lo),polar(v,18.98,hi),polar(t,18.98,hi),0x263236)
        beam(t,v,19.2,lo,.07,.064,ivory)
        for(const f of [t,v])m.pipe(polar(f,19.2,lo),polar(f,18.98,hi),.026,ivory,4)
      }
    }
    for(let k=0;k<4;k++){
      const t=a+k*3,v=t+3
      const stop=j===4&&k===3?reveal:v
      b.wall(polar(t,radius,3.19),polar(stop,radius,3.19),5.77,door?0xdbcebc:brick,door?105:106)
      if(!m)continue
      for(const [y,h] of [[8.92,.57],[12.11,.62],[15.49,.57],[18.88,.72]]){
        m.quad(polar(t,R+.18,y),polar(v,R+.18,y),polar(v,15.18,y),polar(t,15.18,y),0xece6db)
        face(t,v,R+.18,y,y+h,ivory)
        beam(t,v,R+.21,y+.065,.078,.06,0xc1bbb0)
        beam(t,v,R+.24,y+h-.053,.1,.074,concrete)
        // The two lower white bands are faced with narrow vertical
        // mosaic tiles. Follow each chord precisely at grazing angles.
        if(y<13){
          const joint=(d:number,f:number)=>interpolate(polar(t,R+.188,y+h*f),polar(v,R+.188,y+h*f),d)
          for(let j=0;j<20;j++){
            const d=j/20
            m.quad(joint(d,.12),joint(d+.006,.12),joint(d+.006,.91),joint(d,.91),0xa29c90)
          }
          for(const f of [.25,.5,.75])
            face(t,v,R+.191,y+h*f,y+h*f+.008,0xb9b4a9)
        }
      }
      m.quad(polar(t,R+.18,19.6),polar(v,R+.18,19.6),polar(v,14.35,19.6),polar(t,14.35,19.6),0xafa698)
      const deep=k===0||k===3
      face(t,v,deep?18.61:18.81,9.49,12.11,deep?glass:[0xb37463,0xb77869,0xb77365][j%3],deep?105:106)
      if(deep){
        for(const y of [9.69,10.07,10.37,11.99])beam(t,v,18.66,y,.065,.05,steel)
        for(const f of [t+.26,v-.26])m.pipe(polar(f,18.65,9.51),polar(f,18.65,12.08),.023,ivory,4)
        // The two halves catch different parts of the reflected trees and sky.
        face(t+.29,t+1.47,18.628,10.4,11.96,k===0?0xbdc4c4:0x394346)
        face(t+1.55,v-.29,18.628,10.4,11.96,k===0?0x657371:0x9da5a4)
        // Each narrow light beside a white pier is a pair of sashes.
        // The closely spaced lower rails stop below the opening lights.
        const mid=t+1.5
        m.pipe(polar(mid,18.685,10.37),polar(mid,18.685,12.03),.024,ivory,4)
        for(const y of [9.82,9.95,10.2])beam(t+.28,v-.28,18.684,y,.033,.022,steel)
        if(k===0)beam(t,t+.66,18.75,10.79,.22,2.59,ivory)
        if(k===3)beam(v-.66,v,18.75,10.79,.22,2.59,ivory)
        const l=k===0?v-.64:t,beg=k===0?v:t+.64
        face(l,beg,18.81,9.49,12.11,brick,106)
        const edge=k===0?l:beg
        m.quad(polar(edge,18.61,9.49),polar(edge,18.81,9.49),polar(edge,18.81,12.11),
          polar(edge,18.61,12.11),0x864f45,106)
      }
      if(j<4){
        face(t,v,18.68,4.69,7.95,[0x686f68,0x80877a,0x66746e,0x536362][k])
        face(t,v,18.69,6.95,7.95,[0x8e9991,0xb1b6ae,0x7b8984,0x778679][k])
        for(const y of [4.72,5.95,6.45,6.95,7.45,7.93])beam(t,v,18.715,y,.07,.053,ivory)
        face(t,v,18.704,4.75,5.92,0x373a35)
        for(const y of [5.14,5.56])face(t,v,18.746,y,y+.022,steel)
        for(let n=0;n<9;n++){
          const f=t+n/3,w=n%3===0?.064:.022
          face(f-w,f+w,18.754,4.7,n===0?7.95:5.93,n%3===0?ivory:steel)
        }
      }
    }
    if(door){
      // Each tiled pier follows its own radius. The previous world-axis
      // boxes left a stepped silhouette outside the narrow white face.
      const centre=[-25.354,-13.306,-.91,11.08][j-5],half=[.583,.747,.625,.625][j-5]
      const l=centre-half,r=centre+half
      const corners=[polar(l,18.874,3.32),polar(r,18.874,3.32),polar(r,18.286,3.32),polar(l,18.286,3.32)]
      const h=polar(centre,18.874,8.93)[1]-corners[0][1]
      for(let i=0;i<4;i++)b.wall(corners[i],corners[(i+1)%4],h,i===0?ivory:concrete)
      if(m){
        m.beam(polar(centre,15.7,8.78),polar(centre,18.94,8.78),.49,.33,ivory)
        beam(l-.014,r+.014,18.874,3.756,.058,.185,0xc4bfb6)
        beam(l-.021,r+.021,18.878,3.703,.078,.07,0x81786b)
        if(j===7){
          // Two different views show the same pair of small cameras,
          // their shared white junction box and the conduit up the edge.
          m.pipe(polar(r-.115,18.897,6.734),polar(r-.115,18.897,8.85),.014,steel,5)
          beam(r-.238,r+.013,18.921,6.741,.109,.17,steel)
          beam(l-.12,r+.127,18.933,6.731,.022,.021,0x766c5e)
          for(const k of [-1,1]){
            const x=centre+k*(half+.104),foot=polar(x,18.936,6.737)
            const arm=polar(x+.188*k,19.015,6.84),tip=polar(x+.532*k,19.165,6.794)
            m.pipe(foot,arm,.026,steel,6)
            m.beam(arm,tip,.131,.115,0xbab5a5)
            m.pipe(tip,polar(x+.59*k,19.193,6.786),.051,0x302e2b,7,true)
          }
        }
      }
    }else beam(a-.84,a+.84,18.76,6.17,.22,5.67,ivory)
    if(j===3&&m){
      const t=-38.9,y=4.36
      beam(t-1.09,t+1.09,18.89,y,.62,.58,concrete)
      beam(t-1.15,t+1.15,18.9,y-.32,.66,.055,shadow)
      m.pipe(polar(t,19.19,y),polar(t,19.24,y),.216,0x555e61,12,true)
      m.pipe(polar(t,19.24,y),polar(t,19.27,y),.061,steel,8,true)
      for(let i=-3;i<=3;i++){
        const half=Math.sqrt(.216**2-(i*.054)**2)/.42
        beam(t-half,t+half,19.255,y+i*.054,.013,.012,concrete)
      }
      m.pipe(polar(t+1.16,18.78,4.46),polar(t+1.16,18.78,3.67),.025,steel)
    }
    if(j===4&&m){
      face(-36.41,-34.78,18.665,4.19,8.9,0x495257)
      for(let i=0;i<10;i++){
        const y=4.2+.512*i
        if(i<9)face(-36.38,-34.81,18.687,y+.035,y+.475,[0x505452,0xc1bcb0,0x68706f,0x3b4041][i%4])
        beam(-36.41,-34.78,18.71,y,.049,.041,ivory)
      }
      for(const a of [-36.41,-34.78])m.pipe(polar(a,18.71,4.13),polar(a,18.71,8.87),.03,ivory,4)
      // Short horizontal brick courses behind the individual gold letters.
      for(let i=0;i<73;i++){
        const y=3.725+i*.071
        for(const [l,r] of [[-34.765,-31],[-31,-28],[-28,reveal]])
          face(l,r,18.601,y,y+.006,0x986051)
      }
    }
  }
  for(const a of [-73,23]){
    const r=a===23?15.83:18.59
    b.wall(polar(a,14.12,3.24),polar(a,r,3.24),5.68*fasciaScale,brick,11)
    b.wall(polar(a,14.12,8.92),polar(a,19.08,8.92),10.68*fasciaScale,brick,11)
  }
  for(let j=0;j<24;j++){
    const a=-25+2*j,u=a+2
    for(let k=0;k<3;k++){
      const r=17.27-.363*k,y=platform+.155*(k+1)
      const p=polar(a,r,y),q=polar(u,r,y)
      b.floor(p,q,polar(u,r-.365,y),polar(a,r-.365,y),0xb4afa5,104)
      b.quad(p,q,lift(q,k?-.155:-.43),lift(p,k?-.155:-.43),0x857f76)
    }
    b.floor(polar(a,16.18,4.125),polar(u,16.18,4.125),polar(u,15.7,4.125),polar(a,15.7,4.125),concrete,104)
  }
  if(m&&write)for(const [i,glyph] of [...'工程学院'].entries()){
    // f0686–96. Match the top and bottom glyph centres as a single line.
    const text=(u:number,v:number,d:number)=>polar(-31.377-u*1.51,d,8.208-i*.97-v*.6)
    write(m,glyph,(u,v)=>lift(text(u+.041,v,18.626),-.043),0x613b29)
    write(m,glyph,(u,v)=>text(u+.019,v+.038,18.688),0x986635)
    write(m,glyph,(u,v)=>text(u,v,18.749),0xfce19c)
  }
  // The glazed entrance ends against a lower round room. f0721/24
  // show the outside edge of the eave above the two high condensers.
  // The deep cornice is an overhang, not a second ring of windows.
  const eave=11.38,lip=23.69
  // f0698–0703. A bank of green metal doors sits against the straight
  // red return, just before the curve. Tie its back to the same wall.
  const start=polar(23,15.83,2.72),end=polar(40,22.85,2.72)
  const run=Math.hypot(end[0]-start[0],end[2]-start[2])
  const panel=(t:number,h:number,d=0):P=>{
    const [x,,z]=interpolate(start,end,t)
    return [x+d*(end[2]-start[2])/run,h,z+d*(start[0]-end[0])/run]
  }
  const left=.541,right=.734
  for(const t of [left,right])b.wall(panel(t,3.036),panel(t,3.036,.474),2.311,0xb2af91)
  b.wall(panel(left,3.036,.474),panel(right,3.036,.474),2.311,0x8a855c)
  if(m){
    m.beam(panel(left,5.327,.23),panel(right,5.327,.23),.537,.072,steel)
    m.beam(panel(left,3.408,.23),panel(right,3.408,.23),.52,.134,0x635b4c)
    for(let j=0;j<3;j++){
      const a=left+j*(right-left)/3+.002,u=a+(right-left)/3-.004
      for(let k=0;k<16;k++){
        const h=3.494+k*.111
        m.quad(panel(a,h,.481),panel(u,h,.481),panel(u,h+.101,.481),
          panel(a,h+.101,.481),[0xb5bf4c,0xaeb948,0xb8c551][j])
      }
    }
    const conduit=[panel(.723,5.38,.032),panel(.723,7.318,.032),
      panel(.707,7.426,.032),panel(.162,7.426,.032)]
    for(let i=1;i<conduit.length;i++)m.pipe(conduit[i-1],conduit[i],.022,0xd3b39a,6)
  }
  for(let i=0;i<5;i++){
    const t=i/5,u=t+.2
    const l=interpolate(start,end,t)
    const r=interpolate(start,end,u)
    l[1]=r[1]=2.72
    b.wall(l,r,eave-2.72,brick,106)
    const A=interpolate(polar(23,15.83,eave),polar(40,lip,eave),t)
    const B=interpolate(polar(23,15.83,eave),polar(40,lip,eave),u)
    A[1]=B[1]=eave
    m?.beam(lift(A,-.315),lift(B,-.315),.158,.63,ivory)
    const inner=(k:number)=>{
      const p=interpolate(polar(23,14.12,eave),polar(40,13.87,eave),k)
      p[1]=eave
      return p
    }
    m?.quad(A,B,inner(u),inner(t),0xc4bdad)
    if(i===0)m?.tri(lift(A,-.63),lift(r,eave-.63-r[1]),lift(B,-.63),0xf0eee6)
    else m?.quad(lift(l,eave-.63-l[1]),lift(r,eave-.63-r[1]),lift(B,-.63),lift(A,-.63),0xf0eee6)
  }
  for(let j=0;j<10;j++){
    const a=40+j*10
    for(const t of [a,a+5]){
      const u=t+5,h=eave,H=eave
      const l=polar(t,22.85,2.12),r=polar(u,22.85,2.12)
      const p=polar(t,22.85,h-.63),q=polar(u,22.85,H-.63)
      b.quad(l,r,q,p,[0xb77867,0xba7967,0xb77666][j%3],106,'wall')
      if(!m)continue
      face(t,u,22.89,3.09,3.66,0xe7e4da)
      beam(t,u,22.95,3.08,.116,.089,ivory)
      beam(t,u,22.95,3.67,.118,.083,ivory)
      beam(t,u,22.953,3.375,.033,.018,0xcdcabe)
      const A=polar(t,lip,h),B=polar(u,lip,H)
      m.quad(p,q,lift(B,-.63),lift(A,-.63),0xf5f2e8)
      m.quad(A,B,lift(B,-.63),lift(A,-.63),ivory)
      m.quad(A,B,polar(u,13.87,H),polar(t,13.87,h),0xc4bdad)
      for(const dh of [-.064,-.517])m.beam(lift(A,dh),lift(B,dh),.083,.044,0xd2cfc3)
    }
    if(!m||j%2===1)continue
    const h=eave-.63
    beam(a-1,a+1,23.01,(3.69+h)/2,.332,h-3.69,ivory)
    for(const t of [a-2.5,a+1]){
      // f0721–25. Three short lights above a tall pair of lavender
      // curtains. The two casings cast separate shadows on the brick.
      face(t,t+1.5,22.916,3.71,h,0x394347)
      const sill=8.137
      for(let i=0;i<9;i++){
        const l=t+i/6,u=l+1/6
        face(l,u,22.933,3.777,sill-.036,[0x887881,0x655b68,0x776e78,0x90858d][(i+j)%4])
        face(l,l+.03,22.938,3.777,sill-.036,0x524e58)
      }
      for(const y of [3.774,4.721,sill,8.986,9.835,h-.074]){
        beam(t,t+1.5,22.952,y,.071,.067,steel)
        beam(t,t+1.5,22.973,y-.043,.054,.023,0x595a55)
      }
      m.pipe(polar(t+.75,22.954,4.72),polar(t+.75,22.954,sill),.023,steel,4)
      for(const s of [t,t+1.5])m.pipe(polar(s,22.952,3.71),polar(s,22.952,h),.035,steel,4)
    }
    if(j===2||j===4||j===8){
      const v=j===4?104.77:j===8?119.06:a+8,y=j===2?5.67:j===4?7.335:7.04
      beam(v-1.25,v+1.25,23.099,y,.49,.624,concrete)
      beam(v-1.32,v+1.32,23.142,y-.36,.57,.081,shadow)
      m.pipe(polar(v,23.32,y),polar(v,23.374,y),.231,0x747b73,10,true)
      m.pipe(polar(v,23.374,y),polar(v,23.39,y),.061,steel,8,true)
      for(let i=-3;i<=3;i++){
        const half=Math.sqrt(.231**2-(i*.06)**2)/(23.39*rad)
        beam(v-half,v+half,23.385,y+i*.06,.014,.015,concrete)
      }
      for(const d of [-.91,.91]){
        m.beam(polar(v+d,22.83,y-.401),polar(v+d,23.39,y-.401),.048,.044,steel)
        m.pipe(polar(v+d,22.84,y-.726),polar(v+d,23.343,y-.405),.022,shadow,4)
      }
      m.pipe(polar(v+1.3,23.01,y),polar(v+1.3,23.01,4.08),.023,0xa5967e)
    }
  }
}

// Stationary cars seen at 05:45.5 and beyond the stone at 06:20.5.
// Wheel planes and bumper convention match huashanParking.
const forecourtCars=[[-1350.81,-45.84,270],[-1350.79,-42.88,270],[-1351.01,-39.85,90]] as const
const yardY=1.59
export function parking(s:SurfaceData):ParkedCar[]{
  const cars=[['fastback',polar(-32.8,22.25,0),237.2,0xe4e7e6,1.837,4.838,1.36,.7735,1.438],
    ['hatch',polar(-25.55,22.06,0),64.45,0x82242d,1.824,4.658,1.326,.767,1.536],
    ['hatch',polar(-14.5,21.47,0),165.5,0x73787a,1.824,4.658,1.326,.767,1.536],
    // The spare wheel, tail lamps and mirror in f0698–702 place
    // the wagon on the far side of the apron seam. The rider passes
    // on its right. Use the carriageway under the two outer tyres.
    ['wagon',[-1254.24,0,-152.38],184.4,0xbcc3c5,1.938,4.841,1.3605,.8025,1.799],
    ['wagon',[-1290.13,0,-90.67],180,0xf6f3ed,1.938,4.841,1.3605,.8025,1.799],
    ...forecourtCars.map(([x,z,a])=>['wagon',[x,yardY,z],a,0xf2f2ef,1.938,4.841,1.3605,.8025,1.799] as const)] as const
  return cars.map(([asset,[x,base,z],a,color,width,length,axle,w,height])=>{
    const yaw=-a*rad,dx=-Math.sin(yaw),dz=-Math.cos(yaw)
    const tyre=(u:number,v:number)=>{
      if(base)return base
      const X=x+dx*u-dz*v,Z=z+dz*u+dx*v
      if(z> -95)return stairCourt(s,X,Z)
      const a=angle(X,Z),r=Math.hypot(X-cx,Z-cz)
      if(r>apronLimit(a)+.12)return s.height(X,Z)+.068
      return apron(s,a,r)[1]
    }
    const lf=tyre(axle,-w),rf=tyre(axle,w),lr=tyre(-axle,-w),rr=tyre(-axle,w)
    const slope=(lf+rf-lr-rr)/(4*axle),cross=(rf+rr-lf-lr)/(4*w)
    const y=(lf+rf+lr+rr-Math.abs(lf+rr-rf-lr))*.25
    const q=(u:number,v:number):P=>[x+dx*u-dz*v,y+slope*u+cross*v-.16,z+dz*u+dx*v]
    const h=height*.88+.16,A=length*.476,B=width*.478,hull:number[]=[]
    const pts=[q(A-.25,-B),q(A,-B+.25),q(A,B-.25),q(A-.25,B),
      q(.25-A,B),q(-A,B-.25),q(-A,.25-B),q(.25-A,-B)]
    for(let i=0;i<8;i++){
      const l=pts[i],r=pts[(i+1)%8]
      hull.push(...l,...r,...lift(r,h),...l,...lift(r,h),...lift(l,h))
    }
    return {asset,x,y,z,color,yaw,tilt:Math.atan(slope),roll:Math.atan(cross),hull,width,length,axle,w,
      ...(asset==='wagon'&&x===-1254.24&&z===-152.38?{rearSpare:true,inLane:true}:{})}
  })
}
function rails(b:LotSurfaces,a:P,c:P,h:number,shared:'start'|'both'|'none'='none'){
  const m=b.m,ink=steel
  if(!m){
    b.quad(a,c,lift(c,h),lift(a,h),ink,105,'wall')
    return
  }
  const count=Math.ceil(Math.hypot(a[0]-c[0],a[2]-c[2])/1.59)
  for(let i=shared==='none'?0:1;i<=count-(shared==='both'?1:0);i++){
    const p=interpolate(a,c,i/count)
    m.pipe(p,lift(p,h),.027,ink,5)
  }
  for(const u of [.21,.41,.61,.81,1])m.pipe(lift(a,h*u),lift(c,h*u),u===1?.039:.016,ink,5)
}
function gallery(s:SurfaceData,b:LotSurfaces,write?:Lettering,fall=toeFall){
  const m=b.m,N=upperNorth,S=upperSouth
  const head=(z:number):P=>[crestX(z),high,z]
  const upper=(z:number):P=>[crestX(z)+upperDepth,mid,z]
  const lower=(z:number):P=>[lowerX(z),mid,z]
  const toe=(z:number):P=>[toeX(z,fall),toeY(z,fall),z]
  const front=(z:number):P=>[apronEdge(z),s.height(apronEdge(z),z)+.093,z]
  const fore=(z:number):P=>{
    const start=toeX(z,fall),length=apronEdge(z)-start
    const x=start+Math.min(.43*length,1.18)
    return [x,stairCourt(s,x,z,fall),z]
  }
  const breaks=[N,stairNorth,-107,-105.43,-104,-96.48,S,-95,-94,-93.6,S+3.41,stairSouth]
  for(let j=11;j<risers(stairSouth,fall);j++)breaks.push(stairNorth+(j-10)*rise/fall)
  breaks.sort((a,c)=>a-c)
  const strip=(a:number,c:number,fn:(u:number,v:number)=>void)=>{
    const points=[a,...breaks.filter(z=>z>a&&z<c),c]
    for(let i=1;i<points.length;i++){
      const z=points[i-1],t=points[i],n=Math.ceil((t-z)/1.32)
      for(let j=0;j<n;j++)fn(mix(z,t,j/n),mix(z,t,(j+1)/n))
    }
  }
  const fly=(a:number,c:number,start:(z:number)=>P,end:(z:number)=>P,h:number)=>{
    strip(a,c,(u,v)=>{
      const p=start(u),q=start(v),l=end(u),r=end(v)
      const n=(p[1]-l[1])/h,t=(q[1]-r[1])/h
      // Split at every point where a course runs into the apron. The
      // end of that course is a triangle, not a twisted four-corner slab.
      for(let j=0;j<Math.max(n,t)-1e-7;j++){
        const y=p[1]-j*h
        const A:P=[mix(p[0],l[0],limit(j/n)),y,u],B:P=[mix(q[0],r[0],limit(j/t)),y,v]
        const C:P=[mix(q[0],r[0],limit((j+1)/t)),y,v],D:P=[mix(p[0],l[0],limit((j+1)/n)),y,u]
        const shade=j%3===1?0xc7c3b9:0xd7d4ca
        if(D[0]-A[0]<1e-7){
          if(m)m.tri(A,B,C,shade,104)
          else b.deck.push(...A,...B,...C)
        }else b.floor(A,B,C,D,shade,104)
        if(!m)continue
        const L:P=[D[0],Math.max(y-h,l[1]),u],R:P=[C[0],Math.max(y-h,r[1]),v]
        if(y-L[1]<1e-7)m.tri(D,C,R,0x908c84,104)
        else m.quad(D,C,R,L,0x908c84,104)
        const lip=(o:P,k:P):P=>[o[0]+.003,Math.max(o[1]-.025,k[1]),o[2]]
        m.quad(D,C,lip(C,R),lip(D,L),0x64615d,104)
        if(D[0]-A[0]>.012)m.quad(lift(A,.002),lift(interpolate(A,B,.009),.002),
          lift(interpolate(D,C,.009),.002),lift(D,.002),0xaca99f,104)
        if(u===a)m.tri(A,D,L,0xa39e91,104)
        if(v===c)m.tri(B,R,C,0xa39e91,104)
      }
    })
    for(const z of [a,c]){
      const p=start(z),q=end(z)
      b.quad(p,q,[q[0],.34,z],[p[0],.34,z],0xafa89a,104,'wall')
    }
  }
  // The lower run spans farther south, the upper farther north. Their
  // common landing is much deeper at the bicycle recess (f0711, f0713).
  fly(stairNorth,stairSouth,lower,toe,rise)
  fly(N,S,head,upper,(high-mid)/upperSteps)
  const back=(z:number):P=>z<=S?upper(z):[crestX(z),mid,z]
  strip(stairNorth,S,(z,t)=>b.floor(lower(z),lower(t),upper(t),upper(z),concrete,104))
  strip(S,stairSouth,(z,t)=>{
    const a:P=[crestX(z),mid,z],c:P=[crestX(t),mid,t]
    b.floor(lower(z),lower(t),c,a,concrete,104)
    b.wall(a,c,high-mid,brick,11)
  })
  b.wall(back(stairSouth),lower(stairSouth),-3.56,0xa79e91,104)
  const cheek=(z:number):P=>[lower(stairNorth)[0],mid,z]
  strip(N,stairNorth,(z,t)=>{
    b.floor(upper(z),upper(t),cheek(t),cheek(z),concrete,104)
    b.wall(cheek(z),cheek(t),-3.56,0xaaa399,104)
  })
  rails(b,toe(stairNorth),lower(stairNorth),.84)
  rails(b,lower(stairNorth),cheek(N),.84,'start')
  b.wall(cheek(N),upper(N),-3.56,0xaaa399,104)
  strip(stairNorth,stairSouth,(z,t)=>{
    b.floor(toe(z),toe(t),fore(t),fore(z),0x9e9b92)
    b.floor(fore(z),fore(t),front(t),front(z),0x938e84)
    if(m){
      m.beam(lift(front(z),.011),lift(front(t),.011),.101,.026,0xe4e1d3)
      m.quad(front(z),front(t),lift(front(t),-.85),lift(front(z),-.85),0x837d73,104)
    }
  })
  b.wall(toe(stairSouth),fore(stairSouth),-1.35,0xa39988,104)
  b.quad(fore(stairSouth),front(stairSouth),lift(front(stairSouth),-.67),lift(fore(stairSouth),-1.35),0xa39988,104)
  // The curved plinth is tangent to the hard standing alongside the
  // railing. Retain a planted patch downstream of the old shade tree.
  const verge=(i:number,j:number):P=>{
    const t=i/14,q=front(stairNorth)
    const x=mix(cheek(N)[0],q[0],t)
    const l=stairNorth
    const r=cz+Math.sqrt(22.87**2-(x-cx)**2)
    const z=mix(l,r,j/4),near=s.height(x,z)+.096
    const y=stairCourt(s,x,stairNorth)
    const pave=mix(y,Math.max(3.11,near),j/4)
    return [x,mix(pave,near,limit((x-q[0]+1.62)/1.62)*limit(j/2)),z]
  }
  for(let i=0;i<14;i++)for(let j=0;j<4;j++){
    const bed=i>=12&&j===1
    b.floor(verge(i,j),verge(i+1,j),verge(i+1,j+1),verge(i,j+1),bed?0x728451:0x9a968c,bed?4:107)
    if(m&&i===13){
      // f0711. The exposed face reaches 31 cm below the planted edge.
      const a=verge(14,j),c=verge(14,j+1)
      m.quad(a,c,lift(c,-.85),lift(a,-.85),0x837d73,104)
      m.beam(lift(a,.008),lift(c,.008),.073,.029,0xc3bcad)
    }
    if(m&&j===3){
      const a=verge(i,4),c=verge(i+1,4)
      m.quad(a,c,lift(c,-.85),lift(a,-.85),0x837d73,104)
    }
    if(m&&bed){
      const rim=(a:P,c:P)=>m.beam(lift(a,.031),lift(c,.031),.082,.077,concrete)
      for(const l of [1,2])rim(verge(i,l),verge(i+1,l))
      const k=i===12?12:14
      rim(verge(k,1),verge(k,2))
      // The little hedge stops at the stone edging of the tree well.
      for(let u=0;u<5;u++)for(let v=0;v<6;v++){
        const p=verge(i+(u+.5)/5,1+(v+.5)/6)
        if(Math.hypot(p[0]+1275.44,p[2]+120.54)>.27)
          m.plant(lift(p,-.036),.32+.097*Math.sin(1.2*u+.7*v+i),3)
      }
    }
  }
  // f0711–18. The low fork is on the building side of the existing
  // whitewashed trunk. Keep the tree socket and the stair opening fixed.
  if(m){
    const x=-1275.44,z=-120.54,y=s.height(x,z)-.04
    const p=(u:number,h:number,v:number):P=>[x+u,y+h,z+v]
    const fork=[p(0,1.21,0),p(.02,2.14,-.19),p(.07,2.92,-.82),
      p(-.11,3.44,-1.21),p(-.24,4.62,-1.58),p(-.56,6.18,-1.83)]
    for(let i=1;i<fork.length;i++)m.pipe(fork[i-1],fork[i],[0,.157,.143,.126,.107,.074][i],0x48392d,8,true)
    // Short leafy shoots grow from the two lower crotches, below the crown.
    const leaf=(tip:P,q:number,r:number,h:number):P=>[tip[0]+r*Math.cos(q),tip[1]+h,tip[2]+r*Math.sin(q)]
    for(const [i,u,h,v] of [[2,.64,3.68,-.49],[3,.17,4.13,-1.72],[3,-.91,4.39,-1.17],
      [4,.58,5.66,-1.91],[4,-.32,5.29,-.94],[5,.12,6.86,-1.47],[5,-1.28,6.78,-1.14]]){
      const a=fork[i],b=p(u,h,v)
      m.pipe(a,b,.039,0x534335,6,true)
      for(let j=0;j<7;j++){
        const d=2.4*j+i,from=interpolate(a,b,.44+.087*j)
        const tip=leaf(from,d,.34+.026*j,.22+.057*(j%3))
        m.pipe(from,tip,.012,0x595335,4)
        for(let k=0;k<6;k++){
          const q=d+2.39*k,root=interpolate(from,tip,.39+.12*k)
          const end=leaf(root,q,.212+.037*(k%3),.08-.033*k)
          const mid=lift(interpolate(root,end,.54),.052)
          m.quad(root,leaf(mid,q+1.57,.057,0),end,leaf(mid,q-1.57,.057,0),
            [0x506834,0x435c2f,0x6a7e40,0x526a39][(k+j+i)%4],4)
        }
      }
    }
  }
  const slab=(l:number,r:number,a:number,c:number,y:number,col:number)=>{
    b.floor([l,y,a],[l,y,c],[r,y,c],[r,y,a],col,104)
  }
  const innerFloor=(z:number):P=>[southX(-1305.1,z),high,z]
  strip(N,-69.96,(z,t)=>{
    b.floor(innerFloor(z),innerFloor(t),head(t),head(z),0xbdb8ae,104)
    if(z>=stairSouth-.0001)b.wall(head(z),head(t),.12-high,brick,11)
    if(z>=S-.0001)rails(b,head(z),head(t),.96,z===S?'none':'start')
  })
  slab(-1310,-1305.1,-122.48,-101.5,high,0xa69e92)
  const rear=(z:number):P=>[-1316.85,s.height(-1316.85,z)+.052,z]
  strip(-122.48,-101.5,(z,t)=>b.floor([-1310,high,z],[-1310,high,t],rear(t),rear(z),0xbdb6a9,104))
  for(const z of [N,-69.96])b.wall(head(z),innerFloor(z),.12-high,brick,11)
  rails(b,head(-69.96),[-1307.55,high,-69.96],.96,'start')
  // Eight free-standing front piers and a separate set of inner ones
  // support the open pergola. The inner row passes through the deck.
  const pier=(x:number,z:number,r:number,h:number)=>{
    const a:P=[x,high,z]
    m?.pipe(a,lift(a,h-high-.42),r,r>.22?0xd49484:0xbf766b,10,true)
    m?.pipe(lift(a,h-high-.44),lift(a,h-high+.03),r*.86,ivory,8)
    if(!m)b.post(a,h-high,2*r,brick)
  }
  for(const z of [-120.15,-112.88,-105.03,-97.35,-90.12,-82.62,-76.63,-71.81])
    pier(pergolaX(z),z,.247,12.26)
  const innerPost=(z:number)=>southX(-1302.15,z)
  for(const z of [-120.06,-112.69,-105.43,-97.79,-90.86,-83.78,-76.57])
    pier(innerPost(z),z,.204,12.26)
  slab(-1310,-1300.34,-122.58,-101.32,9.33,concrete)
  rails(b,[-1300.38,9.33,-122.58],[-1300.38,9.33,-101.32],.98)
  rails(b,[-1310,9.33,-122.58],[-1310,9.33,-101.32],.98)
  // Three shallow risers return the new span to the older gallery.
  for(let j=0;j<3;j++){
    const a=-101.32+.36*j,c=a+.36,y=9.33-.05*j
    slab(-1304.63,-1300.34,a,c,y,concrete)
    b.quad([-1304.63,y,c],[-1300.34,y,c],[-1300.34,y-.05,c],[-1304.63,y-.05,c],0xa49c8d,104)
  }
  const walk=(z:number):P=>[-1301.07-2.42*ease((z+100.24)/16),9.18,z]
  const walkBack=(z:number):P=>[southX(-1304.63,z),9.18,z]
  rails(b,[-1300.34,9.33,-101.32],walk(-100.24),.98,'start')
  strip(-100.24,-70.14,(z,t)=>{
    const a=walk(z),c=walk(t),l=walkBack(z),r=walkBack(t)
    b.floor(l,r,c,a,concrete,104)
    rails(b,a,c,.98,'start')
    if(!m)return
    m.quad(lift(l,-.43),lift(r,-.43),lift(c,-.43),lift(a,-.43),0xd5c7bc)
    m.quad(a,c,lift(c,-.43),lift(a,-.43),0xd5c7bc)
    m.beam(lift(a,-.043),lift(c,-.043),.132,.092,ivory)
    m.beam(lift(a,-.405),lift(c,-.405),.13,.083,0xbda99c)
  })
  b.wall(walkBack(-70.14),walk(-70.14),-.43,0xd5c7bc)
  slab(-1310.35,-1305.79,-122.72,-101.1,23.38,0xa9a69b)
  for(const x of [-1310.35,-1305.79])rails(b,[x,23.38,-122.72],[x,23.38,-101.1],1.08)
  if(!m){
    b.post([-1307.71,high,-71.17],19.83,.675,brick)
    // The two retained wings already provide the visible side walls.
    for(const run of [
      [[-1313.5,-122.6],[-1303.59,-122.82],[-1303.59,-132.92]],
      [[-1313.3,-101.5],[-1303.55,-101.22],[-1303.55,-91.12],
        [-1304.74,-91.12],[-1309.48,-83.7],[-1309.48,-69.96],[-1307.79,-71.5]]
    ])for(let i=1;i<run.length;i++){
      const [x,z]=run[i-1],[X,Z]=run[i]
      b.wall([x,1.12,z],[X,1.12,Z],z>=-91.12&&Z>=-91.12?22.36:27.05,brick)
    }
    return
  }
  // The overpass and the south balcony have continuous fascia boards.
  // The latter used to be a single floor face, leaving a slot of sky
  // between the parapet and the classroom beams at grazing angles.
  m.box([-1305.17,9.066,-111.95],9.66,.51,21.34,ivory)
  m.box([-1300.316,8.867,-111.95],.155,.105,21.34,0xe5ddd5)
  for(let j=0;j<12;j++){
    const z=-99.94+2.673*j
    m.beam(lift(walkBack(z),-.533),lift(walk(z),-.533),.186,.217,concrete)
  }
  for(let j=0;j<3;j++){
    const z=-101.32+.36*(j+.5)
    m.box([-1302.485,9.07-.05*j,z],4.29,.50,.36,concrete)
  }
  for(let i=0;i<=10;i++){
    const z=-122.57+2.12*i
    m.box([-1305.17,8.719,z],9.66,.259,.213,concrete)
  }
  m.pipe([-1306.73,8.52,-122.79],[-1306.73,8.52,-101.02],.071,0x8b2f2b)
  for(const z of [-120.06,-112.69,-105.43]){
    m.box([-1302.15,8.637,z],.71,.412,.71,0xefe6d9)
    m.box([-1302.15,8.421,z],.52,.099,.52,0x9e6255)
  }
  // Fitted to the four legible letter centres and both visible ends.
  // The purlins are open to the sky, with a narrow service strip behind.
  const out=(z:number,y=12.25):P=>[pergolaX(z)+.12,y,z]
  const inner=(z:number,y=12.25):P=>[southX(-1307.44,z),y,z]
  for(let i=0;i<96;i++){
    const z=-122.81+.55*i,t=z+.55
    const a=out(z),c=out(t),q=inner(z),r=inner(t)
    m.beam(q,r,.31,.49,ivory)
    m.beam([innerPost(z),12.204,z],[innerPost(t),12.204,t],.293,.355,concrete)
    m.beam(a,c,.318,.61,ivory)
    m.beam(lift(a,.445),lift(c,.445),.022,.023,steel)
    if(i%4===0)m.pipe(lift(a,.25),lift(a,.445),.014,steel,4)
    m.beam(a,q,i%13===0?.24:.076,i%13===0?.36:.131,concrete)
    m.quad(q,r,[southX(-1303.44,t),12.21,t],[southX(-1303.44,z),12.21,z],0xc9c5ba)
  }
  m.beam(out(-70.01),inner(-70.01),.24,.43,ivory)
  for(const x of [-1310.35,-1305.79]){
    m.box([x,25.99,-111.91],.047,.046,21.62,ivory)
    m.box([x,24.565,-111.91],.04,.044,21.62,0xcdd1cb)
    m.box([x,25.295,-111.91],.04,.044,21.62,0xcdd1cb)
    for(const y of [21.66,23.17,26.35])m.box([x,y,-111.91],.12,.118,21.62,steel)
    for(let j=0;j<12;j++){
      const z=-122.72+j*1.801
      const f=(t:number):P=>[x,21.66+1.51*((j+t)%2),z+1.801*t]
      m.pipe(f(0),f(1),.079,steel,5)
      m.box([x,24.79,z],.064,3.15,.069,concrete)
      m.box([x,24.79,z+.9005],.044,3.15,.053,ivory)
      if(x===-1305.79){
        m.box([-1308.07,26.35,z+.9005],4.56,.051,.052,ivory)
        m.box([-1308.07,23.08,z],4.56,.19,.11,steel)
        m.box([-1308.07,26.35,z],4.56,.066,.086,steel)
        m.pipe([j%2?x:-1310.35,21.66,z],[j%2?-1310.35:x,21.66,z+1.801],.057,steel,5)
      }
    }
  }
  m.box([-1308.07,23.27,-111.91],4.57,.22,21.65,concrete)
  for(let i=0;i<12;i++){
    const z=-122.72+(i+.5)*1.801
    m.box([-1308.07,23.114,z],4.52,.103,.084,0xcecabe)
  }
  if(write){
    for(const [j,glyph] of [...'工程学院'].entries()){
      const z=-104.94-j*2.65
      const q=(u:number,v:number,d:number):P=>[pergolaX(z-u*1.79)+d,14.11-1.47*v,z-u*1.79]
      write(m,glyph,(u,v)=>q(u+.028,v+.03,.262),0x655a45)
      write(m,glyph,(u,v)=>q(u,v,.329),0xfff5d4)
      for(const side of [-1,1])m.box([pergolaX(z+.37*side)+.137,13.03,z+.37*side],.055,.96,.041,steel)
      m.box([pergolaX(z)+.125,12.679,z],.14,.084,1.11,steel)
    }
  }
  // F0719 and f0724 expose the return on both stair towers. The thin
  // light reveal at the outer arris frames a dark glazed stairwell.
  for(const [x,z,sign] of [[-1303.59,-122.82,-1],[-1303.55,-101.22,1]]){
    const panel=(u:number,y:number,w:number,h:number,c:number,d=.065)=>
      m.box([x+d/2,y,z+sign*u],d,h,w,c)
    const bands=[5.49,9.13,12.62,16.11,19.6,23.09,28.17]
    // f0721..26: floor lines at the corner are about 3.5 m apart.
    // A raised parapet hides the head of the top louvre. Only the thin
    // outer lip and the adjacent walkway are visible against the sky.
    const far=z+10.1*sign
    m.box([x-1.461,28.156,z+5.05*sign],3.067,.11,10.22,0xddd9ce)
    m.box([x-.03,16.895,z+sign*.017],.181,22.58,.168,ivory)
    m.box([x-.03,16.895,far],.18,22.58,.095,0xa46455)
    for(const end of [z,far]){
      const inward=end===z?4.72:1.174
      const a:P=[x,26.38,end],b:P=[x-inward,26.38,end]
      m.quad(a,b,lift(b,1.79),lift(a,1.79),0xb37565,106)
    }
    for(let i=0;i<6;i++){
      const l=bands[i],h=bands[i+1],t=z+sign*10.1
      m.quad([x,l,z],[x,l,t],[x,h,t],[x,h,z],[0xb07364,0xb4776a,0xae6c5e,0xb47365,0xb07262,0xb77767][i],106)
      if(i<5)panel(5.05,h-.16,10.1,.146,0xa76b5e,.012)
    }
    panel(7.22,7.14,3.41,3.18,0x3f3933,.09)
    panel(6.9,7.12,.064,3.12,steel,.12)
    for(let j=0;j<5;j++){
      const y=9.13+3.49*j
      panel(5.05,y,10.1,.18,ivory)
      const top=j===4?25.57:y+3.273
      const height=top-y-.23
      panel(7.2,y+.23+height*.5,3.35,height,0x635952,.109)
      for(const v of [5.496,8.904])panel(v,y+.23+height*.5,.063,height,0x8c594c,.202)
      for(let k=1;k<16;k++){
        const v=z+sign*(5.525+k*.2094),X=x+.123
        m.quad([X,y+.23,v],[X,y+.23,v+.014],[X,top,v+.014],[X,top,v],0xbebcb2)
      }
      const rows=j===4?5:6
      for(let k=0;k<rows;k++){
        const h=y+.23+height*(k+.48)/rows
        panel(7.2,h,3.41,.083,0xddd8ca,.32)
        panel(7.2,h-.052,3.41,.032,0x8d8475,.257)
      }
      panel(7.2,y-.12,3.51,.61,ivory,.31)
      if(j===4)panel(7.2,top+.036,3.52,.087,0x8d5a4a,.192)
    }
    const glassZ=z-sign*.334
    m.box([x-.035,16.877,glassZ],.172,22.587,.175,concrete)
    m.box([x-.92,16.877,z-sign*.151],1.95,22.587,.427,0xae7165)
    const g=(u:number,y:number,d=.03):P=>[x-u,y,glassZ-sign*d]
    for(let i=0;i<4;i++){
      const l=.18+i*1.111,r=l+1.111
      m.quad(g(l,8.964),g(r,8.964),g(r,23),g(l,23),i%3?0x4d6170:0x46606e)
      m.pipe(g(l,8.964,.064),g(l,23,.064),.036,0x867e74,4)
    }
    for(let i=0;i<11;i++)m.beam(g(.18,8.973+i*1.396,.063),g(4.614,8.973+i*1.396,.063),.047,.059,0x887f74)
    // The inner classrooms have long rows of closely spaced sashes.
    for(let j=0;j<5;j++){
      const y=9.11+j*3.49
      m.beam(g(4.66,y,.03),g(35.31,y,.03),.35,.32,concrete)
      for(let k=0;k<9;k++){
        const a=4.8+3.37*k,c=a+3.23
        m.quad(g(a,y+.74),g(c,y+.74),g(c,y+3.01),g(a,y+3.01),[0x97a4a4,0xa2b0b2,0xbabfb9][(j+k*2)%3])
        for(const h of [.74,2.3,3.01])m.beam(g(a,y+h,.073),g(c,y+h,.073),.08,.061,ivory)
        for(let i=0;i<=3;i++)m.pipe(g(a+1.076*i,y+.74,.069),g(a+1.076*i,y+3.01,.069),.046,ivory,4)
        if((j*2+k)%4===0){
          m.box(g(a+.74,y+.442,.312),.89,.513,.531,0xada999)
          m.pipe(g(a+.74,y+.442,.569),g(a+.74,y+.442,.592),.212,0x534f49,8,true)
        }
      }
    }
  }
  // Projecting rear balconies flank a five by four brick screen.
  for(const [Z,side] of [[-91.12,1],[-132.92,-1]]){
    for(let j=0;j<5;j++){
      const y=9.13+3.49*j,z=Z+side*1.652
      m.box([-1302.93,y-.149,z],3.826,.279,3.304,concrete)
      m.box([-1301.149,y-.236,z],.264,.48,3.304,ivory)
      rails(b,[-1301.123,y,Z],[-1301.123,y,Z+side*3.304],.89)
      rails(b,[-1301.123,y,Z+side*3.304],[-1304.33,y,Z+side*3.304],.89,'start')
    }
    const pt=(u:number,y:number,d=0):P=>side>0?[-1306.31-.302*u+d,y,-88.13+u*.748]:
      [-1303.68+d,y,Z-2.99-u]
    const block=(a:number,c:number,l:number,r:number)=>m.quad(pt(a,l),pt(c,l),pt(c,r),pt(a,r),0xad7062,106)
    for(let j=0;j<4;j++){
      const y=9.13+j*3.49
      block(0,7.41,y,y+.676)
      block(0,7.41,y+3.021,y+3.49)
      block(0,1.59,y+.676,y+3.021)
      block(5.21,7.41,y+.676,y+3.021)
      for(let k=0;k<4;k++){
        const l=y+.676+k*.646,r=l+.411
        if(k<3)block(1.59,5.21,r,l+.646)
        for(let i=0;i<5;i++){
          const a=1.59+i*.801,c=a+.416
          if(i<4)block(c,a+.801,l,r)
          m.quad(pt(a,l,-.162),pt(c,l,-.162),pt(c,r,-.162),pt(a,r,-.162),0x462820)
          for(const u of [a,c])m.quad(pt(u,l),pt(u,r),pt(u,r,-.162),pt(u,l,-.162),0x773c32)
          for(const h of [l,r])m.quad(pt(a,h),pt(c,h),pt(c,h,-.162),pt(a,h,-.162),0x824339)
        }
      }
      m.beam(pt(0,y),pt(7.41,y),.18,.173,ivory)
    }
    block(0,7.41,23.09,23.66)
    m.beam(pt(0,23.12),pt(7.41,23.12),.18,.189,ivory)
    rails(b,pt(0,23.64),pt(7.41,23.64),.75)
    if(side>0){
      const l=pt(0,9.13),r=pt(7.41,9.13)
      for(const [a,c] of [[[-1303.58,9.13,-88.13] as P,l],[r,[-1307.24,9.13,-82.589] as P]]){
        m.quad(a,c,lift(c,14.53),lift(a,14.53),0x934e42,106)
        for(let i=0;i<=4;i++)m.beam(lift(a,3.49*i),lift(c,3.49*i),.17,.173,ivory)
      }
    }
  }
  // A projecting brick return and the deep open projecting roof are
  // visible over the carved stone in f0728–f0730.
  // The outside arris and the concealed corner behind the return are
  // distinct features in the two views. Close the south end at both.
  const end=-82.589
  m.box([-1308.465,16.395,-78.865],2.43,14.53,7.448,0x9e5e55)
  for(let i=0;i<=4;i++){
    const y=9.13+3.49*i
    m.box([-1307.24,y,-78.865],.17,.174,7.52,ivory)
    m.box([-1308.465,y,-75.141],2.43,.174,.15,ivory)
    m.box([-1309.09,y-.16,-73.527],2.26,.284,3.228,concrete)
    rails(b,[-1308,y,-75.14],[-1308,y,-71.914],.89)
    rails(b,[-1308,y,-71.914],[-1310.18,y,-71.914],.89,'start')
  }
  rails(b,[-1307.24,23.66,-75.14],[-1307.24,23.66,end],.75)
  const eaveY=25.652
  m.box([-1309.3,eaveY,-76.4],7.44,.351,12.4,ivory)
  m.box([-1309.42,eaveY-.214,-76.49],6.46,.124,10.81,0x625f58)
  for(let i=0;i<=5;i++)m.box([-1312.52+i*1.238,eaveY-.346,-76.49],.12,.197,10.81,concrete)
  for(let i=0;i<=9;i++)m.box([-1309.42,eaveY-.379,-81.81+i*1.182],6.46,.084,.083,steel)
  // The far end is a projecting frame with a rectangular opening
  // beside the dark coffered soffit. Leave the opening clear (f0728/29).
  m.box([-1310.584,eaveY,-86.875],.463,.36,8.666,ivory)
  m.box([-1305.846,eaveY,-86.875],.532,.351,8.666,ivory)
  m.box([-1307.13,eaveY,-91.035],7.31,.351,.408,ivory)
  m.box([-1308.261,eaveY,-82.622],4.702,.351,.294,ivory)
  for(const x of [-1305.85,-1310.58]){
    m.pipe([x,eaveY+.23,-82.598],[x,eaveY+.23,-91.03],.021,steel,4)
    for(const j of [0,1,2,3,4])m.box([x,eaveY+.201,-82.6-j*2.108],.036,.079,.036,steel)
  }
  m.box([-1304.15,26.97,-137.29],.654,.331,9.34,ivory)
  m.box([-1307.56,26.97,-141.97],7.43,.331,.63,ivory)
  m.pipe([-1307.71,high,-71.17],[-1307.71,eaveY-.17,-71.17],.355,0xaf5145,10,true)
  m.pipe([-1307.71,eaveY-.629,-71.17],[-1307.71,eaveY-.156,-71.17],.386,0xf0eadc,10,true)
  // The two notice boards sit on the outer faces of the gables. The
  // small lettering on them is not legible in the survey.
  m.box([-1303.475,7.13,-99.15],.166,3.28,4.6,0x9f5546)
  for(let j=0;j<6;j++)for(let v=0;v<5;v++)
    m.box([-1303.374,6.04+v*.445,-101.02+j*.73],.05,.394,.678,0xb7aa8f)
  m.box([-1303.535,6.54,-125.77],.13,.89,1.84,0xad2831)
}

// 06:07–06:10. A vertical carved boulder and a hydrant mark the
// turn. The long horizontal marker belongs to the next building.
function bend(s:SurfaceData,b:LotSurfaces,write?:Lettering){
  // f0736–40. The upper and lower red glyphs are 1.11 m apart.
  // Keep the contact shell and the sloping inscription face together.
  const m=b.m,X=-1291.94,Z=-78.74,Y=s.height(X,Z)
  const q=(u:number,v:number,d:number):P=>[X-.793*u+.609*d,Y+1.14*v,Z-.609*u-.793*d]
  const edge=[[-1.28,-.09],[-1.21,1.15],[-.95,2.54],[-.59,3.15],[-.21,3.36],
    [.41,3.29],[.68,2.91],[1.32,2.49],[1.47,1.04],[1.33,-.31],[.29,-.7],[-1.06,-.58]]
  const front=[[-.77,-.11],[-.83,1.21],[-.62,2.35],[-.43,2.8],[-.18,2.92],
    [.34,2.84],[.55,2.63],[.78,2.08],[.72,.86],[.51,-.18],[.28,-.32],[-.53,-.3]]
  const tones=[0xb49675,0xa6886b,0x96826a,0x806b52,0xbba48b,0x857262,0xb4997e]
  for(let j=0;j<edge.length;j++){
    const next=(j+1)%edge.length
    const rim=(i:number)=>q(edge[i][0],edge[i][1],.28-.18*Math.sin(i*1.89))
    const back=(i:number)=>q(edge[i][0]*.85,edge[i][1]*.91,-.81+.077*Math.sin(i*2.1))
    const face=(i:number)=>q(front[i][0],front[i][1],.705-.089*front[i][1])
    const l=rim(j),r=rim(next),a=face(j),c=face(next)
    if(m){
      m.tri(q(0,1.5,.5715),a,c,[0xb99d7c,0xc1a687,0xb8a186,0xbd9f80][j%4])
      m.tri(l,r,a,tones[j%7]);m.tri(r,c,a,tones[(j+1)%7])
      m.quad(l,r,back(next),back(j),tones[(j+3)%7])
      m.tri(back(j),back(next),q(.09,1.02,-1.12),tones[(j+2)%7])
    }else{
      b.walls.push(...l,...r,...back(j),...back(j),...r,...back(next),
        ...q(0,1.5,.5715),...l,...r,...back(j),...q(.09,1.02,-1.12),...back(next))
    }
  }
  if(m&&write)write(m,'工程学院',(u,v)=>{
    const h=2.867-v*.325
    return q(-.13+u*.395,h,.723-.089*h)
  },0x872e30,true)
  const x=-1296.05,z=-69.27,h=s.height(x,z),red=0xa93932
  if(m){
    const tap=(y:number,u=0):P=>[x+u,h+y,z]
    m.pipe(tap(-.08),tap(.9),.114,red,9,true)
    for(const y of [.09,.42,.85])m.pipe(tap(y),tap(y+.044),.151,red,8,true)
    m.pipe(tap(.9),tap(.944),.066,red,8,true)
    m.pipe(tap(.45,-.19),tap(.45,.296),.086,red,8,true)
    m.pipe(tap(.45,.291),tap(.45,.325),.117,red,8,true)
    m.pipe(tap(.45,.325),tap(.45,.378),.034,red,7,true)
    const wheel=(i:number):P=>[x+.379,h+.45+.136*Math.cos(i*Math.PI/6),z+.136*Math.sin(i*Math.PI/6)]
    for(let i=0;i<12;i++){
      m.pipe(wheel(i),wheel(i+1),.014,red,5)
      if(i%3===0)m.pipe(tap(.45,.379),wheel(i),.012,red,5)
    }
  }else b.post([x,h,z],.944,.245,red)
  // f0739–43. The brick return begins directly behind the hydrant.
  // Keep the corner clear of both the old tree and the turning apron.
  const end:P=[-1296.44,h-.23,-69.06]
  for(const [a,c] of [[end,[-1295.72,h-.23,-74.82]],[[-1302.42,h-.23,-69.51],end]] as [P,P][]){
    b.wall(a,c,3.42,0xaa6256,11)
    m?.beam(lift(a,3.42),lift(c,3.42),.23,.092,0x88796a)
  }
  // f0730–34. The twin triangles and the white post are separate
  // landmarks. Only the sign faces toward the approaching camera.
  if(m){
    const post=(x:number,z:number,r:number,top:number,col:number)=>{
      const a:P=[x,s.height(x,z)-.06,z]
      m.pipe(a,[x,top,z],r,col,8,true)
    }
    const dy=s.height(-1281.22,-78.92)-.4428
    post(-1279.95,-79.47,.048,4.74+s.height(-1279.95,-79.47)-.43055,ivory)
    post(-1281.22,-78.92,.038,3.63+dy,steel)
    const plate=(u:number,v:number,d=0):P=>[-1281.22-.974*u-.226*d,3.076+v+dy,-78.92+.226*u-.974*d]
    m.box(plate(0,0,.052),.048,1.09,.046,steel)
    for(const y of [-.27,.27]){
      const p=(u:number,v:number,d=.103)=>plate(u,y+v,d)
      m.quad(p(-.295,-.27),p(.295,-.27),p(.295,.27),p(-.295,.27),0xd9a641,104)
      m.tri(p(-.267,-.219,.112),p(.267,-.219,.112),p(0,.236,.112),0x322e25,104)
      m.tri(p(-.214,-.189,.119),p(.214,-.189,.119),p(0,.179,.119),0xe4b649,104)
    }
    const ink=0x38352c
    m.pipe(plate(0,-.201,.128),plate(0,-.198,.143),.037,ink,7,true)
    for(const side of [-1,1]){
      m.beam(plate(0,-.253,.131),plate(side*.092,-.307,.131),.029,.028,ink)
      m.beam(plate(0,-.255,.131),plate(side*.079,-.414,.131),.032,.032,ink)
      m.beam(plate(0,.236,.131),plate(side*.143,.144,.131),.041,.047,ink)
    }
  }
  // Across Huaihe West Road, f0730–0734. Six fan openings, with the
  // last two visible together only as the phone pans left. Follow the
  // far shoulder outside both arms of the Y, clear of the tree sockets.
  const pitch=5.4,depth=.255,cap=1.52,extent=5*pitch+3.21
  const wall=(u:number,h:number,d=0):P=>{
    const x=-1282+u,z=-61.11-.091*u-.6*limit(u/pitch)
    return [x,s.height(x,z)+h,z+d]
  }
  const strip=(a:number,c:number,lo:number,hi:number)=>{
    const p=wall(a,lo),q=wall(c,lo),r=wall(c,hi),t=wall(a,hi)
    b.quad(t,r,q,p,brick,11,'wall')
    if(m)m.quad(wall(a,lo,depth),wall(c,lo,depth),wall(c,hi,depth),wall(a,hi,depth),brick,11)
  }
  const jamb=(u:number,v:number,lo:number,hi:number,color:number)=>{
    b.quad(wall(u,lo),wall(u,lo,depth),wall(v,hi,depth),wall(v,hi),color,11,'wall')
  }
  jamb(0,0,-.21,cap,brick)
  jamb(extent,extent,-.21,cap,brick)
  for(let i=0;i<6;i++){
    const u=i*pitch,t=Math.min(extent,u+pitch),centre=u+.8
    const a=centre-.53,c=centre+.53,lip=.106,lo=.634,hi=1.074
    strip(u,t,-.21,lo)
    strip(u,t,hi,cap)
    strip(u,a,lo,hi)
    strip(c,t,lo,hi)
    jamb(a+lip,a,lo,hi,concrete)
    jamb(c-lip,c,lo,hi,concrete)
    if(!m)continue
    for(const [p,sign] of [[a,1],[c,-1]]){
      const foot=wall(p+lip*sign,lo,.12),top=wall(p,hi,.12)
      m.beam(foot,top,.056,.295,concrete)
      for(const d of [0,depth])m.tri(wall(p,lo,d),wall(p+lip*sign,lo,d),wall(p,hi,d),brick,11)
    }
    for(const y of [lo,hi])m.beam(wall(a,y,.12),wall(c,y,.12),.315,.054,concrete)
    m.beam(wall(u,cap,.124),wall(t,cap,.124),.48,.124,0x324d43)
    const tiles=Math.ceil((t-u)/.27)
    for(let j=0;j<tiles;j++){
      const v=u+(t-u)*(j+.5)/tiles
      m.pipe(wall(v,cap+.074,-.127),wall(v,cap+.074,.38),.067,0x3b5848,6,true)
    }
  }
}

const farm=(u:number,h:number,v:number):P=>[-1344.1+.999726*u+.02341*v,h,-31.4+.999726*v-.02341*u]
function farmArcade(s:SurfaceData,b:LotSurfaces){
  const m=b.m
  const face=(z:number,y:number,d=0):P=>[arcadeX(z)+d,y,z]
  const N=-37.15,S=3.88
  b.wall(face(N,-.782),face(S,-.782),.976,0xc4bfae,104)
  b.wall(face(N,-4.66,-2.79),face(S,-4.66,-2.79),3.878,0x918575,104)
  b.wall(face(S,-4.66,-2.79),face(S,-4.66),3.878,0x918575,104)
  m?.quad(face(N,-.782),face(S,-.782),face(S,-.782,-2.79),face(N,-.782,-2.79),0x8d8476)
  for(let j=0;j<=10;j++){
    const z=3.78-j*3.934
    b.post(face(z,-4.4,-.235),3.68,.49,0xbdb9ad)
    m?.beam(face(z,-.836,.033),face(z,-.836,-2.79),.437,.251,0xb6b2a4)
  }
  // Continue the original return at its bottom landing. Follow the
  // signed 2.85 m width and retain the right-angle turn on the upper run.
  const q=(u:number,i:number):P=>[-1309+.999726*u-.00843*i,-1.95-.159*i,1.238-.36*i-.02341*u]
  for(let i=0;i<10;i++){
    const a=q(-1.425,i),c=q(1.425,i),l=q(-1.425,i+1),r=q(1.425,i+1)
    if(!m)b.floor(a,c,r,l,concrete)
    else{
      m.quad(a,c,lift(r,.159),lift(l,.159),0xc3bdaf,104)
      m.quad(l,r,lift(r,.159),lift(l,.159),0x837d70,104)
    }
  }
  for(const t of [-1.425,1.425]){
    const a=q(t,0),c=q(t,10)
    b.quad(lift(a,.48),lift(c,.48),lift(c,-1.9),lift(a,-1.9),0xb7b3a8,104,'wall')
    for(const i of [0,5,10])m?.box(lift(q(t,i),.49),.231,1.184,.231,concrete)
    m?.beam(lift(a,.941),lift(c,.941),.173,.152,concrete)
    if(!m)b.quad(lift(a,.48),lift(c,.48),lift(c,.965),lift(a,.965),concrete,104,'wall')
  }
  const toe=(t:number):P=>{
    const [x,,z]=q(t,13)
    return [x,s.height(x,z)+.028,z]
  }
  b.floor(q(-1.425,10),q(1.425,10),toe(1.425),toe(-1.425),0xa39f91,104)
}
// 06:13.5–06:18. The cross stair is separate from the long stairs
// farther along the open terrace. Retain those stairs and the arcade
// and join the upper forecourt to their existing northern corner.
function farmReturn(s:SurfaceData,b:LotSurfaces){
  const m=b.m,a=-7.34,c=-4.8,from=21.71,to=26.79,bottom=.327
  const at=(u:number,v:number)=>farm(u,mix(yardY,bottom,limit((u-from)/(to-from))),v)
  const ends=[20,from,(from+to)*.5,to,28.55]
  for(let i=0;i<4;i++){
    const u=ends[i],v=ends[i+1]
    if(!m||i===0||i===3)b.floor(at(u,a),at(v,a),at(v,c),at(u,c),0xcac3b4,104)
    else for(let j=0;j<4;j++){
      const l=mix(u,v,j/4),r=mix(u,v,(j+1)/4)
      const y=at(l,a)[1]
      const A=farm(l,y,a),B=farm(r,y,a),C=farm(r,y,c),D=farm(l,y,c)
      b.floor(A,B,C,D,0xbfb8a8,104)
      m.quad(B,C,at(r,c),at(r,a),0x8a8376,104)
      m.beam(B,C,.063,.04,ivory)
    }
    for(const t of [a,c]){
      const p=at(u,t),q=at(v,t)
      b.quad(lift(p,-.66),lift(q,-.66),lift(q,.49),lift(p,.49),0xb5ac9b,104,'wall')
      if(!m)b.quad(lift(p,.49),lift(q,.49),lift(q,.947),lift(p,.947),concrete,104,'wall')
      if(!m)continue
      for(const h of [.12,.49,.914])m.beam(lift(p,h),lift(q,h),.21,.096,concrete)
      const f=interpolate(p,q,.5)
      m.pipe(lift(f,.49),lift(f,.91),.065,concrete,6)
      m.box(lift(f,.79),.18,.14,.162,concrete)
      if(!i)m.box(lift(p,.52),.284,1.22,.284,concrete)
      m.box(lift(q,.52),.284,1.22,.284,concrete)
      m.box(lift(q,1.103),.305,.105,.305,ivory)
    }
  }
  b.wall(farm(28.55,-.53,a),farm(28.55,-.53,c),bottom+.53,0x8f877a,104)
  // A grass bank meets the kerb and the stairs. Sample the toe along
  // the original tree line so the access beside the tree stays open.
  const edge=(v:number,outer:boolean):P=>{
    if(!outer)return farm(20,yardY-.034+.18*limit((-v-16.5)/2.4),v)
    const [x,,z]=farm(21.69,0,v)
    return [x,s.height(x,z)+.023,z]
  }
  for(let j=0;j<15;j++){
    const t=mix(-18.9,a,j/15),u=mix(-18.9,a,(j+1)/15)
    b.floor(edge(t,false),edge(t,true),edge(u,true),edge(u,false),0x809356,4)
  }
  const x=-1324.1,z=-52.95-.112687*(x+1363.36)+2.19
  const corner=(t:number,outer:boolean):P=>{
    const p=edge(-18.9,outer),q:P=[x,s.height(x,z)+.071,z]
    const r=interpolate(p,q,t)
    if(outer)r[1]=s.height(r[0],r[2])+.023+.048*t
    return r
  }
  for(let j=0;j<6;j++){
    const t=j/7,u=(j+1)/7
    b.floor(corner(t,false),corner(t,true),corner(u,true),corner(u,false),0x809356,4)
  }
  const tip=[corner(6/7,false),corner(6/7,true),corner(1,false)] as const
  if(m)m.tri(...tip,0x809356,4)
  else b.deck.push(...tip.flat())
}
function farmWing(s:SurfaceData,b:LotSurfaces,write?:Lettering){
  const m=b.m,yard=yardY,top=2.675
  // f0758–62. The lower posts sit 2.07 m out from the upper pair.
  // End the paving at the very same riser used by the stair contacts.
  const foot=-3.32,landing=-1.255,step=(landing-foot)/7,lo=-1.37,hi=1.67
  const lead=(u:number):P=>{
    const x=-1344.1+u,z=-52.95-.112687*(x+1363.36)+2.19
    return [x,s.height(x,z)+.095,z]
  }
  for(let j=0;j<32;j++){
    const a=j-12,c=a+1
    const p=farm(a,yard,.12),q=farm(c,yard,.12)
    const d=farm(a,yard+.18,-18.9),e=farm(c,yard+.18,-18.9)
    const f=farm(a,yard,-16.5),g=farm(c,yard,-16.5)
    if(a>=-2&&c<=2){
      const l=farm(a,yard,foot),r=farm(c,yard,foot)
      b.floor(l,r,g,f,0xbab6a9,107)
      if(a===-2)b.floor(p,farm(lo,yard,.12),farm(lo,yard,foot),l,0xbab6a9,107)
      if(c===2)b.floor(farm(hi,yard,.12),q,r,farm(hi,yard,foot),0xbab6a9,107)
    }else b.floor(p,q,g,f,0xbab6a9,107)
    b.floor(f,g,e,d,0xbab6a9,107)
    b.floor(d,e,lead(c),lead(a),0xa9a699,107)
    if(j===0||j===31){
      const t=j?c:a
      const top=j?e:d,foot=j?g:f
      b.wall(farm(t,-.33,-16.5),farm(t,-.33,j?-7.34:.12),yard+.33,0x949080)
      b.quad(top,foot,lift(foot,-2),lift(top,-2.18),0x949080,104,'wall')
      b.quad(top,lead(t),lift(lead(t),-1.4),lift(top,-1.4),0x949080,104,'wall')
    }
  }
  // The old balustraded terrace on the east remains in service. Reach
  // its existing slab without a drop at the end of the parking court.
  const near=farm(20,yard,.12),east=farm(28.55,.327,.12)
  b.floor(farm(20,yard,-4.8),farm(28.55,.327,-4.8),east,near,0xb2ad9f)
  const west=farm(11.53,yard,.12),end=farm(11.53,.327,21.2)
  b.floor(west,near,farm(20,.327,21.2),end,0xc6bcaa)
  b.floor(near,east,farm(28.55,.327,21.2),farm(20,.327,21.2),0xbfb6a5)
  farmReturn(s,b)
  farmArcade(s,b)
  b.wall(farm(-11.65,.33,-.16),farm(11.65,.33,-.16),8.82,0xc27960,106)
  b.wall(farm(11.65,.33,-.16),farm(11.65,.33,15.96),8.82,0xc27960,106)
  b.wall(farm(-11.65,.33,-.16),farm(-11.65,.33,15.96),8.82,0xc27960,106)
  for(let i=0;i<7;i++){
    const v=foot+i*step,w=foot+(i+1)*step,y=yard+.155*(i+1)
    b.floor(farm(lo,y,v),farm(hi,y,v),farm(hi,y,w),farm(lo,y,w),0xc0b9a9,104)
    b.quad(farm(lo,y,v),farm(hi,y,v),farm(hi,y-.155,v),farm(lo,y-.155,v),0x837c71,104)
  }
  b.floor(farm(lo,top,landing),farm(hi,top,landing),farm(hi,top,-.1),farm(lo,top,-.1),concrete)
  for(const t of [lo,hi]){
    const a=farm(t,yard,foot),c=farm(t,top,landing),d=farm(t,top,-.16)
    const l=lift(a,1.61),r=lift(c,1.155),e=lift(d,1.155)
    const lip=m?-.42:0
    b.quad(a,lift(l,lip),lift(r,lip),farm(t,yard,landing),concrete,104,'wall')
    b.wall(farm(t,yard,landing),farm(t,yard,-.16),r[1]-yard+lip,0xada794,104)
    if(m)for(const [u,v] of [[l,r],[r,e]]){
      m.beam(u,v,.194,.125,ivory)
      m.beam(lift(u,-.42),lift(v,-.42),.184,.09,concrete)
      for(const f of [1/3,2/3]){
        const p=interpolate(u,v,f)
        m.pipe(lift(p,-.4),lift(p,-.05),.063,concrete,6)
        m.box(lift(p,-.132),.122,.143,.19,concrete)
      }
    }
    for(const [base,rail] of [[a,l],[c,r],[d,e]]){
      const h=rail[1]+.336-base[1]
      m?.box(lift(base,h/2),.26,h,.26,ivory)
    }
  }
  // f0758–65. Both ends and the return of the cap fix the long axis
  // across the drive. Negative v faces the approaching camera.
  const ux=.192563,uz=.981285
  const stone=(u:number,y:number,v:number):P=>[-1338.244+ux*u-uz*v,y,-48.071+uz*u+ux*v]
  const half=4.276,depth=.984,base=half-.069,inset=depth-.06
  m?.beam(stone(-base,1.924,0),stone(base,1.924,0),2*inset,.59,0xab9981)
  m?.beam(stone(-half,2.258,0),stone(half,2.258,0),2*depth,.079,0xe6dcc8)
  const rim=(i:number,h:number):P=>{
    const t=i*Math.PI/19
    return stone(5.08*Math.cos(t),h,-.65+2.99*Math.sin(t))
  }
  for(let i=0;i<38;i++){
    const a=rim(i,1.804),c=rim(i+1,1.804)
    b.quad(a,c,lift(c,-.244),lift(a,-.244),0xbab4a6,104)
    const center=stone(0,1.82,-.09)
    if(m)m.tri(a,c,center,0x899461,4)
    else b.deck.push(...a,...c,...center)
    m?.beam(a,c,.169,.062,concrete)
  }
  if(!m)for(const sign of [-1,1]){
    const a=sign*base
    b.wall(stone(-base,1.47,sign*inset),stone(base,1.47,sign*inset),2.58,0xb29477)
    b.wall(stone(a,1.47,-inset),stone(a,1.47,inset),1.26,0xb29477)
  }
  if(!m)return
  for(const [x,z] of forecourtCars)m.quad([x-2.16,yard+.01,z-.89],[x-2.16,yard+.01,z+.89],
    [x+2.16,yard+.01,z+.89],[x+2.16,yard+.01,z-.89],0x625c53,107)
  for(let j=0;j<12;j++){
    const z=-46.82+j*.638
    m.beam([-1355.82,yard+.007,z],[-1355.31,yard+.007,z],.044,.017,0x635f56)
  }
  // Trace the stepped silhouette of the stone at 06:20.5. Rounding the
  // shoulders in depth avoids a cut slab end when approaching from east.
  const profile=[.31,.73,1.03,1.62,1.76,1.81,1.95,1.97,2.06,2.09,2.03,1.9,1.49,1.13,.36]
  const rock=(j:number,t:number,rear=false):P=>{
    const i=Math.min(13,Math.floor(j/3)),u=j/3-i
    const y=mix(profile[i],profile[i+1],u*u*(3-2*u))+.035*Math.sin(1.4*j)+.022*Math.cos(3.6*j)
    const x=-3.98+7.85*j/42,v=Math.max(0,(Math.abs(x)-2.88)/1.1)
    const d=.442-.114*t*t*t+.017*Math.sin(Math.PI*t)-.17*v*v+.011*Math.cos(j*1.26+t)
    return stone(x+.026*t*Math.cos(j*2.45),2.292+.935*y*t,rear?d:-d)
  }
  const inks=[0xb18465,0xaf8466,0xad8060,0xb18668,0xa77c5d,0xab8062]
  for(let j=0;j<42;j++){
    for(let i=0;i<4;i++){
      const a=rock(j,i/4),c=rock(j+1,i/4),l=rock(j,(i+1)/4),r=rock(j+1,(i+1)/4)
      m.tri(a,c,r,inks[(j+2*i)%6])
      m.tri(a,r,l,inks[(j*3+i)%6])
      if(j===0||j===41){
        const k=j?42:0
        m.quad(rock(k,i/4),rock(k,i/4,true),rock(k,(i+1)/4,true),rock(k,(i+1)/4),0x987559)
      }
    }
    m.quad(rock(j,1),rock(j+1,1),rock(j+1,1,true),rock(j,1,true),0xb9987c)
    m.quad(rock(j,1,true),rock(j+1,1,true),rock(j+1,0,true),rock(j,0,true),0x957154)
    m.pipe(rock(j,1),rock(j+1,1),.018,0xe4d0ad,4)
    if(j%3===1){
      const vein=(k:number)=>{
        const t=1-k/8
        const p=interpolate(rock(j,t),rock(j+1,t),.48+.33*Math.cos(j*3+k*1.6))
        p[0]+=uz*.018;p[2]-=ux*.018
        return p
      }
      for(let k=0;k<8;k++)m.pipe(vein(k),vein(k+1),.006+.01*m.rand(),0xd3b391,4)
    }
  }
  for(let j=0;j<89;j++){
    const u=-3.96+.0885*j
    m.box(stone(u,2.311+.059*m.rand(),-.56-.24*m.rand()),.086+.055*m.rand(),.083+.075*m.rand(),.115,0xeae5dc)
  }
  write?.(m,'农业工程楼',(u,v)=>stone((2-u)*.68-.158,3.765-.878*v,-.475),0xe5c9a8)
  write?.(m,'农业工程楼',(u,v)=>stone((2-u)*.68-.174,3.779-.878*v,-.49),0xa32740)
  for(let j=0;j<5;j++){
    const u=(j-2.5)*3.14
    const a=u+.34,c=u+2.78
    for(const y of [2.78,6.57]){
      if(j===2&&y<4){
        const mid=(a+c)*.5
        m.quad(farm(a,top,-.26),farm(c,top,-.26),farm(c,5.28,-.26),farm(a,5.28,-.26),0x262b31)
        m.beam(farm(a,4.89,-.31),farm(c,4.89,-.31),.129,.091,0x473831)
        for(const u of [a,mid,c])m.pipe(farm(u,top,-.315),farm(u,5.29,-.315),.061,0x48413b,4)
        for(const u of [mid-.163,mid+.163])m.pipe(farm(u,3.45,-.391),farm(u,4.04,-.391),.032,steel,6)
        m.beam(farm(a-.09,5.343,-.314),farm(c+.09,5.343,-.314),.25,.126,0x743f38)
        for(const sign of [-1,1]){
          const leaf=(k:number,h:number)=>farm(mid+sign*(1.219-.52*k),h,-.34-.844*k)
          m.quad(leaf(0,top),leaf(1,top),leaf(1,4.88),leaf(0,4.88),0x3e4243)
          for(const t of [0,.5,1])m.pipe(leaf(t,top),leaf(t,4.88),.038,shadow,4)
          for(const t of [top,3.17,4.85])m.beam(leaf(0,t),leaf(1,t),.062,.065,shadow)
        }
        continue
      }
      if(j===3&&y<4)for(let k=0;k<4;k++)m.beam(farm(a,4.98+k*.072,-.278),farm(c,4.98+k*.072,-.278),.097,.061,0x765c4a)
      m.quad(farm(a,y,-.23),farm(c,y,-.23),farm(c,y+1.985,-.23),farm(a,y+1.985,-.23),0x364044)
      m.beam(farm(a-.09,y-.056,-.27),farm(c+.09,y-.056,-.27),.169,.119,0xa96751)
      for(const t of [a,a+.773,a+1.67,c])m.pipe(farm(t,y,-.27),farm(t,y+2,-.27),.053,0x59463a,4)
      m.beam(farm(a,y+1.55,-.262),farm(c,y+1.55,-.262),.069,.078,0x59463a)
    }
  }
  for(let j=0;j<3;j++){
    const v=1.37+j*3.735,V=v+2.78
    for(const y of [5.53,6.37])m.beam(farm(11.805,y,v-.12),farm(11.805,y,V+.12),.129,.09,concrete)
    for(const w of [v-.075,V+.075])m.pipe(farm(11.814,5.52,w),farm(11.814,6.37,w),.056,concrete,4)
  }
  m.beam(farm(-11.81,8.835,-.55),farm(11.81,8.835,-.55),.61,.457,0x253d4d)
  for(let j=0;j<3;j++){
    const v=1.37+j*3.735,V=v+2.78
    for(const y of [2.78,6.57]){
      m.quad(farm(11.71,y,v),farm(11.71,y,V),farm(11.71,y+1.98,V),farm(11.71,y+1.98,v),0x343d43)
      m.beam(farm(11.745,y+1.54,v),farm(11.745,y+1.54,V),.07,.091,0x494038)
      for(const a of [v,v+.8,V-.8,V])m.pipe(farm(11.742,y,a),farm(11.742,y+1.98,a),.058,0x473b30,4)
    }
    m.beam(farm(11.73,5.95,v-.48),farm(11.73,5.95,V+.48),.13,1.025,ivory)
    m.beam(farm(11.74,5.057,v-.45),farm(11.74,5.057,V+.45),.149,.488,0x355562)
  }
  m.beam(farm(12.034,8.835,.04),farm(12.034,8.835,16.21),.48,.457,0x273c4f)
  for(const side of [false,true]){
    const q=(a:number,h:number,d=0)=>side?farm(12.319+d,h,8+a):farm(a,h,-.89-d)
    const n=side?7:10
    for(let j=-n;j<n;j++){
      const u=j*1.121+.56
      m.beam(q(u-.28,8.844),q(u+.28,8.844),.028,.223,0x1e4c47)
      for(const sign of [-1,1]){
        const t=u+sign*.377
        m.quad(q(t-.093,8.835,.01),q(t,8.68,.01),q(t+.093,8.835,.01),q(t,8.99,.01),0xd8c39f)
      }
    }
    // Red rafter tails below the blue-green tie beam and green tile drip.
    for(let j=-4*n;j<=4*n;j++){
      const u=j*.281,f=Math.max(0,Math.abs(u)/(n*.281*4)-.61),h=9.508+2.27*f*f
      m.beam(q(u,h-.31,.07),q(u,h,side?.917:1.2),.151,.149,0x944335)
    }
  }
}

// Rebuild the former contacts only for a save on the revised lane.
// The street shared a few cut cells with the foot of the old flight.
const formerSoles=new WeakMap<SurfaceData,{lane:Float32Array;court:Float32Array;height:(x:number,z:number)=>number}>()
function priorContacts(s:SurfaceData){
  const cached=formerSoles.get(s)
  if(cached)return cached
  const t=s.west!.survey,cut=new Map<number,number>(),fall=.044
  for(let x=-1300;x<=-1264;x+=2)for(let z=-118;z<=-86;z+=2){
    const k=(z-t.shape.z)/2*t.cols+(x-t.shape.x)/2,h=t.grid[k]
    const y=Math.round(100*stairBed(x,z,h*.01,fall))
    if(y!==h)cut.set(k,h-y)
  }
  const height=(x:number,z:number)=>t.height(x,z,t.grid,cut)
  const prior:SurfaceData=Object.create(t,{height:{value:height}})
  const deck:number[]=[]
  let lane=new Float32Array()
  roads(prior,()=>undefined,(_,v)=>{lane=new Float32Array(v)})
  gallery(prior,new LotSurfaces(undefined,deck,[]),undefined,fall)
  const contacts={lane,court:new Float32Array(deck),height}
  formerSoles.set(s,contacts)
  return contacts
}

// Return the old support Y. The caller still has to match the saved
// sole and check clearance at the current face. Skip ambiguous edges.
export function priorEngineeringSole(s:SurfaceData,x:number,z:number,levels=s.levels(x,z)){
  if(!s.west?.court||x<=-1300||x>=-1264||z<=-118||z>=-62)return
  if(levels.length===1&&levels[0].id.startsWith('surface.ground.')){
    // Only the last six metres of 865860591.0 run on the roadbed
    // alone. Stay inside the lane and stop at the crossing.
    const dx=x+1285.76,dz=z+81.55,l=Math.hypot(6.25,14.9)
    const t=(6.25*dx+14.9*dz)/l,d=(14.9*dx-6.25*dz)/l
    if(t<10||t>=l||Math.abs(d)>2.2)return
    const old=s.west.survey.height(x,z)
    if(levels[0].y-old>.025001)return old
    return
  }
  const visible=levels.filter(q=>!q.id.startsWith('surface.ground.'))
  if(visible.length!==1)return
  const {id,y}=visible[0]
  const road=id.startsWith('surface.hs2-engineering-road-')
  if(!road&&(!id.startsWith('surface.hs2-engineering-deck-')||z<=stairNorth||z>=stairSouth))return
  if(y>=mid-.001||y<s.height(x,z)-.005)return
  const prior=priorContacts(s),p=road?prior.lane:prior.court
  let old=formerSole(p,x,z)
  if(old===undefined)return
  // SurfaceData.levels coalesces samples at the end of the taper.
  const floor=prior.height(x,z)
  if(road&&Math.abs(old-floor)<.005)old=floor
  if(y-old>.025001)return old
}

export function build(s:SurfaceData,lot:Factory,place?:Place,write?:Lettering){
  roads(s,lot,place,true)
  const deck:number[]=[],walls:number[]=[]
  const zone=(p:P,label:string)=>new LotSurfaces(lot(p,label),deck,walls)
  const rotunda=zone([cx,4,cz],'工程学院 · 弧形玻璃门厅')
  roundHall(s,rotunda,write)
  island(s,rotunda)
  const stairs=zone([-1304,6,-107],'工程学院 · 台阶与架空连廊')
  gallery(s,stairs,write)
  bend(s,zone([-1279,1,-70],'淮河西路 · 花窗墙与工程学院题名石'),write)
  farmWing(s,zone([-1340,2,-36],'农业工程楼 · 北入口与题名石'),write)
  if(deck.length)place?.('hs2-engineering-deck',deck,true)
  if(walls.length)place?.('hs2-engineering-wall',walls)
}
