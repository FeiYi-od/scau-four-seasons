// SPDX-License-Identifier: MIT
// Zǐwēi West Road and Yuehan Road, film 01:44–03:45. All measurements
// below are in the campus X,Y,Z frame. Locate the three porches by their
// existing footprint corners, not by the approximate camera timestamps.
import type {ContactPage,SurfaceData} from './surface'
import type {Point as P} from './xiyuanWest'
import type {Lot} from '../view/xiyuanWest'
import type {Place} from './huashanGate'
import type {ParkedCar} from './huashanParking'
import type {Group,Mesh,BufferGeometry} from 'three'
import type {WestGrade} from './xiyuanWest'
import {onRoad} from './huashanAvenue'

type Lots=(pivot:P,label:string)=>Lot|undefined
type Write=(m:Lot,text:string,at:Plane,ink:number,vertical?:boolean)=>void
type XY=[number,number]
type Plane=(a:number,b:number)=>P
const lerp=(a:number,b:number,t:number)=>a+(b-a)*t
const clamp=(t:number)=>Math.max(0,Math.min(t,1))
const ease=(t:number)=>{t=clamp(t);return t*t*(3-2*t)}
const lift=([x,y,z]:P,h:number):P=>[x,y+h,z]
const pi=Math.PI
const red=0xa87268,granite=0xb8b8ad,porcelain=0xe1dfd6,metal=0x464f4e
const glass=[0x48646c,0x57727a,0x3c5159,0x739096,0x486268,0x657e85]
const sash=0xd8d9d1

// A placement covers just one parcel. Long diagonal runs therefore never
// create a contact page across the intervening blocks of the district.
function site(m:Lot|undefined,name:string,place?:Place){
  const deck:number[]=[],walls:number[]=[],tops:number[]=[]
  function floor(a:P,b:P,c:P,d:P,ink:number,kind=88){
    // Each return can run clockwise or anticlockwise. Preserve the AC
    // diagonal and orient both displayed facets as their contact faces.
    if(m){
      const face=(u:P,v:P)=>{
        if((u[2]-a[2])*(v[0]-a[0])<(u[0]-a[0])*(v[2]-a[2]))m.tri(a,v,u,ink,kind)
        else m.tri(a,u,v,ink,kind)
      }
      face(b,c);face(c,d)
    }
    if(place)deck.push(...a,...b,...c,...a,...c,...d)
  }
  function wall(a:P,b:P,c:P,d:P,ink?:number,kind=105){
    if(ink!==undefined)m?.quad(a,b,c,d,ink,kind)
    if(place)walls.push(...a,...b,...c,...a,...c,...d)
  }
  function block(a:P,b:P,h:number){
    wall(a,b,lift(b,h),lift(a,h))
  }
  function end(){
    // Keep the upward normal on all pedestrian supports, even where
    // the same strip is traversed in opposite directions on two banks.
    for(let i=0;i<deck.length;i+=9){
      const u=deck[i+3]-deck[i],v=deck[i+5]-deck[i+2]
      const a=deck[i+6]-deck[i],b=deck[i+8]-deck[i+2]
      if(v*a-u*b<0)for(let j=i+3;j<i+6;j++){
        const t=deck[j];deck[j]=deck[j+3];deck[j+3]=t
      }
    }
    if(deck.length)place?.('hs2-east-'+name+'-deck',deck,true)
    if(walls.length)place?.('hs2-east-'+name+'-wall',walls)
    if(tops.length)place?.('hs2-east-'+name+'-roof',tops,true)
  }
  return {m,deck,walls,tops,floor,wall,block,end}
}
type Site=ReturnType<typeof site>
function panel(m:Lot,p:Plane,l:number,r:number,b:number,t:number,c:number,k=105){
  m.quad(p(l,b),p(r,b),p(r,t),p(l,t),c,k)
}
function rail(m:Lot,a:P,b:P,high:number,ink:number,bars=4){
  const n=Math.ceil(Math.hypot(b[0]-a[0],b[2]-a[2])/1.35)
  for(let j=0;j<=bars;j++){
    const h=lerp(.115,high,j/bars)
    m.beam(lift(a,h),lift(b,h),j===bars?.062:.032,j===bars?.055:.028,ink)
  }
  for(let i=0;i<=n;i++){
    const p:P=[lerp(a[0],b[0],i/n),lerp(a[1],b[1],i/n),lerp(a[2],b[2],i/n)]
    m.box(lift(p,high/2),.048,high,.048,ink)
  }
}
function column(g:Site,a:P,h:number,r:number){
  const {m}=g
  if(m){
    const finish=m.finishKind
    m.finishKind=105
    m.pipe(a,lift(a,h),r,0xeeeae2,16,true)
    m.pipe(a,lift(a,.116),r+.018,0x393b38,16,true)
    for(let y=1.15;y<h-.1;y+=1.16)m.pipe(lift(a,y),lift(a,y+.021),r+.008,0x626359,16)
    m.finishKind=finish
  }
  const p=(t:number):P=>[a[0]+Math.cos(t)*r,a[1]-.054,a[2]+Math.sin(t)*r]
  for(let i=0;i<8;i++)g.block(p(i*pi/4),p((i+1)*pi/4),h)
}

// Local axes of the L-shaped recess in 8503654. U runs along the
// window wall, V along the pair of grey doors, both out of the corner.
const co=.985634725,si=.168891057
const lab=(u:number,v:number,y:number):P=>[-905.26+co*u-si*v,y,-547.51-si*u-co*v]
const labLevel=5.137
// Station and right-hand offset on the first straight of 613986261.0.
const dx=.638736456,dz=.76942559
const edge=(s:number,t:number):XY=>[-901.65+dx*s-dz*t,-600.31+dz*s+dx*t]
const labFrame=(x:number,z:number):XY=>[(x+901.65)*dx+(z+600.31)*dz,-(x+901.65)*dz+(z+600.31)*dx]
// Offset the first paving seam from the lane boundary. A coincident
// edge made alternating tyre samples switch between cobbles and asphalt.
const northEdge=(x:number)=>-465.62+(x+761.65)*25.56/83.92+3.686*Math.hypot(1,25.56/83.92)
const courtX=-726.5,courtLevel=3.314,courtRise=3.912
const courtMouth=7.314,stairHalf=2.476,courtToe=-424.54
const courtRun=8.16,courtBack=-413.24,courtRear=-411.44
const courtPitch=2.675,courtBands=10
const hallZ=-263.15,hallFloor=-.246,hallToe=hallFloor-.75
const avenueEdge=(z:number)=>-595.91+(z+266.52)*.24/41.9-3.686
const lakeAxis=(z:number)=>-596.3+(z+335.44)*(z< -335.44?.52/93.1:.23/40.27)
const palmAxis=(z:number)=>-600.91+(z+168.46)*(z< -168.46?-4.96/19.75:.60/25.74)
const parkingY=(x:number,z:number)=>x< -598?-.536+.0241*(z+185)-.0049*(x+608):-.949+.0214*(z+185)-.014*(x+589)

// The stone landing starts at x=-596.3 with its corners at -1.470 and
// -1.462. Tie both lanes into the unedited slab over seven 2 m sections.
// Columns run west to east, x=-600..-592. Values are centimetres.
const abutment=[
  [-156,-156,-156,-156,-157],[-155,-154,-153,-153,-154],
  [-154,-152,-149,-150,-150],[-152,-150,-147,-146,-146],
  [-151,-149,-146,-145,-145],[-150,-149,-148,-148,-149],
  [-149,-149,-149,-149,-150]
]
// F0365–0381. The straight approaches the bridge on a shallow grade.
// Keep the signed stone landing and both ends of the wet bank fixed.
// The bed rises once, without a second crest in front of the abutment.
export const approachArea=(x:number,z:number)=>x> -604&&x< -589&&z> -432&&z< -346
function approachWeight(x:number,z:number){
  const edge=ease((6.49-Math.abs(x-lakeAxis(z)))/2.5)
  return edge*ease((z+432)/8)*ease((-346-z)/7)
}
export const approachFine=(x:number,z:number,h:number)=>Math.round(h*(1-approachWeight(x,z)))
// Preserve the bridge, wet cells and the slopes beyond retaining faces.
export function grade(x:number,z:number,old:number){
  if(approachArea(x,z)){
    const road=-2.04+.505*ease((z+414)/61)
    return lerp(old,road,approachWeight(x,z))
  }
  if(x> -880&&x< -840&&z> -558&&z< -516){
    const [s,t]=labFrame(x,z)
    const w=ease((s-55.47)/2.5)*ease((97.354-s)/3.76)*ease((t-4.019)/1.17)*ease((14.275-t)/2.916)
    // The oblique shoulder straddles a 2 m terrain cell. Preserve its
    // crossfall when cutting back the soil below the stone retaining wall.
    const foot=4.167+.127*ease((s-58)/12)
    const shoulder=Math.min(4.516,4.357+.011*(s-55))
    const cut=lerp(lerp(shoulder,foot,ease((t-5.98)/2.03)),5.023-.698*ease((s-77)/8),ease((t-9.23)/2.097))
    old=lerp(old,Math.min(old,cut),w)
  }
  if(x> -879&&x< -831&&z> -547&&z< -501){
    const [i,t]=labFrame(x,z)
    if(i>67.12&&i<108.83&&t>4&&t<23.81){
      const w=ease((i-67.12)/4.3)*ease((108.83-i)/5.2)*ease((t-5.53)/2.14)*ease((23.81-t)/4.35)
      const terrace=6.069-1.598*ease((i-96.52)/7.91)
      const toe=4.293+.117*ease((i-99)/5)
      const ramp=clamp((t-5.64)/9.02)
      const beneath=lerp(toe,terrace,ramp*(.763+.237*ramp))
      const under=lerp(lerp(toe,terrace,ease((t-9.5)/5.45)),beneath,
        ease((i-71.77)/2.64)*ease((84.22-i)/2.67))
      old=lerp(old,Math.min(old,under),w)
    }
  }
  if(x> -622&&x< -606&&z> -192&&z< -166){
    const w=ease((x+622)/3.4)*ease((-606.31-x)/1.55)*ease((z+192)/3.9)*ease((-166-z)/4.4)
    return lerp(old,Math.min(old,parkingY(x,z)-.214),w)
  }
  if(x> -614&&x< -607&&z> -356&&z< -308&&x<lakeAxis(z)-7.2){
    const w=ease((-606.4-x)/3.2)*ease((x+613.99)/2.6)*ease((z+356)/2)*ease((-308-z)/2)
    return lerp(old,Math.min(old,-1.35+.0066*(z+340)),w)
  }
  if(x> -916&&x< -862&&z> -597&&z< -535){
    const [s,t]=labFrame(x,z)
    const u=(x+905.26)*co-(z+547.51)*si,v=-(x+905.26)*si-(z+547.51)*co
    const w=ease((s+.65)/3.6)*ease((63.5-s)/4.1)*ease((t-4.01)/1.55)*ease((u+6.2)/4)*ease((v+13.8)/4)
    // Keep the outer row of the oblique grid close to road grade until
    // the foot of the wall. The grade eases off at each driveway.
    const rise=.155*ease((17-s)/16)+.057*ease((s-9)/11)*ease((57.5-s)/4)
    const shoulder=3.28+.0191*s+rise*ease((7.77-t)/1.8)
    const cut=lerp(shoulder,labLevel-.31,ease((t-9.96)/2.81))
    // Bed the first sloping pavement in the subgrade. The last strip
    // against the roadway keeps its original shoulder elevation.
    const apron=ease((s-4.72)/1.94)*ease((11.481-s)/1.989)*ease((t-4.08)/1.726)*ease((15.03-t)/2.02)
    const bed=lerp(3.288+.0191*s,labLevel,clamp((t-3.612)/8.938))-.156
    return lerp(lerp(old,Math.min(old,cut),w),bed,apron)
  }
  if(x> -747&&x< -707&&z> -463&&z< -409.2){
    const d=z-northEdge(x),r=Math.abs(x-courtX)
    const w=ease((17.4-r)/4.27)*ease((d-1.61)/2.52)*ease((-409.2-z)/3.28)
    return lerp(old,Math.min(old,courtLevel-.29),w)
  }
  if(x> -641&&x< -599&&z> -288&&z< -219){
    const d=avenueEdge(z)-x
    const wing=ease((z+287)/4)*ease((-219-z)/5)
    const inHall=ease((12.74-Math.abs(z-hallZ))/3.61)
    const front=ease((x+625)/4.6)
    const recess=ease((x+641)/4.22)*ease((12.1-Math.abs(z-hallZ))/3.04)
    const w=Math.max(front,recess)*ease((d-.43)/2.35)*wing
    const target=lerp(-.98,hallToe-.483,inHall)
    return lerp(old,Math.min(old,target),w)
  }
  return old
}

// Preserve the mapped tree identities. Original trees in the paved
// courtyards are redistributed to the verge seen on either side of the
// entrances. The last group follows the palm row south of the island.
const moves=[
  [-904.4,-592.8,...edge(4.027,4.682),5.27,12.91,1],
  [-882.5,-588.5,-882.5,-588.5,5.07,11.35,0],
  [-876.9,-581.8,-876.9,-581.8,5.28,11.45,0],
  [-898.7,-586.1,...edge(13.08,5.191),5.12,13.54,1],
  [-897.1,-569.3,...edge(17.39,5.26),5.19,12.51,1],
  [-898.3,-560.7,...edge(43.4,5.28),5.02,12.29,1],
  [-890.9,-563.2,...edge(48.38,5.23),6.26,13.38,1],
  [-901.17,-553.33,...edge(86.62,5.31),5.64,13.15,1],
  [-894.25,-555.63,...edge(26.26,5.29),5.84,14.26,1],
  [-901.4,-575.7,...edge(69.12,5.24),6.06,13.6,1],
  [-881.8,-566.2,...edge(37.21,5.21),5.48,13.16,1],
  [-887.5,-572.9,...edge(31.59,5.19),5.43,12.7,1],
  [-870.6,-553,...edge(60.12,5.32),5.18,12.6,1],
  [-865,-546.3,...edge(64.65,5.27),5.36,12.51,1],
  [-859.3,-539.7,...edge(73.68,5.27),5.29,12.72,1],
  [-853.7,-533,...edge(82.39,5.32),5.51,13.84,1],
  [-848.1,-526.4,...edge(90.89,5.21),5.23,12.81,1],
  [-848.8,-548.6,-848.8,-548.6,5.72,13.24,1],
  // Re-use the two mapped rows through the turn. The laboratory side
  // is a line of old whitewashed trunks in 257–281, not flowering trees.
  [-842.5,-519.8,-842.03,-520.51,6.02,13.37,1],
  [-836.8,-513.1,-837.12,-514.51,6.52,14.28,1],
  [-831.2,-506.5,-831.31,-506.25,5.81,13.09,1],
  [-825.6,-499.9,-825.91,-501.15,6.41,14.65,1],
  [-820.2,-493.3,-818.58,-494.07,6.78,14.12,1],
  [-807,-479.6,-807.26,-482.11,6.12,14.35,1],
  [-800.1,-474.3,-802.15,-477.31,6.71,13.89,1],
  [-791.1,-468.2,-795.54,-473.22,6.35,13.95,1],
  [-782.9,-465.4,-787.19,-468.63,6.73,14.82,1],
  [-774.6,-462.6,-779.16,-465.763,5.91,14.85,1],
  [-766.4,-459.9,-770.81,-463.12,6.32,13.82,1],
  [-757.9,-457.2,-761.82,-460.34,5.82,13.51,1],
  [-749.6,-454.7,-752.17,-457.4,6.24,13.36,1],
  [-806.7,-458.6,-831.18,-527.79,6.17,13.86,1],
  [-791.8,-485.4,-793.66,-488.27,6.24,14.15,1],
  [-781,-455.4,-781.73,-480.46,5.89,13.62,0],
  [-792.4,-449.4,-824.1,-519.26,5.88,13.62,1],
  [-784.3,-446,-816.22,-510.05,5.91,14.32,1],
  [-831.1,-475,-809.33,-503.42,6.17,15.34,1],
  [-835.4,-481,-802.45,-495.21,5.93,13.87,0],
  [-893.1,-579.5,...edge(21.4,5.25),5.32,13.36,1],
  // f0246–250: the close pair stands beyond the lowered drive, on the
  // raised island. Keep the same source trunk, root and whitewash id.
  [-876.2,-559.6,...edge(84.55,4.837),5.72,13.16,1],
  [-730.04,-431.98,-745.62,-453.19,5.14,12.1,1],
  [-740.05,-435.62,-744.2,-449.24,5.12,11.93,1],
  [-740.2,-443,-705.04,-441.27,4.81,11.25,1],
  [-732.9,-449.6,-738.62,-450.67,5.19,12.34,1],
  [-724.6,-447.1,-712.42,-442.31,5.08,12.26,1],
  [-716.3,-444.6,-715.657,-443.254,4.56,11.24,1],
  // The art parcel transplants the same stock before the film pass.
  [-613.9,-258.5,-607.22,-281.47,5.34,12.29,1],
  [-610.6,-256.55,-607.22,-281.47,5.34,12.29,1],
  [-603.9,-260.4,-602.81,-274.43,5.03,12.43,1],
  [-604,-269.1,-602.63,-246.92,5.42,13.71,1],
  [-603.9,-251.7,-604.03,-229.73,4.38,11.36,1],
  [-585.7,-184,-581.21,-185.73,4.13,9.197,0],
  [-604.7,-186.3,-603.658,-186.84,3.746,13.86,5],
  [-612.5,-194.6,-612.5,-194.6,4.91,11.8,0],
  [-618.8,-198.4,-618.8,-198.4,5.42,12.47,1],
  [-601.7,-203.4,-602.68,-206.41,4.72,11.68,1],
  [-606.8,-177.9,-605.11,-177.85,3.66,13.26,5],
  [-608.9,-167.2,-607.21,-167.24,3.43,13.51,5],
  [-608.7,-158.5,-607.09,-158.22,3.73,14.15,5],
  [-608.5,-149.8,-606.85,-149.61,3.47,13.68,5]
]
export function tree(x:number,z:number):[number,number,number,number,number]|undefined{
  if(x< -905||x> -585||z< -595||z> -145)return
  // The two rows on 852603767 are clear in the reverse sweep at 03:41.
  if(z> -183&&z< -147&&Math.abs(x-palmAxis(z)-8)<.366){
    return [palmAxis(z)+4.985,z,3.613+.163*Math.cos(z),13.894+.77*Math.sin(z),5]
  }
  if(z> -411&&z< -300){
    const a=lakeAxis(z),d=x-a
    if(Math.abs(d+8)<.067){
      const step=Math.round((z+408.3)/8.7)
      return [a-4.577,z,5.39+.68*Math.sin(step*2.42),12.8+1.25*Math.cos(step*1.82),1]
    }
    // Only the existing waterside trees move onto the flat lip. Keep
    // both approaches to the stone bridge free, including its handrails.
    if(d>6&&d<8.85&&Math.abs(z+335.44)>6)
      return [a+4.17,z,3.897+.404*Math.cos(z),9.48+.78*Math.sin(z),0]
  }
  for(const [a,b,u,v,r,h,code] of moves)
    if(Math.abs(x-a)<.026&&Math.abs(z-b)<.026)return [u,v,r,h,code]
}

// Follow only re-identified trees. The foreground trunks at 01:52,
// 02:27, 02:56–03:06 and 03:41 have limewash above the root flare.
export function paint(s:SurfaceData,heights:Map<number,number>){
  const old=s.west?.survey.trees,t=s.trees
  if(!old)return
  for(let i=0;i<old.length;i+=6){
    const a=tree(old[i],old[i+2])
    if(!a||Math.abs(a[0]-t[i])>.03||Math.abs(a[1]-t[i+2])>.03)continue
    const z=t[i+2]
    if(z> -465&&z< -421&&t[i]< -717)continue
    const height=a[4]===5?1.081:z< -500?1.054:z< -301?1.118:.947
    heights.set(i/6,height+.053*Math.sin(z))
  }
}

// Clear the old splitter and the turning path into the east parking
// court. Apply the same displacement to the feet and the light lenses.
const turnLamp:XY=[3.754,-10.25],southLamp:XY=[1.394,0]
const bendLamp:XY=[-.499,1.906],eastLamp:XY=[1.104,-.89],exitLamp:XY=[4.392,-.568]
function lampOffset(x:number,z:number){
  if(x> -830.078&&x< -828.937&&z> -506.349&&z< -505.347)return bendLamp
  if(x> -802.969&&x< -801.98&&z> -489.108&&z< -487.945)return eastLamp
  if(x> -784.226&&x< -783.597&&z> -476.484&&z< -475.281)return exitLamp
  if(x> -593.59&&x< -592.64&&z> -194.81&&z< -193.66)return turnLamp
  if(x> -593.09&&x< -591.76&&z> -182.18&&z< -181.56)return southLamp
}
export function lamp(p:Int16Array,ink:Uint8Array,ox:number,oy:number,oz:number,q:number,band:number){
  if(band!==1&&band!==2)return
  if(!(Math.abs(ox+593)<16&&Math.abs(oz+188)<21||Math.abs(ox+805)<38&&Math.abs(oz+492)<28))return
  for(let i=0,j=0;i<p.length;i+=3,j+=4){
    const shift=lampOffset(ox+p[i]*q,oz+p[i+2]*q)
    if(!shift)continue
    const rgb=ink[j]*65536+ink[j+1]*256+ink[j+2]
    if(rgb!==0x565e5f&&rgb!==0x868982&&rgb!==0xa9afad&&rgb!==0xf3f1e8)continue
    const x=p[i]+Math.round(shift[0]/q),z=p[i+2]+Math.round(shift[1]/q)
    if(Math.max(x,z)>=32768||Math.min(x,z)< -32768)continue
    p[i]=x;p[i+2]=z
    if(rgb===0x565e5f){ink[j]=201;ink[j+1]=202;ink[j+2]=195}
  }
}
export function contact(row:ContactPage,p:Float32Array){
  if(row.kind==='architecture-roof-613986253'){
    for(let i=0;i<p.length;i+=9)skyCut(p,i,0,0,0,1)
    return
  }
  if(row.kind==='architecture-roof-8503651'||row.kind==='architecture-edge-8503651'){
    for(let i=0;i<p.length;i+=9)recessCourt(p,i,0,0,0,1,0x92938c)
    return
  }
  if(/^surface\.wall-urban(?:_near)?\.-2[34]\.-14$/.test(row.key)){
    for(let i=0;i<p.length;i+=9)recessCourt(p,i,0,0,0,1)
    return
  }
  if(/^surface\.wall-ground\.-2[456]\.-1[678]$/.test(row.key))
    for(let i=0;i<p.length;i+=3)rearCorner(p,i,0,0,1)
  if((row.key.startsWith('surface.wall-ground.')||row.key.startsWith('surface.wall-walls.'))&&
    /\.(-27\.-17|-26\.-1[67]|-2[45]\.-1[56])$/.test(row.key)){
    for(let i=0;i<p.length;i+=9)bendReturn(p,i,0,0,0,1)
    return
  }
  if(row.key==='surface.wall-ground.-20.-9'||row.key==='surface.wall-walls.-20.-9'){
    for(let i=0;i<p.length;i+=9)openHall(p,i,0,0,0,1)
    return
  }
  if(row.key!=='surface.wall-urban_near.-19.-7'&&row.key!=='surface.wall-urban_near.-19.-6'&&
    row.key!=='surface.wall-urban_near.-26.-16'&&row.key!=='surface.wall-urban_near.-25.-15')return
  for(let i=0;i<p.length;i+=3){
    const shift=lampOffset(p[i],p[i+2])
    if(shift){p[i]+=shift[0];p[i+2]+=shift[1]}
  }
}

// The north boundary in 246–287 is a single low wall behind trees.
// The two unlabelled survey blocks sat in the lane or against its kerb.
// Keep both behind the wall. The shorter block has a shallower rear bay
// so its entire shell stays inside the existing signed page coordinates.
const northBlock='c5925f29-2e9a-4a29-89b1-7d73d91222a5'
const eastBlock='43508609-d108-4fee-8181-725d8b5a3e96'
const eastDepth=(x:number,z:number)=>(x+783.07)*.2605-(z+476.14)*.9654
export function shiftBuilding(id:string,x:number,z:number):XY{
  if(id===northBlock){
    const pull=.24*Math.max(0,(x+836.11)*.78856-(z+527.94)*.614958)
    return [x+6.34-.78856*pull,z-6.62+.614958*pull]
  }
  if(id===eastBlock)return [x+2.34,z-9.8+.51*Math.max(0,eastDepth(x,z))]
  return [x,z]
}
// Preserve the far walls and heights of the four plain survey shells.
// Only the corners that overlapped the two moved parcels are inset.
// Their roofs, facades and collision pages share these corner anchors.
const backCorners=[
  [-833,-543.8,-831.32,-552.016],[-801.5,-505.8,-800.46,-512.74],
  [-802.5,-493.4,-800.96,-493.116],
  [-782.5,-489.2,-781.666,-493.748],[-767.8,-486.5,-766.964,-491.078],
  [-764.7,-485.6,-764.114,-489.51],[-754.6,-484.1,-754.014,-488.01]
]
function rearCorner(p:Int16Array|Float32Array,i:number,ox:number,oz:number,q:number){
  const x=ox+p[i]*q,z=oz+p[i+2]*q
  if(x< -833.02||x> -754.58||z< -543.82||z> -484.08)return
  for(const [a,b,c,d] of backCorners){
    if(Math.abs(x-a)>.008||Math.abs(z-b)>.008)continue
    p[i]=q===1?c:Math.round((c-ox)/q)
    p[i+2]=q===1?d:Math.round((d-oz)/q)
    return
  }
}
// The authored page keys remain stable. Register each shifted wall in
// the extra 32 m cells crossed by its new footprint, once per surface.
function indexSetbacks(s:SurfaceData){
  const link=(a:number,b:number,c:number,d:number,baseOnly=false)=>{
    const before=s.pages.get(s.cell(32*a+16,32*b+16))
    if(!before)return
    const key=s.cell(32*c+16,32*d+16),rows=s.pages.get(key)??[]
    for(const row of before){
      if(row.key!=='surface.wall-ground.'+a+'.'+b&&
         (baseOnly||row.key!=='surface.wall-walls.'+a+'.'+b))continue
      if(!rows.includes(row))rows.push(row)
    }
    if(rows.length)s.pages.set(key,rows)
  }
  link(-26,-17,-26,-18,true)
  link(-26,-17,-25,-16)
  link(-26,-16,-25,-16)
  link(-25,-15,-25,-16)
  link(-25,-15,-24,-16)
}
const dropAt=(east:boolean)=>east?.298:.352
// Keep marker centres and outlines on the relocated shells. These two
// unassigned survey parcels have no entry bindings to re-route.
export function parcel(p:number[],row:{key:string;base:number;shape:number[][][][]}){
  if(row.key!==eastBlock&&row.key!==northBlock)return
  const east=row.key===eastBlock
  if(Math.abs(p[0]-(east?-773.652:-820.104))>.01)return
  const [x,z]=shiftBuilding(row.key,p[0],p[2])
  p[0]=x;p[2]=z
  row.base=p[1]=row.base-dropAt(east)
  for(const poly of row.shape)for(const ring of poly)for(const v of ring){
    const [x,z]=shiftBuilding(row.key,v[0],v[1])
    v[0]=x;v[1]=z
  }
}
function bendReturn(p:Int16Array|Float32Array,i:number,ox:number,oy:number,oz:number,q:number){
  const east=ox+p[i]*q> -795
  for(let j=i;j<i+9;j+=3){
    const x=ox+p[j]*q,z=oz+p[j+2]*q,y=oy+p[j+1]*q
    if(east){
      const u=(x+783.07)*.9654+(z+476.14)*.2605,v=eastDepth(x,z)
      if(u<-.51||u>16.63||v< -3.12||v>13.06||y<-.1||y>14.66)return
    }else{
      const u=(x+836.11)*.614958+(z+527.94)*.78856,v=(x+836.11)*.78856-(z+527.94)*.614958
      if(u<-.51||u>38.39||v< -3.055||v>11.645||y<.79||y>18.81)return
    }
  }
  for(let j=i;j<i+9;j+=3){
    const x=ox+p[j]*q,z=oz+p[j+2]*q
    const [a,b]=shiftBuilding(east?eastBlock:northBlock,x,z)
    const drop=dropAt(east)
    p[j]+=q===1?a-x:Math.round((a-x)/q)
    p[j+2]+=q===1?b-z:Math.round((b-z)/q)
    p[j+1]-=q===1?drop:Math.round(drop/q)
  }
}

