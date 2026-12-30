// SPDX-License-Identifier: MIT
// Huanghe West, 03:46–04:38. Offsets are measured in Z from the same
// survey chords as the Food and Teaching frontages. The two thin white
// lines bound the carriageway, leaving a cycle strip on either side.
import type {SurfaceData,ContactPage} from './surface'
import type {Point as P} from './xiyuanWest'
import type {Place} from './huashanGate'
import type {ParkedCar} from './huashanParking'
import type {Lot} from '../view/xiyuanWest'
import {banyanFlare} from './hs2Food'
import {scooter} from './hs2Outer'
import {activityTree,activityWalk,paintActivityTrees} from './hs2ActivityWalk'
export {activityCrossings as meshes} from './hs2ActivityWalk'

const clamp=(t:number)=>Math.max(0,Math.min(1,t))
const west=-906,east=-601.5
export function surveyAxis(x:number){
  if(x>=-744.76)return -129.64+2.37*(x+620.24)/124.52
  if(x>=-753.5)return -132.01+.17*(x+744.76)/8.74
  if(x>=-826.36)return -135.18+3*(x+826.36)/72.86
  if(x>=-844.79)return -135.94+.76*(x+844.79)/18.43
  if(x>=-866.77)return -139.48+3.54*(x+866.77)/21.98
  return -149.28+9.8*(x+908.59)/41.82
}
// Integrating smoothstep gives the C2 transition between successive
// survey tangents. Outside the short blends the straight runs, junctions
// and building setbacks keep their measured positions exactly.
const ease=(t:number)=>t*t*(3-2*t)
function bend(x:number,r:number,turn:number){
  const d=r-Math.abs(x)
  return d>0?turn*d*d*d*(4*r-d)/(16*r*r*r):0
}
export function axis(x:number){
  return surveyAxis(x)+bend(x+866.77,8.5,3.54/21.98-9.8/41.82)
    +bend(x+844.79,9.5,.76/18.43-3.54/21.98)
    +bend(x+826.36,4,3/72.86-.76/18.43)
    +bend(x+753.5,4.4,.17/8.74-3/72.86)
    +bend(x+744.76,3.8,2.37/124.52-.17/8.74)
}
export function half(x:number){
  return 3.56+1.39*ease(clamp(Math.min((x-west)/11,(east-x)/8.23)))
}

// F0456–0504. In the two overlapping camera tracks the gate is
// downhill of the east turn, followed by a nearly level run to Hongze.
// Tie the measured relative grades into both existing junction datums.
// The food college and Teaching 3 have independent raised landings.
const reachStart=-750,reachEnd=-616
// Cubic Hermite stations in metres (X, elevation, longitudinal slope).
function station(x:number,a:number,y:number,m:number,b:number,h:number,n:number){
  const t=clamp((x-a)/(b-a))
  return y+(h-y)*ease(t)+(b-a)*t*(1-t)*(m*(1-t)-n*t)
}
function eastBed(x:number){
  if(x< -718)return station(x,-750,1.475,.006,-718,1.591,.001)
  if(x< -680)return station(x,-718,1.591,.001,-680,1.603,.002)
  if(x< -642)return station(x,-680,1.603,.002,-642,2.052,0)
  return station(x,-642,2.052,0,-616,1.513,-.026)
}
function eastWeight(x:number,z:number){
  if(x<=reachStart||x>=reachEnd||z< -152||z> -112)return 0
  const d=z-axis(x)
  const run=ease(clamp(Math.min((x-reachStart)/8,(reachEnd-x)/8)))
  if(d<0)return run*ease(clamp((19.6+d)/11.6))
  // Behind the planted strip the original double row of bikes shares
  // the Teaching 3 forecourt. Keep the entire pad and its tyre patches
  // level. Transition through the green verge, away from the entrance.
  const pad=ease(clamp((x+713)/11))*ease(clamp((-676-x)/11))
  const edge=16.8-6.4*pad
  return run*ease(clamp((edge-d)/(edge-7.2+pad*1.5)))
}
// F0498–0558. Tie Hongze Road and the western intersection together
// through the stair landing. The long island in the old terrain model
// used to drag the middle of this road down by another 1.3 m.
function teachingWeight(x:number,z:number){
  if(x<=-906||x>=-754||z< -172||z> -110)return 0
  const run=ease(clamp(Math.min((x+906)/8,(-754-x)/8)))
  const d=z-axis(x)
  // The lawn drops away behind the railing. On the building side
  // keep the 19-bay block and its service lane on their own datum.
  const w=d<0?(18+d)/8:(23-d)/12
  return run*ease(clamp(w))
}
function teachingBed(x:number){
  if(x< -879)return station(x,-906,-.355,-.012,-879,-.427,-.001)
  if(x< -854)return station(x,-879,-.427,-.001,-854,-.446,0)
  if(x< -815)return station(x,-854,-.446,0,-815,-.006,.011)
  if(x< -805)return station(x,-815,-.006,.011,-805,.101,.016)
  if(x< -768)return station(x,-805,.101,.016,-768,1.297,.022)
  return station(x,-768,1.297,.022,-754,1.457,.006)
}
export function grade(x:number,z:number,old:number){
  const teaching=teachingWeight(x,z)
  const w=teaching||eastWeight(x,z)
  if(!w)return old
  // Crossfall to the kerbs, with a narrow, gently rising verge. The
  // contact grid and the cycle shoulder carry the same eased section.
  const d=Math.abs(z-axis(x))
  const y=(teaching?teachingBed(x):eastBed(x))-.004*Math.min(d,4.95)+.012*Math.max(0,d-4.95)
  return old+w*(y-old)
}
export function avenueArea(x:number,z:number){return teachingWeight(x,z)>0||eastWeight(x,z)>0}
export function avenueFine(x:number,z:number,old:number){
  return Math.round(old*(1-(teachingWeight(x,z)||eastWeight(x,z))))
}

// Low-pass the centimetre-quantised relief along the path of each tyre,
// preserving the crown and the long grades. At both ends the asphalt
// comes back to the inherited roadbed with zero relative slope.
function course(s:SurfaceData,x:number,d:number){
  const h=(u:number)=>s.height(u,axis(u)+d)
  const base=h(x),mix=ease(clamp(Math.min(x-west,east-x)/5))
  const y=(h(x-2)+4*h(x-1)+6*base+4*h(x+1)+h(x+2))/16
  // Fade the outer lip into the side road as the two cycle lanes end.
  const mouth=ease(clamp((x+612.2)/2.47))
  const shoulder=ease(clamp((half(x)-Math.abs(d))/.91))
  // At the west splay the two shoulders cross onto the open junction
  // before the kerbs begin. Lose the 24 mm lip across the shoulder
  // here too, but keep a small reveal over the underlying triangles.
  const splay=ease(clamp((-902-x)/1.44))*(1-shoulder)
  const surface=(1-mouth*(1-shoulder))*(.024+y-base)
  return base+mix*((1-splay)*surface+splay*.003)
}

