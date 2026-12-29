// SPDX-License-Identifier: MIT
// Upper service court of Xiyuan. Axes are the same metric stations used by
// the opposite retaining wall. The garage return, track of the shutter,
// grated channel and bin groups were triangulated in the uphill footage.
import {approach,courtBowls,inSheet,roadLevel} from './hs2Survey'
import type {Point as P,WestGrade} from './xiyuanWest'

type Place=(name:string,xyz:number[],support?:boolean)=>void
type Part={
  finishKind:number
  grade:WestGrade
  tri(a:P,b:P,c:P,ink:number,k?:number):void
  quad(a:P,b:P,c:P,d:P,ink:number,k?:number):void
  solid(p:P[],h:number,ink:number):void
  beam(a:P,b:P,w:number,h:number,ink:number):void
  pipe(a:P,b:P,r:number,ink:number,sides?:number,cap?:boolean):void
  box(p:P,w:number,h:number,d:number,ink:number):void
  plant(p:P,size:number,slot:number):void
}
type Frame=(a:number,y:number,b:number)=>P
type Build=(a:P,b:P,c:P,d:P)=>void
const cos=.9989297,sin=.0462661
// Final tangent of 860508658.0, continuing into the court.
const at:Frame=(s,y,t)=>[-1201.84-sin*(s-90.88)+cos*t,y,-478.64-cos*(s-90.88)-sin*t]
const p:Frame=(u,y,v)=>at(134.55+.207*u+.97834*v,y,-1.36+.97834*u-.207*v)
const lift=(q:P,h:number):P=>[q[0],q[1]+h,q[2]]
const w=14.35,depth=6.2,sill=.936,head=3.705,door=3.201,jamb=6.372
const smoke=0x363c3c,tin=0xc0beb4,steel=0x828782,white=0xe3ded2,brick=0xbf8e77
const concrete=0xb7b4a9
const ground=(grade:WestGrade,q:P)=>grade.surface.height(q[0],q[2])
const paved=(grade:WestGrade,s:number,t:number,h=.13):P=>{
  const q=at(s,0,t)
  return lift(q,ground(grade,q)+h)
}
const boxes=[
  [130.65,-3.105,-.29],[131.46,-3.117,-.062],
  [133.13,.576,.112],[133.25,1.23,.161],[133.37,1.888,.16],[134.158,2.196,-.031]
] as const
const west=(s:number)=>-2.215-2.135*Math.min(1,Math.max(0,(s-121.2)/5.92))
const yard=(a:Frame,u:number,v:number,y:number,l:number,r:number):P[]=>
  [a(u-l,y,v-r),a(u+l,y,v-r),a(u+l,y,v+r),a(u-l,y,v+r)]
function block(m:Part,axes:Frame,u:number,v:number,a:number,b:number,lo:number,hi:number,color:number){
  m.solid([axes(u,lo,a),axes(v,lo,a),axes(v,lo,b),axes(u,lo,b)],hi-lo,color)
}
// Three existing trees would otherwise pass through the roof and the
// loading apron. Re-use them in the neighbouring planted bed.
export function yardTree(x:number,z:number):[number,number]|undefined{
  if(Math.abs(x+1189.45)<.035&&Math.abs(z+518.94)<.035)return [-1209.64,-517.44]
  if(Math.abs(x+1203.3)<.035&&Math.abs(z+521.7)<.035)return [-1210.86,-524.34]
  if(Math.abs(x+1192.50)<.035&&Math.abs(z+529.10)<.035)return [-1200.185,-536.439]
}
const wing:Frame=(s,y,t)=>at(s,y,t+.053*(s-109.85))
// The guard room turns as one rigid piece, including its four collider
// planes. The adjoining garage and its recessed sliding door do not turn.
const oldAngle=12.481500409885264*Math.PI/180
const roomAxis:Frame=(u,h,v)=>{
  const [x,,z]=p(u,h,v),dx=x+1192.962979874617,dz=z+535.292018617459
  const c=Math.cos(oldAngle),s=Math.sin(oldAngle)
  return [-1195.68509293+c*dx+s*dz,h,-537.44323651-s*dx+c*dz]
}
const room={l:11.21,u:15.16,a:9.58,b:14.46}
const planters=[2.16,4.301,6.536,8.771].map((v,i)=>{
  const u=15.64+(i===3?.168:0)
  return [134.55+.207*u+.97834*v,-1.36+.97834*u-.207*v,.483] as const
})
function slabs(grade:WestGrade,build:Build,renderLift=0){
  // Recessed bay. Keep the clear half of the sliding door passable.
  build(p(0,sill,0),p(w,sill,0),p(w,sill,depth),p(0,sill,depth))
  // A short ramp from the paved loading area to the sill. The north
  // wall edge follows the original camber, leaving the turn unaltered.
  const q=(u:number,t:number)=>{
    const a=p(u,0,-2.1*t)
    return lift(a,sill*(1-t)+(ground(grade,a)+renderLift)*t)
  }
  for(let i=0;i<36;i++){
    const a=i*w/36,b=(i+1)*w/36
    build(q(a,1),q(b,1),q(b,0),q(a,0))
  }
}
export function yardContacts(grade:WestGrade,place:Place){
  const edges:number[]=[],floor:number[]=[]
  const strip=(a:P,b:P,h:number,k:number[])=>{
    const c=lift(b,h),d=lift(a,h)
    k.push(...a,...b,...c,...a,...c,...d)
  }
  const side=(f:Frame,a:number,b:number,u:number,v:number,lo:number,hi:number)=>strip(f(a,lo,b),f(u,lo,v),hi-lo,edges)
  side(p,0,0,door,0,.24,4.69)
  side(p,jamb,0,w,0,.24,4.69)
  side(p,door,0,jamb,0,head,4.69)
  side(p,0,0,0,depth,-1.1,4.69)
  side(p,w,0,w,depth,-1.1,4.69)
  side(p,0,depth,w,depth,-1.1,4.69)
  side(p,-2.92,.39,.016,.39,-.48,3.56)
  for(const [a,b] of [[121.2,127.12],[127.12,135.74]])side(at,a,west(a),b,west(b),-.32,2.886)
  side(wing,109.85,4.32,109.85,2.993,-.42,4.234)
  side(wing,109.85,2.993,119.43,2.993,-.42,4.234)
  side(wing,119.43,2.993,119.43,3.94,-.42,4.234)
  const {wall,wing:finish}=service
  side(at,wall,4.21,125.843,4.21,.15,6.973)
  side(at,125.843,4.21,125.843,finish,.15,6.973)
  side(at,125.843,finish,wall,finish,.15,6.973)
  side(at,wall,finish,wall,11.224,.24,8.953)
  side(at,wall,11.224,125.483,11.224,.64,4.54)
  side(at,125.483,11.224,125.483,11.583,.64,4.54)
  side(at,125.483,11.583,123.061,11.583,.64,4.54)
  side(at,123.061,11.583,123.061,17.899,.58,4.54)
  side(at,123.061,17.899,125.483,17.899,.64,4.54)
  side(at,125.483,17.899,125.483,18.204,.64,4.54)
  const deck:Build=(a,b,c,d)=>floor.push(...a,...b,...c,...a,...c,...d)
  apronJoint(grade,deck)
  porch(grade,deck)
  steelStair(grade,deck,(a,b,c,d)=>edges.push(...a,...b,...c,...a,...c,...d))
  const {l,u,a,b}=room
  const frame=grade.court?roomAxis:p
  side(frame,l,a,u,a,.14,4.797)
  side(frame,l,b,u,b,.14,4.797)
  side(frame,l,a,l,b,.14,4.797)
  side(frame,u,a,u,b,.14,4.797)
  side(frame,l+.25,depth,l+.25,a,.14,4.01)
  for(const [i,[s,t,r]] of planters.entries()){
    const [x,y,z]=courtBowls[i]
    const q=grade.court?yard((a,h,b)=>[x+a,h,z],0,0,y-.025,.396,.396):
      yard(at,s,t,ground(grade,at(s,0,t)),r*.84,r*.84)
    for(let i=0;i<4;i++)strip(q[i],q[(i+1)%4],.76,edges)
  }
  for(const [a,b] of boxes){
    const q=yard(at,a,b,ground(grade,at(a,0,b))+.015,.303,.288)
    for(let j=0;j<4;j++)strip(q[j],q[(j+1)%4],1.058,edges)
  }
  side(p,7.63,-.677,8.93,-.677,.58,1.426)
  for(const u of [7.63,8.93])side(p,u,-.677,u,0,.58,1.426)
  place('xiyuan-yard-wall',edges)
  slabs(grade,(a,b,c,d)=>floor.push(...a,...b,...c,...a,...c,...d))
  place('xiyuan-yard-floor',floor,true)
}

