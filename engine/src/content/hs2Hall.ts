// SPDX-License-Identifier: MIT
// 08:37–09:41, both directions along 693294865.0 and 693383718.0.
// Preserve the building axes, door spurs and registered cross streets.
// The two kerb returns, the short pebble walk and the staircase pitch are
// estimated from the forward and reverse views. Heights are game metres.
import type * as T from 'three'
import type {ContactPage,SurfaceData} from './surface'
import type {Point as P,WestGrade} from './xiyuanWest'
import type {Lot} from '../view/xiyuanWest'
import type {Place} from './huashanGate'
import {scooter} from './hs2Outer'
import {pavingFaces} from './hs2Paving'
import {condenser,drying} from './hs2OuterDorm'

type Lots=(pivot:P,label:string)=>Lot|undefined
type Site={s:SurfaceData,lot:Lots,deck:number[],walls:number[]}
const mix=(a:number,b:number,t:number)=>a+(b-a)*t
const sat=(t:number)=>Math.max(0,Math.min(1,t))
const smooth=(t:number)=>{t=sat(t);return t*t*(3-2*t)}
const up=([x,y,z]:P,d:number):P=>[x,y+d,z]
const tau=Math.PI*2
const registered=[
  [-1049,-242.4],[-1037.12,-235.72],[-1024.33,-232.99],[-1012.91,-230.14],
  [-1002.1,-229.65],[-992.77,-229.54],[-981.42,-227.39],[-966.58,-230.37],
  [-955.46,-229.54],[-942.8,-226.09],[-937,-224.9],[-933,-224.5],
  [-929.53,-220.74],[-921.39,-218.6],[-910.54,-218.25]
]
// Allow for the grass in front of both projecting corners. The signed
// path stays on the slab, including the meeting with the stair approach.
// f1093–1116: the walk is nearly straight from the pebble fork to the
// cross street. The cherry-garden stone and east gable on the reverse
// pass put the mouth about 19 m north of the old path alignment.
const roadTie:[number,number]=[-911.596324,-237.15]
const westKerb=(z:number)=>-914.137+.05589*(z+218.25)
const sideTie:[number,number]=[-951.331209,-232.250318]
const route=[...registered.slice(0,6),[-983,-228.23],[-977,-229.44],
  registered[7],sideTie,roadTie]
function axis(x:number,path=route){
  let i=1
  while(i<path.length-1&&x>path[i][0])i++
  const [a,b]=path[i-1],[c,d]=path[i],g=(d-b)/(c-a)
  let z=b+g*(x-a)
  for(const j of [i-1,i]){
    if(!j||j===path.length-1)continue
    const [u,v]=path[j],[l,p]=path[j-1],[r,q]=path[j+1]
    const h=Math.min(3.46,(u-l)*.47,(r-u)*.47)
    const f=Math.max(0,h-Math.abs(x-u))
    z+=((q-v)/(r-u)-(v-p)/(u-l))*f*f/(4*h)
  }
  return z
}
const edge=(x:number,side:number)=>{
  const lane=1.495+.24*smooth((x+1027)/6)-.15*smooth((x+978)/9)
  // The kerbs at the cabinet stay about 3 m apart across the bend
  // (F1046–49, F1156–58). Ease out the extra Z span before the steps.
  const cabinet=.2*smooth((x+1046)/3.5)*smooth((-1032.5-x)/7.5)
  // F1090–94 and F1124 put the grass edges about 2.7 m apart past
  // the last door. Preserve both the door spur and the street flare.
  const taper=.225*smooth((x+948)/14)*smooth((-915.5-x)/6.5)
  const plaza=smooth((x+1023.6)/4.7)*smooth(side>0?(-1003.15-x)/5.25:(-1008.61-x)/4.4)
  // Keep a wheel's width past the junction before the stair approach
  // narrows back to the straight. The old return clipped the south track.
  const elbow=side>0?smooth((x+989.6)/4)*
    (.7*smooth((-980.25-x)/3.2)+.3*smooth((-971.5-x)/5.9)):0
  const width=lane+cabinet-taper+plaza*(side<0?1.68:3.85)+elbow*.75
  return axis(x)+side*(width+.264*smooth((x+919)/3.5))
}
function quad(out:number[],a:P,b:P,c:P,d:P){
  out.push(...a,...b,...c,...a,...c,...d)
}
function deck(m:Lot|undefined,w:Site,a:P,b:P,c:P,d:P,ink:number,kind=107){
  if(m)m.quad(a,b,c,d,ink,kind)
  else quad(w.deck,a,b,c,d)
}
function barrier(w:Site,a:P,b:P,h:number){
  quad(w.walls,a,b,up(b,h),up(a,h))
}
function footprint(w:Site,x:number,z:number,width:number,depth:number,low:number,high:number){
  const a:P=[x-width/2,low,z-depth/2],b:P=[x+width/2,low,z-depth/2]
  const c:P=[b[0],low,z+depth/2],d:P=[a[0],low,c[2]]
  for(const [p,q] of [[a,b],[b,c],[c,d],[d,a]])barrier(w,p,q,high-low)
}
// F1046–49 and F1155–58: the kerbs descend east past the cabinet.
// Keep both door thresholds and the stair landing independent of the
// through lane. In F1094–99 the lane rises to the east street, with
// the same fall away from the junction on the return in F1120–24.
// Each knot gives x, finished centre height and tangent in metres/metre.
const mainSection=[
  [-1047.5,.8728,.004],[-1044,.972,0],[-1036,.877,-.0115],
  [-1032,.865,-.002],[-1028,.86,.011],[-1025,.942,.042],
  [-1020,1.156,.043],[-1015,1.372,.043],[-1010,1.562,.032],
  [-1005,1.71,.029],[-1001,1.838,.032],[-997,1.931,.013],
  [-993,1.967,.008],[-987,2.019,.009],[-979,2.064,.001],
  [-968,2.075,.001],[-960,2.079,-.001],[-953,2.066,-.007],
  [-949,2.02,-.016],[-943,1.918,-.017],[-936,1.776,-.021],
  [-931,1.681,-.012],[-929,1.668,0],[-924,1.716,.019],
  [-920,1.801,.022],[-915.5,1.87,.001]
]
const frontageSection=[
  [-1046.5,.853,.004],[-1042,.926,0],[-1036,.845,-.011],
  [-1032,.822,.004],[-1028,.881,.024],[-1024,1.024,.064],
  [-1019,1.5,.119],[-1012,2.458,.138],[-1008,2.998,.119],
  [-1006,3.208,.084],[-1003.5,3.342,0],[-1001.5,3.298,-.002]
]
function section(x:number,knots:number[][]){
  let i=1
  while(i<knots.length-1&&x>knots[i][0])i++
  const [a,low,left]=knots[i-1],[b,high,right]=knots[i]
  const t=sat((x-a)/(b-a))
  return mix(low,high,smooth(t))+(b-a)*t*(1-t)*(left*(1-t)-right*t)
}
function streetLevel(x:number,z:number){
  // A small crossfall rather than the raw slope of the hillside.
  // Only the last flare follows the transverse grade of the cross street.
  const fall=.006-.024*smooth((x+1047.5)/9)-.004*smooth((x+978)/14)-.028*smooth((x+925)/9.5)
  return section(x,mainSection)+(z-axis(x))*fall
}
// Carry the mouth into both lanes of the cross street. Spread the
// change along the whole block, fading out before the next junctions.
const crossingSection=[
  [-258,0,0],[-254,.012,.008],[-250,.068,.018],[-246,.159,.028],
  [-242,.291,.037],[-240,.368,.019],[-238,.38,0],[-233,.38,0],[-214,0,0]
]
function crossingLift(x:number,z:number){
  if(x<=-926||x>=-894||z<=-258||z>=-214)return 0
  return section(z,crossingSection)*smooth((x+926)/10)*smooth((-894-x)/12)
}
function ground(s:SurfaceData,x:number,z:number):P{
  const d=Math.max(0,z-edge(x,1),edge(x,-1)-z)
  const y=mix(streetLevel(x,z),s.height(x,z)+.116,smooth(d/2.86))
  return [x,y,z]
}
function frontageZ(x:number){
  // Round the west end of the cabinet walk without moving the stair.
  const d=x+1037.68,r=2.58
  const bend=Math.max(0,-d)+Math.max(0,r-Math.abs(d))**2/(4*r)
  return -240.615-.354*bend+.506*smooth((x+1006)/4)
}
function frontageLevel(x:number,z:number){
  const fall=.01-.019*smooth((x+1046)/6)-.044*smooth((x+1007)/5.5)
  return section(x,frontageSection)+(z-frontageZ(x))*fall
}
// The brick lay-by has a low lip by the dormitory and a taller tiled
// planter on the other side. The latter turns away before the 101 spur.
const endBed=(side:number)=>side>0?-1012.5:-1017
const rimHeight=(side:number)=>side>0?.38:.212
const backBed=(side:number)=>side>0?2.62:1.64
const stairLip=.036
function soil(s:SurfaceData,x:number,z:number){
  const side=z>axis(x)?1:-1,e=edge(x,side),d=(z-e)*side
  if(x< -1021.5||x>endBed(side)||d<.15||d>backBed(side)+.001)return s.height(x,z)
  const y=ground(s,x,e)[1]+rimHeight(side)-.054
  const t=sat((d-.94)/(backBed(side)-.94))
  return Math.max(s.height(x,z)+.012,mix(y,s.height(x,z)+.012,t))
}
function verge(w:Site,m:Lot|undefined,a:P,b:P,sign:number,raised:boolean){
  const n=raised?.22:.155,height=raised?rimHeight(sign):.133
  // Drop the roadside edge at the head of the low walk. The 155 mm
  // kerb and the first part of the landing form one continuous ramp.
  const kerb=([x,y,z]:P,outside:boolean):P=>{
    const cut=sign<0?smooth(x+1033.5)*smooth(-1030-x):0
    return [x,y+mix(height,outside?stairLip:0,cut),z+(outside?n*sign:0)]
  }
  const finish=raised?106:107,p=kerb(a,false),q=kerb(b,false)
  const l=kerb(a,true),r=kerb(b,true)
  m?.quad(up(a,-.22),up(b,-.22),q,p,raised?0xcfb9a2:0xaba393,finish)
  deck(m,w,p,q,r,l,0xd2cabe,finish)
  m?.quad(l,r,up(r,-height-.42),up(l,-height-.42),0x979182,finish)
  if(!raised)return
  if(!m&&height>.3)barrier(w,up(a,-.17),up(b,-.17),height+.17)
  const bank=(p:P,d:number):P=>{
    const z=p[2]+d*sign
    return [p[0],soil(w.s,p[0],z),z]
  }
  const dist=[n,.94,backBed(sign)]
  for(let j=1;j<dist.length;j++){
    const u=dist[j-1],v=dist[j]
    deck(m,w,bank(a,u),bank(a,v),bank(b,v),bank(b,u),0x899c59,4)
  }
  // Cap the two short returns, including the sloping grass behind them.
  for(const c of [a,b])if(c[0]===-1021.5||c[0]===endBed(sign)){
    const lip=up(c,height),points=[lip,[lip[0],lip[1],lip[2]+sign*n] as P,...dist.map(d=>bank(c,d))]
    for(let i=1;i<points.length;i++){
      if(i===2)continue
      const u=points[i-1],v=points[i],e=up(v,-.85),f=up(u,-.85)
      if(m)m.quad(u,v,e,f,i===1?0xcfb9a2:0x85866a,finish)
      else if(height>.3)quad(w.walls,u,v,e,f)
    }
  }
}
const bay=(x:number)=>x>=-1021.5&&x< -1005
// The apron and the grass have different longitudinal subdivisions.
// Keep the two end joints exact, including the 80 mm gap at the tower.
const apronLeft=-985.72,apronRight=-979.58
const stairLevel=2.43,apronEnd=-216.86
function apronRamp(x:number,z:number){
  const start=edge(x,1),k=(z-start)/(apronEnd-start)
  const landing=stairLevel-.025*smooth((z+218.06)/1.198)
  // Start the western approach farther back under the gallery.
  // At the stair itself the ramp must still reach the original landing.
  const side=smooth((apronRight-x)/1.25)
  const t=sat(k/(.37+.21*side))
  return mix(streetLevel(x,start),landing,mix(smooth(t),t,.8*side))
}
// Two registered dorm approaches retain the original first risers.
// Reuse their front-to-back run for the contact, finish and tread marks.
const entrances=[
  {x:-998.881,u:-998.795,z:-239.049,y:3.31},
  {x:-950.9,u:-949.044,z:-240.714,y:3.32}
]
function entryY(e:typeof entrances[number],x:number,z:number){
  const start=edge(x,-1),k=sat((z-start)/(e.z-start))
  return mix(streetLevel(x,start),e.y,.966*k+.034*smooth(k))
}
function approaches(w:Site,west:Lot|undefined,east:Lot|undefined){
  for(const e of entrances){
    const m=e.x< -980?west:east
    const paving=(k:number,t:number):P=>{
      const x=mix(e.x,e.u,k)+.912*t,z=mix(edge(x,-1),e.z,k)
      return [x,entryY(e,x,z),z]
    }
    for(let i=0;i<20;i++)for(const t of [-1,1]){
      const a=i/20,b=(i+1)/20,l=paving(a,t),r=paving(b,t)
      deck(m,w,l,r,paving(b,0),paving(a,0),0xad9989,89)
      // F1083–87 and the reverse view show grass at the brick edge.
      // The two landings sit above the coarse ground triangles. Taper
      // their shoulders instead of exposing the underside as a step.
      const bank=(q:P,k:number,u:number):P=>{
        const reach=e.x< -980?(t<0?-1000.5:-997):(t<0?-952.5:-949)
        const x=mix(q[0],reach+(e.u-e.x)*k,u)
        const z=mix(edge(x,-1),e.z,k)
        const h=w.s.height(x,z)+.009
        const y=mix(q[1]-.022,h,smooth(u))
        return [x,Math.max(y,h),z]
      }
      const p=bank(l,a,0),q=bank(r,b,0)
      m?.quad(l,r,q,p,0x837e72)
      for(let j=0;j<3;j++){
        const u=j/3,v=(j+1)/3
        deck(m,w,bank(l,a,u),bank(r,b,u),bank(r,b,v),bank(l,a,v),0x94aa63,4)
      }
      if(m){
        const u=bank(l,a,1),v=bank(r,b,1)
        const toe=(p:P):P=>{
          const x=p[0]+t*.434
          return [x,w.s.height(x,p[2])-.083,p[2]]
        }
        m.quad(u,v,toe(v),toe(u),0x94aa63,4)
      }
    }
  }
  // The narrow path leaving the brick forecourt southwards has no kerb.
  const p=(k:number,t:number):P=>{
    const x=-1010.57+t+.903*k,z0=edge(x,1),z=mix(z0,-222.374,k)
    const h=streetLevel(x,z0)-.018*(z-z0)
    return [x,mix(h,w.s.height(x,z)+.003,smooth(k)),z]
  }
  for(let j=0;j<4;j++)for(let i=0;i<6;i++){
    const a=i/6,b=(i+1)/6,l=j*.5-1,r=l+.5
    deck(west,w,p(a,l),p(b,l),p(b,r),p(a,r),0xb19d90,89)
  }
}
// The WSP pavement has two clipped corners at the cabinet, and a
// saw-cut edge on 871201139.0 beside the straight west kerb. Meet
// those edges without extending the brick path into the cross street.
// Each of these infills sits on the existing continuous road support.
function streetJoints(s:SurfaceData,west:Lot,east:Lot){
  const point=(x:number,z:number):P=>[x,s.height(x,z)+.002,z]
  west.tri(point(-1048,-240.8),point(-1047.5,-240.52222),point(-1047.5,-241.1),0x9b9a94,107)
  west.tri(point(-1046.59091,-242.54091),point(-1046.09646,-242.2624),point(-1046,-242.6),0x9b9a94,107)

  // Preserve each change of bearing at the survey stones. Where the
  // kerb and street cross, stop the joint at their exact intersection.
  const stones=[[-246.2,-915.7],[-243.2,-915.5],[-240.1,-915.3],
    [-237.1,-915.1],[-234,-915],[-230.4,-914.8],[-226.8,-915.1]]
  const lip=(x:number,z:number):P=>[x,s.height(x,z)-.003,z]
  for(let i=1;i<stones.length;i++){
    const [z,a]=stones[i-1],[v,b]=stones[i]
    const l=westKerb(z),r=westKerb(v),d=a-l,e=b-r
    if(d<=0&&e<=0)continue
    if(d>0&&e>0)east.quad(lip(l,z),lip(r,v),lip(b,v),lip(a,z),0x797b77,5)
    else{
      const t=mix(z,v,d/(d-e)),tip=lip(westKerb(t),t)
      if(d>0)east.tri(lip(l,z),tip,lip(a,z),0x797b77,5)
      else east.tri(tip,lip(r,v),lip(b,v),0x797b77,5)
    }
  }
}
function walkway(w:Site){
  const {s,lot}=w
  const west=lot([-1010,2,-232],'华山八栋西山墙前的砖坪和花池')
  const east=lot([-949,2,-226],'学生活动中心北侧混凝土小路')
  approaches(w,west,east)
  if(west&&east)streetJoints(s,west,east)
  const p=(x:number,t:number)=>ground(s,x,mix(edge(x,-1),edge(x,1),t))
  for(let x=-1047.5;x< -915.5;x+=.5){
    const x1=x+.5,m=x< -981?west:east
    const tile=bay(x),n=tile?10:4
    const tone=tile?0xb19d90:x< -1021.5?0x9b9a94:0xc5c0b7
    for(let j=0;j<n;j++){
      const a=j/n,b=(j+1)/n
      deck(m,w,p(x,a),p(x,b),p(x1,b),p(x1,a),tone,tile?89:107)
    }
    // Match the grass margins to the edge of the concrete. The old
    // survey has an open triangle beneath the projecting stair tower.
    if(x>=-1004&&x< -916)for(const sign of [-1,1]){
      if(sign<0&&(Math.abs(x+999)<1.8||Math.abs(x+950.95)<1.74))continue
      if(sign>0&&(x>=-986&&x< -979.5||x>=-969.5&&x< -932.5))continue
      const tower=sign>0&&x>=-979.5&&x< -969.5
      const side=(u:number,f:number):P=>{
        const e=p(u,sign<0?0:1)
        const v=tower?-223.94:e[2]+sign*.84
        const z=mix(e[2],v,f),y=s.height(u,z)
        const h=tower?y+.061:y+.005
        let top=mix(e[1]-.017,h,f)
        if(tower&&u<apronRight+1.5)top=mix(apronRamp(u,z),top,smooth((u-apronRight)/1.5))
        return [u,Math.max(y+.003,top),z]
      }
      const left=sign>0&&x===-979.5?apronRight:x
      const right=sign>0&&x1===-986?apronLeft:x1
      const count=tower?4:2
      for(let i=0;i<count;i++){
        const u=i/count,v=(i+1)/count
        deck(m,w,side(left,u),side(left,v),side(right,v),side(right,u),0x94aa63,4)
      }
      const a=side(left,1),b=side(right,1)
      if(tower){
        m?.quad(a,b,up(b,-.65),up(a,-.65),0x76795b)
      }else{
        // The original lawn lies below the fitted road skin in the
        // reverse view. Erode the last few centimetres of visible turf
        // into that lawn without extending the rideable slab.
        const toe=(q:P):P=>{
          const z=q[2]+sign*.655
          return [q[0],s.height(q[0],z)-.119,z]
        }
        m?.quad(a,toe(a),toe(b),b,0x94aa63,4)
      }
    }
    if(m&&!tile&&x%3===0){
      for(let i=0;i<n;i++){
        const a=p(x,i/n),b=p(x,(i+1)/n)
        m.quad(up(a,.004),up(b,.004),up(p(x+.013,(i+1)/n),.004),up(p(x+.013,i/n),.004),0x8b8a81)
      }
    }
    for(const sign of [-1,1]){
      const a=p(x,(sign+1)*.5),b=p(x1,(sign+1)*.5)
      m?.quad(a,b,up(b,-.41),up(a,-.41),0x908e85)
      const bed=tile&&x<endBed(sign)
      const curb=x>=-1045&&x< -1021.5||tile&&x>=(sign>0?-1009:-1008.5)
      if(curb||bed)verge(w,m,a,b,sign,bed)
    }
  }
  // Terminate at the west edge of 871201139.0. The former terracotta
  // bands reached its centre, crossing the traffic lane and white dashes.
  const toe=(t:number):P=>{
    const z=p(-915.5,t)[2],x=westKerb(z)
    return [x,s.height(x,z),z]
  }
  for(let i=0;i<4;i++){
    const l=i*.25,r=l+.25
    deck(east,w,p(-915.5,l),p(-915.5,r),toe(r),toe(l),0x99958c)
  }
  for(const side of [-1,1]){
    const a=p(-915.5,side<0?0:1),b=toe(side<0?0:1)
    const c:P=[b[0]+.03*side,b[1]+.053,b[2]+.526*side],d:P=[a[0],a[1]+.059,a[2]+.52*side]
    deck(east,w,a,b,c,d,0xbcb6a8,88)
    east?.beam(c,d,.124,.089,0xaea99e)
    east?.quad(c,d,up(d,-.36),up(c,-.36),0x838276)
  }
  // A separate low aggregate path branches off by the projecting wing.
  // Both ends meet existing hard surfaces and the centre line stays
  // clear of the small flight at the base of the original door.
  const twig=(k:number,t:number):P=>{
    const u=1-k,start=-967.27+2.23*t
    const curve=(a:number,b:number,c:number,d:number)=>u*u*u*a+3*k*u*u*b+3*k*k*u*c+k*k*k*d
    const x=curve(start,-963.3+.97*t,-952.48+.813*t,-952.48+.747*t)
    const z=curve(edge(start,1),-226.15-.948*t,-227.14-.743*t,-225.105)
    const a=ground(s,x,z)
    a[1]=mix(a[1],2.14,smooth((k-.65)/.35))
    return a
  }
  for(let i=0;i<34;i++){
    const k=i/34,l=(i+1)/34
    for(const side of [-1,1]){
      const a=twig(k,side),b=twig(l,side)
      deck(east,w,a,b,twig(l,0),twig(k,0),0x948372,104)
      if(side===1&&i>=27)continue
      east?.beam(a,b,.045,.029,0xc1baa9)
      east?.quad(a,b,up(b,-.28),up(a,-.28),0x78765e)
      // Seat the aggregate level with the sloping turf on both sides.
      // The strip narrows to zero at the fork. Its crown stays clear of
      // the front step, which retains its original bearing and height.
      const bank=(p:P):P=>{
        const [x,,z]=p
        if(side>0)return up(ground(s,x,edge(x,1)),-.019)
        const u=z+Math.min(1.49,.57+Math.max(0,-954-x)*.29)
        return [x,s.height(x,u)+.018,u]
      }
      const u=up(a,-.018),v=up(b,-.018)
      if(side>0&&i===0){
        if(east)east.tri(u,v,bank(b),0x93ac64,4)
        else w.deck.push(...u,...v,...bank(b))
      }else deck(east,w,u,v,bank(b),bank(a),0x93ac64,4)
    }
  }
  // The pale edging curves past the existing steps and continues
  // beneath a freestanding tiled lintel. f1082 and f1086 show the
  // opening eastward through the trees, not through the window wall.
  const alley=(k:number,t:number):P=>{
    const a=twig((27+7*t)/34,1),v=1-k
    const x=v*v*v*a[0]+3*v*v*k*(-944.4+.68*t)+3*v*k*k*(-936.6+.35*t)-932.562*k*k*k
    const z=v*v*v*a[2]+3*v*v*k*(-227.3+1.34*t)+3*v*k*k*(-226.98+1.14*t)+k*k*k*(-226.42+1.306*t)
    return [x,mix(a[1],s.height(x,z)+.079,smooth(k*8)),z]
  }
  for(let i=0;i<32;i++){
    const k=i/32,l=(i+1)/32
    if(i===0){
      // Match the seven curved segments on the path side to the one
      // straight edge of the next slab, with no overlapping wedge.
      const a=alley(l,0),b=alley(l,1)
      const joint=(t:number):P=>[mix(a[0],b[0],t),mix(a[1],b[1],t),mix(a[2],b[2],t)]
      for(let j=0;j<7;j++)deck(east,w,alley(k,j/7),alley(k,(j+1)/7),
        joint((j+1)/7),joint(j/7),0x948372,104)
    }else deck(east,w,alley(k,0),alley(k,1),alley(l,1),alley(l,0),0x948372,104)
    for(const side of [0,1]){
      const a=alley(k,side),b=alley(l,side)
      east?.beam(a,b,.047,.024,0xc1baa9)
      east?.quad(a,b,up(b,-.162),up(a,-.162),0x746953)
      // The turf patch fans out to over six metres beside the portal.
      // Subdivide across the original hill instead of spanning it with
      // a suspended chord between the two pavements.
      const bank=([x,y,z]:P,t:number):P=>{
        const end=side?z+.51:edge(x,1),v=mix(z,end,t)
        const bed=s.height(x,v)+.009+.03*smooth((x+940)/4)*smooth(1-Math.abs(v+230)/2)
        const a=mix(y-.017,bed,smooth(Math.abs(v-z)/.78))
        const b=side?bed:streetLevel(x,end)-.019
        const h=mix(a,b,smooth((t-.8)/.2))
        return [x,Math.max(h,bed),v]
      }
      const pieces=side?1:12
      for(let j=0;j<pieces;j++){
        const l=j/pieces,r=(j+1)/pieces
        deck(east,w,bank(a,l),bank(b,l),bank(b,r),bank(a,r),0x94aa63,4)
        if(east&&(i===0||i===31)){
          const p=i===0?a:b,u=bank(p,l),v=bank(p,r)
          east.quad(u,v,up(v,-.29),up(u,-.29),0x859858,4)
        }
      }
    }
  }
  if(east)for(let i=0;i<567;i++){
    const p=up(alley(east.rand(),.039+east.rand()*.928),.008),r=.018+east.rand()*.024
    east.tri([p[0]-r,p[1],p[2]],[p[0]+r,p[1],p[2]+r*.67],
      [p[0]+r,p[1]+.001,p[2]-r],[0xd7cec0,0x5e5545,0xa3927e][i%3])
  }
  const heel=(t:number):P=>{
    const z=-226.281+1.274*t,x=-931.569
    return [x,s.height(x,z)+.019,z]
  }
  deck(east,w,alley(1,0),alley(1,1),heel(1),heel(0),0x948372,104)
  const archX=-937.194,left=-229.602,right=-223.102
  const foot=1.16,lintel=5.115,ridge=7.026
  for(const [a,b]of [[left,left+1.405],[right-.622,right]]){
    const l=archX-.632,r=archX+.632
    if(!east){footprint(w,archX,(a+b)/2,r-l,b-a,foot,lintel);continue}
    for(const x of [l,r])east.quad([x,foot,a],[x,foot,b],[x,lintel,b],[x,lintel,a],0xb47668,106)
    for(const z of [a,b])east.quad([l,foot,z],[r,foot,z],[r,lintel,z],[l,lintel,z],0xa46861,106)
  }
  const l=archX-.637,r=archX+.637
  for(const x of [l,r])east?.quad([x,lintel,left],[x,lintel,right],[x,ridge,right],[x,ridge,left],0xaf716b,106)
  for(const z of [left,right])east?.quad([l,lintel,z],[r,lintel,z],[r,ridge,z],[l,ridge,z],0x9d665f,106)
  east?.quad([l,lintel,left],[r,lintel,left],[r,lintel,right],[l,lintel,right],0x8d766a)
  deck(east,w,[l,ridge,left],[l,ridge,right],[r,ridge,right],[r,ridge,left],0xb17e71,106)
  if(east){
    for(let i=0;i<810;i++){
      const u=.06+east.rand()*.87,v=east.rand()*1.8-.9
      const a=up(twig(u,v),.009),r=.017+east.rand()*.026
      east.tri([a[0]-r,a[1],a[2]],[a[0]+r,a[1],a[2]+r*.6],[a[0]+r,a[1]+.004,a[2]-r],
        [0x645447,0xc7b8a9,0xc8baa2,0x706254][i%4])
    }
  }
}