// The existing near and far lamp meshes are encoded separately. Use a
// common rigid transform for their arms, stems and physical sockets.
// [survey X,Z,Y, installed X,Z,Y]. Teaching 1 carries its own lamp.
const sockets=[
  [-902.44,-152.275,-.4,-898.45,-152.034,-.393],
  [-874.205,-145.655,-1.56,-874.2,-146.771,-1.408],
  [-845.99,-140.505,-1.76,-845.99,-141.653,-1.630],
  [-788.575,-137.95,-.12,-788.58,-139.164,.021],
  [-759.595,-136.755,1.4,-759.59,-137.971,1.532],
  [-750.335,-136.885,1.47,-749.93,-141.002,1.617],
  [-748.115,-136.395,1.48,-747.2,-137.52,1.619],
  [-719.125,-135.845,2.54,-719.13,-137.025,2.637],
  [-690.125,-135.295,3.67,-690.12,-136.482,3.758],
  [-661.135,-134.745,3.34,-661.14,-135.94,3.443],
  [-632.14,-134.195,2.09,-638.32,-135.485,2.47],
  [-606.075,-133.965,1.28,-619.149,-120.92,1.824]
]
// Keep each pole rigid, including its wall contact and both lamp meshes.
for(const r of sockets){
  if(avenueArea(r[3],r[4])){
    const foot=grade(r[3],r[4],r[5]-.124)
    r[5]=foot+.124
  }
}
function socket(x:number,z:number){
  for(const r of sockets)if(Math.abs(x-r[0])<1.09&&Math.abs(z-r[1])<1.12)return r
}
export function contact(row:ContactPage,p:Float32Array){
  if(row.kind!=='wall-urban_near'||row.x< -928||row.x> -608||row.z!==-160)return
  for(let i=0;i<p.length;i+=3){
    const r=socket(p[i],p[i+2])
    if(!r)continue
    p[i]+=r[3]-r[0];p[i+2]+=r[4]-r[1]
    p[i+1]=r[5]+(p[i+1]-r[2])*(r[4]>-125?7.56/5.98:1)
  }
}

export function drape(s:SurfaceData,p:Int16Array,ink:Uint8Array,ox:number,oy:number,oz:number,q:number,band:number){
  const span=q*32768
  if(ox+span<west||ox-span>east||oz+span< -154||oz-span> -122)return
  for(let i=0,j=0;i<p.length;i+=3,j+=4){
    const x=ox+p[i]*q,z=oz+p[i+2]*q
    if(x<west||x>east||z< -154||z> -122)continue
    const col=ink[j]<<16|ink[j+1]<<8|ink[j+2]
    if(band&&(col===0x565e5f||col===0xa9afad||col===0xf3f1e8)){
      const r=socket(x,z)
      if(!r)continue
      // The tall two-light replacement at Teaching 3 lies outside the
      // Int16 range of the old page. Its mesh is in that frontage lot.
      if(r[4]>-125){
        p[i+1]=Math.max(-32768,p[i+1]-Math.round(7.35/q))
        continue
      }
      p[i]+=Math.round((r[3]-r[0])/q)
      p[i+1]+=Math.round((r[5]-r[2])/q)
      p[i+2]+=Math.round((r[4]-r[1])/q)
      if(col===0x565e5f){ink[j]=204;ink[j+1]=205;ink[j+2]=199}
    }else if(col===0x436025||col===0x99b761){
      // Only corners already under the new asphalt. Keep the outer
      // lawn and parking geometry intact. The long face on page
      // 468c68157665a5e9/21 needs more clearance at the cycle strip.
      const bay=col===0x436025&&(
        ((Math.abs(x+787)<.002||Math.abs(x+788)<.002)&&Math.abs(z+129)<.002)||
        (Math.abs(x+776.375)<.002&&Math.abs(z+128.5)<.002))
      const grass=col===0x99b761&&(
        (Math.abs(x+865.9)<.002&&Math.abs(z+144)<.002)||
        (Math.abs(x+862.8)<.002&&Math.abs(z+143.5)<.002)||
        (Math.abs(x+610)<.002&&Math.abs(z+125)<.002))
      if(bay||grass){
        const depth=bay&&x< -787.5?.065:.036
        const h=Math.round((s.height(x,z)-depth-oy)/q)
        if(h>=-32768&&h<p[i+1])p[i+1]=h
      }
    }else if(col===0x797b77||col===0xb5ad99||col===0xe2dfa9||col===0x868982){
      const d=z-axis(x),edge=half(x)-Math.abs(d),run=Math.min(x-west,east-x)
      if(edge<0&&!(run<3.72&&Math.abs(d)<3.91))continue
      const base=s.height(x,z)
      if(Math.abs(oy+p[i+1]*q-base)>.45)continue
      // The last survey triangles cross the ends of the asphalt. A full
      // 90 mm recess at their inner corners left 33 and 54 mm drops at
      // the west and east joins. Fit the same XYZ for road and paving
      // copies of each corner, retaining the original horizontal seams.
      if((col===0x797b77||col===0xb5ad99)&&Math.abs(d)<3.91&&
          (x<west+2.8||x>east-3.72)){
        // 45b12c1284970227/24 has a long northern edge. At the east
        // junction 037e9f67bcdd59ff/15 and ca30cdbbf41c911d/9 span
        // the crown and the falling southern shoulder separately.
        const inset=x<west+2.8 ? (d< -3.5 ? .0005 : .004) :
          d>3 ? .0155 : d< -3 ? .0065 : run<2 ? .0015 : .004
        // The two pages quantize at 1 mm and 0.5 mm with different
        // origins. Snap the shared height before encoding either copy.
        const y=Math.floor((base-inset)*1000+1e-6)/1000
        const h=Math.round((y-oy)/q)
        if(h>=-32768&&h<32768)p[i+1]=h
      }else if(edge>=0){
        p[i+1]-=Math.round(.09*clamp(Math.min(run,edge)*2)/q)
      }
    }
  }
}

// The avenue changes character at the Hongze Road junction. The light
// trunks on the lawn side are feather palms. Their opposite numbers are
// much larger banyans. Retain all original forest and hit-test identities.
// The two separate groups of cars have a clear gap at the path.
// Keep both tapers outside the four tyre patches of the end cars.
const bay=[-789.22,-786.7,-766.57,-764.05]
const pullout=(x:number)=>2.165*ease(clamp(Math.min((x-bay[0])/2.52,(bay[3]-x)/2.52)))
const offset=(x:number,side:number)=>half(x)+(side>0?pullout(x):0)
const avenueWash=(x:number)=>1.16+.045*Math.cos(x)
export function tree(x:number,z:number):[number,number,number,number,number,number]|undefined{
  const branch=activityTree(x,z)
  if(branch)return branch
  if(x< -906.5||x> -747||z< -164||z> -110)return
  // The two open pits at the west turn are separate from the palms.
  // Keep the trunk out of the cycling strip even where the return flares.
  if(Math.abs(x+762)<.04&&Math.abs(z+120.5)<.04)
    return [-759.47,axis(-759.47)+10.30,5.42,12.37,0,.012]
  if(Math.abs(x+793.2)<.04&&Math.abs(z+126.9)<.04)
    return [x,axis(x)+12.53,6.85,14.27,1,-.03]
  const t=z-axis(x),d=Math.abs(t)
  if(d<5.75||d>9.4||x> -753&&t<0)return
  if(t<0&&x> -828&&x< -812)return
  const wave=Math.cos(.696*x-.35),wave2=Math.sin(.364*x)
  const palm=t>0&&x> -836&&x< -757
  const purple=t>0&&x> -893&&x<=-880
  const banyan=!palm&&!purple&&(t<0||x< -898||x> -840)
  const r=palm?3.24+.29*wave:purple?5.27:banyan?7.84+wave*.88:6.01+.74*wave
  const h=palm?16.85+1.35*wave2:purple?10.96:banyan?14.55+1.88*wave2:12.4+1.3*wave2
  const depth=offset(x,t)+(palm?1.24:1.29)+.27*wave
  return [x,axis(x)+Math.sign(t)*depth,r,h,palm?5:purple?2:banyan?1:0,-.026]
}