function shutter(m:Part){
  const body=(u:number,v:number,a:number,b:number,l:number,h:number,c:number)=>block(m,p,u,v,a,b,l,h,c)
  const face=(l:number,r:number,y:number,h:number,z:number,ink:number,k=106)=>
    m.quad(p(l,y,z),p(r,y,z),p(r,h,z),p(l,h,z),ink,k)
  const pipe=(a:P,b:P,r:number,color:number)=>m.pipe(a,b,r,color,9,true)
  const prior=m.finishKind
  m.finishKind=106
  body(0,door,0,.217,-.08,4.557,brick)
  body(jamb,w,0,.217,-.08,4.557,brick)
  body(door,jamb,0,.217,head,4.557,brick)
  body(0,.226,.217,depth,-1.58,4.557,0xad7d66)
  body(0,w,depth-.182,depth,-1.58,4.557,0xa17b65)
  body(w-.226,w,.217,depth-.182,-.52,4.557,brick)
  // Short white tiled cornice, projecting apron and dark drip edge.
  body(-.12,w+.114,-.061,depth+.08,4.534,4.728,white)
  body(-.085,w+.086,-.052,depth+.075,4.498,4.534,0x6b6055)
  face(jamb,w,.75,1.117,-.014,0xad7c65)
  face(door,jamb,head,3.887,-.012,0xa98272)
  // The grey slider is parked on the left, leaving the right-hand bay open.
  m.finishKind=105
  body(-.109,jamb+.083,-.147,.018,3.764,3.861,0x9d9b93)
  body(-.11,jamb+.083,-.071,-.01,3.712,3.769,0x575650)
  body(.029,door,-.132,-.021,.977,3.743,0x96938d)
  for(let i=0;i<3;i++){
    const u=.046+1.046*i
    face(u,u+1.031,1.003,3.717,-.156,[0xb4b2aa,0xbcb9af,0xb7b5ab][i],105)
    body(u-.012,u+.009,-.168,-.131,.974,3.71,0x807f77)
  }
  for(const u of [.052,door-.011])body(u-.02,u+.024,-.18,-.124,.954,3.758,0xbdb8ad)
  // Aluminium lintel, jamb returns, dark lining and extract fan.
  body(jamb-.035,jamb+.079,-.095,.059,.925,3.81,0x83796d)
  body(door,jamb,-.028,.017,head-.083,head,0x4d4942)
  body(door-.04,jamb+.04,.013,.237,head-.245,head-.046,0x928d83)
  face(.16,w-.169,.9,4.54,depth-.207,0x25272a,0)
  face(.16,w-.169,.94,2.15,depth-.229,0x171921,0)
  body(.212,w-.21,.219,depth-.197,4.471,4.503,0x323539)
  pipe(p(4.57,2.99,depth-.224),p(4.57,2.99,depth-.374),.413,0x0d1015)
  for(let i=0;i<4;i++){
    const t=i*Math.PI*.5
    pipe(p(4.57,2.99,depth-.429),p(4.57+.317*Math.cos(t),2.99+.317*Math.sin(t),depth-.429),.05,0x1c1f21)
  }
  // Dimpled white notices, latch and surface-mounted conduit.
  face(2.41,2.84,2.449,2.719,-.171,0xdfc5b7,105)
  for(const y of [2.52,2.586,2.632])face(2.464,2.787,y,y+.018,-.179,0xa75846,0)
  body(2.898,3.171,-.24,-.168,2.306,2.377,0xa7a89f)
  pipe(p(3.025,2.364,-.241),p(3.025,2.225,-.241),.023,0x595952)
  face(8.378,9.164,2.48,3.037,-.023,0xf3eee2,105)
  for(let i=0;i<5;i++)face(8.497,9.074,2.574+i*.063,2.584+i*.063,-.032,0xb8b5a9,0)
  pipe(p(.39,.95,-.236),p(.39,4.219,-.236),.019,0xd7d6cc)
  pipe(p(.39,4.219,-.236),p(6.91,4.219,-.041),.019,0xd7d6cc)
  // Service tap, hose and projecting concrete sink.
  m.finishKind=104
  body(7.63,8.93,-.676,-.006,.74,1.346,concrete)
  for(const t of [-.673,-.077])body(7.628,8.932,t,t+.068,1.341,1.42,0xc7c4ba)
  for(const u of [7.63,8.86])body(u,u+.066,-.607,-.073,1.34,1.421,0xc7c4ba)
  body(7.71,8.85,-.601,-.08,1.342,1.356,0x6f726e)
  pipe(p(9.35,.85,-.062),p(9.35,1.75,-.062),.025,0x575751)
  pipe(p(9.35,1.74,-.062),p(9.35,1.74,-.209),.024,tin)
  pipe(p(9.35,1.74,-.193),p(9.35,1.68,-.193),.02,tin)
  for(let i=0;i<18;i++){
    const hose=(j:number)=>p(9.35+.168*Math.sin(j*.29),1.691-.745*j/18,-.205-.236*j/18)
    m.pipe(hose(i),hose(i+1),.015,0xbab7ad,9)
  }
  m.finishKind=prior
}
// The two bin groups sit behind the sweep of the turning lane. Their
// casters, rims, lids and translucent-looking stamped inset are separate
// from the plain four-sided collision hull.
function bins(m:Part){
  const prior=m.finishKind
  m.finishKind=104
  let i=0
  for(const [s,t,r] of boxes){
    const co=Math.cos(r),si=Math.sin(r),base=ground(m.grade,at(s,0,t))+.132
    const a:Frame=(u,h,v)=>at(s+si*u+co*v,h+base,t+co*u-si*v)
    const body=[0x365339,0x476746,0x314b39,0x3d5e3f,0x4e724e,0x3a6243][i++]
    const low=yard(a,0,0,.074,.243,.268),top=yard(a,0,0,.935,.286,.324)
    for(let j=0;j<4;j++){
      const k=(j+1)%4
      m.quad(low[j],low[k],top[k],top[j],body)
    }
    block(m,a,-.306,.306,-.354,.357,.918,.968,0x304839)
    block(m,a,-.3,.3,-.351,.338,.97,.994,body)
    block(m,a,-.216,.216,-.237,.292,.989,1.018,0x526c46)
    for(const u of [-.228,.228]){
      block(m,a,u-.025,u+.025,-.284,-.18,.993,1.054,0x283d30)
      m.pipe(a(u-.046,.102,.22),a(u+.045,.102,.22),.096,0x202323,10,true)
      m.pipe(a(u-.055,.102,.22),a(u+.055,.102,.22),.031,0xa0a09b,9,true)
      block(m,a,u-.018,u+.018,.287,.397,.858,.989,body)
    }
    for(const h of [.58,.604,.649])m.quad(a(-.096,h,-.308),a(.097,h,-.308),a(.097,h+.013,-.308),a(-.096,h+.013,-.308),0xbebfac)
    m.pipe(a(-.286,.988,.368),a(.286,.988,.368),.032,0x314730,8,true)
  }
  m.finishKind=prior
}
function boundary(m:Part){
  // Smooth continuation of the high stone fence into the wash yard.
  m.finishKind=104
  const b=(s:number,y:number,d=0)=>at(s,.663+y,west(s)+d)
  for(const [start,end,n] of [[121.2,127.12,2],[127.12,135.74,3]]){
    for(let i=0;i<n;i++){
      const a=start+(end-start)*i/n,c=start+(end-start)*(i+1)/n
      const bottom=(s:number)=>b(s,-1.1)
      m.quad(bottom(a),bottom(c),b(c,.526),b(a,.526),0x928e80,88)
      m.quad(b(a,.526,-.391),b(a,.526),b(c,.526),b(c,.526,-.391),0x9b988c)
      m.beam(b(a,.566,-.14),b(c,.566,-.14),.421,.107,0xbcb6a8)
      m.box(b(c,1.496,-.21),.233,1.863,.241,0xb5b1a9)
      for(const h of [.673,2.31,2.397])m.beam(b(a,h,-.153),b(c,h,-.153),.044,.044,smoke)
      for(let j=1;j<22;j++){
        const s=a+(c-a)*j/22
        m.pipe(b(s,.633,-.151),b(s,2.4,-.151),.013,smoke,5)
      }
    }
  }
  const patch=(s:number,d:number,h:number,k:number,c:number)=>
    m.quad(b(s,h,.009),b(s+d,h,.009),b(s+d,h+k,.009),b(s,h+k,.009),c,104)
  patch(126.881,.331,.013,.326,0xaeaca0)
  patch(126.958,.211,.016,.218,0x393a35)
  // Corrugated service enclosure seen through the bars in the return shot.
  const sh=(x:number,y:number,z:number)=>at(x,y,z)
  m.finishKind=106
  block(m,sh,121.77,133.81,-11.03,-7.7,-1,3.626,0xcac9bd)
  for(let j=0;j<4;j++){
    const a=122.38+2.93*j
    block(m,sh,a,a+1.19,-7.707,-7.683,.93,2.871,j===2?0x888b81:0x565e5a)
    for(let i=0;i<4;i++){
      const s=a+i*.396
      m.beam(sh(s,1.87,-7.661),sh(s+.028,1.87,-7.661),.047,1.9,0xa1a39a)
    }
  }
  block(m,sh,121.35,134,-11.44,-7.24,3.59,3.717,0x576a7d)
  m.finishKind=104
  block(m,p,-3.02,0,.39,3.18,-.67,3.5,0xabaea6)
  block(m,p,-3.12,.02,.26,3.22,3.5,3.644,0x929588)
  for(let k=0;k<41;k++){
    const s=130.52+k*.088
    const ink=k<11?0x8898ac:k<19?0x705d47:k<28?0xb0ac99:0xadafa7
    m.beam(at(s,1.923,-5.52),at(s+.078,1.923,-5.52),.213,2.972,ink)
  }
}
function returnWing(m:Part){
  // White-tiled masonry and pink spandrel below the upper kitchen windows.
  // This is the recess on the original wall, outside the steel rail.
  const z=2.993,lo=109.85,hi=119.43
  m.finishKind=106
  block(m,wing,lo,hi,z,4.29,-.237,4.156,0xe8e4d9)
  block(m,wing,lo-.009,hi+.009,z-.017,4.292,1.451,2.543,0xbc937f)
  block(m,wing,lo-.042,hi+.048,z-.054,4.34,4.151,4.234,0x535652)
  m.finishKind=104
  for(let j=0;j<24;j++){
    const s=lo+(hi-lo)*j/24,q=lo+(hi-lo)*(j+1)/24
    const v=(u:number,h:number,t:number)=>paved(m.grade,u,t+.053*(u-lo),h)
    m.beam(v(s,.163,2.224),v(q,.163,2.224),.122,.207,0xb2aa99)
    m.quad(v(s,.255,2.278),v(s,.255,z),v(q,.255,z),v(q,.255,2.278),0xb9b3a8)
    m.quad(v(s,-.163,2.278),v(q,-.163,2.278),v(q,.255,2.278),v(s,.255,2.278),0x969180)
  }
  // Louvered lights seen at the entrance, and smaller service vents.
  block(m,wing,lo-.033,lo-.018,3.61,4.221,.892,3.214,0x363c36)
  for(let i=0;i<17;i++){
    const h=.923+i*.142
    m.beam(wing(lo-.059,h,3.611),wing(lo-.059,h,4.237),.031,i===8?.104:.025,tin)
  }
  for(let i=0;i<7;i++){
    const t=3.61+.104*i
    m.pipe(wing(lo-.089,.93,t),wing(lo-.089,3.258,t),.013,steel,6)
  }
  for(const s of [114.54,118.65]){
    block(m,wing,s,s+.46,2.963,2.999,3.16,3.53,0x737674)
    for(let i=0;i<5;i++){
      const y=3.191+.071*i
      m.beam(wing(s,y,2.944),wing(s+.46,y,2.944),.038,.023,0xa9aba5)
    }
  }
  // Weathered pipework, stacked pallets and broom heads by the grate.
  m.finishKind=105
  for(const t of [2.997,3.149])m.pipe(wing(hi+.078,.67,t),wing(hi+.078,4.23,t),.025,0x8f8980)
  for(let j=0;j<17;j++){
    const q=hi+.566+(j%4)*.038,y=.886+j*.087
    m.beam(wing(q,y,3.38),wing(q+.34,y,4.014),.298,.067,j%3===1?0x917a60:0x755e47)
  }
  for(let j=0;j<3;j++){
    const x=hi+.688+j*.1
    m.pipe(wing(x,.78,2.661),wing(x,2.42,3.264),.017,0xa69172)
    m.beam(wing(x,.81,2.51),wing(x,1.18,2.705),.137,.126,0x706146)
  }
}
// Frame 43. The lower flight heads out from the building, the upper
// returns on the bamboo side. Floors and rail limits share these stations.
// The marked edge is the first riser under the turn. Its nose shares
// both coordinates with the first step of the adjacent porch.
const sillEdge=125.626,firstRise=.131
const porchDatum=(gr:WestGrade)=>ground(gr,at(sillEdge,0,13.95))+.16
const service={wall:122.103,foot:sillEdge,knee:127.654,front:128.425,
  outer:11.188,split:10.086,inner:8.982,wing:8.46,top:5.61}
