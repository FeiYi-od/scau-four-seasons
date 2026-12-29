// SPDX-License-Identifier: MIT
import type {SurfaceData,ContactPage} from './surface'
import type {Point as P} from './xiyuanWest'
import type {Place} from './huashanGate'
import {onRoad} from './huashanAvenue'
import {wallHeight} from './hs2Rise45'

export const axis14='613986269.0'
const mix=(a:number,b:number,f:number)=>a+(b-a)*f
const ease=(v:number)=>v<=0?0:v>=1?1:v*v*(3-2*v)
export const outerTrunks14=[225.126,236.048,243.734,251.721] as const
export const outerPosts14=[232.85,236.98,241.08,252.58] as const
// Both sheds run perpendicular to the 0.143 return of wing 317145478.
// Both ridges, the steel feet and the scooter wheel contacts use its normal.
export const shedRows14=[-1.55,3.56] as const
export const shedLength14=16.98
export function shedProfile14(r:number){
  const single=r===shedRows14[1],half=single?1.15:2.10,post=single?1.045:0
  const rise=(v:number)=>single?.104+.179*(v+half)/(2*half):.253-.149*Math.abs(v)/half
  return {single,half,post,rise}
}
export const shedLegs14=[.34,3.6,6.86,10.12,13.38,16.64] as const
export function canopy14(f:Front14){
  const dx=.981533+.191293*.143,dz=-.191293+.981533*.143,len=Math.hypot(dx,dz)
  const ux=dx/len,uz=dz/len
  const pads:P[][]=[]
  parkingPanels14(f,(a,b,c,d)=>pads.push([a,b,c,d]))
  const point=(r:number,d:number,v:number,y:number):P=>[-1016.89+(r+v)*ux+d*uz,y,-419.83+(r+v)*uz-d*ux]
  const foot=(r:number,d:number,v:number,h=0):P=>{
    const [x,,z]=point(r,d,v,0)
    for(const quad of pads){
      const a=quad[0]
      if(Math.abs(x-a[0])>2||Math.abs(z-a[2])>2)continue
      for(let i=1;i<=2;i++){
        const b=quad[i],c=quad[i+1],jx=b[0]-a[0],jz=b[2]-a[2],kx=c[0]-a[0],kz=c[2]-a[2]
        const det=jx*kz-jz*kx
        const u=((x-a[0])*kz-(z-a[2])*kx)/det,w=((z-a[2])*jx-(x-a[0])*jz)/det
        if(u>=-1e-6&&w>=-1e-6&&u+w<=1.000001)return [x,a[1]+u*(b[1]-a[1])+w*(c[1]-a[1])+h,z]
      }
    }
    throw new Error('Hall 14 shed outside the paving '+[x,z])
  }
  const roof=(r:number,d:number,v:number,h=0)=>point(r,d,v,8.46+.022*r-.034*d+h)
  // The outer planter follows the original tree and tapers below the bank.
  // Each section specifies metres along the shed, inner and outer limits.
  const rim=[[-4.078,7.66,8.59],[-3.18,6.46,8.99],[-1.92,5.07,9.41],
    [-.71,4.77,9.48],[2.91,4.77,8.44],[6.88,4.77,6.81],
    [11.45,4.77,6.14],[14.04,4.77,5.82],[shedLength14,4.77,5.255]]
  const bed=(d:number,t:number):P=>{
    let j=1
    while(j<rim.length-1&&rim[j][0]<d)j++
    const a=rim[j-1],b=rim[j],k=(d-a[0])/(b[0]-a[0])
    const l=mix(a[1],b[1],k),r=mix(a[2],b[2],k)
    const mound=.094*(r-l)*Math.sin(Math.PI*t)*ease((d-rim[0][0])/3)*ease((shedLength14-d)/2.4)
    return foot(mix(l,r,t),d,0,.078+mound)
  }
  return {foot,roof,bed,bedStart:rim[0][0]}
}
export const lights14=[
  [191.735,1.97,4.455],[218.53,2.07,7.14],[236.91,2.024,7.47]
] as const
export const guards14=[200.8,202.33,203.86,207.2,208.71,210.22,224.81,226.02,230.43,231.7,247.62,249.61] as const
// The parking apron is set back behind the pavement and opens at the break in the kerb.
const recess14=(a:number)=>1.54*ease((a-193.6)/6.1)*ease((212.78-a)/5.15)
// The two sides meet different kerbs. The west kerb ties into the
// tactile slabs first; the east one narrows gently past the stair foot.
const inside14=(a:number,b:number)=>b-.426*(1-ease((a-161.36)/6.1))*Math.max(0,1-(b+6.765)/3.075)
const entry14=(a:number)=>1-ease((a-161.36)/13.1)
// The old inside slab toes fall a few centimetres short of the new
// edge near the dropped kerb. Carry only the outer asphalt row below it.
function column14(a:number,k:number){
  return -6.765+8.20*k/16-(k===0?.142*ease((a-152)/5)*ease((176-a)/4):0)
}
const drive14=(a:number)=>ease((a-200.08)/1.9)*ease((209.04-a)/1.77)
const approach=(a:number)=>Math.max(
  ease((2.26-Math.abs(a-205.53))/.76),ease((2.66-Math.abs(a-228.25))/.59))