// A short line of parked cars at the low side of the bend. Sample all
// four wheel patches. The verge and the pockets use the same offsets.
export function parking(s:SurfaceData):ParkedCar[]{
  // f0509–0512. The grey saloon's mirror, rear hub and lamp stay fixed.
  // The first three palms and yellow scooter tie its axle midpoint to
  // this shorter frontage. The measured 2.87 m wheelbase favours the sedan.
  const row=[[-769.17,0x696b6d,'fastback'],[-774.52,0x242a31,'fastback'],[-783.69,0x56595b,'sedan']] as const
  return row.map(([x,color,asset])=>{
    const sedan=asset==='sedan',z=axis(x)+5.99
    const [width,length,axle,w]=sedan?[1.853,5.008,1.393,.7815]:[1.837,4.838,1.36,.7735]
    // The plate faces east. The saloon's near hubs differ by 61 mm in Z.
    const yaw=Math.PI/2-Math.atan(sedan ? .061/2.87 : 3/72.86),dx=-Math.sin(yaw),dz=-Math.cos(yaw)
    const tyre=(u:number,v:number)=>{
      const t=x+dx*u-dz*v
      return course(s,t,z+dz*u+dx*v-axis(t))
    }
    const a=tyre(axle,-w),b=tyre(axle,w),c=tyre(-axle,-w),d=tyre(-axle,w)
    const slope=(a+b-c-d)/(4*axle),roll=(b+d-a-c)/(4*w)
    const y=(a+b+c+d)/4
    const p=(u:number,v:number,h:number):P=>[x+dx*u-dz*v,y+u*slope+v*roll+h,z+dz*u+dx*v]
    const end=sedan?2.37:2.29,side=sedan ? .89 : .88,corner=sedan?2.12:2.04
    const ring=[[-end,-.62],[-corner,-side],[corner,-side],[end,-.62],[end,.62],[corner,side],[-corner,side],[-end,.62]]
    const hull:number[]=[]
    for(let j=0;j<8;j++){
      const [u,v]=ring[j],[q,r]=ring[(j+1)%8]
      const a=p(u,v,-.12),b=p(q,r,-.12),c=p(q,r,1.27),d=p(u,v,1.27)
      hull.push(...a,...b,...c,...a,...c,...d)
    }
    return {asset,x,y,z,color,width,length,axle,w,yaw,tilt:Math.atan(slope),roll:Math.atan(roll),hull}
  })
}

export function paint(s:SurfaceData,heights:Map<number,number>){
  for(let i=0;i<s.trees.length;i+=6){
    const x=s.trees[i],d=Math.abs(s.trees[i+2]-axis(x))
    if(x> -905&&x< -755&&d>5.33&&d<9.4&&s.trees[i+5]!==5)heights.set(i/6,avenueWash(x))
    if(Math.abs(x+793.2)<.04&&Math.abs(d-12.53)<.04)heights.set(i/6,1.128)
  }
  paintActivityTrees(s,heights)
}

// f0454–0456 and f0490–0499. The short black and yellow cushions stop
// before the cycle strips. Both support and mesh share the profile knots.
const speed=-743.80,entry=-620.24,exit=-764.94
// Ease the two shoulders into the asphalt. The previous four knots
// created an abrupt 24% ramp that launched scooters at campus speed.
const radius=.72
const pads=[entry,speed,exit].flatMap(x=>Array.from({length:17},(_,i)=>x+radius*(i/8-1)))
const padDistance=(x:number)=>Math.min(Math.abs(x-speed),Math.abs(x-entry),Math.abs(x-exit))
const lanes=[-4.95,-3.51,-2.42,-1.18,0,1.18,2.42,3.51,4.95]
const banks=[-906,-829,-753.5,-679.05,-601.5]
const chalk=0xe5e3d7,amber=0xe2c467
function street(s:SurfaceData,x:number,d:number,h=0):P{
  const z=axis(x)+d
  const r=padDistance(x)/radius
  const bump=r<1?.012*(1+Math.cos(Math.PI*r))*ease(clamp((3.51-Math.abs(d))/.26)):0
  return [x,course(s,x,d)+bump+h,z]
}

function poles(m:Lot,from:number,to:number){
  for(const [,,,x,z,y] of sockets){
    if(x<from||x>=to||z> -125)continue
    const p=(d:number,h:number):P=>[x,y+h,z+d],white=0xd5d5cf
    m.pipe(p(0,-.10),p(0,.205),.115,0x8b8f8a,9,true)
    m.pipe(p(0,.20),p(0,.28),.092,white,9,true)
    // The central reach has shielded single arms. The ring and paired
    // arms are visible beyond the road junction, facing the library.
    if(x> -842&&x< -620)continue
    const side=z<-131?-1:1
    m.pipe(p(0,5.83),p(side*1.23,6.22),.041,white)
    m.beam(p(side*.91,6.115),p(side*1.39,6.25),.204,.071,white)
    const ring=(i:number)=>p(.23*Math.cos(i*Math.PI/7),5.555+.23*Math.sin(i*Math.PI/7))
    for(let i=0;i<14;i++)m.pipe(ring(i),ring(i+1),.032,white,5)
  }
}