// Sink the old 121 tile bands and just the withdrawn bottom of the
// short dorm spur. Keep the steps, the lamps and both cross streets.
const prepared=new WeakSet<T.BufferGeometry>()
// 852603771.0 connects the 9/10 plaza to the end of 852603770.0.
// Match the last four partial lifts already installed by the plaza,
// then keep the lane and its white paint on the same rolling grade.
function bayLink(grade:WestGrade,g:T.BufferGeometry){
  if(prepared.has(g))return
  const p=g.getAttribute('position'),c=g.getAttribute('color')
  if(!p||!c)return
  prepared.add(g)
  let changed=false
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),z=p.getZ(i)
    if(x< -1057.26||x> -1046.65||z< -275.19||z> -242.36)continue
    const dx=x+1050.18,dz=z+263.46
    const across=dz<0?(17.77*dx-8.18*dz)/19.563:dx-.056012*dz
    if(Math.abs(across)>2.33)continue
    const d=sat(((x+1057.233)*4.038-(z+273.639)*1.513)/18.596)
    const startX=mix(-1057.233,-1053.195,d),startZ=mix(-273.639,-275.152,d)
    const run=((x-startX)*8.18+(z-startZ)*17.77)/(19.563*mix(2.211,2.304,d))
    if(run< -.003)continue
    const y=p.getY(i),bed=grade.surface.height(x,z)
    const r=Math.round(c.getX(i)*255),ink=r===172||r===177
    // The paving beside the side entrance has already been toned by
    // its site finish. The registered 66 mm lift survives that pass.
    const finish=run<3.45&&Math.abs(y-bed-.066)<.009
    const trim=(r===114||r===123)&&z> -265.1&&z< -262.1&&Math.abs(across)<2.08
    if(y<bed+.036||y>bed+.145||!ink&&!finish&&!trim&&r!==32&&r!==106&&r!==48)continue
    const top=bed+.066*(1-smooth(run))
    p.setY(i,top+(ink?.009:r===106?.008:.002))
    changed=true
  }
  if(changed){p.needsUpdate=true;g.computeBoundingBox();g.computeBoundingSphere()}
}
export function meshes(root:T.Group,grade:WestGrade){
  root.traverse(o=>{
    const node=o as T.Mesh
    if(node.isMesh&&o.name==='hslane-road_mesh-0'){bayLink(grade,node.geometry);return}
    if(!node.isMesh||!/^hsactivity-(road_mesh-0|614119144-2)$/.test(o.name))return
    const g=node.geometry as T.BufferGeometry
    if(prepared.has(g))return
    const retired=new Set<number>()
    const p=g.getAttribute('position'),c=g.getAttribute('color')
    if(!c)return
    prepared.add(g)
    let changed=false
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),z=p.getZ(i),y=p.getY(i),red=Math.round(c.getX(i)*255)
      if(o.name==='hsactivity-road_mesh-0'){
        // Both shoulder lines and the two crossings share the adjusted
        // road bed. The centre dashes across the mouth stay retired.
        if(red===177&&z> -258&&z< -214&&Math.abs(x+910.54-.05589*(z+218.25))<3.69){
          p.setY(i,grade.surface.height(x,z)+.004)
          changed=true
          continue
        }
        if(red===217&&z> -254&&z< -227&&Math.abs(x+910.54-.05589*(z+218.25))<.132){
          retired.add(i);p.setY(i,grade.surface.height(x,z)-.059);changed=true
          continue
        }
        if((red===177||red===217)&&crossingLift(x,z)>0){
          p.setY(i,y+crossingLift(x,z))
          changed=true
          continue
        }
        if(x> -1000.25&&x< -997.45||x> -952.21&&x< -947.86){
          const e=entrances[x< -980?0:1]
          // The first brown tile on the west ramp still lies on the
          // roadway. Seat it with the rest of the old approach.
          const toe=e===entrances[0]&&red===145?.46:.054
          if(z<edge(x,-1)+toe&&z>e.z-.06&&[106,123,145,217].includes(red)){
            const t=sat((z-edge(e.x,-1))/(e.z-edge(e.x,-1)))
            if(Math.abs(x-mix(e.x,e.u,t))<1.15){
              const top=entryY(e,x,z)
              if(y>top-.5)p.setY(i,top+(red===217?.004:-.027))
              changed=true
              continue
            }
          }
        }
        if(x> -954.17&&x< -948.61&&z> -234.9&&z< -228.4&&
          z>edge(x,-1)-.916&&[145,106,123,48].includes(red)){
          p.setY(i,Math.min(y,grade.surface.height(x,z)-.053));changed=true
          continue
        }
        if(x< -1013.04||x> -910.43||z< -232.2||z> -216.45||
          Math.abs(z-axis(x,registered))>(x> -935&&x< -927?2.48:1.75)||![114,123,106,72,48].includes(red))continue
        if(x> -915.2)retired.add(i)
        p.setY(i,Math.min(y,grade.surface.height(x,z)-.062));changed=true
      }else if(o.name==='hsactivity-614119144-2'){
        // The old continuous box hedge obscured all three windows.
        // Keep its planter, replacing just the northern clipped hedge.
        const r=Math.hypot(x+995.51,z+200.5)
        if(red===20&&z< -213.81&&r>18.77&&r<19.97&&y>2.35){
          p.setY(i,Math.min(y,2.56));changed=true
        }
        // Withdraw the two unsupported straight flights and their rails.
        // The entrance steps have separate, signed geometry and contacts.
        if(x>=-960.76&&x<=-951.59&&z>=-224.82&&z<=-222.89&&
          (red===186||red===179&&(z<=-224.66&&y>3.45||Math.abs(y-6.19)<.11||Math.abs(y-9.91)<.11))){
          p.setY(i,.18);changed=true
        }
      }
    }
    if(retired.size&&g.index){
      // Preserve the original face ordinals used for picking and finishes.
      const ix=g.index
      for(let i=0;i<ix.count;i+=3){
        const a=ix.getX(i),b=ix.getX(i+1),c=ix.getX(i+2)
        if(retired.has(a)&&retired.has(b)&&retired.has(c)){
          ix.setX(i+1,a);ix.setX(i+2,a)
        }
      }
      ix.needsUpdate=true
    }
    if(changed){p.needsUpdate=true;g.computeBoundingBox();g.computeBoundingSphere()}
  })
}

