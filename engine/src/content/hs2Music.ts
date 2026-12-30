// SPDX-License-Identifier: MIT
// YS-010, 969710159. The survey polygon is the core. The two public
// elevations, planted strip and east entrance follow 02:39–02:52.
// Four levels and 17.3 m total height: SCAU's completion report,
// https://www.thepaper.cn/newsDetail_forward_12305402 (音乐楼).
// Bay pitches, corner radii and the recessed top floor are estimates.
import type {ContactPage,SurfaceData} from './surface'
import type {Point as P} from './xiyuanWest'
import type {Place} from './huashanGate'
import type {Lot} from '../view/xiyuanWest'
import {pavingFaces} from './hs2Paving'
import type {Group,Mesh,BufferGeometry} from 'three'

type Lots=(pivot:P,label:string)=>Lot|undefined
type Write=(m:Lot,text:string,p:(x:number,y:number)=>P,ink:number,vertical?:boolean)=>void
type XZ=[number,number]
type Face=(u:number,y:number,d?:number)=>P
const lerp=(a:number,b:number,t:number)=>a+(b-a)*t
const clamp=(t:number)=>Math.min(1,Math.max(0,t))
const smooth=(v:number)=>{const t=clamp(v);return t*t*(3-2*t)}
const lift=([x,y,z]:P,d:number):P=>[x,y+d,z]
const mix=(a:P,b:P,t:number):P=>[lerp(a[0],b[0],t),lerp(a[1],b[1],t),lerp(a[2],b[2],t)]
const base=-1.64,sill=base+4.83,parapet=base+13.37,ridge=base+17.3
const rose=0xd1a294,stone=0xebe9e0,cream=0xf3f1e8,sash=0xc9cec7,steel=0x788480
const glass=[0x3b575a,0x4d6968,0x425c61,0x526b68,0x384e50]
const roadZ=(x:number)=>x< -677.73?-440.06+(x+677.73)*25.56/83.92:
  -438.4+(x+607.09)*(x< -607.09?1.66/70.64:-.02/10.22)
const stretch=(x:number)=>1+.04536*smooth((-675.74-x)/3.99)
const roadX=(z:number)=>-596.87-(z+438.42)*1.74/39.89
const south=(x:number)=>roadZ(x)-3.612*stretch(x)
const east=(z:number)=>roadX(z)-3.69
// The entrance sits below the first window bank after the southeast
// radius. The stone, canopy tips and east stair are visible together.
const doorZ=-461.135
const stairY=base-.75

// Tie the lawn to the original transverse section of 613986261.0, fading
// the fill before either carriageway. The west road falls about two metres
// while the building plinth stays absolutely level.
function verge(x:number){
  const u=clamp((x+651.5)/44)
  return .257-2.984*u+.674*u*u*u
}
export function grade(x:number,z:number,old:number){
  // Behind the south verge the original ground rises into the adjoining
  // field. Hold a level shelf just under the path, then blend back out.
  // The field entry (613986259.0) sits just east of this strip. End the
  // cut one full terrain sample before its west wheel track.
  if(x> -707&&x< -682&&z> -446&&z< -423){
    const d=(z-roadZ(x))/stretch(x)
    const w=smooth((x+707)/2.88)*smooth((-682-x)/2.198)*smooth((d-6.1)/1.65)*smooth((15.91-d)/3.4)
    const y=2.47-.032*(x+703)
    if(w>0)return lerp(old,Math.min(old,y),w)
  }
  if(x< -657||x> -598||z< -492||z> -442)return old
  const d=south(x)-z,b=east(z)-x
  if(d<=1.56||b<=1.64)return old
  const near=smooth((6.43-Math.abs(z-doorZ))/2.54),across=smooth((x+623.4)/8.3)
  const front=(1-near*across)*smooth((x+657)/5.5)*smooth((z+463)/6)*smooth((-604-x)/7.1)
  const side=across*smooth((z+492)/8)*smooth((-443.5-z)/6.8)
  const w=Math.max(front,side)*smooth((d-1.56)/2.48)*smooth((b-1.64)/2.57)
  if(w<=0)return old
  const y=lerp(verge(x)-.046,base-.158,clamp((d-2.29)/6.7))
  const kerb=-2.122+.0416*(z+445)
  const bank=lerp(kerb-.09,base-.22,smooth((b-2.29)/8.95))
  // Reserve a shallow bed below the approach and the five risers.
  const toe=lerp(kerb-.142,stairY-.234,clamp((b-2.33)/5.32))
  const threshold=lerp(toe,base-.20,smooth((b-8.67)/2.455))
  const apron=lerp(bank,threshold,near)
  const h=lerp(y,apron,side/(front+side))
  return lerp(old,h,w)
}

// Hold the five broadleaf trees at their surveyed stations. The view
// around the bend (02:49–02:52) separates the near broadleaf from three
// slim palms and a tall shade tree on the far side of the entrance.
const row:XZ[]=[[-646.2,-446.3],[-637.5,-446],[-628.8,-445.8],[-620.1,-445.6],[-611.4,-445.4]]
export function tree(x:number,z:number):[number,number,number,number,number]|undefined{
  // The shade trees in the south strip continue past the side road.
  if(z> -440&&z< -431&&x> -701&&x< -610){
    if(Math.hypot(x+699.6,z+439.5)<.053)return [x,z,5.826,11.373,1]
    if(Math.hypot(x+691.3,z+437)<.053)return [x,z,5.869,11.993,1]
    if(Math.hypot(x+683,z+434.4)<.053)return [-683.112,-435.158,5.795,12.438,1]
    if(Math.hypot(x+637.8,z+432.2)<.053)return [x,z,4.102,9.91,0]
    if(Math.hypot(x+620.4,z+431.8)<.053)return [x,z,4.327,11.508,0]
  }
  if(x< -680||x> -598||z< -488||z> -444)return
  if(Math.hypot(x+679,z+447.7)<.054)return [x,roadZ(x)-6.478*stretch(x),4.238,10.37,1]
  // The service gate at 02:42 has an open apron. Keep its two flanking
  // trees west of the rail and off the pedestrian path.
  if(Math.hypot(x+654.9,z+446.5)<.054)return [-660.12,-451.17,2.516,9.46,1]
  if(Math.hypot(x+663.6,z+446.7)<.054)return [-667.52,-448.88,3.51,9.72,1]
  for(let i=0;i<row.length;i++)if(Math.hypot(x-row[i][0],z-row[i][1])<.054)
    return [x,z,i===0?2.284:3.179+.38*Math.cos(i*3.7),9.63+.92*Math.sin(i*4.4),i===0?1:0]
  if(Math.hypot(x+603.5,z+446.4)<.053)return [-608.99,-448.18,1.851,6.22,0]
  if(Math.hypot(x+603.1,z+455.1)<.053)return [-607.06,-453.122,1.557,6.087,5]
  if(Math.hypot(x+602.7,z+463.8)<.053)return [-607.76,-455.54,1.554,6.885,5]
  if(Math.hypot(x+602.3,z+472.5)<.053)return [-604.89,-457.3,1.728,6.352,5]
  if(Math.hypot(x+601.5,z+482.1)<.053)return [-602.53,-476.69,5.835,11.87,1]
}
export function paint(s:SurfaceData,heights:Map<number,number>){
  for(let k=0;k<s.trees.length;k+=6){
    const x=s.trees[k],z=s.trees[k+2]
    if(x> -679.1&&x< -678.9&&z> -448&&z< -446)heights.set(k/6,1.027)
    if(x> -701&&x< -610&&z> -440&&z< -431)heights.set(k/6,.973)
    if(x> -669&&x< -659&&z> -452&&z< -448)heights.set(k/6,.989)
    if(x> -648&&x< -610&&z> -447&&z< -445)heights.set(k/6,.967)
    if(x> -610&&x< -602&&z> -478&&z< -448)heights.set(k/6,s.trees[k+5]===5?1.378:.944)
  }
}

