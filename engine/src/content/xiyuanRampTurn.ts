// SPDX-License-Identifier: MIT
// Xiyuan west ramp. Use the existing surveyed grade, with the shore
// junction anchored by the plate, lids and two poles in both films.
import type {Point as P} from './xiyuanWest'
import type {SurfaceData} from './surface'
import type {Lot} from '../view/xiyuanWest'
import {entry,limit,streetY,waterside} from './huashanFork'

type Lane=(s:number,t:number,h?:number)=>P
const lerp=(a:number,b:number,f:number)=>a+(b-a)*f
const up=(a:P,h:number):P=>[a[0],a[1]+h,a[2]]
const curve=(v:number)=>{const k=Math.max(0,Math.min(1,v));return k*k*(3-2*k)}
const toe=-1196.63
const axis=(x:number)=>-387.91-(x-toe)*(x<toe?13.09/31.87:9.24/14.91)
const inland=(x:number)=>axis(x)-2.264-.113*curve((x-toe)/3)-.257*curve((x+1188.76)/2.38)
const kerb=(x:number)=>axis(x)+2.259+.273*curve((x-toe+1.6)/4)-.259*curve((x+1188.76)/2.38)
const tip=-1186.38
const right=(s:number)=>2.025+.22*curve((10-s)/5)
const left=(s:number)=>-2.045-.26*curve((8-s)/5)
const gray=0xc1beb3
const taper=(x:number)=>.11-.014*(1-curve((x+1211.86)/2.86))-.011*curve((x+1187.65)/1.27)
function apron(m:Lot,shore:Lane,ramp:Lane){
  // Approach and bend, following the native crown. The change in road
  // bearing occurs at the garage-side tangent of 613986274.0.
  m.finishKind=107
  const begin=-1214.10
  for(let i=0;i<90;i++){
    const x=lerp(begin,tip,i/90),z=lerp(begin,tip,(i+1)/90)
    const at=(u:number,v:number)=>shore(u,lerp(inland(u),kerb(u),v/16),taper(u))
    for(let j=0;j<16;j++)m.quad(at(x,j),at(z,j),at(z,j+1),at(x,j+1),gray)
  }
  // Light grey broom-finished concrete on the incline. The height below
  // the surface remains the same as that of the existing lane.
  for(let i=0;i<230;i++){
    const a=lerp(1.172,90.95,i/230),b=lerp(1.172,90.95,(i+1)/230)
    const point=(s:number,j:number)=>ramp(s,lerp(left(s),right(s),j/11),.131-.014*curve((s-88)/2.92))
    for(let j=0;j<11;j++)m.quad(point(a,j),point(b,j),point(b,j+1),point(a,j+1),0xc3bfb5)
  }
  for(const s of [6.487,13.48,19.011,24.43,29.281,38.021,44.705,51.113,57.859,64.173,70.513,77.006,83.107,88.232]){
    for(let i=0;i<13;i++){
      const a=lerp(left(s),right(s),i/13),b=lerp(left(s),right(s),(i+1)/13)
      const q=(t:number,d:number)=>ramp(s+.031*t+d,t,.142)
      m.quad(q(a,0),q(a,.013),q(b,.013),q(b,0),0x8e8a7f,104)
    }
  }
  // Narrow granular strip at the retaining-wall toe. No new trees.
  for(let i=0;i<144;i++){
    const a=3.725+.587*i,b=a+.587
    const x=left(a),z=left(b)
    m.quad(ramp(a,x,.138),ramp(a,x+.043,.138),ramp(b,z+.045,.138),ramp(b,z,.138),0x969080,104)
    if(i%3===0){
      const q=ramp(a+.176,x+.058,.142)
      m.plant(q,.064+.035*Math.sin(i),i%6===0?2:5)
    }
  }
}
function roundCover(m:Lot,at:Lane,u:number,v:number,r:number,h:number){
  const pt=(t:number,size:number,dy:number)=>at(u+r*size*Math.cos(t),v+r*size*Math.sin(t),h+dy)
  const center=at(u,v,h+.006)
  for(let i=0;i<32;i++){
    const a=i*Math.PI/16,b=(i+1)*Math.PI/16
    for(const [x,z,c] of [[1.31,1.038,0xd6d1c4],[1.038,1,0x5b5953],[1,.91,0x939084],[.91,.867,0x78756a]]){
      m.quad(pt(a,x,.004),pt(b,x,.004),pt(b,z,.005),pt(a,z,.005),c,104)
    }
    m.tri(pt(a,.867,.005),pt(b,.867,.005),center,0x77756e,105)
    const t=a+.12
    m.quad(pt(a,.531,.011),pt(t,.53,.011),pt(t,.809,.011),pt(a,.81,.011),0x939185,105)
  }
  for(let i=-3;i<=3;i++){
    const w=.412*Math.sqrt(1-i*i/12.25)
    m.beam(at(u-w*r,v+i*r*.115,h+.015),at(u+w*r,v+i*r*.115,h+.015),.012,.005,0x9d998e)
  }
}
function inspection(m:Lot,shore:Lane,ramp:Lane){
  // The large rectangular tread is on the side nearer the stone wall.
  // The third circular lid is visible near the camera when looking back.
  const face=(a:number,b:number,x:number,z:number,h:number,ink:number)=>
    m.quad(ramp(a,x,h),ramp(b,x,h),ramp(b,z,h),ramp(a,z,h),ink,105)
  roundCover(m,ramp,4.327,.438,.361,.146)
  roundCover(m,ramp,-.293,.203,.318,.139)
  roundCover(m,shore,-1193.97,-390.83,.341,.143)
  // In the reverse view the second shore cover passes the parked car.
  roundCover(m,shore,-1191.187,-392.83,.314,.135)
  const a=2.46,b=4.285,l=-1.145,r=-.136
  face(a-.126,b+.152,l-.096,r+.111,.144,0xd5d0c2)
  face(a,b,l,r,.151,0x716f65)
  for(let j=0;j<3;j++){
    const x=lerp(a,b,j/3)+.016,z=lerp(a,b,(j+1)/3)-.016
    face(x,z,l+.022,r-.022,.159,j===1?0x9f9a90:0x807e74)
    for(let i=0;i<12;i++)for(let k=0;k<6;k++){
      const s=x+.049+.086*k,t=l+.086+.076*i
      const q=(u:number,v:number)=>ramp(s+u,t+v,.165)
      m.quad(q(.006,-.015),q(.023,.003),q(-.007,.017),q(-.022,0),j===1?0x7f7b70:0xa6a296,105)
    }
  }
  face(2.252,2.708,.52,1.09,.149,0x595951)
  for(let i=0;i<10;i++){
    const t=.531+i*.058
    face(2.254,2.699,t,t+.024,.157,0xa3a096)
  }
  // Paired saw cuts and the pale repaired slot towards the shoreline.
  for(let j=0;j<18;j++){
    const t=-2.68+j*.261,u=t+.261
    const pt=(t:number,h:number)=>ramp(2.231+t*.135+h,t,.14)
    m.quad(pt(t,-.037),pt(t,.073),pt(u,.073),pt(u,-.037),0xd0cabc,107)
    m.quad(pt(t,-.066),pt(t,-.039),pt(u,-.039),pt(u,-.066),0x7e7a6f,104)
  }
  for(let j=0;j<14;j++){
    const s=2.296-j*.269,v=s-.269
    const edge=(u:number,t:number)=>ramp(u,1.341-.089*u+t,.122+.016*curve((u-.966)/.381))
    m.quad(edge(s,-.081),edge(s,.086),edge(v,.086),edge(v,-.081),0xd3cdbf,107)
  }
}
function fittings(m:Lot,shore:Lane,ramp:Lane){
  // The white poles on the water side are independent landmarks. The
  // nearer one carries camera heads. The second has a short light arm.
  m.finishKind=105
  for(const [x,z,k] of [[-1195.589,-385.728,0],[-1197.548,-384.965,1]]){
    const q=shore(x,z,.075)
    if(k){
      // The streetlight itself uses its original mesh and contact post.
      m.box([x-.079,q[1]+2.54,z+.032],.079,.437,.127,0x3f4442)
      continue
    }
    const h=5.601
    m.pipe(up(q,-.31),up(q,.267),.101,0xc9c8bd,10,true)
    m.pipe(up(q,.252),up(q,h),.068,0xe7e5db,10,true)
    for(const y of [.285,1.954,h-.392])m.pipe(up(q,y),up(q,y+.042),.074,0x989c98,9)
    m.box([x+.092,q[1]+1.824,z+.093],.194,.275,.158,0xe8e3d7)
    for(const sign of [-1,1]){
      const base=up(q,h-.35+.106*sign),end:P=[x+.161*sign,base[1]-.061,z-.253]
      m.pipe(base,end,.032,0xafafa6,7)
      m.box(end,.112,.106,.186,0xd1cdbf)
      m.pipe([end[0],end[1],end[2]-.091],[end[0],end[1]-.016,end[2]-.116],.041,0x343b3a,8,true)
    }
  }
  // Dark curb stones along the waterline. The backward face follows
  // the underlying bank, with no change in lake level or route width.
  m.finishKind=104
  const begin=-1214.08
  for(let i=0;i<49;i++){
    const a=lerp(begin,tip,i/49),b=lerp(begin,tip,(i+1)/49)
    const front=(x:number,h:number)=>shore(x,kerb(x),taper(x)+h)
    const back=(x:number,h:number):P=>{
      const q=front(x,h)
      return [x+.058,q[1],q[2]+.131]
    }
    m.quad(front(a,-.056),front(b,-.056),front(b,.086),front(a,.086),i%3?0x777568:0x817d71)
    m.quad(front(a,.086),front(b,.086),back(b,.085),back(a,.085),0xa7a293)
    m.quad(back(a,.085),back(b,.085),back(b,-.284),back(a,-.284),0x716e64)
    m.beam(front(a,.087),back(a,.087),.011,.005,0x686559)
  }
  // Low return of the existing retaining wall, with the clipped hedge
  // beside it in the view along the shore.
  const pad=(s:number,t:number,h:number)=>ramp(s,t,h)
  const edge=(s:number,t:number,h:number)=>pad(s,t,h+.027)
  const a=2.626,b=3.587,z=-3.251,x=-2.302
  const base=[edge(a,z,-.17),edge(b,z,-.17),edge(b,x,-.17),edge(a,x,-.17)]
  m.solid(base,1.061,0x8c8678)
  m.solid(base.map(p=>up(p,1.055)),.096,0xa7a192)
  for(let i=0;i<7;i++)for(let j=0;j<6;j++){
    const s=a-.361+i*.174,t=z-.11-j*.291
    const h=.191+.051*Math.sin(i*1.619+j*1.553)
    m.plant(pad(s,t,h),.841+.095*Math.sin(i*1.765-j),3)
  }
  for(let i=0;i<6;i++){
    const s=a+.024+i*.142
    m.beam(edge(s,z,.975),edge(s,x,.975),.013,.005,0x8c8678)
  }
}
function returns(m:Lot,ramp:Lane){
  // Close the small triangular recess inside the view towards the bridge.
  // Its inner edge laps the last few centimetres of the ramp surface and
  // the other end dies into the same water-side road crossfall.
  const hinge=(i:number,j:number)=>{
    const t=lerp(2.188,5.486,i/15),x=(t-2.188)/3.298
    const a=2.057+.541*t,b=5.702-.369*x
    return ramp(lerp(a,b,j/12),t,.132+.007*(1-x))
  }
  m.finishKind=107
  for(let i=0;i<15;i++)for(let j=0;j<12;j++)
    m.quad(hinge(i,j),hinge(i+1,j),hinge(i+1,j+1),hinge(i,j+1),gray)
  // Pave the shadow line where the old bank ends before the hinge.
  // The edge rises by 2 cm into the gravel behind the sandstone return.
  const lip=(i:number,j:number)=>{
    const t=lerp(-2.251,-3.347,i/8),f=j/9
    const s=lerp(1.261+.153*(t+2.31),2.716,f)
    return ramp(s,t,.138+.022*(i/8)*f)
  }
  for(let i=0;i<8;i++)for(let j=0;j<9;j++)
    m.quad(lip(i,j),lip(i+1,j),lip(i+1,j+1),lip(i,j+1),gray)
  const soil=(i:number,j:number)=>{
    const u=i/16,t=lerp(2.391,5.758,u)
    const s=lerp(5.702-.369*u,13.226,j/34)
    const h=.123+.067*Math.sin(Math.PI*u)-.204*curve((j-27)/7)
    return ramp(s,t,h)
  }
  for(let i=0;i<16;i++)for(let j=0;j<34;j++)
    m.quad(soil(i,j),soil(i+1,j),soil(i+1,j+1),soil(i,j+1),0x798750,4)
  // A worn saw cut runs from the retaining-wall corner across the near
  // edge of the diamond-plate frame. Each edge is independently chipped.
  for(let i=0;i<88;i++){
    const at=(k:number,v:number,h:number)=>{
      const t=-2.387+k*.0496
      const s=2.207+.132*t+.012*Math.sin(1.687*k)+.008*Math.cos(.371*k)
      return ramp(s+v,t,h)
    }
    const edge=(k:number,side:number)=>at(k,side*(.084+.016*Math.sin(.833*k+1.53*side)),.148)
    for(const side of [-1,1]){
      m.quad(edge(i,side),edge(i+1,side),at(i+1,.011*side,.149),at(i,.011*side,.149),
        i%7===1?0xc4bfb1:0xd5cfc2,107)
    }
    m.quad(at(i,-.011,.149),at(i,.011,.149),at(i+1,.011,.149),at(i+1,-.011,.149),0x756e63,104)
  }
  for(let i=0;i<172;i++){
    const s=3.86+m.rand()*82.66
    const t=left(s)+.067+.65*m.rand()**2
    const d=.014+.025*m.rand(),angle=6.28*m.rand()
    const c=Math.cos(angle)*d,b=Math.sin(angle)*d
    const point=(a:number,k:number)=>ramp(s+c*a-b*k,t+b*a+c*k,.144)
    m.quad(point(-1,0),point(.164,.516),point(1,0),point(.31,-.485),
      [0x908158,0x85805c,0x736747,0x9b875b][i%4],104)
  }
}
// One and the same post exists as a visible street fitting and in the
// hsreal-lamp contact page. Move both together to the visible shore.
export function rampLamp(surface:SurfaceData,x:number,y:number,z:number):P|undefined{
  if(Math.abs(x+1190.5)>1.248||Math.abs(z+388.05)>1.824)return
  const a=-1197.548,b=-384.965
  return [a+.84*(x+1190.5),surface.height(a,b)+.089+(y+4.617)*1.116,b+.84*(z+388.05)]
}
export function rampTree(x:number,z:number):[number,number]|undefined{
  if(Math.abs(x+1193.3)<.033&&Math.abs(z+383.6)<.033)return [-1188.54,-389.34]
  // Keep the three existing trees and their forest IDs. The large trunk
  // is at the turn of the stone wall. The pair occupy the bank behind it.
  if(Math.abs(x+1191.4)<.033&&Math.abs(z+397.9)<.033)return [-1200.93,-391.73]
  if(Math.abs(x+1191.9)<.033&&Math.abs(z+406.6)<.033)return [-1205.23,-404.75]
  if(Math.abs(x+1192.4)<.033&&Math.abs(z+415.3)<.033)return [-1206.43,-413.61]
}
// The dark square post by the hydrant is part of the older WSP street
// furniture. Its new station at the water-side kerb is outside the
// original fragment's +/-16.384 m range. Repack its four stock pieces in
// the ramp lot at the same dimensions and re-index the native collider.
const postX=-1170.712,postZ=-399.691
const postGround=(s:SurfaceData)=>{
  const edge=limit(waterside,postX)
  return streetY(s,postX,edge)-.175*(postZ-edge)-.075
}
export function rampPostInk(x:number,z:number,color:number){
  if(x< -1194.79||x> -1193.595||z< -393.68||z> -393.309)return false
  return color===0x565e5f||color===0x868982||color===0xa9afad||color===0xf3f1e8
}
export function rampPostContact(s:SurfaceData,x:number,y:number,z:number):P|undefined{
  if(Math.abs(x+1193.724)>.079||Math.abs(z+393.542)>.078)return
  return [postX+(x+1193.724),postGround(s)+y+4.847,postZ+(z+393.542)]
}
function returnPost(m:Lot){
  const h=postGround(m.grade.surface)
  const piece=(a:number,b:number,w:number,y:number,height:number,c:number)=>{
    const pt=(d:number):P=>[postX+.99836*d,h+y,postZ-.05733*d]
    m.beam(pt(a),pt(b),w,height,c)
  }
  m.finishKind=105
  piece(-.111,.111,.222,-.012,.25,0x93958e)
  piece(-.0635,.0635,.127,2.99,5.98,0xe6e5db)
  piece(-.981,.081,.215,5.99,.129,0xc9cac3)
  piece(-1.05,-.47,.293,5.903,.076,0xf3f1e8)
}
export function indexRampPost(s:SurfaceData){
  const source=s.pages.get(s.cell(-1193.724,-393.542))?.find(q=>q.key==='surface.wall-urban_near.-38.-13')
  const at=s.pages.get(s.cell(postX,postZ))
  if(source&&at&&!at.includes(source))at.push(source)
}
// The bay is outside the marked road. Its long axis and the car share
// a single datum, so the four tyre contacts follow the same crossfall.
const phi=59.52*Math.PI/180,co=Math.cos(phi),si=Math.sin(phi)
const bay=(u:number,v:number):[number,number]=>[-1181.5+u*si+v*co,-401.3-u*co+v*si]
const lo=(v:number)=>-12.621-.591*(v-1.25)
// B107–109. The bay and shore have different bearings. Fit the first
// course to the road edge before the parked car and tuck its lip under
// the concrete to close the wedge without another layer over the lane.
function courtPoint(s:SurfaceData,i:number,j:number):P{
  const v=lerp(1.269,-9.52,j/28)
  const [x,z]=bay(lerp(lo(v),6.733,i/40),v)
  if(j===0){
    const edge=x<tip?inland(x):limit(entry,x)
    if(z<edge+.018)return [x,s.height(x,edge+.018)+taper(x)-.006,edge+.018]
  }
  return [x,s.height(x,z)+.098,z]
}
export function rampBayContacts(surface:SurfaceData,place:(kind:string,p:number[],support:boolean)=>void){
  const low:number[]=[]
  // Fall away to the original ground beyond the kerb, retaining an
  // uninterrupted contact surface for a wheel moving out of the bay.
  const point=(i:number,j:number):P=>{
    const u=i<0?-3.395:i>15?3.395:lerp(-3,3,i/15)
    const v=j<0?-1.62:j>7?1.62:lerp(-1.225,1.225,j/7)
    const [x,z]=bay(u,v)
    const h=i<0||i>15||j<0||j>7?0:.117
    return [x,surface.height(x,z)+h,z]
  }
  for(let i=-1;i<=15;i++)for(let j=-1;j<=7;j++){
    const a=point(i,j),b=point(i+1,j),c=point(i+1,j+1),d=point(i,j+1)
    low.push(...a,...b,...c,...a,...c,...d)
  }
  for(let i=0;i<18;i++){
    const a=courtPoint(surface,i,0),b=courtPoint(surface,i+1,0)
    const c=courtPoint(surface,i+1,1),d=courtPoint(surface,i,1)
    low.push(...a,...b,...c,...a,...c,...d)
    // Settle onto the existing forecourt support over the next course.
    const e=up(courtPoint(surface,i+1,2),-.098),f=up(courtPoint(surface,i,2),-.098)
    low.push(...d,...c,...e,...d,...e,...f)
  }
  place('xiyuan-return-bay',low,true)
  // The end of the kitchen remains outside the railing and the road.
  // Use the same corners for the visible panels and their solid faces.
  const walls:number[]=[]
  const pt=(a:number,b:number,h:number)=>[
    -1196.63-.05733*a+.99836*b,h,-387.91-.99836*a-.05733*b]
  const wall=(a:number,b:number,c:number,d:number)=>{
    const lo=pt(a,b,-3.23),hi=pt(a,b,12.456),u=pt(c,d,-3.23),v=pt(c,d,12.456)
    walls.push(...lo,...u,...v,...lo,...v,...hi)
  }
  wall(37.796,4.034,endS,endT)
  wall(endS,endT,endS,endR)
  let a=endS+.27,b=endR-.106
  for(let i=1;i<=16;i++){
    const phi=i*Math.PI/16,u=endS+.27-1.056*Math.sin(phi),v=endR+.95-1.056*Math.cos(phi)
    wall(a,b,u,v)
    a=u;b=v
  }
  wall(a,b,33.32,b)
  place('xiyuan-kitchen-end',walls,false)
}
function forecourt(m:Lot,shore:Lane){
  const pt=(u:number,v:number,h:number)=>shore(...bay(u,v),h)
  const mark=0xdad5c4
  m.finishKind=107
  const p=(i:number,j:number)=>courtPoint(m.grade.surface,i,j)
  for(let j=0;j<28;j++){
    for(let i=0;i<40;i++)m.quad(p(i,j),p(i+1,j),p(i+1,j+1),p(i,j+1),0xc7c3b8)
  }
  for(let i=0;i<15;i++)for(let j=0;j<7;j++){
    const q=(n:number,k:number)=>pt(lerp(-3,3,n/15),lerp(-1.225,1.225,k/7),.12)
    m.quad(q(i,j),q(i+1,j),q(i+1,j+1),q(i,j+1),0xbab7ad)
  }
  const stripe=(a:number,b:number,u:number,v:number,width:number,h:number,color:number)=>{
    const n=Math.ceil(Math.hypot(u-a,v-b)/.37)
    const point=(i:number)=>pt(lerp(a,u,i/n),lerp(b,v,i/n),h)
    for(let i=0;i<n;i++)m.beam(point(i),point(i+1),width,.007,color)
  }
  for(const u of [-2.958,2.958])stripe(u,-1.218,u,1.215,.073,.131,mark)
  stripe(-2.955,-1.184,2.955,-1.184,.072,.131,mark)
  for(const v of [-1.247,-4.044,-6.831,-9.496])stripe(lo(v),v,6.716,v,.014,.109,0xa29c8d)
  for(const u of [-5.578,-2.989,-.309,2.452,5.182])stripe(u,-9.446,u,-1.289,.013,.11,0xa19c8d)
}