// The narrow tower projects towards the lane. Its external flight sits
// against the west return, leaving the public door at x=-952.5 intact.
function flight(w:Site){
  const m=w.lot([-978,8,-220],'华山学生活动中心北面折返梯')
  const x0=apronRight,x1=-977.36,mid=(x0+x1)*.5
  const front=-224.76,back=-218.06,low=stairLevel,run=3.46
  // f1074–76 show a longer front landing than the rear return.
  const a=front+1.8,b=a+run
  const brick=0xb57470,trim=0xe4dace
  function landing(z:number,t:number,y:number){
    m?.box([mid,y-.104,(z+t)/2],x1-x0,.198,t-z,0xada99d)
    deck(m,w,[x0,y,z],[x0,y,t],[x1,y,t],[x1,y,z],0xcac6b9,88)
  }
  function parapet(l:P,r:P){
    const p=up(l,-.26),q=up(r,-.26)
    if(m){
      m.beam(up(l,.013),up(r,.013),.157,.545,trim)
      m.beam(up(l,.595),up(r,.595),.154,.63,brick)
      m.beam(up(l,.921),up(r,.921),.173,.031,0xd19588)
      // The exposed rail follows the sloping cap and continues round
      // each landing. The tile joints stop at the brickwork above.
      const dx=r[0]-l[0],dz=r[2]-l[2],span=Math.hypot(dx,dz)
      const at=(t:number,h:number):P=>[l[0]+t*dx,mix(l[1],r[1],t)+h,l[2]+t*dz]
      m.pipe(at(0,1.079),at(1,1.079),.024,0xc8cac5,6)
      const n=Math.ceil(span/1.33)
      for(let j=0;j<n;j++)m.pipe(at((j+.5)/n,.93),at((j+.5)/n,1.079),.016,0xa4a7a5,5)
      const count=Math.round(span/.271)
      for(let j=1;j<count;j++)
        m.box(at(j/count,.012),dz?.161:.009,.536,dx?.161:.009,0xbeb6ac)
    }else barrier(w,p,q,1.363)
  }
  // Reconnect the short apron to the shoulder of 693383718.0. The
  // original service walkway runs along the west side of the stair.
  const apron=(k:number,t:number):P=>{
    const x=mix(apronLeft,x0,t),z=mix(edge(x,1),apronEnd,k)
    const h=ground(w.s,x,z)
    const ramp=apronRamp(x,z)
    // Meet the gallery return at x=-982.02. West of that corner the
    // apron rolls down onto the lawn beside the stair.
    const weight=mix(smooth(t/.84),t,smooth((k-.6)/.4))
    const grass=smooth((k-.78)/.22)*smooth((-982.02-x)/.94)
    h[1]=mix(mix(h[1],ramp,weight),w.s.height(x,z)+.004,grass)
    return h
  }
  const cuts=[0,.125,.25,.375,(-982.96-apronLeft)/(x0-apronLeft),.5,
    (-982.02-apronLeft)/(x0-apronLeft),.625,.75,.875,1]
  for(let j=0;j<16;j++){
    const u=j/16,v=(j+1)/16
    for(let i=1;i<cuts.length;i++){
      const l=cuts[i-1],r=cuts[i]
      deck(m,w,apron(u,l),apron(v,l),apron(v,r),apron(u,r),0xbdb7ad)
      if(j===15&&m){
        const a=apron(v,l),b=apron(v,r)
        m.quad(a,b,up(b,-.62),up(a,-.62),0x898275)
      }
    }
    for(const t of [0,1]){
      const a=apron(u,t),b=apron(v,t)
      m?.quad(a,b,up(b,-.58),up(a,-.58),0x938c7d)
    }
  }
  // The mapped spur runs beneath the upper flight for its final turn.
  // Keep the walking surface through the approach, clear of the divider.
  deck(m,w,[x0,low,a],[x0,low,b],[mid,low,b],[mid,low,a],0xb9b5a9)
  // The east end of the through-gallery is 211 mm above the west
  // apron. Match its full sloping edge, keeping the stair landing level.
  const join=(t:number,k:number):P=>[mix(x0,x1,t),mix(low,mix(2.405,2.616,t),k),mix(back,-216.862,k)]
  for(let i=0;i<6;i++)for(let j=0;j<3;j++){
    const a=i/6,b=(i+1)/6,c=j/3,d=(j+1)/3
    deck(m,w,join(a,c),join(a,d),join(b,d),join(b,c),0xb9b5a9)
  }
  landing(b,back,low)
  m?.box([mid,low-.24,(back+b)/2],x1-x0,.45,back-b,0xa98a7f)
  for(let i=0;i<3;i++){
    const y=low+3.72*i
    landing(front,a,y+1.86)
    landing(b,back,y+3.72)
    parapet([x0,y+1.86,front],[x0,y+1.86,a])
    parapet([x0,y+3.72,b],[x0,y+3.72,back])
    parapet([x1,y+1.86,front],[x1,y+1.86,a])
    parapet([x0,y+1.86,front],[x1,y+1.86,front])
    parapet([x0,y+3.72,back],[x1,y+3.72,back])
    for(const side of [-1,1]){
      const top=y+(side>0?1.86:3.72),base=top-1.86
      const l=side>0?mid:x0,r=side>0?x1:mid
      const z=(k:number)=>side>0?mix(b,a,k):mix(a,b,k)
      const foot=(x:number,k:number):P=>[x,mix(base,top,k),z(k)]
      const outer=side>0?r:l,inner=side>0?l:r
      parapet(foot(outer,0),foot(outer,1))
      barrier(w,foot(inner,0),foot(inner,1),.94)
      m?.pipe(up(foot(inner,.01),.89),up(foot(inner,.99),.89),.029,0x9a9d9c)
      for(const t of [.04,.33,.66,.97])m?.pipe(foot(inner,t),up(foot(inner,t),.89),.019,0x8f918c)
      // The visible treads sit on the same continuous inclined contact.
      if(!m)quad(w.deck,foot(l,0),foot(r,0),foot(r,1),foot(l,1))
      else{
        m.beam(up(foot((l+r)/2,0),-.11),up(foot((l+r)/2,1),-.11),r-l,.212,0x98988d)
        for(let n=0;n<11;n++){
          const u=n/11,v=(n+1)/11
          const h=mix(base,top,v),t=(z(u)+z(v))/2
          m.box([(l+r)/2,h-.098,t],r-l,.196,run/11+.005,0xcac7ba)
        }
      }
    }
  }
  // Only the stair head rises above the third-floor roof. Carry its
  // returns down behind the parapet, with a closed door at each landing.
  const east=-972.045,north=-226.28,south=-218.01,top=17.31
  const nw:P=[x1,top,north],ne:P=[east,top,north],sw:P=[x1,top,south],se:P=[east,top,south]
  deck(m,w,nw,sw,se,ne,0xa9a293,88)
  for(const [a,b]of [[ne,se],[se,sw]]){
    if(m)m.quad(up(a,-3.59),up(b,-3.59),b,a,0xb67c79,106)
    else barrier(w,up(a,-3.59),up(b,-3.59),3.59)
  }
  if(!m){
    barrier(w,up(nw,1.98-top),up(sw,1.98-top),top-1.98)
    barrier(w,up(nw,1.73-top),up(ne,1.73-top),top-1.73)
  }else{
    for(const [a,b]of [[nw,ne],[ne,se],[se,sw],[sw,nw]])
      m.beam(up(a,-.036),up(b,-.036),.158,.138,trim)
    m.quad(up(nw,1.98-top),up(sw,1.98-top),sw,nw,0xb87975,106)
    for(let i=0;i<4;i++){
      const y=low+i*3.72
      m.box([x1-.039,y+1.24,-218.827],.076,2.47,1.22,0x423e3c)
      for(const z of [-218.972,-218.682])m.box([x1-.095,y+1.15,z],.033,.48,.038,0xbebbaf)
    }
  }
  // Two bowed ranks come right up to the return of the stair
  // (f1075–1076). Leave the stair door on the perpendicular wall.
  for(const [l,r,z]of [[x1+.165,east-.13,north],[-970.994,-966.93,-220.669]]){
    for(let i=0;i<2;i++){
      const from=mix(l,r,i/2)+.018,to=mix(l,r,(i+1)/2)-.018
      const p=(t:number,h:number,d=0):P=>[mix(from,to,t),h,z-d-.147*Math.sin(t*Math.PI)]
      if(!m){
        for(let k=0;k<4;k++)barrier(w,p(k/4,2.37,.052),p((k+1)/4,2.37,.052),7.421)
        continue
      }
      for(const side of [0,1]){
        m.quad(p(side,2.378,.036),p(side,2.378,-.475),
          p(side,9.741,-.475),p(side,9.741,.036),0xa66f69,106)
      }
      for(let k=0;k<4;k++){
        const a=k/4,b=a+.25
        m.quad(p(a,9.741,.022),p(b,9.741,.022),p(b,9.741,-.475),p(a,9.741,-.475),0xab8377)
        m.quad(p(a,2.378,.022),p(b,2.378,.022),p(b,9.741,.022),p(a,9.741,.022),0xad716a,106)
        m.quad(p(a,5.944,.083),p(b,5.944,.083),p(b,6.438,.083),p(a,6.438,.083),0xe2d9ca,106)
        for(const y of [3.504,7.226]){
          m.quad(p(a,y,.055),p(b,y,.055),p(b,y+1.914,.055),p(a,y+1.914,.055),0xe0ddd2)
          const u=a+.009,v=b-.009
          m.quad(p(u,y+.049,.064),p(v,y+.049,.064),p(v,y+1.387,.064),p(u,y+1.387,.064),
            [0x224d44,0x1d463c,0x2b534a,0x224d45][(k+i)%4])
          m.quad(p(u,y+1.433,.064),p(v,y+1.433,.064),p(v,y+1.866,.064),p(u,y+1.866,.064),0x31574c)
          m.beam(p(a,y,.081),p(b,y,.081),.121,.043,0xbeb8ad)
        }
      }
      for(const y of i===1?[3.09,6.833]:[6.833]){
        const [x,,b]=p(.37,y,.335)
        m.box([x,y,b],.769,.512,.34,0xd7d4cb)
        m.pipe([x+.119,y,b-.176],[x+.119,y,b-.191],.202,0x81837e,12,true)
        for(let i=-2;i<=2;i++)m.box([x+.119+.066*i,y,b-.199],.014,.289,.014,0xb5b7ae)
        for(const d of [-.279,.279])m.box([x+d,y-.284,b+.047],.041,.046,.451,0x72695d)
      }
    }
  }
  if(m){
    const service=0x982740
    m.pipe([x1-.055,5.063,-218.18],[x1-.055,5.063,-217.789],.057,service)
    m.pipe([x1-.055,5.063,-217.789],[x1-.055,5.419,-217.789],.057,service)
    m.pipe([x1-.055,5.419,-217.789],[-980.528,5.419,-217.789],.057,service)
    m.pipe([-980.528,5.419,-217.789],[-980.528,5.419,-218.147],.057,service)
    for(const x of [-977.55,-978.84,-979.7])
      m.pipe([x,5.418,-217.789],[x,5.809,-217.998],.014,0x746258,5)
  }
  // Darkened tiled recess and continuous downpipe at the stairhead.
  if(m){
    for(let i=0;i<4;i++){
      const h=low+3.72*i
      m.quad([x1,h,north],[east,h,north],[east,h+3.72,north],[x1,h+3.72,north],0xb67c79,106)
      m.box([-974.7,h+.046,-226.31],5.26,.43,.115,trim)
    }
    m.pipe([-977.33,2.17,-226.39],[-977.33,17.41,-226.39],.048,0xe0ddd0)
  }
}

// The survey drum and its roof remain a single registered asset. This
// cladding follows its centre, stopping at the junction with the wing.
function drum(w:Site){
  const m=w.lot([-995.51,6,-215],'活动中心弧形红瓷砖墙与绿玻璃长窗')
  if(!m)return
  const p=(t:number,y:number,r=18.74):P=>[-995.51+r*Math.sin(t),y,-200.5-r*Math.cos(t)]
  function band(a:number,b:number,y:number,h:number,r:number,ink:number,kind=106){
    const n=Math.ceil((b-a)*24)
    for(let i=0;i<n;i++){
      const t=mix(a,b,i/n),u=mix(a,b,(i+1)/n)
      m?.quad(p(t,y,r),p(u,y,r),p(u,h,r),p(t,h,r),ink,kind)
    }
  }
  const start=-1.043,end=.815,pink=0xb17a76,tile=0xe1d9ca
  band(start,end,2.06,5.92,18.66,0xab6c6b)
  band(start,end,5.91,6.68,18.93,tile)
  band(start,end,6.675,10.795,18.79,pink)
  band(start,end,10.79,11.52,18.79,tile)
  band(start,end,11.51,12.39,18.79,0x5a7270)
  band(start,end,12.385,12.998,18.94,0xd6d1c4)
  const soffit=(a:number,b:number,r:number,u:number,y:number,ink:number)=>{
    for(let i=0;i<40;i++){
      const t=mix(a,b,i/40),v=mix(a,b,(i+1)/40)
      m.quad(p(t,y,r),p(v,y,r),p(v,y,u),p(t,y,u),ink)
    }
  }
  soffit(start,end,18.0,18.935,5.913,0xb2a99e)
  soffit(start,end,18.72,18.945,12.397,0xa7988b)
  soffit(start,end,18.0,18.94,12.998,0xccc7b9)
  const glass=[0x18463f,0x21534b,0x16433e,0x2b564b]
  for(let i=0;i<3;i++){
    const l=-.464+.179*i,r=l+.155
    band(l-.005,r+.005,2.994,5.344,18.693,0x6d6055,105)
    for(let j=0;j<4;j++){
      const u=mix(l,r,j/4),v=mix(l,r,(j+1)/4)
      band(u,v,3.05,5.267,18.72,glass[(j+i)%glass.length],105)
      band(u,v,4.99,5.25,18.739,0x204843,105)
      band(u,u+.002,3.04,5.303,18.746,0x536f65,105)
    }
    band(l,r,3.006,3.061,18.75,0x9f9990,105)
    m.pipe(p(l-.01,2.365,18.756),p(l-.01,5.914,18.756),.192,0xb16e6e,10)
  }
  for(let i=0;i<5;i++){
    const t=-.366+i*.103,l=t-.021,r=t+.021
    band(l,r,7.614,9.332,18.832,0xe5e0d3,105)
    band(l+.004,r-.004,7.699,9.245,18.851,0x313c3e,105)
    band(l+.006,r-.006,7.739,9.205,18.865,i===2?0x17282a:glass[i%4],105)
    m.beam(p(l,7.625,18.874),p(r,7.625,18.874),.155,.059,0xe5dac5)
    if(i===2){
      m.beam(p(l+.006,7.77,18.867),p(t,7.77,19.025),.039,.059,tile)
      m.beam(p(t,8.473,19.025),p(t,8.473,19.027),.043,1.41,tile)
    }
  }
  // Exposed fire service line below the tiled band and a return down
  // the pier. Pale drainpipes run through the gaps in the white bands.
  for(const t of [-.826,-.49,.068]){
    m.pipe(p(t,2.31,18.885),p(t,13.09,18.885),.215,0xa55958,9,true)
    m.pipe(p(t-.021,2.395,18.985),p(t-.021,12.613,18.985),.062,0xe5e0d4)
    for(const y of [3.65,5.83,8.27,10.8])m.pipe(p(t-.021,y,18.985),p(t-.021,y+.076,18.985),.079,0xbeafa4)
  }
  for(let i=0;i<23;i++){
    const t=mix(-.696,.293,i/23),u=mix(-.696,.293,(i+1)/23)
    m.pipe(p(t,5.54,19.091),p(u,5.54,19.091),.06,0x9a2336)
    if(i%3===0)m.pipe(p(t,5.516,19.08),p(t,5.913,18.93),.015,0x604846,5)
  }
  m.pipe(p(-.49,2.418,19.132),p(-.49,5.54,19.132),.066,0x9b2b40)
  band(-.818,-.734,2.42,4.878,18.73,0x646967,105)
  band(-.813,-.738,2.47,4.474,18.74,0xc2c4b8,105)
  band(-.777,-.774,2.45,4.49,18.756,0x737774,105)
  band(-.809,-.74,4.529,4.84,18.76,0x174440,105)
}