type Write=(m:Lot,text:string,at:(u:number,v:number)=>P,ink:number,vertical?:boolean)=>void
// f0494–0498 and f0504–0516. The first row of palms stands in
// low beds with paved gaps. The taller forks are beyond the rail.
// X, Z, crown radius, height, species, collar height and base offset.
const bankside=[
  [-748.58,-126.04,7.37,14.68,1,0,.042],
  [-759.47,axis(-759.47)+5.71,5.96,12.81,0,1.073,-.012],
  [-774.61,-116.01,5.37,12.67,1,1.074,-.042],
  ...[-769.76,-780.94,-787.52].map((x,i)=>[x,axis(x)-6.11-.12*i,7.36+.23*i,14.36+.66*i,1,avenueWash(x),-.026]),
  ...[-787.63,-792.31,-796.64,-805.76].map((x,i)=>[x,axis(x)+offset(x,1)+1.04,3.14+.19*Math.sin(x),15.87+.46*i,5,0,-.026]),
  // Lawn edge and tree line behind the playing field. The two central
  // crowns are visible against the sky in all three views f0510–0512.
  [-786.19,-74.39,5.29,15.53,0,0,-.046],[-795.12,-79.91,6.14,13.51,1,0,-.046],
  [-805.35,-83.45,6.23,14.74,0,0,-.046],[-812.82,-87.64,7.61,16.45,1,0,-.046],
  [-818.26,-95.24,6.41,14.88,0,0,-.046]
]
export function crowns(s:SurfaceData,trees:{p:P;radius:number;h:number;code:number;white:number}[]){
  for(const [x,z,radius,h,code,white,lift] of bankside)
    trees.push({p:[x,s.height(x,z)+lift,z],radius,h,code,white})
}
const pockets=[-805.76,-801.9,-796.64,-792.31,-787.63,-784.5,-775.8,-767.2]
const lawnBed=(x:number)=>pockets.some(a=>Math.abs(x-a)<1.23)
function vergeDetails(s:SurfaceData,m:Lot|undefined,walls:number[]){
  const block=(p:(u:number,v:number,h:number)=>P,w:number,d:number,h:number)=>{
    const pts=[[-w,-d],[w,-d],[w,d],[-w,d]]
    for(let j=0;j<4;j++){
      const [u,v]=pts[j],[r,t]=pts[(j+1)%4]
      const a=p(u,v,-.12),b=p(r,t,-.12),c=p(r,t,h),e=p(u,v,h)
      walls.push(...a,...b,...c,...a,...c,...e)
    }
  }
  for(const [x,z,r,,code,white,lift] of bankside){
    const y=s.height(x,z)+lift,w=code===5?.116:.044*r
    block((u,v,h)=>[x+u,y+h,z+v],w,w,2.78)
    if(m&&code===1&&(z< -135||x> -750))banyanFlare(m,[x,y,z],r,white)
  }
  if(m){
    for(let i=0;i<s.trees.length;i+=6){
      const x=s.trees[i],z=s.trees[i+2]
      if(x> -799&&x< -757&&Math.abs(z-axis(x)+6.24)<.45&&s.trees[i+5]===1)
        banyanFlare(m,[x,s.trees[i+1],z],s.trees[i+3],avenueWash(x))
    }
    for(const a of pockets)for(let j=0;j<62;j++){
      const x=a+2.34*(m.rand()-.5),z=axis(x)+offset(x,1)+.26+2.19*m.rand()
      m.plant([x,s.height(x,z)+.022,z],.173+.152*m.rand(),j%3?3:2)
    }
  }
  // The yellow box and the white basket are side by side. A third,
  // blue, scooter faces the road in the next opening (f0514–0516).
  for(const [x,angle,hue] of [[-789.51,.34,0xd8dad6],[-790.55,.16,0xe2ae32],[-798.48,.43,0x4598af]]){
    const sn=Math.sin(angle),cs=Math.cos(angle)
    const p=(u:number,v:number,h:number):P=>{
      const a=x+cs*u+sn*v,z=axis(x)+6.276-sn*u+cs*v
      // The first paving course rises from the 129 mm kerb to the
      // 153 mm walk. The front tyres are still on this short ramp.
      const d=z-axis(a)-offset(a,1)
      return [a,s.height(a,z)+.127+.024*clamp((d-.188)/1.132)+h,z]
    }
    block(p,.228,.715,.973)
    if(!m)continue
    for(const v of [-.502,.502]){
      m.pipe(p(-.045,v,.219),p(.045,v,.219),.219,0x252725,14,true)
      m.pipe(p(-.051,v,.219),p(.051,v,.219),.124,0x878b84,10,true)
      m.pipe(p(0,v,.219),p(0,v*.52,v<0?1.008:.395),.034,0x414445,6)
    }
    scooter(m,p,hue,hue!==0xe2ae32,hue===0xe2ae32)
    m.beam(p(-.315,-.261,1.008),p(.315,-.261,1.008),.042,.044,0x343636)
    if(hue===0xe2ae32)m.beam(p(0,.18,.393),p(0,.49,.393),.382,.392,0xd7a032)
  }
}
function lawn(s:SurfaceData,lot:(p:P,label:string)=>Lot|undefined,place?:Place,write?:Write){
  // The sign in 04:08 is the corner of Hongze Road. The bank falls
  // behind the terrace, not across the paved cycle path.
  const m=lot([-789,1,-128],'华农洪泽路 · 草坪侧路口与护栏')
  const deck:number[]=[],walls:number[]=[]
  const rail=0x954937
  const face=(a:P,b:P,c:P,d:P)=>walls.push(...a,...b,...c,...a,...c,...d)
  const bed=(x:number)=>offset(x,1)+4.69
  const y=(x:number)=>s.height(x,axis(x)+bed(x))+.153
  const low=(x:number,d:number,h=0):P=>[x,y(x)+h-.018*d,axis(x)+bed(x)+d]
  const rim=(x:number,h=0)=>low(x,1.93,h)
  // The clipped railing ends clear the two sets of stairs down to the lawn.
  const steps=[-806.68,-787.87,-765.03]
  const cuts=[-830,-816.5,-812,...bay,-761,...steps.flatMap(v=>[v-1.4,v+1.4])].sort((a,b)=>a-b)
  for(let j=0;j<cuts.length-1;j++){
    const a=cuts[j],b=cuts[j+1],n=Math.ceil((b-a)/1.36)
    for(let i=0;i<n;i++){
      const u=a+(b-a)*i/n,v=a+(b-a)*(i+1)/n
      const A=low(u,0),B=low(v,0),C=low(v,2.02),D=low(u,2.02)
      deck.push(...A,...D,...C,...A,...C,...B)
      m?.quad(A,D,C,B,i%3===1?0xbdb7aa:0xc2bfb5,88)
      const toe=(p:P):P=>[p[0],s.height(p[0],p[2])-.18,p[2]]
      if(steps.some(x=>Math.abs((u+v)/2-x)<1.4))continue
      m?.quad(C,D,toe(D),toe(C),0xa4998b,104)
      face(toe(D),toe(C),rim(v,1.034),rim(u,1.034))
      if(!m)continue
      m.pipe(rim(u,-.05),rim(u,1.04),.037,rail)
      if(i+1===n)m.pipe(rim(v,-.05),rim(v,1.04),.037,rail)
      for(const h of [1.04,.79,.58,.37,.16])m.pipe(rim(u,h),rim(v,h),h===1.04?.038:.011,rail,6)
    }
  }
  for(const t of steps){
    const point=(x:number,d:number,w:number):P=>{
      const q=low(x,2.02)
      // Shallow ramp to grass where the platform finishes.
      const z=q[2]+d
      return [x,(1-w)*q[1]+w*(s.height(x,z)+.038),z]
    }
    for(let k=0;k<6;k++){
      const p=(side:number,i:number)=>point(t+side*1.4,i*.369,i/6)
      const a=p(-1,k),b=p(-1,k+1),c=p(1,k+1),d=p(1,k)
      deck.push(...a,...b,...c,...a,...c,...d)
      m?.quad(a,b,c,d,k%2?0xbab6ad:0xbebbb2,88)
      if(m)m.beam(b,c,.038,.014,0x908e87)
    }
  }
  // f0493–0497. The street name and the two cameras have separate
  // posts on the rounded return. The temporary cones are not kerbs.
  const corner:P=[-748.95,1.576,-125.08]
  const edge:P[]=[[-746,1.557,-127.076],[-747.65,1.587,-127.097]]
  for(let i=0;i<=10;i++){
    const a=i*Math.PI/20
    edge.push([corner[0]-1.94*Math.sin(a),1.577-.013*Math.sin(a),corner[2]-2.026*Math.cos(a)])
  }
  edge.push([-751.12,1.553,-123.38],[-751.35,1.476,-121.58],[-748.56,1.495,-121.58],
    [-746.9,1.599,-123.28],[-746,1.577,-125.4],edge[0])
  for(let i=1;i<edge.length;i++){
    const a=edge[i-1],b=edge[i]
    const inset=(p:P):P=>[p[0]+(corner[0]-p[0])*.078,p[1],p[2]+(corner[2]-p[2])*.078]
    const toe=(p:P):P=>[p[0],s.height(p[0],p[2])-.08,p[2]]
    const c=inset(b),d=inset(a)
    deck.push(...a,...b,...c,...a,...c,...d,...d,...c,...corner)
    m?.quad(a,b,c,d,0xc0bdb1,84)
    m?.tri(d,c,corner,0x788653,4)
    m?.quad(a,toe(a),toe(b),b,0x93958f,84)
  }
  const silver=0xcdcfcc
  // f0500/0502/0503: the two lower sleeves and the upper corners
  // fix the rake in plan. The panel is level across the sloping verge.
  const green=(v:number):[number,number]=>[-764.997+.69*v,-138.763+.18*v]
  const post=(v:number)=>{
    const [x,z]=green(v)
    return [x,z,.046,3.552-s.height(x,z)-.035]
  }
  for(const [x,z,r,h] of [[-749.84,-125.87,.041,1.946],[-750.33,-125.44,.053,3.51],
    [-759.88,-115.39,.028,1.84],post(-.5),post(.5)]){
    const g=x> -751?1.57:s.height(x,z)+(x< -760?.035:0)
    const p=(a:number,b:number,t:number):P=>[x+a,g+t,z+b]
    m?.pipe(p(0,0,-.055),p(0,0,h),r,0xbbbcb8,8,true)
    m?.pipe(p(0,0,-.06),p(0,0,.16),r*1.86,0x92938e,8,true)
    for(const side of [-1,1]){
      face(p(-r,r*side,-.08),p(r,r*side,-.08),p(r,r*side,h),p(-r,r*side,h))
      face(p(r*side,-r,-.08),p(r*side,r,-.08),p(r*side,r,h),p(r*side,-r,h))
    }
    if(!m)continue
    if(x< -760){
      for(const a of [2.565,3.303,3.455]){
        m.pipe(p(0,0,a-g-.006),p(0,0,a-g+.006),.049,0x5b5f5e,9)
        m.pipe(p(0,0,a-g+.006),p(0,0,a-g+.083),.049,silver,9)
      }
      continue
    }
    if(x> -750){
      const sign=(a:number,h:number,d=.063):P=>p(-a,-a*.164-d,h)
      const white=0xe2e3dc,blue=0x20548d
      m.pipe(p(0,0,1.465),p(0,0,1.708),.05,blue,9)
      m.beam(sign(-.523,1.786),sign(.523,1.786),.039,.314,white)
      m.beam(sign(-.519,1.836),sign(.519,1.836),.049,.207,blue)
      for(const side of [-1,1]){
        const t=side*.454
        m.pipe(sign(t,1.68,.083),sign(t,1.68,.089),.037,blue,8,true)
        m.pipe(sign(t-.023,1.68,.091),sign(t+.023,1.68,.091),.005,white,6)
        for(const h of [-.013,.013])m.pipe(sign(t+side*.021,1.68,.091),sign(t+side*.006,1.68+h,.091),.005,white,6)
      }
      write?.(m,'华 农 洪 泽 路',(u,v)=>sign((u-4)*.091,1.878+(.5-v)*.096,.092),0xf4f3f0)
      write?.(m,'HUANONG HONGZE LU',(u,v)=>sign((u-8)*.05,1.779+(.5-v)*.046,.092),0xf4f3f0)
    }else if(x> -751){
      m.box(p(.119,0,2.51),.135,.3,.174,silver)
      for(const t of [2.396,2.636,3.284])m.pipe(p(0,0,t-.009),p(0,0,t+.009),.063,0x646968,9)
      m.beam(p(0,0,3.392),p(-.807,0,3.392),.098,.091,silver)
      for(const [a,dx,dz] of [[-.381,.066,-.103],[-.733,-.095,-.073]]){
        m.box(p(a,0,3.458),.061,.087,.061,0x797e7d)
        m.beam(p(a-dx,0,3.529),p(a,dz,3.496),.106,.082,0xdededa)
        m.pipe(p(a,dz,3.496),p(a+dx*.15,dz*1.15,3.492),.037,0x292e2d,8,true)
      }
    }else{
      const red=0xa3383b
      m.pipe(p(0,0,1.77),p(0,-.049,1.77),.248,red,20,true)
      m.pipe(p(0,-.05,1.77),p(0,-.056,1.77),.207,0x224b83,20,true)
      for(const side of [-1,1])m.beam(p(-.154,-.06,1.77+side*.154),p(.154,-.06,1.77-side*.154),.014,.047,red)
      m.box(p(0,-.025,1.419),.532,.163,.034,0xe3e1d8)
    }
  }
  const board=(v:number,h:number,d=0):P=>{
    const [x,z]=green(v)
    return [x-.252*d,h,z+.968*d]
  }
  face(board(-.5,2.56),board(.5,2.56),board(.5,3.455),board(-.5,3.455))
  // f0500/0504 show both returns of the steel bin behind the first fork.
  const bin=(a:number,d:number,h:number):P=>{
    const x=-768.32+a,z=axis(x)-7.78+d
    return [x,s.height(x,z)+.153+h,z]
  }
  const ends=[[-.32,-.18],[-.32,.18],[.32,.18],[.32,-.18]]
  for(let j=0;j<4;j++){
    const [a,b]=ends[j],[c,d]=ends[(j+1)%4]
    face(bin(a,b,-.11),bin(c,d,-.11),bin(c,d,1.226),bin(a,b,1.226))
  }
  if(m){
    m.beam(board(-.5,3.007),board(.5,3.007),.043,.894,0x13845f)
    m.beam(board(.243,3.007),board(.5,3.007),.05,.894,silver)
    for(const h of [3.384,3.098,2.967])m.beam(board(-.4,h,.027),board(.236,h,.027),.004,.003,0x80ae98)
    const text=(label:string,h:number,u=-.375)=>write?.(m,label,(i,j)=>board(u+.041*i,h-.029*j,.031),0xe5ede2)
    text('黄河西路',3.435,.036)
    text('华山学生活动中心',3.304)
    text('水利与土木工程学院',3.245)
    text('电子工程学院',3.188)
    text('校史馆',3.135)
    text('第一教学楼',3.073)
    text('海洋学院',3.019)
    text('食品学院',2.944)
    text('第三教学楼',2.883)
    for(const [h,a] of [[3.242,Math.PI],[3.045,Math.PI*.75],[2.889,0]]){
      const p=(u:number,v:number)=>board(.331+(u*Math.cos(a)-v*Math.sin(a))/.713,h+u*Math.sin(a)+v*Math.cos(a),.032)
      for(const side of [-1,1])m.pipe(p(.033,0),p(.004,.028*side),.003,0x32604e,5)
      m.pipe(p(-.032,0),p(.033,0),.003,0x32604e,5)
    }
    m.beam(bin(-.307,0,.481),bin(.307,0,.481),.352,.926,0x666a66)
    m.beam(bin(-.313,0,1.211),bin(.313,0,1.211),.373,.049,0x9d9f98)
    for(const side of [-1,1]){
      m.beam(bin(.307*side,-.183,.615),bin(.307*side,.183,.615),.031,1.226,0x92968f)
      m.beam(bin(.146*side,.179,.796),bin(.212*side,.179,.796),.006,.083,side<0?0x576e56:0x338599)
    }
    write?.(m,'39',(u,v)=>bin((u-.5)*.046,.186,.833-.079*v),0xd6dbd3)
  }
  vergeDetails(s,m,walls)
  place?.('hs2-boulevard-lawn-deck',deck,true)
  place?.('hs2-boulevard-lawn-wall',walls)
}