// f0402/404 look through the second storey to daylight above the
// inner stair. The original roof uses a fan about its northwest corner.
// Shorten that fan at the south return. Preserve all outside vertices
// and replace the roof strips around the court in artLightwell().
const skyWest=(z:number)=>-651.9-(z+282.7)*.1/52.1
function skyCut(p:Int16Array|Float32Array,i:number,ox:number,oy:number,oz:number,q:number){
  let apex=-1,south=-1,north=-1
  for(let j=i;j<i+9;j+=3){
    const x=ox+q*p[j],z=oz+q*p[j+2]
    if(Math.abs(x+651.9)<.012&&Math.abs(z+282.7)<.012)apex=j
    else if(Math.abs(x+620.3)<.012&&Math.abs(z+271)<.012)north=j
    else if(Math.abs(x+620.3)<.012&&Math.abs(z+255.3)<.012)south=j
    else if(z< -255.32||z> -223.84||x< -652.05||x> -610.21)return
  }
  if(apex===-1||north!==-1&&south===-1)return
  const j=north===-1?apex:south,z=north===-1?-255.3:-269.84,x=north===-1?skyWest(z):-620.3
  const put=(value:number,origin:number)=>q===1?value:Math.round((value-origin)/q)
  const a=put(x,ox),b=put(23.6,oy),c=put(z,oz)
  if(Math.max(Math.abs(a),Math.abs(b),Math.abs(c))<32768){p[j]=a;p[j+1]=b;p[j+2]=c}
}

function artLightwell(g:Site){
  const roof=(x:number,z:number):P=>[x,23.6,z]
  const patch=(a:P,b:P,c:P,d:P)=>{
    g.tops.push(...a,...b,...c,...a,...c,...d)
    g.m?.quad(a,b,c,d,0x958e81,2)
  }
  const a=-269.84,b=-267.454,c=-258.842,d=-255.3,left=-646.727,right=-624.542
  const corner=roof(-651.9,-282.7),l=roof(skyWest(a),a),r=roof(-620.3,a)
  g.tops.push(...corner,...l,...r)
  // One segment of the south roof fan was present in the display
  // survey only. Close its narrow wedge beside the new common apex.
  g.tops.push(...roof(skyWest(d),d),...roof(-613,-247.4),...roof(-617.9,-251.8))
  g.m?.tri(lift(corner,.576),l,r,0x958e81,2)
  for(const [u,v] of [[a,b],[c,d]])patch(roof(skyWest(u),u),roof(skyWest(v),v),roof(-620.3,v),roof(-620.3,u))
  patch(roof(skyWest(b),b),roof(skyWest(c),c),roof(left,c),roof(left,b))
  patch(roof(right,b),roof(right,c),roof(-620.3,c),roof(-620.3,b))
  const opening=[roof(left,b),roof(left,c),roof(right,c),roof(right,b)]
  for(let i=0;i<4;i++){
    const p=opening[i],q=opening[(i+1)%4]
    g.wall(lift(p,-.414),lift(q,-.414),lift(q,.471),lift(p,.471),0xb8aa97,88)
    g.m?.beam(lift(p,.47),lift(q,.47),.237,.071,porcelain)
  }
}

// The survey carries the teaching block as one uninterrupted set of
// slabs. The returns flank a recessed entrance in 289–295. Recess the
// original full-width slabs only over their front section, then restore
// the two missing ends in courtReturns. Short window and pier faces use
// the same transform in WSP and collision, including their jamb depths.
function recessCourt(p:Int16Array|Float32Array,i:number,ox:number,oy:number,oz:number,q:number,rgb=0){
  let a=Infinity,b=-Infinity,n=Infinity,f=-Infinity,low=Infinity
  for(let k=i;k<i+9;k+=3){
    const x=ox+p[k]*q,z=oz+p[k+2]*q
    if(x< -750.59||x> -689.06||z< -429.38||z> -405.92)return
    a=Math.min(a,x);b=Math.max(b,x);n=Math.min(n,z);f=Math.max(f,z);low=Math.min(low,oy+p[k+1]*q)
  }
  if(a>courtX+13.995||b<courtX-13.995||low<5.41)return
  if(rgb===0xaeaa99){
    for(let k=i;k<i+9;k+=3){
      const x=ox+p[k]*q,y=oy+p[k+1]*q,z=oz+p[k+2]*q
      if(y>6.54||z> -409.2)continue
      const w=ease((17.89-Math.abs(x-courtX))/3.09)
      const h=Math.round((lerp(y,courtLevel-.242,w)-oy)/q)
      if(Math.abs(h)<32768)p[k+1]=h
    }
    return
  }
  if(n< -427.62||n> -422.73)return
  const spanning=a< -749.78&&b> -689.97&&(rgb===0xd6d4c8||rgb===0x92938c||rgb===0xd5d1c8)
  if(!spanning&&(b-a>6.48||f> -422.71))return
  for(let k=i;k<i+9;k+=3){
    const x=ox+p[k]*q,z=oz+p[k+2]*q
    if(z> -422.71)continue
    const w=spanning?1:ease((13.995-Math.abs(x-courtX))/1.015)
    const t=lerp(z,courtRear+.252*(z+427.26),w)
    const value=q===1?t:Math.round((t-oz)/q)
    if(Math.abs(value)<32768)p[k+2]=value
  }
}

// In the survey the courtyard is a solid block. Trim the two spans of
// its recessed front at the underside of the third floor. The narrow
// strips belong to the old sills and glazing, not to either return.
function openHall(p:Int16Array|Float32Array,i:number,ox:number,oy:number,oz:number,q:number){
  let low=Infinity,high=-Infinity
  for(let j=i;j<i+9;j+=3){
    const x=ox+p[j]*q,z=oz+p[j+2]*q,y=oy+p[j+1]*q
    if(x< -620.062||x> -619.635||Math.abs(z-hallZ)>7.581)return
    low=Math.min(y,low);high=Math.max(y,high)
  }
  if(low>=6.683)return
  const offset=6.714-low
  for(let j=i+1;j<i+9;j+=3){
    const y=oy+p[j]*q
    const next=high>18?Math.max(y,6.71):y+offset
    const h=q===1?next:Math.round((next-oy)/q)
    if(Math.abs(h)<32768)p[j]=h
  }
}

function artDrape(p:Int16Array,ink:Uint8Array,ox:number,oy:number,oz:number,q:number){
  for(let i=0,j=0;i<p.length;i+=9,j+=12){
    if(ink[j+3]===2&&ink[j]===149&&ink[j+1]===142&&ink[j+2]===129)skyCut(p,i,ox,oy,oz,q)
    openHall(p,i,ox,oy,oz,q)
    // Retain the entire west entrance. The long blank wall is re-faced
    // below its fourth storey, with openings behind the original mullions.
    if(ink[j+3]!==11||ink[j]!==194||ink[j+1]!==173||ink[j+2]!==148)continue
    let match=true
    for(let k=i;k<i+9;k+=3){
      const z=oz+p[k+2]*q
      if(Math.abs(ox+p[k]*q+652.3)>.021||Math.min(Math.abs(z+283.1),Math.abs(z+230.2))>.021)match=false
    }
    if(match)for(let k=i+1;k<i+9;k+=3)p[k]=Math.max(p[k],Math.round((14.53-oy)/q))
  }
}
const cx=-594.536,cz=-193.39
// The older GLB imports also carry a complete, separately painted
// centreline. These are whole authored stripes, never the road support.
// Keep the secondary branch beyond 1404 and the music school east of 1259.
const retiredMarks=new WeakSet<BufferGeometry>()
// f0401–406. One level forecourt and six broad treads. The registered
// landing is level with the door. All further rise is inside the building.
const forecourtY=-1.34,doorY=-.35,doorX=-617.14,courtEdge=-613.2
function courtXAt(x:number){return lerp(courtEdge,doorX,clamp((courtEdge-x)/4.68))}
export function artApproach(row:ContactPage,p:Float32Array){
  if(row.kind==='art24-street')return p.subarray(0,0)
  // The GLB's retired monument piers have their own contact pages.
  // Keep the other columns, including the upper courtyard supports.
  if(row.kind==='art24-column'){
    let n=0
    const pier=(i:number)=>Math.hypot(p[i]+620.46,Math.abs(p[i+2]-hallZ)-3)<.57&&
      p[i+1]>=2.65&&p[i+1]<=14.2
    for(let i=0;i<p.length;i+=9){
      if(pier(i)&&pier(i+3)&&pier(i+6))continue
      p.copyWithin(n,i,i+9)
      n+=9
    }
    return p.subarray(0,n)
  }
  if(row.kind!=='art24-wall'&&row.kind!=='art24-court'&&row.kind!=='art24-stairs')return
  let n=0
  for(let i=0;i<p.length;i+=9){
    const skirt=Math.abs(Math.abs(p[i+2]-hallZ)-2.10)<.011&&
      Math.abs(p[i+2]-p[i+5])<.01&&Math.abs(p[i+2]-p[i+8])<.01&&
      Math.max(p[i],p[i+3],p[i+6])> -613.19
    if(skirt)continue
    const apron=(j:number)=>p[j]>=-619.581&&p[j]<=-613.198&&p[j+1]<=2.665&&
      p[j+2]>=-268.651&&p[j+2]<=-255.749
    if(apron(i)&&apron(i+3)&&apron(i+6)){
      if(row.kind!=='art24-court')continue
      for(let j=i;j<i+9;j+=3){
        p[j]=courtXAt(p[j])
        p[j+1]=doorY
      }
    }
    p.copyWithin(n,i,i+9)
    n+=9
  }
  return p.subarray(0,n)
}
// GLTFLoader normalizes periods in object names. Retire only the named
// source spans, preserving the primitive and other triangles' pick IDs.
function retireApron(o:Mesh){
  const spans=o.userData.sourceSpans as [number,number,string][]|undefined
  if(!spans)return
  const g=o.geometry
  if(retiredMarks.has(g))return
  const remove=spans.filter(([,,label])=>/^art24\.16\.(walk_tiles|walk_edging|walk_skirt|kerb_end|entry_steps|entry_step_nosings|court_base)\./.test(label)||
    /^art24\.04\.link_monument_cols(?:_collar|_grooves)?\./.test(label))
  const resize=spans.filter(([,,label])=>/^art24\.16\.(entry_apron|entry_plaza_bands)\./.test(label))
  if(!remove.length&&!resize.length)return
  const xyz=g.getAttribute('position')
  if(!g.index)g.setIndex(Array.from({length:xyz.count},(_,i)=>i))
  const indices=g.index!
  if(resize.length){
    const vertices=new Set<number>()
    for(const [first,count] of resize)for(let j=first*3;j<(first+count)*3;j++)vertices.add(indices.getX(j))
    for(const i of vertices){
      xyz.setX(i,courtXAt(xyz.getX(i)-633)+633)
      xyz.setY(i,xyz.getY(i)+doorY-1.84)
    }
    xyz.needsUpdate=true
    g.computeBoundingBox()
    g.computeBoundingSphere()
  }
  for(const [first,count] of remove){
    const k=first*3
    for(let j=k;j<k+count*3;j++)indices.setX(j,indices.getX(k))
  }
  indices.needsUpdate=true
  retiredMarks.add(g)
}
export function meshes(root:Group,grade:WestGrade){
  root.traverse(o=>{
    if(o.userData.sourceSpans?.[0]?.[2]?.startsWith('art24.')){retireApron(o as Mesh);return}
    const animal=o.name==='hsanimal-road_mesh-0',bend=o.name==='hsbend-road_mesh-0'
    if(!animal&&!bend&&o.name!=='hsouter-road_mesh-0')return
    const g=(o as Mesh).geometry
    if(!g||retiredMarks.has(g))return
    const p=g.getAttribute('position')
    if(!p)return
    const [i,x,n]=animal?[720,-897.725,3859]:bend?[409,-788.933,2487]:[616,-772.401,1972]
    if(p.count!==n||Math.abs(p.getX(i)-x)>.01)return
    const ranges=animal?[[0,1405]]:bend?[[409,576]]:[[616,686],[1170,1260]]
    for(const [a,b] of ranges)for(let j=a;j<b;j++){
      const y=grade.surface.height(p.getX(j),p.getZ(j))
      p.setY(j,Math.min(p.getY(j)-.241,y-.148))
    }
    p.needsUpdate=true
    g.computeBoundingBox()
    g.computeBoundingSphere()
    retiredMarks.add(g)
  })
}
// At 02:06 the yellow strip follows the tree bed. The centre marking
// reappears only on the exit from the bend, opposite the red terraces.
const ziweiFrames=new WeakMap<SurfaceData,ReturnType<typeof onRoad>>()
function concrete(s:SurfaceData,p:Int16Array,ink:Uint8Array,ox:number,oy:number,oz:number,q:number){
  let route=ziweiFrames.get(s)
  if(!route)ziweiFrames.set(s,route=onRoad(s,'613986261.0'))
  for(let i=0,j=0;i<p.length;i+=3,j+=4){
    const x=ox+p[i]*q,z=oz+p[i+2]*q
    if(x< -914.9||x>=-707||z< -608||z> -441)continue
    const rgb=ink[j]*65536+ink[j+1]*256+ink[j+2],kind=ink[j+3]
    if(rgb!==0x797b77&&rgb!==0xe2dfa9&&rgb!==0xb5ad99)continue
    const {s:u,d}=route.project(x,z)
    const a=(x+901.65)*.99205-(z+600.31)*.12585,b=(x+901.65)*.12585+(z+600.31)*.99205
    const entry=a> -12.98&&a<1.04&&Math.abs(b)<3.883
    if(!entry&&d>4.802)continue
    if(kind===5&&rgb===0x797b77||rgb===0xb5ad99&&u<91.68&&(d<3.604||entry&&Math.abs(b)<3.57)){
      if(Math.hypot(x+900.9,z+594)<.018||Math.hypot(x+898.8,z+591.5)<.018){
        const v=Math.round((s.height(x,z)-(s.west?.delta(x,z)??0)-oy)/q)
        if(Math.abs(v)<32768)p[i+1]=v
      }
      const value=161+Math.round((1-ease((x+716)/9))*2.48*Math.sin(x*.43+z*.31))
      ink[j]=value;ink[j+1]=value;ink[j+2]=value-4;ink[j+3]=5
    }
    if(rgb===0xe2dfa9&&(entry||u<198.25&&d<2.688)){
      const y=Math.round((s.height(x,z)-.102-oy)/q)
      if(y>=-32768&&y<32768)p[i+1]=y
      ink[j]=161;ink[j+1]=161;ink[j+2]=157;ink[j+3]=5
    }else if(rgb===0xe2dfa9&&x> -716&&d<.75){
      const w=ease((x+716)/9)
      ink[j]=Math.round(226-3*w);ink[j+1]=Math.round(223-w);ink[j+2]=Math.round(169+35*w)
    }
  }
}
export function drape(s:SurfaceData,p:Int16Array,ink:Uint8Array,ox:number,oy:number,oz:number,q:number,band:number){
  const span=q*32768
  // Re-seat the two triangles of the dry approaches, leaving the
  // bridge slab, abutment profile and water datum untouched. The grade
  // pass after this hook still contributes the original grid delta.
  if(!band&&ox+span> -601.1&&ox-span< -591.4&&oz+span> -337.62&&oz-span< -331.68){
    for(let i=0,j=0;i<p.length;i+=3,j+=4){
      if(ink[j+3]!==5||ink[j]!==121||ink[j+1]!==123||ink[j+2]!==119)continue
      const x=ox+p[i]*q,z=oz+p[i+2]*q
      if(x< -601.03||x> -591.47||Math.min(Math.abs(z+337.5),Math.abs(z+331.8))>.021)continue
      // The east corner is outside the carriageway and belongs to
      // the lower river bank in the DEM. Match the road lip here.
      const seam=x> -592.1?-.006:x> -594.5?.016:.008
      const h=s.height(Math.min(-592.87,x),z)-(s.west?.delta(x,z)??0)+seam
      const v=Math.round((h-oy)/q)
      if(Math.abs(v)<32768)p[i+1]=v
    }
  }
  // Thin paint on 275 and 70 follows the actual local crown at either
  // end of each worn centre dash. Keep it clear of the bridge stones.
  if(band&&ox+span> -762&&ox-span< -594&&oz+span> -466&&oz-span< -211){
    for(let i=0,j=0;i<p.length;i+=3,j+=4){
      if(ink[j]!==226||ink[j+1]!==223||ink[j+2]!==169||ink[j+3]!==0)continue
      const x=ox+p[i]*q,z=oz+p[i+2]*q
      const road70=x>=-761.72&&x< -606&&Math.abs(z-(x< -677.73?northEdge(x)-3.686*Math.hypot(1,25.56/83.92):-438.4+(x+607.09)*1.66/70.64))<.137
      const avenue=z> -438.41&&z< -211.98&&Math.abs(z+335.44)>3.17&&Math.abs(x-lakeAxis(z))<.136
      if(!road70&&!avenue)continue
      const y=s.height(x,z),h=Math.round((y+.006-oy)/q)
      if(Math.abs(h)<32768&&Math.abs(oy+q*p[i+1]-y)<.09)p[i+1]=h
    }
  }
  if(!band&&ox+span> -834&&ox-span< -754&&oz+span> -544&&oz-span< -484)
    for(let i=0,j=3;i<p.length;i+=3,j+=4)if(ink[j]===1||ink[j]===2)rearCorner(p,i,ox,oz,q)
  if(ox+span> -831&&ox-span< -783&&oz+span> -507&&oz-span< -475)lamp(p,ink,ox,oy,oz,q,band)
  if(band<=1&&ox+span> -915&&ox-span< -707&&oz+span> -608&&oz-span< -441&&s.roads)
    concrete(s,p,ink,ox,oy,oz,q)
  // Two old turf fans use different Y values at their common point
  // above the far end of the stone wall. Weld before the shared grade.
  if(!band&&Math.abs(ox+868.1)<span&&Math.abs(oz+541.6)<span){
    for(let i=0,j=0;i<p.length;i+=3,j+=4)if(ink[j+3]===4&&
      Math.abs(ox+p[i]*q+868.1)<.003&&Math.abs(oz+p[i+2]*q+541.6)<.003&&
      Math.abs(oy+p[i+1]*q-6.615)<.102)p[i+1]=Math.round((6.525-oy)/q)
  }
  // The old triangular footway tip at the west crossing is now part of
  // the turning lane. Retain every original shared vertex on its rim.
  if(!band&&Math.abs(ox+601.2)<span&&Math.abs(oz+199.4)<span){
    for(let i=0,j=0;i<p.length;i+=9,j+=12){
      if(ink[j]!==181||ink[j+1]!==173||ink[j+2]!==153)continue
      for(let k=i;k<i+9;k+=3)if(Math.abs(ox+p[k]*q+601.2)<.003&&Math.abs(oz+p[k+2]*q+199.4)<.003){
        for(let n=j;n<j+12;n+=4){ink[n]=121;ink[n+1]=123;ink[n+2]=119;ink[n+3]=5}
        break
      }
    }
  }
  if(ox+span> -837&&ox-span< -763&&oz+span> -536&&oz-span< -470){
    for(let i=0,j=0;i<p.length;i+=9,j+=12){
      const rgb=ink[j]*65536+ink[j+1]*256+ink[j+2]
      if(ink[j+3]===6||rgb===0xc2ad94||rgb===0xd1ccbf||rgb===0xa39384||rgb===0xd8ceba||rgb===0x827e78||rgb===0x8d867a||
        rgb===0xdfd2be||rgb===0xb1bab7||rgb===0xe2ddd0||rgb===0x8f8679||rgb===0xc9baa7||
        rgb===0xdad5c8||rgb===0xe3dac7||rgb===0x4a585b)bendReturn(p,i,ox,oy,oz,q)
    }
  }
  if(band<=1&&ox+span> -740&&ox-span< -713&&oz+span> -430&&oz-span< -409){
    for(let i=0,j=0;i<p.length;i+=9,j+=12){
      if(ink[j+3]!==0&&ink[j+3]!==6)continue
      recessCourt(p,i,ox,oy,oz,q,ink[j]*65536+ink[j+1]*256+ink[j+2])
    }
  }
  if(ox+span> -653&&ox-span< -618&&oz+span> -284&&oz-span< -230)artDrape(p,ink,ox,oy,oz,q)
  // A handful of coarse meadow triangles span the recessed stone stair.
  // Limit the old fan inside the paving even when its centre is outside
  // a cut grid cell. Keep the timber, door and original tiled roof fixed.
  if(!band&&ox+span> -743&&ox-span< -599&&oz+span> -448&&oz-span< -222){
    for(let i=0,j=0;i<p.length;i+=3,j+=4){
      const x=ox+q*p[i],z=oz+q*p[i+2]
      const rgb=ink[j]*65536+ink[j+1]*256+ink[j+2]
      if(x> -620.1&&x< -609&&z> -283.02&&z< -222&&rgb===0xc2ad94){
        ink[j]=168;ink[j+1]=114;ink[j+2]=104;ink[j+3]=89
      }
      if(rgb===0xaeaa99&&x> -638.5&&x< -612&&Math.abs(z-hallZ)<10.34&&oy+p[i+1]*q<3.3)
        p[i+1]=Math.min(p[i+1],Math.max(-32768,Math.round((hallFloor-.246-oy)/q)))
      if(ink[j+3]!==4||rgb!==0x99b761)continue
      let cap
      if(x> -620.2&&x< -600.98&&Math.abs(z-hallZ)<10.117){
        const edge=avenueEdge(z)
        cap=lerp(s.height(edge,z),hallToe,clamp((edge-x)/(edge+611.33)))-.411
      }else if(x> -739.3&&x< -715.3&&z> -455.63&&z< -412.4&&z>northEdge(x)+.7){
        cap=courtLevel-.243
      }
      if(cap!==undefined)p[i+1]=Math.min(p[i+1],Math.max(-32768,Math.round((cap-oy)/q)))
    }
  }
  if(ox+span< -611||ox-span> -578||oz+span< -214||oz-span> -179)return
  lamp(p,ink,ox,oy,oz,q,band)
  if(!band)return
  // Retire just the complete obsolete centre dashes around the splitter.
  for(let i=0,j=0;i<p.length;i+=9,j+=12){
    if(ink[j]!==226||ink[j+1]!==223||ink[j+2]!==169)continue
    const x=ox+q*(p[i]+p[i+3]+p[i+6])/3,z=oz+q*(p[i+2]+p[i+5]+p[i+8])/3
    if(Math.hypot(x-cx,z-cz)>14.2)continue
    for(let k=i;k<i+9;k+=3){
      const y=Math.round((s.height(ox+q*p[k],oz+q*p[k+2])-.127-oy)/q)
      if(y>=-32768&&y<32768)p[k+1]=y
    }
  }
}

export function pavement(s:SurfaceData,x:number,z:number){
  if(!(x> -914&&x< -792&&z> -608&&z< -473||
       x> -740&&x< -716&&z> -454&&z< -413.19||
       z> -412&&z< -300&&x> -604&&x< -587.4&&Math.abs(x-lakeAxis(z))>3.61||
       z> -214&&z< -147&&x> -618&&x< -577&&Math.hypot(x-cx,z-cz)>8.9||
       x> -652&&x< -599&&Math.abs(z-hallZ)<7.2||
       x> -613.24&&x< -599&&z>=hallZ+7.2&&z< -251||
       x> -635&&x< -606&&z> -255&&z< -221))return
  return s.levels(x,z).find(q=>q.id.startsWith('surface.hs2-east-')&&q.id.includes('-deck'))?.y
}

export function build(s:SurfaceData,lot:Lots,place?:Place,write?:Write){
  if(place&&s.pages)indexSetbacks(s)
  bridgeWalk(s,site(lot([-596,-1,-356],'粤汉路 · 石拱桥与林荫步道'),'bridge',place),write)
  island(s,site(lot([cx,-1,cz],'粤汉路 · 路口花坛与斑马线'),'island',place))
  art(s,site(lot([-614,1,hallZ],'粤汉路 · 弧楼与双柱门厅'),'art',place),write)
  courtyard(s,site(lot([courtX,4,-438],'紫薇西路 · 玻璃中庭与红阶'),'court',place),write)
  animal(s,site(lot([-891,5,-560],'紫薇西路 · 动科楼玻璃梯塔与石墙'),'animal',place))
  if(s.roads){
    bendWalk(s,site(lot([-820,4,-508],'紫薇西路 · 转弯与树池路缘'),'bend',place))
    bendLab(s,site(lot([-787,4,-478],'紫薇西路 · 老树与实验楼转角'),'labfront',place))
  }
}