function wing(w:Site){
  const m=w.lot([-950,7,-222],'活动中心北翼首层和连排窗')
  if(!m)return
  const z=-223.178
  const panel=(l:number,r:number,y:number,h:number,d:number,c:number,k=106)=>{
    m.quad([l,y,z-d],[r,y,z-d],[r,h,z-d],[l,h,z-d],c,k)
  }
  const x0=-966.92,x1=-934.01
  panel(x0,x1,1.22,2.4,0,0x97726a)
  // Continue past the deep doorway, without sheeting over the opening.
  for(const [l,r] of [[x0,-954.22],[-950.77,x1]]){
    panel(l,r,2.386,9.652,.003,0xaf706c)
    panel(l,r,5.721,6.303,.028,0xe1d6c9)
    const n=Math.round((r-l)/3.93)
    for(let i=0;i<n;i++){
      const a=mix(l,r,i/n)+.232,b=mix(l,r,(i+1)/n)-.223
      for(let j=0;j<2;j++){
        const y=3.56+3.722*j
        panel(a-.057,b+.057,y-.051,y+1.972,.044,0xd4d7ce,105)
        for(let u=0;u<4;u++){
          const x=mix(a,b,u/4),v=mix(a,b,(u+1)/4)-.046
          panel(x,v,y,y+1.373,.055,[0x244c42,0x2a5046,0x1c443c,0x33594e][(i+j+u)%4],105)
          panel(x,v,y+1.426,y+1.92,.055,0x21473e,105)
        }
        m.box([(a+b)*.5,y-.06,z-.072],b-a+.149,.079,.19,0xb0aaa2)
        if((i+j)%3!==2){
          const x=a+.54
          m.box([x,y-.434,z-.282],.87,.568,.373,0xd6d3c7)
          m.pipe([x+.148,y-.434,z-.472],[x+.148,y-.434,z-.487],.238,0x696c6a,12,true)
          for(let k=-2;k<=2;k++)m.box([x+.148+k*.073,y-.434,z-.492],.014,.361,.012,0x9b9e9b)
          for(const u of [-.311,.311])m.box([x+u,y-.746,z-.282],.042,.057,.475,0x6a6259)
        }
      }
    }
  }
  panel(-954.22,-950.77,5.722,9.652,.003,0xb17570)
  panel(-954.22,-950.77,5.721,6.303,.028,0xe1d6c9)
  panel(-953.87,-951.11,7.248,9.293,.049,0x275149,105)
  for(let i=0;i<=4;i++)m.box([-953.87+i*.69,8.27,z-.068],.052,2.065,.043,0xc5c5b6)
  for(const x of [x0,x1]){
    m.quad([x,1.22,z],[x,9.648,z],[x,9.648,-222.74],[x,1.22,-222.74],0xa9706c,106)
  }
  // Seat the projecting tower's north return in the existing bank.
  for(const x of [-977.30,-972.045]){
    m.quad([x,.765,-226.306],[x,.765,-220.34],[x,2.503,-220.34],[x,2.503,-226.306],0x887468,106)
    m.quad([x,2.494,-226.302],[x,2.494,-225.85],[x,13.72,-225.85],[x,13.72,-226.302],0xb47572,106)
  }
  m.quad([-977.33,1.73,-226.28],[-972.07,1.73,-226.28],[-972.07,2.43,-226.28],[-977.33,2.43,-226.28],0x956764,106)
}

// The first three floors at the eight/nine return are lower than the
// central wing. Use the extents of 614119148 rather than the taller roof.
function eight(w:Site){
  const m=w.lot([-1002,6,-241],'八栋西端山墙和防盗栏')
  eightGallery(w,m,-1032.253,-968.805,8,-240.26)
  const x=-1032.91
  if(!m){
    barrier(w,[x,.746,-253.63],[x,.746,-241.53],10.44)
    return
  }
  const wall=(l:number,r:number,y:number,h:number,d:number,c:number)=>{
    m.quad([x-d,y,l],[x-d,y,r],[x-d,h,r],[x-d,h,l],c,106)
  }
  wall(-253.63,-241.52,.742,11.182,0,0xb6796e)
  for(const z of [-253.63,-242.49])wall(z,z+.969,.742,11.182,.018,0xe4dfd3)
  for(const z of [-253.63,-241.52]){
    m.quad([x,.742,z],[-1032.21,.742,z],[-1032.21,11.182,z],[x,11.182,z],0xd9d6ca,106)
  }
  for(const y of [3.862,6.888,10.038]){
    wall(-253.63,-241.51,y-.397,y+.361,.039,0xe5e0d2)
    wall(-253.63,-241.51,y-.12,y+.095,.048,0x88a197)
    m.box([x-.042,y+.348,-247.57],.08,.052,12.12,0xdcd9c9)
  }
  // Blue circular number plaque visible in the outbound view.
  const z=-247.26,y=5.439
  m.pipe([x-.012,y,z],[x-.09,y,z],.418,0xd9d9c6,24,true)
  m.pipe([x-.091,y,z],[x-.121,y,z],.389,0x185978,24,true)
  for(const [h,r] of [[y+.11,.092],[y-.105,.116]]){
    const arc=(t:number):P=>[x-.137,h+r*Math.sin(t),z+r*Math.cos(t)]
    for(let i=0;i<12;i++)m.pipe(arc(tau*i/12),arc(tau*(i+1)/12),.026,0xe1dfca,5)
  }
}

// F1050–55, F1069 and F1131–37. Each bowed slab crosses three
// 614119148 window intervals, not two. The end wing steps back 1.64 m.
// Keep both door landings clear of the lower, enclosed bays.
function eightGallery(w:Site,m:Lot|undefined,start:number,end:number,count:number,z:number){
  const pitch=(end-start)/count
  const at=(x:number,d:number,y:number):P=>[x,y,z+d]
  let previousEnd=false
  for(let i=0;i<count;i++){
    const a=start+i*pitch
    const front=(t:number,h:number,d=0)=>at(a+t*pitch,.154+.785*t*(1-t)+d,h)
    const low=i<2&&start< -1000?4.334:4.973
    const blind=[.617,.408,.534,.71][i%4]
    const spans=start< -1000
      ? i<2||i>=5?[[0,1]]:i===4?[[.563,1]]:[]
      : i===1?[[0,.65]]:i===2?[[.354,1]]:i===3?[[0,1/3]]:[[0,1]]
    for(const [l,r] of spans){
      // The deeper collision wall is the original masonry. Only
      // close off the cantilever itself, above the walking surface.
      const n=Math.ceil((r-l)*12)
      for(let j=0;j<n;j++){
        const u=mix(l,r,j/n),v=mix(l,r,(j+1)/n)
        const p=front(u,low),q=front(v,low)
        if(!m){barrier(w,p,q,6.742-low);continue}
        const flat=(t:number)=>at(a+t*pitch,-1.36,low)
        m.quad(flat(u),flat(v),q,p,0x857e73,106)
        const band=(h:number,k:number,c:number,d=0)=>
          m.quad(front(u,h,d),front(v,h,d),front(v,k,d),front(u,k,d),c,106)
        band(low,low+.104,0xb1a69a)
        band(low+.104,low+.241,0xe6ded3)
        band(low+.241,low+.359,0x899e96)
        band(low+.359,low+.52,0xece4d6)
        band(low+.52,low+.78,0x975c50,-.137)
        band(6.478-blind*.5,6.52,0xc3ac77,.032)
        m.beam(front(u,6.478-blind*.5,.042),front(v,6.478-blind*.5,.042),.028,.037,0x817350)
        for(const h of [low+.608,5.932])m.beam(front(u,h,.027),front(v,h,.027),.027,.029,0x656965)
        for(let k=0;k<5;k++){
          const t=mix(u,v,(k+.5)/5)
          m.box(front(t,(low+.52+6.51)/2,.015),.015,6.51-low-.52,.014,0x666a65)
        }
      }
      for(const t of [l,r]){
        if(t===0&&previousEnd)continue
        const p=front(t,low),q=at(p[0],-1.36,low)
        if(!m){barrier(w,p,q,6.742-low);continue}
        m.quad(p,q,up(q,.52),up(p,.52),0xded6cc,106)
        m.box(front(t,(low+6.742)/2,-.07),.137,6.742-low,.161,0xe2dfd2)
        for(let j=1;j<10;j++)m.box(at(p[0],mix(-1.36,.14,j/10),(low+.52+6.53)/2),.014,6.53-low-.52,.015,0x61655e)
      }
    }
    previousEnd=spans.some(([,r])=>r===1)
    if(!m)continue
    for(let j=0;j<12;j++){
      const l=j/12,r=(j+1)/12
      const band=(h:number,k:number,c:number,d=0)=>
        m.quad(front(l,h,d),front(r,h,d),front(r,k,d),front(l,k,d),c,106)
      band(6.449,6.605,0xdad3c8)
      band(6.605,6.777,0x899f94)
      band(6.777,7.095,0xe8e2d6)
      band(9.86-blind,9.86,0xd2bb86,.028)
      m.beam(front(l,9.86-blind,.039),front(r,9.86-blind,.039),.033,.032,0x8e805e)
      for(const h of [7.873,8.372])m.beam(front(l,h,.028),front(r,h,.028),.029,.028,0x77786c)
      for(let k=0;k<5;k++){
        const t=(j+(k+.5)/5)/12
        const bottom=front(t,7.096,.015),top=front(t,9.853-blind,.015)
        m.quad([bottom[0]-.016,bottom[1],bottom[2]],bottom,top,[top[0]-.016,top[1],top[2]],0x646963)
      }
    }
    m.box(front(0,8.421,-.083),.239,3.124,.217,0xeae5da)
    for(const y of [7.65,8.409])condenser(m,at,a+.296,y,.172)
    if(i%3!==0)drying(m,at,a+pitch*.61,6.957,3.132,()=>.158)
  }
}

// F1054–58, F1148–52. The yellow hire bikes stand in two short
// groups on the brick apron, clear of the concrete strip and its spur.
function hallBikes(w:Site,m:Lot|undefined){
  const bays=[
    [-1019.66,-1,.18],[-1016.64,-1,-.21],[-1014.23,-1,.09],
    [-1017.71,1,-.08],[-1015.88,1,.12],[-1014.18,1,-.16],[-1012.88,1,.18],
    [-1009.18,1,-.17],[-1006.83,1,.14]
  ]
  for(const [x,side,angle] of bays){
    const z=edge(x,side)-side*1.035,dx=Math.sin(angle),dz=side*Math.cos(angle)
    const at=(u:number,v:number,h:number):P=>{
      const a=x+dz*u+dx*v,b=z-dx*u+dz*v
      return [a,streetLevel(a,b)+.004+h,b]
    }
    if(!m){
      const corners=[at(-.238,-.69,0),at(.238,-.69,0),at(.238,.69,0),at(-.238,.69,0)]
      for(let j=0;j<4;j++)barrier(w,up(corners[j],-.12),up(corners[(j+1)%4],-.12),1.098)
      continue
    }
    const dark=0x323432
    for(const v of [-.502,.502]){
      m.pipe(at(-.045,v,.219),at(.045,v,.219),.219,dark,12,true)
      for(const k of [-1,1]){
        m.pipe(at(k*.044,v,.219),at(k*.052,v,.219),.147,0x99998e,10,true)
        m.pipe(at(k*.052,v,.219),at(k*.067,v,.219),.083,0x565956,8,true)
      }
    }
    m.beam(at(0,-.502,.219),at(0,-.305,1.014),.058,.06,dark)
    m.beam(at(0,.502,.219),at(0,.073,.372),.058,.082,dark)
    m.beam(at(-.316,-.303,1.014),at(.316,-.303,1.014),.051,.048,dark)
    scooter(m,at,x< -1010?0xe2ae32:0x565b59,true,false)
  }
}

// F1046–47 expose the short end. In F1155–61 the long row of
// sliding panes continues west to the white equipment post.
function westKiosk(w:Site,m:Lot|undefined){
  const length=Math.hypot(7.03,.85),depth=3.126,dx=7.03/length,dz=.85/length
  const p=(u:number,v:number,h:number):P=>[-1037.58-dx*u-dz*v,h,-233.18-dz*u+dx*v]
  const ring=(h:number,e=0)=>[p(-e,-e,h),p(length+e,-e,h),p(length+e,depth+e,h),p(-e,depth+e,h)]
  const foot=ring(0,.031),low=Math.min(...foot.map(([x,,z])=>w.s.height(x,z)),.78)-.318
  const base=ring(low,.031),pole=p(length+.668,-.754,0)
  const [x,,z]=pole,y=w.s.height(x,z)
  if(!m){
    for(let i=0;i<4;i++)barrier(w,base[i],base[(i+1)%4],4.82-low)
    footprint(w,x,z,.128,.128,y-.18,4.906)
    return
  }
  m.solid(base,1.789-low,0x605e55)
  m.solid(ring(1.766),2.927,0xb9b7af)
  m.solid(ring(4.681,.174),.129,0x717168)
  m.solid(ring(4.807,.194),.051,0xcac5b7)
  for(const [i,a] of foot.entries()){
    const b=foot[(i+1)%4],l=Math.hypot(b[0]-a[0],b[2]-a[2])
    const ux=(b[0]-a[0])/l,uz=(b[2]-a[2])/l
    const q=(t:number,h:number,d=.018):P=>[a[0]+t*ux-d*uz,h,a[2]+t*uz+d*ux]
    const panel=(t:number,k:number,h:number,H:number,d:number,ink:number)=>
      m.quad(q(t,h,d),q(k,h,d),q(k,H,d),q(t,H,d),ink)
    const count=i%2?4:7
    m.beam(q(.011,1.795),q(l-.011,1.795),.045,.067,0x969385)
    m.beam(q(.012,3.079),q(l-.012,3.079),.076,.088,0xa29f95)
    m.beam(q(.012,4.558),q(l-.012,4.558),.079,.093,0x8f8b7e)
    for(let j=0;j<count;j++){
      const u=l*j/count,v=l*(j+1)/count
      panel(u+.036,v-.036,1.858,3.019,.012,j%2?0xc8c6be:0xc0bdb4)
      panel(u+.031,v-.031,3.114,4.517,.013,0x6a6b65)
      const ink=(i===3?[0xdeddd6,0xd0d1cc,0xd8d6cc,0xcaccbf]:
        [0x7e8579,0x93998f,0xa6aaa1,0x878d80])[(j+i)%4]
      panel(u+.059,v-.064,3.159,4.47,.022,ink)
      m.beam(q(u-.026,3.226,.03),q(u+.026,3.226,.03),.055,2.915,0x807c71)
      panel(u+.058,u+.078,3.169,4.467,.031,0xb8b9ac)
      panel(v-.114,v-.083,3.231,3.369,.033,0x545950)
    }
  }
  // Keep the post and shallow box on the same grass verge, outside
  // the return to the east-west roadway.
  m.pipe([x,y-.147,z],[x,4.889,z],.057,0xdedfd6,8,true)
  m.box([x+.098,3.719,z],.243,.534,.352,0xd0d3c8)
  m.box([x+.219,3.726,z],.028,.492,.318,0xe4e4dd)
  for(let j=0;j<5;j++)m.box([x+.236,3.568+.026*j,z+.047],.013,.009,.113,0x737770)
}