// The two crowns behind the grille are distinct from the five broadleaf
// trees beside the pavement in 02:39 and 02:42.
const palms=[[-652.803,-455.82,2.064,7.73],[-651.475,-452.985,1.968,8.018]]
const wallTrees=[-702.8,-694.39,-686.44].map((x,i)=>[x,roadZ(x)-6.486*stretch(x),i?2.772:3.672,9.398+.66*i])
type Tree={p:P;radius:number;h:number;code:number;white:number}
export function crowns(s:SurfaceData,trees:Tree[]){
  for(const [x,z,radius,h] of palms)
    trees.push({p:[x,s.height(x,z)-.065,z],radius,h,code:5,white:0})
  for(const [x,z,radius,h] of wallTrees)
    trees.push({p:[x,s.height(x,z)-.065,z],radius,h,code:0,white:.987})
}

// 02:32–02:38. Only the old boundary wall is visible below the trees.
// Three unlabelled blocks had a shared corner within the footway. Match
// their 16 surveyed vertices in both WSP and contact pages, preserving
// the foundations and the rear edges. Rear roof heights are estimates.
const yards:XZ[]=[[-704,-455.6],[-699.4,-451.2],[-695.9,-454.8],[-691.6,-450.7],
  [-689.7,-452.7],[-688.5,-450.1],[-678.6,-482],[-676.8,-475],[-676,-456],
  [-674.4,-452.2],[-674,-477.5],[-673.8,-464.4],[-672.9,-471.4],
  [-670.5,-472.1],[-669.4,-454.4],[-668,-467.1]]
const key=(x:number,z:number)=>Math.round(x*10)*10000+Math.round(z*10)
const corners=new Set(yards.map(([x,z])=>key(x,z)))
function setback(p:Int16Array|Float32Array,i:number,x:number,y:number,z:number,q:number,oy:number,oz:number){
  if(x< -704.01||x> -667.99||z< -482.01||z> -450.09||!corners.has(key(x,z)))return
  const edge=roadZ(x)-7.483*stretch(x),a=Math.min(edge,z)
  const roof=4.514-.0224*(x+691)+.058*clamp((edge-a)/4)+.964*smooth((edge-a)/18)
  if(y>8.5)p[i+1]=q===1?roof:Math.round((roof-oy)/q)
  if(a<z)p[i+2]=q===1?a:Math.round((a-oz)/q)
}

// The generic south canopy once projected beyond the window line. Recess
// just its two posts and transom inside the same core in both old buffers.
function recess(x:number,y:number,z:number){
  if(x< -633.986||x> -627.719||z< -453.248||z> -450.8||y< -5.22||y>-.12)return 0
  return .925*Math.max(0,z+453.248)
}

// The existing lamp at the side-road mouth is the pale utility post on
// the far sidewalk in 02:39. Translate the entire socket and fixture.
const lampShift:P=[6.27,-.337,1.04]
const prepared=new WeakSet<BufferGeometry>()
export function meshes(root:Group){
  root.traverse(obj=>{
    const lamp=obj.name==='hsouter-lamp-0'
    if(!lamp&&obj.name!=='hsouter-road_mesh-0')return
    const g=(obj as Mesh).geometry
    if(!g||prepared.has(g))return
    const p=g.getAttribute('position'),c=g.getAttribute('color')
    if(!p||!c)return
    if(lamp){
      if(p.count!==1080||Math.abs(p.getX(720)+670.984)>.017)return
      for(let i=720;i<1080;i++){
        p.setXYZ(i,p.getX(i)+lampShift[0],p.getY(i)+lampShift[1],p.getZ(i)+lampShift[2])
        if(c.getX(i)<.88)c.setXYZ(i,.706,.713,.692)
      }
      c.needsUpdate=true
    }else{
      if(p.count!==1972||Math.abs(p.getX(1300)+682.799)>.017)return
      // f0309. The original edge paint is 19 mm above the road.
      // Seat it under the inlet and transverse lids. The pair between
      // them carries the stripe across the round cover.
      for(const [a,b] of [[1116,1120],[1122,1128]])
        for(let i=a;i<b;i++)p.setY(i,p.getY(i)-.013)
      // The signed attachment includes nine transverse stripes in the
      // wrong place at the field entrance, plus a second set of centre
      // dashes. The two final edge segments also ran through the new
      // crossing. Stop them together before the bars, at the old joint.
      for(const [first,last] of [[1260,1444],[1832,1972]]){
        for(let i=first;i<last;i++)p.setY(i,p.getY(i)-.241)
      }
    }
    p.needsUpdate=true
    g.computeBoundingBox()
    g.computeBoundingSphere()
    prepared.add(g)
  })
}
export function contact(row:ContactPage,p:Float32Array){
  if(row.kind==='hsreal-lamp'){
    for(let i=0;i<p.length;i+=3)if(Math.hypot(p[i]+671.19,p[i+2]+435.27)<.225){
      for(let j=0;j<3;j++)p[i+j]+=lampShift[j]
    }
    return
  }
  if(row.key==='surface.wall-ground.-22.-15'||row.key==='surface.wall-ground.-22.-16'||row.key==='surface.wall-ground.-21.-15'){
    for(let i=0;i<p.length;i+=3)setback(p,i,p[i],p[i+1],p[i+2],1,0,0)
    return
  }
  if(row.key!=='surface.wall-walls.-20.-15'&&row.key!=='surface.wall-ground.-20.-15')return
  for(let j=0;j<p.length;j+=3)p[j+2]-=recess(p[j],p[j+1],p[j+2])
}
export function drape(_s:SurfaceData,p:Int16Array,ink:Uint8Array,ox:number,oy:number,oz:number,q:number,band:number){
  const span=32768*q
  if(ox+span< -707||ox-span> -596.87||oz+span< -483||oz-span> -433)return
  const canopy=ox+span>=-634&&ox-span<=-627&&oz+span>=-454&&oz-span<=-450
  for(let j=0,k=0;j<p.length;j+=3,k+=4){
    const x=ox+q*p[j],z=oz+q*p[j+2],kind=ink[k+3]
    if(x< -707||x> -596.87||z< -483||z> -433)continue
    const rgb=ink[k]*65536+ink[k+1]*256+ink[k+2]
    if(band===0&&(kind===1||kind===2))setback(p,j,x,oy+q*p[j+1],z,q,oy,oz)
    // The two cream corners of the former square parapet stood proud
    // of the radius, leaving small isolated tabs above the brickwork.
    if(rgb===0xd8ceba&&oy+q*p[j+1]>9.5){
      const sign=Math.hypot(x+649.3,z+452.6)<.025?1:Math.hypot(x+612.6,z+454.3)<.025?-1:0
      if(sign){
        p[j]+=sign*Math.round(.244/q)
        p[j+2]-=Math.round(.249/q)
      }
    }
    // The three old window heads also project up to 12 cm through the
    // two curved ends, below the parapet (02:44). Tuck the short ends
    // into the core without shifting the adjoining run of windows.
    if(rgb===0xdfd2be&&oy+q*p[j+1]>-1&&oy+q*p[j+1]<7.15){
      const left=x> -649.12&&x< -648.91&&z> -452.99&&z< -452.45
      const right=x> -612.93&&x< -612.41&&z> -454.6&&z< -454.1
      if(left||right){
        p[j]+=(left?1:-1)*Math.round(.194/q)
        p[j+2]-=Math.round(.205/q)
      }
    }
    // The final three-metre centre dash crossed the pedestrian bars.
    if(kind===0&&rgb===0xe2dfa9&&x>=-605.35&&x<=-602.32&&Math.abs(z-roadZ(x))<.093)
      p[j+1]=Math.max(-32768,p[j+1]-Math.round(.079/q))
    if(!canopy||kind===4||kind===5)continue
    if(rgb===0xb5ad99||rgb===0xb3ab92||rgb===0x99b761||rgb===0x797b77||rgb===0xaeaa99)continue
    const d=recess(x,oy+q*p[j+1],z)
    if(d)p[j+2]=Math.max(-32768,p[j+2]-Math.round(d/q))
  }
  // Return to the original asphalt before the junction. The fillet and
  // through lane share one finish on each side of the centre paint.
  pavingFaces(p,ink,ox,oz,q,(x,z,source)=>{
    if(x< -707||x> -596.87||z< -483||z> -433)return
    const d=Math.abs(z-roadZ(x))
    if(source==='asphalt'&&band<=1&&d<=4.8){
      const f=smooth((-605.86-x)/14.07)
      return [121+Math.round(40*f),123+Math.round(38*f),119+Math.round(38*f),5]
    }
    if(source==='stripe'&&x< -677.73&&d<.126)return [223,222,204,0]
  })
}
export function pavement(s:SurfaceData,x:number,z:number){
  if(x< -708||x> -598||z< -486||z> -428)return
  return s.levels(x,z).find(v=>v.id.startsWith('surface.hs2-music-deck'))?.y
}