// At the bend the old rendered centre dashes and the drivable spine
// diverged by 2.58 m. Both verges use the signed 613986261.0 line. Keep
// the running surface on its original grid under the thin concrete skin.
function bendWalk(s:SurfaceData,g:Site){
  const {m}=g,r=onRoad(s,'613986261.0')
  const split=r.project(-830,-514).s,knee=r.project(-827,-508).s,leave=r.project(-818.03,-501.66).s
  const cuts=[91.78,94.47,98.214,104.528,106.24,108.11,split,knee,leave,138.51,141.72,145.17,146.4544,152.81,156.13]
  const at=(u:number,t:number,h=0):P=>{
    const [a,,b]=r.at(u,t)
    const [c,d]=edge(u,t),w=ease((u-94.47)/3.744)
    const x=lerp(c,a,w),z=lerp(d,b,w)
    return [x,s.height(x,z)+h,z]
  }
  const width=(_u:number)=>6.88
  for(let i=1;i<cuts.length;i++){
    const start=cuts[i-1],end=cuts[i],n=Math.ceil((end-start)/.884)
    for(let j=0;j<n;j++){
      const a=lerp(start,end,j/n),b=lerp(start,end,(j+1)/n)
      if(m&&b<=145.17){
        const slab=(u:number,t:number)=>at(u,t,.006)
        for(let k=-3;k<3;k++){
          const left=1.211*k,right=1.211*(k+1)
          m.quad(slab(a,left),slab(b,left),slab(b,right),slab(a,right),0xa1a19d,5)
        }
      }
      if(a>=94.47){
        const h=(u:number)=>.124-.083*ease((u-151.72)/4.41)
        const back=(u:number)=>{
          const p=at(u,-width(u),h(u)-.021)
          p[1]=lerp(at(u,-3.637,.103)[1],p[1],ease((u-94.47)/3.42))
          return p
        }
        const A=at(a,-3.637,h(a)),B=at(b,-3.637,h(b)),C=back(b),D=back(a)
        g.floor(A,B,C,D,0xbfb9ae,88)
        m?.quad(A,B,lift(B,-.235),lift(A,-.235),0xaaa291,88)
        m?.beam(lift(A,-.018),lift(B,-.018),.156,.061,0xd6d1c6)
        m?.quad(C,D,lift(D,-.297),lift(C,-.297),0x9a8d7c,88)
      }
      if(b>141.72)continue
      const lip=(u:number)=>.026+.095*ease((u-91.78)/2.42)-.095*ease((u-103)/3)*ease((111-u)/2.44)-.082*ease((u-139)/2.72)
      const outer=(u:number)=>{
        const p=at(u,lerp(8.345,6.225,ease((u-91.78)/5.6)),lip(u))
        p[1]=lerp(at(u,3.612,.17)[1],p[1],ease((u-91.78)/3.96))
        return p
      }
      const A=at(a,3.612,lip(a)),B=at(b,3.612,lip(b)),C=outer(b),D=outer(a)
      const bed=b<104||a>110
      g.floor(A,B,C,D,bed?0x747b51:0xbeb9ac,bed?4:88)
      if(b<=108.11){
        const rim=(u:number):P=>{
          const [x,z]=edge(u,8.345),h=s.height(...edge(u,3.612))+.170
          return [x,lerp(h,s.height(x,z)+.009,ease((u-104.528)/3.582)),z]
        }
        if(a===91.78){
          const u=rim(b)
          if(m)m.tri(D,u,C,0xbdb8ad,88)
          else g.deck.push(...D,...u,...C)
        }else g.floor(D,C,rim(b),rim(a),0xbdb8ad,88)
      }
      if(m){
        m.quad(A,B,lift(B,-.221),lift(A,-.221),0xb3a995,88)
        m.beam(lift(A,-.012),lift(B,-.012),.146,.069,0xcec9bb)
        m.quad(C,D,lift(D,-.272),lift(C,-.272),0x928c7c,88)
        if(bed)for(let k=0;k<7;k++)m.plant(at(lerp(a,b,m.rand()),3.879+m.rand()*1.945,.114),.206+m.rand()*.233,5)
      }
    }
  }
  lattice(g,at)
  for(let j=0;j<29;j++){
    const a=94.47+2.13*j,b=a+2.13
    const A=at(a,-6.88,.103),B=at(b,-6.88,.103)
    g.wall(lift(A,-.45),lift(B,-.45),lift(B,1.429),lift(A,1.429),0xbcb69f,88)
    m?.beam(lift(A,1.429),lift(B,1.429),.292,.138,0xd1ccbf)
    m?.beam(lift(A,.126),lift(B,.126),.311,.283,0x978d7c)
    if(j%2===0)m?.pipe(lift(A,-.081),lift(A,1.486),.174,0xbab6a8,4,true)
    if(m)for(let k=0;k<6;k++)m.plant(at(lerp(a,b,m.rand()),-7.65-m.rand()*.72,.031),.89+m.rand()*.626,0)
  }
  g.end()
}

// 02:03–02:13. Red footing, tapered open lattice and the three short
// crossarms silhouetted on the inside of the bend.
function lattice(g:Site,at:(u:number,t:number,h?:number)=>P){
  const {m}=g,S=130,T=-5.446,base=at(S,T,.103)[1]
  const p=(u:number,t:number,h:number):P=>{
    const [x,,z]=at(S+u,T+t)
    return [x,base+h,z]
  }
  const corners=[[-1,-1],[1,-1],[1,1],[-1,1]]
  const ring=(i:number,h:number,d:number)=>p(corners[i%4][0]*d,corners[i%4][1]*d,h)
  for(let i=0;i<4;i++)g.wall(ring(i,-.419,1.166),ring(i+1,-.419,1.166),
    ring(i+1,.426,1.166),ring(i,.426,1.166),0xa46352,89)
  if(!m)return
  m.finishKind=105
  m.quad(ring(0,.426,1.166),ring(1,.426,1.166),ring(2,.426,1.166),ring(3,.426,1.166),0x9e9381)
  const steel=0xa6aead,dark=0x7a8584
  const w=(h:number)=>.914-.044*h
  const tiers=[.426,1.935,3.571,5.046,6.531,7.984,9.423,10.866,12.279,13.681]
  for(let k=1;k<tiers.length;k++){
    const a=tiers[k-1],b=tiers[k]
    for(let i=0;i<4;i++){
      const A=ring(i,a,w(a)),B=ring(i+1,a,w(a)),C=ring(i+1,b,w(b)),D=ring(i,b,w(b))
      m.pipe(A,D,.051,steel,5)
      m.pipe(A,C,.029,dark,4);m.pipe(B,D,.027,steel,4)
      m.pipe(C,D,.038,steel,4)
      if(k===1)m.pipe(A,lift(A,.621),.059,0x9c665e,5)
    }
  }
  for(const y of [10.866,12.279,13.681]){
    for(const d of [-1,1]){
      m.pipe(p(0,0,y),p(0,d*1.157,y),.043,steel,5)
      m.pipe(p(0,d*.388,y-.642),p(0,d*1.133,y),.031,dark,5)
      for(let k=0;k<4;k++)m.pipe(p(0,d*(1.173+k*.09),y),p(0,d*(1.246+k*.09),y),.074,porcelain,6)
    }
  }
  m.pipe(p(0,0,13.63),p(0,0,14.481),.033,dark,5)
  for(let k=0;k<2;k++){
    const y=7.33+k*1.681
    m.pipe(p(.49,0,y),p(-2.743,0,y),.061,steel,5)
    m.pipe(p(-.551,0,y-.843),p(-2.622,0,y),.045,dark,4)
    for(const u of [-2.337,-1.483]){
      m.pipe(p(u,0,y),p(u,0,y+.411),.053,porcelain,6)
      for(let i=0;i<5;i++)m.pipe(p(u,0,y+i*.081),p(u,0,y+i*.081+.043),.107,0x7f9184,6)
    }
  }
}

function bendLab(s:SurfaceData,g:Site){
  const {m}=g,r=onRoad(s,'613986261.0')
  function pt(u:number,t:number,h:number){return r.at(u,t,h)}
  if(m){
    // In 267–285 the centre line returns after the branch. The first
    // surviving dash starts at 199.2, the original edge line at 198.62.
    // Keep the three transverse strips on the inbound half only.
    const stripe=(a:number,b:number,u:number,v:number,ink:number)=>{
      const n=Math.ceil((b-a)/.625),k=Math.ceil((v-u)/.625)
      for(let i=0;i<n;i++)for(let j=0;j<k;j++){
        const l=lerp(a,b,i/n),h=lerp(a,b,(i+1)/n)
        const p=lerp(u,v,j/k),q=lerp(u,v,(j+1)/k)
        m.quad(pt(l,p,.009),pt(h,p,.009),pt(h,q,.009),pt(l,q,.009),ink,105)
      }
    }
    stripe(148.914,196.866,-.057,.057,0xd5ceaf)
    stripe(149.227,198.621,3.2,3.315,0xd7d5c4)
    for(const u of [193.44,194.52,195.6])stripe(u,u+.184,.183,3.089,0xe0ddce)
  }
  for(let j=0;j<33;j++){
    const a=156.24+j*2.123,b=a+2.123
    const A=pt(a,-6.88,.092),B=pt(b,-6.88,.092)
    g.wall(lift(A,-.467),lift(B,-.467),lift(B,1.421),lift(A,1.421),0xbdb59e,88)
    m?.beam(lift(A,1.421),lift(B,1.421),.296,.123,0xcfcbc2)
    m?.beam(lift(A,.108),lift(B,.108),.316,.267,0x968e7c)
    if(j%2===0)m?.pipe(lift(A,-.091),lift(A,1.473),.172,0xbeb9a7,4,true)
    if(m)for(let k=0;k<5;k++)m.plant(pt(lerp(a,b,m.rand()),-7.51-m.rand(),.048),.791+m.rand()*.879,0)
    const C=pt(a,-3.637,.111),D=pt(b,-3.637,.111)
    g.floor(A,B,D,C,0xb8b4a8,88)
    m?.quad(lift(C,-.312),lift(D,-.312),D,C,0xadab9e,88)
    m?.beam(C,D,.145,.049,0xd5d2c7)
  }
  // The 5 m branch 852603748.0 joins on the right at station 146.45.
  // Return the planted verge after the crossing without blocking either road.
  const cutA=153.44,cutB=155.37
  const stations=[149.018,cutA-1.18,cutA,cutB,cutB+1.18,169.5924,175.47,176.69,177.91,180.4562,198.6212,209.976]
  const sections:number[]=[]
  for(let i=1;i<stations.length;i++){
    const n=Math.ceil((stations[i]-stations[i-1])/2.08)
    for(let j=0;j<n;j++)sections.push(lerp(stations[i-1],stations[i],j/n))
  }
  sections.push(209.976)
  const height=(u:number)=>.027+.1*ease(Math.min(u-149.018,209.976-u)/2.745)
  const lip=(u:number)=>.027+(height(u)-.027)*ease(Math.max(cutA-u,u-cutB)/1.18)
  const pathEdge=(u:number,inside:P)=>{
    // The pale path visible behind the roots in 266–279 narrows at the
    // corner window. Keep the walk on the outside of the masonry.
    const t=8.155-.256*ease(1-Math.abs(u-176.69)/1.22)
    const p=pt(u,t,.028)
    p[1]=Math.max(p[1],Math.min(inside[1]+.058,p[1]+height(u)-.034))
    return p
  }
  for(let j=1;j<sections.length;j++){
    const a=sections[j-1],b=sections[j]
    const crossing=a>=cutA&&b<=cutB
    const C=pt(a,3.643,lip(a)),D=pt(b,3.643,lip(b)),E=pt(b,6.314,height(b)),F=pt(a,6.314,height(a))
    const A=pathEdge(a,F),B=pathEdge(b,E)
    g.floor(C,D,E,F,crossing?0xbcb9af:0x718051,crossing?88:4)
    g.floor(F,E,B,A,j%3?0xbab7ac:0xbebbb1,88)
    m?.quad(lift(C,-.256),lift(D,-.256),D,C,0xafa999,88)
    m?.quad(lift(A,-.278),lift(B,-.278),B,A,0x98968a,88)
    if(m){
      m.beam(lift(C,-.022),lift(D,-.022),.177,.065,0xd8d4cc)
      m.beam(A,F,.018,.009,0x837f74)
      if(crossing){
        m.beam(lift(F,-.008),lift(C,-.008),.107,.041,0xd4d1c7)
        m.beam(lift(E,-.008),lift(D,-.008),.107,.041,0xd4d1c7)
      }else{
        m.beam(lift(F,-.008),lift(E,-.008),.118,.041,0xd4d1c7)
        for(let k=0;k<Math.ceil((b-a)*8);k++)m.plant(pt(lerp(a,b,m.rand()),3.847+2.28*m.rand(),.115),.176+m.rand()*.237,5)
      }
    }
  }
  // The windows and return are clear in 266–279. Keep a rear lane
  // open to the surveyed north entrance. No identification on this wing.
  const x0=-811.14,x1=-785.64,z0=-464.8,z1=-452.023,y=4.19
  const corners:P[]=[[x0,y,z0],[x1,y,z0],[x1,y,z1],[x0,y,z1]]
  for(let i=0;i<4;i++){
    const a=corners[i],b=corners[(i+1)%4]
    g.block(lift(a,-1.055),lift(b,-1.055),22.91)
    if(!m)continue
    const n=i%2?3:6,width=Math.hypot(a[0]-b[0],a[2]-b[2])
    const dx=(b[0]-a[0])/width,dz=(b[2]-a[2])/width
    const p=(u:number,h:number,d=.028):P=>[a[0]+u*dx+d*dz,y+h,a[2]+u*dz-d*dx]
    const plane=(d:number):Plane=>(u,h)=>p(u,h,d)
    panel(m,plane(0),0,width,-1.093,22.466,red,89)
    panel(m,plane(.028),0,width,-1.091,.886,0xb4ac99,88)
    for(let j=0;j<6;j++){
      const floor=j*3.542
      m.beam(p(0,floor+3.558),p(width,floor+3.558),.226,.193,porcelain)
      if(j===0)m.beam(p(0,.859),p(width,.859),.122,.119,0xd4cec1)
      for(let k=0;k<n;k++){
        const c=width*(k+.5)/n,l=c-1.78,u=c+1.78
        const grille=j===0||j===1
        panel(m,plane(.071),l,u,floor+1.029,floor+3.187,sash)
        for(let t=0;t<4;t++){
          const a=l+.043+.88*t
          panel(m,plane(.09),a,a+.825,floor+1.076,floor+2.626,glass[(k+t+j)%6],6)
          panel(m,plane(.092),a,a+.825,floor+2.702,floor+3.13,glass[(k+t+j+2)%6],6)
        }
        if(grille&&i<2){
          for(let t=0;t<=19;t++){
            const u=l+.027+t*.184
            panel(m,plane(.133),u,u+.018,floor+1.08,floor+3.109,metal)
          }
          for(const h of [1.712,2.248,2.807])m.beam(p(l,floor+h,.14),p(u,floor+h,.14),.034,.035,metal)
        }
        if(i<2&&(j+k)%3!==1){
          const d=c+((j+k)%2?1.091:-1.091),h=floor+.575
          m.beam(p(d-.412,h,.241),p(d+.412,h,.241),.414,.607,0xd8d4c9)
          m.pipe(p(d-.051,h,.441),p(d-.051,h,.486),.226,metal,10,true)
          m.pipe(p(d-.051,h,.485),p(d-.051,h,.501),.052,0xb4afa3,6,true)
        }
        if(j===0&&k%2===0)m.pipe(p(u+.244,.013,.182),p(u+.244,21.894,.182),.052,0xd9d6cc,6)
      }
    }
    if(i===0||i===1){
      const t=i?1.697:width-1.696
      panel(m,plane(.24),t-1.58,t+1.58,-.159,21.824,0x94574d,89)
      for(let j=0;j<6;j++){
        const h=j*3.542
        panel(m,plane(.272),t-.756,t+.756,h+.088,h+3.481,0x45545a,6)
        for(let u=-2;u<=2;u++)panel(m,plane(.306),t+u*.36-.023,t+u*.36+.023,h,h+3.535,sash)
        for(let k=0;k<5;k++)m.beam(p(t-.777,h+k*.708,.328),p(t+.777,h+k*.708,.328),.052,.081,sash)
        m.beam(p(t-1.583,h+.017,.287),p(t+1.583,h+.017,.287),.136,.221,porcelain)
      }
    }
    m.beam(p(0,22.383),p(width,22.383),.359,.298,porcelain)
  }
  if(m)m.quad(...(corners.map(v=>lift(v,22.421)) as [P,P,P,P]),0x878782)
  g.end()
}

// The court falls to an oblique kerb. Find the actual rendered paving
// triangle under each tyre before any created support pages are attached.
function courtNode(s:SurfaceData,t:number,j:number):P{
  const x=courtX+t,edge=northEdge(x),b=courtToe-(courtBands-2)*courtPitch
  const z=j<2?lerp(edge,b,j*.5):b+(j-2)*courtPitch
  return [x,lerp(s.height(x,edge)+.022,courtLevel,(z-edge)/(courtToe-edge)),z]
}
function courtPad(s:SurfaceData,x:number,z:number){
  if(z>=courtToe)return courtLevel
  const a=(Math.floor((x-courtX)/courtPitch+.5)-.5)*courtPitch,b=a+courtPitch,t=(x-courtX-a)/courtPitch
  let A=courtNode(s,a,0),B=courtNode(s,b,0)
  for(let j=1;j<=courtBands;j++){
    const D=courtNode(s,a,j),C=courtNode(s,b,j),far=lerp(D[2],C[2],t)
    if(z<=far){
      const r=(z-lerp(A[2],B[2],t))/(C[2]-B[2])
      if(r<=t)return lerp(A[1],B[1],t)+r*(C[1]-B[1])
      return lerp(D[1],C[1],t)-(far-z)*(D[1]-A[1])/(D[2]-A[2])
    }
    A=D;B=C
  }
  return courtLevel
}

// Stationary survey vehicles share the fleet's meshes and dimensions.
// Front axles face the central aisle at 02:27. The two parking aprons
// beyond the island retain their own gentle crossfalls at 03:31–03:36.
export function parking(s:SurfaceData):ParkedCar[]{
  const dims={
    sedan:[1.853,5.008,1.393,.7815,1.465],wagon:[1.938,4.841,1.3605,.8025,1.799],
    hatch:[1.824,4.658,1.326,.767,1.536],fastback:[1.837,4.838,1.36,.7735,1.438]
  }
  const bays:[keyof typeof dims,number,number,number,number][]=[
    ['sedan',-721.892,-441.919,-90,0xf3f2ed],['fastback',-721.722,-439.308,-90,0xe9e7e3],
    ['wagon',-721.667,-436.572,-90,0x563736],['hatch',-721.548,-433.886,-90,0xebeae4],
    ['sedan',-731.232,-444.596,90,0x763231],['sedan',-731.234,-441.915,90,0x303333],
    ['hatch',-731.241,-439.258,90,0xbbb6ab],
    ['wagon',-613.274,-184.277,90,0xe6e7e4],['sedan',-613.201,-181.174,-90,0x343b43],
    ['sedan',-613.19,-178.176,-90,0xf1f0ed],['wagon',-613.263,-175.186,90,0xbabab6],
    ['hatch',-585.451,-184.12,90,0x464b47],['wagon',-585.227,-181.222,-90,0xe1e2dc],
    ['sedan',-585.28,-178.254,-90,0xa5a29d],['wagon',-585.22,-175.271,90,0x2d3338]
  ]
  return bays.map(([asset,x,z,degrees,color])=>{
    const [width,length,axle,w,h]=dims[asset]
    const yaw=-degrees*pi/180,dx=-Math.sin(yaw),dz=-Math.cos(yaw)
    const tyre=(u:number,v:number)=>{
      const a=x+dx*u-dz*v,b=z+dz*u+dx*v
      return z< -300?courtPad(s,a,b):parkingY(a,b)
    }
    const lf=tyre(axle,-w),rf=tyre(axle,w),lr=tyre(-axle,-w),rr=tyre(-axle,w)
    const slope=(lf+rf-lr-rr)/(4*axle),cross=(rf+rr-lf-lr)/(4*w)
    const y=(lf+rf+lr+rr-Math.abs(lf+rr-rf-lr))*.25
    const at=(u:number,v:number):P=>[x+dx*u-dz*v,y+slope*u+cross*v-.139,z+dz*u+dx*v]
    const A=.476*length,B=.478*width,H=h*.88+.139,hull:number[]=[]
    const loop=[at(A-.25,-B),at(A,-B+.25),at(A,B-.25),at(A-.25,B),
      at(.25-A,B),at(-A,B-.25),at(-A,.25-B),at(.25-A,-B)]
    for(let i=0;i<8;i++){
      const a=loop[i],b=loop[(i+1)%8]
      hull.push(...a,...b,...lift(b,H),...a,...lift(b,H),...lift(a,H))
    }
    return {asset,x,y,z,color,yaw,tilt:Math.atan(slope),roll:Math.atan(cross),hull,width,length,axle,w}
  })
}