// f0528–0541. The rail is behind the raised slab. Its end at the
// cabinet and the three spherical stops share the same paving datum.
// Keep the inherited tree pockets and the skewed 613986251.0 crossing.
const railStart=-873.93,railEnd=-856.86
const treeBed=(x:number)=>Math.min(Math.abs(x+872.4),Math.abs(x+854.8),Math.abs(x+845.8))
const pathGap=(x:number)=>ease(clamp((2.55-Math.abs(x+865.71))/1.29))
const ballGap=(x:number)=>ease(clamp(Math.min((x+854.6)/1.72,(-845.68-x)/1.67)))
const landing=(x:number)=>ease(clamp(Math.min((x+880.1)/5.2,(-841.28-x)/4.02)))
function southSlab(s:SurfaceData,x:number,d:number,old:P):P{
  const mix=landing(x)
  if(!mix)return old
  const pavement=street(s,x,4.95)[1]
  const opening=Math.max(ballGap(x),pathGap(x))
  const height=pavement+.113+.009*Math.min(d,3.57)
  const floor=s.height(x,axis(x)+9.64)+.009
  const ramp=Math.max(pavement+.003+(floor-pavement-.003)*d/4.69,s.height(x,old[2])+.012)
  const top=height+(ramp-height)*opening
  const bed=ease(clamp((2.2-treeBed(x))/.96))
  const soil=d===1.32||d===2.53?bed:0
  return [x,old[1]+mix*(1-soil)*(top-old[1]),old[2]]
}