// The 1 m walk grid still occupies the corners of the two former front
// walls. Only reopen those eight interior cells once the matching deck
// has been installed. Neither an 8 m portal nor a lamp cell is affected.
export function linkMusic(s:SurfaceData){
  const roads=s.roads
  if(!roads)return
  const way=roads.meta.roads.find(r=>r[0]==='613986261.0')
  if(!way||way[2]!==7.2||way[4].length!==11)return
  const [[ax,az],[bx,bz]]=way[4].slice(7,9)
  if(ax!==-761.65||az!==-465.62||bx!==-677.73||bz!==-440.06)return
  const cells:number[]=[]
  for(const [x,z] of [[-701,-452],[-700,-452],[-700,-451],[-699,-452],
    [-699,-451],[-698,-452],[-692,-450],[-691,-450]]){
    const k=roads.cell(x,z),y=pavement(s,x,z)
    if(k<0||roads.cost[k]!==64||y===undefined||Math.abs(y-s.height(x,z)-.129)>.014||
      s.isWet(x,z)||roads.bridge(x,z)||roads.nearDeck(x,z))return
    cells.push(k)
  }
  for(const k of cells)roads.cost[k]=64|128|14
  // The service ramp now crosses the two tree sockets and the old
  // embankment. Follow the centre of this exact deck only to the last
  // whole cell in front of the grille. Leave the grille itself closed.
  const x=-654,ramp:number[]=[]
  for(let i=0;i<5;i++){
    const z=-446-i,k=roads.cell(x,z),y=pavement(s,x,z)
    if(k<0||roads.cost[k]!==(i===2?124:64)||y===undefined||
      Math.abs(y-(.513-.0848*i))>.014||s.isWet(x,z)||roads.bridge(x,z)||roads.nearDeck(x,z))return
    ramp.push(k)
  }
  for(const k of ramp)roads.cost[k]=64|128|14
}

function lotData(m:Lot|undefined,place?:Place){
  const walls:number[]=[],deck:number[]=[],tops:number[]=[]
  function floor(a:P,b:P,c:P,d:P,col:number,kind=88){
    if(m){
      const face=(u:P,v:P)=>{
        if((u[2]-a[2])*(v[0]-a[0])<(u[0]-a[0])*(v[2]-a[2]))m.tri(a,v,u,col,kind)
        else m.tri(a,u,v,col,kind)
      }
      face(b,c);face(c,d)
    }
    if(place)deck.push(...a,...b,...c,...a,...c,...d)
  }
  function wall(a:P,b:P,c:P,d:P,col?:number,k=105){
    if(col!==undefined)m?.quad(a,b,c,d,col,k)
    if(place)walls.push(...a,...b,...c,...a,...c,...d)
  }
  function end(){
    if(deck.length)place?.('hs2-music-deck',deck,true)
    if(walls.length)place?.('hs2-music-wall',walls)
    if(tops.length)place?.('hs2-music-roof',tops,true)
  }
  return {m,wall,floor,tops,end}
}
type Site=ReturnType<typeof lotData>

function point(a:XZ,b:XZ):Face{
  const d=Math.hypot(b[0]-a[0],b[1]-a[1]),dx=(b[0]-a[0])/d,dz=(b[1]-a[1])/d
  return (u,y,s=0)=>[a[0]+dx*u-dz*s,y,a[1]+dz*u+dx*s]
}
function panel(m:Lot,at:Face,a:number,b:number,h:number,y:number,d:number,ink:number,k=105){
  m.quad(at(a,h,d),at(b,h,d),at(b,y,d),at(a,y,d),ink,k)
}
function fin(m:Lot,at:Face,a:number,b:number,h:number,y:number,d:number,w:number,ink:number){
  m.beam(at(a,(y+h)/2,d),at(b,(y+h)/2,d),w,y-h,ink)
}