// 03:00–03:10. Road 857432471, looking towards the arch at -335.44.
// Split the two banks at the original timber deck and the landing of
// 693383709. Keep the pre-existing stone bridge and wet bank intact.
function bridgeWalk(s:SurfaceData,g:Site,write?:Write){
  const m=g.m
  function landing(){
    // 693383709. The fine stonework already carries a narrow wheel run
    // between the two treads. Restore the dry support and bevel only
    // the 48 cm lip outside the carriageway at the first stone.
    // X, tread Y, run Y. Finish at the existing foot of the arch. The
    // north edge tapers onto its dry bearing before the steep bank.
    const levels=[
      [-592.582,-1.451,-1.451],
      [-592.102,-1.273,-1.394],[-591.8,-1.367,-1.389],
      [-591.47,-1.469,-1.375],[-591.21,-1.472,-1.355],
      [-590.99,-1.475,-1.347],[-590.88,-1.489,-1.424],
      [-590.72,-1.592,-1.539],[-590.626,-1.595,-1.595],
      [-589.7,-1.637,-1.637],
      [-588.6,-1.741,-1.741],[-587.456,-1.966,-1.966]
    ]
    const point=(i:number,d:number):P=>{
      const [x,tread,run]=levels[i]
      const t=Math.max(d,-1.238+.674*ease((x+589.72)/2.25))
      const y=Math.abs(d)<.24?run:tread
      return [x,y+t*.006*ease((-587.456-x)/4.646),-335.452+t]
    }
    const strips=[-1.238,-.361,-.202,.202,.361,1.238]
    for(let i=1;i<levels.length;i++)for(let j=1;j<strips.length;j++){
      if(m&&i>1)continue
      const a=strips[j-1],b=strips[j]
      g.floor(point(i-1,a),point(i,a),point(i,b),point(i-1,b),j===3?0xbdbeb5:0xcec0ad,88)
    }
    if(m)for(const t of [-1.238,1.238]){
      const a=point(0,t),b=point(1,t)
      m.quad(a,b,lift(b,-.218),lift(a,-.081),0xa29482,88)
    }
  }
  const at=(t:number,z:number,h=0):P=>{
    const y=s.height(lakeAxis(z)+Math.sign(t)*3.664,z)
    return [lakeAxis(z)+t,y+h,z]
  }
  for(const [l,r,side] of [[-411.64,-300.17,-1],[-411.64,-342.83,1],[-317.45,-300.17,1]]){
    const taps=[l,r]
    for(let z=l+1.828;z<r-.1;z+=1.828)taps.push(z)
    if(side<0)for(let i=0;i<13;i++){
      const z=-408.3+i*8.7
      taps.push(z-.818,z+.818)
    }
    taps.sort((a,b)=>a-b)
    const p=(t:number,z:number,h=0)=>at(side*t,z,h+.102*ease(Math.min(z-l,r-z)/1.346)+.018)
    for(let i=0;i+1<taps.length;i++){
      const a=taps[i],b=taps[i+1],mid=(a+b)/2
      const tree=side<0&&Math.abs((mid+408.3)/8.7-Math.round((mid+408.3)/8.7))<.095
      const edge=side<0?7.096:5.292
      // Every material band shares this exact cross section.
      if(!m){
        g.floor(p(3.664,a),p(3.664,b),p(edge,b),p(edge,a),0)
        continue
      }
      const strip=(u:number,v:number,c:number,k=88)=>g.floor(p(u,a),p(u,b),p(v,b),p(v,a),c,k)
      strip(3.664,3.857,0xc5c2b6,84)
      strip(3.857,5.292,tree?0x675543:0xbabbb3,tree?105:88)
      if(side<0){
        strip(5.292,5.869,0xbabbb3)
        strip(5.869,6.154,0xcbb68a,105)
        strip(6.154,edge,0xc1c0b6)
      }
      const skirt=(t:number,drop:number)=>m.quad(p(t,a),p(t,b),p(t,b,-drop),p(t,a,-drop),0x959284,84)
      skirt(3.664,.229);skirt(edge,side<0?.38:1.27)
      if(b-a>.528){
        m.quad(p(3.689,a,.005),p(edge,a,.005),p(edge,a+.019,.005),p(3.689,a+.019,.005),0x88887f,105)
        if(side<0)for(const t of [5.923,6.008,6.093])
          m.quad(p(t,a+.031,.009),p(t,b-.03,.009),p(t+.024,b-.03,.009),p(t+.024,a+.031,.009),0xdbc9a3,105)
      }
    }
    if(m)for(const z of [l,r])m.quad(p(3.664,z),p(side<0?7.096:5.292,z),p(side<0?7.096:5.292,z,-.935),p(3.664,z,-.935),0x959284,84)
  }
  for(let j=0;j<10;j++){
    const a=at(5.223,-373+j*2.981,.123),b=at(5.223,-373+(j+1)*2.981,.123)
    if(m)rail(m,a,b,1.029,0xc2c5bc,3)
    g.block(a,b,1.029)
  }
  // The low service block by the bridge is set inside a rendered wall,
  // with a solid return by the gate and open casements on the upper row.
  const point=(x:number,z:number,y:number):P=>[x,y,z]
  // f0375–0380. The two leaves together span about 2.5 m in both
  // independently calibrated windows. The measured centre seam stays.
  const midGate=-329.665,gateNorth=midGate-1.242,gateSouth=midGate+1.242
  for(const [a,b] of [[-382.653,gateNorth],[gateSouth,-301.453]]){
    const x=-606.272,n=Math.ceil((b-a)/3.536)
    const y=(z:number)=>s.height(x,z)+2.142
    for(let i=0;i<n;i++){
      const left=lerp(a,b,i/n),right=lerp(a,b,(i+1)/n),h=y((left+right)/2)
      const p=(t:number,u:number,d=0)=>point(x+d,t,h+u)
      g.wall(p(left,-2.965),p(right,-2.965),p(right,.115),p(left,.115),0x999789,88)
      if(!m)continue
      m.box(p(left,-1.124,.049),.311,2.664,.247,0x9a9383)
      m.beam(p(left,.049),p(right,.049),.256,.101,0xaba992)
      if(i%5===3)continue
      const l=left+.177,r=right-.173
      // f0377–0379: the bays flanking the double doors have opaque
      // folded sheets with fine joints and a brown strip at the far end.
      if((b===gateNorth&&i===n-1)||(a===gateSouth&&i===0)){
        const panel=(u:number,v:number,d:number,c:number)=>
          m.quad(p(u,-1.406,d),p(v,-1.406,d),p(v,-.045,d),p(u,-.045,d),c,105)
        const outer=b===gateNorth?l:r-.218
        panel(l,r,.027,0xdadbd0)
        for(let k=1;k<12;k++){
          const t=lerp(l,r,k/12)
          panel(t-.007,t+.007,.037,0xbab9ac)
        }
        panel(outer,outer+.218,.047,0x906748)
        continue
      }
      m.quad(p(l,-1.406,.027),p(r,-1.406,.027),p(r,-.045,.027),p(l,-.045,.027),0xd0d1b9,105)
      for(let k=0;k<=13;k++){
        const t=lerp(l,r,k/13)
        m.box(p(t,-.715,.043),.041,1.37,.021,0x9b9e8a)
      }
    }
  }
  const gateY=s.height(-606.283,midGate)
  const gate=(t:number,h:number,x=-606.283)=>point(x,t,gateY+h)
  g.block(gate(gateNorth,-.38),gate(gateSouth,-.38),2.577)
  for(const z of [gateNorth-.215,gateSouth+.215]){
    const a=gate(z-.215,-.321,-606.048),b=gate(z+.215,-.321,-606.048)
    g.block(a,b,2.965)
    m?.box(gate(z,1.158,-606.267),.444,2.958,.427,0x77756c)
    m?.box(gate(z,2.651,-606.267),.511,.073,.486,0x93948b)
  }
  for(const [x,t,u,z] of [[-609.276,-350,-609.276,-309.456],[-609.276,-350,-613.385,-350],
    [-613.385,-350,-613.385,-309.456],[-609.276,-309.456,-613.385,-309.456]]){
    g.block(point(x,t,-1.961),point(u,z,-1.961),8.331)
  }
  if(m){
    const finish=m.finishKind
    m.finishKind=105
    for(let k=0;k<12;k++){
      const a=lerp(gateNorth,gateSouth,k/12),b=a+.207
      m.box(gate((a+b)/2,1.052),.063,2.112,.206,k%2?0xd8d9cc:0xd1d3c6)
      m.box(gate(a,1.051,-606.246),.021,2.118,.016,k===6?0x535249:0x91958a)
      m.box(gate((a+b)/2,.041,-606.244),.016,.078,.203,0x99988b)
    }
    for(const h of [.014,2.141])m.beam(gate(gateNorth,h),gate(gateSouth,h),.109,.064,0x6b6459)
    m.box(gate(midGate,.773,-606.201),.072,.056,.354,0x423e34)
    m.box(gate(midGate,.718,-606.143),.051,.115,.072,0x514838)
    m.finishKind=finish
    m.box(point(-611.331,-329.728,1.745),4.109,8.387,40.544,0xe0daca)
    m.box(point(-611.331,-329.728,5.961),4.413,.182,40.846,0xb9b6a6)
    for(const h of [2.086,5.421])m.beam(point(-609.237,-350,h),point(-609.237,-309.456,h),.15,.119,0xaaa79b)
    for(const z of [-349.71,-333.079,-309.962]){
      m.pipe(point(-609.098,z,-1.32),point(-609.098,z,5.67),.066,0x64665c,7)
    }
    for(let i=0;i<12;i++){
      const a=-349.008+3.321*i,b=a+1.805
      for(const h of [-.377,2.978]){
        const p=(x:number):Plane=>(t,y)=>point(x,t,h+y)
        panel(m,p(-609.226),a,b,0,1.757,metal)
        for(let j=0;j<3;j++){
          const l=a+j*.601
          panel(m,p(-609.21),l+.038,l+.571,.059,1.703,glass[(i+j)%6],6)
          m.box(p(-609.187)(l,.892),.091,1.79,.059,porcelain)
        }
        for(let j=0;j<7;j++)m.beam(p(-609.166)(a,.149+j*.209),p(-609.166)(b,.149+j*.209),.035,.024,granite)
        if(i%3!==1)m.quad(p(-609.18)(a,1.742),p(-609.18)(b,1.742),
          p(-608.788)(b,1.45),p(-608.788)(a,1.45),0xd2cfc3)
      }
    }
  }
  // f0362–0380 place the speed post about 3.4 m north of the gate seam.
  // At the stone landing the dry shoulder ends before the bank drops.
  // Seat the collar on its own patch of ground, clear of the wheel run.
  const z=midGate-3.41,postX=lakeAxis(z)+4.04
  const base:P=[postX,s.height(postX,z),z]
  const p=(d:number,y:number,b=0):P=>[base[0]-d,base[1]+y,z+b]
  for(let j=0;j<8;j++){
    const foot=(k:number)=>p(.154*Math.cos(k*pi/4),-.1,.154*Math.sin(k*pi/4))
    g.block(foot(j),foot(j+1),5.87)
  }
  if(m){
    const silver=0xb7bcb9
    m.finishKind=105
    m.pipe(p(0,-.061),p(0,.224),.207,0x767e78,12,true)
    m.pipe(p(0,.21),p(0,5.936),.113,silver,12,true)
    m.pipe(p(0,5.759),p(8.396,5.759),.075,silver,9,true)
    m.pipe(p(.008,5.068),p(2.472,5.681),.046,silver,7)
    m.box(p(-.217,2.681),.284,.614,.446,silver)
    for(const d of [3.46,5.22,7.785,8.296]){
      m.pipe(p(d,5.704),p(d,5.954),.025,metal,6)
      m.box(p(d,5.972),.131,.126,.317,silver)
      m.box(p(d,5.962,-.166),.112,.104,.036,metal)
    }
    m.pipe(p(4.158,5.765,.078),p(4.158,5.765,-.139),.421,0xb1323b,32,true)
    m.pipe(p(4.158,5.765,-.14),p(4.158,5.765,-.158),.347,0xf1f0e6,32,true)
    write?.(m,'30',(u,v)=>p(4.158+(u-.5)*.229,5.972-v*.436,-.171),0x1c201c)
    for(const d of [1.96,2.664])m.pipe(p(d,5.78),p(d,4.729),.034,metal,6)
    m.box(p(2.31,4.699),1.097,.842,.106,0x242b2b)
    m.box(p(2.31,4.699,-.061),.932,.625,.036,0x18453d)
    for(const z of [-375.013,-346.143,-317.145]){
      const point=(d:number,y:number)=>at(5.299-d,z,y)
      for(const side of [-1,1]){
        const a=side*.122,b=side*.665
        m.quad(point(a,2.963),point(b,2.963),point(b,4.461),point(a,4.461),side<0?0xb12d68:0xdce3dc,105)
        m.quad(point(a,3.014),point(b,3.182),point(b,3.255),point(a,3.078),0x729896,105)
        for(const y of [2.94,4.479])m.pipe(point(0,y),point(side*.704,y),.017,silver,5)
      }
    }
  }
  // Append to the previous contact page, keeping all original face IDs.
  if(!s.layers?.relief?.entries?.sites.has('relief-steps-693383709'))landing()
  g.end()
}

// Western crossing of Huashan Road. Each row is the lip on the asphalt,
// the inside of its footpath, and the rise at the dropped crossing.
type PathCut=[number,number,number,number,number]
function islandCurbs(s:SurfaceData,g:Site){
  const {m}=g
  function run(cuts:PathCut[],redFrom=Infinity){
    for(let j=1;j<cuts.length;j++){
      const redBlocks=j>redFrom
      const a=cuts[j-1],b=cuts[j],n=Math.ceil(Math.hypot(a[0]-b[0],a[1]-b[1])/.969)
      const p=(i:number,t:number,h=0):P=>{
        const u=i/n,x=lerp(lerp(a[0],b[0],u),lerp(a[2],b[2],u),t)
        const z=lerp(lerp(a[1],b[1],u),lerp(a[3],b[3],u),t)
        const onLot=z>=-185.905&&z<=-170.823&&(Math.abs(x+608.357)<.003||Math.abs(x+589.352)<.003)
        const y=onLot?parkingY(x,z):s.height(x,z)+lerp(lerp(a[4],b[4],u),.103,t)
        return [x,y+h,z]
      }
      for(let i=0;i<n;i++){
        const a=p(i,0),b=p(i+1,0),c=p(i+1,1),d=p(i,1)
        const ink=redBlocks?(i%2===0?0xb28676:0xae8172):0xc2c1b8
        g.floor(a,b,c,d,ink,redBlocks?89:88)
        if(!m)continue
        const q=(u:number,v:number,t:number):P=>{
          const l=p(u,0),r=p(u,1)
          return [lerp(l[0],r[0],v),lerp(l[1],r[1],v)+t,lerp(l[2],r[2],v)]
        }
        m.quad(a,b,lift(b,-.266),lift(a,-.266),0xaaa89c,84)
        m.quad(c,d,lift(d,-.341),lift(c,-.341),0x918b81,88)
        m.beam(lift(a,-.025),lift(b,-.025),.174,.074,0xe3ddce)
        if(j<4||redBlocks)m.beam(lift(d,-.021),lift(c,-.021),.117,.071,0xd8d3c6)
        if(!redBlocks)m.quad(q(i,.52,.013),q(i+1,.52,.013),q(i+1,.61,.013),q(i,.61,.013),0xcbb692,105)
        m.beam(lift(a,.001),lift(d,.001),.018,.008,0x77756d)
      }
    }
  }
  const south=(z:number,side:number):PathCut=>{
    const at=palmAxis(z),lot=z>=-185.905&&z<=-170.823
    return [at+side*(z<=-168.46?3.817:3.705),z,lot?(side>0?-589.352:-608.357):at+side*6.967,z,.113]
  }
  run([
    [-599.284,-213.25,-602.55,-213.25,.102],[-599.25,-206.71,-602.534,-206.71,.105],
    [-599.221,-205.47,-602.506,-205.47,.029],[-599.19,-203.29,-602.435,-203.29,.036],
    [-599.267,-202.16,-602.654,-202.61,.078],[-599.511,-201.493,-602.803,-202.527,.097],
    [-599.95,-200.99,-602.938,-202.499,.102],[-600.6,-200.522,-603.152,-202.602,.117],
    [-601.303,-200.331,-603.327,-202.756,.113],[-602.16,-200.479,-603.662,-202.974,.074],
    [-602.942,-200.851,-604.053,-203.262,.035],[-604.899,-202.305,-605.745,-204.935,.04],
    [-607.171,-203.986,-608.342,-206.608,.093],[-609.37,-205.626,-610.883,-208.66,.117]
  ],8)
  run([
    [-613.038,-199.061,-614.35,-196.64,.117],[-609.795,-196.638,-611.39,-194.272,.083],
    [-608.929,-195.989,-610.429,-193.656,.029],[-606.591,-194.255,-608.329,-191.737,.036],
    [-605.503,-193.426,-607.056,-190.705,.114],[-603.938,-192.231,-605.208,-189.64,.115],
    [-603.642,-191.527,-604.698,-188.651,.113],[-603.424,-190.83,-604.533,-188.164,.113],
    [-603.082,-189.981,-604.402,-187.639,.111],[-602.253,-188.397,-605.327,-186.716,.105],
    [-601.162,-186.994,-606.068,-186.369,.104],
    south(-185.904,-1)
  ],0)
  run([-185.904,-180,-175,-170.824,-168.46,-155.271,-147.516].map(z=>south(z,-1)))
  run([
    [-589.517,-185.904,-589.352,-185.904,.113],
    [-590.405,-185.079,-589.352,-185.079,.113],
    [-591.524,-184.466,-589.352,-184.466,.113],
    [-592.691,-183.961,-589.352,-183.961,.113],
    ...[-183.16,-180,-175,-170.824,-168.46,-155.271,-147.516].map(z=>south(z,1))
  ])
}

// 03:28–03:35. Fit the ring to the centre of the nineteen surveyed
// points of 857432463.0. The lane centre radius stays at 5.36 m.
function island(s:SurfaceData,g:Site){
  const m=g.m,base=s.height(cx,cz)
  islandCurbs(s,g)
  for(const [left,right] of [[-617.64,-608.357],[-589.352,-578.764]]){
    const p=(x:number,z:number,h=0):P=>[x,parkingY(x,z)+h,z]
    const west=left< -600,front=west?right:left,rear=west?left:right
    for(let j=0;j<5;j++){
      const a=-185.904+3.016*j,b=a+3.016
      g.floor(p(left,a),p(right,a),p(right,b),p(left,b),0x8f8c83,80)
      m?.beam(p(front,a,.006),p(rear,a,.006),.081,.013,0xd3cfbc)
      m?.quad(p(rear,a),p(rear,b),p(rear,b,-.796),p(rear,a,-.796),0x96948c,88)
      for(const z of [a,b])if(z===-185.904||z> -171){
        m?.quad(p(left,z),p(right,z),p(right,z,-.639),p(left,z,-.639),0xa6a49b,88)
      }
    }
  }
  // Clear the complete 7.2 m carriageway around the polygonal ring.
  const radial=(t:number,r:number,h:number):P=>{
    const d=r*(1.676/1.95)
    return [cx+Math.cos(t)*d,base+h,cz+Math.sin(t)*d]
  }
  const profile=[
    [1.95,-.12,0x807769],[1.95,.051,0x958673],[1.915,.107,0xd3c1aa],
    [1.852,.141,0xaa9681],[1.84,.177,0x887968],[1.91,.237,0xc7b79f],
    [1.914,.319,0xc6b9a7],[1.873,.38,0x978872],[1.832,.401,0xa19183],
    [1.837,.482,0xa89982],[1.926,.514,0xded1bd],[1.934,.565,0xbbaa93],
    [1.884,.597,0xd8cbb9],[1.711,.597,0xe0d6c4],[1.711,.524,0x887762],
    [1.615,.526,0x584735],[1.616,.674,0x445226],[1.46,.768,0x6d803f],
    [1.058,.753,0x556d2b],[1.035,.845,0x597032],[.594,.91,0x65793e]
  ]
  for(let i=0;i<64;i++){
    const a=i*pi/32,b=(i+1)*pi/32
    const p=(r:number,y:number)=>radial(a,r,y),q=(r:number,y:number)=>radial(b,r,y)
    for(let j=1;j<profile.length;j++){
      const [u,h]=profile[j-1],[v,l,c]=profile[j]
      m?.quad(p(u,h),p(v,l),q(v,l),q(u,h),c,105)
    }
    m?.tri(p(.594,.91),[cx,base+.946,cz],q(.594,.91),0x647331)
    m?.beam(radial(a+.017,1.852,.445),radial(b-.017,1.852,.445),.048,.069,0xd5c1a4)
    if(i%2===0){
      const c=radial(a+pi/16,1.941,.61)
      g.block(p(1.941,-.106),lift(c,-.716),.716)
      if(!m)g.deck.push(cx,base+.61,cz,...c,...p(1.941,.61))
    }
  }
  if(m){
    for(let j=0;j<128;j++){
      const a=j*pi/64
      m.plant(radial(a,1.24+.274*m.rand(),.592),.259+.087*m.rand(),3)
      m.plant(radial(a,.97*Math.sqrt(m.rand()),.68),.33+.096*m.rand(),3)
    }
    // Low mound of flowers above the outer clipped hedge.
    for(let j=0;j<174;j++){
      const r=Math.sqrt(m.rand())*1.063,a=j*2.4
      const p=radial(a,r,.99-.126*r*r+.092*m.rand())
      const c=[0xba3a46,0xd8545e,0xb9324c,0xe37063,0xe8968b][j%5]
      for(let k=0;k<4;k++){
        const x=.082*Math.cos(a+k*pi/2),z=.082*Math.sin(a+k*pi/2)
        m.tri(p,[p[0]+x,p[1]+.065,p[2]+z],[p[0]-z,p[1]+.064,p[2]+x],c)
      }
    }
    const stripe=(x:number,z:number,u:number,v:number)=>{
      const p=(i:number,t:number):P=>{
        const a=x+u*i-v*t,b=z+v*i+u*t
        return [a,s.height(a,b)+.008,b]
      }
      for(let i=-4;i<=4;i++)for(let j=0;j<6;j++){
        const l=.778*i-.198,r=.778*i+.198,a=-1.54+j*.51,b=a+.51
        m.quad(p(a,l),p(a,r),p(b,r),p(b,l),0xe8e8de,105)
      }
    }
    stripe(-595.47,-204.4,.0245,.9997)
    stripe(-605.61,-198.164,.8013,.5982)
  }
  g.end()
}

// Match individual support heights where specified. Other campus flights
// retain the original continuous walking surface.
function flight(g:Site,point:(side:number,run:number,y:number)=>P,w:number,length:number,
                low:number,high:number,n:number,paint=false,treads=false){
  const {m}=g
  const p=(t:number,h:number,j:number)=>point(t,j*length/n,h)
  const at=(t:number,i:number)=>p(t,lerp(low,high,i/n),i)
  if(!m){
    if(treads){
      for(let i=0;i<n;i++){
        const y=lerp(low,high,(i+1)/n)
        g.floor(p(-w,y,i),p(w,y,i),p(w,y,i+1),p(-w,y,i+1),0)
      }
      return
    }
    const a=at(-w,0),b=at(w,0),c=at(w,n),d=at(-w,n)
    g.deck.push(...a,...b,...c,...a,...c,...d)
    return
  }
  for(let i=0;i<n;i++){
    const y=lerp(low,high,(i+1)/n),h=lerp(low,high,i/n)
    const front=(t:number,y:number)=>p(t,y,i)
    const tint=paint?[0xa53346,0xae3947,0xb8424d,0xb84b52,0xc16a6c,0xcf8880,0xe7bdb3,0xe4d4c6][Math.floor(i*8/n)]:0x818681
    m.quad(front(-w,h),front(w,h),front(w,y),front(-w,y),tint,105)
    m.quad(front(-w,y),front(w,y),p(w,y,i+1),p(-w,y,i+1),paint?0xbba69f:0xadb0ac,84)
    m.beam(front(-w,y-.005),front(w,y-.005),.029,.018,paint?0xe5d7c7:0xd3d3ca)
    for(const side of [-w,w])
      m.quad(front(side,h),p(side,low-.17,i+1),p(side,y,i+1),front(side,y),0x73736a,105)
  }
}