// The cabinet and kiosk stand on opposite sides of the western throat.
function services(w:Site){
  const {s}=w,m=w.lot([-1034,2,-234],'八栋前配电箱、岗亭和格栅井')
  hallBikes(w,m)
  // The lid corners track a 1.47 m span in frames 1035–1044.
  // Keep the stone base clear of the separate walk behind the cabinet.
  const x=-1035.55,z=-238.9,y=s.height(x,z)+.489
  westKiosk(w,m)
  if(!m){
    footprint(w,x,z,1.029,1.506,y-.942,y+1.84)
    return
  }
  m.box([x,y-.471,z],1.029,.942,1.506,0x929185)
  m.box([x,y-.04,z],1.046,.08,1.516,0xb1b1a7)
  m.box([x,y+.892,z],.943,1.784,1.412,0xaeb5ae)
  m.box([x,y+1.81,z],1.015,.06,1.49,0x939e99)
  for(const side of [-1,1]){
    for(const t of [-1,1]){
      const a=x+t*.484,b=z+side*.344
      m.box([a,y+1.088,b],.029,1.338,.666,0xc0c5bf)
      m.box([a,y+.208,b],.036,.328,.662,0xb4bbb5)
      m.box([a+t*.022,y+1.015,z+side*.102],.04,.156,.033,0x4d5350)
      for(const f of [-1,1])for(let j=0;j<6;j++)
        m.box([a+t*.026,y+.118+j*.037,b+f*.168],.018,.016,.158,0x697571)
    }
  }
  const cx=-1026.4,cz=axis(cx)+.14,cy=ground(s,cx,cz)[1]
  const cover=(r:number,b:number,c:number)=>{
    const p=(t:number):P=>up(ground(s,cx+r*Math.cos(t),cz+r*Math.sin(t)),b)
    for(let i=0;i<24;i++)m.tri([cx,cy+b,cz],p((i+1)*tau/24),p(i*tau/24),c)
  }
  cover(.418,.003,0x676962);cover(.378,.005,0x85847b);cover(.312,.007,0x595f5b)
  for(let j=-3;j<=3;j++){
    const d=.075*j,r=Math.sqrt(.284**2-d*d)
    m.beam(up(ground(s,cx+d,cz-r),.009),up(ground(s,cx+d,cz+r),.009),.021,.004,0x777a72)
  }
  for(const a of [-1021.23,-1003.08]){
    const b=a< -1010?edge(a,-1)+.445:edge(a,1)-.373
    const p=(k:number,t:number):P=>up(ground(s,a+k,b+t),.005)
    m.quad(p(-.21,-.302),p(-.21,.302),p(.21,.302),p(.21,-.302),0x383d3a)
    for(let i=-4;i<=4;i++)m.beam(p(-.2,i*.065),p(.2,i*.065),.029,.009,0x797971)
  }
}

type Write=(m:Lot,text:string,at:(u:number,v:number)=>P,ink:number,vertical?:boolean)=>void
function wayfinding(w:Site,write?:Write){
  const {s}=w,m=w.lot([-1009,2,-229],'单车停车场和职业认知与招聘服务平台指引')
  const ivory=0xf3f2e5,green=0x29775e
  // f1142–46: the two tilted signs flank the entrance, not the far
  // end of the bicycle bays. Keep the third post by the west planter.
  for(const [x,z,lean] of [[-1021,edge(-1021,-1)-.37,0],[-1005.35,-231.82,.14],[-1003.82,-227.57,.04]]){
    const y=soil(s,x,z)
    const at=(d:number,v:number,u:number):P=>[x+d,y+v,z-u-lean*v]
    const panel=(width:number,depth:number,bottom:number,top:number)=>{
      const ring=(v:number)=>[at(-width,v,-depth),at(width,v,-depth),at(width,v,depth),at(-width,v,depth)]
      const a=ring(bottom),b=ring(top)
      for(let j=0;j<4;j++){
        const k=(j+1)%4
        if(m)m.quad(a[j],a[k],b[k],b[j],0x858782)
        else quad(w.walls,a[j],a[k],b[k],b[j])
      }
      m?.quad(b[0],b[1],b[2],b[3],0xa6a8a4)
      m?.quad(a[3],a[2],a[1],a[0],0x646862)
    }
    panel(.0355,.2735,1.3835,2.2025)
    if(!m){panel(.034,.034,-.169,1.3835);continue}
    m.pipe(at(0,-.169,0),at(0,1.86,0),.034,0xb5b7af)
    for(const sign of [-1,1]){
      const p=(u:number,v:number,d=.059):P=>at(sign*d,v,sign*u)
      m.quad(p(-.236,1.43,.041),p(.236,1.43,.041),p(.236,2.158,.041),p(-.236,2.158,.041),ivory,105)
      m.quad(p(-.222,1.447,.046),p(.222,1.447,.046),p(.222,2.139,.046),p(-.222,2.139,.046),0x165980,105)
      write?.(m,'P',(u,v)=>p(-.055+u*.419,2.129-v*.487),ivory)
      write?.(m,'单车停车场',(u,v)=>p((u-2)*.082,1.574-v*.096),ivory)
      for(const c of [.009,.138]){
        const point=(t:number)=>p(c+.035*Math.cos(t),1.701+.035*Math.sin(t))
        for(let i=0;i<8;i++)m.pipe(point(i*tau/8),point((i+1)*tau/8),.004,ivory,4)
      }
      for(const [a,b,c,d] of [[.009,1.701,.052,1.781],[.052,1.781,.116,1.781],[.116,1.781,.138,1.701],[.052,1.781,.08,1.697],[.08,1.697,.116,1.781]])
        m.pipe(p(a,b),p(c,d),.004,ivory,4)
    }
  }
  const x=-996.55,z=-233.88,y=s.height(x,z)
  if(!m){footprint(w,x,z,.168,.76,y-.25,y+2.927);return}
  // The noticeboard is beside the pointer. Only the legible destination
  // and university name are transcribed; no invented notice copy.
  const p=(u:number,h:number,d=.133):P=>[x+d,y+h,z-u]
  m.box(p(0,1.283,0),.156,2.772,.78,0xbeb9a7)
  const crown=(t:number):P=>p(t,2.687+.275*Math.sqrt(sat((t+.39)/.78)),.083)
  for(let i=0;i<8;i++){
    const a=-.39+i*.0975,b=a+.0975
    m.quad(p(a,2.655,.083),p(b,2.655,.083),crown(b),crown(a),0xd3cdb9)
  }
  m.quad(p(-.312,.197),p(.428,.173),p(.428,2.563),p(-.312,2.247),green,105)
  write?.(m,'职业认知与招聘服务平台',(u,v)=>p(.186+u*.212,2.244-v*.155,.15),ivory,true)
  write?.(m,'华南农业大学',(u,v)=>p(-.081+u*.153,2.107-v*.211,.15),ivory,true)
  m.tri(p(-.051,.354,.151),p(.105,.426,.151),p(-.051,.49,.151),ivory)
  m.box(p(1.186,1.563,.044),.087,1.639,1.06,green)
  m.box(p(1.186,1.488,.094),.015,1.365,.953,ivory)
  for(const a of [.68,1.693])m.box(p(a,.444,.037),.06,1.446,.064,green)
  for(let i=0;i<6;i++)m.box(p(1.166,1.986-i*.135,.116),.006,.011,.716+.06*m.rand(),0xc1c2b4)
  m.box([-998.8,6.35,-239.668],4.19,1.02,.168,0x286e59)
  write?.(m,'职业认知与招聘服务平台',(u,v)=>[-998.8+(u-5)*.343,6.384-.396*v,-239.568],ivory)
  write?.(m,'华南农业大学',(u,v)=>[-999.46+(u-2.5)*.238,6.723-.241*v,-239.568],0xe0ce93)
}

function borders(w:Site){
  const {s}=w,m=w.lot([-998,2,-228],'活动中心弧墙前的修剪灌木和路灯')
  // F1133–36. The thin white pole passes between the two trunks.
  const poles=[[-1024.43,edge(-1024.43,1)+.713],[-1016.9,edge(-1016.9,-1)-.785],[-973.2,-232.93]]
  for(const [x,z] of poles){
    const y=s.height(x,z),sign=z>axis(x)?-1:1
    if(!m){footprint(w,x,z,.132,.132,y-.2,y+5.32);continue}
    m.pipe([x,y-.12,z],[x,y+.888,z],.103,0xe1ded2)
    m.pipe([x,y+.836,z],[x,y+5.427,z],.058,0xe8e7de)
    m.pipe([x,y+5.252,z],[x,y+5.453,z+sign*1.274],.041,0xdeddce)
    m.box([x,y+5.432,z+1.389*sign],.149,.061,.473,0xacaea9)
    m.box([x,y+5.392,z+1.382*sign],.12,.022,.361,0xf0eee2)
  }
  if(!m)return
  // The actual pruned shrubs are low and isolated. Keep the sightline
  // across the central lawn and all mapped tree and trunk identities.
  for(const [x,z,r,h] of [
    [-1020.68,-226.8,.72,1.16],[-1018.48,-225.09,.92,1.3],
    [-1016.73,-224.51,1.16,1.68],[-1007.48,-222.87,.64,1.09],
    [-1006.64,-222.33,.54,.79],[-994.07,-222.34,.61,.95],
    [-992.64,-224.05,.83,1.39],[-1004.11,-233.15,.71,1.42],
    [-989.71,-233.91,.62,1.24],[-959.11,-234.05,.92,1.48],
    [-1022.7,-229.69,.77,1.18],[-1006.23,-223.87,.47,.76],
    [-955.801,-229.026,.588,1.542],[-949.24,-229.75,.63,1.396],
    [-942.76,-237.88,.686,1.286]
  ]){
    const y=soil(s,x,z)
    const off=(t:number,d:number,k:number):P=>[x+r*d*Math.cos(t),y+k*h,z+.94*r*d*Math.sin(t)]
    for(let j=0;j<5;j++){
      const root=off(1.257*j,.065,-.07),fork=off(1.257*j+.18,.242,.344)
      m.pipe(root,fork,.024,0x796b55,5)
      m.pipe(fork,off(1.257*j,.485,.586),.018,0x6e5e4a,5)
    }
    // Keep adjacent tips distinct when the 22-point rings are packed
    // onto the 2 mm vertex grid, including the smallest trimmed bush.
    const rings=[[.032,.321],[.699,.384],[.938,.491],[1,.616],[.946,.827],[.803,.942],[.542,.986],[.032,1.004]]
    const pts=rings.map(([d,k],j)=>Array.from({length:22},(_,i)=>
      off((i+.16*m.rand()+.31*(j%2))*tau/22,d*(.971+.055*m.rand()),k+.026*m.rand())))
    for(let j=1;j<rings.length;j++)for(let i=0;i<22;i++){
      const u=(i+1)%22
      m.quad(pts[j-1][i],pts[j-1][u],pts[j][u],pts[j][i],
        [0,0x445732,0x50643a,0x546b3b,0x607642,0x6b8146,0x788d50,0x809456][j],93)
    }
  }
}

// Pick the low path through the undercroft, never a landing above it.
export function pavement(s:SurfaceData,x:number,z:number){
  if(x< -1047.51||x> -886.9||z< -257||z> -216||x> -914.03&&z> -231.28)return
  const base=s.height(x,z)
  const hits=s.levels(x,z)
  for(let i=hits.length-1;i>=0;i--){
    const q=hits[i]
    if(q.id.startsWith('surface.hs2-hall-deck')&&q.y>base&&q.y<base+.43)return q.y
  }
}

// Keep the authored floors and main access spurs. The plinth beneath
// the western balconies is exposed below the cabinet in the outbound view.
// The existing two-metre terrain grid tapers back under the foundations.
export function grade(x:number,z:number,old:number){
  // f0579–0585. The six stone centres sit at 1.61–1.64 m across
  // the south forecourt. Lower the supporting grid and its pavers
  // together, running out before the kerb, service lane and colonnade.
  if(x> -980&&x< -962&&z> -187&&z< -169){
    const across=smooth((x+980)/8)*smooth((-962-x)/2.26)
    const along=smooth((-169-z)/5.71)*smooth((z+187)/8.18)
    return old-(.246-.0087*(x+968))*across*along
  }
  if(x> -942.02&&x< -928.05&&z> -248&&z< -237.7){
    // F1116–22. The approach to the lower barred windows falls away
    // from the lane. The original hill rose again halfway to the sill.
    // Preserve the door flight to the west and the walk on the south.
    const face=smooth((x+942)/3.76)*smooth((-928-x)/4.48)*smooth((z+248)/4)
    const apron=face*smooth((-237.7-z)/4)
    const shelf=mix(1.978,streetLevel(x,edge(x,-1))-.079,smooth((z+242)/4.3))
    old=mix(old,Math.min(old,1.978),apron)
    old=mix(old,Math.min(old,shelf),face*smooth((-237.7-z)/.3))
  }
  if(x> -906&&x< -885&&z> -240&&z< -225){
    const bank=smooth((x+904.7)/4.1)*smooth((-885-x)/5)*smooth((z+240)/5)*smooth((-225-z)/4.37)
    old=mix(old,Math.min(old,.243),bank)
  }
  old+=crossingLift(x,z)
  // Limit the cut to the paved width. The adjacent beds, the lower
  // landing, the steps and the foundations keep their separate datums.
  if(x>=-952&&x<=-948&&z>=-240&&z<=-236)return Math.min(old,entryY(entrances[1],x,z)-.089)
  if(x>=-1000&&x<=-998&&z>=-238&&z<=-234)return Math.min(old,entryY(entrances[0],x,z)-.093)
  if(x>=-986&&x<=-980&&z===-222)old=Math.min(old,apronRamp(x,z)-.078)
  if(x>=-1004&&x<=-918&&z> -240&&z< -223){
    const d=Math.abs(z-axis(x))
    // The old hill crossed both ends of the low apron at the
    // projecting stair and the diagonal path towards the second door.
    const apron=smooth((x+990)/4)*smooth((-977-x)/3)
    const turn=smooth((x+974)/4)*smooth((-960-x)/3)
    const shoulder=z>axis(x)?1.18*apron+.66*turn:0
    const w=smooth((x+1004)/4)*smooth((-916-x)/2.8)*smooth((4.96+shoulder-d)/2)
    if(w>0)old=mix(old,streetLevel(x,z)-.113,w)
  }
  // Take the old hill down with the cabinet run. The brick court is
  // wider on the hall side. Fade the cut behind each planter and along
  // the short spur so the grass and the approach meet the new paving.
  if(x> -1046&&x< -994&&z> -242&&z< -212){
    const right=edge(x,1)
    const spur=smooth((x+1021.5)/7)*smooth((-1002-x)/5)
    const across=Math.min(smooth((right+8.5+2.3*spur-z)/(7+4.2*spur)),smooth((z-edge(x,-1)+4.8)/3))
    const w=smooth((x+1046)/3.5)*smooth((-994-x)/7)*across
    old=mix(old,Math.min(old,streetLevel(x,Math.min(right,z))-.113),w)
    if(z===-238&&x>=-1034&&x<=-1030)old=Math.min(old,frontageLevel(x,z)-.084)
  }
  if(z===-234&&x>=-1018&&x<=-1012)
    return Math.min(old,streetLevel(x,z)-.064)
  if(z===-236&&x>=-1022&&x<=-1016)
    return Math.min(old,streetLevel(x,edge(x,-1))+.059)
  if(x<=-1045||x>=-1001||z<=-259||z>=-236)return old
  const end=smooth((x+1044)/6)*smooth((-1030-x)/2)*smooth((z+259)/5)*smooth((-237-z)/4)
  const side=smooth((x+1036)/4)*smooth((-1005-x)/10)*smooth((z+245)/3)*smooth((-236-z)/2)
  const low=Math.min(1.235+.029*(x+1034),frontageLevel(x,frontageZ(x))-.046)
  const apron=mix(old,Math.min(old,low),Math.max(end,side))
  if(x===-1002&&z===-242)return Math.min(apron,3.354)
  if(x>=-1044&&x<=-1042&&z>=-244&&z<=-242)
    return Math.min(apron,frontageLevel(x,z)-.058)
  if(x>=-1042&&x<=-1004&&z>=-242&&z<=-240)
    return frontageLevel(x,z)-.095
  return apron
}