// 12:20–12:26. The centre line swings left just once past the stairs.
// Cubic offsets every 3 m, with the same position and tangent from 186
// onwards, including both breaks at 199.06 and 205.83 by the shelter.
const bend14=[0,-.084,-.313,-.614,-.859,-.955,-.825,-.489,.125,.694,1.028,1.128,1.028,.794,.421,.098,0]
const slope14=[0,-.162,-.287,-.292,-.184,.01,.245,.467,.618,.453,.205,-.011,-.172,-.302,-.399,-.202,0]
function stripeShift14(s:number){
  if(s<=168||s>=216)return 0
  const k=Math.floor((s-168)/3),u=(s-168)/3-k
  return mix(bend14[k],bend14[k+1],ease(u))+slope14[k]*u*(1-u)**2-slope14[k+1]*u*u*(1-u)
}
// Preserve the original left slab and the exact edge of the building
// apron. The parking stripe and kerb turn together on the inside.
function offset14(s:number,t:number){
  if(t<=-6.765||t>=4.1)return t
  const weight=t< -2.782?ease((t+6.765)/3.983):
    t< -2.548?1:t<.765?1-.715*ease((t+2.548)/3.313):
    t<1.64?.285:.285*ease((4.1-t)/2.46)
  const d=t<1.435?ease((t+2.42)/3.855):1-ease((t-1.635)/2.465)
  const entry=t<1.435?ease((t+2.665)/4.1):1-ease((t-1.635)/2.465)
  return t+weight*stripeShift14(s)+recess14(s)*d+.919*entry14(s)*entry
}

