// SPDX-License-Identifier: MIT
// The two original Huashan links run in opposite directions. Use a single
// local frame for the asphalt, kerbs, entrance paths and the shop fronts.
import type {Lot} from '../view/xiyuanWest'
import type {Place} from './huashanGate'
import type {SurfaceData} from './surface'
import {approach,local,roadLevel} from './hs2Survey'
import {apronBack,apronEdge,apronFoot,apronPoint} from './hs2Apron'
import {roadPoint} from './huashanAvenue'
import {entranceSill,entranceContacts} from './xiyuanPortal'
import {hall16Walk} from './huashanSixteen'
import {returnRoad} from './huashanReturn'
type P=[number,number,number]
type Ink=(m:Lot,text:string,p:(u:number,v:number)=>P,c:number)=>void
type Quad=(a:P,b:P,c:P,d:P,col:number,k?:number)=>void
const up=([x,y,z]:P,h:number):P=>[x,y+h,z]
const blend=(n:number)=>{const a=Math.min(1,Math.max(n,0));return a*a*(3-2*a)}
const lerp=(a:number,b:number,t:number)=>a+(b-a)*t
const profile=[
  [5,-2.13,2.28,7.14],[10,-2.28,2.06,6.89],[17,-2.47,1.89,6.42],
  [21,-2.62,1.67,5.98],[26,-2.77,1.47,5.71],[32,-2.98,1.24,5.46],
  [44,-3.24,.99,5.22],[54,-3.32,.945,5.21],[65,-3.19,1.075,5.34],
  [75,-2.67,1.595,5.86],[82.72,-2.21,1.935,6.08],[87.64,-2.14,2.025,6.19],
  [92.56,-2.23,1.98,6.19],[97.48,-2.46,1.75,5.96],
  [102,-2.76,1.33,5.42],[105,-2.93,1.14,5.21],[109,-2.95,1.12,5.19],
  [113,-2.91,1.15,5.21],[116,-2.72,1.28,5.28],[119,-2.51,1.49,5.49],
  [124,-2.25,1.96,6.16],[130,-2.09,2.13,6.37],[135,-2.04,2.38,6.85]
]
function edges(s:number){
  const j=profile.findIndex(r=>r[0]>s)
  const i=j>0?j-1:j===0?0:profile.length-2
  const a=profile[i],b=profile[i+1],f=Math.max(0,Math.min(1,(s-a[0])/(b[0]-a[0])))
  return [lerp(a[1],b[1],f),lerp(a[2],b[2],f),lerp(a[3],b[3],f)]
}
// Remove only the old paint and seam under the joined pave. The original
// approach grades, source IDs, facades and their contact plates stay put.
export function avenueUnderlay(s:number,t:number,red:number){
  if(s<6||s>133.9||t< -4.22||t>7.3)return false
  // A037. The former diagonal brick edge and its two trim strips end
  // inside the new carriageway, just short of the west stair entrance.
  if(s>13.52&&s<17.82&&t> -2.62&&t< -.26&&(red===72||red===114||red===123))return true
  if(![32,48,106,172,177,187,7,27].includes(red))return false
  const [l,,r]=edges(s)
  return t>l-.13&&t<r+.21
}
const access=(s:number)=>s<7.2||(s>16.47&&s<24.15)||(s>25.49&&s<36.51)||
  (s>53.99&&s<101.51)||
  (s>112.99&&s<127.51)||s>131.99
// The contacts pass runs before SurfaceData.west is assigned. Limit the
// amended pavement to the same authored courtyard release as WestGrade.
const surveyed=(s:SurfaceData)=>s.west?.court??
  s.layers?.fit?.file.sha256==='de5e09c3a8095a6c2f332d2a9a5c59ab8fa8ecf42392033f1197da7b01cf70ba'