// The tiled strip passes behind the cabinet at f1043. Continue it along
// the old plinth, leaving the original front steps and door clear.
function footEight(w:Site){
  const m=w.lot([-1024,2,-241],'八栋西侧人行道和楼前低坪')
  const point=(x:number,t:number):P=>{
    const z=frontageZ(x)+(t-.5)*1.78
    const y=frontageLevel(x,z)
    const blend=smooth((x+1046.5)/1.5)*smooth((-1001.5-x)/1.94)
    const bed=w.s.height(x,z)
    const toe=.004+.024*smooth((-1001.5-x)/1.02)
    return [x,x> -1004?Math.max(bed+toe,mix(bed,y,blend)):mix(bed,y,blend),z]
  }
  for(let x=-1046.5;x< -1001.5;x+=.5){
    const n=x>=-1002?6:x>=-1003?3:1
    for(let i=0;i<n;i++)for(let j=0;j<3*n;j++){
      const l=j/(3*n),r=(j+1)/(3*n),a=x+.5*i/n,b=x+.5*(i+1)/n
      deck(m,w,point(a,l),point(a,r),point(b,r),point(b,l),x< -1033?0xb3ad9f:0xc0a89a,89)
    }
    for(const t of [0,1]){
      const a=point(x,t),b=point(x+.5,t)
      m?.quad(a,b,up(b,-.38),up(a,-.38),0xa59b87)
      if(x< -1033||t===1){
        m?.beam(a,b,.094,.049,0xb4aea0)
        if(t===1&&x>=-1030&&x<=-1023){
          const p=up(a,.012),q=up(b,.012)
          m?.beam(p,q,.074,.013,0x5f5e50)
          m?.beam([p[0],p[1],p[2]-.018],[q[0],q[1],q[2]-.018],.009,.017,0x959380)
        }
      }
    }
  }
  // Refinish the exposed earth against the gable. These corners are on
  // the terrain itself, with no change to the sloping collision surface.
  if(m)for(let x=-1044;x< -1032.5;x+=.5){
    const turf=(x:number,j:number):P=>{
      const z=mix(-259.2,point(x,0)[2],j/18)
      return [x,w.s.height(x,z)+.013,z]
    }
    for(let j=0;j<18;j++){
      m.quad(turf(x,j),turf(x,j+1),turf(x+.5,j+1),turf(x+.5,j),0x91a85f,4)
    }
  }
  // The short descent bears on the upper kerb and the lower walk.
  const step=(x:number,t:number):P=>{
    const low=point(x,1),z=edge(x,-1)-.155,high=ground(w.s,x,z+.155)[1]+.133
    const y=t<.11?high-(.133-stairLip)*(1-t/.11):mix(high,low[1],sat((t-.18)/.4))
    return [x,y,mix(z,low[2],t)]
  }
  const left=-1032.5,right=-1031
  for(let j=0;j<2;j++){
    const a=mix(left,right,j/2),b=mix(left,right,(j+1)/2)
    for(const [u,v] of [[0,.11],[.11,.18],[.18,.58],[.58,1]]){
      const l=step(a,u),r=step(b,u),q=step(b,v),p=step(a,v)
      if(!m||u!==.18)deck(m,w,l,r,q,p,0xc5bcae,88)
      else for(let i=0;i<3;i++){
        const f=.18+.4*i/3,g=.18+.4*(i+1)/3
        const c=step(a,f),d=step(b,f),e=step(b,g),h=step(a,g)
        const l:P=[a,h[1],c[2]],r:P=[b,e[1],d[2]]
        m.quad(c,d,r,l,0x9e9789)
        m.quad(l,r,e,h,0xc1baad,88)
      }
      m?.quad(l,p,up(p,-.42),up(l,-.42),0x9d9587)
      m?.quad(r,q,up(q,-.42),up(r,-.42),0x9d9587)
    }
  }
  const front=-241.493
  if(!m){
    barrier(w,[-1032.91,.73,front],[-1008.85,.73,front],3.26)
    return
  }
  const strip=(x:number,r:number,y:number,h:number,d:number,ink:number,k=106)=>{
    const z=front+d
    m.quad([x,y,z],[r,y,z],[r,h,z],[x,h,z],ink,k)
  }
  strip(-1032.91,-1008.85,.73,3.976,0,0xab7266)
  strip(-1032.91,-1008.85,3.754,4.118,.016,0xe4dfd0)
  strip(-1032.91,-1008.85,3.862,3.981,.032,0x8b9e91)
  // Ground-level grilles sit in the existing bay rhythm.
  for(let i=0;i<4;i++){
    const a=-1032.25+5.28*i
    strip(a-.23,a+.22,1.18,3.969,.022,0xddd8c9)
    for(const t of [1.32,3.824]){
      const x=a+t,z=front+.077
      strip(x-.724,x+.724,2.317,3.69,.036,0xdccdb8,105)
      strip(x-.67,x+.67,2.369,3.643,.044,0x424e48,105)
      for(let j=-5;j<=5;j++)strip(x+j*.124-.009,x+j*.124+.009,2.354,3.66,.064,0xabae9d,105)
      for(const y of [2.65,3.152])m.box([x,y,z],1.387,.028,.036,0xacab9f)
      m.box([x,2.297,z],1.483,.051,.158,0xc1b9a4)
    }
  }
}

// The low-detail earth fan extends from *under* the building, past the
// plinth and over the footway. Lower only the old apron and its common
// grass seam, before the regular terrain delta is applied. The walls,
// opening, original entry steps and the first occupied floor stay fixed.
export function drape(s:SurfaceData,p:Int16Array,ink:Uint8Array,ox:number,oy:number,oz:number,q:number,band:number){
  // The old terracotta strip shares its grid with the lane and the
  // bicycle spur. Unlike grass, this material skips the generic ground
  // shift. Move both copies of each shared vertex with the cut below.
  const west=s.west
  if(west&&band<=1&&ox> -1080&&ox< -960&&oz> -276&&oz< -180){
    pavingFaces(p,ink,ox,oz,q,(_x,_z,source,first)=>{
      if(source!=='trail')return undefined
      for(let k=first;k<first+9;k+=3){
        const x=ox+p[k]*q,z=oz+p[k+2]*q
        if(x<=-1046||x>=-966.53||z<=-245||z>=-212)continue
        if(x>=-994&&Math.abs(z-axis(x,registered))>2.52)continue
        // The coarse spur triangles span the grade break. Recess only
        // the end below the brick court and leave the exposed end flush.
        const recess=bay(x)&&z>=edge(x,-1)&&z<=edge(x,1)?.035:0
        const to=p[k+1]+Math.round((west.delta(x,z)-recess)/q)
        if(to>=-32768&&to<p[k+1]&&Math.abs(oy+to*q-s.height(x,z))<.09)p[k+1]=to
      }
      return undefined
    })
  }
  // The single uncovered corner between 100, 167 and 168 retained
  // an old apron roughly 93 mm below the installed soil and paving.
  if(band<=1&&ox> -1115&&ox< -980&&oz> -308&&oz< -175){
    for(let i=0,j=0;i<p.length;i+=3,j+=4){
      if(ink[j]!==121&&ink[j]!==181)continue
      const x=ox+p[i]*q,z=oz+p[i+2]*q
      if(x< -1051.5||x> -1045.6||z< -245.76||z> -238.84)continue
      const y=s.height(x,z),diff=y-oy-p[i+1]*q
      if(diff>.07&&diff<.127)p[i+1]=Math.round((y+.002-oy)/q)
    }
  }
  // The school road is unmarked on this stretch. Leave the white
  // shoulder lines, the crossing and the east branch untouched.
  if(band<=2&&ox> -932&&ox< -896&&oz> -269&&oz< -216){
    for(let i=0,j=0;i<p.length;i+=9,j+=12){
      if(ink[j]!==226||ink[j+1]!==223||ink[j+2]!==169)continue
      const x=ox+q*(p[i]+p[i+3]+p[i+6])/3,z=oz+q*(p[i+2]+p[i+5]+p[i+8])/3
      if(z> -254&&z< -227&&Math.abs(x+910.54-.05589*(z+218.25))<.15)
        for(let k=i+1;k<i+9;k+=3)p[k]-=Math.round(.23/q)
    }
  }
  if(band<=1&&ox> -983&&ox< -876&&oz> -266&&oz< -188){
    // The old terracotta path is also present as a coarse ground
    // patch under the GLB. Return those faces to the adjoining lawn.
    const lawn=(x:number,z:number)=>x>=-966.53&&x<=-914&&Math.abs(z-axis(x,registered))<=2.52
    pavingFaces(p,ink,ox,oz,q,(x,z,source,first)=>{
      if(source!=='trail')return
      const grass=lawn(x,z)
      // WestGrade moves grass but not terracotta. Keep the original
      // per-vertex grade at the shared rim when a triangle straddles it.
      if(s.west)for(let k=first;k<first+9;k+=3){
        const a=ox+p[k]*q,b=oz+p[k+2]*q
        if(lawn(a,b)===grass)continue
        const step=Math.round(s.west.delta(a,b)/q)
        const y=p[k+1]+(grass?-step:step)
        if(y>=-32768&&y<=32767&&Math.abs(oy+(grass?p[k+1]:y)*q-s.height(a,b))<.95)p[k+1]=y
      }
      if(grass)return [153,183,97,4]
    })
  }
  if(band!==0||ox< -1042||ox> -982||oz< -249||oz> -211)return
  for(let i=0,j=0;i<p.length;i+=3,j+=4){
    // The fitted campus palette tags the same apron with codes 100–102
    // before this pass. Identify its source colour in both representations.
    const apron=ink[j]===174&&ink[j+1]===170&&ink[j+2]===153
    const grass=ink[j]===153&&ink[j+1]===183&&ink[j+2]===97
    if(!apron&&!grass)continue
    const x=ox+p[i]*q,z=oz+p[i+2]*q
    if(x< -1035||x> -1003||z< -245.8||z> -239.86)continue
    const y=s.height(x,-240.5)-.129-(z< -242?0:s.west?.delta(x,z)??0)
    p[i+1]=Math.min(p[i+1],Math.round((y-oy)/q))
  }
}

// Two white stems can be identified on the strip between the main
// walk and the aggregate path in both directions (f1086, f1122).
// Only the palms above the tiled lintel use the taller silhouette.
const forkStems=[
  [-959.55,-228.36,3.64,8.16,0,1.11],
  [-953.75,-227.58,3.78,9.029,0,1.09],
  [-934.96,-228.89,2.07,13.16,5,1.03],
  [-932.26,-224.39,2.24,14.22,5,.96]
]
export function crowns(s:SurfaceData,trees:{p:P;radius:number;h:number;code:number;white:number}[]){
  for(const [x,z,radius,h,code,white]of forkStems)
    trees.push({p:[x,(pavement(s,x,z)??s.height(x,z))-.088,z],radius,h,code,white})
}

// Reuse the surveyed stems in the return pair, and on both sides of
// the approach to the red shelter. White collars are visible in both
// directions. Keep the dense tree mass beyond the crossing off the lane.
const stems=[
  // F1069 and F1133–37. Refit the two existing trunks on the grass
  // between the gallery and the lane, not on the door approaches.
  [12256,-966.3,-235.4,-968.97,-235.37,4.12,11.82,0,1.17],
  [4659,-974.1,-235.1,-975.17,-234.42,3.41,11.41,1,1.09],
  [541,-989.51,-236.88,-989.51,-236.88,3.63,8.21,0,1.17],
  [4601,-996.7,-235.85,-996.7,-235.85,4.69,10.94,0,1.16],
  [601,-944.7,-231.4,-944.7,-229.14,5.76,12.57,1,1.07],
  [677,-918.6,-238,-916.071,-239.851,4.04,9.53,0,1.06],
  [8730,-918.1,-229.3,-915.924,-234.423,4.61,11.28,0,1.12],
  [8733,-932.2,-234,-932.84,-238.41,6.36,12.01,1,1.17],
  [8735,-906,-247,-898.277,-255.3,6.84,14.86,1,.94],
  [8736,-894.8,-242.1,-894.812,-242.882,8.32,15.48,1,1.08],
  [12378,-886.1,-241.9,-889.12,-240.16,7.18,14.79,1,1.02],
  [8794,-886.4,-233.3,-886.46,-237.335,5.08,11.84,0,1.07],
  [676,-894,-230.5,-891.56,-228.36,2.48,5.31,5,.77],
  [12312,-904.7,-238.8,-900.181,-257.06,4.72,10.84,0,.98]
]
export function tree(x:number,z:number):[number,number,number,number,number]|undefined{
  if(x< -997||x> -885||z< -255||z> -223)return
  for(const [,a,b,u,v,r,h,t]of stems)
    if(Math.abs(x-a)<.035&&Math.abs(z-b)<.035)return [u,v,r,h,t]
}
export function paint(s:SurfaceData,heights:Map<number,number>){
  for(const [id,,,x,z,,,,h]of stems)
    if(Math.hypot(s.trees[6*id]-x,s.trees[6*id+2]-z)<.032)heights.set(id,h)
}

// The three-storey east wing in hs2Teaching keeps the original third
// slab. The archive also contains a second, identical slab one storey
// higher, plus the fourth-storey windows and their rims. Drop those
// faces instead of lowering a second contact onto the existing floor.
// Only the parapet, cornice and plant above it move with the GLB. The
// circular roof and the independent north stair cap have their own levels.
function hallRoof(s:SurfaceData){
  const grade=s.west
  if(!grade?.court)return
  const pages=new Set<ContactPage>()
  for(const x of [-980,-944,-925])for(const z of [-225,-212,-192])
    for(const row of s.pages.get(s.cell(x,z))??[])
      if(row.kind==='hsreal-roof-614119144'||row.kind==='hsreal-rim-614119144')pages.add(row)
  for(const row of pages){
    if(grade.edges.has(row))continue
    const p=s.triangles(row)
    let n=0
    for(let i=0;i<p.length;i+=9){
      const east=Math.min(p[i],p[i+3],p[i+6])> -982
      const top=Math.max(p[i+1],p[i+4],p[i+7])
      if(east&&top>13.79){
        if(top<17||top>17.1&&top<17.51)continue
        for(let j=i+1;j<i+9;j+=3)p[j]-=3.722
      }
      if(n<i)p.copyWithin(n,i,i+9)
      n+=9
    }
    grade.edges.set(row,p.slice(0,n))
  }
}

// Only the unbranched end of 693383718.0 is reprojected. Keep the
// register's three original way IDs and use the same intersections for
// the atlas, road planner and physical decks. The old endpoint of 503
// is still the east-side walk, a separate junction farther south.
export function linkHall(s:SurfaceData){
  hallRoof(s)
  const g=s.roads
  if(!g)return
  const line=(id:string)=>g.meta.roads.find(q=>q[0]===id)?.[4]
  const foot=line('693383718.0'),street=line('871201139.0'),spur=line('hs.link.d08-09.3')
  if(!foot||!street||!spur||foot.length!==14||street.length!==3||spur.length!==2||
    foot[5][0]!==-966.58||foot[6][1]!==-229.54||foot[13][0]!==-910.54||
    street[0][1]!==-259.76||street[1][1]!==-218.25||spur[0][0]!==-952.304)return
  const touched=new Set<number>()
  const {cols}=g.meta,stride=(cols-1)/8
  const cost=(k:number,value:number)=>{
    if(g.cost[k]===value)return
    g.cost[k]=value
    // A changed cell affects a coarse border only when it touches
    // the first or last row of its eight-metre square.
    const x=k%cols,z=Math.floor(k/cols)
    if(x%8===0||x%8===7)touched.add(2*(Math.round(x/8)+Math.floor(z/8)*stride))
    if(z%8===0||z%8===7)touched.add(2*(Math.floor(x/8)+Math.round(z/8)*stride)+1)
  }
  const lane:number[]=[]
  for(let x=-966;x<=-916;x++){
    const z=axis(x)
    for(let v=Math.ceil(z-1.28);v<=z+1.28;v++){
      const k=g.cell(x,v)
      if(k<0||s.isWet(x,v)||g.bridge(x,v)||
          !s.levels(x,v).some(q=>q.id.startsWith('surface.hs2-hall-deck')&&Math.abs(q.y-s.height(x,v))<.18))return
      lane.push(k)
    }
  }
  for(let x=-966;x<=-915;x++){
    const z=axis(x,registered)
    for(let v=Math.ceil(z-1.62);v<=z+1.62;v++){
      const k=g.cell(x,v),n=g.cost[k]
      if(n===15||n===17||n===143&&x<=-951)cost(k,36)
    }
  }
  for(let v=-232;v<=-229;v++)for(let x=-953;x<=-951;x++)
    if(g.at(x,v)===143)cost(g.cell(x,v),36)
  for(const k of lane)cost(k,15)
  // Pass west of the projecting stair before turning under the gallery.
  // The old chord put the east shoulder through the front parapet.
  const passage=line('860508656.0')
  if(passage?.length===2&&passage[0][0]===-981.42&&passage[1][0]===-978){
    passage.splice(1,0,[-981.08,-223.25],[-980.46,-219.64],[-979.66,-217.36])
    for(let z=-225;z<=-218;z++){
      const x=z< -219?-981:-980,k=g.cell(x,z)
      if((g.cost[k]&63)>=34&&s.levels(x,z).some(q=>q.id.startsWith('surface.hs2-hall-deck')&&
          Math.abs(q.y-s.roadHeight(x,z))<.01))cost(k,128|15)
    }
  }
  // Replace the stale trunk masks on the inside return, conditioned
  // on its new 15.5 cm sidewalk rather than on the triangle of grass.
  for(let x=-908;x<=-896;x++)for(let z=-246;z<=-233;z++){
    const k=g.cell(x,z),n=g.cost[k]
    if(n<34||s.isWet(x,z)||g.bridge(x,z))continue
    const ground=s.height(x,z)
    for(const q of s.levels(x,z)){
      if(!q.id.startsWith('surface.hs2-hall-deck'))continue
      const h=q.y-ground
      if(h>.12&&h<.195)cost(k,128|15)
      else if(h>.04&&h<.115)cost(k,12)
    }
  }
  // The passage and open-sided shelter are destinations too. Promote
  // only the actual strip under the arch. Its flanking pillars and the
  // low bench must remain obstacles when their physics tiles are cold.
  for(let x=-966;x<=-933;x++){
    const z=x< -961?Math.round(-228.36+(x+966)*.289):-226
    const k=g.cell(x,z)
    if((g.cost[k]&63)>=34&&s.levels(x,z).some(q=>q.id.startsWith('surface.hs2-hall-deck')&&
        q.y>s.height(x,z)+.041&&q.y<s.height(x,z)+.17))cost(k,128|15)
  }
  const avoid=(l:number,r:number,n:number,b:number)=>{
    for(let x=l;x<=r;x++)for(let z=n;z<=b;z++){
      const k=g.cell(x,z)
      // Only replace ordinary turf; keep the original street costs,
      // bridge endpoints, and wall and doorway masks.
      if((g.cost[k]&63)>=34)cost(k,64)
    }
  }
  for(const [x,z]of forkStems)avoid(Math.floor(x),Math.ceil(x),Math.floor(z),Math.ceil(z))
  avoid(-938,-936,-230,-228)
  avoid(-938,-936,-224,-223)
  avoid(-895,-894,-256,-254)
  avoid(-888,-887,-256,-254)
  avoid(-893,-889,-256,-255)
  avoid(-901,-890,-235,-230)
  avoid(-909,-907,-262,-261)
  for(let x=-893;x<=-889;x++)if((g.at(x,-254)&63)>=34)cost(g.cell(x,-254),128|15)
  // Same border minimum as scripts/campus/navigation.py. Updating
  // fine cells alone sends the reverse trip north behind the dorms.
  const weight=(k:number)=>(g.cost[k]&63)||255
  for(const edge of touched){
    const cell=edge>>1,north=edge&1
    const k=8*(cell%stride+Math.floor(cell/stride)*cols)
    let best=255
    for(let i=0;i<8;i++){
      const a=k+i*(north?1:cols)
      best=Math.min(best,Math.max(weight(a),weight(a-(north?cols:1))))
    }
    g.portals[edge]=best
  }
  foot.splice(6,8,sideTie,roadTie)
  spur[0]=sideTie
  street.splice(1,0,roadTie)
}