// At the turn the edge of the asphalt tracks the same radius as the
// yellow line. Keep the existing, surveyed levels under both lanes.
export function front14(s:SurfaceData){
  const road=onRoad(s,axis14)
  // Average neighbouring signed offsets of the surveyed axis. This
  // removes corners in the paint without changing either road tie-in.
  const locate=(a:number,b:number):P=>{
    const p=road.at(a,b)
    if(a<152||a>220)return p
    // Round the approach on the carriageway only. Keep the existing
    // alignment at the stone wall and at the back of the pavement.
    const carriage=ease((4.052-b)/1.44)
    if(a>157&&a<163&&carriage<1){
      const v=ease((a-157)/1.8)*ease((163-a)/1.8)
      const l=road.at(a-1.72,b),r=road.at(a+1.72,b)
      p[0]+=v*(l[0]+r[0]-2*p[0])*.25
      p[2]+=v*(l[2]+r[2]-2*p[2])*.25
    }
    const h=3.6,k=Math.floor((a-165)/h),j=165+h*k,r=(a-j)/h
    const weights=[(1-r)**3,4-6*r*r+3*r**3,1+3*r+3*r*r-3*r**3,r**3]
    let x=0,z=0
    for(let i=0;i<4;i++){
      const v=road.at(j+(i-1)*h,b)
      x+=weights[i]*v[0]/6;z+=weights[i]*v[2]/6
    }
    // Ease the centre through the joint at 213.48. Preserve the two
    // fixed outer slab lines on both sides of the road.
    const centre=ease((3.91-b)/4.9)*ease((b+6.765)/2.1)
    const start=mix(ease((a-165)/2.67),ease((a-152)/4),carriage)
    const w=start*Math.max(ease((213.01-a)/4.9),centre*ease((220-a)/4.9))
    x=mix(p[0],x,w);z=mix(p[2],z,w)
    return [x,s.height(x,z),z]
  }
  const lane=(a:number,b:number,h=0):P=>{
    const p=locate(a,offset14(a,inside14(a,b)))
    return [p[0],p[1]+.102+h,p[2]]
  }
  const floor=(a:number,b:number,h=0):P=>{
    const p=locate(a,offset14(a,b)),y=road.at(a,0)[1]
    const r=approach(a)*ease((4.10-b)/2.15)
    const top=.238-.007*Math.max(0,4.1-b)-.091*r
    return [p[0],y+mix(top,.128+.009*(b-1.44),drive14(a))+h,p[2]]
  }
  const lead=road.at(213.02,4.10),edgeY=road.at(213.02,0)[1]+.238
  // End of the existing ground-floor slab on the east wing of 317145478.
  const edge=(v:number):P=>[mix(lead[0],-1019.422803,v),mix(edgeY,5.538,v),mix(lead[2],-443.254304,v)]
  const shed=(a:number,b:number,h=0):P=>{
    const p=locate(a,b),tie=edge((b-4.1)/22.90),w=ease((a-208.4)/4.62)
    const dip=.135*ease((b-4.1)/1.45)*ease((a-188.66)/2.8)*ease((213.02-a)/8)
    const height=road.at(a,0)[1]+.238+.008*(b-4.1)-dip
    const y=mix(height,road.at(a,0)[1]+.152+.006*(b-4.1),drive14(a))
    return [mix(p[0],tie[0]+p[0]-road.at(213.02,b)[0],w),mix(y,tie[1]+road.at(a,0)[1]+.238-edgeY,w)+h,
      mix(p[2],tie[2]+p[2]-road.at(213.02,b)[2],w)]
  }
  // Fan the recessed parking area back to the existing hall forecourt.
  // Its far edge meets the walkway 2.1 m before the colonnade.
  const court=(a:number,v:number):P=>{
    const p=shed(a,8.2),u=(a-188.20)/(213.02-188.20)
    const q=edge(.908)
    const reach=u+.321*ease((u-.115)/.437)*ease((1-u)/.448)
    const x=mix(-1004.43,q[0],u),z=mix(-419.61,q[2],reach)
    const y=mix(6.431,q[1],.31*u+.69*reach)
    return [mix(p[0],x,v),mix(p[1],y,v),mix(p[2],z,v)]
  }
  // Metres back from the front shelter on the same concrete as the
  // wheel contact points. The apron widens toward the ground-floor arcade.
  const bay=(a:number,d:number,h=0):P=>{
    const p=court(a,0),r=court(a,1)
    const v=d/Math.hypot(r[0]-p[0],r[2]-p[2])
    return [mix(p[0],r[0],v),mix(p[1],r[1],v)+h,mix(p[2],r[2],v)]
  }
  // The existing outer iron railing sits 0.49 m outside the old slabs.
  // Follow the actual slab level across the short parking edge up to it.
  const high=new Map<number,number>()
  const outer=(a:number,b:number,h=0):P=>{
    const [x,,z]=road.at(a,b)
    let y=high.get(a)
    if(y===undefined){
      const [u,v,w]=road.at(a,-8.94)
      y=s.levels(u,w).find(p=>p.id.startsWith('surface.hsreal-lower-paving.'))?.y??v+.207
      high.set(a,y)
    }
    return [x,y+.018+h,z]
  }
  const wall=(a:number,h=0,b=4.114):P=>{
    const p=floor(a,b)
    return [p[0],p[1]+h,p[2]]
  }
  const section=(a:number):P[]=>{
    const pts:P[]=[]
    for(let k=0;k<=16;k++)pts.push(lane(a,column14(a,k)))
    pts.push(floor(a,1.466,-.009),floor(a,1.619),floor(a,1.634,-.013),
        floor(a,2.85,-.007),floor(a,4.10))
    return pts
  }
  // Retain the approach kerbs and meet the carriageway at the exact
  // surveyed break. At s=161.36 all 17 carriageway corners are shared.
  const approachLane=(a:number,b:number,h=0):P=>{
    const u=ease((a-153.72)/7.64),k=(b+6.765)/8.20*16
    const end=offset14(161.36,inside14(161.36,b))
    const v=1-ease((a-139)/14.72)
    // The older approach is wider on the west side of the centre line.
    // Carry the wheel surface to the measured toes of the existing slabs.
    const taper=Math.min(1,Math.max(0,(139-a)/5.3)),turn=ease((130-a)/4)
    const skew=mix(-.31,-.126,k/16)*taper-mix(.264,.235,k/16)*turn
    const start=-7.53-.774*v+(9.935+.347*v)*k/16+skew
    const p=locate(a,mix(start,end,u))
    // streets-9 is 116 mm above bare earth here. Restore wheel support
    // beneath that mesh, then meet the old approach height over 4 m.
    const rise=.116*ease((a-126)/6.5)+.032*ease((a-139)/4)-.049*u
    return [p[0],p[1]+.003+rise+h,p[2]]
  }
  // The existing parcel wall and its white rail end at the last post
  // (-1002.79, -413.39). Bridge only the remaining four and a half metres.
  const corner=(u:number,k:number,d=0):P=>{
    const end=floor(188.20,4.052)
    const v=.152-.101*k-d
    const x=mix(-1002.935-.734*v,end[0]+.407*(.152-v),u)
    const z=mix(-413.280+.679*v,end[2]-.913*(.152-v),u)
    return [x,6.492+mix(wallHeight,1.783,u)*k,z]
  }
  const crest=(u:number,v:number):P=>{
    const [x,y,z]=corner(u,1,v*5.13)
    return [x,y+(s.height(x,z)+.012-y)*v*v*v*(1-ease(u)),z]
  }
  // A005. The grass wedge and stone wall turn away from the refuse bin.
  const returnHigh=(u:number)=>u<5.13?1.93:1.93*(1-ease((u-10.45)/3.7))
  const returnWall=(u:number,h:number,d=0):P=>{
    const t=Math.min(5.13,u),v=Math.max(0,u-5.13)
    const [x,,z]=crest(1,t/5.13),k=.104*(1-h/1.93)+d
    return [x-.5915*v-(u>=5.13?.8063:.913)*k,6.345-.021*v+h,z-.8063*v+(u>=5.13?.5915:-.407)*k]
  }
  const returnTurf=(u:number,t:number):P=>{
    const p=returnWall(u,returnHigh(u),-4.72*t)
    return [p[0],mix(p[1],s.height(p[0],p[2])-.112,ease(t)),p[2]]
  }
  // A005. Turn all three rails at the same post, set back 1.093 m
  // from the coping. Keep each post upright despite the wall batter.
  const railPosts=Array.from({length:10},(_,i)=>{
    const t=i/3,u=i<=6?mix(1.093,5.13,t-1):mix(5.13,10.45,t-2)
    const [x,y,z]=i<=3?crest(t,(.229+.864*t)/5.13):returnWall(u,returnHigh(u),-.111)
    return (i<=3?[-.035,.47,.854,1.202]:[-.035,.379,.748,1.121]).map((h):P=>[x,y+h,z])
  })
  // Follow the recessed kerb into the bay. The old bollards sat directly
  // across the remaining clear strip at the deepest part of the return.
  const guard=(a:number,h=0)=>a<=211?shed(a,3.73+recess14(a),h):floor(a,3.73,h)
  return {road,lane,floor,shed,section,wall,corner,crest,outer,court,approachLane,bay,returnHigh,returnWall,returnTurf,railPosts,guard}
}
export type Front14=ReturnType<typeof front14>
// Both edge chains face inwards. Trim the navigation correction by
// distance to the real asphalt boundary, never by a threshold in height.
// The 22 cm margin includes the overlap under the old inside kerb.
const bendEdges=new WeakMap<SurfaceData,[P,P][]>()
export function front14Pavement(s:SurfaceData,x:number,z:number){
  if(x< -1077||x> -988||z< -439||z> -349)return
  const edges=bendEdges.get(s)
  if(!edges)return
  let gap=Infinity,inside=false
  for(const [a,b] of edges){
    const u=x-a[0],v=z-a[2]
    if(Math.abs(u)>7||Math.abs(v)>7)continue
    const dx=b[0]-a[0],dz=b[2]-a[2]
    const t=Math.max(0,Math.min(1,(u*dx+v*dz)/(dx*dx+dz*dz)))
    const d=(u-t*dx)**2+(v-t*dz)**2
    if(d<gap){gap=d;inside=dx*v-dz*u>0}
  }
  // The return slab and its physical shoulder are already graded. A
  // second, X-based fade here put wheels between the slab and the soil.
  const lane=inside?ease((Math.sqrt(gap)-.22)/.36):0
  if(!lane&&x> -1060)return
  const levels=s.levels(x,z)
  const slab=levels.find(q=>q.id.startsWith('surface.huashan-return-3.'))
  if(slab)return slab.y
  const road=levels.find(q=>/^surface\.xiyuan-junction-hill14-([0-3]|inlet)\./.test(q.id))
  if(lane&&road)return mix(s.height(x,z),road.y,lane)
}
// Existing hsapron-streets-9 slab toes. Do not overpaint the raised
// tactile paving or change the edge of the original kerb.
const outsideWidth14=[[189.4,6.93],[192,6.98],[195,7.035],[198,7.12],
  [201,7.124],[204,7.26],[207,7.365],[210,7.46],[213,7.583],
  [216,7.547],[219,7.487],[222,7.457],[225,7.416],[228,7.394],
  [232,7.375],[238,7.37],[244,7.389],[250,7.413],[255.4,7.431]]