function withinBank(a:P,b:P,c:P,d:P){
  const x=(a[0]+b[0]+c[0]+d[0])*.25,z=(a[2]+b[2]+c[2]+d[2])*.25
  const [k,t]=approach(x,z)
  return k>=-15&&k<=76.3&&(roadLevel(x,z)!==undefined||
    k>=-12.3&&k<13.66&&t>=4.12&&t<apronEdge||
    t>=-10.35&&t<4.12&&k<=51.49||t>=-5.9&&t<4.12&&k<=72.95)
}
const pink=0xb68973
const addedBoxes:[[number,number],...[number,number][]]=[
  [107.55,1.128],[113.64,1.184],[119.68,1.55],[125.05,2.01],
  [54.37,-4.23],[55.74,-4.23],[58.44,-4.19],[61.73,-4.16],[65.02,-4.07],
  [69.15,-3.94],[73.54,-3.52],[76.68,-3.32]
]
type Trail=(s:number,t:number,h?:number)=>P
const paver=(d:SurfaceData):Trail=>(s,t,h=.111)=>roadPoint(d,s,t,h)
// Match the paving joints and the approach decks at the very same
// edge samples, including the original travel line at zero offset.
function jointSection(s:number,i:number,l:number,r:number){
  const [m,n]=s<12?[5,10]:[17,22]
  return i<m?lerp(l,0,i/m):lerp(0,r,(i-m)/n)
}
// Fill only the two carriageway joints. Bake the very same vertices into
// both the visible paving and its contact surface. The far slab arrives
// at an angle, so its last two edges both meet the outgoing road.
function avenueJoints(data:SurfaceData,start:Quad,end=start){
  const band=(quad:Quad,p:(i:number,k:number)=>P,n:number,rows:number,col:number)=>{
    let a=Array.from({length:n+1},(_,i)=>p(i,0))
    for(let j=1;j<=rows;j++){
      const b=a.map((_,i)=>p(i,j/rows))
      for(let i=0;i<n;i++)quad(a[i],a[i+1],b[i+1],b[i],col,104)
      a=b
    }
  }
  // Taper the first 111 mm over three metres to meet the original bed.
  const [x,,z]=edges(6)
  band(start,(i,k)=>roadPoint(data,3+3*k,jointSection(6,i,x,z),.111*blend(k)),15,8,data.west?.court?0x626568:0xa6a29b)
  // Match the .325 m pitch and 22 transverse cuts of returnSlabs().
  const {main}=returnRoad(data),[l,,r]=edges(134)
  const near=(i:number)=>roadPoint(data,134,jointSection(134,i,l,r),.111)
  const far=(i:number)=>i<17?main(257+.325*(25+i),4.1):main(270.65,4.1-8.2*(i-17)/22)
  const joint=(i:number,k:number):P=>{
    const a=near(i),b=far(i),x=lerp(a[0],b[0],k),z=lerp(a[2],b[2],k)
    return [x,data.height(x,z)+lerp(.111,.102,k),z]
  }
  band(end,joint,39,14,0xa9a7a0)
  // The last legacy zebra bar partly spanned open roadbed. Close the
  // narrow shoulder to the actual tan paving edge, then tie its last
  // two cuts into the dropped kerb at the end of streetPanels14().
  const turn=257+.325*25
  const toe=2.154-.012*(turn-257)
  const outer=main(turn,toe+2.665,.038),inner=main(turn,1.78+2.665,.036)
  band(end,(i,k)=>{
    if(i===2)return joint(0,k)
    const a=roadPoint(data,134,i===0?-2.404:-2.214,.124),b=i===0?outer:inner
    const x=lerp(a[0],b[0],k),z=lerp(a[2],b[2],k)
    const drop=.102+.022*blend(1-7*k)
    return [x,data.height(x,z)+lerp(drop,i===0?.14:.138,blend(6*k-5)),z]
  },2,14,0xbab5a9)
}
// Replace three 0.5 m asphalt rows with one continuous raised strip.
// Match the original contact sections on both ends. The short alternating
// panels sit on a low rounded crown, like the Ziwei West rubber crossing.
const stripStart=125,stripEnd=126.5
function stripRow(at:Trail,s:number,rise=0){
  const [l,,r]=edges(s)
  const left=at(s,l),mid=at(s,0),right=at(s,r)
  return (t:number,h=rise):P=>{
    const p=at(s,t)
    p[1]=t<0?lerp(mid[1],left[1],t/l)+h:lerp(mid[1],right[1],t/r)+h
    return p
  }
}
function stripNodes(at:Trail,s:number,rise=0){
  const [l,,r]=edges(s),p=stripRow(at,s,rise)
  // Keep a node at t=0 for the two original drive panels.
  const lane=Array.from({length:24},(_,i)=>p((i-6)*(i<6?.33:.355)))
  return [p(l,0),...lane,p(r,0)]
}
function crossingStrip(at:Trail,quad:Quad,asphalt:number){
  const row=(j:number)=>stripNodes(at,j===-6?stripStart:j===6?stripEnd:125.826+.108*j,.024*Math.cos(j*Math.PI/12)**2)
  let a=row(-6)
  for(let j=-6;j<6;j++){
    const b=row(j+1)
    for(let i=0;i<25;i++){
      const panel=i>0&&i<24&&j>=-2&&j<2
      quad(a[i],a[i+1],b[i+1],b[i],panel?(i%2?0x484743:0xd6ac4f):asphalt,panel?105:104)
    }
    a=b
  }
}
function paving(data:SurfaceData,quad:Quad){
  avenueJoints(data,quad)
  const at=paver(data),asphalt=data.west?.court?0x626568:0xa6a29b
  crossingStrip(at,quad,asphalt)
  for(let i=12;i<268;i++){
    const a=i*.5,b=a+.5,[l,c,r]=edges(a),[L,C,R]=edges(b)
    // Each side is gridded across the carriageway as well as along it.
    if(a<stripStart||a>=stripEnd)for(const side of [0,1]){
      const x0=side?c:l,x1=side?r:c,z0=side?C:L,z1=side?R:C
      const start=a===stripEnd?stripRow(at,a):(t:number)=>at(a,t)
      const end=b===stripStart?stripRow(at,b):(t:number)=>at(b,t)
      for(let j=0;j<5;j++){
        const p=(k:number)=>start(lerp(x0,x1,k/5))
        const q=(k:number)=>end(lerp(z0,z1,k/5))
        quad(p(j),p(j+1),q(j+1),q(j),asphalt,104)
      }
    }
    for(const side of [-1,1]){
      // Keep the original recess in front of the low Xiyuan entrance.
      if(side>0&&a<121)continue
      const e=side>0?r:l,f=side>0?R:L
      const lip=side>0?.106:kerbTop(a,a+.25)-.111,lipB=side>0?lip:kerbTop(b,a+.25)-.111
      const start=at(a,e),finish=at(b,f),u=up(start,lip),v=up(finish,lipB)
      quad(up(start,-.073),u,v,up(finish,-.073),0x9b988f,104)
      const w=side>0?(a<84?.54:a<101?.6:.46):marketWidth(a)
      const p=at(a,e+side*w,.111+lip),q=at(b,f+side*(side>0?w:marketWidth(b)),.111+lipB)
      quad(u,p,q,v,i%4===2?0xbbb8ad:0xc2beb3,106)
      quad(v,q,up(q,-.162),up(v,-.162),0xa19c91,104)
      quad(p,up(p,-.194),up(q,-.194),q,0x978d80,104)
      if(side>0||access(a+.25)||a>=101&&a<117)continue
      const height=.34+.13*blend((45-a)/19)
      const h=up(p,height),k=up(q,height)
      quad(p,h,k,q,pink,106)
      const p2=at(a,e-w-.22,.111+lip+height),q2=at(b,f-w-.22,.111+lip+height)
      quad(h,p2,q2,k,0xd9b39c,106)
      quad(p2,up(p2,-height-.18),up(q2,-height-.18),q2,0x885c4e,106)
      // The soil returns to the surveyed bank in less than a metre.
      // The verge ends at the two cheeks of the double stair. Taper its
      // last half-metre into the brick cap instead of exposing a green fin.
      const far=a===24.5?up(p2,-.035):at(a,e-w-1.04,-.024)
      const other=b===16.5||b===25.5?up(q2,-.035):at(b,f-w-1.04,-.024)
      if(a<44||a>=54)quad(up(p2,-.035),far,other,up(q2,-.035),0x747d46,4)
    }
  }
}
// In the return footage the walkway stays next to the road while the
// parked scooters stand behind it. Use the same graded cross-section for
// paint, tyre seats and collision geometry, including the lowered entries.
const kioskWidth=(s:number)=>s<26?9.15+(26-s)*.655:lerp(9.15+.019*(s-26),7.343,blend((s-103.76)/1.46))-.52*blend((s-114.23)/1.15)
const kioskGrade=(s:number)=>.104*blend((s-12)/4)*(1-blend((s-99)/6))+.014
const kioskEntry=(s:number)=>Math.max(blend((s-71.5)/1.55)*blend((76-s)/1.42),blend((s-94.5)/1.48)*blend((99-s)/1.51))
function kioskPoint(data:SurfaceData,s:number,e:number,k:number):P{
  const t=lerp(e,kioskWidth(s),k),p=roadPoint(data,s,t,.111+kioskGrade(s))
  const edge=roadPoint(data,s,e,.111+kioskGrade(s))[1]
  const pad=blend((s-67)/4)*blend((102-s)/3)
  // Longitudinal clear width remains over 1.6 m at the tightest bay.
  const entry=kioskEntry(s)*(1-blend((t-e)/1.45))
  const y=lerp(p[1],edge-.014*(t-e)-.091*entry,pad)
  const grade=2.178+.32*blend((s-103.76)/1.46)
  p[1]=lerp(y,grade,blend((k-.7)/.3))
  return p
}
function dormPad(data:SurfaceData,s:number,k:number):P{
  const l=edges(s)[0]-1.076
  if(surveyed(data)){
    const p=roadPoint(data,s,apronBack)
    p[1]=s>75?lerp(3.46,marketSection(data,77,false).point(l-apronBack)[1],blend((s-75)/2)):3.46
    return apronPoint(s,k,p)
  }
  const t=lerp(l,apronBack,k),p=roadPoint(data,s,t)
  const road=roadPoint(data,s,l,.124)[1]
  // B143: the level bike apron continues back under the shelter.
  // The only rise is on the open approach, before the parked wheels.
  const depth=lerp(7.32,10.375,blend((s-54)/4))
  const f=Math.max(0,Math.min(1,(l-t)/(l+depth)))
  const lip=lerp(road,3.46,f+.082*f*(1-f))
  p[1]=s>75?lerp(lip,marketSection(data,77,false).point(l-t)[1],blend((s-75)/2)):lip
  return p
}
function parkingSeat(data:SurfaceData,s:number,t:number){
  const right=t>0
  const e=right?edges(s)[2]:surveyed(data)?apronFoot(s).t:edges(s)[0]-1.076
  const max=right?kioskWidth(s):apronBack
  const f=(t-e)/(max-e),n=right?6:12,k=Math.floor(f*n)
  const section=(i:number)=>right?kioskPoint(data,s,e,i/n):dormPad(data,s,i/n)
  return [roadPoint(data,s,t)[0],lerp(section(k)[1],section(k+1)[1],f*n-k),roadPoint(data,s,t)[2]] as P
}
const rowsRear=[
  // Two groups on the arcade side of the continuous footpath.
  [77.05,8.603,.11,0x252f33],[78.10,8.653,.19,0x454f52],[79.16,8.641,-.147,0xb9b0a2],
  [80.19,8.649,.24,0x676a67],[81.27,8.704,.09,0x443b36],[82.53,8.75,-.204,0xbbbcab],[83.66,8.79,.02,0x353135],
  [85.02,8.71,.19,0x4d4948],[86.17,8.774,-.07,0x373639],[87.21,8.875,.19,0xccb9aa],
  [88.25,8.735,.24,0x24262a],[89.42,8.871,.04,0x41434a],[90.56,8.85,-.21,0x7d8588],[91.67,8.86,.18,0x343333],
  // The upper line in front of 16 is separated from the storefront
  // by its own aisle. Do not use the live motor pool for static parking.
  [59.38,-11.77,3.05,0x517580],[60.52,-11.79,3.01,0xcbd3cd],[61.65,-11.92,3.15,0x658991],
  [62.82,-11.94,3.07,0x739cae],[63.95,-11.89,3.28,0x638798],[65.1,-11.75,3.05,0x486372],[66.27,-11.68,3.18,0x4e757e],
  [68.47,-11.58,3.25,0x323430],[69.58,-11.57,3.08,0x55575a],[70.68,-11.43,3.07,0x232427],
  [71.68,-11.48,3.23,0x656764],[72.77,-11.48,3.27,0x3d4345],[73.76,-11.43,3.11,0xcbc2b3],[74.83,-11.54,3.32,0x36373b]
] as const
// The original support outline under the old frontage is sunk. Keep both
// the asphalt and the new footway continuous up to the moved thresholds.
function pavement(data:SurfaceData,quad:Quad,contacts=false){
  entranceSill(s=>kioskPoint(data,s,edges(s)[2],1),quad)
  const at=paver(data)
  const point=(s:number,e:number,k:number)=>kioskPoint(data,s,e,k)
  for(let i=24;i<242;i++){
    const a=i/2,b=a+.5,r=edges(a)[2],R=edges(b)[2]
    const u=point(a,r,0),v=point(b,R,0)
    if(contacts){
      quad(at(a,2.04,.111),at(a,r,.111),at(b,R,.111),at(b,2.04,.111),0)
    }else{
      quad(up(u,-.166),u,v,up(v,-.166),0xa7a39a,104)
      const p=point(a,r,.051),q=point(b,R,.051)
      quad(up(u,.006),up(p,.006),up(q,.006),up(v,.006),0xd4cebf,106)
    }
    for(let k=0;k<6;k++){
      const p=point(a,r,k/6),q=point(b,R,k/6)
      const f=point(a,r,(k+1)/6),g=point(b,R,(k+1)/6)
      const bed=(a>24&&a<26||a>=44&&a<46||a>59&&a<61||a>=75&&a<76)&&k<2
      const bay=a>=76&&a<94.5&&k>=3
      quad(p,f,g,q,bed?0x858d52:bay?i%4===1?0xbcb7ac:0xc1bcb0:(i+k)%7===0?0xc3bfb4:0xd0ccbf,bed?4:106)
      if(!contacts&&bay&&k===3){
        quad(up(p,.005),up(point(a,r,.514),.005),up(point(b,R,.514),.005),up(q,.005),0xe7e0cb,105)
      }
      if(!contacts&&k===5)quad(f,up(f,-.685),up(g,-.685),g,0xb7a592,106)
    }
  }
}
function lines(m:Lot){
  const at=paver(m.grade.surface)
  const stripe=(a:number,b:number,t:number,v:number,w:number,c:number)=>{
    if(m.grade.court&&a<79.66)return
    m.quad(at(a,t-w/2,.127),at(a,t+w/2,.127),at(b,v+w/2,.127),at(b,v-w/2,.127),c,105)
  }
  const yellow=0xf4d57f,white=0xefece3
  for(let i=14;i<266;i++){
    const a=i/2,b=a+.5,[l,c,r]=edges(a),[L,C,R]=edges(b)
    if(!(a>81&&a<106&&i%8>2)&&!(a>=125&&a<131))stripe(a,b,c,C,.117,yellow)
    if(!access(a+.25)||a>77&&a<102||i%5<2)stripe(a,b,l+.17,L+.17,.088,yellow)
    if(a>11&&a<124.5&&!(a<25&&i%5>1))stripe(a,b,r-.16,R-.16,.084,yellow)
  }
  for(const [s,k] of [[66.6,-1],[75.3,1],[88.4,-1],[103.21,1],[124.92,1]]){
    const [l,c,r]=edges(s)
    stripe(s,s+.118,(c+(k<0?l+.19:r-.14))/2,(c+(k<0?l+.19:r-.14))/2,
      k<0?c-l-.19:r-c-.14,yellow)
  }
  for(let i=0;i<10;i++){
    const t=-1.64+i*.834
    stripe(129.5,132.25,t,t+.10,.438,white)
  }
  // The turn arrow stays inside the eastern lane before the crossing.
  const arrow=(s:number,t:number,sgn:number)=>{
    const q=(x:number,z:number)=>at(s+sgn*x,t+sgn*z,.136)
    m.quad(q(-1.49,-.127),q(-1.49,.127),q(.51,.127),q(.51,-.127),white,105)
    m.tri(q(.36,-.444),q(.36,.444),q(1.43,0),white,105)
    m.quad(q(-.855,0),q(-.686,0),q(-.143,.682),q(-.395,.682),white,105)
    m.tri(q(-.645,.612),q(-.192,1.2),q(.09,.612),white,105)
  }
  arrow(121.91,3.955,1)
}
// B143–145. Re-seat the row along the back of the low walk. Keep the
// scooter aisle open and the existing white boxes at the gable end.
function apronBox(s:number){
  if(s<58||s>74)return
  const foot=apronFoot(s)
  return {t:foot.t+.32,h:foot.height-.022}
}
function planters(m:Lot){
  const p=paver(m.grade.surface)
  for(const [s,offset] of addedBoxes){
    const box=m.grade.court?apronBox(s):undefined
    if(m.grade.court&&s<79.66&&!box)continue
    const t=box?.t??offset,h0=box?.h??(p(s,t)[1]+(t<0?.092:0))
    const q=(i:number,j:number,h:number):P=>{
      const [x,,z]=p(s+i,t+j);return [x,h0+h,z]
    }
    const rim=(w:number,d:number,h:number)=>[q(-w,-d,h),q(-w,d,h),q(w,d,h),q(w,-d,h)]
    m.finishKind=105
    const a=rim(.41,.186,.008),b=rim(.445,.224,.457)
    for(let i=0;i<4;i++){
      const j=(i+1)%4
      m.quad(a[i],a[j],b[j],b[i],i%2?0x737783:0x7e8590)
      m.beam(b[i],b[j],.032,.042,0x9f9f9c)
    }
    m.solid(rim(.421,.198,.375),.048,0x473929)
    for(let j=0;j<15;j++){
      const u=(m.rand()-.5)*.762,v=(m.rand()-.5)*.315,h=.69+.27*m.rand()
      m.plant(q(u,v,.411),.337+.258*m.rand(),j%2?2:5)
      m.pipe(q(u,v,.418),q(u,v,h),.008,0x6b7938,4)
      for(let n=0;n<3;n++){
        const a=m.rand()*6.283,u0=u+.08*Math.cos(a),v0=v+.05*Math.sin(a)
        const w=q(u0,v0,h+.025*m.rand()),c=[0xdc4559,0xd63260,0xef6787,0xedb457,0xe9d680][j%5]
        for(let k=0;k<4;k++){
          const leaf=(f:number)=>q(u0+.052*Math.cos(f),v0+.048*Math.sin(f),h+.045)
          m.tri(w,leaf(a+k*1.57),leaf(a+(k+1)*1.57),c,93)
        }
      }
    }
  }
}
// end points of the existing four dormitory gables in hsnorth and
// hsyard. The long faces keep their original balconies and roof lines.
const gables=[
  [7.0,-17.16,14.35,-11.35,3.55,5.8,18],
  [39.24,-16.54,46.72,-10.64,3.45,5.8,17],
  [82.36,-16.72,87.6,-12.79,6.13,8.36,16],
  [110.13,-15.64,118.2,-9.66,2.42,6.87,15],
  [145.15,-16.39,153.14,-10.74,3.05,6.9,14]
]
type Plane=(u:number,y:number,d?:number)=>P
const span=(data:SurfaceData,s:number,t:number,x:number,z:number)=>{
  const size=Math.hypot(x-s,z-t),c=(x-s)/size,v=(z-t)/size
  const at:Plane=(u,y,d=0)=>{
    const [a,,b]=roadPoint(data,s+c*u-v*d,t+v*u+c*d)
    return [a,y,b]
  }
  return {at,size}
}
const shop=[[77.5,-9.47,83.5,-4.97],[83.5,-4.97,87.34,-10.09],[87.34,-10.09,91.18,-15.21]]
function shopWall(data:SurfaceData,index:number){
  const [a,b,c,d]=shop[index]
  return span(data,a,b,c,d)
}
function sections(m:Lot,p:Plane){
  const face=(u:number,v:number,a:number,b:number,d:number,k:number,f=105)=>{
    m.quad(p(u,a,d),p(v,a,d),p(v,b,d),p(u,b,d),k,f)
  }
  const rib=(u:number,v:number,a:number,b:number,d:number,k:number,back=.003)=>{
    m.solid([p(u,a,d),p(v,a,d),p(v,a,back),p(u,a,back)],b-a,k)
  }
  return {face,rib}
}
function trim(m:Lot,write?:Ink){
  const data=m.grade.surface
  for(const [s,t,x,z,lo,hi,no]of gables){
    if(no===14||no===16)continue // beyond the active subpage
    const {at:p,size:w}=span(data,s,t,x,z)
    const {face,rib}=sections(m,p)
    // Shallow high lights line the published brown foundation. Their
    // bases are blind below the high lawn, particularly at number 16.
    const sill=Math.max(lo+.41,hi-1.98),head=hi-.236
    face(.012,w-.012,no>=17?1.35:lo-.12,sill,.061,0xb8917f,106)
    if(no>=17){
      for(const a of [0,w])m.quad(p(a,1.34,.06),p(a,lo+.149,.06),p(a,lo+.149,-7.91),p(a,1.34,-7.91),0xaf8973,106)
      rib(.012,w-.012,lo-.247,lo-.093,.143,0xd9d8cc,-.116)
    }
    rib(-.015,w+.015,sill-.075,sill+.057,.134,0xe6dfce,-.094)
    const n=Math.round((w-.54)/.824)
    for(let i=0;i<n;i++){
      const u=.19+(w-.38)*i/n,v=.19+(w-.38)*(i+1)/n
      face(u,v,sill+.048,head,.079,i%4===0?0x515a5b:i%3===0?0x555e5a:0x474d4b)
      rib(u-.021,u+.026,sill+.02,head,.115,0xc3c7bd,.067)
      face(u+.042,u+.077,sill+.228,head-.084,.091,0x92958c)
    }
    rib(.12,w-.12,head-.376,head-.323,.135,0xb5b8ae,.068)
    rib(0,w,head,hi-.06,.157,0xe6e1d1,-.1)
    for(const u of [.084,w-.084])rib(u-.081,u+.081,lo,hi,.153,0xece8dc,-.07)
    if(no===18)continue
    const u=w*(no===15 ? .395:.48),h=hi+(no===15?3.616:3.49),r=.397,raise=no===15 ? .158:0
    const ring=(a:number,size:number,d:number)=>p(u+size*Math.cos(a),h+size*Math.sin(a),d+raise)
    for(let i=0;i<32;i++){
      const a=i*Math.PI/16,b=(i+1)*Math.PI/16
      m.quad(ring(a,r+.036,.219),ring(b,r+.036,.219),ring(b,r,.226),ring(a,r,.226),0xf1eee5,105)
      m.tri(p(u,h,.226+raise),ring(a,r,.226),ring(b,r,.226),0x334f85,105)
    }
    write?.(m,String(no),(i,j)=>p(u+(i-.5)*.336,h+(.5-j)*.52,.24+raise),0xf1f3ee)
  }
}
function market(m:Lot,write?:Ink){
  const data=m.grade.surface
  for(let k=0;k<shop.length;k++){
    const {at:p,size:w}=shopWall(data,k)
    const {face,rib}=sections(m,p)
    const base=shopLevel,top=6.24
    const ochre=k!==1?0xaf372d:0xe89838,glass=[0x3d4240,0x504f44,0x51483e,0x343b3e,0x424a46]
    face(0,w,1.75,base,.049,0xc0907a,106)
    face(0,w,base,top,.063,0xd6caba,106)
    for(let i=0;i<8;i++){
      const x=.225+(w-.45)*i/8,y=.225+(w-.45)*(i+1)/8
      face(x,y,base+.13,5.439,.098,glass[i%5])
      face(x+.107,x+.168,base+.233,5.323,.106,0x948e7c)
      rib(x-.032,x+.032,base+.095,5.476,.138,0xaeaea7,.067)
      if(!(i===3||i===4)){
        const c=i%3===0?0xbf703c:i%3===1?0x6d7f58:0x43576c
        face(x+.075,y-.074,4.05,4.928,.127,c)
        for(let j=0;j<3;j++)face(x+.15,y-.178,4.72-.093*j,4.747-.093*j,.133,j?0xdacfaa:0xe7d7b1)
      }
    }
    if(k===1){
      // Open service hatch, orange counter and the pale menu panels.
      face(.248,w-.25,base+.117,5.402,.146,0xe9ddbe)
      face(.82,4.223,4.118,5.292,.157,0x443a2d)
      face(.978,4.048,4.239,5.069,.168,0x746553)
      rib(.83,4.268,base+.084,4.225,.286,0xe58334,.109)
      rib(.784,4.327,4.22,4.288,.372,0x6c523f,.075)
      rib(.816,2.49,4.349,4.978,.214,0x3b352e,.187)
      for(let i=0;i<5;i++){
        const s=2.69+i*.282
        face(s,s+.233,4.73,5.076,.195,[0xd7ca8a,0xecc887,0xc67141][i%3])
      }
      face(4.472,5.996,base+.139,5.374,.159,0xe5be5f)
      for(const u of [4.788,5.413]){
        const p0=p(u,4.44,.173)
        for(let i=0;i<20;i++){
          const at=(j:number)=>p(u+.31*Math.cos(Math.PI*j/10),4.44+.308*Math.sin(Math.PI*j/10),.18)
          m.tri(p0,at(i),at(i+1),0xf4d789,105)
        }
      }
      rib(.362,.807,base-.013,5.4,.269,0xe7ddcc,-.09)
    }else if(k===2){
      face(.28,3.141,base+.118,5.415,.148,0xb34535)
      face(.433,3.014,base+.29,5.312,.157,0xe7bd65)
      face(.507,2.996,4.273,5.227,.166,0x82516b)
      for(let j=0;j<3;j++){
        const a=1.06+j*.58
        face(a,a+.383,4.079,4.698,.177,[0xe29750,0xead0aa,0xc57948][j])
        face(a-.014,a+.397,4.682,4.775,.181,0xf0e0c7)
      }
      face(3.241,w-.269,base+.122,5.422,.157,0x454440)
      for(const v of [3.263,4.087,4.883,5.663,6.131])rib(v-.025,v+.025,base+.053,5.416,.19,0xbed0c7,.142)
      for(const v of [4.728,4.837])rib(v-.015,v+.015,4.044,4.511,.252,0xc6c6bf,.149)
    }
    if(k===0)rib(0,w,5.161,5.204,.153,0xbdbbaf,.072)
    rib(0,w,base-.073,base+.112,.28,0xbfafa0,-.23)
    for(const a of [0,w-.229])rib(a,a+.229,2.125,5.558,.202,0xe0dcca,-.316)
    rib(-.034,w+.031,5.411,6.21,.355,ochre,-.184)
    face(0,w,5.463,6.163,.364,ochre)
    rib(-.051,w+.04,6.205,6.287,.391,0xe5dacb,-.16)
    rib(0,w,5.34,5.412,.467,0x8b624b,-.215)
    if(k!==1){
      write?.(m,'校园超市华山店',(i,j)=>p(w*.5+(i-3)*.759,6.125-j*.641,.376),0xfff8e4)
      for(const u of [.56,w-.56]){
        const q=(a:number)=>p(u+.264*Math.cos(a),5.82+.267*Math.sin(a),.382)
        for(let i=0;i<12;i++)m.tri(p(u,5.82,.382),q(i*Math.PI/6),q((i+1)*Math.PI/6),0xeac674)
      }
    }else{
      write?.(m,'快乐番薯',(i,j)=>p(w*.55+(i-1.5)*.563,6.06-j*.494,.376),0xfff7dc)
      for(let i=0;i<4;i++){
        const a=.44+i*.272
        const v=(x:number,y:number)=>p(a+x,y,.382)
        m.quad(v(0,5.56),v(.103,5.56),v(.27,5.822),v(.162,5.822),0xffefd6)
        m.quad(v(.162,5.822),v(.27,5.822),v(.103,6.068),v(0,6.068),0xffefd6)
      }
    }
    // Fold the parapet into the actual lawn. No raised extension into the carriageway.
    for(let i=0;i<12;i++){
      const u=i*w/12,v=(i+1)*w/12
      const q=(a:number):P=>{
        const [x,,z]=p(a,0,-4.13)
        return [x,Math.max(6.01,data.height(x,z)-.024),z]
      }
      m.quad(p(u,6.24,-.065),p(v,6.24,-.065),q(v),q(u),0x948d7c,104)
    }
    for(const a of k===0?[0]:k===2?[w]:[])m.quad(p(a,1.81,.066),p(a,6.24,.066),p(a,6.24,-4.13),p(a,1.81,-4.13),0xaa7f6c,106)
  }
}
// The shop sits on the entry level of the original return, not on a
// grass mound. Retain an uninterrupted walking strip beside the kerb.
function square(data:SurfaceData,quad:Quad,wall:Quad,contacts=false){
  const q=(s:number,t:number,y:number):P=>{
    const [x,,z]=roadPoint(data,s,t)
    return [x,y,z]
  }
  forecourt(data,quad,wall,contacts)
  const fitted=surveyed(data)
  hall16Walk(data,s=>dormPad(data,s,1),quad,wall,fitted?s=>apronFoot(s).t-.002:undefined)
  // The verge in front of the west end of the bike deck is banked
  // to a low brick edge. Share its crest and toe with the two pavements.
  const grass=(s:number,f:number):P=>{
    const t=edges(s)[0]-marketWidth(s)-.22
    const bottom=roadPoint(data,s,t,.208+.34-.035)[1]
    const w=blend((s-44)/4.47)
    const back=lerp(t-.82,-7.32,w)
    const h=lerp(roadPoint(data,s,t-.82,-.024)[1],3.46,w)
    return q(s,lerp(t,back,f),lerp(bottom,h,f)+.08*w*f*(1-f))
  }
  // The surveyed brick bank replaces this entire old, skewed wedge.
  if(!fitted)for(let i=0;i<20;i++){
    const s=44+i*.5
    for(let j=0;j<8;j++){
      const a=j/8,b=(j+1)/8
      quad(grass(s,a),grass(s+.5,a),grass(s+.5,b),grass(s,b),0x819752,4)
      if(i===19){
        const left=grass(54,a),right=grass(54,b)
        wall(left,right,up(right,-.66),up(left,-.66),pink,106)
      }
    }
  }
  // Parking and the sloping tiled apron visible at the left of the shop.
  for(let i=0;i<46;i++){
    const a=54+i*.5,b=a+.5
    const point=(s:number,k:number)=>dormPad(data,s,k)
    for(let j=0;j<12;j++){
      const k=j/12,h=(j+1)/12
      quad(point(a,k),point(a,h),point(b,h),point(b,k),j%5===0?0xc5baaa:0xd2c8b9,106)
    }
    if(surveyed(data)&&(i===0||i===45)){
      const edge=i===0?a:b,level=i===0?3.46:3.32
      for(let j=0;j<12;j++){
        const p=point(edge,j/12),q=point(edge,(j+1)/12)
        wall(up(p,-.13),up(q,-.13),up(q,level-q[1]),up(p,level-p[1]),pink,106)
      }
    }else if(i===0)for(let j=0;j<4;j++){
      const p=point(a,j/15),q=point(a,(j+1)/15)
      wall(p,q,up(q,-1.62),up(p,-1.62),pink,106)
    }
  }
  // The complete measured flights and planted strip now come from
  // hs2Origin.bankWorks. The long landing panels of the old pair span
  // both banks, so a centre-point clip would leave an overhang across
  // the new stair noses at 17/18. Retire only this pair, in both passes.
  if(surveyed(data))return
  // A pair of short flights lead from the same brick verge to the old
  // covered entrance. Final paving meets the original terrace at the back.
  for(const [u,v]of [[17.04,20.11],[21.62,23.92]]){
    const base=roadPoint(data,(u+v)/2,-3.64,.126)[1]
    const dy=(3.066-base)/10
    const p=(k:number,s:number,y:number)=>q(s+.135*k,-3.966-.364*k,y)
    const bridge=(s:number)=>roadPoint(data,s,-3.487,.124)
    quad(bridge(u),p(0,u,base),p(0,v,base),bridge(v),0xdfd4c1,106)
    if(contacts)quad(p(0,u,base+.013),p(10,u,3.066),p(10,v,3.066),p(0,v,base+.013),0)
    for(let i=0;i<10;i++){
      const b=base+dy*i,h=b+dy
      if(!contacts){
        quad(p(i,u,h),p(i+1,u,h),p(i+1,v,h),p(i,v,h),0xe0cfb2,106)
        wall(p(i,u,b),p(i,v,b),p(i,v,h),p(i,u,h),0xb89b7d,106)
      }
      for(const x of [u,v])wall(p(i,x,1.149),p(i+1,x,1.149),p(i+1,x,h),p(i,x,h),0xc09476,106)
    }
    quad(p(10,u,3.066),q(u+4.89,-12.657,3.093),q(v+4.89,-12.657,3.093),p(10,v,3.066),0xc6baa7,106)
    for(const x of [u,v])wall(p(10,x,3.066),q(x+4.89,-12.657,3.093),q(x+4.89,-12.657,1.69),p(10,x,1.69),0xb88971,106)
    const x=u<20?u:v-.276
    const foot=(k:number,s:number)=>p(k,s,base+dy*k+.024)
    quad(foot(0,x),foot(10,x),foot(10,x+.276),foot(0,x+.276),0xece0cd,106)
  }
  // B137–139: a continuous brick planter separates the two flights.
  // Its front is flush with the first nosing and its crest follows the
  // stair pitch. Keep the two narrow wheel strips on the outer cheeks.
  const b=roadPoint(data,20.86,-3.64,.126)[1]
  const bed=(k:number,t:number,h:number)=>q(20.11+t+.135*k,-3.966-.364*k,lerp(b,3.066,k/10)+h)
  quad(roadPoint(data,20.11,-3.487,.124),bed(0,0,0),bed(0,1.51,0),roadPoint(data,21.62,-3.487,.124),0xdfd4c1,106)
  for(const i of [0,10])wall(bed(i,0,-.11),bed(i,1.51,-.11),bed(i,1.51,.485),bed(i,0,.485),pink,106)
  for(let i=0;i<10;i++){
    for(const t of [0,1.51]){
      const t1=t===0?.096:1.414
      wall(bed(i,t,-.15),bed(i+1,t,-.15),bed(i+1,t,.485),bed(i,t,.485),0xc49479,106)
      quad(bed(i,t,.485),bed(i,t1,.485),bed(i+1,t1,.485),bed(i+1,t,.485),0xd6ac90,106)
    }
    quad(bed(i,.096,.454),bed(i,1.414,.454),bed(i+1,1.414,.454),bed(i+1,.096,.454),0x6b7841,4)
  }
  quad(bed(10,0,.004),q(25,-12.657,3.093),q(26.51,-12.657,3.093),bed(10,1.51,.004),0xc6baa7,106)
}
// Along the street the raised tiled forecourt stops twice, leaving a
// single broad approach in front of the market. The transverse sections
// turn with the shop fronts. At 91.84 m they meet the common room terrace.
const shopLevel=3.32
const marketWidth=(s:number)=>1.076+.284*blend((s-77)/2)*blend((107-s)/5.5)
const marketLip=(s:number)=>.124+.108*blend((s-77)/2)-.024*blend((s-101.5)/1.5)
const kerbTop=(s:number,mid:number)=>mid>=77&&mid<103?marketLip(s):access(mid)?.124:.208
function marketSection(data:SurfaceData,s:number,open:boolean){
  const end=edges(s)[0]-marketWidth(s)
  const ground=roadPoint(data,s,end,marketLip(s))[1]
  const shop=s<83.5?-4.97+.75*(s-83.5):-4.97-(Math.min(s,91.18)-83.5)*4/3
  const back=s<91.84?shop-.116:-10.52,depth=end-back
  const head=lerp(shopLevel,3.402,blend((s-88.5)/3.34))
  const rise=blend((105-s)/3.5)
  const travel=Math.min(7.84,Math.max(.5,depth-.65))
  const foot=open?ground:Math.max(ground+.337*blend((s-77)/2),head-.125*travel)
  const point=(d:number):P=>{
    const p=roadPoint(data,s,end-d)
    const k=Math.min(1,Math.max(0,d/travel))
    const h=lerp(foot,head,k*(1+.13*k*(1-k)))
    p[1]=lerp(Math.min(h,p[1]+.015+(.11-.11*blend(d/1.5))),h,rise)
    return p
  }
  return {point,depth,travel,ground,end}
}
function forecourt(data:SurfaceData,slab:Quad,wall:Quad,contacts=false){
  const stations=Array.from({length:57},(_,i)=>77+i*.5)
  stations.push(91.18,91.84)
  stations.sort((a,b)=>a-b)
  const tile=0xc4b7a7
  for(let i=1;i<stations.length;i++){
    const a=stations[i-1],b=stations[i],open=a>=89.5&&a<96.5
    const l=marketSection(data,a,open),r=marketSection(data,b,open)
    // At the join, trim the level band back to the common room. Leave
    // the ramp lines identical on both edges of the boundary.
    const line=(p:typeof l,j:number)=>{
      if(j<=12)return p.point(p.travel*j/12)
      const d=p===r&&b===91.84?p.end+15.326:p.depth
      return p.point(lerp(p.travel,d,(j-12)/4))
    }
    for(let j=0;j<16;j++){
      const c=j>11?i%4?0xcec3b3:tile:open?0xc9bda9:(i+j)%7===1?0xb8ae9e:0xbeb6a9
      slab(line(l,j),line(l,j+1),line(r,j+1),line(r,j),c,106)
    }
    if(!open){
      const u=line(l,0),v=line(r,0)
      wall(u,v,up(v,-.97),up(u,-.97),0xb98165,106)
      if(!contacts){
        const face=(p:typeof l,s:number,h:number)=>{
          const [x,,z]=roadPoint(data,s,p.end+.009)
          return [x,p.point(0)[1]-h,z] as P
        }
        for(let k=0;k<6;k++){
          const d=.081*k+.021
          if(Math.min(u[1]-l.ground,v[1]-r.ground)<d+.008)break
          slab(face(l,a,d),face(r,b,d),face(r,b,d+.008),face(l,a,d+.008),0x9c725c,105)
        }
        slab(up(u,.006),up(v,.006),up(r.point(.178),.006),up(l.point(.178),.006),0xd0a387,106)
      }
    }
    for(const [s,p]of [[a,l],[b,r]] as const){
      if(open||s!==89.5&&s!==96.5&&s!==105)continue
      for(let j=0;j<16;j++){
        const u=line(p,j),v=line(p,j+1)
        wall(u,v,up(v,-1.07),up(u,-1.07),0xb77f62,106)
      }
    }
  }
}