// The main elevation has a long recessed window bank between round brick
// ends. At the head and sill, short porcelain battens overlap the louvers.
function windows(m:Lot,p:Face,w:number,count:number,first:boolean){
  const margin=first?.268:1.38,span=(w-margin*2)/count
  const low=first?4.602:sill+.931,high=first?9.181:parapet-1.47
  for(let i=0;i<count;i++){
    const a=margin+span*i,b=a+span*.674
    panel(m,p,a-.06,b+.06,low-.1,high+.12,.026,0x463e3c)
    panel(m,p,a,b,low,high,.048,first?[0x5f6d72,0x627579,0x505c61,0x737d80][i%4]:glass[(i+1)%5],6)
    const bars=(y:number,n:number)=>{
      panel(m,p,a,b,y,y+n*.087,.062,0x444847)
      for(let k=0;k<n;k++)panel(m,p,a,b,y+.087*k,y+.087*k+.024,.080,0x898d89)
    }
    bars(low,4)
    bars(low+(first?.977:1.295),first?8:10)
    bars(high-.47,5)
    for(const h of first?[low+.405,low+.952,low+1.678,high-1.975,high-.464]:[low+.405,low+1.268,low+2.162,high-1.99,high-.464])
      panel(m,p,a,b,h,h+.048,.096,sash)
    for(const t of [a,b])panel(m,p,t-.035,t+.035,low,high,.091,0xa9b1ad)
    // The south bank has a single continuous pier between each pair
    // of lights. On the east elevation the ribs remain paired.
    for(const t of first?(i+1===count?[a-.151,b+.151]:[a-.151]):[a-.151,b+.151]){
      fin(m,p,t-.098,t+.098,low-.521,high+.629,first?.141:.209,first?.302:.436,cream)
      for(let j=0;j<3;j++){
        const u=t-.076+.065*j
        panel(m,p,u,u+.023,low-.518,high+.622,first?.299:.434,0xbdbdb6)
      }
    }
    for(const t of [a+.14,(a+b)/2,b-.14]){
      fin(m,p,t-.116,t+.116,low-.508,low-.022,.119,.254,stone)
      fin(m,p,t-.116,t+.116,high+.062,high+.623,.119,.254,cream)
    }
  }
}

// Deep green curtains are divided by fine aluminium rails. Vary the curtain
// widths so the tall downstairs windows do not look like one blue sheet.
function bay(m:Lot,p:Face,a:number,b:number,n:number,k:number){
  // Two sill heights on the downslope frontage. Keep all the horizontal
  // glazing bars level within each run, independently of the lawn.
  const lo=k<0?(k>=-2?.078:-.571):base+.27,hi=sill-(k<0?.421:.327)
  panel(m,p,a-.064,b+.064,lo-.06,hi+.084,.038,0x454d4f)
  for(let j=0;j<n;j++){
    const l=lerp(a,b,j/n),r=lerp(a,b,(j+1)/n)
    const draw=k<0&&((j-k)%4===2||k===-4)
    panel(m,p,l,r,lo,hi,.055,k<0?(draw?0x62776c:0x35433e):(j+k)%3===1?0x55837b:0x406c68,6)
    for(let i=0;i<9;i++){
      const t=lerp(l,r,(i+.33)/9)
      if((i+j+k)%4!==1)panel(m,p,t,t+.053,lo+.057,hi-(k<0?.697:.017),.064,
        k<0?((i+j)%3?0x344640:draw?0x87978d:0x516359):((i+j)%3?0x345854:0x708f85),6)
    }
    panel(m,p,l,l+.048,lo,hi,.095,sash)
    panel(m,p,r-.036,r,lo,hi,.095,sash)
  }
  for(const h of [lo,lo+.753,hi-(k<0?.654:.89),hi])fin(m,p,a,b,h-.036,h+.036,.104,.079,sash)
  fin(m,p,a-.095,b+.095,lo-.138,lo-.039,.122,.227,0xb9b8aa)
}
function elevation(m:Lot,p:Face,w:number,side:number){
  if(side===0){
    // W02P f0323–0333. The first light and first fin wrap the southwest
    // radius. The two pairs between the large rooms are separate openings.
    const bent:Face=(u,y,d=0)=>p(u,y,u<0?d+Math.sqrt(2.57**2-u*u)-2.54:d)
    bay(m,bent,-.947,-.033,1,-1)
    const groups=[[.886,2.513,2],[3.731,8.162,5],[9.148,10.831,2],[11.903,13.596,2],
      [14.657,19.106,5],[20.091,21.746,2],[22.768,23.641,1],[25.176,26.172,1]]
    for(const [i,[a,b,n]] of groups.entries())bay(m,p,a,b,n,-2-i)
    // Short exposed downpipe and the outward hinged light in f0327–0332.
    m.pipe(p(8.661,1.859,.094),p(8.661,3.065,.094),.059,0x514c42)
    m.pipe(p(8.661,3.065,.094),p(8.661,3.162,.313),.059,0x514c42)
    const u=22.784,v=23.625
    m.quad(p(u,2.115,.112),p(v,2.115,.112),p(v,.182,.436),p(u,.182,.436),0x48565a,6)
    for(const t of [u,v])m.beam(p(t,2.115,.112),p(t,.182,.436),.047,.047,steel)
    m.beam(p(u,.182,.436),p(v,.182,.436),.057,.062,steel)
    windows(m,(u,y,d)=>bent(u-1.236,y,d),w+1.236,34,true)
  }else if(side===1){
    for(const [a,b,n] of [[.119,1.773,2],[9.919,11.662,2],[20.173,22.007,2],[23.71,25.11,1]])bay(m,p,a,b,n,1)
    windows(m,p,w,14,false)
  }else if(side===7){
    const u=w-1.87
    panel(m,p,u-.514,u+.514,4.188,9.592,.035,0x475455,6)
    for(const y of [4.218,5.212,6.22,7.182,8.648,9.571])
      panel(m,p,u-.514,u+.514,y,y+.051,.072,steel)
    for(const y of [6.221,9.372])for(let i=0;i<3;i++){
      const a=u+.691+.21*i
      panel(m,p,a,a+.152,y,y+.075,.061,0x544b45)
    }
  }else if(w>7.5){
    // The narrow service elevations keep the smaller individual windows.
    const n=Math.floor((w-1.77)/3.35)
    for(let i=0;i<n;i++){
      const a=(i+.5)*w/n-.586
      for(const y of [base+1.44,sill+1.19,sill+5.013]){
        panel(m,p,a,a+1.172,y,y+1.76,.035,0x465960,6)
        panel(m,p,a+.568,a+.602,y,y+1.76,.065,sash)
        fin(m,p,a-.06,a+1.232,y-.058,y+.021,.077,.157,cream)
      }
    }
  }
}

const plan:XZ[]=[[-650.025,-452.001],[-611.91,-453.78],[-610.74,-485.1],
  [-613,-489.08],[-617.66,-489.52],[-638.76,-472.49],[-629.77,-463.27],[-650.52,-462.46]]
const upper:XZ[]=[[-643.491,-456.318],[-614.66,-456.74],[-613.65,-483.84],
  [-614.57,-486.48],[-617.33,-486.79],[-635.21,-472.21],[-624.53,-461.06],[-643.856,-460.42]]