function shoulder14(f:Front14,a:number){
  let i=1
  while(i+1<outsideWidth14.length&&a>outsideWidth14[i][0])i++
  const [u,x]=outsideWidth14[i-1],[v,z]=outsideWidth14[i]
  return f.lane(a,-mix(x,z,(a-u)/(v-u)),.01)
}
type Quad=(a:P,b:P,c:P,d:P,j:number,u:number)=>void
export function streetPanels14(f:Front14,visit:Quad){
  const row=(k:number)=>{
    const a=139+22.36*k/66
    return Array.from({length:17},(_,j)=>f.approachLane(a,column14(a,j)))
  }
  let last=row(0)
  for(let i=1;i<=66;i++){
    const b=row(i)
    for(let j=0;j<16;j++)visit(last[j],last[j+1],b[j+1],b[j],j,139+22.36*i/66)
    last=b
  }
  let a=f.section(161.36)
  for(let i=1;i<=12;i++){
    const u=161.36+3.64*i/12,b=f.section(u)
    for(let j=0;j<21;j++)visit(a[j],a[j+1],b[j+1],b[j],j,u)
    a=b
  }
  for(let i=1;i<=230;i++){
    const u=165+i*.4,b=f.section(u)
    for(let j=0;j<21;j++)visit(a[j],a[j+1],b[j+1],b[j],j,u)
    if(u>189.41&&u<=255.401)visit(shoulder14(f,u-.4),a[0],b[0],shoulder14(f,u),25,u)
    a=b
  }
  // A016/A195. Match the 325 mm stations of returnSlabs and carry
  // the right shoulder to the original kerb, ending at avenueJoints.
  const shoulder=(u:number):P[]=>{
    const toe=2.154-.012*(u-257)
    return [f.lane(u,1.435),f.lane(u,1.78,.036),f.lane(u,toe,.038)]
  }
  let prev=shoulder(257)
  for(let i=1;i<=25;i++){
    const u=257+.325*i,next=shoulder(u)
    for(let j=0;j<2;j++)visit(prev[j],prev[j+1],next[j+1],next[j],25,u)
    prev=next
  }
  for(let i=0;i<60;i++){
    const a=226.94+i*.39,b=a+.39
    visit(f.outer(a,-9.79),f.outer(a,-8.671),f.outer(b,-8.671),f.outer(b,-9.79),24,a)
  }
  parkingPanels14(f,visit)
}
// Sample the same triangles for graphics, pedestrian contacts and tyre heights.
function parkingPanels14(f:Front14,visit:Quad){
  const step=(213.02-188.20)/65
  for(let i=0;i<65;i++)for(let j=0;j<6;j++){
    const u=188.20+step*i,v=u+step,x=4.1+4.10*j/6,y=x+4.1/6
    visit(f.shed(u,x),f.shed(u,y),f.shed(v,y),f.shed(v,x),u<189.72&&j>0?22:21,u)
  }
  for(let i=0;i<65;i++)for(let j=0;j<17;j++){
    const u=188.20+step*i,v=u+step
    visit(f.court(u,j/17),f.court(u,(j+1)/17),f.court(v,(j+1)/17),f.court(v,j/17),j===16?27:26,u)
  }
}