// The retained campus return runs across the new stair pocket. Fold
// its last mullion line back behind the tiled wall. The skin, ceiling
// and matching support sheets share the measured local transform.
export function yardReturn(x:number,y:number,z:number):P|undefined{
  if(x< -1200||x> -1184.23||z< -513.43||z> -505.99||y>13.09||y< -3.04)return
  const s=90.88-sin*(x+1201.84)-cos*(z+478.64)
  const t=cos*(x+1201.84)-sin*(z+478.64)
  if(s<118.75||s>124.46||t<3.98||t>18.74)return
  const end=Math.max(0,s-121.295)
  const roof=Math.min(1,Math.max(0,(s-116.29)/6.48))
  if(!end&&y<=7.16)return
  const shift=.81*end
  return [x+sin*shift,y-Math.max(0,y-7.16)*.745*roof,z+cos*shift]
}
export function yardSkin(x:number,y:number,z:number,ink:number,kind:number){
  if(kind!==0||x< -1200||x> -1184.23||z< -513.43||z> -505.99)return
  switch(ink){
    case 0xf2eee4:case 0xa5807e:case 0x959081:case 0x50473e:
    case 0xe1edf2:case 0x9b9890:case 0x9badae:case 0xb3b1ac:
    case 0xe3ded2:case 0x86827e:case 0xf4f0e1:
      return yardReturn(x,y,z)
  }
}
// The glass is in a separate transparent WSP group. Match only the
// return panes on the same end wall at all three source resolutions.
export function yardGlass(p:Int16Array,ink:Uint8Array,x:number,y:number,z:number,q:number){
  if(x< -1196||x> -1182||z< -512||z> -496)return
  for(let k=0,j=0;k<p.length;k+=3,j+=4){
    if(ink[j]!==96||ink[j+1]!==135||ink[j+2]!==133||ink[j+3]!==70)continue
    const a=yardReturn(x+p[k]*q,y+p[k+1]*q,z+p[k+2]*q)
    if(!a)continue
    const u=Math.round((a[0]-x)/q),v=Math.round((a[1]-y)/q),w=Math.round((a[2]-z)/q)
    if(Math.min(u,v,w)>=-32768&&Math.max(u,v,w)<32768){
      p[k]=u;p[k+1]=v;p[k+2]=w
    }
  }
}
function steelStair(grade:WestGrade,deck:Build,edge:Build,m?:Part){
  const {wall,foot,knee,front,outer,split,inner,top}=service
  const base=porchDatum(grade),mid=(base+top)*.5,n=11
  const grey=0xb8bcbb,iron=0x515555
  const slab=(a:number,b:number,u:number,v:number,y:number,d:number,ink:number)=>{
    deck(at(a,y,u),at(a,y,v),at(b,y,v),at(b,y,u))
    if(m)block(m,at,a,b,u,v,y-d,y,ink)
  }
  const guard=(a:P,b:P,posts:number)=>{
    edge(a,b,lift(b,1.034),lift(a,1.034))
    if(!m)return
    for(const h of [.215,.431,.645,.856,1.034])m.pipe(lift(a,h),lift(b,h),h>1?.026:.014,grey,7,true)
    for(let i=0;i<=posts;i++){
      const p:P=[a[0]+(b[0]-a[0])*i/posts,a[1]+(b[1]-a[1])*i/posts,a[2]+(b[2]-a[2])*i/posts]
      m.pipe(p,lift(p,1.034),.021,grey,7)
    }
  }
  if(m)m.finishKind=105
  // The crossfall ends at the foot of the first flight. Keep the return
  // passage open along the other side and make the low landing continuous.
  const pad=(s:number,t:number)=>{
    const a=paved(grade,s,t,.174)
    const flank=Math.min(1,Math.max(0,(t-8.412)/.616),Math.max(0,(11.679-t)/.44))
    const f=Math.min(1,Math.max(0,(129.79-s)/2.97),Math.max(0,(s-122.37)/1.76))
    return at(s,a[1]+Math.max(0,base-a[1])*flank*f,t)
  }
  const rows=[wall,122.87,123.31,123.77,124.16,124.63,125.024,foot,126.15,126.82,127.16,knee,front,129.11,129.79]
  for(let j=1;j<rows.length;j++)for(let i=0;i<9;i++){
    const u=8.412+.363*i,v=u+.363
    const a=pad(rows[j-1],u),b=pad(rows[j-1],v),c=pad(rows[j],v),d=pad(rows[j],u)
    deck(a,b,c,d)
    if(m)m.quad(a,b,c,d,0xbcb8ad,107)
  }
  slab(knee,front,inner,outer,mid,.094,iron)
  slab(wall,foot,inner,split,top,.097,steel)
  for(const back of [false,true]){
    const u=back?inner:split+.016,v=back?split-.016:outer
    const s=(i:number)=>back?knee-(knee-foot)*i/n:foot+(knee-foot)*i/n
    const h=(i:number)=>back?mid+(top-mid)*i/n:
      i===0?base:base+firstRise+(mid-base-firstRise)*(i-1)/(n-1)
    // Trace the stringer between the exact two landings. An upright
    // collider at every short tread can catch the walking capsule.
    const lo=back?mid:base,hi=back?top:mid
    const y0=back?hi:lo,y1=back?lo:hi
    if(back)deck(at(foot,y0,u),at(foot,y0,v),at(knee,y1,v),at(knee,y1,u))
    else{
      deck(at(foot,base+firstRise,u),at(foot,base+firstRise,v),at(s(1),h(1),v),at(s(1),h(1),u))
      deck(at(s(1),h(1),u),at(s(1),h(1),v),at(knee,mid,v),at(knee,mid,u))
    }
    for(let i=0;i<n;i++){
      const a=s(i),b=s(i+1),y=h(i+1)
      if(m){
        block(m,at,Math.min(a,b),Math.max(a,b),u,v,y-.032,y,back?0x969a98:0x43484b)
        m.beam(at(a,y-.015,u),at(a,y-.015,v),.033,.032,back?grey:steel)
        m.quad(at(a,h(i),u),at(a,y-.032,u),at(a,y-.032,v),at(a,h(i),v),back?0x7c8182:0x2e343a,105)
      }
    }
    for(const t of [u,v]){
      const a=at(s(0),h(0),t),b=at(s(n),h(n),t)
      guard(a,b,3)
      if(m)m.beam(a,b,.075,.18,iron)
    }
  }
  guard(at(front,mid,outer),at(front,mid,inner),2)
  for(const t of [inner,outer]){
    guard(at(knee,mid,t),at(front,mid,t),1)
    for(const s of [knee,front]){
      const a=lift(pad(s,t),-.047),b=at(s,mid,t)
      if(m)block(m,at,s-.035,s+.035,t-.035,t+.035,a[1],b[1],iron)
      edge(at(s-.035,a[1],t),at(s+.035,a[1],t),at(s+.035,mid,t),at(s-.035,mid,t))
    }
    if(m)m.beam(at(knee,base+.805,t),at(front,base+.805,t),.044,.061,steel)
  }
  guard(at(wall,top,inner),at(foot,top,inner),4)
  guard(at(wall,top,split),at(foot,top,split),4)
}
function porch(grade:WestGrade,deck:Build,m?:Part){
  const rear=123.061,toe=sillEdge,rise=firstRise,limit=125.079
  const base=porchDatum(grade),y=base+2*rise
  const slab=(a:number,b:number,u:number,v:number,h:number)=>{
    deck(at(a,h,u),at(a,h,v),at(b,h,v),at(b,h,u))
    if(m)block(m,at,a,b,u,v,base-.22,h,0xa8a599)
  }
  // Fill the dip between the delivery lane and the first porch riser.
  // A common nosing datum also fixes the left end of the stair apron.
  const toePad=(i:number,j:number)=>{
    const t=11.39+2.81*j/10,s=toe+3.51*i/12
    const p=paved(grade,s,t,.162)
    const blend=Math.min(1,(12-i)/9,Math.max(0,(14.20-t)/.585))
    return at(s,p[1]+Math.max(0,base-p[1])*blend,t)
  }
  for(let i=0;i<12;i++)for(let j=0;j<10;j++){
    const a=toePad(i,j),b=toePad(i,j+1),c=toePad(i+1,j+1),d=toePad(i+1,j)
    deck(a,b,c,d)
    if(m)m.quad(lift(a,.012),lift(b,.012),lift(c,.012),lift(d,.012),0xb6b1a7,107)
  }
  // The extended entry follows the rise at the back of the porch.
  const rearY=y+.194
  const A=at(rear,rearY,11.583),B=at(rear,rearY,17.899)
  const C=at(limit,y,17.899),D=at(limit,y,11.583)
  deck(A,B,C,D)
  if(m)m.solid([lift(A,-.43),lift(B,-.43),lift(C,-.43),lift(D,-.43)],.43,0xa8a599)
  for(const [u,v] of [[11.583,13.182],[14.351,17.899]]){
    slab(limit,toe,u,v,y-rise)
  }
  slab(125.484,toe,11.224,11.583,y-rise)
  const a=at(limit,y,13.182),b=at(limit,y,14.351),c=paved(grade,toe+.178,14.351,.168),e=paved(grade,toe+.178,13.182,.168)
  deck(a,b,c,e)
  if(m){
    m.quad(a,b,c,e,0xc2bfb7,107)
    for(const [p,q] of [[a,e],[b,c]])m.quad(p,q,lift(q,-.1),lift(p,-.28),0xa09989,104)
  }
  return rearY
}
function paving(m:Part){
  m.finishKind=107
  const gr=m.grade
  const q=(s:number,t:number,h=.132)=>paved(gr,s,t,h)
  // The apron widens on the left after the last original fence pier.
  // Fit the forward edge to the garage ramp, including the angled return.
  const start=86.01
  for(let j=0;j<104;j++){
    const a=start+(125-start)*j/104,b=start+(125-start)*(j+1)/104
    const point=(x:number,f:number)=>{
      const l=x<118?-2.045-.17*Math.max(0,(x-106)/12):west(x),r=x<105.4?2.078:2.38+1.09*Math.max(0,Math.min(1,(x-121.8)/2.4))
      return q(x,l+(r-l)*f,.132-.076*Math.max(0,Math.min(1,(91-x)/4.99)))
    }
    for(let k=0;k<15;k++)m.quad(point(a,k/15),point(b,k/15),point(b,(k+1)/15),point(a,(k+1)/15),0xc6c2b7)
  }
  // Narrow dark expansion joints and square drain at the foot of the turn.
  const stripe=(a:number,b:number,c:number,d:number,width:number,h:number,ink:number)=>{
    const n=Math.max(1,Math.ceil(Math.hypot(a-c,b-d)/.24))
    for(let i=0;i<n;i++){
      const at=(j:number)=>q(a+(c-a)*j/n,b+(d-b)*j/n,h)
      m.beam(at(i),at(i+1),width,.009,ink)
    }
  }
  for(const s of [107.71,112.88,118.07])stripe(s,-2.115,s,2.21,.016,.142,0x908e83)
  const bend=(t:number)=>120.18+(1.847-t)*.143
  for(let i=0;i<69;i++){
    const t=-2.192+i*.0594,u=t+.0594,z=bend(t),b=bend(u)
    m.quad(q(z,t,.14),q(b,u,.14),q(b+.143,u,.14),q(z+.143,t,.14),0x363837)
    m.beam(q(z,t,.145),q(z+.146,t,.145),.021,.009,0x939385)
  }
  m.quad(q(119.907,1.459,.141),q(120.405,1.459,.141),q(120.405,2.052,.141),q(119.907,2.052,.141),0x464540)
  for(let i=0;i<9;i++){
    const t=1.459+i*.073
    m.beam(q(119.907,t,.149),q(120.405,t,.149),.031,.01,0x959486)
  }
  const face=(x:number,z:number,h:number):P=>q(x,z,h)
  const lead=(f:number,u:number)=>{
    const s=134.55+.207*u-.97834*2.1,t=-1.36+.97834*u+.207*2.1
    const r=Math.min(1,Math.max(0,(u+3.5)/4.5))
    const a=125+(8.098*Math.min(1,Math.max(0,(u-4.51)/(w-4.51))))
    const b=-4.35+(u+3.5)*(17.45/(w+3.5))
    return face(a+(s-a)*f,b+(t-b)*f,.132+(1-r)*.004)
  }
  for(let i=0;i<45;i++){
    const a=-3.5+(w+3.5)*i/45,b=-3.5+(w+3.5)*(i+1)/45
    for(let j=0;j<20;j++){
      const f=j/20,k=(j+1)/20
      m.quad(lead(f,a),lead(f,b),lead(k,b),lead(k,a),0xb6b1a7)
    }
  }
  // The channel turns twice at the loading bay. Follow its visible
  // grates and the diagonal expansion joint in the reverse shot.
  const drain=[[120.6,-1.921],[124.01,-2.45],[127.84,-2.39],[128.62,-1.994],
    [131.37,.423],[132.438,1.744],[133.43,5.348],[133.86,7.2],[134.27,9.218]]
  for(let i=1;i<drain.length;i++){
    const [s,t]=drain[i-1],[x,z]=drain[i]
    const length=Math.hypot(s-x,t-z),n=Math.ceil(length/.077),u=(x-s)/length,v=(z-t)/length
    const at=(j:number,d:number,h:number)=>q(s+(x-s)*j/n-v*d,t+(z-t)*j/n+u*d,h)
    for(let j=0;j<n;j++){
      m.quad(at(j,-.088,.145),at(j+1,-.088,.145),at(j+1,.088,.145),at(j,.088,.145),0x383936,104)
      m.quad(at(j,-.087,.151),at(j+.388,-.087,.151),at(j+.388,.087,.151),at(j,.087,.151),0x909080,105)
    }
  }
  stripe(123.58,2.92,127.38,-2.389,.056,.15,0xd7d3c6)
  stripe(131.411,.36,134.076,-.93,.031,.149,0x8a877c)
  // Inspection covers and weathering around the wall outfall.
  for(const [s,t,r] of [[109.293,1.85,.265],[124.321,.583,.214],[128.813,-1.412,.282]]){
    const o=q(s,t,.134)
    m.pipe(o,lift(o,.013),r,0x8b887c,16,true)
    m.pipe(lift(o,.011),lift(o,.017),r*.826,0x77766e,16,true)
    for(const x of [-.11,-.055,0,.055,.11])m.beam(q(s+x,t-.106,.158),q(s+x,t+.106,.158),.015,.005,0x989588)
  }
  slabs(gr,(a,b,c,d)=>m.quad(a,b,c,d,0xadaca4,107),.132)
  // Low sill around the sliding-door leaf and dark joint under its track.
  m.quad(p(.06,.951,-.072),p(jamb,.951,-.072),p(jamb,.951,.031),p(.06,.951,.031),0x444745,105)
}
function upperServiceWindows(m:Part){
  // The end bays of the same original 4.55 m grid turn 0.37 degrees.
  // Align to the front surface of the retained dark glazing.
  const plane:Frame=(s,y,d)=>at(s,y,4.46-.0065*(s-88)-d)
  const bar=(a:number,b:number,lo:number,hi:number,d:number,c:number)=>
    block(m,plane,a,b,-.018,d,lo,hi,c)
  m.finishKind=105
  for(let i=0;i<8;i++){
    const a=88.03+i*4.55,b=a+3.81
    for(const [x,z,y,h] of [[a,b,-1.98,1.312],[a-.185,b+.185,2.435,6.315]]){
      if(i>=5&&y<0)continue
      bar(x-.02,z+.02,y-.028,y+.059,.141,white)
      bar(x-.02,z+.02,h-.057,h+.02,.112,0xbcb6a7)
      for(let j=0;j<=4;j++){
        const u=x+(z-x)*j*.25
        bar(u-.033,u+.033,y+.06,h-.057,.087,0xc0bfb5)
      }
      for(const v of y<0?[-.599,.309]:[3.791,5.302])bar(x,z,v-.029,v+.029,.099,tin)
      if(y<0)for(let j=0;j<18;j++){
        const u=x+.085+(z-x-.17)*j/17
        m.quad(plane(u,-1.21,.143),plane(u+.022,-1.21,.143),plane(u+.022,1.227,.143),plane(u,1.227,.143),0x66685e,105)
      }
    }
    if(i<5){
      m.quad(plane(a-.34,1.51,.141),plane(b+.35,1.51,.141),plane(b+.35,2.072,.141),plane(a-.34,2.072,.141),0xbc8e7d,106)
    }
  }
  // Upper remnant of the yellow pipe above the twin returns. Short,
  // sloping brackets keep the run even along the glazed bays.
  const line=(s:number,h:number,d:number)=>at(s,h,4.35+(s-54)*.005-d)
  const gold=0xcda83b
  m.pipe(line(86,1.837,.395),line(103.85,1.837,.395),.076,gold,8,true)
  for(let i=0;i<6;i++){
    const elbow=(j:number)=>line(103.85+.15*Math.sin(j*Math.PI/12),1.687+.15*Math.cos(j*Math.PI/12),.395)
    m.pipe(elbow(i),elbow(i+1),.076,gold,8)
  }
  for(let s=86.6;s<104;s+=2.55){
    m.pipe(line(s,1.757,.412),line(s,1.757,.033),.027,gold,6)
    m.pipe(line(s,1.751,.377),line(s,1.431,.033),.022,gold,6)
  }
  // Exterior extract fans on the existing kitchen windows.
  for(const [s,h] of [[94.74,5.573],[104.08,5.642]]){
    block(m,plane,s-.398,s+.398,.107,.594,h-.51,h,0xd1cfbf)
    for(let i=0;i<6;i++){
      const y=h-.436+.064*i
      m.beam(plane(s-.36,y,.605),plane(s+.133,y,.605),.017,.027,0x7e7f75)
    }
    for(const x of [s-.29,s+.29])m.beam(plane(x,h-.526,.007),plane(x,h-.526,.622),.053,.047,steel)
  }
}
function loadingFacade(m:Part){
  const {wall,wing:width,top}=service
  const sh=(s:number,t0:number,t1:number,h:number,y:number,ink:number,k=106)=>
    m.quad(at(s,h,t0),at(s,h,t1),at(s,y,t1),at(s,y,t0),ink,k)
  const mass=(a:number,b:number,t:number,u:number,y:number,z:number,c:number)=>block(m,at,a,b,t,u,y,z,c)
  const glass=0x333b40
  const window=(s:number,a:number,b:number,y:number,h:number,n:number,ink=glass)=>{
    sh(s,a,b,y,h,ink,105)
    for(let i=0;i<=n;i++){
      const u=a+(b-a)*i/n
      sh(s+.016,u-.016,u+.016,y,h,tin,105)
    }
    for(const u of [y,y+(h-y)*.68,h])sh(s+.017,a,b,u-.016,u+.016,tin,105)
  }
  const noop=()=>{}
  const sillY=porch(m.grade,noop,m)
  steelStair(m.grade,noop,noop,m)
  // The back wall, the two projecting wings and the porch soffit have
  // separate planes. The steel turn is open all the way to the paving.
  m.finishKind=106
  mass(121.53,wall,4.19,18.22,.24,8.953,0xe6e2da)
  mass(121.54,wall+.031,4.18,18.24,7.895,8.508,0xb98d80)
  mass(121.34,wall+.093,4.146,18.277,8.888,9.038,0xd0ccc3)
  sh(wall+.009,width,11.36,.82,top,0x555653)
  window(wall+.018,width+.051,11.34,1.67,4.48,3,0x242a2b)
  window(wall+.024,9.266,11.282,5.554,7.482,4,0x606769)
  sh(wall+.058,8.627,9.61,top,7.23,0x414643,105)
  mass(wall-.02,123.078,8.43,9.671,7.342,7.482,0xd0cdc5)
  // The right wing encloses the outer kitchen corner behind the bamboo.
  mass(wall-.02,125.843,4.21,width,.15,6.973,white)
  mass(wall-.021,125.859,4.19,width+.016,6.108,6.764,0xbe9080)
  mass(wall-.024,125.903,4.156,width+.04,6.967,7.051,0xc4beb4)
  m.finishKind=105
  mass(123.76,125.572,4.413,7.968,7.044,8.824,0xe2dfd7)
  mass(123.52,125.931,4.087,8.214,8.77,8.918,0x454746)
  for(let j=0;j<=6;j++){
    const u=4.435+j*.584
    m.pipe(at(125.587,7.028,u),at(125.587,8.81,u),.022,steel,6)
  }
  mass(125.832,126.543,4.212,8.347,4.862,4.974,0xb6b4a9)
  for(const t of [4.282,5.576,6.91,8.28])m.pipe(at(125.847,4.652,t),at(126.518,4.882,t),.032,steel,6)
  for(const h of [5.029,5.137]){
    m.pipe(at(126.535,h,4.219),at(126.535,h,8.341),.018,steel)
    for(let j=0;j<21;j++){
      const t=4.221+.205*j
      m.pipe(at(126.536,h,t),at(126.536,h-.133,t),.009,steel,5)
    }
  }
  for(const t of [4.257,8.368])m.pipe(at(125.882,.836,t),at(125.882,6.973,t),.041,white,8)
  window(125.86,5.56,7.977,2.147,4.366,3)
  m.pipe(at(125.849,4.537,5.037),at(125.88,4.537,5.037),.109,smoke,12,true)
  // A tiled pier, deep jambs and a high fascia wrap the entrance on the left.
  m.finishKind=106
  mass(wall-.04,125.495,10.844,18.22,4.527,5.99,0xddd9cf)
  mass(wall-.03,125.517,10.842,18.237,5.449,5.877,0xb48678)
  mass(wall-.06,125.568,10.804,18.262,5.985,6.081,0xccc7bd)
  mass(wall-.03,125.483,11.224,11.583,.64,4.54,0xd9d6cd)
  mass(wall-.03,125.483,17.899,18.204,.64,4.54,0xd9d6cd)
  mass(wall-.03,123.061,11.583,17.899,.58,4.548,0x989587)
  mass(123.065,125.455,11.585,17.894,4.483,4.529,0x807f77)
  m.finishKind=105
  window(123.069,11.859,12.819,sillY+.519,4.221,2)
  window(123.069,14.799,15.883,sillY+.519,4.221,2)
  mass(123.244,124.89,11.585,11.603,sillY+.477,4.093,glass)
  for(const s of [123.251,124.071,124.891])mass(s,s+.028,11.602,11.625,sillY+.46,4.114,tin)
  mass(123.062,123.149,12.998,14.55,sillY,3.51,0x202433)
  sh(123.163,13.005,14.542,3.116,3.474,0x525e60,105)
  for(const u of [12.307,14.557])mass(123.095,123.236,u,u+.699,sillY,3.129,0xa6a598)
  for(let j=0;j<12;j++){
    const u=13.01+j*.127
    sh(123.169,u,u+.126,sillY+.382,3.1,[0x242634,0x343441,0x292937][j%3],105)
  }
  for(const y of [sillY+.395,3.107,3.492])mass(123.161,123.187,12.982,14.575,y,y+.027,0xbfbdb2)
  for(const u of [13,13.775,14.55])mass(123.16,123.19,u,u+.021,sillY,3.503,tin)
  sh(123.195,13.008,14.544,sillY,sillY+.384,steel,105)
  for(const u of [12.371,14.984]){
    m.pipe(at(124.925,4.49,u),at(124.925,4.352,u),.011,smoke,5)
    m.pipe(at(124.925,4.35,u),at(124.925,4.171,u),.155,0x8d3f32,10,true)
    m.pipe(at(124.925,4.17,u),at(124.925,4.055,u),.022,0x863528,6)
  }
  // A043. The little red plaque, stainless jambs, fan and conduit are
  // all set inside the recessed doorway, clear of both walking lanes.
  m.finishKind=105
  for(const t of [13.005,14.426]){
    mass(123.19,123.236,t,t+.118,sillY,3.484,0x96948d)
    mass(123.237,123.247,t+.022,t+.042,sillY,3.484,0xc6c4b8)
  }
  mass(123.134,123.201,13.532,14.014,3.555,3.685,0x722e24)
  for(let i=0;i<4;i++)mass(123.202,123.213,13.589+.102*i,13.629+.102*i,3.593,3.648,0xcbbd8e)
  for(const t of [12.811,14.598])mass(123.203,123.238,t,t+.086,2.807,3.355,0x8f4638)
  for(const t of [12.282,15.25]){
    mass(123.073,123.113,t-.067,t+.067,2.028,4.211,0x79766d)
    for(const h of [2.487,3.076,3.416,3.832])
      m.beam(at(123.106,h,t-.459),at(123.106,h,t+.459),.028,.024,0x817f73)
  }
  const fan=at(124.021,3.919,13.462)
  m.pipe(fan,lift(fan,.596),.017,smoke,6)
  m.pipe(lift(fan,-.074),lift(fan,.042),.102,0x484845,9,true)
  for(let j=0;j<3;j++){
    const angle=2*j*Math.PI/3
    m.beam(fan,at(124.021+Math.cos(angle)*.491,3.911,13.462+Math.sin(angle)*.491),.072,.015,smoke)
  }
  // The kitchen's service wires run in a bundle above the fascia.
  for(let i=0;i<3;i++){
    const run=(u:number)=>at(125.623+.18*u,6.097+.24*i+.021*u-.158*4*u*(1-u),18.19-7.403*u)
    for(let j=0;j<13;j++)m.pipe(run(j/13),run((j+1)/13),.013,0x454440,5)
    m.pipe(run(1),at(125.879,7.228+.036*i,8.419),.012,0x484747,5)
    m.pipe(run(0),at(125.492,5.829,18.152),.012,0x484747,5)
    const lead=(v:number)=>at(125.879+12*v,7.228+.036*i+.48*v-.406*4*v*(1-v),8.419+v*(2.076+i*.315))
    for(let j=0;j<12;j++)m.pipe(lead(j/12),lead((j+1)/12),.012,0x484747,5)
  }
  m.pipe(at(137.879,4.674,10.81),at(137.879,7.877,10.81),.044,steel,8,true)
  m.pipe(at(137.879,7.703,10.419),at(137.879,7.78,11.215),.034,steel,8,true)
  for(const t of [10.847,11.335,11.827,12.318]){
    m.pipe(at(125.598,5.41,t),at(125.598,6.497,t),.015,steel,6)
  }
  for(const y of [5.506,5.956,6.492])m.pipe(at(125.598,y,10.847),at(125.598,y,12.318),.016,steel,6)
  // Slender stems form the existing screen. Leave the stair landing open.
  m.finishKind=104
  for(let i=0;i<64;i++){
    const angle=i*.94,v=4.564+(i%32)*.149
    const s=126.277+Math.min(1,(v-4.564)/2.97)*1.849+.068*Math.sin(angle)+(i>=32?.238:0),y=ground(m.grade,at(s,0,v))+.145
    const z=2.72+.527*Math.sin(i*1.873),t=v+.128*Math.sin(i)+.335*Math.max(0,v-7.725)
    const tip=at(s+.064*Math.sin(i*3.6),y+z,t)
    m.pipe(at(s,y,v),tip,.012,0x82805b,5)
    for(let j=0;j<8;j++){
      const a=angle+j*2.12,p=lift(tip,-.039-.258*j)
      const q=at(s+.245*Math.cos(a),p[1]+.33,t+.27*Math.sin(a))
      m.pipe(p,q,.005,0x808457,4)
      for(let k=0;k<3;k++){
        const b=a+k*1.94,r=lift(q,-k*.086)
        m.tri(r,lift(r,.066),at(s+.352*Math.cos(b),r[1]+.176,t+.346*Math.sin(b)),
          [0xa1a76a,0x8c9758,0xb4b879,0x777d4a][(i+j+k)%4],105)
      }
    }
  }
}
function guardRoom(m:Part,p:Frame){
  // Low guard room behind the garage. Rear side aligned to the nine
  // vertical brick recesses in the outward view from Huashan Road.
  const {l,u,a,b}=room
  const sl=(x:number,z:number,c:number,d:number,h:number,y:number,ink:number)=>
    block(m,p,x,z,c,d,h,y,ink)
  const facade=(x:number,z:number,v:number,y:number,h:number,c:number,k=105)=>
    m.quad(p(x,y,v),p(z,y,v),p(z,h,v),p(x,h,v),c,k)
  const flank=(x:number,i:number,j:number,y:number,h:number,c:number,k=106)=>
    m.quad(p(x,y,i),p(x,y,j),p(x,h,j),p(x,h,i),c,k)
  const reddish=0xb38570,ochre=0xd4b393
  m.finishKind=106
  sl(l,u,a,b,-.21,4.524,0xdab7a3)
  sl(u-.846,u+.024,a-.106,b+.071,.089,4.644,ochre)
  flank(u+.034,a-.095,b+.059,.869,4.61,reddish)
  // The brick reveals are modelled with recessed shadow strips.
  for(let j=0;j<3;j++)for(let i=0;i<3;i++){
    const k=a+.467+j*1.468+i*.298
    flank(u+.049,k,k+.157,2.562,4.249,0x6e4b39,106)
    sl(u+.035,u+.098,k-.049,k,2.531,4.27,0xb17f66)
    sl(u+.038,u+.097,k+.157,k+.199,2.528,4.27,0xbb8c72)
  }
  for(let i=0;i<15;i++){
    const k=a+.072+i*.317
    sl(u+.045,u+.087,k,k+.027,1.132,2.418,0xc49b7c)
  }
  sl(u+.039,u+.087,a-.08,b+.04,2.412,2.524,0xad7a61)
  // Corrugated pink fascia with a bevel and two pale return caps.
  m.finishKind=105
  sl(l-.176,u+.053,a-.179,b+.131,4.577,4.792,0xb88673)
  sl(l-.178,u+.059,a-.192,b+.133,4.551,4.621,0xb9a288)
  for(let j=0;j<24;j++){
    const t=l+(u-l)*j/24
    facade(t,t+.022,a-.185,4.624,4.787,0xc59b8c)
  }
  // Two integrated grilles with a separate sill and a return-side door.
  for(const x of [l+1.199,l+2.263]){
    const z=x+.918
    facade(x,z,a-.016,2.024,3.899,0x485052)
    sl(x-.067,z+.061,a-.132,a-.013,1.917,2.054,0xb8b2a3)
    for(let i=0;i<=7;i++){
      const t=x+(z-x)*i/7
      m.pipe(p(t,2.025,a-.074),p(t,3.932,a-.074),.013,tin,6)
    }
    for(const y of [2.093,3.286,3.701,3.914])m.beam(p(x,y,a-.106),p(z,y,a-.106),.046,.029,steel)
  }
  for(const h of [2.706,3.497]){
    sl(l+.174,l+.923,a-.399,a-.032,h,h+.574,0xd8d5cb)
    m.pipe(p(l+.417,h+.29,a-.388),p(l+.417,h+.29,a-.423),.218,steel,12,true)
    for(let i=0;i<6;i++){
      const y=h+.137+i*.063
      m.beam(p(l+.243,y,a-.439),p(l+.591,y,a-.439),.023,.022,tin)
    }
    for(const x of [l+.178,l+.873])m.beam(p(x,h-.033,a-.011),p(x,h-.033,a-.431),.047,.048,steel)
  }
  // A short covered passage. Keep the open area as a recess, with
  // neither collision nor exposed grass through the entrance.
  sl(l+.11,l+.281,depth-.13,a+.04,.012,3.899,0x2c2d30)
  sl(l-.11,u+.062,depth-.064,a+.014,3.976,4.053,0x656761)
  sl(l+.24,u+.075,depth,a-.01,3.938,3.984,0x454647)
  for(const x of [l+.318,u-.447])m.pipe(p(x,1.014,a-.071),p(x,3.954,a-.071),.042,0x484941,7)
  for(const v of [depth+.749,a-.673])flank(u-.558,v,v+.296,3.462,3.666,0xe9d8a8,105)
  const groundPoint=(x:number,v:number)=>{
    const q=p(x,0,v)
    return lift(q,ground(m.grade,q)+.114)
  }
  if(!m.grade.court)for(let i=0;i<18;i++)for(let j=0;j<22;j++){
    const q=(x:number,v:number)=>groundPoint(l+.223+(u+1.68-l-.223)*x/18,depth+(b-depth)*v/22)
    m.quad(q(i,j),q(i+1,j),q(i+1,j+1),q(i,j+1),i<10?0x696659:0xb9b2a2,107)
  }
  // Recessed high vent in the red-brick end wall, short pipe and tap.
  flank(w+.024,2.697,3.146,3.613,4.031,0x55483d,105)
  flank(w+.031,2.726,3.121,3.652,3.989,0x292b27,105)
  for(let i=0;i<3;i++){
    const h=3.698+.113*i
    m.beam(p(w+.046,h,2.729),p(w+.046,h,3.128),.031,.028,0x524f42)
  }
  const spigot=groundPoint(w+.057,.674)
  m.pipe(spigot,lift(spigot,.533),.031,tin,7)
  m.pipe(lift(spigot,.533),p(w+.192,spigot[1]+.533,.674),.027,steel,7,true)
  // The tape runs through the four stone bowls without crossing the road.
  if(!m.grade.court)for(let i=1;i<planters.length;i++){
    const atPot=(j:number)=>{
      const [s,t]=planters[j]
      return paved(m.grade,s,t,.745)
    }
    const x=atPot(i-1),y=atPot(i)
    m.beam(x,y,.026,.042,0xe6c345)
  }
}
// Match the toe of the ramp to the road on the open side. The return
// to the two older slabs is triangular in plan, with a camber across it.
function apronJoint(gr:WestGrade,deck:Build,m?:Part){
  const grid=[125.58,125.88,126.24,126.48,126.87,127.28,127.83,128.37,129,129.66,130.28,131.03,131.68]
  if(!m){
    const bearing=(s:number,t:number)=>{
      const f=Math.min(1,(131.68-s)/2.2,(t-6.86)/1.22,(18.31-t)/1.02)
      return paved(gr,s,t,.141*Math.max(0,f))
    }
    for(let i=1;i<grid.length;i++)for(let j=0;j<32;j++){
      const a=grid[i-1],b=grid[i],u=6.86+(18.31-6.86)*j/32,v=6.86+(18.31-6.86)*(j+1)/32
      if(u<11.24&&v>8.45&&b<126.615)continue
      deck(bearing(a,u),bearing(a,v),bearing(b,v),bearing(b,u))
    }
  }
  const corner=(i:number,j:number)=>{
    const q=i/23,t=17.724+4.93*q
    const a=124.687+(129.39-124.687)*q,b=133.826+(129.39-133.826)*q
    const s=a+(b-a)*j/24
    const k=Math.min(1,(23-i)/6,j/4,(24-j)/4)
    return paved(gr,s,t,m ? .168+.016*k : .119+.032*k)
  }
  for(let i=0;i<23;i++)for(let j=0;j<24;j++){
    const a=corner(i,j),b=corner(i+1,j),c=corner(i+1,j+1),d=corner(i,j+1)
    if(m){
      if(i===22)m.tri(a,b,d,0xbeb9ae,104)
      else m.quad(a,b,c,d,0xbeb9ae,104)
    }else if(i<22)deck(a,b,c,d)
  }
}
function turningLane(m:Part){
  const fittings=m,gr=m.grade
  const pt=(s:number,t:number,h=.162)=>{
    const q=paved(gr,s,t,h)
    if(gr.court){
      const [k,v]=approach(q[0],q[2])
      const y=roadLevel(q[0],q[2])
      if(y!==undefined)q[1]=Math.min(q[1],y-.081)
      else if(k>=58.5&&k<=68.8&&v< -24&&v>=-28.6)q[1]-=h+.021
    }
    return q
  }
  if(gr.court){
    const original=m
    m=Object.create(original) as Part
    m.quad=(a,b,c,d,col,kind)=>{
      if(!inSheet(a,b,c,d))original.quad(a,b,c,d,col,kind)
    }
    m.tri=(a,b,c,col,kind)=>{
      if(!inSheet(a,b,c,c))original.tri(a,b,c,col,kind)
    }
  }
  const mix=(a:number,b:number,f:number)=>a+(b-a)*f
  // Join the two lanes exactly where the main-road surface starts.
  // These stations meet avenueFrame(6,-2.16), (6,2.236), (6,7.09).
  const sweeps=[
    [3.41,124.12,124.42,126.91],[4.67,124.08,126.79,128.97],
    [5.61,124.04,127.77,130.64],[6.34,124.01,128.375,131.61],
    [7.06,123.99,128.745,132.37],[7.94,123.94,128.949,133.04],
    [9.06,123.88,129.045,133.58],[10.02,123.85,128.99,133.99],
    [10.92,123.81,128.847,134.41],[11.22,123.792,128.795,134.65],[11.63,123.76,126.059,134.84],
    [12.33,123.72,126.27,135.44],[12.91,123.69,126.24,136.04],
    [13.62,123.65,126.27,136.98],[14.19,123.62,126.31,138.02],
    [14.68,123.59,126.34,139.18],[15.22,123.54,126.43,140.91],
    [16.06,123.5,126.44,143.77],[17.724,123.44,126.48,147.03],
    [18.31,123.42,126.48,146.54]
  ]
  // The pavement at the kitchen stays on the graded terrain. Narrow
  // the street at the service entrance, flaring out at the brick return.
  for(let i=0;i<sweeps.length-1;i++){
    const a=sweeps[i],b=sweeps[i+1]
    const n=Math.max(1,Math.ceil((b[0]-a[0])/.36))
    const sample=(j:number,k:number,l:number,h:number)=>{
      const s=mix(a[k],b[k],j/n),v=mix(a[k+1],b[k+1],j/n)
      const t=mix(a[0],b[0],j/n)
      const xy=k===1&&t>=11.58&&t<=17.9?Math.max(125.079,s):s
      return pt(mix(xy,v,l),t,h)
    }
    for(let j=0;j<n;j++){
      for(let side=1;side<=2;side++){
        const count=side===1?8:38
        if(i===sweeps.length-2&&side===2)continue
        const q=(x:number,y:number)=>sample(x,side,y/count,side===1?.156:.162)
        for(let r=0;r<count;r++)m.quad(q(j,r),q(j,r+1),q(j+1,r+1),q(j+1,r),side===1?0xbcb8ad:0xb6b1a7,107)
      }
      // B132 and A041. Follow the painted bend around the garage corner
      // to the guard room. The four stone bowls stand on this apron.
      if(a[0]>=10.02&&b[0]<=17.724){
        const apron=(x:number,k:number)=>{
          const t=mix(a[0],b[0],x/n),s=mix(a[3],b[3],x/n)
          const u=mix(11.64,w-.024,Math.min(1,(t-10.02)/(13.62-10.02)))
          const v=mix(-.024,room.a,Math.max(0,(t-13.62)/(17.724-13.62)))
          return pt(mix(s,134.55+.207*u+.97834*v,k),mix(t,-1.36+.97834*u-.207*v,k),mix(.162,.15,k))
        }
        for(let r=0;r<12;r++){
          const l=r/12,h=(r+1)/12
          m.quad(apron(j,l),apron(j,h),apron(j+1,h),apron(j+1,l),0xb9b2a2,107)
        }
      }
      if(i<1||i===sweeps.length-2)continue
      for(const side of i<4?[1]:[1,2]){
        const kerb=(x:number,s:number,h:number)=>{
          const loc=sample(x,side,s,h)
          const along=mix(a[2],b[2],x/n)
          if(side===1&&a[0]>=8.86&&a[0]<11.63){
            const base=porchDatum(gr),k=Math.max(0,Math.min(1,(129.79-along)/2.97))
            loc[1]+=k*Math.max(0,base-(loc[1]-h+.16))
          }
          return loc
        }
        const q=(x:number)=>kerb(x,1,.204)
        const start=q(j),end=q(j+1)
        if(side!==1||a[0]<11.63)m.beam(start,end,side===1?.087:.105,.009,0xf4d57f)
        if(side===1&&a[0]<11.63){
          const curb=(x:number)=>kerb(x,.961,.217)
          m.beam(curb(j),curb(j+1),.115,.187,0xaaa397)
        }
      }
    }
  }
  apronJoint(gr,()=>{},m)
  // Northern exit. Keep the full carriageway and match the five-way
  // subdivision of each lane along the joint with Huashan Road.
  const edgeA=[147.03,17.724],endA=[140.185,24.222],endB=[137.056,21.134],endC=[133.602,17.724]
  const mid=(edgeA[0]+endC[0])/2
  for(const [a,b,lo,hi] of [[endA,endB,edgeA[0],mid],[endB,endC,mid,endC[0]]] as const){
    const sample=(j:number,k:number)=>{
      const f=j/28,u=k/10
      const s=mix(mix(lo,hi,u),mix(a[0],b[0],u),f)
      const t=mix(17.724,mix(a[1],b[1],u),f)
      return pt(s,t,mix(.162,.111,b===endC?f+(1-f)*u:f))
    }
    for(let j=0;j<28;j++)for(let k=0;k<10;k++){
      if(b===endC&&k===9)m.tri(sample(j,k),sample(j,k+1),sample(j+1,k),0xb6b1a7,107)
      else m.quad(sample(j,k),sample(j,k+1),sample(j+1,k+1),sample(j+1,k),0xb6b1a7,107)
    }
  }
  // Planters and short striped posts tucked against the end wall.
  m=fittings
  m.finishKind=104
  for(const [i,[s,t,r]] of planters.entries()){
    const [x0,y0,z0]=courtBowls[i]
    const center:P=gr.court?[x0,y0,z0]:pt(s,t,.11)
    const v=(a:number,b:number,h:number):P=>gr.court?[center[0]+a,h,center[2]+b]:at(s+a,h,t+b)
    const stack=(y:number,h:number,r:number,ink:number)=>m.pipe(lift(center,y),lift(center,y+h),r,ink,12,true)
    stack(0,.106,r*.53,0x9f9684)
    stack(.095,.234,r*.316,0xb6ac94)
    stack(.301,.139,r*.719,0xc8bfa7)
    stack(.42,.123,r*.963,0xbfb29d)
    stack(.529,gr.court?.151:.076,r,0xd0c5ac)
    for(let j=0;j<14;j++){
      const phi=j*Math.PI/7,x=Math.cos(phi),z=Math.sin(phi)
      m.pipe(v(.32*x,.32*z,center[1]+.321),v(.433*x,.433*z,center[1]+.517),.061,0xc5b99e,6)
    }
    stack(gr.court?.608:.603,.012,r*.876,0x554c3e)
    for(let j=0;j<9;j++){
      const phi=j*2.4,d=.245*Math.sqrt(j/9)
      const top=v(d*Math.cos(phi),d*Math.sin(phi),center[1]+(gr.court?.617:.604))
      m.plant(top,.196+.164*Math.cos(j*1.313)**2,j%2?2:5)
    }
  }
  if(!gr.court)for(const s of [139.176,143.432]){
    const q=pt(s,13.73-.19*(s-138.14),.126)
    for(let i=0;i<5;i++)m.pipe(lift(q,i*.103),lift(q,(i+1)*.103),.067,i%2?0x2d2925:0xd8b853,8,i===4)
  }
}
export function yardFittings(m:Part){
  const prior=m.finishKind
  paving(m)
  boundary(m)
  shutter(m)
  bins(m)
  returnWing(m)
  upperServiceWindows(m)
  loadingFacade(m)
  turningLane(m)
  guardRoom(m,m.grade.court?roomAxis:p)
  m.finishKind=prior
}