function rounds(poly:XZ[],recess:boolean){
  return poly.map(([x,z],i)=>{
    const n=poly.length,d=(i<2?2.57:i===2||i===4||i===7?1.12:.65)*(recess?.621:1)
    const toward=([a,b]:XZ):XZ=>{
      const t=d/Math.hypot(a-x,b-z)
      return [lerp(x,a,t),lerp(z,b,t)]
    }
    const start=toward(poly[(i+n-1)%n]),end=toward(poly[(i+1)%n])
    const pts:XZ[]=[],steps=i<2?15:6
    for(let j=0;j<=steps;j++){
      const u=j/steps,t=1-u,A=t*t,B=1.414214*t*u,C=u*u
      pts.push([(start[0]*A+x*B+end[0]*C)/(A+B+C),(start[1]*A+z*B+end[1]*C)/(A+B+C)])
    }
    return pts
  })
}
function facade(g:Site){
  const m=g.m
  function shell(poly:XZ[],recess:boolean){
    const arcs=rounds(poly,recess),top=recess?ridge:parapet,low=recess?parapet-.21:-5.41
    const slice=(a:XZ,b:XZ,side:number,straight:boolean)=>{
      const p=point(a,b),w=Math.hypot(a[0]-b[0],a[1]-b[1])
      const l=p(0,low),r=p(w,low),u=p(0,top),v=p(w,top)
      g.wall(l,r,v,u)
      const center:P=[-620,top,-459]
      g.tops.push(...center,...u,...v)
      if(!m)return
      m.tri(center,u,v,0xa4a49d,84)
      if(recess){
        m.quad(l,r,v,u,0xdedcd0,88)
        if(straight&&w>4.1){
          const n=Math.max(1,Math.floor(w/2.38))
          for(let i=0;i<n;i++){
            const a=(i+.5)*w/n-.85
            panel(m,p,a,a+1.7,top-2.803,top-.701,.038,glass[(i+side)%5],6)
            for(const d of [.568,1.129])panel(m,p,a+d,a+d+.044,top-2.8,top-.71,.073,sash)
            panel(m,p,a,a+1.7,top-1.247,top-1.202,.072,sash)
          }
        }
        m.quad(p(0,top-.223,.328),p(w,top-.223,.328),v,u,cream)
        return
      }
      panel(m,p,0,w,low,sill,0,stone,88)
      panel(m,p,0,w,sill,top,0,rose,89)
      for(let j=0;j<=13;j++){
        const h=base+.051+j*.362
        panel(m,p,0,w,h,h+.021,.009,0xbbbcb6)
      }
      if(straight){
        for(let k=.864;k<w;k+=.864)panel(m,p,k-.01,k+.01,base,sill,.011,0xc1c2bc)
        elevation(m,p,w,side)
      }
      panel(m,p,0,w,base-.26,base+.121,.019,0x9c9e96,88)
      panel(m,p,0,w,sill-.19,sill-.043,.017,0xc4c5bd,88)
      panel(m,p,0,w,sill-.043,sill+.036,.019,0x968680)
      panel(m,p,0,w,top-.101,top,.017,0xb38376)
    }
    for(let i=0;i<arcs.length;i++){
      const arc=arcs[i]
      for(let j=1;j<arc.length;j++)slice(arc[j-1],arc[j],i,false)
      slice(arc[arc.length-1],arcs[(i+1)%arcs.length][0],i,true)
    }
  }
  shell(plan,false)
  shell(upper,true)
}

// A continuous white edge turns north from Ziwei West. Both arms use
// the same end vertices at the fillet and at the ramp into the building.
const walkWidth=2.384,rad=6.168
const cz=-448.25,cx=east(cz)-rad
const west=-657.25,gateEnd=-649.55
function kerb(s:SurfaceData,x:number,z:number,offset:number,scale=1):P{
  return [x,s.height(x,z)+.019+scale*(.107-.013*offset/walkWidth),z]
}
function sideWalk(s:SurfaceData,z:number,d:number,scale=1):P{
  const x=east(z)
  return [x-d,s.height(x,z)+.019+scale*(.107-.013*d/walkWidth),z]
}
const half=2.527
function footways(s:SurfaceData,g:Site){
  const m=g.m
  type Cut=(d:number)=>P
  let last:Cut|undefined
  function next(cut:Cut){
    if(last){
      const widths=[0,.18,walkWidth]
      for(let j=0;j<2;j++){
        const l=widths[j],r=widths[j+1],a=last(l),b=cut(l),c=cut(r),d=last(r)
        g.floor(a,b,c,d,j===0?0xdad9cd:0xc8c8be)
        if(m){
          m.quad(lift(a,.002),lift(d,.002),mix(lift(d,.002),c,.016),mix(lift(a,.002),b,.016),0x999a92)
          const [u,v]=j===0?[a,b]:[c,d]
          m.quad(lift(u,-.44),lift(v,-.44),v,u,0xadaea4,84)
        }
      }
    }
    last=cut
  }
  for(const [a,b,n] of [[-707,-677.73,33],[-677.73,west,24],[west,gateEnd,10],[gateEnd,cx,48]]){
    for(let i=a===-707?0:1;i<=n;i++){
      const x=lerp(a,b,i/n),z=lerp(south(x),cz+rad,smooth((x-cx+1.7)/1.7))
      next(d=>{
        const ramp=smooth((x+707)/2.54)*(1-.648*smooth((2.789-Math.abs(x+605.44))/1.14))
        const p=kerb(s,x,z,d,ramp)
        p[2]-=d*stretch(x)
        return p
      })
    }
  }
  for(let j=1;j<=18;j++){
    const a=Math.PI*j/36
    {
      // Fill the corner right to the rounded kerb. The support and
      // visual facets share the same crossfall and exact boundary.
      const corner=(a:number,d:number):P=>{
        const r=lerp(rad,(rad+.138)/Math.max(Math.cos(a),Math.sin(a)),d)
        const x=cx+r*Math.sin(a),z=cz+r*Math.cos(a)
        return [x,s.height(x,z)+.007,z]
      }
      const u=a-Math.PI/36
      for(let i=0;i<5;i++){
        const l=i/5,r=l+.2
        g.floor(corner(u,l),corner(u,r),corner(a,r),corner(a,l),0xa1a19d,5)
      }
    }
    next(d=>{
      const x=cx+rad*Math.sin(a),z=cz+rad*Math.cos(a)
      const q=kerb(s,x,z,d,1-.648*smooth((2.789-Math.abs(x+605.44))/1.14))
      q[0]-=d*Math.sin(a);q[2]-=d*Math.cos(a)
      return q
    })
  }
  // The short terracotta warning strip is laid into the lowered curb.
  if(m){
    const marks=(angle:number,d:number):P=>{
      const a=angle*Math.PI/36,x=cx+rad*Math.sin(a),z=cz+rad*Math.cos(a)
      const top=kerb(s,x,z,d,1-.648*smooth((2.789-Math.abs(x+605.44))/1.14))
      return [x-d*Math.sin(a),top[1]+.009,z-d*Math.cos(a)]
    }
    for(let i=0;i<7;i++)for(let j=0;j<3;j++){
      const a=.536+i*.784,b=a+.748,u=.467+j*.353,v=u+.326
      m.quad(marks(a,u),marks(b,u),marks(b,v),marks(a,v),i%2?0xc49e8e:0xc09b8c,88)
    }
  }
  for(const [z0,z1,k] of [[cz,doorZ+half,21],[doorZ+half,doorZ-half,6],[doorZ-half,-484.51,14]]){
    for(let i=1;i<=k;i++){
      const z=lerp(z0,z1,i/k)
      next(d=>sideWalk(s,z,d,smooth((z+484.51)/2.55)))
    }
  }
}