// Trim the existing bank only where it rose through the inside footway.
// The grade under the road centre, the left kerb and all building pins
// remain the published samples. Hall 14 has its own grading beyond 4.10.
function lowerBank14(s:SurfaceData,f:Front14){
  const h=s.shape,changes:[number,number][]=[]
  for(let x=-1076;x<=-982;x+=2)for(let z=-442;z<=-388;z+=2){
    const {s:a,t:b,d}=f.road.project(x,z)
    if(a<165||a>257||b<1.32||d>11.28)continue
    const end=a<186.85?6.864:a<187.6?8.02:a<202.3?11.24:a<213.04?9.67:4.10
    if(b>end)continue
    const k=(z-h.z)/h.step*s.cols+(x-h.x)/h.step
    const target=(f.road.at(a,0)[1]+.031)*100
    if(s.grid[k]>target)changes.push([k,Math.round(target)])
  }
  for(const [k,v] of changes)s.grid[k]=v
  // Set only the grid cells carrying the parking floor below the common slab.
  for(let i=0;i<=65;i++)for(let j=0;j<=26;j++){
    const [x,y,z]=f.court(188.2+(213.02-188.2)*i/65,j/26)
    const k=Math.floor((z-h.z)/h.step)*s.cols+Math.floor((x-h.x)/h.step)
    for(const n of [k,k+1,k+s.cols,k+s.cols+1])s.grid[n]=Math.min(s.grid[n],Math.floor((y-.104)*100))
  }
}
// The original visible lawn is a second surface on WSP pages 181bf4c8
// and 28c8e109. Its 6 m triangles cross the new cut even at the edge of
// the hall survey. Limit changes to grass sharing this apron and its lip.
export function front14Drape(p:Int16Array,ink:Uint8Array,ox:number,oy:number,oz:number,step:number){
  const span=32768*step
  if(ox+span< -1034||ox-span> -1002||oz+span< -445||oz-span> -412)return
  for(let i=0,j=0;i<p.length;i+=3,j+=4){
    if(ink[j+3]!==4||ink[j]!==153||ink[j+1]!==183||ink[j+2]!==97)continue
    const x=ox+step*p[i],z=oz+step*p[i+2]
    if(x< -1034||x> -1002||z< -445||z> -412)continue
    const dx=x+1004.43,dz=z+419.61
    const u=-.5915*dx-.8063*dz,d=-.8063*dx+.5915*dz
    if(u< -2.61||u>30.52||d< -7.82||d>19.95)continue
    const seat=6.152-.03*u-.022*Math.max(0,d)
    const target=Math.round((seat-oy)/step)
    if(target>=-32768)p[i+1]=Math.min(p[i+1],target)
  }
}
// A188–194. Move the four existing trunks, and their spatial records,
// to the whitewashed row standing on the original outside paving.
const streetTrees14=[
  [4607,-1034.80,-411.86,-1046.012,-416.169,5.96,13.05,1,1.12],
  [8584,-1052.60,-418.62,-1056.192,-419.935,5.21,11.84,1,1.08],
  [481,-1059.39,-421.24,-1063.354,-422.584,4.79,11.36,0,1.14],
  [8583,-1078.86,-428.40,-1070.799,-425.338,5.24,12.83,1,1.07]
] as const
function alignStreetTrees14(s:SurfaceData){
  const t=s.trees
  for(const [id,x,z,u,v,r,h,kind] of streetTrees14){
    const k=id*6
    if(Math.hypot(t[k]-x,t[k+2]-z)>.025||s.isWet(u,v))continue
    const p=s.levels(u,v).find(q=>q.id.startsWith('surface.hsreal-lower-paving.'))
    if(!p)continue
    const old=s.cell(x,z),next=s.cell(u,v)
    if(old!==next){
      s.forest.set(old,(s.forest.get(old)??[]).filter(i=>i!==k))
      s.forest.set(next,[...(s.forest.get(next)??[]),k])
    }
    t[k]=u;t[k+1]=p.y-.079;t[k+2]=v
    t[k+3]=r;t[k+4]=h;t[k+5]=kind
  }
}
export function paintStreetTrees14(s:SurfaceData,heights:Map<number,number>){
  const t=s.trees
  if(Math.hypot(t[548*6]+1008.49551,t[548*6+2]+416.58478)<.015)heights.set(548,1.18)
  for(const [id,,,x,z,,,,h] of streetTrees14)
    if(Math.hypot(t[id*6]-x,t[id*6+2]-z)<.005)heights.set(id,h)
}