// Use the same section for tyre contact, planter feet and the furniture
// visible from both the corner and the approach under the balconies.
function terracePoint(data:SurfaceData,s:number,t:number,h=0){
  const q=marketSection(data,s,s>=89.5&&s<96.5)
  const p=q.point(q.end-t)
  return up(p,h)
}
export const shopParking=[
  [87.72,-4.82,.48,0x352f29],[88.91,-4.91,.23,0xd3c4ac],
  [90.75,-4.38,.19,0xb9b6aa],[91.89,-4.61,.42,0x343532],
  [99.38,-5.091,-.23,0x62675f],[100.25,-5.36,.19,0xeae8e1],
  [98.35,-4.863,-.15,0x405058],...rowsRear
] as const
export function shopParkingPose(data:SurfaceData,s:number,t:number,r:number,span=.5){
  const c=Math.cos(r),b=Math.sin(r)
  const pose=t>0||t< -9?parkingSeat:terracePoint
  const p=pose(data,s+span*b,t-span*c),q=pose(data,s-span*b,t+span*c)
  const pitch=Math.atan((q[1]-p[1])/(2*span)),sn=Math.sin(pitch),cs=Math.cos(pitch)
  const yaw=Math.atan2(93.66,104.1)+r,co=Math.cos(yaw),si=Math.sin(yaw)
  const vector=(u:number,v:number,h:number):P=>[co*u-si*(v*cs-h*sn),h*cs+v*sn,si*u+co*(v*cs-h*sn)]
  const at=(u:number,v:number,h:number):P=>{
    const a=vector(u,v,h)
    return [(p[0]+q[0])/2+a[0],(p[1]+q[1])/2+a[1]-.003,(p[2]+q[2])/2+a[2]]
  }
  return {at,vector}
}
function terraceObjects(data:SurfaceData,wall:Quad,m?:Lot){
  const loc=(s:number,t:number,h=0)=>terracePoint(data,s,t,h)
  const column=(a:P[],h:number,c:number)=>{
    for(let j=0;j<4;j++){
      const p=a[j],q=a[(j+1)%4]
      wall(p,q,up(q,h),up(p,h),c,106)
    }
  }
  if(!m){
    for(const [s,t,r]of [...shopParking,[93.04,-4.65,-.47]]){
      const {at}=shopParkingPose(data,s,t,r)
      column([at(-.237,-.693,0),at(.237,-.693,0),at(.237,.693,0),at(-.237,.693,0)],1.04,0)
    }
  }
  for(const s of [92.81,94.26,99.53]){
    const e=edges(s)[2],p=kioskPoint(data,s,e,.078)
    if(m){
      m.pipe(up(p,-.021),up(p,.423),.12,0xaaa99f,12,true)
      m.pipe(up(p,.32),up(p,.342),.122,0x83857d,12)
    }else{
      const ring=[0,1,2,3].map(j=>[p[0]+(j<2?-.086:.086),p[1]-.042,p[2]+(j===1||j===2?-.086:.086)]as P)
      column(ring,.457,0)
    }
  }
  // Low rectangular beds, clear of the broad way up to the doors.
  for(const [s,t,w,d]of [[85.66,-4.35,1.09,.473],[97.163,-5,.47,1.017],[100.08,-7.32,.803,.422]]){
    const rim=(r:number,h:number)=>[loc(s-w+r,t-d+r,h),loc(s+w-r,t-d+r,h),loc(s+w-r,t+d-r,h),loc(s-w+r,t+d-r,h)]
    if(!m){column(rim(0,-.035),.395,0);continue}
    m.solid(rim(0,-.041),.322,0x978c76)
    m.solid(rim(-.032,.276),.043,0xc8c3af)
    m.solid(rim(.067,.31),.021,0x665c40)
    for(let i=0;i<45;i++){
      const x=s+(2*m.rand()-1)*(w-.07),z=t+(2*m.rand()-1)*(d-.07)
      m.plant(loc(x,z,.309),.403+.51*m.rand(),i%3===0?2:5)
    }
  }
  // Two furled umbrellas sit in individual weighted bases. The ribs and
  // folded canvas taper to the finial. Each chair stands on the actual tile.
  for(const [s,t]of [[87.705,-5.982],[89.05,-6.45]]){
    const y=loc(s,t)[1],at=(a:number,b:number,h:number):P=>{
      const p=loc(s+a,t+b);p[1]=y+h;return p
    }
    if(!m){
      column([at(-.155,-.155,-.06),at(.155,-.155,-.06),at(.155,.155,-.06),at(-.155,.155,-.06)],2.34,0)
      continue
    }
    m.pipe(at(0,0,-.039),at(0,0,.082),.269,0x746c5f,10,true)
    m.pipe(at(0,0,.073),at(0,0,2.61),.026,0x585149,7,true)
    const tip=at(0,0,2.625)
    for(let j=0;j<20;j++){
      const strip=(i:number,k:number)=>{
        const r=[.162,.093,.131,.024][k]*(i%2===0?1:.64),a=i*Math.PI/10
        return at(r*Math.cos(a),r*Math.sin(a),[1.105+.12*(i%2),1.74,1.933,2.558][k])
      }
      for(let k=0;k<3;k++)m.quad(strip(j,k),strip(j+1,k),strip(j+1,k+1),strip(j,k+1),j%2?0xe1d4bf:0xb9ac99)
      m.tri(strip(j,3),strip(j+1,3),tip,0xddd4bf)
    }
    m.pipe(at(0,0,1.715),at(0,0,1.759),.10,0x957d63,10)
  }
  for(const [s,t]of [[86.955,-5.615],[88.36,-6.845],[89.9,-7.18],[82.39,-4.726],[80.71,-4.969]]){
    const at=(a:number,b:number,h:number)=>loc(s+a,t+b,h)
    const ring=(w:number,d:number,h:number)=>[at(-w,-d,h),at(w,-d,h),at(w,d,h),at(-w,d,h)]
    if(!m){column(ring(.205,.198,-.04),.81,0);continue}
    m.solid(ring(.238,.226,.422),.043,0x604939)
    const pipe=(p:P,q:P)=>m.pipe(p,q,.019,0x383531,5)
    for(const u of [-1,1]){
      pipe(at(.224*u,-.206,0),at(.2*u,-.174,.432))
      pipe(at(.224*u,.202,0),at(.223*u,.192,.866))
      pipe(at(.217*u,.189,.84),at(-.217*u,.189,.509))
    }
    m.beam(at(-.245,.185,.863),at(.245,.185,.863),.062,.07,0x443730)
  }
}