// Slightly stained plaster, narrow raised piers and a continuous coping.
// The wall stops before the open service apron. Its two legs follow the
// unchanged bend, leaving a strip of soil beyond the edge of the path.
function gardenWall(s:SurfaceData,g:Site){
  const m=g.m
  const at=(x:number,h=0,d=0):P=>{
    const z=roadZ(x)-7.083*stretch(x)
    return [x,s.height(x,south(x))+h,z+d]
  }
  for(const [start,end,n] of [[-706.93,-677.73,8],[-677.73,-662.21,4]]){
    for(let i=0;i<n;i++){
      const a=lerp(start,end,i/n),b=lerp(start,end,(i+1)/n)
      const u=at(a,2.681),v=at(b,2.681)
      g.wall(at(a,-.578),at(b,-.578),v,u,i%3?0xd6d0bf:0xdad4c6,88)
      if(!m)continue
      m.beam(u,v,.245,.114,0xb2afa4)
      m.beam(at(a,1.19,.041),at(a+.227,1.19,.041),.227,3.112,0xc0bdaf)
      m.quad(at(a,-.336,.011),at(b,-.336,.011),at(b,.295,.011),at(a,.295,.011),0x9d8c77,88)
      for(let j=0;j<15;j++){
        const x=lerp(a+.259,b-.16,j/15),w=.079+.199*m.rand()
        const h=.271+.477*m.rand()**2
        m.quad(at(x,.016,.019),at(x+w,.016,.019),at(x+w*.73,h,.019),at(x,h*.78,.019),
          j%3===1?0xaca08a:0xb8ad99,88)
      }
      for(let j=0;j<22;j++){
        const x=lerp(a,b,m.rand()),z=roadZ(x)-(6.127+.634*m.rand())*stretch(x)
        m.plant([x,s.height(x,z)-.034,z],.147+m.rand()*.226,3)
      }
    }
  }
}

// On the south side the row of banyans stands in a planted strip. It
// stops at the opening in 02:38. Beyond it is a narrow brick pavement.
function southPath(s:SurfaceData,g:Site){
  const m=g.m
  function strip(start:number,end:number,d:number,w:number,brick:boolean){
    const n=Math.ceil((end-start)/.853)
    function at(i:number,v:number):P{
      const x=lerp(start,end,i/n),t=stretch(x),z=roadZ(x)
      const near=s.height(x,z+t*3.612)
      const h=!brick&&x> -685.4&&v>=0?Math.max(near,s.height(x,z+t*(d+v))):near
      const fade=smooth(Math.min(i,n-i)/2.6)
      return [x,h+.037+fade*(.079-.01*clamp(v/w)),z+t*(d+v)]
    }
    for(let i=0;i<n;i++){
      const a=at(i,0),b=at(i+1,0),c=at(i+1,w),d=at(i,w)
      g.floor(d,c,b,a,brick?0xb08072:0xc9c8be,brick?89:88)
      if(!brick){
        const x=at(i,-4.34),y=at(i+1,-4.34)
        g.floor(at(i,-4.161),at(i+1,-4.161),y,x,0xd5d5ca)
        m?.quad(x,y,lift(y,-.249),lift(x,-.249),0xa9aaa2,88)
      }
      if(!m)continue
      for(const [u,v] of [[a,b],[c,d]])m.quad(u,v,lift(v,-.392),lift(u,-.392),0xaba999,88)
      m.beam(lift(a,-.012),lift(b,-.012),.164,.046,0xd7d5c8)
      m.beam(lift(a,.002),lift(d,.002),.013,.009,brick?0x9c7267:0xadaca1)
    }
    if(m)for(const i of [0,n]){
      const a=at(i,0),b=at(i,w)
      m.quad(a,b,lift(b,-.286),lift(a,-.286),0xb7b6ad,88)
    }
  }
  strip(-703.48,-682.55,7.952,2.103,false)
  strip(-671.37,-603.27,3.612,2.278,true)
  if(!m)return
  for(let j=0;j<454;j++){
    const x=-703.38+20.66*m.rand(),z=roadZ(x)+(4.021+3.517*m.rand())*stretch(x)
    m.plant([x,s.height(x,z)-.023,z],.293+.203*m.rand(),j%4?3:4)
  }
  // White bars cross the stem of the T in 02:49–02:52. Paint only,
  // divided into short segments so that the lane keeps its original crown.
  const stripe=(x:number,z:number):P=>[x,s.height(x,z)+.01,z]
  for(let j=0;j<9;j++){
    const z=-441.62+.779*j
    for(let i=0;i<7;i++){
      const a=-606.337+.516*i,b=a+.516
      m.quad(stripe(a,z),stripe(a,z+.374),stripe(b,z+.374),stripe(b,z),0xe7e6de,105)
    }
  }
}

// Metal inset covers and worn yellow bars in 02:34–02:38. They are
// nearly flush, so the carriageway keeps its existing driving surface.
function laneMarks(s:SurfaceData,m:Lot){
  const e=1/Math.hypot(1,25.56/83.92),f=e*25.56/83.92
  // The eleven transverse lids in f0309 belong to hs2East. Measure
  // station from their midpoint on the road axis and offset to the right.
  const x=-696.379,z=roadZ(x),next=(-684.042-x)/e
  const p=(l:number,t:number,h:number):P=>{
    const px=x+e*l-f*t,pz=z+f*l+e*t
    return [px,s.height(px,pz)+h,pz]
  }
  function rect(u:number,v:number,a:number,b:number,c:number,h=.009){
    m.quad(p(u,a,h),p(u,b,h),p(v,b,h),p(v,a,h),c,105)
  }
  // f0313–0315. The nine longitudinal lids sit inside the gap
  // between the two halves of the last set of bars.
  for(let i=0;i<9;i++){
    const u=next+lerp(-.96,.96,i/9),v=next+lerp(-.96,.96,(i+1)/9)
    rect(u,v,1.367,2.468,0xd6d5c9)
    rect(u+.014,v-.014,1.405,2.43,0x807f77,.013)
  }
  // f0303, f0310 and f0315. The two lanes have staggered bars.
  const bar=(u:number,a:number,b:number)=>{
    const n=Math.ceil(b-a)
    for(let j=0;j<n;j++)rect(u-.0715,u+.0715,lerp(a,b,j/n),lerp(a,b,(j+1)/n),0xb3a476)
  }
  for(let i=0;i<3;i++){
    bar(-16.33+i*1.136,.2,3.26)
    bar(1.43+i*.92,-3.3,-.2)
    const u=next+1.4+i*1.07
    bar(u,.21,1.48)
    bar(u,2.38,3.37)
  }
  // f0309. Two round inspection covers and a slotted rain inlet
  // identify the approach to the transverse lids on the kerb side.
  for(const [u,t] of [[-2.4,2.525],[-1.29,3.31]]){
    const at=(i:number,r:number)=>p(u+r*Math.cos(i*Math.PI/10),t+r*Math.sin(i*Math.PI/10),.01)
    const centre=p(u,t,.01)
    for(let i=0;i<20;i++){
      const a=at(i,.209),b=at(i+1,.209)
      m.tri(centre,b,a,0x61625d,105)
      m.quad(a,b,at(i+1,.274),at(i,.274),0xc8c7bd,105)
    }
  }
  rect(-2.625,-2.05,3.25,3.555,0x87867f,.014)
  for(let i=0;i<3;i++)for(let j=0;j<8;j++){
    const u=-2.592+i*.182,t=3.267+j*.036
    rect(u,u+.15,t,t+.019,0x383a38,.018)
  }
  // Equipment box and braced arm on the existing pale pole.
  const bracket=(h:number,d=0):P=>[-671.19+lampShift[0],1.62235+lampShift[1]+h,-435.27+lampShift[2]+d]
  m.beam(bracket(3.378,.068),bracket(3.378,.345),.298,.547,0xe3e3da)
  m.pipe(bracket(3.906),bracket(3.906,-1.342),.036,cream,7)
  m.pipe(bracket(4.68),bracket(3.906,-.786),.018,steel,6)
  m.beam(bracket(3.781,-1.281),bracket(3.781,-1.024),.134,.122,0xadb4b1)
}