export function front14Contacts(s:SurfaceData,edges:Map<ContactPage,Float32Array>,place:Place){
  const f=front14(s)
  lowerBank14(s,f)
  alignStreetTrees14(s)
  // The terrace tree is seated on the revised triangle after assembly.
  const groups:number[][]=[[],[],[],[]]
  const boundary:[P,P][]=[]
  // The visible approach up to 139 remains the original GLB. Join its
  // contact exactly at the first 17 corners without adding a second skin.
  const inlet:number[]=[]
  const row=(u:number)=>Array.from({length:17},(_,i)=>f.approachLane(u,column14(u,i),-.003))
  let prev=row(126)
  for(let i=1;i<=26;i++){
    const next=row(126+i*.5)
    for(let k=0;k<16;k++)inlet.push(...prev[k],...prev[k+1],...next[k+1],...prev[k],...next[k+1],...next[k])
    boundary.push([prev[0],next[0]],[next[16],prev[16]])
    prev=next
  }
  place('xiyuan-junction-hill14-inlet',inlet,true)
  // The return shoulder begins at 255.40 and the carriageway at 257.
  // Both contacts sit flush with their visible slabs. Remove the 3 mm
  // offset on shared vertices before the first of the two joints.
  const seat=(u:number)=>.003*(1-ease((u-253.8)/1.6))
  streetPanels14(f,(a,b,c,d,j,u)=>{
    if(j===0||j===15)boundary.push(j===0?[a,d]:[c,b])
    const road=j<16||j===25
    const at=([x,y,z]:P,h:number):P=>[x,y-h,z]
    const left=road?seat(u-.4):.021,right=road?seat(u):.021
    const p=at(a,left),q=at(b,left),r=at(c,right),t=at(d,right)
    groups[Math.max(0,Math.min(3,Math.floor((u-165.01)/23)))].push(...p,...q,...r,...p,...r,...t)
  })
  // returnSlabs carries these same lanes to the avenue. Its contact
  // and display are coincident, including the first row at 257.
  for(let i=0;i<5;i++){
    const a=257+i*1.625,b=a+1.625
    boundary.push([f.lane(a,-6.765),f.lane(b,-6.765)],[f.lane(b,1.435),f.lane(a,1.435)])
  }
  bendEdges.set(s,boundary)
  groups.forEach((g,i)=>place('xiyuan-junction-hill14-'+i,g,true))
  // The old footpath crossed the lane before reaching the stairs.
  // Only these four grid centres are at least half a metre inside the
  // asphalt. Keep the walking costs and the path on the raised slabs.
  const roads=s.roads!
  // Beyond the shelter the historic routing axis passes within
  // 1.435 m of the raised kerb. Retain the walking cost on the slabs,
  // but mark their cells as footpath so rides stay on the asphalt.
  for(let x=-1074;x<=-1032;x++)for(let z=-441;z<=-419;z++){
    const k=roads.cell(x,z)
    if(k<0||!roads.cost[k]||roads.cost[k]&128)continue
    const {s:a,t:b}=f.road.project(x,z)
    if(a>=215&&a<=255.4&&b>=1.435&&b<=4.10)roads.cost[k]|=128
  }
  for(const [x,z,cost] of [[-998,-386,17],[-998,-387,15],[-999,-387,15],[-998,-388,15]]){
    const k=roads.cell(x,z),{s:a,t:b}=f.road.project(x,z)
    if(a>159&&a<162&&b>.8&&b<1.9&&roads.cost[k]===(128|cost))roads.cost[k]=cost
  }
  // Deactivate the superseded top layer of the original slabs under
  // the new surface only. The outside blind tiles stay independent.
  const pages=new Set<ContactPage>()
  for(let a=165;a<=259;a+=2)for(const b of [-6.5,0,4,8]){
    const [x,,z]=f.road.at(a,b)
    for(const page of s.pages.get(s.cell(x,z))??[])if(page.kind==='hsreal-lower-paving')pages.add(page)
  }
  for(const page of pages){
    const p=edges.get(page)?.slice()??s.triangles(page).slice()
    let change=false
    for(let i=0;i<p.length;i+=3){
      const x=p[i],z=p[i+2],{s:a,t:b}=f.road.project(x,z)
      if(a<156.8||a>=257||b>4.104||b<(a<189.41?-7.36:-6.79))continue
      // The approach is already carried by the new deck. Keep the raised
      // edge of the original inside slabs, including the tighter radius
      // by the drain, and drop just the old asphalt contacts below it.
      const y=s.height(x,z)
      if(a<161.28&&(b>2.31||b< -7.15||p[i+1]>y+.128))continue
      if(a<189.41&&b< -6.54&&p[i+1]>y+.159)continue
      const low=b>offset14(a,1.44)?f.floor(a,b,-.053)[1]:y+.068
      if(p[i+1]>low){p[i+1]=low;change=true}
    }
    if(change)edges.set(page,p)
  }
  const points:number[]=[]
  const pile=(q:P,r:number,h:number)=>{
    const [x,y,z]=q
    const p=(i:number,t:number):P=>[x+(i===1||i===2?r:-r),y+t,z+(i>1?r:-r)]
    for(let i=0;i<4;i++){
      const j=(i+1)%4
      points.push(...p(i,-.06),...p(j,-.06),...p(j,h),...p(i,-.06),...p(j,h),...p(i,h))
    }
  }
  // Both original contacts are one 24-triangle page. Move whole shells,
  // and re-index the relocated first mast at the illuminated shelter.
  const [x,,z]=f.road.at(206.1,3.65)
  const lamps=s.pages.get(s.cell(x,z))?.find(p=>p.key==='surface.hsreal-lamp.-33.-14')
  if(lamps&&lamps.length===24){
    const p=s.triangles(lamps).slice()
    let hit=0
    for(let i=0;i<p.length;i+=3){
      const k=Math.abs(p[i]+1023.95)<.17&&Math.abs(p[i+2]+419.62)<.17?0:
        Math.abs(p[i]+1052.94)<.17&&Math.abs(p[i+2]+430.67)<.17?2:-1
      if(k===-1)continue
      const [a,b,h]=lights14[k],q=f.floor(a,b)
      p[i]=q[0]+.59*(p[i]+(k?1052.94:1023.95))
      p[i+1]=q[1]+(p[i+1]>8?h:-.052)
      p[i+2]=q[2]+.59*(p[i+2]+(k?430.67:419.62))
      hit++
    }
    if(hit===72){
      edges.set(lamps,p)
      const q=f.floor(lights14[0][0],lights14[0][1]),cell=s.cell(q[0],q[2]),list=s.pages.get(cell)??[]
      if(!list.includes(lamps))s.pages.set(cell,[...list,lamps])
    }
  }
  pile(f.floor(lights14[1][0],lights14[1][1]),.074,lights14[1][2])
  for(const a of outerPosts14)pile(f.outer(a,-7.585),.114,.393)
  for(const a of guards14)pile(f.guard(a),.125,.395)
  const {foot,roof,bed,bedStart}=canopy14(f)
  for(const r of shedRows14)for(const d of shedLegs14){
    const {post,rise}=shedProfile14(r),p=foot(r,d,post)
    pile(p,.056,roof(r,d,post,rise(post)-.052)[1]-p[1])
  }
  const garden:number[]=[]
  for(let i=0;i<42;i++){
    const a=mix(bedStart,shedLength14,i/42),b=mix(bedStart,shedLength14,(i+1)/42)
    for(let j=0;j<5;j++){
      const p=bed(a,j/5),q=bed(a,(j+1)/5),r=bed(b,(j+1)/5),t=bed(b,j/5)
      garden.push(...p,...q,...r,...p,...r,...t)
    }
  }
  place('xiyuan-junction-hill14-garden',garden,true)
  const bin=(u:number,v:number,h:number)=>f.shed(188.91+u,4.326+v,h)
  const box=[[-.435,-.261],[.435,-.261],[.435,.261],[-.435,.261]]
  for(let i=0;i<4;i++){
    const [u,v]=box[i],[a,b]=box[(i+1)%4]
    points.push(...bin(u,v,-.028),...bin(a,b,-.028),...bin(a,b,.963),
      ...bin(u,v,-.028),...bin(a,b,.963),...bin(u,v,.963))
  }
  place('huashan-fourteen-furniture',points)
  const edge:number[]=[],turf:number[]=[]
  const panel=(list:number[],a:P,b:P,c:P,d:P)=>list.push(...a,...b,...c,...a,...c,...d)
  const base=([x,,z]:P):P=>[x,6.24,z]
  for(let i=1;i<f.railPosts.length;i++){
    const a=f.railPosts[i-1],b=f.railPosts[i]
    panel(edge,a[0],b[0],b[3],a[3])
  }
  for(let i=0;i<8;i++){
    const a=i/8,b=(i+1)/8
    panel(edge,f.corner(a,-.15),f.corner(b,-.15),f.corner(b,1),f.corner(a,1))
    for(let j=0;j<10;j++){
      const v=j/10,w=(j+1)/10,c=f.crest(a,v),d=f.crest(a,w)
      panel(turf,c,d,f.crest(b,w),f.crest(b,v))
      if(i===7){
        const p=f.crest(1,v),q=f.crest(1,w)
        panel(edge,base(p),p,q,base(q))
      }
    }
  }
  for(let i=0;i<28;i++){
    const a=5.13+9.02*i/28,b=5.13+9.02*(i+1)/28
    panel(edge,f.returnWall(a,-.58),f.returnWall(a,f.returnHigh(a)),f.returnWall(b,f.returnHigh(b)),f.returnWall(b,-.58))
    for(let j=0;j<6;j++)panel(turf,f.returnTurf(a,j/6),f.returnTurf(a,(j+1)/6),f.returnTurf(b,(j+1)/6),f.returnTurf(b,j/6))
  }
  for(let j=0;j<6;j++){
    const a=j/6,b=(j+1)/6
    panel(turf,f.crest(1-a,1),f.crest(1-b,1),f.returnTurf(5.13,b),f.returnTurf(5.13,a))
  }
  place('huashan-fourteen-bank',edge)
  place('xiyuan-junction-hill14-crest',turf,true)
}