export function avenueWorks(m:Lot,write?:Ink){
  const old=m.finishKind
  const quad:Quad=(a,b,c,d,col,k)=>{
    if(!m.grade.court||!withinBank(a,b,c,d))m.quad(a,b,c,d,col,k)
  }
  paving(m.grade.surface,quad)
  pavement(m.grade.surface,quad)
  lines(m)
  planters(m)
  trim(m,write)
  market(m,write)
  square(m.grade.surface,quad,quad)
  const base17=roadPoint(m.grade.surface,20.86,-3.64,.126)[1]
  if(!m.grade.court)for(let i=0;i<34;i++){
    const k=.38+(i%17)*.569,t=i<17?.44:1.08
    const [x,,z]=roadPoint(m.grade.surface,20.11+t+.135*k,-3.966-.364*k)
    m.plant([x,lerp(base17,3.066,k/10)+.452,z],.304+.053*Math.cos(i*7),2)
  }
  m.finishKind=105
  terraceObjects(m.grade.surface,quad,m)
  m.finishKind=old
}
// The restored concrete runs on either side of the painted median.
// Keep both original links and their common junctions. The old upper
// survey turned into the first pair of planters at s=106.68. The return
// line passed within a car's half width of the same pair.
// Fit the lane centres to the same cross sections used by paving().
export function alignAvenueLanes(data:SurfaceData){
  const ways=data.roads?.meta.roads
  if(!ways)return
  const out=ways.find(row=>row[0]==='1062376769.0')?.[4]
  const back=ways.find(row=>row[0]==='871201137.0')?.[4]
  if(!out||!back||out.length!==10||back.length!==5)return
  const eq=(p:[number,number],x:number,z:number)=>Math.hypot(p[0]-x,p[1]-z)<.001
  if(!eq(out[0],-1187.5,-525.42)||!eq(out[6],-1108,-460)||!eq(out[9],-1084.9,-433.25)||
     !eq(back[0],-1081.73,-437.76)||!eq(back[1],-1143.199,-493.221)||!eq(back[4],-1185.83,-531.42))return
  const lane=(s:number,i:0|1):[number,number]=>{
    const e=edges(s),[x,,z]=roadPoint(data,s,(e[i]+e[i+1])*.5)
    return [x,z]
  }
  // All joins on the first link are its endpoints. On the second,
  // leave the court footpaths at s=57.24 and 13.17 and the side road
  // at s=33.37 unchanged.
  const a=[10,17,23,30,40,54,65,75,83,88,93,98,103,107,112,116,119,124,130,135]
  const b=[130,123,119,116,112,108,104,100,96,92,88,83,78,74]
  out.splice(1,out.length-2,...a.map(s=>lane(s,1)))
  back.splice(1,0,...b.map(s=>lane(s,0)))
  if(!surveyed(data))return
  // Keep the side street attached. linkDormWalks fits the two No. 17
  // entrances after the final stair and bike-court sections are installed.
  const mid=(k:number,t:number):[number,number]=>{
    const [x,,z]=local(k,t,0)
    return [x,z]
  }
  const hub=back.slice(-4,-1)
  const joins=hub.map(p=>mid(approach(...p)[0],.36))
  for(let j=0;j<hub.length;j++){
    const [x,z]=hub[j]
    for(const way of ways){
      if(way[0]!=='1062376770.0')continue
      const path=way[4]
      if(eq(path[0],x,z))path.unshift(joins[j].slice() as [number,number])
      else if(eq(path[path.length-1],x,z))path.push(joins[j].slice() as [number,number])
    }
  }
  const near=back.findIndex(p=>approach(...p)[0]>-17)
  const far=out.findIndex(p=>approach(...p)[0]<-17)
  if(near>0&&far>0){
    back.splice(near,back.length-1-near,mid(-14.85,-4.19),mid(-8,-2.41),mid(0,-.46),
      ...joins,mid(55.1,-.22),mid(59.2,-2.12),mid(62,-4.22))
    out.splice(1,far-1,mid(59.3,-8.57),mid(56.3,-6.14),mid(53.1,-4.44),mid(50.4,-4.21),
      mid(30,-4.06),mid(8,-4.07),mid(0,-4.31),mid(-7,-5.36),mid(-14.85,-8.19))
  }
}
export function avenueWorksContacts(data:SurfaceData,place:Place){
  alignAvenueLanes(data)
  entranceContacts(place)
  const panels:number[]=[],decks:number[]=[]
  const latest=surveyed(data)
  const put=(p:number[]):Quad=>(a,b,c,d)=>{
    if(!latest||!withinBank(a,b,c,d))p.push(...a,...b,...c,...a,...c,...d)
  }
  const wall=put(panels),floor=put(decks)
  const boxes:number[]=[]
  for(const [s,offset]of addedBoxes){
    const box=latest?apronBox(s):undefined
    if(latest&&s<79.66&&!box)continue
    const t=box?.t??offset,h=box?.h??roadPoint(data,s,t)[1]
    const corner=(i:number,y:number):P=>{
      const [x,,z]=roadPoint(data,s+(i<2?-.441:.441),t+(i===0||i===3?-.222:.222))
      return [x,h+y,z]
    }
    for(let i=0;i<4;i++){
      const j=(i+1)%4
      if(box){
        const a=corner(i,-.04),b=corner(j,-.04),c=corner(j,.479),d=corner(i,.479)
        boxes.push(...a,...b,...c,...a,...c,...d)
      }else wall(corner(i,-.059),corner(j,-.059),corner(j,.626),corner(i,.626),0)
    }
  }
  if(boxes.length)place('hs2-bike-planters',boxes)
  for(let k=0;k<shop.length;k++){
    const {at:p,size:w}=shopWall(data,k)
    wall(p(0,1.75,.109),p(w,1.75,.109),p(w,6.26,.109),p(0,6.26,.109),0)
    for(const a of k===0?[0]:k===2?[w]:[])wall(p(a,1.81,.066),p(a,6.24,.066),p(a,6.24,-4.13),p(a,1.81,-4.13),0)
  }
  // Match the bank-side asphalt and varying sidewalk to the visible top.
  // Keep contact pages local to avoid testing the whole lane at the gate.
  const at=paver(data)
  for(let j=12;j<268;j+=32){
    const v:number[]=[],deck=put(v)
    for(let i=j;i<Math.min(268,j+32);i++){
      const a=i*.5,b=a+.5,l=edges(a)[0],r=edges(b)[0]
      const h=kerbTop(a,a+.25),k=kerbTop(b,a+.25)
      deck(at(a,l-marketWidth(a),h),at(a,l,h),at(b,r,k),at(b,r-marketWidth(b),k),0)
      const x0=a<12||a>=121?edges(a)[2]:2.04,x1=a<12||a>=121?edges(b)[2]:2.04
      if(a>=stripStart&&a<stripEnd){
        if(a===stripStart)crossingStrip(at,deck,0)
        continue
      }
      if(i===12&&latest)continue
      const cap=a===stripEnd||b===stripStart
      if(i===12||i===267||cap){
        // Stitch the finely sampled joint to the two original panels.
        // Keep an unbroken shared edge on both sides of this last row.
        const start=i===12||a===stripEnd,mid=cap?7:start?5:17,n=cap?25:start?15:39
        const row=cap?stripNodes(at,start?a:b):undefined
        const p=(k:number)=>row?row[k]:start?at(a,jointSection(a,k,l,x0)):at(b,jointSection(b,k,r,x1))
        const q=(k:number)=>start?at(b,k===0?r:k===mid?0:x1):at(a,k===0?l:k===mid?0:x0)
        const tri=(x:P,y:P,z:P)=>{v.push(...x,...(start?y:z),...(start?z:y))}
        for(const [first,last] of [[0,mid],[mid,n]]){
          const cut=Math.floor((first+last)/2)
          for(let k=first;k<last;k++)tri(p(k),p(k+1),q(k<cut?first:last))
          tri(p(cut),q(last),q(first))
        }
        continue
      }
      deck(at(a,l),at(a,0),at(b,0),at(b,r),0)
      deck(at(a,0),at(a,x0),at(b,x1),at(b,0),0)
    }
    place('hs-avenue-bank-'+j,v,true)
  }
  const apron:number[]=[],junction:number[]=[]
  avenueJoints(data,put(apron),put(junction))
  place('hs-avenue-entry',apron,true)
  place('hs-avenue-junction',junction,true)
  const foot:number[]=[]
  pavement(data,put(foot),true)
  place('hs-avenue-walk',foot,true)
  square(data,floor,wall,true)
  terraceObjects(data,wall)
  place('hs-avenue-shops',panels)
  place('hs-avenue-apron',decks,true)
}