// 03:16–03:24. The short return at -270.71 and the curved one at
// -255.60 are deliberately asymmetric. They bracket the original recess
// of 613986253. The glass is recessed behind the white piers.
function art(s:SurfaceData,g:Site,write?:Write){
  const installed=s.layers?.cuts?.sites.some(site=>site.asset==='art24')
  const {m}=g,lo=installed?doorY:hallFloor,w=7.185,landingEdge=installed?courtEdge:-613.23
  const risers=installed?6:5,baseY=installed?forecourtY:hallToe
  // f0401–405: the low outside corner almost meets the date plinth.
  // The stair is offset south of the doors. Its upper landing splays
  // back to the old column grid, with no change to the building line.
  const toe=installed?-610.62:-608.705,top=toe-(installed?2.28:2.285),left=7.206,right=installed?5.5:6.38
  // The landing and the stair run inside the walls, while the flat
  // sidewalk continues across the wider grass-side apron.
  const cheek=5.83,stairLeft=installed?cheek:left
  const p=(t:number,y:number,x:number):P=>[x,y,hallZ+t]
  const landing=(t:number,x:number)=>p(t,lo,x)
  const apron=(t:number,u:number):P=>{
    const a=avenueEdge(hallZ+t),x=lerp(a,toe,u)
    return p(t,installed?forecourtY:lerp(s.height(a,hallZ+t)+.026,baseY,u),x)
  }
  // Dark joints between the granite flags stop at the light-coloured kerb.
  for(let i=-4;i<4;i++){
    const a=lerp(-right,left,(i+4)/8),b=lerp(-right,left,(i+5)/8)
    for(let j=0;j<7;j++){
      const u=j/7,v=(j+1)/7
      const A=apron(a,u),B=apron(b,u),C=apron(b,v),D=apron(a,v)
      g.floor(A,B,C,D,(i+j)%2===0?0xc2beb5:0xc9c5bc,84)
      if(!j)m?.quad(lift(A,-.128),lift(B,-.128),B,A,0xaca89c,84)
      m?.beam(A,D,.021,.009,0x99968e)
      m?.beam(C,D,.024,.009,0x928e85)
      if(i===3)m?.beam(B,C,.021,.009,0x99968e)
      if(i===-4||i===3){
        const [q,r]=i===3?[B,C]:[A,D]
        m?.quad(q,r,p(r[2]-hallZ,-1.76,r[0]),p(q[2]-hallZ,-1.76,q[0]),0x928d83)
        m?.beam(q,r,.169,.15,0xb2b0a1)
      }
    }
  }
  flight(g,(t,d,y)=>p(t+(stairLeft-right)/2,y,toe-d),(stairLeft+right)/2,toe-top,baseY,lo,risers,false,!!installed)
  if(!installed)g.floor(landing(-w,landingEdge),landing(w,landingEdge),landing(w,-619.87),landing(-w,-619.87),0xaaa89f,84)
  // Four pairs of granite wheel stops leave an accessible central aisle.
  for(const sign of [-1,1])for(let j=0;j<4;j++){
    const t=sign*(1.643+(sign<0?1.44:1.613)*j)
    const c=apron(t,.168),h=.461
    const q=(a:number,b:number,y=0):P=>[c[0]+a*.247,c[1]+y,c[2]+b*.246]
    const corners=[q(-1,-1),q(-1,1),q(1,1),q(1,-1)]
    const top=corners.map((v,i)=>lift(v,i===2?h-.084:h))
    for(let k=0;k<4;k++){
      const n=(k+1)%4
      g.wall(lift(corners[k],-.097),lift(corners[n],-.097),top[n],top[k],0xbab8ad,92)
    }
    m?.quad(top[0],top[1],top[2],top[3],0xd0cdc3,92)
  }
  // In 404–407 the angled bronze face stands in its own grass verge,
  // clear of the stone stops. The base leans back toward the curved wing.
  // Independent f0405–406 parallax fixes the two visible top corners.
  const board=(u:number,h:number,d=0):P=>[-602.407-.052*u+d-.075*(.539-h),h,-253.98-u-.052*d]
  const row=(y:number)=>[board(-1.606,y),board(1.606,y),board(1.606,y,-1.452),board(-1.606,y,-1.452)]
  const foot=row(-1.691),rim=row(.539)
  for(let j=0;j<4;j++){
    const k=(j+1)%4
    g.wall(foot[j],foot[k],rim[k],rim[j],j?0x784d42:0x98614b)
    m?.beam(lift(rim[j],-.028),lift(rim[k],-.028),.034,.039,0x98664d)
  }
  if(m){
    m.finishKind=105
    m.quad(rim[0],rim[1],rim[2],rim[3],0x96614d,88)
    for(let j=0;j<30;j++){
      const t=lerp(-1.605,1.605,j/30),u=t+.105
      m.quad(board(t,-1.478,.006),board(u,-1.478,.006),board(u,.495,.006),board(t,.495,.006),
        [0x935f4c,0x945d48,0x935f49,0x996450][j%4])
    }
    const label=(t:number,y:number,d=.023)=>board(t,y,d)
    m.quad(label(.005,.107),label(1.406,.107),label(1.406,.373),label(.005,.373),0x763c33)
    write?.(m,'湾区设计与艺术学院',(u,v)=>label((u-4)*.145+.705,.329-.159*v,.048),0xe4b3a5)
  }
  for(const sign of [-1,1]){
    const t=sign*w
    const face=sign>0?-616.09:-615.37
    const edge=sign>0?stairLeft:-right
    if(!installed)g.block(landing(t,face),landing(t,-619.3),8.72)
    if(!installed)g.block(landing(t,-619.22),landing(sign*1.437,-619.22),3.16)
    g.block(p(t,-1.712,face),p(t+sign*2.742,-1.712,face),5.17)
    if(m){
      const a=landing(edge,top),b=landing(t,landingEdge),c=landing(t,face)
      m.quad(a,b,lift(b,-1.47),lift(a,-1.47),0x928f84,84)
      m.quad(b,c,lift(c,-1.47),lift(b,-1.47),0x928f84,84)
      // Return the stone facing below each riser, down to the lawn.
      for(let i=0;i<risers;i++){
        const step=(toe-top)/risers,x=toe-step*i,d=edge-sign*.008,y=lerp(baseY,lo,(i+1)/risers)
        m.quad(p(d,y,x),p(d,y,x-step),p(d,-1.674,x-step),p(d,-1.674,x),0x73736a)
      }
    }
    if(!installed)column(g,landing(sign*3.755-.1,-614.093),6.932,.52)
  }
  anniversary(g)
  artCurve(g)
  artNorth(g,!!installed)
  // The installed college already owns its courtyard, stairs and landings.
  if(!installed){artCourt(g);artLightwell(g)}
  if(installed){
    const columnX=-614.36,columns=[3.602,-2.896],frontX=-610.963,bridgeX=-615.74
    // Use one column grid for the fitted bases and the wall contacts. Both
    // shafts meet the landing on a 116 mm black shoe (f0401–0403).
    for(const z of columns){
      const foot=landing(z,columnX)
      column({...g,m:undefined},foot,8.185,.451)
      if(!m)continue
      const finish=m.finishKind
      m.finishKind=105
      m.pipe(lift(foot,.116),lift(foot,8.185),.451,0xf1f0eb,32,true)
      m.pipe(foot,lift(foot,.116),.469,0x181d1e,32,true)
      for(let i=1;i<=5;i++){
        const y=.971*i
        m.pipe(lift(foot,y),lift(foot,y+.015),.458,0x474647,32)
      }
      m.finishKind=finish
    }
    // f0402 / 403 / 405: the outer brick corner and canopy lip
    // triangulate to x=-610.96. The white downpipe is on the return,
    // 3.1 m behind that corner. The dark grille faces the stairs.
    g.floor(landing(-right,top),landing(stairLeft,top),landing(stairLeft,courtEdge),landing(-right,courtEdge),0xa09f95,84)
    const reveal=()=>{
      const q=(d:number,h:number,r=0)=>p(cheek+r,h,d)
      const width=2.28,stoneX=-611.12,pipeX=-614.17,end=-616.074
      const sill=1.785,base=-1.71,head=23.32
      const join=(h:number):P=>[end,h,-253.271]
      g.wall(q(stoneX,base),q(doorX,base),q(doorX,sill),q(stoneX,sill),0x6e6457,88)
      g.wall(q(stoneX,base),q(stoneX,base,width),q(stoneX,sill,width),q(stoneX,sill),0x958f80,88)
      g.wall(q(stoneX,base,width),join(base),join(sill),q(stoneX,sill,width),0xa59d90,88)
      // Stop the curb-width shoulder at the front face of the cheek.
      g.floor(p(cheek,baseY,toe),p(left,baseY,toe),p(left,baseY,stoneX),p(cheek,baseY,stoneX),0xb9b5ae,84)
      if(!m)return
      const courses=(point:(u:number,h:number)=>P,span:number,shadow:boolean)=>{
        for(let j=0;j<12;j++){
          const y=base+j*(sill-base)/12
          for(let l=j%2?-.336:0;l<span;l+=.714){
            const a=Math.max(0,l),b=Math.min(l+.695,span)
            if(b<=a)continue
            const shades=shadow?[0x928b82,0x887f71,0x9e9589]:[0xc7c3b6,0xbfb9ae,0xd1cabb]
            m.quad(point(a,y),point(b,y),point(b,y+(sill-base)/12-.014),point(a,y+(sill-base)/12-.014),shades[(j+Math.round((l+.34)*3))%3],88)
          }
        }
      }
      courses((u,y)=>q(stoneX+.01,y,u),width,false)
      courses((u,y)=>q(stoneX-u,y,-.012),3.59,true)
      // Side window, recessed passage and rainwater leader. The leader
      // does not run across the window or the forward-facing brickwork.
      const grilleX=stoneX-.744
      m.box(q(grilleX,.817,-.029),.996,1.471,.036,0x171c1d)
      for(let i=0;i<7;i++)m.box(q(grilleX-.459+i*.153,.817,-.067),.035,1.466,.035,0x363c3d)
      m.box(q(grilleX,.12,-.061),1.041,.065,.092,0x323430)
      m.box(q(-615.51,1.139,-.023),1.72,3,.036,0x17191a)
      m.pipe(q(pipeX,lo,-.074),q(pipeX,7.69,-.074),.053,0xdad9d0,10,true)
      for(const h of [1.246,3.124,4.914,6.202])m.pipe(q(pipeX,h,-.074),q(pipeX,h+.04,-.074),.066,metal,8,true)
      m.beam(q(stoneX,sill,-.042),q(bridgeX,sill,-.042),.056,.062,0x7d786e)
      m.beam(q(stoneX+.045,sill),q(stoneX+.045,sill,width),.062,.062,0x8a8176)
      // The cap overhangs the granite. Continue the brickwork down the
      // entire cheek to the door, then return it to the curved wing.
      const face:Plane=(r,h)=>q(frontX,h,r)
      m.quad(q(frontX,sill),q(frontX,sill,width),join(sill),q(end,sill),0xa69b8c,88)
      m.quad(q(frontX,sill,width),join(sill),join(head),q(frontX,head,width),red,89)
      m.quad(q(frontX,sill),q(doorX,sill),q(doorX,head),q(frontX,head),0x874f45,89)
      m.quad(q(frontX,head),q(frontX,head,width),join(head),q(doorX,head),red,89)
      const l=1.02,r=1.774
      panel(m,face,0,l,sill,head,red,89)
      panel(m,face,r,width,sill,head,red,89)
      panel(m,face,l,r,sill,2.97,red,89)
      for(const u of [l,r])m.quad(q(frontX,2.97,u),q(frontX-.23,2.97,u),
        q(frontX-.23,head,u),q(frontX,head,u),0x834f45,89)
      // Two vertically stacked lights, with a short spandrel at
      // canopy level. Neither follows the higher wing's floor spacing.
      let bottom=2.97
      for(const [i,h] of [3.374,6.25,9.632,13.56,17.488,20.617].entries()){
        const top=h+(i===0?1.837:1.877)
        panel(m,face,l,r,bottom,h,red,89)
        panel(m,(u,y)=>q(frontX-.097,y,u),l,r,h,top,i<2?0x97a399:glass[i],6)
        for(const y of [h,h+.337,top-.348,top])
          m.box(q(frontX-.06,y,(l+r)/2),.134,.04,r-l,0x353635)
        for(const u of [l,r])m.box(q(frontX-.057,(h+top)/2,u),.097,top-h,.04,metal)
        if(i!==1){
          m.box(q(frontX,bottom+.005,width/2),.062,.049,width,0x814840)
          m.beam(q(frontX,bottom,-.014),q(bridgeX,bottom,-.014),.047,.049,0x693d35)
        }
        bottom=top
      }
      panel(m,face,l,r,bottom,head,red,89)
    }
    reveal()
    g.wall(p(-5.5,-1.71,-613.878),p(-5.5,-1.71,doorX),
      p(-5.5,2.575,doorX),p(-5.5,2.575,-613.878),0x7d756a,88)
    // Flat vestibule behind the glass. The camera cannot see the inside
    // return: turn the connection to the original upper gallery sideways
    // rather than carrying the old grade straight through the entrance.
    const opening=1.04,back=-619.58,inner=-617.16
    const a=.9,b=5.76,head=2.66,outer=7.3
    const slab=(x:number,u:number,r:number,t:number,y:number)=>
      g.floor(p(u,y,x),p(t,y,x),p(t,y,r),p(u,y,r),0xaca99c,84)
    slab(doorX,-5.5,back,a,lo)
    slab(doorX,a,inner,outer,lo)
    const half=(inner-back)/2
    flight(g,(t,d,y)=>p(a+d,y,back+half+t),half,b-a,lo,head,20,false,true)
    slab(inner,b,back,outer,head)
    g.wall(p(a,lo,inner),p(b,lo,inner),p(b,head,inner),p(a,lo+.022,inner),0x968979)
    g.wall(p(b,lo,inner),p(outer,lo,inner),p(outer,head,inner),p(b,head,inner),0x968979)
    g.wall(p(-5.5,lo,back),p(a,lo,back),p(a,head,back),p(-5.5,head,back),0x232621)
    if(m){
      for(let i=0;i<6;i++){
        const z=-5.5+(a+5.5)*(i+.5)/6
        m.box(p(z,1.12,back+.038),.058,2.79,1.019,i%2?0x323b34:0x2c3832)
      }
      for(const y of [lo+.067,2.149,2.57])m.box(p(-2.3,y,back+.094),.059,.064,6.4,0x191919)
    }
    g.block(p(a,lo,inner),p(outer,lo,inner),3.96)
    if(m){
      rail(m,p(a,lo,inner),p(b,head,inner),.926,0x565452)
      rail(m,p(b,head,inner),p(outer,head,inner),.926,0x565452)
    }
    for(const side of [-1,1]){
      const end=side>0?cheek:-5.5,t=side*opening
      g.block(landing(t,doorX),landing(end,doorX),3.65)
      const z=(end+t)/2,span=Math.abs(end-t)
      if(m){
        // Tall bronze-framed lights. The transom sees much more
        // sky than the lower panes under the projecting gallery.
        m.box(p(z,.86,doorX-.077),.115,2.42,span,0x221d19)
        for(let j=0;j<4;j++){
          const u=lerp(t,end,j/4),v=lerp(t,end,(j+1)/4)
          const glass=(l:number,h:number)=>p(lerp(u,v,l),h,doorX+.005)
          const pane=(a:number,b:number,ink:number)=>m.quad(glass(.017,a),glass(.983,a),
            glass(.983,b),glass(.017,b),ink,6)
          pane(lo+.054,1.669,[0x3f3933,0x393b32,0x32332b,0x342e28][j])
          pane(1.709,2.023,[0x606255,0x555747,0x5a584b,0x526055][j])
        }
        for(let j=0;j<=4;j++){
          const u=lerp(t,end,j/4)
          m.box(p(u,.86,doorX+.04),.065,2.42,.046,0x1f1916)
          m.box(p(u+.017,.86,doorX+.075),.006,2.42,.008,0x726354)
        }
        for(const h of [lo+.048,1.69,2.04])m.box(p(z,h,doorX+.044),.057,.056,span,0x211b16)
        const handle=t+side*.138
        m.pipe(p(handle,.592,doorX+.158),p(handle,1.57,doorX+.158),.017,0x979085,8,true)
        for(const h of [.642,1.52])m.pipe(p(handle,h,doorX+.024),p(handle,h,doorX+.158),.019,metal,8)
        // The two leaves sit open against the fixed panes. Keep their
        // frames and handles back inside the reveal, off the walking line.
        const leaf=t+side*.48
        for(const u of [t,leaf+side*.48])m.box(p(u,.705,doorX+.089),.061,2.05,.043,0x202120)
        m.box(p(leaf,1.70,doorX+.089),.061,.064,1,0x202120)
      }
    }
    if(m){
      const x=columnX,edge=frontX-.126,y=6.605
      const galleryWidth=cheek+5.5,mid=(cheek-5.5)/2
      m.box(p(0,1.858,doorX-.041),.112,.31,2.08,0x1b211c)
      panel(m,(z,h)=>p(z,h,doorX+.024),-opening,opening,1.733,2.012,0x585c4f,6)
      m.box(p(0,1.69,doorX+.044),.075,.068,2.08,0x181817)
      // Register the upper galleries and canopy to the same surveyed
      // column bases. The flat landing and six risers set the datum.
      const port=(z:number,h:number,x:number)=>p(z,h-.885,x)
      for(const z of columns){
        m.pipe(port(z,8.72,x),port(z,12.46,x),.409,porcelain,20,true)
        for(const h of [5.995,6.161,6.42,8.59])
          m.pipe(port(z,h,x),port(z,h+.097,x),.549,porcelain,20,true)
      }
      // The upper balconies are deeper than the footbridge. Their left
      // soffit triangulates near x=-612.8, behind the canopy and ahead
      // of the white columns. Leave the opening below the beam clear.
      const balconyX=-612.805
      for(const h of [8.917,12.458]){
        m.box(port(mid,h,(balconyX-619.91)/2),619.91+balconyX,.233,galleryWidth,porcelain)
        m.box(port(mid,h+.405,balconyX),.17,.613,galleryWidth,0x83403e)
        m.box(port(mid,h-.016,balconyX+.045),.175,.151,galleryWidth,0xe7e5dc)
        m.box(port(mid,h-.229,x),.694,.264,galleryWidth,porcelain)
        for(const z of columns)m.box(port(z,h-.214,x),3.38,.24,.728,porcelain)
        rail(m,port(-5.5,h+.712,balconyX),port(cheek,h+.712,balconyX),.641,0x373130,4)
      }
      m.box(port(mid,6.552,(bridgeX-619.91)/2),619.91+bridgeX,.18,galleryWidth,porcelain)
      m.box(port(mid,6.147,x-.065),.252,.469,galleryWidth,0x713634)
      m.box(port(mid,5.927,x-.065),.31,.083,galleryWidth,porcelain)
      for(const z of [-5.33,...columns,cheek-.21])m.box(port(z,6.248,(x+doorX)/2),x-doorX,.301,.24,porcelain)
      // A narrow open gallery directly over the doors.
      m.box(port(mid,3.261,(bridgeX+doorX)/2),bridgeX-doorX,.169,galleryWidth,0xb2a79d)
      m.box(port(.09,3.079,(bridgeX+doorX)/2),bridgeX-doorX,.19,11.19,0x594a41)
      for(const z of [-5.35,-2.67,.07,2.81,5.49])
        m.box(port(z,2.952,(bridgeX+doorX)/2),bridgeX-doorX,.08,.094,0x473d35)
      m.box(port(mid,3.438,bridgeX),.182,.734,galleryWidth,0x874540)
      m.box(port(mid,3.018,bridgeX),.232,.11,galleryWidth,porcelain)
      rail(m,port(-5.5,3.805,bridgeX),port(cheek,3.805,bridgeX),.695,0x322928,4)
      m.box(port(mid,3.797,bridgeX+.028),.19,.045,galleryWidth,0x5b342e)
      for(const z of [-5.22,-3.27,2.6,5.51]){
        m.box(port(z,4.876,doorX+.14),.247,3.171,.249,0x5e3b32)
        m.box(port(z,6.31,doorX+.14),.389,.304,.394,0xafa795)
      }
      for(const xx of [x,edge])m.box(port(mid,y,xx),.19,.269,galleryWidth,0xf2f0e9)
      for(const z of [-5.405,cheek-.095])m.beam(port(z,y-.035,edge),port(z,y-.035,x),.19,.278,porcelain)
      for(let i=0;i<=5;i++){
        const z=-5.26+i*2.168
        m.beam(port(z,y-.057,x),port(z,y-.057,edge),.318,.31,0xebe9dd)
        if(i===5)break
        m.beam(port(z+1.084,y,x),port(z+1.084,y,edge),.071,.107,porcelain)
        for(const u of [.244,.544,.84]){
          const xx=lerp(x,edge,u)
          m.beam(port(z,y+.076,xx),port(z+2.168,y+.076,xx),.078,.079,0xe9eae3)
        }
      }
      for(const z of columns)m.pipe(port(z,y+.13,edge),port(z,8.046,x+.404),.024,granite,6)
      // Keep the opening between the piers clear all the way to the
      // signed court. The narrow display is suspended below the lintel.
      m.box(port(.07,6.064,x+.131),.212,.496,5.69,0x2c2221)
      m.box(port(.07,6.064,x+.246),.032,.39,5.586,0x622124)
      const theme='梦华农·再相逢——艺脉相承三十载'
      write?.(m,theme,(u,v)=>port(.07+((theme.length-1)*.5-u)*5.49/theme.length,6.21-v*.313,x+.281),0xff8871)
    }
  }else if(m){
    m.finishKind=105
    const wall=(x:number):Plane=>(t,y)=>p(t,lo+y,x)
    for(const sign of [-1,1]){
      const t=sign*3.755-.1,base=landing(t,-614.093)
      m.pipe(lift(base,6.915),lift(base,10.918),.419,porcelain,20,true)
      for(const h of [6.377,6.512,7.493])m.pipe(lift(base,h),lift(base,h+.124),.649,porcelain,20,true)
      // Vertical glazed slots in the two red flanking piers.
      const x=sign>0?-616.8:-616.08
      const mid=sign*(w+1.36)
      m.box(p(mid,10.92,x),1.42,25.42,2.76,red)
      m.box(p(mid,4.56,x+.73),.128,.123,2.85,0xa2695e)
      for(let i=1;i<6;i++){
        const a=lo+3.9*i+.68
        panel(m,wall(x+.735),mid-.421,mid+.421,a-lo,a+2.42-lo,0x26393e)
        panel(m,wall(x+.742),mid-.377,mid+.377,a+.059-lo,a+2.37-lo,glass[i%6],6)
        m.box(p(mid,a+1.64,x+.76),.046,.064,.86,metal)
      }
      // Staggered stone ashlar to the underside of the first gallery.
      for(let j=-2;j<13;j++){
        const h=-.94+j*.286,start=mid-1.377
        for(let i=-1;i<5;i++){
          const a=Math.max(0,i*.641+j%2*.318)
          const b=Math.min(2.753,(i+1)*.641+j%2*.318)
          if(b-a<.03)continue
          panel(m,wall(x+.743+.016*m.rand()),start+a+.009,start+b-.008,h,h+.269,
            [0xc8c2af,0xbcb5a5,0xd3cab4,0xd1cabb][(j+2*i+4)%4],84)
        }
      }
      const end=sign>0?-617.04:-616.3
      const returnWall:Plane=(x,h)=>p(toward(sign),lo+h,x)
      function toward(sign:number){return sign*(w-.025)}
      panel(m,returnWall,-619.72,end,2.86,23.36,0x966057,89)
      panel(m,returnWall,-619.72,end,-.81,2.86,0xc0b9a5,88)
      m.pipe(p(toward(sign)-sign*.098,lo,-615.84),p(toward(sign)-sign*.098,lo+7.1,-615.84),.067,0xded9ca,7)
      m.pipe(p(toward(sign)-sign*.098,lo+6.512,-615.84),p(toward(sign)-sign*.098,lo+6.512,-613.592),.072,0xddd7cd,7)
      if(sign>0){
        // Slit window on the return of the stone plinth, behind the dates.
        const z=toward(sign)-.028
        m.box(p(z,1.153,-617.452),1.027,1.986,.048,0x343837)
        for(let j=0;j<5;j++)m.box(p(z-.045,1.153,-617.905+.227*j),.049,2.014,.056,0x5b6260)
        m.pipe(p(z-.016,2.689,-617.622),p(z-.016,2.689,-615.905),.027,metal,6)
        for(const t of [7.404,9.609]){
          m.box(p(t,2.633,-615.943),.257,.137,.176,metal)
          m.box(p(t,2.636,-615.806),.037,.085,.127,0xd7dacd)
        }
      }
    }
    // Back glazing and sliding doors below the setback first gallery.
    panel(m,wall(-619.57),-w,w,6.836,23.69,0x4e4942)
    for(let i=0;i<10;i++){
      const a=lerp(-w,w,i/10),b=a+2*w/10
      if(i<4||i>5)panel(m,wall(-619.285),a+.034,b-.033,.046,2.258,i===3||i===6?0x4e6157:0x344d4f,6)
      panel(m,wall(-619.285),a+.034,b-.033,2.326,2.973,glass[(i+2)%6],6)
      if(i!==5)m.box(p(a,lo+1.496,-619.226),.111,2.991,.081,0x252c2a)
    }
    for(const y of [2.286,2.922])m.box(p(0,lo+y,-619.226),.108,.066,2*w,metal)
    for(const side of [-1,1])m.pipe(p(1.53*side,lo+.78,-619.115),p(1.53*side,lo+1.69,-619.115),.023,granite,7)
    for(let j=0;j<6;j++){
      const h=lo+3.28+j*3.916,x=j===0?-616.32:-613.7
      m.box(p(0,h-.141,(x-619.55)/2),x+619.55,.282,2*w,porcelain)
      m.box(p(0,h+.226,x),.207,.674,2*w,0x94574e)
      m.box(p(0,h-.14,x+.09),.136,.166,2*w,0xe3dcd0)
      if(j===5)break
      rail(m,p(-w,h+.521,x),p(w,h+.521,x),.782,0x393b37,3)
      for(let i=0;i<7;i++){
        const a=lerp(-w,w,i/7),b=a+2*w/7
        if(j>1){
          panel(m,wall(-619.395),a+.069,b-.065,h+.15-lo,h+3.36-lo,glass[(i+j)%6],6)
          for(const w of [.637,2.43])m.box(p((a+b)/2,h+w,-619.35),.072,.061,b-a,metal)
          m.box(p((a+b)/2,h+1.76,-619.35),.072,3.163,.058,metal)
        }
        if(j===1)panel(m,wall(-619.395),a,b,h+.015-lo,h+3.855-lo,red,89)
        if(!j&&i>0&&i<6){
          m.box(p(a+.85,h+.184,x-.45),.39,.364,1.4,0x82554a)
          for(let n=0;n<6;n++)m.plant(p(a+.32+n*.206,h+.347,x-.43),.388,3)
        }
      }
    }
    // f0402 and 0404: five top-lit bays. The projecting white edge and
    // the glazing bars cast separate shadows. Keep the openings between
    // the bars clear instead of turning the glass into opaque soffits.
    const y=6.72,a=-614.264,b=-610.168
    for(const x of [a,b])m.box(p(0,y,x),.23,.314,12.696,0xf1f0e8)
    for(let i=0;i<=5;i++){
      const t=lerp(-6.166,6.166,i/5)
      m.beam(p(t,y-.052,a),p(t,y-.052,b),.41,.338,0xe8e5dc)
      if(i===5)break
      const end=t+2.4664
      m.beam(p(t+1.2332,y+.049,a),p(t+1.2332,y+.049,b),.086,.117,porcelain)
      for(const u of [.268,.583,.904]){
        const x=lerp(a,b,u)
        m.beam(p(t,y+.077,x),p(end,y+.077,x),.084,.102,0xe7e4dc)
        m.beam(p(t,y+.145,x-.068),p(end,y+.145,x-.068),.03,.025,0x72918d)
      }
    }
    // Use the college's 2026 anniversary theme in place of the visitor notice.
    // https://art.scau.edu.cn/2026/1109/c2547a450868/page.htm
    m.box(p(0,lo+6.51,-613.46),.218,.536,6.799,0x2a2826)
    m.box(p(0,lo+6.512,-613.337),.034,.434,6.682,0x7b2d2c)
    const theme='梦华农·再相逢——艺脉相承三十载'
    write?.(m,theme,(u,v)=>p(((theme.length-1)*.5-u)*6.54/theme.length,lo+6.707-v*.39,-613.305),0xff7964)
    for(const side of [-1,1])m.box(p(side*3.176,lo+6.878,-613.43),.095,.456,.079,metal)
    for(const side of [-1,1])m.pipe(p(side*5.61,y+.135,b),p(side*5.61,lo+10.811,-614.518),.031,granite,6)
  }
  g.floor(landing(-right,top),landing(left,top),landing(installed?7.4:w,landingEdge),landing(installed?-5.5:-w,landingEdge),0xaaa89f,84)
  // A shallow verge covers the plinth to its black/yellow course. Match
  // the apron along the kerb and taper all three free edges to grade.
  const sideZ=hallZ+left,edgeX=avenueEdge(sideZ)
  const xs=[Math.min(-612.64,top-.31),top,toe,toe+.165,-607.4,-605.82,-604.8,-603.66,-602.33,-601.15,-600.085]
  const zs=[sideZ,-255.35,-254.91,-253.02,-252.65,-251.97,-251.12,-250.694]
  const turf=(x:number,z:number):P=>{
    const ground=s.height(x,z)+.031
    const flat=ease((x+612.64)/2.5)*ease((-604.8-x)/2.6)*ease((-251.12-z)/1.53)
    const pocket=ease((x+605.8)/2.3)*ease((z-sideZ)/1.05)*ease((-250.694-z)/.61)
    const y=lerp(ground,Math.max(ground,-.945),flat)+.136*pocket
    if(z!==sideZ||x<toe)return [x,y,z]
    const rim=apron(left,(x-edgeX)/(toe-edgeX))[1]+.057
    return [x,Math.min(y,rim),z]
  }
  for(let i=1;i<xs.length;i++)for(let j=1;j<zs.length;j++){
    const a=turf(xs[i-1],zs[j-1]),b=turf(xs[i],zs[j-1])
    const c=turf(xs[i],zs[j]),d=turf(xs[i-1],zs[j])
    g.floor(a,b,c,d,0x819354,4)
    if(j===1&&xs[i]<=top)m?.quad(a,b,lift(b,-.54),lift(a,-.54),0x6c7850,4)
    if(i===1)m?.quad(a,d,lift(d,-.284),lift(a,-.284),0x6c7850,4)
    if(i===xs.length-1){
      m?.quad(b,c,lift(c,-.284),lift(b,-.284),0x6c7850,4)
      m?.beam(b,c,.161,.12,0xc3bcab)
    }
    if(j===1&&xs[i]>-604.81)m?.beam(a,b,.164,.147,0xbcb5a2)
    if(j===zs.length-1)m?.quad(c,d,lift(d,-.284),lift(c,-.284),0x6c7850,4)
  }
  // The low rectangular cover visible just left of the numerals.
  const slab=(i:number,j:number):P=>[-608.71+.492*i,-.718,-251.486+.62*j]
  g.floor(slab(-1,-1),slab(1,-1),slab(1,1),slab(-1,1),0x8c8982,84)
  m?.box(lift(slab(0,0),-.07),.984,.137,1.24,0x716e67)
  m?.box(lift(slab(0,0),-.282),.822,.342,1.099,0x635e58)
  g.end()
}

// Free-standing anniversary numerals on the low plinth left of the
// entrance (03:22–03:23). The counters remain open from either side.
function anniversary(g:Site){
  const {m}=g
  // Parallax against the stone corner in 401, 402, 404 and 405
  // locates the plinth on the lawn, a little ahead of the curved wing.
  const at=(u:number,y:number,d=0):P=>[-610.14+d,.09+y,-253.3-u]
  for(const d of [-.241,.241])g.block(at(-.189,-.963,d),at(2.458,-.963,d),1.388)
  for(const u of [-.189,2.458])g.block(at(u,-.963,-.241),at(u,-.963,.241),1.388)
  if(!m)return
  m.finishKind=105
  m.box(at(1.134,-.746),.482,1.492,2.647,0xe2ded0)
  for(let i=0;i<6;i++)m.box(at(.027+i*.442,-.253,.244),.022,.147,.442,i%2?0xd5b675:0x575755)
  for(const [i,letter] of [...'1996–2026'].entries()){
    const p=(u:number,y:number,d:number)=>at(i*.302+.108*u,.006+.199*y,d)
    const stroke=(line:number[][])=>{
      for(let j=1;j<line.length;j++){
        const [x,y]=line[j-1],[a,b]=line[j]
        const t=Math.atan2((b-y)*.199,(a-x)*.108),dx=.041*Math.sin(t)/.108,dy=-.041*Math.cos(t)/.199
        const face=(d:number)=>[p(x+dx,y+dy,d),p(a+dx,b+dy,d),p(a-dx,b-dy,d),p(x-dx,y-dy,d)]
        const l=face(-.064),r=face(.064)
        m.quad(l[0],l[1],l[2],l[3],porcelain)
        m.quad(r[3],r[2],r[1],r[0],porcelain)
        for(let k=0;k<4;k++){const n=(k+1)%4;m.quad(l[k],r[k],r[n],l[n],0xbfbdb8)}
      }
    }
    if(letter==='1')stroke([[-.64,1.58],[0,1.799],[0,-.012]])
    else if(letter==='–')stroke([[-1.14,.942],[1.14,.942]])
    else if(letter==='2')stroke([[-.857,1.51],[-.548,1.745],[.033,1.836],[.57,1.72],[.841,1.454],[.622,1.17],[-.843,.181],[1.083,.181]])
    else{
      const zero=letter==='0',nine=letter==='9',h=zero?1:nine?1.305:.577
      stroke(Array.from({length:15},(_,k)=>[.909*Math.cos(k*pi/7),h+(zero?.824:.481)*Math.sin(k*pi/7)]))
      if(!zero)stroke(nine?[[.763,1.034],[-.538,-.033]]:[[-.738,.921],[.598,1.836]])
    }
  }
}