function southRail(s:SurfaceData,lot:(p:P,label:string)=>Lot|undefined,place?:Place){
  const m=lot([-859,-1.5,-131],'黄河西路 · 桥栏与西侧路口')
  const walls:number[]=[]
  const face=(a:P,b:P,c:P,d:P)=>walls.push(...a,...b,...c,...a,...c,...d)
  const block=(p:P,w:number,d:number,h:number)=>{
    const at=(a:number,b:number,t:number):P=>[p[0]+a*w*.5,p[1]+t,p[2]+b*d*.5]
    for(const f of [-1,1]){
      face(at(-1,f,-.046),at(1,f,-.046),at(1,f,h),at(-1,f,h))
      face(at(f,-1,-.046),at(f,1,-.046),at(f,1,h),at(f,-1,h))
    }
  }
  const seat=(x:number,d:number):P=>southSlab(s,x,d,[x,0,axis(x)+4.95+d])
  const steel=0xbfc2bf
  for(const [left,right] of [[railStart,-867.15],[-864.28,railEnd]]){
    const n=Math.ceil((right-left)/1.225)
    const rail=(x:number,h:number):P=>{
      const q=seat(x,3.57)
      return [x,q[1]+h,q[2]]
    }
    for(let i=0;i<n;i++){
      const a=left+(right-left)*i/n,b=left+(right-left)*(i+1)/n
      face(rail(a,-.082),rail(b,-.082),rail(b,.903),rail(a,.903))
      if(!m)continue
      for(const x of i===0?[a,b]:[b]){
        m.pipe(rail(x,-.053),rail(x,.899),.024,steel,8)
        m.box(rail(x,.012),.087,.034,.107,0x999d9c)
      }
      m.pipe(rail(a,.887),rail(b,.887),.031,0xcdd0cb,8,true)
      m.pipe(rail(a,.124),rail(b,.124),.017,steel,6)
      for(let j=1;j<11;j++){
        const x=a+(b-a)*j/11
        m.pipe(rail(x,.124),rail(x,.89),.012,steel,5)
      }
    }
  }
  const cabinet=seat(-854.07,3.935)
  const panel=(x:number,y:number,z:number):P=>[cabinet[0]+x,cabinet[1]+y,cabinet[2]+z]
  block(cabinet,.906,.634,1.578)
  if(m){
    m.box(panel(0,-.009,0),.926,.171,.654,0x8c8983)
    m.box(panel(0,.807,0),.882,1.477,.601,0xd2d6d2)
    m.box(panel(0,1.569,0),.938,.051,.648,0xe0e2db)
    for(const f of [-1,1]){
      m.box(panel(.217*f,.81,-.305),.423,1.431,.021,0xe2e5e0)
      m.box(panel(.443*f,.81,0),.017,1.431,.568,0xdde0dd)
      m.box(panel(.452*f,.791,-.207),.015,.132,.028,0x545a59)
      for(let i=0;i<5;i++)m.box(panel(.215*f,.187+.018*i,-.321),.269,.008,.013,0x787873)
    }
    m.box(panel(-.057,.846,-.321),.015,.108,.019,0x696f70)
  }
  for(const x of [-847.16,-848.86,-851.02]){
    const p=seat(x,3.61)
    block(p,.431,.431,.499)
    if(!m)continue
    m.pipe([x,p[1]-.049,p[2]],[x,p[1]+.071,p[2]],.228,0x9d9b92,12,true)
    const ball=(i:number,j:number):P=>{
      const phi=(j/8-.5)*Math.PI,r=.232*Math.cos(phi),t=i*Math.PI/7
      return [x+r*Math.cos(t),p[1]+.284+.232*Math.sin(phi),p[2]+r*Math.sin(t)]
    }
    for(let i=0;i<14;i++)for(let j=0;j<8;j++){
      const a=ball(i,j),b=ball(i,j+1),c=ball(i+1,j+1),d=ball(i+1,j)
      const color=j<2?0x827f79:j<4?0x999a97:j<6?0xb3b4b1:0xc4c4bf
      if(!j)m.tri(a,b,c,color,104)
      else if(j===7)m.tri(a,b,d,color,104)
      else m.quad(a,b,c,d,color,104)
    }
  }
  place?.('hs2-boulevard-bridge-wall',walls)
}