// Stationary two-wheelers under the low shelter and along the iron rail.
export function shedParked14(s:SurfaceData){
  const f=front14(s)
  const {foot}=canopy14(f)
  const colors=[0xc4d8cf,0x252b33,0x2e3134,0x373849,0x303133,0x242123,0xa8b7b1,0x3c3636,
    0x303a45,0x41413c,0xd5d8d1,0x30343d,0x383634,0x20252a,0x38464c,0x887258]
  // Two outward-facing ranks share the centre posts on the left. On the
  // right the bikes face the aisle with their tails against the planter.
  const [left,right]=shedRows14
  const ranks=[[left,-1.073,-1],[left,1.073,1],[right,-.073,-1]]
  const parked=ranks.flatMap(([r,v,sign],k)=>[1.10,2.08,3.03,4.49,5.68,7.75,9.04,10.94,12.43,14.09,15.11,16.05].map((s,i)=>{
    const a=.065+.024*((k*2+i)%5),d=s+(k===0?.21:k===1?.045:-.115)
    return {at:(u:number)=>foot(r,d+u*Math.sin(a),v+sign*u*Math.cos(a)),color:colors[(5*k+i+6)%colors.length]}
  }))
  const along=(a:number,d:number,color:number,sign=1)=>{
    const at=(u:number)=>f.outer(a-sign*u*Math.cos(d),-9.196+u*Math.sin(d))
    return {at,color}
  }
  return [
    ...parked,
    along(228.44,.121,0x333636),along(230.44,.153,0x22252a),
    along(232.46,.094,0xc6cecd,-1),along(238.42,.136,0x302b31),
    along(240.56,.16,0x682d33),along(246.19,.117,0x39393c,-1),
    along(248.25,.164,0x232931)
  ]
}