// The gallery is open above the sliding entrance. Lateral screen
// walls enclose a lower lobby and a planted court rising to the west.
function artCourt(g:Site){
  const {m}=g,H=hallFloor
  const p=(x:number,t:number,y=0):P=>[x,H+y,hallZ+t]
  const w=7.185
  g.floor(p(-619.87,-w),p(-619.87,w),p(-632.41,w),p(-632.41,-w),0xbab3a8,84)
  for(const t of [-w,w])g.block(p(-619.35,t),p(-652.167,t),7.15)
  const mid=2.145,up=2.703,foot=-632.41,head=-637.684
  for(const side of [-1,1]){
    const a=p(foot,side*mid),b=p(head,side*mid)
    g.block(a,p(foot,side*w),up+.943)
    g.wall(a,b,lift(b,up+.866),lift(a,.852))
    g.floor(lift(a,up),lift(b,up),p(head,side*w,up),p(foot,side*w,up),0xbebdb1,84)
    if(m){
      m.quad(a,b,lift(b,up),lift(a,up),0xb7ad9d,88)
      m.quad(a,lift(a,up),p(foot,side*w,up),p(foot,side*w),0xbfb5a3,88)
      rail(m,lift(a,up),p(foot,side*w,up),.975,metal)
      rail(m,a,lift(b,up),.914,metal,2)
    }
  }
  flight(g,(t,d,y)=>p(foot-d,t,y-H),mid,foot-head,H,H+up,18)
  g.floor(p(head,-w,up),p(-651.63,-w,up),p(-651.63,w,up),p(head,w,up),0xbebdb1,84)
  g.block(p(-651.692,-w,up),p(-651.692,w,up),9.475)
  for(const t of [-3.724,3.612])for(let j=0;j<8;j++){
    const q=(k:number)=>p(-635.62+.894*Math.cos(k*pi/4),t+.894*Math.sin(k*pi/4),up-.021)
    g.block(q(j),q(j+1),.535)
  }
  if(!m)return
  m.finishKind=105
  for(const side of [-1,1]){
    const wall=(t:number):Plane=>(x,y)=>p(x,side*t,y)
    panel(m,wall(w),-652.29,-619.62,-.074,23.59,0xb38372,89)
    panel(m,wall(w-.027),-632.48,-619.62,0,2.853,0xddd1bc,88)
    for(let j=0;j<5;j++){
      const y=3.278+j*3.914,t=side*(j>0?5.96:5.14)
      m.box(p(-634.18,t,y-.143),28.71,.286,j>0?2.453:4.104,0xe4dfd3)
      rail(m,p(-648.36,t-side,y),p(-619.885,t-side,y),.983,0x464643,3)
      for(let i=0;i<6;i++){
        const x=-647.68+4.62*i
        panel(m,wall(w-.043),x,x+3.754,y+.623,y+3.172,glass[(i+j)%6],6)
        m.box(p(x,side*(w-.13),y+1.848),.188,3.716,.271,porcelain)
      }
    }
    for(const x of [-622.132,-628.018,-639.81,-646.14]){
      const b=p(x,side*5.352,x> -632?0:2.804)
      m.pipe(b,p(x,side*5.352,23.42),.269,porcelain,12)
    }
  }
  const back=(x:number):Plane=>(z,y)=>[x,y,z]
  m.box(p(-651.961,0,2.879),.681,.388,2*w,0xb7b09d)
  // The old west elevation keeps its portals and sills. Leave daylight
  // between their mullions in line with the two linked galleries.
  for(const [a,b] of [[-283.1,-267.53],[-259.714,-230.2]])
    panel(m,back(-652.3),a,b,-.97,14.539,0xc2ad94,11)
  panel(m,back(-652.3),-267.53,-259.714,-.962,2.816,0xc2ad94,11)
  for(let i=0;i<5;i++)m.box([-652.29,8.656,-267.53+i*1.954],.203,11.74,.09,metal)
  for(const h of [6.11,9.967,13.739])m.box([-652.283,h,-263.622],.18,.211,7.853,porcelain)
  for(let i=0;i<5;i++)m.box(p(-625.99,-w+i*w*.5,.003),12.31,.011,.073,0x857869)
  for(let i=0;i<4;i++)m.box(p(-622.433-i*2.495,0,.003),.074,.011,2*w,0x857869)
  for(const t of [-3.724,3.612]){
    const shrub=(x:number,z:number,y:number)=>p(-635.62+x,t+z,y)
    m.pipe(shrub(0,0,2.68),shrub(0,0,3.222),.891,0x9e6b4e,12,true)
    m.pipe(shrub(0,0,3.12),shrub(.1,.081,6.427),.117,0x645444,8)
    for(let i=0;i<6;i++){
      const a=2.4*i
      m.pipe(shrub(.04,.039,4.64),shrub(Math.cos(a),Math.sin(a),6.278),.051,0x675944,6)
    }
    for(let i=0;i<134;i++){
      const a=i*2.4,u=m.rand(),r=Math.sqrt(m.rand()*(1-(2*u-1)**2))*1.83
      m.plant(shrub(r*Math.cos(a),r*Math.sin(a),5.236+u*4.48),.788+m.rand()*.472,3)
    }
  }
}

// 03:18. A shallower rounded bay to the north of the lobby has
// narrow top-hung lights and an open underside. Leave the existing
// entrance and its approach at -277.3 on their own levels.
function artNorth(g:Site,recessed:boolean){
  const m=g.m,h=hallFloor
  const front=(d:number):Plane=>(z,y)=>[-612.708+d,h+y,z]
  // The round north corner returns all the way to the side of the
  // entrance in f0403. Use the same arc for its stone base and contacts.
  const radius=recessed?1.17:2.526,offset=recessed?.08:.34
  const cx=-612.708-radius,cz=recessed?-268.65+offset-radius:-273.414
  const rounded=(t:number,y:number,d=0):P=>[
    cx+(radius+d)*Math.cos(t),h+y,cz+(radius+d)*Math.sin(t)]
  const back:Plane=(x,y)=>[x,h+y,cz+radius]
  for(const [a,b] of [[-283.035,-279.38],[-275.58,cz]])g.block(front(0)(a,-1.35),front(0)(b,-1.35),4.16)
  if(!recessed)g.block(back(-616.621,-1.36),back(cx,-1.36),4.17)
  for(let j=0;j<10;j++)g.block(rounded(j*pi/20,-1.364,-offset),rounded((j+1)*pi/20,-1.364,-offset),4.19)
  for(const a of [0,pi/2])g.wall(rounded(a,-1.364),rounded(a,-1.364,-offset),
    rounded(a,2.81,-offset),rounded(a,2.81),0xbcb9a8,88)
  if(!m)return
  panel(m,front(0),-283.035,cz,2.81,23.56,red,89)
  panel(m,front(0),-275.58,cz,-1.345,2.81,0xc9c1ac,88)
  panel(m,front(0),-283.035,-279.38,-1.345,2.81,0xc9c1ac,88)
  panel(m,back,-616.621,cx,2.81,23.56,red,89)
  if(!recessed)panel(m,back,-616.621,cx,-1.36,2.81,0xc4bba7,88)
  for(let i=0;i<10;i++){
    const a=i*pi/20,b=(i+1)*pi/20
    const strip=(l:number,r:number,c:number,k:number,d=0)=>
      m.quad(rounded(a,l,d),rounded(a,r,d),rounded(b,r,d),rounded(b,l,d),c,k)
    strip(-1.364,2.83,0x9f9888,88,-offset)
    // Matched courses continue around the recessed base. Keep the front
    // arris under the soffit and stagger alternate vertical joints.
    for(let j=0;j<12;j++){
      const y=-.631+j*.286
      const l=a+((i+j)%2?0:.0045),r=b-((i+j+1)%2?0:.0045)
      const color=[0xc9c1ae,0xccc7b7,0xd6ccbb,0xc5bfac][(j+((i+(j%2))>>1))%4]
      m.quad(rounded(l,y,.015-offset),rounded(l,y+.273,.015-offset),rounded(r,y+.273,.015-offset),rounded(r,y,.015-offset),color,84)
    }
    if(i===2||i===7){
      const u=(a+b)/2
      m.pipe(rounded(u,2.54,.069-offset),rounded(u,2.568,.246-offset),.092,metal,8,true)
      m.pipe(rounded(u,2.568,.246-offset),rounded(u,2.571,.26-offset),.081,porcelain,8,true)
    }
    strip(2.81,23.57,red,89)
    m.quad(rounded(a,2.81),rounded(a,2.81,-.48),rounded(b,2.81,-.48),rounded(b,2.81),0xc3bcae)
    strip(3.738,3.811,0xb37569,105,.048)
    if(i<3||i>8)continue
    for(let j=0;j<5;j++){
      const y=4.321+j*3.899
      strip(y,y+2.31,metal,105,.024)
      strip(y+.055,y+2.257,glass[(i+j)%6],6,.044)
      if(i%2===1)m.pipe(rounded(a,y,.069),rounded(a,y+2.31,.069),.033,metal,5)
      m.beam(rounded(a,y+.827,.066),rounded(b,y+.827,.066),.051,.042,metal)
    }
  }
  for(let j=0;j<5;j++){
    const y=j*3.899+4.326
    for(const [z,w] of [[-280.86,1.38],[-275.36,.991]]){
      panel(m,front(.028),z-w/2,z+w/2,y,y+2.281,metal)
      panel(m,front(.046),z-w/2+.038,z+w/2-.038,y+.062,y+2.235,glass[(j+1)%6],6)
      if(j%2===0){
        const point=(side:number,dy:number,dx:number)=>front(dx)(z+w*side,dy+y)
        m.quad(point(-.5,.762,.31),point(.5,.762,.31),point(.5,1.73,.052),point(-.5,1.73,.052),glass[j],6)
        m.beam(point(-.5,.762,.31),point(.5,.762,.31),.052,.045,metal)
        for(const side of [-.5,.5])m.pipe(point(side,.762,.31),point(side,1.73,.052),.02,metal,5)
      }
      m.box(front(.137)(z,y-.087),.293,.146,w+.165,porcelain)
    }
  }
  // Close the southern arc against its rectangular reveal.
  const at=(x:number,z:number,y:number):P=>[x,h+y,z]
  for(const [lo,hi,ink,k] of [[-1.386,2.82,0xc9c1ab,88],[2.82,23.63,red,89]]){
    m.quad(at(-616.21,-253.467,lo),at(-616.79,-251.996,lo),
      at(-616.79,-251.996,hi),at(-616.21,-253.467,hi),ink,k)
  }
}

// First-storey stonework set back behind the white curved fascia.
// The polygon and vertical datum follow the existing 24th building.
function artCurve(g:Site){
  const m=g.m,h=hallFloor
  const at=(a:number,y:number,r=15.918):P=>[-625.345+r*Math.cos(a),y,-238.84+r*Math.sin(a)]
  const n=42,start=-1.007,end=1.982
  const angle=(j:number)=>lerp(start,end,j/n)
  const joint=(u:number,y:number):P=>{
    const [x,,z]=at(start,y,15.953)
    return [lerp(-616.062,x,u),y,lerp(-253.271,z,u)]
  }
  g.wall(joint(0,-1.749),joint(1,-1.749),joint(1,2.951),joint(0,2.951),0x918777,88)
  if(m)for(let j=0;j<11;j++){
    const y=h-.284+j*.319
    for(const [l,r] of j%2?[[0,.357],[.37,.989]]:[[0,.628],[.641,.989]]){
      const face=(u:number,v:number)=>{const p=joint(u,v);p[0]+=.014;return p}
      m.quad(face(l,y),face(r,y),face(r,y+.306),face(l,y+.306),j%3?0xc8c2af:0xd3cab4,88)
    }
  }
  for(let i=0;i<n;i++){
    const a=angle(i),b=angle(i+1)
    const p=(y:number,r?:number)=>at(a,y,r),q=(y:number,r?:number)=>at(b,y,r)
    const strip=(lo:number,hi:number,c:number,r=15.918,k=105)=>{
      m?.quad(p(lo,r),q(lo,r),q(hi,r),p(hi,r),c,k)
    }
    g.block(p(-1.649),q(-1.649),5.089)
    const baseY=h-.354
    if(i<27){
      g.wall(p(-1.868,17.242),q(-1.868,17.242),q(baseY,17.242),p(baseY,17.242),0xb5ab98,88)
      g.floor(p(baseY),q(baseY),q(baseY,17.242),p(baseY,17.242),0xc8bdac,88)
      if(i===26)m?.quad(q(baseY),q(baseY,17.242),q(-1.868,17.242),q(-1.868),0xb5ab98)
    }
    // The solid ashlar return runs behind the date plaque. The first
    // round column stands beyond it, beside the narrow grilled windows.
    if(i%6===2&&i>=8&&i<27){
      const base=p(0,16.811)
      base[1]=baseY-.012
      column(g,base,h+3.211-base[1],.427)
    }
    if(!m)continue
    strip(-1.6,h+3.32,0xbeb7a4,15.918,88)
    if(i%2===1&&i>=5){
      strip(h+.09,h+3.24,0x675e52,15.946)
      for(let j=0;j<6;j++)strip(h+.186+j*.484,h+.61+j*.484,0x768884,15.97,6)
      m.pipe(at((a+b)/2,h+.088,15.992),at((a+b)/2,h+3.237,15.992),.028,metal,5)
      for(let j=0;j<12;j++)m.beam(p(h+.169+j*.241,15.995),q(h+.169+j*.241,15.995),.03,.026,metal)
    }else if(i<18){
      for(let j=0;j<(i<5?11:9);j++){
        const y=h-.284+j*.319
        for(let k=0;k<2;k++){
          const cut=(j%2?.343:.686),u=lerp(a,b,k?cut:0)+.00042,v=lerp(a,b,k?1:cut)-.00042
          const ink=(i<5?[0xc8c2af,0xbcb5a5,0xd3cab4,0xd1cabb]:[0xc4b698,0xd5c9ad,0xc9c0a7,0xc3b096])[(i+j+k)%4]
          m.quad(at(u,y,15.953),at(v,y,15.953),at(v,y+.306,15.953),at(u,y+.306,15.953),ink,88)
        }
      }
    }
    if(i===4){
      const unit=(y:number,r:number)=>at((a+b)*.5,y,r)
      m.beam(unit(h+2.507,15.96),unit(h+2.507,16.341),.836,.613,0xb8b9b1)
      m.pipe(unit(h+2.508,16.342),unit(h+2.508,16.396),.245,0x454849,10,true)
      m.pipe(unit(h-.204,16.086),unit(h+2.199,16.086),.041,porcelain,6)
    }
    m.quad(p(h+3.183,15.859),q(h+3.183,15.859),q(h+3.183,17.293),p(h+3.183,17.293),0xbcb9ac)
    strip(h+3.183,h+3.897,porcelain,17.293)
    m.quad(p(h+3.897,15.859),q(h+3.897,15.859),q(h+3.897,17.293),p(h+3.897,17.293),0xcac6b7)
    m.pipe(p(h+3.184,17.298),p(h+3.896,17.298),.014,0x686962,4)
    const r=17.063,inside=15.76
    for(let k=0;k<5;k++){
      const floor=h+3.897+k*3.91,lo=floor+.434,hi=floor+2.812
      const opening=i%10,solid=opening===0||opening===5
      const balcony=!solid&&opening<5&&k!==1
      if(solid){
        strip(floor,floor+3.91,red,r,89)
        continue
      }
      strip(floor,lo,red,r,89)
      strip(hi,floor+3.91,red,r,89)
      m.beam(p(hi+.103,r+.16),q(hi+.103,r+.16),.431,.204,porcelain)
      if(balcony){
        // A full-depth return, with the slab and a white soffit. The
        // compressor sits behind the bars at the left end of the bay.
        strip(lo,hi,0x92594e,inside,89)
        m.quad(p(lo,inside),q(lo,inside),q(lo,r),p(lo,r),0x898279)
        m.quad(p(hi,inside),q(hi,inside),q(hi,r),p(hi,r),porcelain)
        if(opening===1||opening===4){
          const side=opening===1?p:q
          m.quad(side(lo,inside),side(hi,inside),side(hi,r),side(lo,r),red,89)
        }
        if(opening===4&&i<16){
          const u=lerp(a,b,.096),v=lerp(a,b,.932),center=lerp(a,b,.441)
          for(let j=0;j<(k===2?2:1);j++){
            const y=lo+.384+j*.776
            m.beam(at(u,y,r-.6),at(v,y,r-.6),.486,.733,0xc6c2ae)
            m.pipe(at(center,y,r-.354),at(center,y,r-.332),.25,0x464846,12,true)
            for(let m0=-2;m0<=2;m0++){
              const k=y+m0*.079
              m.beam(at(center-.014,k,r-.31),at(center+.014,k,r-.31),.022,.017,0x999889)
            }
          }
        }
      }else{
        strip(lo,hi,0x3b4140,r-.103)
        strip(lo+.044,hi-.093,glass[(i+k)%6],r-.072,6)
        m.beam(p(hi-.499,r-.022),q(hi-.499,r-.022),.073,.042,metal)
        m.pipe(p(lo,r-.035),p(hi,r-.035),.037,metal,5)
        if(opening===4||opening===9)m.pipe(q(lo,r-.035),q(hi,r-.035),.041,metal,5)
        if(opening===1||opening===6||opening===4||opening===9){
          const side=opening===1||opening===6?p:q
          m.quad(side(lo,r-.104),side(hi,r-.104),side(hi,r),side(lo,r),0x69483f,89)
        }
      }
      if(balcony||k===0){
        m.pipe(p(lo,r+.028),p(lo+.867,r+.028),.026,metal,5)
        for(let j=0;j<4;j++){
          const H=lo+.147+j*.232
          m.beam(p(H,r+.034),q(H,r+.034),.043,.038,0x3c413f)
        }
      }
    }
    m.quad(p(h+23.447,r),q(h+23.447,r),q(h+23.447,15.189),p(h+23.447,15.189),0xb8b9b1)
    if(i===0||i===n-1){
      const side=i?q:p
      m.quad(side(h+3.897,15.263),side(h+3.897,r),side(h+23.447,r),side(h+23.447,15.263),red,89)
    }
  }
}


// The paint lives on the risers, not on a single sloping billboard.
// The lower two characters are confirmed by the March campus photograph.
function courtPaint(m:Lot,p:(t:number,y:number,z:number)=>P,bottom:number,write?:Write){
  const at=(row:number,x:number,t:number)=>p(-x,courtLevel+courtRise/24*(row+t),bottom+courtRun*row/24-.009)
  const ivory=0xeadbc8,green=0x286656
  const strip=(j:number,t:number,u:number,x0:number,x1:number,x2:number,x3:number,c:number)=>{
    m.quad(at(j,x0,t),at(j,x1,t),at(j,x2,u),at(j,x3,u),c,105)
  }
  for(let j=14;j<22;j++)for(let k=0;k<6;k++){
    // The two fine circles and interior chevrons are broken by the nosing.
    const t=.021+.149*k,v=t+.146
    const band=(y:number,r:number)=>Math.sqrt(Math.max(0,r*r-((j+y-18.1)*courtRise/24)**2))
    for(const [a,b,c] of [[0,.27,green],[.27,.313,ivory],[.313,.355,green],[.355,.493,ivory],[.493,.53,green]]){
      if(!band(t,b)||!band(v,b))continue
      for(const f of [-1,1])strip(j,t,v,f*band(t,a),f*band(t,b),f*band(v,b),f*band(v,a),c)
    }
    if(j===17||j===18){
      const x=.152*t,r=.152*v
      for(const f of [-1,1])strip(j,t,v,f*x,f*(x+.057),f*(r+.057),f*r,ivory)
    }
  }
  for(let i=0;i<4;i++)write?.(m,'欢迎回家'[i],(u,v)=>{
    const step=Math.min(3,Math.floor(4*v)),f=Math.min(1,(v*4-step)*10/9)
    return at(12-step,(i-1.5)*1.035+u*.638,.903-.891*f)
  },ivory)
  write?.(m,'数信',(u,v)=>{
    const step=Math.min(3,Math.floor(4*v)),f=Math.min(1,(v*4-step)*10/9)
    return at(6-step,.517+u*.782,.903-.891*f)
  },ivory)
  for(let j=0;j<4;j++){
    const r=j+3,x=-1.554
    strip(r,.053,.865,x-.027,x+.027,x+.027,x-.027,ivory)
    if(!j||j===3)strip(r,j?.773:.036,j?.879:.162,x-.114,x+.114,x+.114,x-.114,ivory)
    const width=[.028,.173,.246,.204,.066]
    const a=width[j],b=width[j+1],u=-.519
    if(j===3)for(const f of [-1,1])strip(r,.006,.913,u,u+f*a,u+f*.168,u+f*.046,ivory)
    else strip(r,.007,.91,u-a,u+a,u+b,u-b,ivory)
  }
}

// Repair the wing ends of the eleven original 3.64 m floor courses.
// Follow their surveyed roof twist and original outer corners. The
// vestibule, not the full block, is the depth limit in this section.
function courtReturns(g:Site){
  const m=g.m
  const edge=(x:number)=>-427.09-.36*(x+750.57)/61.37
  for(const [left,right] of [[-750.56,courtX-10.146],[courtX+9.44,-689.22]]){
    const pt=(x:number,z:number,story:number,h:number):P=>{
      const u=(x+750.57)/61.37,v=(z-edge(x))/21.14
      const lo=6.36-.78*u+.62*Math.max(0,u+v-1)
      const hi=6.61-.78*u+.62*Math.min(u,v)
      return [x,lerp(lo,hi,h)+3.64*story,z]
    }
    for(let i=0;i<=10;i++){
      const c=i===10?0x92938c:0xd6d4c8
      const run=(x:number,h:number)=>pt(x,edge(x),i,h)
      const rear=(x:number,h:number)=>pt(x,courtRear+.092,i,h)
      if(i===10){
        const a=run(left,1),b=rear(left,1),c=rear(right,1),d=run(right,1)
        g.tops.push(...a,...b,...c,...a,...c,...d)
      }
      if(!m)continue
      for(const h of [0,1]){
        const a=run(left,h),b=run(right,h),e=rear(left,h),d=rear(right,h)
        if(h)m.quad(a,e,d,b,c)
        else m.quad(a,b,d,e,c)
      }
      for(const x of [left,right])m.quad(run(x,0),rear(x,0),rear(x,1),run(x,1),c)
      m.quad(run(left,0),run(right,0),run(right,1),run(left,1),c)
      if(i===10){
        m.beam(lift(run(left,1),.32),lift(run(right,1),.32),.234,.652,0xd5d1c8)
        const x=left<courtX?right:left
        m.beam(lift(run(x,1),.32),lift(rear(x,1),.32),.234,.652,0xd5d1c8)
      }
    }
    if(!m)continue
    const x=left<courtX?right:left
    const a=pt(x,edge(x),0,0),b=pt(x,courtRear+.095,0,0)
    m.quad(a,b,lift(b,36.43),lift(a,36.43),0xb46250,89)
  }
}

// 02:24–02:29. The lower court slopes out to the oblique road. The
// gallery across its head is one storey higher, reached by the red stair.
// f0303–0310, grid0. The near cover has eleven solid lids across the
// lane. The separate longitudinal cover further east is left untouched.
function transverseCover(s:SurfaceData,m:Lot){
  const p=(u:number,v:number,h:number):P=>{
    const x=-696.9469+1.0408*u-.8857*v,z=-445.7426+.317*u+2.9081*v
    return [x,s.height(x,z)+h,z]
  }
  function plate(a:number,b:number,l:number,r:number,h:number,c:number){
    m.quad(p(a,l,h),p(a,r,h),p(b,r,h),p(b,l,h),c,105)
  }
  for(let i=0;i<11;i++){
    const l=i/11,r=(i+1)/11
    plate(0,1,l,r,.033,0x656761)
    plate(.013,.987,l+.002,r-.002,.037,0xd6d5ca)
    plate(.031,.969,l+.006,r-.006,.041,i%2?0xa5a59f:0xaaa9a2)
    if(i===10)for(const u of [.174,.726])for(const v of [.932,.969])
      plate(u,u+.089,v,v+.007,.045,0x52544e)
  }
}