function serviceApron(s:SurfaceData,g:Site){
  const m=g.m
  // Railing foot and apron share the crossfall of the ramp. Anchoring
  // the rail to the sloping garden would put it below the curb.
  function at(t:number,v:number,h=0):P{
    const x=lerp(west,gateEnd,t),z=south(x),y=kerb(s,x,z,walkWidth)[1]
    return [x,y-.479*v+h,lerp(z-walkWidth,-450.99-.39*t,v)]
  }
  for(let i=0;i<10;i++){
    const l=i/10,r=l+.1
    for(let j=0;j<6;j++){
      const a=j/6,b=a+1/6
      g.floor(at(l,a),at(r,a),at(r,b),at(l,b),(i+j)%2?0xcdcbc1:0xcccac0)
      m?.beam(at(l,a),at(l,b),.015,.012,0xa5a59c)
      if(i===0||i===9){
        const u=i===0?l:r,p=at(u,a),q=at(u,b)
        g.wall(p,q,lift(q,-1.847),lift(p,-1.847),0xb2b3ab,88)
      }
    }
    const a=at(l,1),b=at(r,1)
    g.wall(lift(a,-1.93),lift(b,-1.93),lift(b,1.36),lift(a,1.36))
    m?.quad(a,b,lift(b,-1.93),lift(a,-1.93),0xb6b7af,88)
  }
  const x=.829
  const a=at(x-.027,.906),b=at(x+.027,.906)
  g.wall(a,b,lift(b,.799),lift(a,.799))
  if(!m)return
  const f=(t:number,h:number)=>at(t,1,h)
  m.beam(f(0,.062),f(1,.062),.191,.144,0xcdcec5)
  for(const h of [.167,1.338])m.pipe(f(0,h),f(1,h),.036,0xc1c3bc,7)
  for(let i=0;i<=48;i++){
    const t=i/48,post=i%8===0
    m.pipe(f(t,post?.034:.17),f(t,1.352),post?.04:.018,post?0x9fa49f:0xc7c9c1,6)
  }
  // Low utility cabinet just inside the rail, to the left of the hydrant.
  m.beam(at(x-.027,.934,.391),at(x+.027,.934,.391),.338,.795,0xc2b394)
  m.beam(at(x-.028,.934,.79),at(x+.028,.934,.79),.356,.032,0x968970)
}

// The finished treads, landing and contacts use the same dimensions.
const door:Face=(t,y,d=0)=>[-611.91-(doorZ+t+453.78)*1.17/31.32+d,y,doorZ+t]
function entrance(s:SurfaceData,g:Site){
  const m=g.m,depth=1.406,run=.334,toe=depth+5*run
  for(let i=0;i<6;i++){
    const l=lerp(-half,half,i/6),r=lerp(-half,half,(i+1)/6)
    const ramp=(t:number,f:number)=>mix(door(t,stairY,toe),sideWalk(s,doorZ+t,walkWidth),f)
    for(let j=0;j<6;j++){
      const a=j/6,b=(j+1)/6
      g.floor(ramp(l,a),ramp(r,a),ramp(r,b),ramp(l,b),j%2?0xc7c5b9:0xc2c1b7)
      if(m)m.beam(ramp(l,a),ramp(r,a),.018,.012,0x999890)
      for(const t of [l,r])if(Math.abs(t)===half&&m){
        const u=ramp(t,a),v=ramp(t,b)
        m.quad(u,v,lift(v,-.426),lift(u,-.426),0xa59d8f)
      }
    }
  }
  g.floor(door(-half,base),door(half,base),door(half,base,depth),door(-half,base,depth),0xcac8be)
  for(let i=0;i<5;i++){
    const x=depth+i*run,y=base-i*.15
    const a=door(-half,y,x),b=door(half,y,x),c=door(half,y,x+run),d=door(-half,y,x+run)
    g.floor(a,b,c,d,0xb5b4a9)
    m?.quad(lift(c,-.153),lift(d,-.153),d,c,0x98978e,88)
    m?.beam(c,d,.048,.024,0xd3d3ca)
  }
  for(const sign of [-1,1]){
    const t=sign*half
    const a=door(t,base),b=door(t,base,depth),c=door(t,stairY,toe)
    g.wall(lift(a,-1.38),lift(b,-1.38),b,a,stone,88)
    g.wall(lift(b,-1.38),lift(c,-.63),c,b,stone,88)
    if(m){
      m.beam(a,b,.177,.133,cream)
      m.beam(b,c,.177,.136,cream)
    }
  }
  if(!m)return
  panel(m,door,-2.414,2.414,base,base+3.46,.065,0x4b5655)
  for(let i=0;i<6;i++){
    const l=-2.322+i*.774
    panel(m,door,l,l+.726,base+.031,base+2.601,.083,glass[(i+3)%5],6)
    panel(m,door,l,l+.726,base+2.696,base+3.261,.083,0x485d63,6)
    panel(m,door,l-.039,l+.017,base,base+3.301,.142,sash)
  }
  for(const y of [.11,2.643,3.327])fin(m,door,-2.372,2.372,base+y-.04,base+y+.04,.139,.074,sash)
  for(const t of [-.116,.116])m.pipe(door(t,base+.761,.229),door(t,base+1.754,.229),.027,cream)
  // Suspended grey-green glass awning with slim projecting steel rails.
  const canopy=(t:number,d:number):P=>door(t,base+3.952-.039*d,d*.828)
  for(let j=0;j<10;j++){
    const a=-3.51+j*.702,b=a+.702
    for(let i=0;i<4;i++){
      const h=.028+i*.79,k=h+.79
      m.quad(canopy(a,h),canopy(b,h),canopy(b,k),canopy(a,k),0x95a6a3,6)
    }
    for(const t of j?[b]:[a,b]){
      m.beam(canopy(t,.018),canopy(t,3.313),.076,.147,0x414a4a)
      if(j%3===1&&t===b)m.pipe(door(t,base+5.82,.123),canopy(t,2.916),.022,steel)
    }
  }
  for(const d of [.042,.817,1.612,2.408,3.196])m.beam(canopy(-3.56,d),canopy(3.56,d),.066,.081,0x58605e)
  panel(m,door,-4.235,-2.924,base+.976,base+1.96,.084,steel)
  panel(m,door,-4.173,-2.986,base+1.033,base+1.895,.111,0xe3e0d0)
}