// 09:10–09:17. Low, open brick shelter beyond the turn, with a
// different roofline from the distant pavilion. Fit it between the
// steps, the north roadside and the existing low building. The roof
// direction and the spacing of the piers are estimates from f1103.
function shelter(w:Site,write?:Write){
  const m=w.lot([-897,3,-254],'樱园路口砖柱绿瓦长棚和景石')
  const a=-894.683,b=-887.064,n=-256.36,s=-253.724,c=(n+s)/2
  const y=2.278,h=y+2.342,top=h+.679
  const p=(x:number,z:number,t=y):P=>[x,t,z]
  deck(m,w,p(a,n),p(a,s),p(b,s),p(b,n),0xb4aea1,88)
  m?.box([(a+b)/2,y-.259,c],b-a,.493,s-n,0x978e80)
  // The very shallow front return is clear of the original road edge.
  for(let j=0;j<8;j++){
    const edge=(i:number)=>{
      const x=mix(a,b,i/8),z=-252.759+(x+896.53)*.0274
      return p(x,z,w.s.height(x,z)+.078)
    }
    deck(m,w,p(mix(a,b,j/8),s),edge(j),edge(j+1),p(mix(a,b,(j+1)/8),s),0xbcb5a6,88)
  }
  const brick=0xa45843,ivory=0xddd2b7,grey=0xa39d90
  const post=(x:number,z:number,l:number,r:number)=>{
    if(!m){footprint(w,x,z,l,r,y-.085,h);return}
    m.box([x,y+.203,z],l+.11,.405,r+.101,grey)
    m.box([x,y+.407,z],l+.156,.073,r+.149,0xc3bdaf)
    m.box([x,(y+h+.408)/2,z],l,h-y-.408,r,brick)
    for(let j=0;j<13;j++){
      const t=y+.492+j*.141
      const ink=[0x8f4837,0xb76d53,0xc08262,0x9a4d36][Math.floor(m.rand()*4)]
      m.quad(p(x-l/2-.004,z-r/2,t),p(x-l/2-.004,z+r/2,t),
        p(x-l/2-.004,z+r/2,t+.074),p(x-l/2-.004,z-r/2,t+.074),ink)
      m.quad(p(x-l/2,z+r/2+.004,t),p(x+l/2,z+r/2+.004,t),
        p(x+l/2,z+r/2+.004,t+.074),p(x-l/2,z+r/2+.004,t+.074),ink)
    }
  }
  for(const x of [a+.459,b-.459]){
    for(const q of [-1,1])post(x,c+q*.796,.48,.744)
    m?.box([x,h-.314,c],.499,.562,2.344,brick)
    m?.tri(p(x-.25,n+.136,h-.05),p(x-.25,c,top-.047),p(x-.25,s-.136,h-.05),brick)
    m?.tri(p(x+.25,n+.136,h-.05),p(x+.25,c,top-.047),p(x+.25,s-.136,h-.05),brick)
  }
  for(const x of [a+2.709,b-2.709])post(x,n+.502,.461,.456)
  for(const x of [a+1.14,(a+b)/2,b-1.14])
    m?.box([x,y+.218,n+.892],.21,.436,.397,grey)
  m?.box([(a+b)/2,y+.447,n+.894],b-a-1.57,.098,.449,0xbcb4a3)
  if(!m)footprint(w,(a+b)/2,n+.894,b-a-1.57,.45,y,y+.486)
  const l=a-.219,r=b+.219
  for(const q of [-1,1]){
    const z=c+q*1.492
    deck(m,w,p(l,z,h),p(l,c,top),p(r,c,top),p(r,z,h),0x305446,105)
    if(!m)continue
    m.box([(a+b)/2,h-.126,c+q*1.048],b-a-.48,.286,.221,0x824432)
    m.beam(p(l,z,h-.034),p(r,z,h-.034),.117,.113,0x7c4533)
    for(const x of [l,r]){
      m.beam(p(x,z,h-.021),p(x,c,top-.021),.152,.124,0x854534)
      m.beam(p(x,z,h-.117),p(x,c,top-.117),.092,.057,ivory)
    }
    for(let j=1;j<52;j++){
      const x=mix(l,r,j/52)
      m.beam(p(x,z,h+.012),p(x,c,top+.012),.042,.037,0x52715a)
    }
  }
  m?.beam(p(l,c,top+.045),p(r,c,top+.045),.142,.112,0x254436)

  // The vertical inscription is just legible in the left pan. Use
  // faceted flanks around the dressed centre of the landscape stone.
  const x=-908.093,z=-261.793,base=w.s.height(x,z)
  if(!m){footprint(w,x,z,1.697,.91,base-.12,base+1.84);return}
  const rock=(u:number,v:number,d:number):P=>[x+u*.919-d*.394,base+v,z+u*.394+d*.919]
  const outline=[[-.71,-.096],[-.941,.423],[-.776,1.074],[-.394,1.681],[-.15,1.937],
    [.186,1.875],[.635,1.404],[.799,.99],[.93,.534],[.832,-.087]]
  const core=(j:number):P=>{
    const [u,v]=outline[j]
    return rock(u*.614,v*.752+.134,.474)
  }
  for(let j=0;j<outline.length;j++){
    const k=(j+1)%outline.length,[u,v]=outline[j],[t,h]=outline[k]
    const tone=[0xab764f,0xbe8859,0x936342,0xb98756,0xa2754d][j%5]
    const f=rock(u,v,.073),g=rock(t,h,.073),b=rock(.84*u,v,-.417),d=rock(.84*t,h,-.417)
    m.tri(core(j),core(k),rock(0,.877,.474),0xb28151)
    m.quad(core(j),core(k),g,f,tone)
    m.quad(f,g,d,b,tone)
    m.tri(b,d,rock(0,.912,-.552),0x8c6445)
  }
  write?.(m,'樱园',(u,v)=>rock(u*.425,1.387-v*.504,.483),0x942434,true)
}

// Corrugated low room behind the descending bank at the near corner
// of the bend. Its plinth is down the slope; the service roof is level.
function bend(w:Site){
  const m=w.lot([-900,3,-240],'华农华山路东弯坡地下的浅色板房与路灯')
  const l=-900.77,r=-890.35,n=-235.32,s=-229.76,y=2.825,h=4.397
  const point=(x:number,z:number,t:number):P=>[x,t,z]
  const x=(l+r)*.5,z=(n+s)*.5,cream=0xddd9ca,grey=0xb1afa4
  if(!m)footprint(w,x,z,r-l,s-n,-.295,h+.167)
  deck(m,w,point(l,n,h+.16),point(l,s,h+.16),point(r,s,h+.16),point(r,n,h+.16),0xc3bfb2,88)
  if(m){
    m.box([x,1.144,z],r-l,3.362,s-n,0xbebeb2)
    m.box([x,y-.027,z],r-l+.257,.128,s-n+.258,0x928777)
    m.box([x,h+.068,z],r-l+.465,.163,s-n+.457,0xc7c3b7)
    m.box([l+1.82,(y+h)/2,z],3.64,h-y,s-n,cream)
    m.box([x,(y+h)/2,n+.078],r-l,h-y,.156,cream)
    m.box([x,y+.301,s-.022],r-l,.624,.08,cream)
    for(const a of [l+3.707,l+6.949,r-.083])m.box([a,(y+h)/2,s-.075],.151,h-y,.152,cream)
    for(let i=0;i<37;i++){
      const a=mix(n,s,(i+.4)/37)
      m.quad([l-.019,y+.014,a],[l-.019,y+.014,a+.021],
        [l-.019,h,a+.021],[l-.019,h,a],i%3===0?0xbab7ab:0xc2bfb5)
    }
    for(let i=0;i<28;i++){
      const a=mix(l,r,(i+.5)/28)
      m.quad([a,y+.02,n-.016],[a+.025,y+.02,n-.016],
        [a+.025,h,n-.016],[a,h,n-.016],grey)
    }
    for(const b of [n+.34,s-.253]){
      m.pipe([l-.09,.124,b],[l-.09,h+.073,b],.039,0x8b8679)
      for(const t of [1.412,2.616,3.687])m.pipe([l-.09,t,b],[l-.09,t+.06,b],.052,0x706861)
    }
    for(let i=0;i<5;i++){
      const a=l+.764+1.967*i
      m.box([a,2.427,s+.023],1.054,.411,.048,0x68695f)
      for(let j=-2;j<=2;j++)m.box([a,2.427+j*.073,s+.062],1.084,.022,.048,grey)
    }
    for(const b of [n+1.042,n+1.998]){
      m.box([l+1.489,h+.264,b],.658,.237,.777,0x9ba8ad)
      m.box([l+1.489,h+.391,b],.695,.028,.815,0x869297)
    }
  }
  // f1103: the white-necked lamp stands on the inside radius of the
  // footway. It sits beyond the through lanes of both signed roads.
  const lamp:P=[-902.941,w.s.height(-902.941,-238.476),-238.476]
  if(!m)footprint(w,lamp[0],lamp[2],.138,.138,lamp[1]-.12,lamp[1]+5.14)
  else{
    const at=(u:number,t:number):P=>[lamp[0]+.493*u,lamp[1]+t,lamp[2]-.87*u]
    m.pipe(at(0,-.114),at(0,4.802),.048,0xe6e6de)
    m.pipe(at(0,4.789),at(1.045,5.197),.038,0xe3e5dd)
    m.beam(at(.98,5.168),at(1.411,5.31),.157,.066,0xd9dcd5)
    for(let i=0;i<8;i++){
      const a=(k:number)=>Math.PI*k/8
      const p=(k:number)=>at(-.238*Math.sin(a(k)),4.576+.233*Math.cos(a(k)))
      m.pipe(p(i),p(i+1),.024,0xe6e6de,5)
    }
  }
  // Low broad banyan roots under the crowns that already belong here.
  if(!m)return
  // F1097, F1103 and F1107: broad leaves screen the lower part of the
  // corrugated west wall. Keep all planting behind the curved walk.
  for(const [a,b] of [[-902.13,-235.18],[-901.61,-234.23],[-901.82,-233.36],[-902.18,-232.49]]){
    const h=w.s.height(a,b)
    for(let j=0;j<6;j++){
      const t=j*tau/6,u=a+.32*Math.cos(t),v=b+.32*Math.sin(t)
      m.plant([u,w.s.height(u,v)-.034,v],.78+.42*m.rand(),2)
    }
    for(let j=0;j<11;j++){
      const t=j*2.394,dx=Math.cos(t),dz=Math.sin(t),size=.79+.38*m.rand()
      const leaf=(k:number,d=0):P=>[a+dx*size*k-d*dz,h+.05+size*k*(3.11-2*k),b+dz*size*k+d*dx]
      m.pipe(leaf(0),leaf(.465),.016,0x71763c,4)
      for(let k=0;k<5;k++){
        const t=.348+.105*k
        for(const s of [-1,1])m.tri(leaf(t),leaf(t+.219,s*.179),leaf(t+.104),k%2?0x476125:0x65803c)
      }
    }
  }
  for(const [id,,,x,z]of stems){
    if(id!==8735&&id!==8736&&id!==12378)continue
    const y=w.s.height(x,z)
    const p=(a:number,d:number,t:number):P=>[x+Math.cos(a)*d,y+t,z+Math.sin(a)*d]
    for(let j=0;j<11;j++){
      const a=(j+.34*m.rand())*tau/11,r=.519+.25*m.rand(),d=.07+.135*m.rand()
      const lower=.65+.22*m.rand(),extent=.327+.124*m.rand()
      const ridge=p(a,r,.018),high=p(a+.06,extent,lower)
      const l=p(a-d,.316,-.136),b=p(a+d,.316,-.136)
      m.tri(l,ridge,high,0xbebbae)
      m.tri(b,ridge,high,0xd0ccba)
      m.tri(l,high,p(a-d,.28,lower+.036),0xd6d5c6)
      m.tri(b,high,p(a+d,.28,lower+.036),0xb7b9b1)
      m.pipe(high,p(a+.24,.208,1.69+m.rand()*.72),.039+.045*m.rand(),0x665749,5)
    }
  }
}