function courtyard(s:SurfaceData,g:Site,write?:Write){
  const m=g.m,L=courtLevel,H=L+courtRise,w=courtMouth,bottom=courtToe,top=bottom+courtRun,back=courtBack
  if(m){
    m.finishKind=105
    transverseCover(s,m)
  }
  const p=(t:number,y:number,z:number):P=>[courtX+t,y,z]
  const at=(t:number,z:number)=>p(t,L,z)
  // f0292–295: the white dividers are square to the gallery. Only the
  // last two strips fan out to meet the oblique kerb. Keep the same AC
  // diagonal in the contact mesh, tile joints and tyre interpolation.
  const flanks=[-10.164,...Array.from({length:8},(_,i)=>(i-3.5)*courtPitch),9.451]
  const mix=(a:P,b:P,t:number):P=>[lerp(a[0],b[0],t),lerp(a[1],b[1],t),lerp(a[2],b[2],t)]
  for(let i=0;i+1<flanks.length;i++){
    const a=flanks[i],b=flanks[i+1]
    for(let j=0;j<courtBands;j++){
      const A=courtNode(s,a,j),B=courtNode(s,b,j),C=courtNode(s,b,j+1),D=courtNode(s,a,j+1)
      g.floor(A,B,C,D,[0x81665d,0x86685b,0x806057,0x826157][(i+j)%4],80)
      if(!m)continue
      if(!j)m.quad(lift(A,-.128),lift(B,-.128),B,A,0x95796a,84)
      m.beam(lift(D,.003),lift(C,.003),.106,.012,0xc7c5b9)
      if(i)m.beam(lift(A,.003),lift(D,.003),.158,.012,0xc8c6bc)
      if(i===0||i===flanks.length-2){
        const [q,r]=i===0?[A,D]:[B,C]
        m.quad(q,r,lift(r,-.95),lift(q,-.95),0x7f7669,84)
      }
      if(i>0&&i<flanks.length-2&&j>=2){
        for(const t of [.25,.5,.75]){
          m.beam(mix(A,B,t),mix(D,C,t),.018,.009,0x6f574e)
          m.beam(mix(A,D,t),mix(B,C,t),.015,.008,0x6e574c)
        }
        if(j===5){
          m.beam(lift(D,.01),lift(C,.01),.125,.017,0x5b5952)
          for(let k=0;k<21;k++){
            const [x,y,z]=mix(D,C,(k+.5)/21)
            m.box([x,y+.019,z],.037,.013,.122,0xb4b0a5)
          }
        }
      }
    }
  }
  g.floor(p(-w,H,top),p(w,H,top),p(w,H,back),p(-w,H,back),0xc5bdae,84)
  // The double leaves meet the returns at a shallow angle when open.
  // Keep a real entrance through the grille into a covered vestibule.
  const inside=courtRear-.246,door=back-.326
  g.floor(p(-1.412,H,back),p(1.412,H,back),p(1.412,H,inside),p(-1.412,H,inside),0x908679,84)
  g.wall(p(-1.412,H,inside),p(1.412,H,inside),p(1.412,H+2.91,inside),p(-1.412,H+2.91,inside),0x44433f)
  for(const sign of [-1,1]){
    const r=sign*1.412,a=p(sign*1.326,H,door),b=p(sign*.994,H,door+1.245)
    g.block(p(r,H,back),p(sign*w,H,back),9.11)
    g.wall(p(r,H,back),p(r,H,inside),p(r,H+2.93,inside),p(r,H+2.93,back),0x887e70)
    g.wall(a,b,lift(b,2.46),lift(a,2.46),0x3f504e,6)
    if(m){
      for(const t of [a,b])m.box(lift(t,1.232),.066,2.458,.061,sash)
      for(const h of [.063,2.407])m.beam(lift(a,h),lift(b,h),.064,.079,sash)
      m.box(p(sign*.966,H+1.1,door+1.115),.042,.633,.051,0xd2c68e)
      m.box(p(sign*.689,H+1.343,inside-.027),1.191,2.47,.042,0x39433e)
    }
  }
  if(m){
    m.box(p(0,H+2.931,(back+inside)/2),2.869,.149,inside-back,0x8f897f)
    m.box(p(0,H+2.843,back+.869),.863,.037,.158,0xf5efe1)
  }
  flight(g,(t,d,y)=>p(t,y,bottom+d),stairHalf,top-bottom,L,H,24,true)
  if(m)courtPaint(m,p,bottom,write)
  for(const sign of [-1,1]){
    const lower=sign*stairHalf,upper=sign*w
    // The landing casts a short, deep shadow below the east gallery.
    const under=top-.22
    if(m){
      m.quad(at(lower,bottom),at(upper,bottom),at(upper,under),at(lower,under),0x86665c,80)
      m.quad(at(lower,under),at(upper,under),at(upper,back),at(lower,back),sign>0?0x483934:0x675247,80)
    }else g.floor(at(lower,bottom),at(upper,bottom),at(upper,back),at(lower,back),0x86665c,80)
    g.block(at(lower,back),at(upper,back),courtRise-.64)
    const edge=(j:number,t:number,h=0)=>p(t*sign,lerp(L,H,j)+h,lerp(bottom,top,j))
    const inner=stairHalf+.099,outer=stairHalf+.791
    for(const d of [inner,outer]){
      const a=edge(0,d),b=edge(1,d)
      g.wall(lift(a,-.06),p(sign*d,L-.06,top),lift(b,.861),lift(a,.861))
      m?.beam(lift(a,.185),lift(b,.185),.147,.37,0xd4d1c4)
      m?.beam(lift(a,.393),lift(b,.393),.169,.076,0xe5e1d4)
      m?.quad(lift(a,.073),lift(b,.073),p(sign*d,L,top),a,0x8c8378)
    }
    g.wall(edge(1,outer,-.65),edge(1,w,-.65),edge(1,w,1),edge(1,outer,1))
    for(const [a,b] of [[3.685,7.134],[7.134,3.685]]){
      const z=top-(a<b?.552:.006)
      g.block(p(sign*a,L-.031,z),p(sign*b,L-.031,z),.47)
    }
    for(const a of [3.685,7.134])g.block(p(sign*a,L-.031,top-.552),p(sign*a,L-.031,top-.006),.47)
    for(let j=0;j<8;j++){
      const pot=(i:number)=>p(sign*5.534+.396*Math.cos(i*pi/4),H,top+.803+.396*Math.sin(i*pi/4))
      g.block(pot(j),pot(j+1),.512)
    }
    if(m){
      const bed=(inner+outer)/2
      m.beam(edge(0,bed,.106),edge(1,bed,.106),.552,.172,0x394635)
      for(let j=0;j<24;j++)m.plant(edge((j+.38)/24,bed,.219),.374,3)
      for(const d of [outer+.114,inner])for(const h of [.627,.906])
        m.beam(edge(0,d,h),edge(1,d,h),.054,.057,d===inner&&h>.9?0xd2b65c:0xafb0a9)
      for(let j=0;j<=8;j++)for(const d of [outer+.114,inner])m.pipe(edge(j/8,d,.068),edge(j/8,d,.906),.024,granite,6)
      const j=sign*outer,t=sign*w
      m.beam(p(j,H-.319,top),p(t,H-.319,top),.204,.625,porcelain)
      m.beam(p(j,H-.061,top),p(t,H-.061,top),.31,.071,granite)
      m.quad(p(j,H-.648,top),p(t,H-.648,top),p(t,H-.648,back),p(j,H-.648,back),sign>0?0x423d38:0x686257)
      m.quad(p(j,L,back),p(t,L,back),p(t,H-.64,back),p(j,H-.64,back),sign>0?0x372a29:0x67534b,89)
      const q=(x:number,y:number)=>p(sign*x,L+y,back-.021)
      if(sign<0){
        m.quad(q(4.18,1.006),q(6.114,1.006),q(6.114,2.536),q(4.18,2.536),0x343c39)
        for(let k=0;k<=3;k++)m.box(q(4.18+.645*k,1.771),.053,1.543,.066,granite)
        for(const h of [1.006,2.07,2.536])m.beam(q(4.18,h),q(6.114,h),.068,.058,granite)
      }else{
        // f0293–295: suspended strip, shaded return and narrow sidelight
        // at the back. Leave the full depth of the passage open.
        for(const x of [4.71,5.55])m.box(p(x,H-.847,top+1.038),.029,.408,.029,0x57564c)
        m.box(p(5.13,H-1.071,top+1.038),1.12,.084,.156,0x41413b)
        m.box(p(5.13,H-1.151,top+1.038),1.046,.081,.143,0xfffbe4)
        m.box(p(4.604,L+1.609,back-.123),.229,3.219,.244,0x4c3730)
        panel(m,(x,y)=>p(x,L+y,back-.071),3.307,4.488,.034,2.69,0x1d2725)
        for(const y of [1.09,2.013,2.662])m.box(p(3.905,L+y,back-.112),1.172,.046,.054,0x56635a)
        m.box(p(4.278,L+1.35,back-.119),.052,2.68,.048,0x60675d)
        m.box(p(5.392,L+2.01,back-.035),.675,.258,.04,0x603d34)
      }
      rail(m,p(j,H,top),p(t,H,top),.942,0x86908c)
      m.box(p(sign*5.412,L+.181,top-.279),3.45,.39,.546,0x7b4236)
      for(let k=0;k<12;k++)m.plant(p(sign*(3.754+k*.284),L+.343,top-.271),.446,4)
      // Two potted evergreens on the gallery above the flower boxes.
      const shrub=(x:number,y:number,z:number)=>p(sign*5.534+x,H+y,top+.803+z)
      m.pipe(shrub(0,0,0),shrub(0,.448,0),.394,0x77584b,10,true)
      m.pipe(shrub(0,.427,0),shrub(0,1.855,0),.081,0x635043,7)
      for(let k=0;k<56;k++){
        const a=k*2.4,t=.832*Math.sqrt(m.rand()),h=.961+1.482*m.rand()
        m.plant(shrub(t*Math.cos(a),h-.27*t,t*Math.sin(a)),.641+.37*m.rand(),3)
      }
    }
    courtWing(g,sign)
  }
  courtReturns(g)
  if(m){
    // The teaching block itself retains its roof. A deep glazed grid
    // separates that wall from the open galleries either side.
    const plane=(z:number):Plane=>(t,y)=>p(t,y,z)
    panel(m,plane(back+.02),-w,w,H+2.758,42.65,0x9baba6)
    panel(m,plane(back+.02),-w,-1.412,H,H+2.758,0x81908c)
    panel(m,plane(back+.02),1.412,w,H,H+2.758,0x81908c)
    for(const t of [-w,w])m.quad(p(t,L,back),p(t,L,courtRear+.192),p(t,42.657,courtRear+.192),p(t,42.657,back),granite,88)
    m.quad(p(-w,42.656,back),p(w,42.656,back),p(w,42.656,courtRear+.192),p(-w,42.656,courtRear+.192),granite)
    for(let j=0;j<9;j++){
      const h=H+j*3.909
      for(let i=0;i<12;i++){
        if(j===0&&i>=4&&i<=7)continue
        const a=lerp(-w,w,i/12),b=a+2*w/12
        const k=[0x70827a,0x627773,0x899391,0x778989,0x686f6e,0x83918a][(i+3*j)%6]
        panel(m,plane(back-.012),a+.014,b-.015,h+.16,h+3.795,j<5?k:0x727d77,6)
        if(j<5){
          if(i===3||i===8||j===4&&i%4===0)
            panel(m,plane(back-.047),a+.073,a+.379,h+.18,h+3.776,0xc0c0b2)
          for(const n of [1.04,2.391])
            panel(m,plane(back-.041),a+.064,b-.062,h+n,h+n+.105,(i+j)%3===0?0xb9baad:0x616a65)
          panel(m,plane(back-.032),a,b,h+.612,h+.916,0x969b93)
          panel(m,plane(back-.026),a+.056,b-.056,h+2.451,h+2.881,0x535f60,6)
          m.box(p((a+b)*.5,h+1.96,back-.063),.033,3.91,.054,0xadafa8)
        }
        m.box(p(a,h+1.96,back-.113),i%4===0?.167:.056,3.91,.158,i%4===0?porcelain:0xb9bab4)
      }
      m.box(p(0,h+3.766,back-.174),2*w,.286,.376,porcelain)
      for(let i=1;i<=4;i++){
        if(!j&&i<=3){
          for(const k of [-1,1])m.box(p(k*(w+1.44)/2,h+i*.763,back-.195),w-1.44,.067,.074,0xbfc0b9)
        }else m.box(p(0,h+i*.763,back-.195),2*w,.067,.074,0xbfc0b9)
      }
      if(j>0&&j<5)rail(m,p(-w,h,back-.361),p(w,h,back-.361),.972,0xa6afa9,2)
      if(j>=4){
        m.box(p(0,h+.156,back-.357),2*w,.398,.362,porcelain)
        for(let i=0;i<=3;i++)m.box(p(lerp(-w,w,i/3),h+1.94,back-.32),.46,3.86,.656,porcelain)
        if(j>4)for(let i=0;i<3;i++){
          const x=lerp(-w,w,(i+.5)/3)
          m.box(p(x,h+1.652,back-.204),4.34,2.873,.205,0xbcbcb0)
          m.box(p(x,h+2.936,back-.374),4.35,.355,.279,0xddd9ca)
        }
      }
    }
    panel(m,plane(back-.326),-1.412,1.412,H+2.479,H+2.827,0x4d5e58,6)
    m.box(p(0,H+2.479,back-.356),2.857,.069,.135,sash)
    m.box(p(0,H+3.219,back-.222),3.49,.279,.073,0x9c3236)
    m.box(p(0,H+2.883,back-.492),3.006,.246,.714,granite)
    m.box(p(0,H+2.658,back-.457),1.368,.256,.143,0xb9a675)
    // Campus photographs show three wooden boards on the east jamb
    // and two on the west. Use only the lettering readable at this angle.
    for(const sign of [-1,1]){
      const count=sign===1?3:2
      for(let i=0;i<count;i++){
        const x=sign*(1.677+i*.502)
        m.box(p(x,H+1.374,back-.384),.478,2.766,.223,0x4c3632)
        m.box(p(x,H+1.374,back-.511),.437,2.683,.036,i===0?0x52342e:0x5f4540)
        if(i===0&&sign===1)write?.(m,'数学与信息学院',(u,v)=>p(x-u*.276,H+2.541-v*.329,back-.539),0xe5d4a8,true)
        if(i!==0)for(let n=0;n<6;n++)
          m.box(p(x,H+.434+n*.371,back-.538),.121,.044,.022,0xb1a387)
      }
      m.box(p(sign*1.354,H+1.392,back-.38),.082,2.783,.132,sash)
    }
    write?.(m,'SCAUMIS',(u,v)=>p(3.334-u*.195,H+.385-.256*v,back-.576),0xebe2d3)
    for(const sign of [-1,1]){
      m.box(p(sign*3.031,H+1.711,back-.229),.338,3.437,.368,porcelain)
      m.box(p(sign*3.031,H+.128,back-.256),.364,.261,.387,0xa09885)
    }
  }
  g.end()
}

// Recessed windows here reflect the facing wing rather than open sky.
const courtPane=[0x4e5550,0x424b4a,0x545e5b,0x616863,0x474d49,0x56605c]
// Seen looking south: red stair core to the east, white open stair landings
// and a colonnade to the west. Stagger their ends with the road frontage.
function courtWing(g:Site,sign:number){
  const m=g.m,west=sign<0,end=west?-440.36:-438.446,start=courtBack+.157,L=courtLevel
  const point=(d:number,z:number,y:number):P=>[courtX+sign*(courtMouth+d),y,z]
  const face=(d:number):Plane=>(z,y)=>point(d,z,y)
  const front=(z:number):Plane=>(d,y)=>point(d,z,y)
  const f=(d:number,z:number)=>point(d,z,L)
  // The outer wall returns to the survey. Do not close the colonnade.
  const setback=west?2.85:2.137
  const roof=(d:number,z:number)=>point(d,z,L+31.32)
  const a=roof(-.112,end-.125),b=roof(6.312,end-.125),c=roof(6.312,start+.125),d=roof(-.112,start+.125)
  g.tops.push(...a,...b,...c,...a,...c,...d)
  for(const [a,b] of [[f(setback,end),f(setback,start)],[f(setback,end),f(6.21,end)],[f(6.21,end),f(6.21,start)]])g.block(lift(a,-.75),lift(b,-.75),28.5)
  if(!west)courtEast(g,point,end)
  g.floor(f(0,courtToe),f(setback,courtToe),f(setback,start),f(0,start),0xa89b8e,84)
  if(m){
    panel(m,face(setback),end,start,L-1.1,L+31.18,west?0x64564d:0x95695f,89)
    if(west)panel(m,face(6.21),end,-426.916,L-1.1,L+31.18,red,89)
    panel(m,front(end),setback,6.21,L-1.1,L+31.18,red,89)
    panel(m,front(start),0,6.21,L-1.1,L+31.18,red,89)
    if(!west){
      panel(m,face(.32),end,start,L+3.425,L+31.18,red,89)
      panel(m,front(end),.32,setback,L+3.425,L+31.18,red,89)
      m.box(point(1.182,(end+start)/2,L+courtRise-.174),2.276,.351,start-end,porcelain)
      for(const z of [end+.207,start-.207])m.box(point(.39,z,L+courtRise/2),.496,courtRise,.455,red)
    }
    m.box(point(3.1,(end+start)/2,L+31.19),6.424,.26,start-end+.25,porcelain)
  }
  const bays=7,dz=(start-end)/bays
  if(west){
    for(let j=1;j<bays;j++)column(g,point(.461,end+.365+dz*j,L),courtRise,.224)
    g.block(f(.217,end),f(.217,start),.924)
    g.block(f(.217,end+.109),f(.693,end+.109),courtRise)
  }
  if(!west)for(const z of [end+.207,start-.207]){
    for(const x of [.142,.638])g.block(f(x,z-.228),f(x,z+.228),courtRise)
    for(const t of [z-.228,z+.228])g.block(f(.142,t),f(.638,t),courtRise)
  }
  if(!m)return
  m.finishKind=105
  for(let i=0;i<8;i++){
    const h=L+(i===0?0:courtRise+(i-1)*3.909)
    const high=L+courtRise+i*3.909
    for(let j=0;j<bays;j++){
      const z=end+dz*j,t=z+dz
      if(west){
        const base=h+.656,head=high-.61,mid=(z+t)/2
        panel(m,face(setback-.046),z+.443,t-.43,base,head,i?courtPane[(i+j)%6]:0x373938)
        m.box(point(setback-.091,z+.364,(h+high)/2),.1,high-h,.457,0x8a645a)
        for(const offset of [-.369,.369])
          panel(m,face(setback-.085),mid+offset-.021,mid+offset+.021,base,head,i?0xabaea3:0x666c64)
        panel(m,face(setback-.095),z+.443,t-.43,head-.611,head-.559,i?0xb1b1a5:0x646a64)
        m.box(point(setback-.115,mid,base),.177,.086,dz-.791,i?0xb6ad9f:0x776c60)
        if(!i){
          rail(m,point(.216,z+.556,h),point(.216,t+.118,h),.864,0x77786f)
          m.box(point(.216,(z+t)/2+.327,L+.132),.233,.268,t-z-.452,red)
        }
        if(i>0&&j>0)m.box(point(.461,z+.365,(h+high)/2),.414,high-h,.481,porcelain)
      }else{
        if(j>0&&j<bays-1){
          panel(m,face(i?.27:2.093),z+.23,t-.18,h+.13,high-.48,0x3d4340)
          if(i>0)rail(m,point(.006,z+.26,h),point(.006,t-.26,h),1,metal)
        }
        if(i>0&&i<=5&&(j===1||j===3||j===5)){
          // Stacked units along the brick return, clear of the stairwell.
          const center=z+.852
          m.box(point(.042,center,h+.846),.427,.644,.947,0xbfbfb6)
          const hub=(d:number)=>point(d,center+.084,h+.849)
          m.pipe(hub(-.171),hub(-.204),.248,0x404642,10,true)
          for(let b=-2;b<=2;b++)m.box(point(-.215,center+.084,h+.849+b*.078),.018,.019,.46,0xc8c8ba)
          m.box(point(.16,center-.554,h+1.946),.08,high-h,.084,0xb6afa2)
        }
        m.beam(point(.218,z,high-.068),point(.218,t,high-.068),.219,.133,porcelain)
      }
    }
    if(west){
      m.box(point((setback-.276)/2,(start+end)/2,high-.18),setback+.401,.354,start-end,porcelain)
      m.box(point(-.163,(start+end)/2,high-.364),.199,.136,start-end,0xece9dc)
      m.box(point(1.17,end+1.24,high-.35),.271,.071,.271,0xa9a395)
      rail(m,point(-.042,end,high),point(-.042,start,high),.927,0x66695e)
      rail(m,point(-.042,end,high),point(setback,end,high),.927,0x66695e)
    }
    m.box(point((6.21+setback)/2,end-.033,high-.192),6.21-setback,.114,.164,porcelain)
    const a=west||!i?setback+.42:.739,b=west?5.78:3.733
    panel(m,front(end-.065),a,b,h+.083,high-.32,west?0xa87268:courtPane[(i+4)%6],west?89:105)
    if(west){
      m.box(point(setback+.278,end-.127,(h+high)/2),.433,high-h,.287,red)
      m.box(point(.447,end+.28,(h+high)/2),.473,high-h,.397,red)
      if(i===0)panel(m,front(end-.121),setback+.773,5.31,h+.081,high-.538,0x443d37)
      continue
    }
    for(let j=0;j<4;j++)m.box(point(lerp(a,b,j/3),end-.094,(h+high)/2),.068,high-h,.092,metal)
    for(let j=1;j<4;j++)m.box(point((a+b)/2,end-.091,lerp(h,high,j/4)),b-a,.051,.085,metal)
    if(!west){
      m.box(point(5.016,end-.071,h+1.587),1.828,1.982,.108,courtPane[(i+2)%6])
      m.box(point(5.016,end-.188,h+.417),1.965,.315,.379,sash)
      if(i>0&&i<6){
        m.box(point(5.521,end-.277,h+.693),.957,.634,.465,0xc3c1b3)
        const fan=(d:number)=>point(5.413,end-d,h+.695)
        m.pipe(fan(.516),fan(.529),.252,0x454744,12,true)
        for(let j=-2;j<=2;j++)m.box(point(5.413,end-.537,h+.695+j*.082),.49,.019,.018,0xc9cabe)
      }
    }
  }
}


// 02:25–02:28. The east return continues behind the foreground
// banyan. The near corner is a glazed stairwell, with two courses of
// openable windows and external split units beyond.
function courtEast(g:Site,point:(d:number,z:number,y:number)=>P,end:number){
  const m=g.m,near=6.21,far=14.853,back=-426.916,L=courtLevel,top=L+31.19
  const p=(x:number,y:number,d=0)=>point(x,end-d,y)
  const q=(x:number,y:number)=>point(x,back,y)
  g.block(p(near,L-.99),p(far,L-.99),32.3)
  g.block(p(far,L-.99),q(far,L-.99),32.3)
  if(!m)return
  m.quad(p(near,L-1.01),p(far,L-1.01),p(far,top),p(near,top),red,89)
  m.quad(p(far,L-1.01),q(far,L-1.01),q(far,top),p(far,top),red,89)
  m.quad(p(near,top),p(far,top),q(far,top),q(near,top),porcelain)
  const plate=(d:number):Plane=>(x,y)=>p(x,y,d)
  for(let i=0;i<8;i++){
    const h=L+(i?courtRise+(i-1)*3.909:0),high=L+courtRise+i*3.909
    m.beam(p(near,h+.274,.043),p(far,h+.274,.043),.137,.186,0xd5caba)
    for(const x of [8.185,12.563]){
      const lo=h+(!i?.197:.906),hi=high-.49
      panel(m,plate(.044),x-1.249,x+1.249,lo,hi,0x696866)
      panel(m,plate(.062),x-1.188,x+1.188,lo+.048,hi-.043,courtPane[(i+2)%6])
      for(let j=-2;j<3;j++)m.box(p(x+j*.591,(lo+hi)/2,.112),.042,hi-lo,.054,0xc1c3bb)
      for(const y of [lo+.216,hi-.531,hi-.061])m.beam(p(x-1.226,y,.115),p(x+1.226,y,.115),.067,.058,granite)
      if(!i)continue
      const fan=x+1.242
      m.box(p(fan,h+.935,.292),1.073,.689,.523,0xc5c2b5)
      m.pipe(p(fan+.108,h+.935,.559),p(fan+.108,h+.935,.571),.256,0x53534e,10,true)
      for(let k=-2;k<=2;k++)m.box(p(fan+.108,h+.935+.081*k,.582),.456,.028,.028,0xaca998)
      m.box(p(fan,h+.543,.276),1.237,.105,.607,0x8c8980)
    }
  }
  for(const x of [10.186,14.446])m.pipe(p(x,L+.011,.115),p(x,top,.115),.068,0xcac5b8,8)
  for(let i=0;i<8;i++){
    const y=L+.654+i*3.909
    for(let j=0;j<3;j++){
      const z=end+1.03+j*3.574
      m.quad(point(far+.021,z,y),point(far+.021,z+2.326,y),point(far+.021,z+2.326,y+2.017),point(far+.021,z,y+2.017),courtPane[(i+j)%6])
      m.box(point(far+.063,z+1.163,y-.079),.191,.143,2.536,granite)
    }
  }
}

// 01:42–01:47. The old abscissa switches directions at the junction.
// Centre the low rubber strips on the final incoming straight, before
// the fork. The two lamp bases identify the footway on the other side.
function labJunction(s:SurfaceData,g:Site){
  const {m}=g
  const route=s.roads?onRoad(s,'613986261.0'):undefined
  const point=(x:number,z:number,h:number):P=>[x,s.height(x,z)+h,z]
  const entry=(u:number,v:number,h:number)=>
    point(-901.65+.99205*u+.12585*v,-600.31-.12585*u+.99205*v,h)
  for(const entryLane of [true,false])for(let j=0;j<14;j++){
    const a=-3.343+.478*j,b=a+.478
    const p=(t:number,d:number,h:number)=>entryLane?entry(-7.166+d,t,h):
      route?.at(96.54+d,t,h)??point(...edge(96.54+d,t),h)
    const c=j%2?0xd7b760:0x4c4d49
    for(const f of [-1,1]){
      g.floor(p(a,f*.489,.003),p(b,f*.489,.003),p(b,f*.309,.018),p(a,f*.309,.018),c,105)
      g.floor(p(a,f*.309,.018),p(b,f*.309,.018),p(b,f*.084,.046),p(a,f*.084,.046),c,105)
      g.floor(p(a,f*.084,.046),p(b,f*.084,.046),p(b,0,.049),p(a,0,.049),c,105)
    }
  }
  if(m){
    // Short panels keep the drain-side stripe seated on the crossfall.
    for(let j=0;j<40;j++){
      const a=58.61+j*.814,b=a+.814
      const pt=(u:number,t:number)=>point(...edge(u,t),.007)
      m.quad(pt(a,3.356),pt(b,3.356),pt(b,3.461),pt(a,3.461),0xcbb888,105)
    }
  }
  const rim=[[-912.394,-602.626],[-910.801,-602.821],[-910.04,-603.053],[-909.612,-603.483],
    [-909.445,-603.989],[-909.568,-604.707],[-910.006,-605.258],[-911.764,-607.051],[-912.394,-607.613]]
  const center=point(-911.029,-604.315,.115)
  for(let j=0;j<rim.length;j++){
    const [x,z]=rim[j],[u,v]=rim[(j+1)%rim.length],a=point(x,z,.116),b=point(u,v,.116)
    if(m){
      m.tri(a,b,center,0xcac7b8,88)
      m.quad(lift(a,-.268),lift(b,-.268),b,a,0xaba597,84)
      m.beam(a,b,.166,.038,0xd7d1c2)
    }else g.deck.push(...a,...b,...center)
  }
  for(let j=0;j<3;j++){
    const pt=(d:number,t:number,h:number)=>entry(-10.516+j*1.696+d,4.084+t,h)
    const base=pt(0,0,0)
    const rim=[pt(-.422,-.221,-.033),pt(-.422,.221,-.033),pt(.422,.221,-.033),pt(.422,-.221,-.033)]
    for(let k=0;k<4;k++)g.block(rim[k],rim[(k+1)%4],.523)
    if(!m)continue
    m.beam(pt(-.44,0,.264),pt(.44,0,.264),.464,.447,0x58616b)
    m.beam(pt(-.423,0,.051),pt(.423,0,.051),.405,.112,0x373836)
    for(let i=0;i<29;i++){
      const x=base[0]-.363+.726*m.rand(),z=base[2]-.126+.252*m.rand()
      m.plant([x,base[1]+.474,z],.336+.164*m.rand(),i%3===0?4:3)
    }
  }
  // Low campus boundary beyond the junction. Follow the opposing verge.
  const border=(u:number,h:number)=>{
    const [x,z]=u<0?[-901.65+.70257*u+7.085,-600.31+.71162*u-6.994]:edge(u,-9.953)
    return point(x,z,h)
  }
  for(let j=-9;j<17;j++){
    const a=j*2.09,b=a+2.09
    g.wall(border(a,-.472),border(b,-.472),border(b,1.796),border(a,1.796),0xa79f87,88)
    if(m){
      m.beam(border(a,1.813),border(b,1.813),.298,.137,0xc0baa6)
      for(let k=0;k<7;k++){
        const q=border(lerp(a,b,m.rand()),1.662)
        m.plant([q[0]+.247,q[1],q[2]-.167],.869+.365*m.rand(),3)
      }
    }
  }
}