// Native colour IDs identify only old asphalt, curb and parking marks.
// Keep their source triangles, dropping them below the new pavement.
export function rampUnderlay(x:number,z:number,red:number){
  // B106. The two bands of the old east-west path continue diagonally
  // through the last bay and the new curved sidewalk, beyond the lane.
  if(x> -1219.55&&x< -1199.28&&z> -389.29&&z< -386.16&&z-axis(x)< -2.269&&
    (red===114||red===72||red===123||red===106||red===48))return true
  if(x< -1213.899||x> -1186.43||z< -397.1||z> -376.86)return false
  const d=z-axis(x)
  if(d< -2.269||d>2.292)return false
  return red===32||red===48||red===106||red===172||red===177||red===114||
    red===72||red===123||red===7||red===27
}
const endS=29.648,endT=3.894,endR=8.83
function kitchenEnd(m:Lot,ramp:Lane){
  // The wall seen around the turn is the blank return of the ventilated
  // kitchen. Mask only its last pane, staying clear of the delivery door.
  const at=(s:number,t:number,h:number):P=>{
    const [x,,z]=ramp(s,t)
    return [x,h,z]
  }
  const panel=(a:number,u:number,b:number,v:number,y:number,h:number,c:number,k=106)=>
    m.quad(at(a,u,y),at(b,v,y),at(b,v,h),at(a,u,h),c,k)
  const cream=0xeee9db,rose=0xd3ae99
  m.finishKind=106
  for(const [y,h,color] of [[-3.228,-2.55,0xb69581],[-2.55,.915,rose],
      [.915,2.079,cream],[2.079,6.271,rose],[6.271,7.426,cream],
      [7.426,11.397,rose],[11.397,12.456,cream]]){
    panel(endS,endT,37.796,4.034,y,h,color)
    panel(endS,endT,endS,endR,y,h,color)
    panel(endS,endR,endS+.27,endR,y,h,color)
    panel(endS+.27,endR+2.006,33.32,endR+2.006,y,h,color)
  }
  // Green stairwell rounding the corner onto the shop-facing elevation.
  const arc=(i:number,y:number)=>{
    const phi=i*Math.PI/16
    return at(endS+.27-1.056*Math.sin(phi),endR+.95-1.056*Math.cos(phi),y)
  }
  m.quad(at(endS,endT,12.452),at(37.796,4.034,12.452),at(33.32,endR+2.006,12.452),at(endS,endR+2.006,12.452),cream)
  for(let i=0;i<16;i++){
    m.tri(arc(i,12.09),arc(i+1,12.09),at(endS+.27,endR+.95,12.09),0xc6c7bd)
    m.quad(arc(i,-2.873),arc(i+1,-2.873),arc(i+1,12.09),arc(i,12.09),[0x62907b,0x6a9983,0x709f84,0x78a58b][i%4],105)
    if(i%2===0)m.pipe(arc(i,-2.878),arc(i,12.092),.028,0xbfc2ae,6)
    for(const y of [-2.432,-.361,1.545,3.422,5.416,7.398,9.483,11.608,12.081])
      m.beam(arc(i,y),arc(i+1,y),.039,.034,0xc7c9b9)
  }
  m.finishKind=105
  m.pipe(at(37.865,3.893,-2.451),at(37.865,3.893,.84),.068,cream,9)
  m.pipe(at(37.865,3.893,.84),at(37.865,4.184,.887),.068,cream,9,true)
  for(const y of [-1.943,-.704,.601])
    m.pipe(at(37.865,3.893,y),at(37.865,3.893,y+.052),.078,0xb9b4a4,8)
  for(let i=0;i<46;i++){
    const s=23.153+.194*i,t=3.01+.217*Math.cos(2.35*i)
    m.plant(ramp(s,t,.012),.454+.154*Math.sin(i*1.576),i%3?2:5)
  }
}
function turf(m:Lot,shore:Lane){
  // Recover the small grassy shelf between the sill and the drop. Tie
  // the far edge back to the bank before the water mesh begins.
  const start=-1193.891
  m.finishKind=104
  for(let i=0;i<36;i++){
    const a=lerp(start,tip,i/36),b=lerp(start,tip,(i+1)/36)
    const at=(x:number,f:number)=>{
      const s=curve((x-start)/2.143)*curve((tip-x)/1.126)
      const z=kerb(x)+.125+f*(.22+1.914*s)
      const q=shore(x,z)
      const h=shore(x,kerb(x),.138)[1]-.111*f
      return [x,lerp(q[1]-.183,h,(1-curve((f-.65)/.35))*s),z] as P
    }
    for(let j=0;j<9;j++)m.quad(at(a,j/9),at(b,j/9),at(b,(j+1)/9),at(a,(j+1)/9),0x758551,4)
    if(i>8&&i<30)m.plant(at(a,.351+.18*Math.sin(i*1.71)),.083+.019*Math.sin(i),5)
  }
  const q=shore(-1188.54,-389.34,.041)
  m.pipe(up(q,-.173),up(q,.793),.157,0xd5d1c7,12,true)
}
export function slopeFittings(m:Lot){
  const old=m.finishKind
  const shore:Lane=(x,z,h=.107)=>[x,m.grade.surface.height(x,z)+h,z]
  const ramp:Lane=(s,t,h=.132)=>m.grade.p(s,t,h-.066)
  apron(m,shore,ramp)
  inspection(m,shore,ramp)
  fittings(m,shore,ramp)
  turf(m,shore)
  returns(m,ramp)
  forecourt(m,shore)
  returnPost(m)
  kitchenEnd(m,ramp)
  m.finishKind=old
}