export function build(s:SurfaceData,lot:(p:P,label:string)=>Lot|undefined,place?:Place,write?:Write){
  lawn(s,lot,place,write)
  if(place)for(const [x,z,,u,v] of sockets){
    const old=s.pages.get(s.cell(x,z))?.find(row=>row.kind==='wall-urban_near'&&row.z===-160)
    const cell=s.cell(u,v)
    if(!old||cell===s.cell(x,z))continue
    const rows=s.pages.get(cell)??[]
    if(!rows.includes(old)){rows.push(old);s.pages.set(cell,rows)}
  }
  for(let block=0;block<banks.length-1;block++){
    const a=banks[block],b=banks[block+1],x0=(a+b)/2
    const m=lot([x0,1,axis(x0)],'黄河西路 · '+['弯道','第一教学楼','林荫道','食品学院'][block])
    const deck:number[]=[]
    const top=(a:P,b:P,c:P,d:P,ink:number,kind=107)=>{
      if(m)m.quad(a,b,c,d,ink,kind)
      else deck.push(...a,...b,...c,...a,...c,...d)
    }
    // f0494–0498. The sloping return between the two open tree pits
    // is continuous. Keep the masonry, inset and soil on the same deck.
    const well=(a:P,b:P,c:P,d:P)=>{
      const inset=(p:P,q:P,f:number,h:number):P=>[p[0]+f*(q[0]-p[0]),p[1]+f*(q[1]-p[1])-h,p[2]+f*(q[2]-p[2])]
      const corners=[a,b,c,d]
      const rim=corners.map((p,i)=>inset(p,corners[(i+2)%4],.081,0))
      const soil=corners.map((p,i)=>{
        const q=inset(p,corners[(i+2)%4],.113,.068)
        q[1]=Math.max(q[1],s.height(q[0],q[2])+.012)
        return q
      })
      for(let i=0;i<4;i++){
        const j=(i+1)%4
        top(corners[i],corners[j],rim[j],rim[i],0xada896,84)
        top(rim[i],rim[j],soil[j],soil[i],0x8e8675,84)
      }
      top(soil[0],soil[1],soil[2],soil[3],0x80694f,4)
    }
    const anchors=[west+5,east-5,-902,-895,-890,-866.77,-844.79,-827.003,-822,-812.704,-803,-756,-744.76,-739.3,
      ...bay,...pockets.flatMap(a=>[a-1.23,a+1.23]),-761,-760.14,-758.8,-757.89,-750.74,-691.2,-679.3,-612.2,-609.73,...pads]
    const marks=[a,...anchors.filter(x=>x>a&&x<b).sort((u,v)=>u-v),b]
    for(let seg=1;seg<marks.length;seg++){
      const l=marks[seg-1],r=marks[seg],n=Math.ceil((r-l)/.91)
      for(let i=0;i<n;i++){
        const u=l+(r-l)*i/n,v=l+(r-l)*(i+1)/n,x=(u+v)/2
        const ridge=padDistance(x)<radius
        const cut=ridge?[-4.95,-3.51,-3.25,-2.42,-1.18,0,1.18,2.42,3.25,3.51,4.95]:
          x> -612.2?[-4.95,-4.60,-4.24,-3.86,-3.51,-2.42,-1.18,0,1.18,2.42,3.51,3.86,4.24,4.60,4.95]:lanes
        const at=(t:number,d:number)=>street(s,t,d*half(t)/4.95)
        for(let k=1;k<cut.length;k++){
          const lo=cut[k-1],hi=cut[k],pad=ridge&&lo>=-3.51&&hi<=3.51
          top(at(u,lo),at(u,hi),at(v,hi),at(v,lo),pad?0x373739:0x64696d)
        }
        if(ridge&&m)for(let k=0;k<4;k++){
          const d=-2.748+1.604*k,e=d+.684
          m.quad(street(s,u,d,.007),street(s,u,e,.007),street(s,v,e,.007),street(s,v,d,.007),0xefb83a)
        }
        // Continue the asphalt over the 24 mm reveal at Hongze Road.
        // End on the inherited side street without a second kerb.
        if(x> -757.89&&x< -750.74){
          const mouth=(x:number,d:number):P=>{
            const z=axis(x)+4.95+d,edge=street(s,x,4.95)
            const lift=edge[1]-s.height(x,edge[2])
            return [x,s.height(x,z)+lift*(1-ease(d/1.76)),z]
          }
          for(let j=0;j<4;j++){
            const l=j*.44,r=l+.44
            top(mouth(u,l),mouth(u,r),mouth(v,r),mouth(v,l),0x64696d)
          }
        }
        // East of this crossing the individual departments own both
        // footways. Leave the two drop kerbs and the cross street open.
        if(x< -902||x> -756)continue
        for(const side of [-1,1]){
          if(side<0&&x> -822&&x< -803)continue
          // The south channel is skewed, its western return begins
          // beyond the through lane and swings towards the lawn.
          if(side>0&&x> -758.8)continue
          const verge=(t:number,d:number,h:number):P=>{
            const z=axis(t)+side*(offset(t,side)+d)
            return [t,s.height(t,z)+h,z]
          }
          const lip=(t:number)=>.028+.101*clamp(Math.min((t+902)/2,((side>0?-757.84:-756)-t)/1.8,side>0?(Math.abs(t+865.7)-1.16)/1.2:1))
          if(side>0&&pullout(x)>0){
            const a=street(s,u,4.95),b=street(s,v,4.95),c=street(s,v,offset(v,1)),d=street(s,u,offset(u,1))
            const tri=(l:P,r:P,q:P)=>{
              if(m)m.tri(l,r,q,0x666b6e,107)
              else deck.push(...l,...r,...q)
            }
            if(pullout(v)>.001)tri(a,c,b)
            if(pullout(u)>.001)tri(a,d,c)
          }
          const grade=(x:number,d:number,h:number)=>{
            const p=verge(x,d,h)
            return side>0?southSlab(s,x,d,p):p
          }
          const A=grade(u,0,lip(u)),B=grade(v,0,lip(v)),C=grade(v,.188,lip(v)),D=grade(u,.188,lip(u))
          top(A,B,C,D,i%4?0xc5c4ba:0xcac9bf,84)
          if(m){
            m.quad(A,B,verge(v,0,-.11),verge(u,0,-.11),0x93938c,84)
            m.quad(D,C,verge(v,.188,-.08),verge(u,.188,-.08),0xa09e93,84)
          }
          const walk=(t:number)=>.046+.107*clamp(Math.min((t+902)/3,(-756-t)/2.4))
          const offsets=[.188,1.32,2.53,2.67,3.57,4.69]
          const turn=side>0&&x> -764.05
          const islands=side>0&&x> -806.99&&x< -765.97
          const opening=islands&&!lawnBed(x)
          if(m&&opening)for(const t of [u,v]){
            if(!pockets.some(a=>Math.abs(Math.abs(t-a)-1.23)<.001))continue
            const rim=(d:number,h:number)=>grade(t,d,h)
            m.tri(rim(.188,lip(t)),rim(1.32,.035),rim(1.32,walk(t)),0xa9a697,84)
            m.quad(rim(1.32,.035),rim(2.53,.035),rim(2.53,walk(t)),rim(1.32,walk(t)),0xa9a697,84)
            m.tri(rim(2.53,.035),rim(2.67,walk(t)),rim(2.53,walk(t)),0xa9a697,84)
          }
          for(let j=1;j<offsets.length;j++){
            const h=(t:number,d:number)=>{
              if(d<.19)return lip(t)
              if(opening)return walk(t)
              const old=d<2.6?.035:walk(t)
              if(!turn||d>=4.69)return old
              const mix=ease(clamp((t+764.05)/1.64))
              const ramp=ease(clamp((t+760.85)/2.05))*ease(clamp((4.69-d)/1.27))*ease(clamp((d-.58)/1.38))
              return old+mix*(walk(t)-.131*ramp-old)
            }
            const p=(t:number,d:number)=>grade(t,d,h(t,d))
            const lo=offsets[j-1],hi=offsets[j]
            if(turn&&x> -760.14&&j===1){
              if(u===-760.14)well(p(u,lo),p(-758.8,lo),p(-758.8,hi),p(u,hi))
              continue
            }
            const grass=j<=2&&(!turn||x< -763.23)&&!opening&&(side<0||landing(x)<.5||treeBed(x)<1.46)
            top(p(u,lo),p(v,lo),p(v,hi),p(u,hi),grass?0x859358:j===3?0xb7b7a9:0xc4bfb1,grass?4:88)
          }
          if(turn&&x> -761){
            const back=(t:number,d:number):P=>{
              const [a,y,z]=grade(t,4.69,walk(t))
              return [a,y-.018*d,z+d]
            }
            if(x< -760.14)top(back(u,0),back(v,0),back(v,1.332),back(u,1.332),0xc4bfb1,88)
            else if(u===-760.14)well(back(u,0),back(-758.8,0),back(-758.8,1.332),back(u,1.332))
            top(back(u,1.332),back(v,1.332),back(v,2.02),back(u,2.02),0xbebbb2,88)
            m?.quad(back(u,2.02),back(v,2.02),verge(v,6.71,-.18),verge(u,6.71,-.18),0x99978c,84)
            if(v===-758.8)m?.quad(back(v,0),back(v,2.02),verge(v,6.71,-.18),verge(v,4.69,-.11),0x99978c,84)
          }
          if(m){
            if(!turn||x< -761)m.quad(grade(u,4.69,walk(u)),grade(v,4.69,walk(v)),verge(v,4.69,-.11),verge(u,4.69,-.11),0x99978c,84)
            if(i%2===0)m.beam(A,D,.012,.013,0x777872)
          }
        }
      }
    }
    if(deck.length)place?.('hs2-boulevard-deck-'+block,deck,true)
    if(!m)continue
    poles(m,a,b)
    // Paint in short projected quads so changes of grade at the crest do
    // not let stripes hover above the surface or disappear below it.
    const stripe=(l:number,r:number,d:number,w:number,ink:number)=>{
      if(l>=r||l>=b||r<=a)return
      const x1=Math.max(l,a),x2=Math.min(r,b),n=Math.ceil((x2-x1)/.64)
      const p=(i:number,dir:number)=>street(s,x1+(x2-x1)*i/n,d+dir*w/2,.009)
      for(let i=0;i<n;i++)m.quad(p(i,-1),p(i,1),p(i+1,1),p(i+1,-1),ink)
    }
    stripe(-898.2,-870.6,0,.123,amber)
    for(let x=-868.07;x< -832;x+=7.55)stripe(x,x+3.17,0,.12,amber)
    stripe(-830.32,exit-radius-.026,0,.123,amber)
    stripe(exit+radius+.026,-756,0,.123,amber)
    for(let x=-741.25;x< -613;x+=7.55){
      stripe(x,Math.min(x+3.17,entry-radius-.026),0,.12,amber)
      stripe(Math.max(x,entry+radius+.026),x+3.17,0,.12,amber)
    }
    for(const side of [-1,1]){
      const d=side*3.51
      stripe(-894.8,-856.44,d,.102,chalk)
      stripe(-848.86,-756.23,d,.102,chalk)
      stripe(-746.84,speed-radius-.035,d,.102,chalk)
      // f0470–0476. The Food side has its own dashed run. The short
      // marks leave a gap at both ends before the continuous line.
      const start=side<0?-690.78:-692.21,end=side<0?-668.51:-669.13
      stripe(speed+radius+.035,start,d,.102,chalk)
      stripe(end,-611.18,d,.102,chalk)
      for(const [from,to,pitch,len] of [[-856.44,-848.86,1.96,1.06],
        [start,end,side<0?1.99:1.96,side<0?1.03:1.06]]){
        for(let x=from+.95;x<to-.55;x+=pitch)stripe(x,Math.min(x+len,to),d,.11,chalk)
      }
    }
    // Four narrow bands share a single end at each white line (f0539–0542).
    for(const x of [-862.24,-861.27,-860.08,-858.85]){
      for(let d=-3.44;d<3.45;d+=.68)stripe(x,x+.118,d+.32,.686,0xe6d599)
    }
    for(let i=0;i<11;i++)stripe(-764.05,-760.86,-4.21+i*.84,.397,chalk)
    for(const x of [-760.75,-760.29])stripe(x,x+.188,0,.82,amber)
    for(let x=-885.3;x< -759;x+=16.77){
      if(x<a||x>=b)continue
      const at=(t:number,d:number)=>street(s,x+t,-d,.009)
      m.quad(at(0,4.42),at(.64,4.42),at(.64,4.81),at(0,4.81),0x686866)
      for(let i=0;i<10;i++){
        const t=i*.061+.031
        m.quad(at(t,4.445),at(t+.033,4.445),at(t+.033,4.79),at(t,4.79),0x343636)
      }
    }
  }
  southRail(s,lot,place)
  activityWalk(s,lot,place)
}
export function pavement(s:SurfaceData,x:number,z:number){
  if(x> -924&&x< -900&&z< -140&&z> -260)
    return s.levels(x,z).find(q=>q.id.startsWith('surface.hs2-boulevard-')&&q.id.includes('-deck'))?.y
  if(x<west||x>east||Math.abs(z-axis(x))>14+pullout(x))return
  return s.levels(x,z).find(q=>q.id.startsWith('surface.hs2-boulevard-')&&q.id.includes('-deck'))?.y
}