// The little drive splits the stone wall, not the tree-lined walk.
// f0245–248. The second tower is the existing corner of 8503654 at
// (-853.50,-517.50). Only its side stair, glazed return and hood project.
function returnStair(g:Site,y:number){
  const {m}=g,H=y+.652,roof=y+4.041
  const p=(u:number,d:number,h:number):P=>[-853.5+si*u+co*d,h,-517.5+co*u-si*d]
  const lo=-4.84,hi=-.35,top=.941,run=1.328
  const front=(t:number,d:number,h:number)=>p(t+(lo+hi)/2,top+run-d,h)
  flight(g,front,(hi-lo)/2,run,y,H,4)
  g.floor(p(lo,top,H),p(hi,top,H),p(hi,0,H),p(lo,0,H),0xc6c2b9,84)
  for(const u of [lo,hi]){
    const A=p(u,0,H),B=p(u,top,H),C=p(u,top+run,y)
    g.wall(lift(A,-.98),lift(B,-.98),B,A,0x999481,88)
    g.wall(lift(B,-.98),lift(C,-.32),C,B,0x999481,88)
    m?.beam(A,B,.158,.099,porcelain)
    m?.beam(B,C,.158,.099,porcelain)
  }
  // Keep the original footprint. The short return closes into the
  // brick corner, including below the previous terrain at the plinth.
  const base=y-.53
  const R=p(lo,0,base),Q=p(0,0,base),F=p(0,-3.846,base),T=p(lo,-3.846,base)
  g.block(R,Q,19.3)
  g.block(R,T,19.3)
  g.block(T,F,19.3)
  if(!m)return
  const wall=(d:number):Plane=>(u,h)=>p(u,d,h)
  panel(m,wall(0),lo,0,base,roof,0x9f6256,89)
  panel(m,wall(0),lo,0,roof,25.67,0x3a4444)
  // The vertical steel-framed bay behind the canopy has a deep spandrel.
  for(let i=0;i<4;i++){
    const a=roof+3.816*i,b=a+3.813
    panel(m,wall(.043),lo+.068,-.14,a+.064,a+.605,0x68777a)
    for(let k=0;k<3;k++){
      const u=lerp(lo,-.07,k/3),v=lerp(lo,-.07,(k+1)/3)
      panel(m,wall(.054),u+.064,v-.019,a+.667,b-.042,glass[(k+2*i)%6],6)
      for(let j=1;j<=3;j++)m.beam(p(u,.086,a+.61+.794*j),p(v,.086,a+.61+.794*j),.063,.063,0x424648)
    }
  }
  for(let k=0;k<=3;k++){
    const u=lerp(lo,-.07,k/3)
    m.pipe(p(u,.07,roof),p(u,.07,25.67),.058,0x3e4342,6)
  }
  m.quad(R,T,p(lo,-3.846,25.67),p(lo,0,25.67),red,89)
  m.quad(T,F,p(0,-3.846,25.67),p(lo,-3.846,25.67),red,89)
  m.quad(p(lo,0,25.67),p(lo,-3.846,25.67),p(0,-3.846,25.67),p(0,0,25.67),0xafa696)
  m.quad(p(0,0,base),p(0,0,7.235),p(4.65,0,7.235),p(4.65,0,base),0x985449,89)
  m.pipe(p(.128,.147,y),p(.128,.147,24.886),.081,0x79797b,8)
  // Beam ends, metal sheets and two diagonal stays, with no inferred text.
  const c=(u:number,d:number)=>p(u,d,roof-.027*d)
  const a=lo-.193,b=hi+.171
  for(let i=0;i<3;i++){
    const u=lerp(a,b,i/3),v=lerp(a,b,(i+1)/3)
    m.quad(c(u,.01),c(v,.01),c(v,2.846),c(u,2.846),0xa5a398)
  }
  for(let i=0;i<=3;i++){
    const u=lerp(a,b,i/3)
    m.beam(c(u,.019),c(u,2.924),.089,.113,porcelain)
  }
  for(let j=0;j<=6;j++){
    const d=lerp(.087,2.895,j/6)
    m.beam(c(a,d),c(b,d),j===6?.131:.062,j===6?.122:.057,j===6?porcelain:granite)
  }
  for(const u of [a+.417,b-.417])m.pipe(c(u,2.705),p(u,.084,roof+1.878),.026,granite,6)
}

// Beyond the L wing its coping tapers into the grade before the bend.
function labReturn(s:SurfaceData,g:Site,start:number){
  const {m}=g,end=104.528
  const at=(i:number,t:number,y:number):P=>{
    const [x,z]=edge(i,t)
    return [x,y,z]
  }
  const road=(i:number)=>s.height(...edge(i,3.612))+.026
  const path=(i:number,t:number)=>at(i,t,road(i)+.144*(t-3.612)/4.733)
  // The drive in 244–249 is beside the second red stair tower. Its
  // island begins 14 m before the brick corner at station 94.5.
  const head=74.91,tail=81.04,deckY=6.364,crest=14.63
  const crown=(i:number)=>lerp(lerp(labLevel+.245*ease((i-start)/6.31),deckY,ease((i-67.21)/7.7)),
    road(i)+.152,ease((i-96.52)/(end-96.52)))
  const arc=(d:number)=>1.166*(1-Math.sqrt(1-clamp(1-d/1.66)**2))
  const face=(i:number)=>8.345+arc(Math.min(i-start,Math.abs(head-i),Math.abs(i-tail)))
  const cap=(i:number)=>at(i,face(i),crown(i))
  const back=(i:number)=>10.066+(4.889+1.48*ease((i-86)/4.4))*ease((i-67.50)/7.31)*(1-ease((i-96.6)/6.47))
  const side=(i:number)=>at(i,back(i),crown(i))
  const buried=(p:P):P=>[p[0],Math.min(p[1]-.198,s.height(p[0],p[2])-.156),p[2]]
  // Use common section lines for the walk, coping and upper court.
  // The bend takes over the road-facing half of the walk at 91.78.
  const cuts=[start,start+.14,start+.53,start+1.66,head-1.66,head-.63,head-.16,head,
    tail,tail+.16,tail+.63,tail+1.66,91.78,94.47,98.214,end]
  for(let j=1;j<cuts.length;j++){
    const l=cuts[j-1],r=cuts[j]
    if(l===head)continue
    const n=Math.ceil((r-l)/(l<91.78?.568:.884))
    for(let k=0;k<n;k++){
      const a=lerp(l,r,k/n),b=lerp(l,r,(k+1)/n)
      const foot=(i:number)=>path(i,face(i))
      if(l<91.78)g.floor(path(a,3.612),path(b,3.612),foot(b),foot(a),0xc4bfb2,88)
      g.wall(foot(a),foot(b),cap(b),cap(a),0x968e82,88)
      g.floor(cap(a),cap(b),side(b),side(a),a>=67.5&&a<96.6?0xbcbab1:0x7b7f57,a>=67.5&&a<96.6?84:4)
      g.wall(buried(side(a)),buried(side(b)),side(b),side(a),0x8a8171,88)
      if(!m)continue
      m.beam(cap(a),cap(b),.325,.128,0xc9bda8)
      if(l>=91.78)continue
      const bed=(i:number,v:number,h=0)=>{
        const d=Math.min(i-start,Math.abs(head-i),Math.abs(tail-i))
        const span=1.118-.987*clamp(1-d/1.002)
        return lift(path(i,4.821+(v?span:-span)),h)
      }
      m.quad(bed(a,0,.021),bed(a,1,.021),bed(b,1,.021),bed(b,0,.021),0x758052,4)
      for(const v of [0,1])m.beam(bed(a,v,.041),bed(b,v,.041),.114,.119,0xd2c9bb)
      if(l>=tail+1.66||r<=head-1.66)for(let k=0;k<5;k++)
        m.plant(lift(path(lerp(a,b,m.rand()),4.002+1.817*m.rand()),.042),.247+.203*m.rand(),5)
    }
  }
  // The tactile strip continues across the sloped concrete. Its axial
  // cross-section is shared by the visual mesh and the drivable surface.
  const slope=(i:number,t:number)=>{
    const q=clamp((t-3.612)/(crest-3.612))
    return at(i,t,lerp(road(i),deckY,q*(.71+.29*q)))
  }
  const bands=[3.612,4.664,5.837,6.188,7.443,8.742,face(tail),10.547,11.622,12.649,13.681,crest,back(tail)]
  for(let j=1;j<bands.length;j++){
    const low=bands[j-1],high=bands[j]
    for(let k=0;k<8;k++){
      const a=lerp(head,tail,k/8),b=lerp(head,tail,(k+1)/8)
      const A=slope(a,low),B=slope(b,low),C=slope(b,high),D=slope(a,high)
      g.floor(A,B,C,D,j===3?0xc8ac74:0xbebdb5,88)
      if(m){
        m.beam(lift(A,.003),lift(D,.003),.018,.008,0x94938d)
        if(k===7)m.beam(lift(B,.003),lift(C,.003),.018,.008,0x94938d)
        if(j===3||j===4||j===8||j===12)m.beam(lift(A,.003),lift(B,.003),.019,.009,0x918f89)
      }
      if(high>crest)g.wall(buried(D),buried(C),C,D,0x8d887c,88)
    }
    for(const i of [head,tail]){
      const A=slope(i,low),B=slope(i,high)
      if(high<=face(i)+.001){
        const u=path(i,low),v=path(i,high)
        g.wall(lift(u,-.024),lift(v,-.024),B,A,0x9f9789,88)
        if(low>5.837)m?.beam(A,B,.148,.072,porcelain)
      }else if(low<crest){
        const u=at(i,low,deckY),v=at(i,high,deckY)
        if(high===crest){
          if(m)m.tri(A,B,u,0x9d9486,88)
          else g.walls.push(...A,...B,...u)
        }else g.wall(A,B,v,u,0x9d9486,88)
        m?.beam(u,v,.23,.118,porcelain)
      }
    }
  }
  returnStair(g,deckY)
  const seam=path(start,face(start))
  const A=at(start,3.612,road(start)),B=at(start,12.55,labLevel)
  const split=lift(seam,lerp(A[1],B[1],(face(start)-3.612)/8.938)-seam[1])
  g.wall(lift(A,-.034),seam,split,lift(A,.034),0xaaa193,88)
  g.wall(split,cap(start),B,lift(B,-.047),0xa59d8c,88)
  if(m){
    m.finishKind=104
    for(const [a,b] of [[start+.006,head-.045],[tail+.045,102.91]]){
      m.rubble(a,b,(i,y,d)=>at(i,face(i)-d,path(i,face(i))[1]+y),
        i=>crown(i)-path(i,face(i))[1])
    }
    m.finishKind=92
  }
  // The low plaster wall on the opposite side stops before the porch.
  const verge=(i:number,d:number,h:number)=>{
    const t=lerp(-3.637,-9.953+3.073*ease((i-35.53)/14),d)
    return at(i,t,s.height(...edge(i,-3.637))+h)
  }
  for(let j=0;j<28;j++){
    const a=35.53+j*2.105,b=a+2.105
    const A=verge(a,0,.124),B=verge(b,0,.124),C=verge(b,1,.103),D=verge(a,1,.103)
    g.floor(A,B,C,D,0xb6b1a6,88)
    g.wall(lift(D,-.543),lift(C,-.543),lift(C,1.367),lift(D,1.367),0xb9a78f,88)
    m?.quad(A,B,lift(B,-.213),lift(A,-.213),0xaaa18b,88)
    m?.beam(lift(D,1.367),lift(C,1.367),.279,.125,0xd4c9b4)
    m?.beam(lift(D,.15),lift(C,.15),.351,.32,0xa08d79)
    if(j%2===0)m?.pipe(D,lift(D,1.461),.163,0xc9ba9d,4,true)
  }
}

// 01:48–02:06. Retaining wall along the diagonal. The two road returns
// are ramps; its middle is a narrow raised bed behind the stone coping.
function animal(s:SurfaceData,g:Site){
  const m=g.m,L=labLevel
  labJunction(s,g)
  const ground=(i:number,t:number,h=0):P=>{
    const [x,z]=edge(i,t)
    return [x,s.height(x,z)+h,z]
  }
  const at=(i:number,t:number,y=L):P=>{
    const [x,z]=edge(i,t)
    return [x,y,z]
  }
  // The stone retaining wall swings into both driveway returns.
  const turn=(i:number,r=1.456)=>{
    const u=clamp(1-Math.min(i-11.91,50.47-i)/r)
    return r*(1-Math.sqrt(1-u*u))
  }
  const front=(i:number)=>8.345+turn(i)
  const pad=(i:number,d:number,ramp=false)=>{
    const y=ground(i,3.612,.026)[1]
    const t=ramp?lerp(3.612,12.55,d):lerp(3.612,8.345,d)+turn(i)*clamp((d-.586)/.414)
    return at(i,t,lerp(y,ramp?L:y+.139,d))
  }
  // S and T of the original corner and the two visible returns.
  const corners=[lab(.08,38.27,L),lab(.08,.08,L),lab(26.65,.08,L)]
  const [begin,mid,end]=corners.map(([x,,z])=>labFrame(x,z)[0])
  for(let i=0;i<2;i++){
    const a=i?mid:begin,b=i?end:mid
    g.floor(at(a,12.55),at(b,12.55),corners[i+1],corners[i],0xb8b2a8,84)
    g.block(corners[i],corners[i+1],5.912)
  }
  const joint=lab(26.674,-6.694,L)
  const tail=labFrame(joint[0],joint[2])[0]
  g.floor(at(end,12.55),at(tail,12.55),joint,corners[2],0xb8b2a8,84)
  // Close the exposed outer edges into subgrade, including the ramp
  // flanks. The visible paving and its collision surface share the rim.
  const bury=(p:P):P=>[p[0],Math.min(p[1]-.217,s.height(p[0],p[2])-.18),p[2]]
  for(const i of [begin,tail]){
    for(let j=0;j<9;j++){
      const a=pad(i,j/9,true),b=pad(i,(j+1)/9,true)
      g.wall(bury(a),bury(b),b,a,0x8c867b,88)
    }
  }
  for(const [a,b] of [[at(begin,12.55),corners[0]],[at(tail,12.55),joint]]){
    g.wall(bury(a),bury(b),b,a,0x8c867b,88)
  }
  // The ramp and wall have a common return; avoid twisting the end of
  // the pavement up to the terrace in a single triangle.
  for(const i of [11.91,50.47]){
    const foot=pad(i,0),low=pad(i,1),high=at(i,front(i)),end=at(i,12.55)
    const split=pad(i,(front(i)-3.612)/(12.55-3.612),true)
    m?.tri(foot,low,split,0x948b7f,88)
    m?.tri(split,high,end,0x968d81,88)
    g.wall(lift(foot,-.07),low,high,lift(foot,.07))
    g.wall(split,high,end,lift(end,-.04))
  }
  for(const [start,stop,ramp] of [[begin,11.91,1],[11.91,50.47,0],[50.47,tail,1]]){
    const n=Math.ceil((stop-start)/.647)
    const station=(j:number)=>{
      const t=lerp(start,stop,j/n)
      if(ramp)return t
      const a=Math.min(j,n-j)
      if(a>4)return t
      const x=lerp(start,stop,4/n)-start,d=x*(1-Math.cos(a*pi/8))
      return j<4.5?start+d:stop-d
    }
    for(let j=0;j<n;j++){
      const a=station(j),b=station(j+1)
      const l=pad(a,1),r=pad(b,1)
      const cap=(i:number)=>at(i,front(i))
      if(ramp){
        // Keep the narrow transverse seam in the sloping driveway.
        for(const [t,u] of m?[[0,.292],[.292,.307],[.307,1]]:[[0,1]]){
          g.floor(pad(a,t,true),pad(b,t,true),pad(b,u,true),pad(a,u,true),u===.307?0xc9b99a:0xc9c4b9,88)
        }
        continue
      }
      for(const [t,u] of [[0,.477],[.477,.552],[.552,.586],[.586,1]]){
        g.floor(pad(a,t),pad(b,t),pad(b,u),pad(a,u),u===.586?0xc9b99a:0xc9c4b9,88)
      }
      g.floor(cap(a),cap(b),at(b,12.55),at(a,12.55),0xb8b2a8,84)
      g.wall(l,r,cap(b),cap(a),0xa3a096,105)
      if(!m)continue
      const nose=(i:number,t:number,h=0)=>{
        const inset=.221*turn(i,1.076)/1.076
        return lift(pad(i,lerp(.019+inset,.471-inset,t)),h)
      }
      m.quad(nose(a,0,.024),nose(a,1,.024),nose(b,1,.024),nose(b,0,.024),0x73794d,4)
      for(const u of [0,1])m.beam(nose(a,u,.045),nose(b,u,.045),.126,.117,0xd5d1c4)
      for(let i=0;i<5;i++)m.plant(nose(lerp(a,b,m.rand()),.088+.805*m.rand(),.023),.203+.176*m.rand(),i%2?0:5)
      m.beam(cap(a),cap(b),.295,.135,0xd2ccbe)
      const bed=(i:number,t:number,h=.04)=>at(i,front(i)+t,L+h)
      m.beam(bed(a,1.203,.126),bed(b,1.203,.126),.183,.251,0xbcbab1)
      m.quad(bed(a,.117),bed(b,.117),bed(b,1.124),bed(a,1.124),0x656448,4)
      for(let i=0;i<4;i++)m.plant(bed(lerp(a,b,m.rand()),.156+.91*m.rand(),.048),.28+.27*m.rand(),i%3?3:5)
    }
  }
  const q=(v:number,u:number,y:number)=>lab(u,v,y)
  const door=(t:number,d:number,y:number)=>q(17.1+t,2.48-d,y)
  flight(g,door,3.424,1.14,L,L+.474,3)
  g.floor(q(13.676,1.34,L+.474),q(20.524,1.34,L+.474),q(20.524,.617,L+.474),q(13.676,.617,L+.474),granite,84)
  if(m){
    const finish=m.finishKind
    m.finishKind=104
    m.rubble(11.912,50.464,(u,y,d)=>at(u,front(u)-d,pad(u,1)[1]+y),u=>L-pad(u,1)[1])
    m.finishKind=finish
    animalGlass(m)
    labFacade(m,false,5.714,26.742,4)
    labFacade(m,true,.651,38.352,6)
    const frame=(d:number):Plane=>(v,h)=>q(v,d,L+h)
    panel(m,frame(.734),13.03,21.69,-.036,4.329,red,89)
    // Frames 222–223 distinguish the narrow leaf beside a window from
    // the wider paired leaves on the right of the landing.
    panel(m,frame(.757),13.992,15.146,1.148,3.172,sash)
    for(const u of [14.036,14.587]){
      panel(m,frame(.77),u,u+.506,1.196,2.606,glass[1],6)
      panel(m,frame(.77),u,u+.506,2.665,3.113,glass[3],6)
    }
    for(const [x,w,pair] of [[15.946,.41,0],[17.943,.605,1]]){
      panel(m,frame(.775),x-w-.048,x+w+.048,.46,2.864,metal)
      panel(m,frame(.798),x-w,x+w,.48,2.809,0xd1d2ca)
      if(pair)panel(m,frame(.819),x-.009,x+.009,.48,2.809,0x9d9d91)
      const u=pair?x-.058:x-w+.073
      m.pipe(q(u,.827,L+1.324),q(u,.827,L+1.619),.028,metal,6,true)
      m.beam(q(u,.84,L+1.529),q(u+.114,.84,L+1.529),.048,.039,metal)
    }
    panel(m,frame(.752),18.79,18.918,1.369,1.776,metal)
    // Suspended flat canopy; two stays continue back up to the brickwork.
    const h=L+3.715
    m.quad(q(13.5,.65,h),q(20.67,.65,h),q(20.67,3.347,h),q(13.5,3.347,h),0x92a7a5,6)
    for(const v of [13.5,15.292,17.085,18.877,20.67])m.beam(q(v,.673,h),q(v,3.36,h),.092,.116,metal)
    for(const d of [.64,1.973,3.342])m.beam(q(13.479,d,h),q(20.684,d,h),.097,.119,metal)
    for(const v of [13.783,20.332])m.pipe(q(v,.519,h+2.216),q(v,3.271,h),.034,granite,6)
    const tap=(z:number,d=0)=>at(24.645+d,10.741,L+z)
    m.pipe(tap(0),tap(.643),.082,0x9e4d47,9,true)
    m.pipe(tap(.579),tap(.679),.103,0xad5147,9,true)
    m.pipe(tap(.677),tap(.695),.109,0xbfb4a8,9,true)
    m.pipe(tap(.47,-.165),tap(.47,.165),.064,0x853e38,8,true)
  }
  labReturn(s,g,tail)
  g.end()
}

function animalGlass(m:Lot){
  const L=labLevel,a=.613,b=5.729
  const sheet=(v:number):Plane=>(u,h)=>lab(u,v,h)
  const edge=(u:number):Plane=>(v,h)=>lab(u,v,h)
  panel(m,sheet(1.023),a,b,L-.201,41.63,0x3f4b4a)
  panel(m,edge(b),.047,1.158,L-.18,41.61,0x555756)
  for(let k=0;k<9;k++){
    const h=L+k*4.039
    for(let j=0;j<4;j++){
      const u=lerp(a,b,j/4),v=u+(b-a)/4
      panel(m,sheet(1.085),u+.016,v-.016,h+.046,h+3.984,glass[(j+2*k)%6],6)
      m.beam(lab(u,1.206,h+.052),lab(v,1.206,h+.052),.082,.106,metal)
    }
    for(let i=0;i<2;i++){
      const y=h+i*2.0195,l=i===0?a+.048:b-.042,r=i===0?b-.042:a+.048
      const pt=(u:number,d:number)=>lab(u,1.121,d)
      m.beam(pt(l,y),pt(r,y+1.96),.045,.183,0xb4bdb7)
      for(let j=0;j<13;j++){
        const u=lerp(l,r,j/13),v=lerp(l,r,(j+1)/13)
        const y0=lerp(y,y+1.96,(j+1)/13)
        m.beam(pt(u,y0),pt(v,y0),.06,.055,0x929e9c)
      }
      m.beam(pt(l,y+.663),pt(r,y+2.59),.045,.041,0x969d99)
    }
    for(let j=0;j<6;j++){
      const y=h+j*4.039/6
      m.beam(lab(a,1.198,y),lab(b,1.198,y),.071,.052,0x263735)
    }
  }
  for(let j=0;j<=4;j++){
    const u=lerp(a,b,j/4)
    m.beam(lab(u-.029,1.218,23.382),lab(u+.029,1.218,23.382),.066,36.502,0x283b39)
  }
}

function labFacade(m:Lot,doors:boolean,a:number,b:number,bays:number){
  const L=labLevel
  const p=(t:number,h:number,d:number)=>doors?lab(d,t,h):lab(t,d,h)
  const plane=(d:number):Plane=>(u,h)=>p(u,h,d)
  const pitch=(b-a)/bays
  panel(m,plane(.558),a,b,L-.438,41.662,0xad7771,89)
  m.beam(p(a,L-.019,.412),p(b,L-.019,.412),.688,.324,0x615f54)
  for(let i=0;i<bays;i++){
    const c=a+(i+.5)*pitch,l=c-pitch*.426,r=c+pitch*.426
    for(let j=0;j<9;j++){
      if(!j&&doors&&i===2)continue
      const y=L+j*4.039
      panel(m,plane(.593),l,r,y+.255,y+3.414,sash)
      for(let k=0;k<5;k++){
        const u=lerp(l,r,k/5),v=lerp(l,r,(k+1)/5)
        const tint=glass[(j+i+k)%6]
        panel(m,plane(.613),u+.052,v-.048,y+1.05,y+2.786,tint,6)
        panel(m,plane(.614),u+.052,v-.048,y+2.893,y+3.317,glass[(i+j+3)%6],6)
      }
      m.beam(p(l,y+.972,.637),p(r,y+.972,.637),.159,.076,sash)
      if(j<2){
        for(let k=1;k<24;k++){
          const t=lerp(l,r,k/24)
          panel(m,plane(.687),t-.009,t+.009,y+1.02,y+3.334,metal)
        }
      }
      // Outdoor condensers sit on small paired steel brackets, not on
      // the glazing. The shallow grille above the sill is a separate piece.
      if((i*3+j)%5!==2){
        const u=c+(r-l)*((i+j)%2?.277:-.277)
        m.beam(p(u-.429,y+.633,.789),p(u+.429,y+.633,.789),.383,.586,0xd7d5c7)
        const fan=p(u-.064,y+.633,1)
        m.pipe(p(u-.064,y+.633,.978),fan,.213,0x555f5b,10,true)
        m.pipe(fan,p(u-.064,y+.633,1.026),.069,0x90958d,8,true)
        for(const t of [u-.296,u+.296])m.beam(p(t,y+.301,.54),p(t,y+.301,1.026),.053,.054,metal)
      }
      for(let k=0;k<5;k++)panel(m,plane(.637),c-.64,c+.64,y+.428+k*.083,y+.468+k*.083,0x93968b)
    }
    if(i%2===0)m.pipe(p(r+.172,L,.744),p(r+.172,41.68,.744),.073,0xccc9be,7)
  }
}