// Reverse view from the two white tree bases. The east return is a
// tiled gable with exposed conduits, and the window strip is lower
// than the pavement. Keep the original door and steps to the west.
function eastEight(w:Site){
  const m=w.lot([-936,4,-241],'八栋东山墙引线和低窗')
  eightGallery(w,m,-965.171,-933.038,4,-241.899)
  const x=-932.984,l=-255.82,r=-243.208
  const p=(u:number,v:number,d:number):P=>{
    const x=-919.318+u,z=-239.593+v
    return [x,w.s.height(x,z)+d,z]
  }
  // F1116–17. The cast cover is set into the grass, with just the
  // concrete rim above it. Both finishes occupy one contact sheet.
  const u=[-.456,-.372,.372,.456],v=[-.64,-.552,.552,.64]
  for(let i=0;i<3;i++)for(let j=0;j<3;j++){
    deck(m,w,p(u[i],v[j],.014),p(u[i],v[j+1],.014),p(u[i+1],v[j+1],.014),
      p(u[i+1],v[j],.014),i===1&&j===1?0x63594e:0x887f70,105)
  }
  // The lower return in F1083–87 and F1122 has the same bowed fascia
  // as the original gallery above it. Reuse the 614119148 control
  // points, leaving the low windows beneath and the door farther west.
  const balcony=(t:number,h:number,d=0):P=>[
    mix(-938.3935,-933.038,t),h,-241.899+.17448*(1-t*t)+d]
  for(let i=0;i<12;i++){
    const a=i/12,b=(i+1)/12
    const wall=(t:number,h:number):P=>[balcony(t,h)[0],h,-243.108]
    const l=balcony(a,4.235),r=balcony(b,4.235)
    deck(m,w,wall(a,4.235),l,r,wall(b,4.235),0xb6aca0,106)
    if(!m){barrier(w,l,r,2.508);continue}
    m.quad(wall(a,3.969),wall(b,3.969),balcony(b,3.969),balcony(a,3.969),0xa39a8b,106)
    for(const [low,high,c] of [[3.969,4.053,0xb1a896],[4.053,4.22,0xe2ddd0],
      [4.22,4.331,0x87a196],[4.331,4.483,0xe5ded0],[4.483,4.982,0xa56f62],
      [6.116,6.717,0xc4b287]]){
      m.quad(balcony(a,low),balcony(b,low),balcony(b,high),balcony(a,high),c,high>6?105:106)
    }
    for(let j=0;j<4;j++){
      const t=(i+(j+.5)/4)/12
      m.box(balcony(t,5.3125,.015),.013,1.649,.013,0x696c64)
    }
    for(const h of [4.991,5.41,6.122])
      m.beam(balcony(a,h,.02),balcony(b,h,.02),.025,.025,0x6d7069)
  }
  for(const t of [0,1]){
    const a=balcony(t,4.235),b:P=[a[0],a[1],-243.108]
    if(!m){barrier(w,a,b,2.508);continue}
    m.quad(up(a,-.266),up(b,-.266),up(b,.756),up(a,.756),0xe2ded1,106)
    m.box([a[0],5.48,a[2]-.06],.142,2.502,.16,0xe5decf)
    for(let j=0;j<10;j++){
      const q=mix(a[2],b[2],(j+.5)/10)
      m.box([a[0],5.84,q],.015,1.727,.015,0x5c645c)
    }
  }
  if(!m){
    barrier(w,[x,1.49,l],[x,1.49,r],5.27)
    barrier(w,[-942.09,1.61,-243.121],[x,1.61,-243.121],2.443)
    return
  }
  const band=(a:number,b:number,low:number,high:number,d:number,c:number)=>{
    m.quad([x+d,low,a],[x+d,low,b],[x+d,high,b],[x+d,high,a],c,106)
  }
  band(l,r,1.49,6.747,0,0xb27870)
  band(l,r,3.713,4.029,.019,0xe3dcd0)
  band(l,r,3.656,3.715,.023,0x98877b)
  band(r-.71,r,3.771,6.748,.034,0xe3ddd1)
  for(const z of [-252.39,-247.9]){
    m.pipe([x+.106,1.91,z],[x+.106,6.789,z],.048,0xdfd8c7)
    m.pipe([x+.106,3.27,z],[x+.106,3.399,z],.074,0xb7a697)
  }
  for(const i of [0,1]){
    const z=-245.75-i*.102,h=3.539-i*.097
    const line=(a:number,y:number):P=>[x+.083,y,a]
    const turn=(t:number)=>line(z-.29+.29*Math.cos(t),h-.29+.29*Math.sin(t))
    m.pipe(line(z,2.03),turn(0),.029,0x596e66)
    for(let j=0;j<5;j++)m.pipe(turn(j*tau/20),turn((j+1)*tau/20),.029,0x596e66)
    m.pipe(turn(tau/4),line(-252.387,h),.029,0x596e66)
  }
  const z=-243.121,a=-942.098
  m.quad([a,1.638,z],[x,1.638,z],[x,3.96,z],[a,3.96,z],0xac7768,106)
  for(const b of [-939.017,-936.466,-934.159]){
    const low=2.412,high=3.666
    m.box([b,3.054,z+.042],1.411,1.394,.077,0xd8d0ba)
    m.quad([b-.652,low,z+.09],[b+.652,low,z+.09],
      [b+.652,high,z+.09],[b-.652,high,z+.09],0x535d54)
    for(let i=-5;i<=5;i++)m.box([b+i*.117,3.035,z+.122],.021,1.288,.025,0xa6a598)
    m.box([b,3.272,z+.14],1.34,.031,.025,0xaba99e)
    m.box([b,2.364,z+.134],1.462,.064,.283,0xb8ae99)
  }
  for(const b of [-940.07,-937.63,-935.294,-933.164])
    m.box([b,2.796,z+.081],.233,2.31,.175,0xd3c7af)
  for(const d of [-1,1]){
    for(let j=0;j<3;j++){
      m.quad(p(d*.456,v[j],.014),p(d*.456,v[j+1],.014),p(d*.456,v[j+1],-.07),p(d*.456,v[j],-.07),0x736f65)
      m.quad(p(u[j],d*.64,.014),p(u[j+1],d*.64,.014),p(u[j+1],d*.64,-.07),p(u[j],d*.64,-.07),0x736f65)
    }
    m.beam(p(-.038,d*.462,.019),p(.038,d*.462,.019),.017,.008,0x39362e)
  }
}

// Follow the shallow inside radius in f1100–1108. Fit the return
// between the registered traffic lanes without shifting their axes,
// the crossing markings or the original corner lamp.
function returnWalk(w:Site){
  const {s}=w,m=w.lot([-905,2,-242],'华山路口弧形人行道和坡口防滑砖')
  const p=(x:number,z:number,h:number):P=>[x,s.height(x,z)+h,z]
  // The paving follows a single eased section. The drop beside the
  // prefabricated building starts beyond its inner edge.
  const curve=[[0,1.262,1.404],[.25,1.563,1.077],[.5,1.791,.801],
    [.75,1.949,.492],[1,2.031,.153]]
  const tile=(t:number,d:number):P=>{
    const u=1-t
    const x=-907.532+10.938*u*t*t+10.92*t*t*t
    const z=-232.62-25.734*u*u*t-39.867*u*t*t-12.868*t*t*t
    const dx=21.876*t-.054*t*t,dz=-25.734+23.202*t+3.795*t*t
    const length=Math.hypot(dx,dz)
    const width=1.86+.335*Math.sin(Math.PI*t)
    const a=x-d*width*dz/length,b=z+d*width*dx/length
    const lip=.065+.089*smooth(Math.min(t,1-t)/.17)
    return [a,section(t,curve)+lip-.036*d+crossingLift(a,b),b]
  }
  const flank=(t:number,k:number):P=>{
    const [x,y,z]=tile(t,0)
    const a=Math.min(1,t/.5625),b=Math.max(0,(t-.5625)/.4375)
    const u=-907.532-.874*a+11.794*b,v=-232.62-19.474*a+6.606*b
    const px=mix(u,x,k),pz=mix(v,z,k),h=s.height(px,pz)
    return [px,h+.003+smooth(k)*Math.max(0,y-h-.065),pz]
  }
  for(let i=0;i<32;i++){
    const a=i/32,b=(i+1)/32
    for(let j=0;j<3;j++){
      const l=j/3,r=(j+1)/3
      deck(m,w,tile(a,l),tile(a,r),tile(b,r),tile(b,l),0xb5a89a,89)
    }
    for(let j=0;j<7;j++){
      const u=j/7,v=(j+1)/7
      const a0=flank(a,u),a1=flank(a,v),b0=flank(b,u),b1=flank(b,v)
      if(!i){
        if(m)m.tri(a0,b0,b1,0x777977,5)
        else w.deck.push(...a0,...b0,...b1)
      }else if(i===31){
        if(m)m.tri(a0,b0,a1,0x777977,5)
        else w.deck.push(...a0,...b0,...a1)
      }else deck(m,w,a0,b0,b1,a1,0x777977,5)
    }
    if(!m)continue
    for(const d of [0,1]){
      const l=tile(a,d),r=tile(b,d)
      m.beam(up(l,.005),up(r,.005),.131,.041,0xbebbb0)
      m.quad(l,r,up(r,-.322),up(l,-.322),0x918a7f)
    }
    m.beam(up(tile(a,.031),.004),up(tile(a,.969),.004),.009,.005,0x8a8178)
  }
  // Both end cross-sections continue into the existing sidewalk,
  // keeping its contact continuous across the rounded cut.
  for(let i=0;i<3;i++){
    const link=(t:number,d:number):P=>{
      const [x,,z]=tile(t,d)
      return t===1?p(x+1.47,z+.068-d*.29,.004):p(x-d*.893,z+1.273,.004)
    }
    const l=i/3,r=(i+1)/3
    for(const t of [0,1])deck(m,w,tile(t,l),tile(t,r),link(t,r),link(t,l),0xb5a89a,89)
  }
  // F1115–16: short splayed stone ends turn into the crossing.
  // Their inner tips are flush with the dropped kerb. Build the same
  // sloping top for the visible stone and the pedestrian contact.
  for(const side of [-1,1]){
    const z=edge(-915.5,side)
    const at=(t:number,d:number):P=>{
      const v=z+side*(.52+.46*t)
      return p(westKerb(v)-.99+.41*t+d,v,.057+.137*t)
    }
    const a=at(0,0),b=at(1,0),c=at(1,.15),d=at(0,.15)
    deck(m,w,a,b,c,d,0xc2beb4,104)
    m?.quad(a,b,up(b,-.223),up(a,-.223),0x948f84,104)
    m?.quad(d,c,up(c,-.223),up(d,-.223),0xa09c91,104)
  }
  // Narrow ribbed strip, stopped either side of the dropped kerb.
  if(m)for(const side of [-1,1]){
    const z=edge(-915.5,side)+side*.417
    const pt=(t:number,d:number,h:number):P=>{
      const u=z+side*t
      return p(westKerb(u)-d,u,h)
    }
    for(let i=0;i<10;i++){
      const a=i*.68,b=a+.68
      m.quad(pt(a,.142,.102),pt(b,.142,.102),pt(b,.401,.102),pt(a,.401,.102),0x736e66)
      for(let j=0;j<4;j++)m.beam(pt(a+.009,.178+j*.058,.112),pt(b-.009,.178+j*.058,.112),.013,.012,0x99938b)
    }
  }
}

// 04:45.5–04:49. The stone rises out of the raised bed east of the
// paved approach. Its crest is visible between the two roadside trunks.
function hallBeds(w:Site){
  const m=w.lot([-958,3,-194],'学生活动中心东侧景石与廊前花坛')
  const x=-947.165,z=-185.944
  // f0575–0581. The whitewashed stems end in raised planting, above
  // the strip of service paving. Leave the drive on their west open.
  for(const [tx,tz,top]of [[-958.304,-193.592,2.223],[-955.95,-196.17,2.205]]){
    const low=w.s.height(tx,tz)-.092
    if(!m){
      footprint(w,tx,tz,1.773,1.773,low,top)
      continue
    }
    m.box([tx,(low+top)/2,tz],1.773,top-low,1.773,0xc6beb0)
    m.box([tx,top,tz],1.588,.023,1.588,0x7b784c)
    for(const side of [-1,1]){
      m.box([tx+side*.846,top,tz],.121,.089,1.812,0xddd8ca)
      m.box([tx,top,tz+side*.846],1.58,.089,.121,0xddd8ca)
    }
    for(let j=0;j<24;j++){
      const t=tau*j/24,r=.466+.266*m.rand()
      m.plant([tx+r*Math.cos(t),top+.011,tz+r*Math.sin(t)],.125+.123*m.rand(),j%2)
    }
  }
  // Stop the two tiled beds short of both door axes. Keep the original
  // broad stair and the passage between its lowest tread and the beds.
  for(const [a,b,front]of [[-971.986,-966.926,-201.642],[-963.461,-957.542,-201.893]]){
    const u=(a+b)/2,low=w.s.height(u,front)-.116
    if(!m){
      footprint(w,u,front-.424,b-a,.848,low,3.336)
      continue
    }
    m.box([u,(low+2.702)/2,front-.424],b-a,2.702-low,.848,0xd7d1c3)
    m.box([u,2.698,front-.424],b-a+.044,.082,.918,0xe4ded0)
    m.box([u,3.001,front-.437],b-a-.087,.545,.758,0x935438)
    m.box([u,3.296,front-.434],b-a,.081,.842,0xb97f54)
    m.box([u,3.337,front-.442],b-a-.226,.014,.601,0x5c513d)
    for(let t=a+.17;t<b-.11;t+=.14)
      m.box([t,2.999,front-.055],.011,.513,.013,0xb28a71)
    for(let j=0;j<3;j++)
      m.beam([a+.044,2.84+j*.159,front-.051],[b-.044,2.84+j*.159,front-.051],.014,.012,0xb98a70)
    for(let j=0;j<26;j++)
      m.plant([mix(a+.18,b-.18,(j+m.rand())/26),3.343,front-.647+.39*m.rand()],.165+.116*m.rand(),j%2)
  }
  const h=2.052,base=w.s.height(x,z)-.26
  if(!m){
    footprint(w,x,z,3.677,4.053,base,h)
    footprint(w,x,z,2.147,2.091,h-.05,5.574)
    return
  }
  m.box([x,(h+base)/2,z],3.677,h-base,4.053,0xbdb8ac)
  m.box([x,h,z],3.516,.052,3.885,0x7c7d4d)
  for(const d of [-1,1]){
    m.box([x+1.79*d,h,z],.128,.123,4.064,0xd2cebd)
    m.box([x,h,z+1.976*d],3.506,.123,.128,0xd2cebd)
  }
  for(let j=0;j<46;j++){
    const t=tau*j/46,r=1.43+.205*m.rand()
    m.plant([x+r*Math.cos(t),h+.025,z+r*Math.sin(t)],.17+.265*m.rand(),j%3)
  }
  // The edge and crown change silhouette across f0572, f0574 and f0578.
  const rings=[[1.997,1.569,.608,-.054],[3.072,1.476,.537,-.069],
    [4.538,1.327,.485,-.028],[5.091,.962,.438,.073],[5.48,.401,.206,.112]]
  const stone=rings.map(([y,r,d,u])=>Array.from({length:12},(_,i):P=>{
    const t=tau*i/12,l=u+r*(.94+.12*m.rand())*Math.cos(t),a=d*Math.sin(t)
    return [x+.72*l-.694*a,y+.087*m.rand(),z+.694*l+.72*a]
  }))
  for(let i=0;i<12;i++){
    const j=(i+1)%12
    for(let k=1;k<stone.length;k++){
      const a=stone[k-1],b=stone[k]
      m.quad(a[i],b[i],b[j],a[j],[0x987455,0x83634d,0x937052,0xa07e5b][(3*i+k)%4],106)
    }
    m.tri(stone[4][i],[x,5.574,z],stone[4][j],0xad9479,106)
  }
}

// 04:49.5–04:53. The round badge belongs to the freestanding sign
// against the drum. It passes behind the lectern's tree on the approach.
function hallMarker(w:Site,write?:Write){
  const x=-982.25,z=-185.081
  const m=w.lot([x,3,z],'学生活动中心弧墙前的华山立牌')
  const p=(u:number,y:number,d=0):P=>[x+.76*u+.65*d,y,z-.65*u+.76*d]
  const base=w.s.height(x,z)-.041
  if(!m){
    const feet=[p(-.628,base,-.219),p(.594,base,-.219),p(.594,base,.186),p(-.628,base,.186)]
    for(let i=0;i<4;i++)barrier(w,feet[i],feet[(i+1)%4],5.08-base)
    return
  }
  const red=0xa52036,ivory=0xeee8dd
  const slab=(a:number,b:number,lo:number,l:number,r:number,d:number,width:number,ink:number)=>{
    const face=(v:number)=>[p(a,lo,v),p(b,lo,v),p(b,r,v),p(a,l,v)]
    const f=face(d),g=face(d-width)
    m.quad(f[0],f[1],f[2],f[3],ink)
    m.quad(g[3],g[2],g[1],g[0],ink)
    for(let i=0;i<4;i++){
      const j=(i+1)%4
      m.quad(f[i],g[i],g[j],f[j],ink)
    }
  }
  slab(-.628,.594,base,1.789,1.789,.186,.405,0xb9ad96)
  slab(-.562,.012,1.776,4.344,4.518,.107,.257,red)
  slab(-.01,.567,1.776,4.918,5.081,.021,.232,ivory)
  // Folded red return and bronze toe wrap the front of both leaves.
  slab(-.614,.285,1.776,2.428,1.811,.167,.055,0xc4552d)
  slab(-.026,.658,3.597,4.033,4.216,.154,.132,0x901e32)
  m.tri(p(-.026,3.365,.154),p(.658,3.597,.154),p(-.026,3.597,.154),0x901e32)
  m.pipe(p(.043,4.163,.072),p(.043,4.163,.318),.237,ivory,20,true)
  m.pipe(p(.043,4.163,.317),p(.043,4.163,.326),.188,0xc6bba4,20,true)
  m.pipe(p(.043,4.163,.325),p(.043,4.163,.33),.165,ivory,20,true)
  write?.(m,'华南农业大学',(u,v)=>p(-.313+.175*u,3.737-.196*v,.114),ivory,true)
  write?.(m,'华山',(u,v)=>p(.321+.267*u,4.884-.28*v,.029),0x9c522e,true)
}

export function build(s:SurfaceData,lot:Lots,place?:Place,write?:Write){
  const w:Site={s,lot:(p,name)=>{
    const m=lot(p,name)
    if(m)m.finishKind=105
    return m
  },deck:[],walls:[]}
  walkway(w)
  flight(w)
  drum(w)
  wing(w)
  eight(w)
  footEight(w)
  eastEight(w)
  services(w)
  wayfinding(w,write)
  borders(w)
  shelter(w,write)
  bend(w)
  returnWalk(w)
  hallMarker(w,write)
  hallBeds(w)
  if(place)for(const [x,z]of forkStems){
    const base=s.height(x,z)
    footprint(w,x,z,.287,.287,base-.12,base+3.179)
  }
  if(w.deck.length)place?.('hs2-hall-deck',w.deck,true)
  if(w.walls.length)place?.('hs2-hall-wall',w.walls)
}