// The pale, upright name stone on the inside of the corner is angled
// toward traffic approaching from the south. Its outline follows 02:51.5.
function planting(s:SurfaceData,g:Site,write?:Write){
  const m=g.m,x=-603.01,z=-453.286,ground=s.height(x,z)
  const at:Face=(u,y,d=0)=>[x+.874*u+.486*d,ground+y*.939,z-.486*u+.874*d]
  const outline:XZ[]=[[-.718,-.223],[-.79,.562],[-.655,1.57],[-.349,1.964],
    [-.166,2.041],[.311,1.969],[.607,1.73],[.724,.632],[.678,-.223]]
  for(let i=0;i<outline.length;i++){
    const [a,b]=outline[i],[c,d]=outline[(i+1)%outline.length]
    const l=at(a,b,.228),r=at(c,d,.228),p=at(a*.93,b-.036,-.224),q=at(c*.93,d-.036,-.224)
    g.wall(l,r,q,p,0xba947b,88)
    if(m){
      const u=at(a*.818,b*.933+.052,.32),v=at(c*.818,d*.933+.052,.32)
      m.quad(l,r,v,u,i%2?0xc9a487:0xc8a48e,88)
      m.tri(u,v,at(0,.86,.32),0xd7bba4,88)
      m.tri(p,q,at(0,.86,-.224),0xc5a181,88)
    }
  }
  g.wall(at(-.683,-.301,.28),at(.683,-.301,.28),at(.683,1.721,.28),at(-.683,1.721,.28))
  g.wall(at(-.683,-.301,-.21),at(.683,-.301,-.21),at(.683,1.721,-.21),at(-.683,1.721,-.21))
  if(m)write?.(m,'音乐楼',(u,v)=>at(.421*u,1.752-.466*v,.329),0x9b4135,true)
  // The decorative palms behind the rail also have trunk contacts.
  for(const [x,z] of [...palms,...wallTrees]){
    const y=s.height(x,z)-.078
    const stem=(j:number):P=>[x+.106*Math.cos(j*Math.PI/3),y,z+.106*Math.sin(j*Math.PI/3)]
    for(let j=0;j<6;j++){
      const a=stem(j),b=stem(j+1)
      g.wall(a,b,lift(b,5.47),lift(a,5.47))
    }
  }
  // The low retaining edge follows the east hedge, stopping short of
  // the foot of the steps and clear of the palm trunks.
  const rim=(t:number,h:number):P=>{
    const x=-608.869-.373*t,z=lerp(doorZ+half+.309,-454.112,t)
    return [x,s.height(x,z)+h,z]
  }
  for(let i=0;i<12;i++){
    const a=i/12,b=(i+1)/12
    g.wall(rim(a,-.132),rim(b,-.132),rim(b,.319),rim(a,.319),stone,88)
    m?.beam(rim(a,.306),rim(b,.306),.164,.063,cream)
  }
  if(!m)return
  // Low hedges run between the trees, interrupted at the east walk.
  const hedge=(x:number,z:number,w:number,d:number,n:number,scale=1)=>{
    for(let i=0;i<n;i++){
      const a=x+w*m.rand(),b=z+d*m.rand()
      m.plant([a,s.height(a,b)-.014,b],scale*(.339+.5*m.rand()),i%4?3:4)
    }
  }
  for(let i=0;i<6;i++){
    hedge(-647.9+5.77*i,-450.833-.282*i,4.16,.955,32,.733)
    hedge(-648.8+5.77*i,-448.311+.139*i,5.24,1.07,43,.313)
  }
  for(const [x,z] of [[-648.47,-450.28],[-640.03,-450.67],[-624.45,-451.63],[-614.42,-451.77],[-612.89,-449.69]])
    hedge(x,z,1.021,.992,15,1.158)
  hedge(-610.01,doorZ+half+.534,.823,3.793,86,1.276)
  hedge(-610.01,-469.691,.788,4.994,66,1.187)
  hedge(-609.287,-480.13,.782,6.93,48,1.433)
  for(const [x,z,r] of [[-648.612,-447.084,.477],[-644.345,-447.665,.421],[-614.488,-448.766,.616],
    [-610.014,-454.615,.48],[-607.985,-455.373,.435],[-606.279,-455.467,.482]]){
    const y=s.height(x,z)
    hedge(x-.328,z-.327,.684,.667,12,.931)
    for(let i=0;i<66;i++){
      const a=i*2.4,b=m.rand(),d=r*Math.sqrt(1-b*b),u=x+d*Math.cos(a),v=z+d*Math.sin(a)
      const h=y+r*(.629+b*1.134),color=[0x774144,0x592f3b,0x6a3e44,0x7e4443][i%4]
      m.tri([u-.126,h-.115,v-.076],[u+.081,h+.081,v],[u+.082,h-.092,v+.106],color)
      m.tri([u-.106,h-.108,v+.089],[u,h+.079,v-.074],[u+.108,h-.088,v-.104],color)
    }
  }
  const hydrant:P=[-645.45,s.height(-645.45,-447.295),-447.295]
  m.pipe(hydrant,lift(hydrant,.725),.097,0xa33d35,9,true)
  m.pipe(lift(hydrant,.613),lift(hydrant,.677),.116,0xd9b7a5)
  m.pipe([hydrant[0]-.183,hydrant[1]+.485,hydrant[2]],[hydrant[0]+.184,hydrant[1]+.485,hydrant[2]],.073,0x8b3931,9,true)
  // Blue valve and elbow just off the footway, visible in 02:45–02:46.
  const tap=(t:number,h:number):P=>[-623.71+t,s.height(-623.71,-445.719)+h,-445.719]
  m.pipe(tap(-.371,.235),tap(.371,.235),.069,0x377481,7,true)
  for(const t of [-.366,.366]){
    m.pipe(tap(t,-.08),tap(t,.232),.063,0x33677b,7)
    m.pipe(tap(t*.61,.235),tap(t*.823,.235),.095,0x48859e,7,true)
  }
  m.pipe(tap(.025,.226),tap(.025,.416),.061,0x417b95,7,true)
  m.pipe(tap(.025,.41),tap(.025,.445),.112,0x39697b,7,true)
}

export function build(s:SurfaceData,lot:Lots,place?:Place,write?:Write){
  const m=lot([-651,4,-464],'华山 · 音乐楼弧角、琴房和临街花园')
  if(m)m.finishKind=105
  const g=lotData(m,place)
  facade(g)
  footways(s,g)
  gardenWall(s,g)
  southPath(s,g)
  if(m)laneMarks(s,m)
  serviceApron(s,g)
  entrance(s,g)
  planting(s,g,write)
  g.end()
}
