// SPDX-License-Identifier: MIT
// 紫薇西路西段，实拍 00:45–01:43。沿 871350035.0 的里程 s 向东，t 向南。
// 两条院路沿用 918104241.0 / 921932523.0。高台和低墙标高由路缘、
// 层间和实拍车辆相对高度估算。保留宿舍 17/18 入口以及 47、48 栋原层高。
import type {ContactPage,SurfaceData} from './surface'
import type {Point as P,WestGrade} from './xiyuanWest'
import type * as T from 'three'
import type {Lot} from '../view/xiyuanWest'
import type {Place} from './huashanGate'
import type {lakeParking} from './huashanParking'
import {onRoad} from './huashanAvenue'
import {clinicKerb} from './hs2StreetGrade'
import {pavingFaces} from './hs2Paving'

type Address=(pivot:P,label:string)=>Lot|undefined
type Write=(m:Lot,text:string,at:(u:number,v:number)=>P,ink:number,vertical?:boolean)=>void
type Face=(u:number,h:number,d?:number)=>P
type Road=ReturnType<typeof onRoad>
const mix=(a:number,b:number,k:number)=>a+(b-a)*k
const limit=(x:number)=>Math.min(1,Math.max(0,x))
const ease=(x:number)=>{const t=limit(x);return t*t*(3-2*t)}
const lift=([x,y,z]:P,h:number):P=>[x,y+h,z]
const blend=(a:P,b:P,k:number):P=>[mix(a[0],b[0],k),mix(a[1],b[1],k),mix(a[2],b[2],k)]
const wallFrame=(x:number,z:number,dx:number,dz:number):Face=>{
  const l=Math.hypot(dx,dz),a=dx/l,b=dz/l
  return (u,h,d=0)=>[x+u*a-d*b,h,z+u*b+d*a]
}
const oldClinic=wallFrame(-1105.07,-586.753,46.387,-9.636)
// The main door plane is recessed from the old district shell. Keep
// the service wing fixed, and locate the two signs independently.
const setback=10.72
const clinic:Face=(u,y,d=0)=>oldClinic(u,y,d-setback)
const [cx,,cz]=oldClinic(0,0,0)
const [sx,,sz]=clinic(0,0,0)
const shiftX=sx-cx,shiftZ=sz-cz
function frontWeight(x:number,z:number){
  if(x< -1110.5||x> -1056.2||z< -607.95||z> -582.4)return 0
  const a=x-cx,b=z-cz
  const u=a*.979097-b*.203384,d=a*.203384+b*.979097
  if(u< -.55||u>47.97||d>2.78)return 0
  if(d>=-.83)return 1
  // The west window returns end against the fixed back corner.
  return u<.56?limit((20.36+d)/19.53):0
}
// f0124–0139. The green display, canopy, upper glazing and sign are a
// single portal on the west half of the long sand-coloured street wall.
const portalShift=10.21
const portal:Face=(u,y,d)=>clinic(u-portalShift,y,d)
const annex=wallFrame(-1057.894,-592.645,20.992,-4.364)
// 47, f0143–0150 and f0160–0169. The window wall runs back towards
// the garage. Its brick return ends before the two recessed glass faces.
// Use the same survey axes for the imported shell, treads and contacts.
const vetFrame=wallFrame(-992.051,-571.658,-52.88,9.103)
const vetLength=Math.hypot(52.88,9.103)
const vet:Face=(u,h,d=0)=>{
  const w=limit((d+17.55)/9.55)
  const front=u-2.185-3.57*limit((u-49.83)/3.83)-.857*limit((u-53.66)/.99)
  return vetFrame(mix(u,front,w),h,d-w*(1.46+.0665*(front+2.185)))
}
function vetPoint(x:number,y:number,z:number){
  const a=x+992.051,b=z+571.658
  const u=(-52.88*a+9.103*b)/vetLength,d=(-9.103*a-52.88*b)/vetLength
  if(u< -3.32||u>54.76||d>3.32||d<=-17.55)return
  return vet(u,y,d)
}
const stair=wallFrame(-955.515,-568.513,1.372,7.885)
const eastVet=wallFrame(-985.469,-533.928,-15.54,-89.3)
const gallery=wallFrame(-921.754,-566.165,-32.389,5.537)
const science=wallFrame(-911.83,-585.44,-36.06,6.17)
const endWall=wallFrame(-953.999,-575.944,1.198,6.966)
const pad=10.56

// Fit along the existing eastbound kerb. These anchors are on the
// installed road, spaced at 8 m intervals from station 144 to 216.
// The gauge is only used to recess the bank below the parking surface.
const apronFit=Array.from({length:10},(_,i)=>clinicKerb(144+i*8))
function apron(t:number,kerb:number){
  const island=limit((t-3.6)/2.8)
  return kerb+.068+island*Math.min(.314,(10.81-kerb)*.175)+Math.max(0,t-6.4)*.046
}

// Infill under the animal hospital, recessed from the 5.6 m front wall.
// The terrain grid is on 2 m centres. Keep a complete grid cell between
// the edit and the sidewalk. The exact crest and ramp still use the decks.
export function grade(x:number,z:number,old:number){
  if(x> -967&&x< -941.5&&z< -597&&z> -619){
    // Keep the street edge at its surveyed elevation, cut only the
    // abutment underneath the high sidewalk and the lower entrance.
    const d=(x+979.77)*-.15132-(z+588.74)*.98849
    const back=ease((z+619)/3.5),front=ease((d-6.31)/2.52)
    const edge=ease((x+967)/3.14)*(1-ease((x+943.56)/2.035))
    const height=landingY-.146-.31*ease((-z-606)/6)
    return mix(old,Math.min(old,height),edge*front*back)
  }
  if(x> -1056&&x< -982&&z> -581&&z< -557){
    // Cut into the old 25% crossfall behind the verge. The 47 entrance
    // remains on the original high side, behind a low retaining wall.
    const dx=x+1055.76,dz=z+578.75
    const u=144.08+dx*.99147-dz*.13034,t=dx*.13034+dz*.99147
    if(u>=148&&u<214&&t>7&&t<21.6){
      const i=Math.floor((u-144)/8),f=(u-144)/8-i
      const kerb=mix(apronFit[i],apronFit[i+1],f)
      const foot=17.48-.04*(u-153)
      const blend=ease((u-148)/5)*(1-ease((u-207)/7))*(1-ease((t-foot-1.34)/2.41))
      return mix(old,Math.min(old,apron(t,kerb)-.13),blend)
    }
  }
  if(x< -1128||x> -1028||z< -611||z> -574)return old
  const dx=x+1055.76,dz=z+578.75
  const east=dx-.148*dz>0
  const ux=east?.99147:.98669,uz=east?-.13034:-.16262
  const u=144.08+dx*ux+dz*uz,d=dx*uz-dz*ux
  if(d<7.72||d>33.12||u<77||u>172)return old
  const side=ease((u-77)/20)*(1-ease((u-164)/8))
  const deeper=ease((u-95.52)/1.5)*(1-ease((u-143.7)/2.35))
  const back=1-ease((d-17.4-11.21*deeper)/4.5)
  const slope=mix(.51,.213,ease((u-97)/32))
  const ceiling=pad-.165-Math.max(0,11.88-d)*slope
  return mix(old,Math.max(old,ceiling),side*back)
}

// WSP 875393848 is the generic four-storey shell. The street view shows the
// lower sand-coloured block with a parapet, plant above and no upper red wing.
// The raw sill and entrance are left in place. Both roof buffers, the eaves
// and the wall contact share the same remapping. No change to the survey.
const hospital=(x:number,z:number)=>x>=-1116&&x<=-1036&&z>=-631.8&&z<=-585.8
const roofY=(y:number)=>y<=10.86?y:y<22.06?10.86+(y-10.86)*.316:14.3992+(y-22.06)*.52
// North of the kerb (01:27–01:39) the survey has a pitched shed on the
// level of the street. Its near corner leaves just 0.30 m for a 4.78 m
// walk. Keep its east–west ridge, door and porch together on the lower
// shelf. Dimensions and headroom are inferred from the railing in shot.
const retreat=7.1,landingY=2.94
// The map reads an outline separate from the mesh. Adjust this one
// unassigned survey parcel, preserving every plot and contact key.
export function parcel(p:number[],row:{key:string;base:number;shape:number[][][][];floorsHint?:string}){
  if(row.key==='875393848'){
    for(const poly of row.shape)for(const ring of poly)for(const v of ring){
      const weight=frontWeight(v[0],v[1])
      v[0]+=weight*shiftX
      v[1]+=weight*shiftZ
    }
    return
  }
  if(row.key!=='45b2af78-9ace-4946-b5af-07f898801d71'||Math.abs(p[2]+603.208)>.001)return
  row.base=p[1]=landingY
  p[2]-=retreat
  for(const poly of row.shape)for(const ring of poly)for(const vertex of ring)vertex[1]-=retreat
  row.floorsHint='1'
}
const shed=(x:number,z:number)=>x>=-963.15&&x<=-944.05&&z> -609&&
  (z< -595.65||x>=-956.88&&x<=-950.31&&z< -595.08)
const shedHeight=(y:number)=>y<=6?landingY+(y-6)*.58:
  y<=9.6?landingY+(y-6)*.589:
  y<=13.95?5.0604+(y-9.6)*.249:
  6.14355+(y-13.95)*.458
// The three factory shells behind the gable follow their original
// footprints. Leave the low door cuts and all ground openings in place.
const sheds=[
  [[-972.91,-615.02],[-1002.51,-644.56],[-995.41,-651.67],[-965.81,-622.13]],
  [[-958.22,-644.18],[-936.13,-617.04],[-939.42,-614.36],[-948.79,-625.88],[-960.3,-616.5],[-973.02,-632.13]],
  [[-995.28,-611.16],[-1001.63,-611.42],[-1002.01,-601.88],[-1006.25,-602.06],[-1004.92,-634.91],[-994.32,-634.48]]
]
function lowBlock(x:number,z:number){
  if(x< -1007.1||x> -935.26||z< -652.51||z> -601.08)return -1
  for(let j=0;j<sheds.length;j++){
    const ring=sheds[j]
    let inside=false
    for(let i=0;i<ring.length;i++){
      const [a,b]=ring[i],[c,d]=ring[(i+1)%ring.length]
      if((b>z)!==(d>z)&&x<a+(z-b)*(c-a)/(d-b))inside=!inside
      const u=c-a,v=d-b,t=limit(((x-a)*u+(z-b)*v)/(u*u+v*v))
      if((x-a-u*t)**2+(z-b-v*t)**2<.77**2)return j
    }
    if(inside)return j
  }
  return -1
}
function blockHeight(i:number,y:number){
  const sill=i===2?6.53:4.16
  return y<=sill?y:sill+(y-sill)*(i===2?.231:i===1?.179:.183)
}
// f0130–0132. The second post stands in front of the right banyan.
// Move the entire socket including its eight collision faces.
const socket='surface.wall-urban_near.-34.-19'
const shift=[-1.145,.463,9.085]
function clinicPost(x:number,z:number){
  return Math.abs(x+1078.935)<.36&&z> -579.44&&z< -578.19
}
// The 47 garage sightline (f0145–0150) runs through the old lamp.
// Keep its base, arm and contacts together in the next tree gap.
const garageShift=[7.974,-.068,-1.197]
function garagePost(x:number,y:number,z:number){
  return y>9.44&&y<15.71&&z> -574.04&&z< -573.55&&x> -1053.03&&x< -1051.76
}
// f0096–0098 fixes the lamp beyond the reader. The two other stock
// sockets sit in the 5.14 m service drive visible in f0107–0112.
// Use the free footway at the two returns, outside both turning arcs.
const driveSockets=[
  [ -1160.62+1164.758,.424,-566.29+564.609],
  [ -1143.152+1136.227,-.066,-568.483+569.803],
  [ -1126.364+1136.387,1.13,-571.432+572.155],
  // f0116–0121. The paired sign clamps and the foot locate the
  // hospital lamp beyond the service drive, against the upper bank.
  [ -1106.152+1107.552,.158,-575.913+574.59]
]
function drivePost(x:number,z:number){
  if(x> -1164.93&&x< -1164.38&&z> -564.78&&z< -563.51)return driveSockets[0]
  if(x> -1136.4&&x< -1135.85&&z> -569.97&&z< -568.71)return driveSockets[1]
  if(x> -1136.55&&x< -1135.29&&z> -572.54&&z< -571.99)return driveSockets[2]
  if(x> -1107.69&&x< -1107.22&&z> -574.71&&z< -573.51)return driveSockets[3]
}
// f0181–0186 see across the entire court entrance. The archived lamp
// stands in the opening, between the moving camera and the blue notice.
// Retire just this socket from both contact and fragment geometry.
function courtSocket(x:number,y:number,z:number){
  return x> -982.43&&x< -981.20&&z> -584.29&&z< -583.82&&y>7.32&&y<13.55
}
export function contact(row:ContactPage,p:Float32Array){
  if(row.key==='surface.wall-urban_near.-31.-19'){
    for(let i=0;i<p.length;i+=3)if(courtSocket(p[i],p[i+1],p[i+2]))p[i+1]-=7.2
    return
  }
  if(row.kind==='architecture-entry-1-8503653'||row.kind==='hsreal-roof-8503653'||row.kind==='hsreal-rim-8503653'||
    (row.kind==='wall-ground'||row.kind==='wall-walls')&&row.x>=-1056&&row.x<=-992&&row.z>=-576&&row.z<=-512){
    for(let i=0;i<p.length;i+=3){
      const q=vetPoint(p[i],p[i+1],p[i+2])
      if(q){p[i]=q[0];p[i+2]=q[2]}
    }
  }
  if(row.key==='surface.wall-urban_near.-37.-18'||row.key==='surface.wall-urban_near.-36.-18'||
    row.key==='surface.wall-urban_near.-35.-18'){
    for(let i=0;i<p.length;i+=3){
      const move=drivePost(p[i],p[i+2])
      if(move)for(let a=0;a<3;a++)p[i+a]+=move[a]
    }
    return
  }
  if(row.key==='surface.wall-urban_near.-33.-18'){
    for(let i=0;i<p.length;i+=3){
      if(!garagePost(p[i],p[i+1],p[i+2]))continue
      for(let a=0;a<3;a++)p[i+a]+=garageShift[a]
    }
    return
  }
  if(row.key===socket){
    for(let i=0;i<p.length;i+=3){
      if(!clinicPost(p[i],p[i+2])||p[i+1]<8.60||p[i+1]>14.62)continue
      for(let a=0;a<3;a++)p[i+a]+=shift[a]
    }
    return
  }
  if(row.x>=-1024&&row.x<=-928&&row.z>=-672&&row.z<=-608){
    const kind=row.kind
    if(kind==='wall-walls'||kind==='wall-ground'||kind.startsWith('architecture-edge-')||kind.startsWith('architecture-roof-')){
      for(let i=0;i<p.length;i+=3){
        const x=p[i],y=p[i+1],z=p[i+2]
        if(shed(x,z)){
          p[i+1]=shedHeight(y)
          p[i+2]-=retreat
        }else if(y>4.16){
          const group=lowBlock(x,z)
          if(group>=0)p[i+1]=blockHeight(group,y)
        }
      }
    }
  }
  const roof=row.kind==='architecture-edge-875393848'||row.kind==='architecture-roof-875393848'
  if(!roof&&row.kind!=='wall-ground'&&row.kind!=='wall-walls'&&!row.kind.includes('875393848'))return
  for(let i=0;i<p.length;i+=3){
    if(roof||Math.abs(p[i+1]-22.06)<.008&&hospital(p[i],p[i+2]))p[i+1]=roofY(p[i+1])
    const weight=frontWeight(p[i],p[i+2])
    if(weight){
      p[i]+=shiftX*weight
      p[i+2]+=shiftZ*weight
    }
  }
}
export function drape(s:SurfaceData,p:Int16Array,ink:Uint8Array,ox:number,oy:number,oz:number,q:number,band:number){
  const span=q*32768
  if(band&&Math.abs(ox+981.81)<span+.64&&Math.abs(oz+584.05)<span+.24){
    for(let i=0,j=0;i<p.length;i+=3,j+=4){
      if(!courtSocket(ox+p[i]*q,oy+p[i+1]*q,oz+p[i+2]*q))continue
      const rgb=ink[j]<<16|ink[j+1]<<8|ink[j+2]
      if(rgb!==0x565e5f&&rgb!==0x868982&&rgb!==0xa9afad&&rgb!==0xf3f1e8&&rgb!==0xb8bbb2)continue
      p[i+1]-=Math.round(7.2/q)
    }
  }
  if(band<=2&&ox+span> -1048&&ox-span< -985&&oz+span> -576&&oz-span< -541){
    for(let i=0,j=0;i<p.length;i+=3,j+=4){
      const y=oy+p[i+1]*q,kind=ink[j+3]
      if(y<9.86||kind!==0&&kind!==2&&kind!==6&&kind!==11)continue
      // The yard pavers share material 0 with the shell. Their edges
      // join the fixed survey ground, including below the garage deck.
      if(kind===0&&ink[j]===0xae&&ink[j+1]===0xaa&&ink[j+2]===0x99)continue
      const v=vetPoint(ox+p[i]*q,y,oz+p[i+2]*q)
      if(!v)continue
      const a=Math.round((v[0]-ox)/q),b=Math.round((v[2]-oz)/q)
      if(Math.abs(a)<32768&&Math.abs(b)<32768){p[i]=a;p[i+2]=b}
    }
  }
  if(band&&(Math.abs(ox+1150)<span+15&&Math.abs(oz+568)<span+5||
    Math.abs(ox+1107.5)<span+.3&&Math.abs(oz+574.1)<span+.65)){
    for(let i=0,j=0;i<p.length;i+=3,j+=4){
      const move=drivePost(ox+p[i]*q,oz+p[i+2]*q)
      if(!move)continue
      const rgb=ink[j]<<16|ink[j+1]<<8|ink[j+2]
      if(rgb!==0x565e5f&&rgb!==0x868982&&rgb!==0xa9afad&&rgb!==0xf3f1e8)continue
      for(let a=0;a<3;a++)p[i+a]+=Math.round(move[a]/q)
    }
  }
  if(band&&Math.abs(ox+1052.4)<span+.7&&Math.abs(oz+573.8)<span+.3){
    for(let i=0,j=0;i<p.length;i+=3,j+=4){
      if(!garagePost(ox+p[i]*q,oy+p[i+1]*q,oz+p[i+2]*q))continue
      const rgb=ink[j]<<16|ink[j+1]<<8|ink[j+2]
      if(rgb!==0x565e5f&&rgb!==0x868982&&rgb!==0xa9afad&&rgb!==0xf3f1e8)continue
      for(let a=0;a<3;a++)p[i+a]+=Math.round(garageShift[a]/q)
    }
  }
  if(band&&Math.abs(ox+1079)<span+.4&&Math.abs(oz+579)<span+1.1){
    for(let i=0,j=0;i<p.length;i+=3,j+=4){
      const rgb=ink[j]<<16|ink[j+1]<<8|ink[j+2]
      if(rgb!==0x565e5f&&rgb!==0x868982&&rgb!==0xa9afad&&rgb!==0xf3f1e8)continue
      if(!clinicPost(ox+p[i]*q,oz+p[i+2]*q))continue
      for(let a=0;a<3;a++)p[i+a]+=Math.round(shift[a]/q)
      if(rgb===0x565e5f){ink[j]=191;ink[j+1]=192;ink[j+2]=184}
    }
  }
  if(band<=1&&ox+span> -1173&&ox-span< -909&&oz+span> -610&&oz-span< -550){
    const r=onRoad(s,'871350035.0')
    for(let i=0,j=0;i<p.length;i+=3,j+=4){
      const x=ox+p[i]*q,z=oz+p[i+2]*q
      if(x< -1173||x> -909||z< -610||z> -550)continue
      const rgb=ink[j]<<16|ink[j+1]<<8|ink[j+2],kind=ink[j+3]
      if(kind!==4&&kind!==5&&rgb!==0x565e5f&&rgb!==0xe2dfa9&&rgb!==0xb5ad99)continue
      const {s:u,t}=r.project(x,z)
      if(u<28||u>290||Math.abs(t)>10&&!(u>=209&&u<217&&t<26&&t>0))continue
      // d10c1969a58ff284/13. The old footway drifts 0.21 m into
      // the lane beside the lower yard. Both finishes use these ten
      // common corners. Fit them together to the existing kerb toe.
      if(!band&&(kind===5||rgb===0xb5ad99)&&u>245&&u<287&&t< -3.38&&t> -3.59){
        const [a,h,b]=r.at(u,-3.6)
        const X=Math.round((a-ox)/q),Y=Math.round((h-.003-oy)/q),Z=Math.round((b-oz)/q)
        if(Math.max(Math.abs(X),Math.abs(Y),Math.abs(Z))<32768){
          p[i]=X;p[i+1]=Y;p[i+2]=Z
        }
      }
      // The old grass underlay reaches up through the inside of the
      // raised walk. Recess only the survey lawn inside the fill.
      const shoulder=t< -4.37&&t> -8.9&&u<172.5
      const court=u>=209.37&&u<216.15&&t>9&&t<26
      if(kind===4&&(shoulder||court)){
        const below=p[i+1]-Math.round((court?.38:.31)/q)
        if(below>=-32768)p[i+1]=below
      }
      if(!kind&&rgb===0xe2dfa9&&Math.abs(t)<.165){
        const h=Math.round((s.height(x,z)-.09-oy)/q)
        if(h>=-32768&&h<32768)p[i+1]=h
      }
      if(!kind&&rgb===0x565e5f&&Math.abs(t)>3.36&&Math.abs(t)<5.7){
        ink[j]=184;ink[j+1]=187;ink[j+2]=178
      }
    }
    pavingFaces(p,ink,ox,oz,q,(x,z,source)=>{
      if(source!=='asphalt'||x< -1173||x> -909||z< -610||z> -550)return
      const {s:u,t}=r.project(x,z)
      if(u<28||u>290||Math.abs(t)>=3.83)return
      const fade=ease((u-28)/16)*(1-.068*ease((u-270)/18))
      const stone=Math.round(mix(89,163,fade)+3*Math.sin(x*.5+z*.36))
      return [stone+Math.round(mix(-2,3,fade)),stone+1,stone+Math.round(mix(1,-3,fade)),5]
    })
  }
  if(ox+span>=-1008&&ox-span<=-934&&oz+span>=-654&&oz-span<=-595&&band<=2){
    for(let i=0,j=0;i<p.length;i+=3,j+=4){
      const x=ox+p[i]*q,z=oz+p[i+2]*q,kind=ink[j+3]
      if(x< -1007.1||x> -935.26||z< -652.51||z> -595.08||kind===4||kind===5||kind===30)continue
      const rgb=ink[j]<<16|ink[j+1]<<8|ink[j+2]
      if(rgb===0x565e5f||rgb===0xa9afad||rgb===0x868982||rgb===0xf3f1e8)continue
      const y=oy+p[i+1]*q
      if(shed(x,z)){
        // The shared terrain pass regrades the old paving once.
        if(rgb===0xaeaa99||rgb===0xb5ad99)continue
        p[i+1]=Math.round((shedHeight(y)-oy)/q)
        p[i+2]-=Math.round(retreat/q)
        if(rgb===0x245243||rgb===0x953d2d){
          ink[j]=232;ink[j+1]=232;ink[j+2]=221
        }
      }else if(y>4.16){
        const group=lowBlock(x,z)
        if(group<0)continue
        const h=Math.round((blockHeight(group,y)-oy)/q)
        if(h>=-32768&&h<32768)p[i+1]=h
        // The return shows low shadowed openings below the eaves.
        if(group!==2&&y<12.02&&(kind===6||rgb===0xb1bab7||rgb===0xdfd2be||rgb===0xe2ddd0||rgb===0xb05941)){
          ink[j]=kind===6?60:95;ink[j+1]=kind===6?66:91;ink[j+2]=kind===6?64:82
        }
        if(y>11.94&&(rgb===0xd8ceba||rgb===0xb05941)){
          ink[j]=group===1?159:199;ink[j+1]=group===1?86:197;ink[j+2]=group===1?75:188
        }
      }
    }
  }
  if(ox+span< -1116||ox-span> -1036||oz+span< -632||oz-span> -582||band>2)return
  for(let i=0,j=0;i<p.length;i+=3,j+=4){
    const x=ox+p[i]*q,z=oz+p[i+2]*q
    const y=oy+p[i+1]*q,rgb=ink[j]<<16|ink[j+1]<<8|ink[j+2],kind=ink[j+3]
    if(kind===0||kind===2||kind===6||kind===11){
      const weight=frontWeight(x,z)
      if(weight&&rgb!==0x565e5f&&rgb!==0xb5ad99){
        const a=p[i]+Math.round(weight*shiftX/q),b=p[i+2]+Math.round(weight*shiftZ/q)
        if(Math.abs(a)<32768&&Math.abs(b)<32768){
          p[i]=a
          p[i+2]=b
        }
      }
    }
    if(!hospital(x,z))continue
    if(kind===11&&rgb===0xb05941){
      ink[j]=205;ink[j+1]=182;ink[j+2]=150;ink[j+3]=106
    }
    if(y<=10.86||kind===30||rgb===0x565e5f||rgb===0xa9afad&&y<14)continue
    const h=Math.round((roofY(y)-oy)/q)
    if(h>=-32768&&h<32768)p[i+1]=h
  }
}

// Retain the survey tree identities. Move the old blossom trees off the
// driveways and align the two visible banyans with their concrete seats.
const replanted=[
  // Keep the existing tree line in front of the more distant buildings.
  [-1002.9,-652,-1002.9,-652,7.84,17.82,1],
  [-988.3,-667,-988.3,-667,6.02,14.72,0],
  [-985.9,-655.5,-985.9,-655.5,8.82,18.93,0],
  [-977.4,-657.3,-977.4,-657.3,8.13,18.12,1],
  [-968.9,-659.1,-968.9,-659.1,8.56,17.88,0],
  [-963.84,-658.04,-963.84,-658.04,7.68,17.61,1],
  [-971.5,-597,-971.5,-597,6.138,13.25,1,.034],
  [-955.74,-649.45,-955.74,-649.45,6.79,15.87,2],
  [-950.11,-642.21,-950.11,-642.21,6.86,15.47,0],
  [-945.3,-636.2,-945.3,-636.2,6.21,14.83,2],
  [-939.2,-630,-939.2,-630,5.03,13.12,0],
  [-930.2,-549.8,-930.2,-549.8,2.69,6.84,2],
  [-937.3,-551.2,-937.3,-551.2,2.96,7.11,2],
  [-970.06,-607.55,-959.319,-597.155,6.15,14.78,1,.231],
  [-965.26,-613.45,-950.352,-598.528,6.33,15.19,1,.282],
  // Small trees stand on the wedge, not in the 47–48 approach lanes.
  [-971.3,-572.6,-970.406,-573.431,1.03,2.14,2,.499],
  [-962.2,-566.5,-964.592,-582.616,.79,1.91,0,.374],
  [-970,-564,-987.659,-560.37,.73,1.44,1],
  [-965.1,-558.1,-986.705,-555.392,.79,1.42,0],
  [-957.67,-559.04,-985.668,-549.769,.76,1.42,0],
  [-982.9,-570.8,-982.851,-576.837,.94,2.04,2,.22],
  [-981.5,-562.2,-984.636,-544.105,.88,1.69,0],
  [-982.2,-555,-981.836,-544.029,.93,1.68,2,.38],
  [-960.73,-576.99,-973.1,-578.329,.73,1.51,2,.243],
  [-971.6,-545.1,-971.6,-545.1,1.41,2.74,0,.405],
  [-954.4,-548.1,-954.4,-548.1,1.05,2.22,0,.269],
  [-963,-546.6,-963,-546.6,1.17,2.53,0,.395],
  [-960.8,-584.6,-960.8,-584.6,5.3,11.57,2,.161],
  [-1132.6,-559,-1132.6,-559,3.13,7.45,0,.309],
  [-1031.7,-588.9,-1031.7,-588.9,6.1,11.83,2,.157],
  [-914.7,-605.3,-914.7,-605.3,8.26,17.8,1,.226],
  [-1140.1,-577.5,-1140.1,-577.5,3.28,7.27,3,1],
  [-937.1,-602.3,-939.56,-599.92,6.11,14.22,1,.256],
  [-928.5,-603.6,-932.54,-600.995,5.72,13.59,1,.293],
  [-920.8,-611.4,-926.035,-601.991,5.63,13.19,1,.269],
  [-1064.1,-570.4,-1064.1,-570.4,4.28,11.07,0,.244],
  [-1098.4,-564.7,-1098.4,-564.7,5,11.05,1,1.157],
  [-1072.7,-568.9,-1072.7,-568.9,8.32,15.48,1,1.146],
  [-1143.7,-571.1,-1143.7,-571.1,6.98,12.1,1,.91],
  [-1115.6,-561.9,-1115.6,-561.9,6.41,11.66,1,1.018],
  [-1107,-563.3,-1107,-563.3,7.33,16.17,1,1.149],
  [-1117.8,-575.5,-1117.8,-575.5,4.32,10.24,0,1.516],
  [-1109.3,-577,-1109.3,-577,3.76,10.1,0,.937],
  [-1074.9,-582.6,-1078.162,-570.041,7.48,15.9,1,.067],
  [-1152.2,-569.5,-1152.2,-569.5,5.66,11.92,0,.906],
  [-1089.8,-566.1,-1089.8,-566.1,4.28,7.34,2,1.111],
  [-1126.4,-574.1,-1126.4,-574.1,5.06,10.59,1,1.242],
  [-1040.3,-587.8,-1040.3,-587.8,4.14,7.34,2,.622],
  [-1124.2,-560.4,-1124.2,-560.4,4.81,10.79,3,.883],
  [-1081.3,-567.5,-1081.3,-567.5,4.24,10.02,0,1.345],
  [-1100.7,-578.4,-1099.8,-580.25,4.89,12.28,0,.941],
  // Inferred refuge behind the left reader. The old trunk was across
  // the middle of the approach to the arm in f0094–0098.
  [-1168.45,-565.52,-1172,-570.477,6.3,13.8,1,.488],
  [-1160.8,-568,-1160.48,-568.14,7.6,15.75,1,.86],
  [-1092.1,-579.8,-1087.77,-580.7,7.92,15.64,1,1.841],
  [-1083.5,-581.2,-1066.11,-586.974,8.03,17.22,1,.45],
  [-1066.3,-584,-1055.413,-586.239,5.27,13.8,1,.804],
  [-1057.8,-585.4,-1063.55,-586.505,7.32,15.9,1,.614],
  [-1048.9,-586.6,-1047.7,-586.9,5.51,13.4,1,.66],
  [-1047.1,-572.9,-1047.64,-574.05,6.43,15.1,1,.237],
  [-1038.5,-574,-1038.65,-575.28,7.2,16.4,1,.283],
  [-1029.9,-575.2,-1030.15,-576.44,6.05,13.8,0,.314],
  [-1021.2,-576.3,-1021.36,-577.47,7.28,16.3,1,.37],
  [-1012.6,-577.4,-1012.76,-578.69,6.2,14.7,1,.405],
  [-1004,-578.6,-1004.2,-579.77,6.1,14.8,0,.447],
  [-995.3,-579.7,-995.59,-581.72,5.15,13.77,1,.31],
  [-984.2,-579.4,-985.49,-582.42,4.73,12.8,0],
  [-972.7,-581.2,-972.78,-584.99,5.6,13.9,1,.092],
  [-952.2,-586,-951.66,-587.22,5.35,13.75,1,.056],
  [-943.6,-587.3,-943.9,-588.74,6.1,15.1,0]
]
export function tree(x:number,z:number):[number,number,number,number,number,number?]|undefined{
  if(x< -1170||x> -914||z< -668||z> -544)return
  for(const [a,b,u,v,r,h,t,dy] of replanted)if(Math.abs(x-a)<.026&&Math.abs(z-b)<.026)return [u,v,r,h,t,dy]
}

// Three isolated whitewashed trunks precede the continuous eastern row.
export function paint(s:SurfaceData,heights:Map<number,number>){
  heights.set(12091,1.078)
  heights.set(4565,1.247)
  heights.set(427,1.141)
  const r=onRoad(s,'871350035.0')
  for(let i=0;i<s.trees.length;i+=6){
    const x=s.trees[i],z=s.trees[i+2]
    if(x< -1066.2||x> -914||z< -606||z> -563)continue
    const {s:u,d}=r.project(x,z)
    if(u<135||u>289||d>(u<141.35?10.1:8.8)||s.trees[i+4]<5.4)continue
    heights.set(i/6,1.162+.079*Math.sin(z*.9))
  }
}

const finished=new WeakSet<T.BufferGeometry>()
const isMesh=(obj:T.Object3D):obj is T.Mesh=>'isMesh' in obj&&obj.isMesh===true
// Retain every survey opening and its original masonry joints. These
// values address the raw linear colour bytes of the two campus meshes.
const finish=new Map([
  [0x6d1810,0xa87268],[0x721f13,0xa87268],[0x6b4030,0x98675a],
  [0x091018,0x384448],[0x10191e,0x445357],[0x1e2c38,0x637175],[0x0d1a24,0x516065],
  [0xe2ceb1,0xeae8dd],[0xdad0c0,0xa87268],[0x8d867c,0xbebeb8],
  [0xada490,0xcfcac1],[0x747668,0xa4a6a1]
])
// Recessed open gallery on the long inner wall of 48.
const galleryFinish=new Map([
  [0x1e1816,0x4d4841],[0x0a0f11,0x465454],[0x050505,0xc8cbc5],
  [0x171111,0xd6d3cb],[0x827f72,0xb5b5ad],[0x3b352e,0x89857b],
  [0x6b4030,0xb67f70],[0x721f13,0xaf786a]
])
// Existing 47 west stair bay. Keep the glass and each structural mullion.
// The imported horizontal caps project 36 cm beyond the brick backing.
const stairFinish=new Map([
  [0x2c3f3b,0x737e7d],[0x0a0b09,0x303a39],
  [0x495b4e,0x414a49],[0x7d857c,0x535e5b]
])
export function meshes(root:T.Group,grade:WestGrade){
  const r=onRoad(grade.surface,'871350035.0')
  root.traverse(obj=>{
    if(!isMesh(obj))return
    const road=/^hs(north|animal|science|ridge)-road_mesh-0$/.test(obj.name)
    const vet=obj.name==='hsscience-8503653-0',animal=obj.name==='hsanimal-8503654-0'
    const entries=obj.name==='hsnorth-entries-mesh'
    if(!road&&!vet&&!animal&&!entries)return
    const geo=obj.geometry
    if(finished.has(geo))return
    const pos=geo.getAttribute('position'),ink=geo.getAttribute('color')
    if(!pos||!ink)return
    for(let i=0;i<pos.count;i++){
      const x=pos.getX(i),z=pos.getZ(i)
      if(x< -1172||x>(road?-908:-912)||z>(vet?-530:animal?-518:-539)||z< -609)continue
      if(entries){
        // The 17/18 brick path ended 1.23 m inside the carriageway.
        // Here the only support is the original ground. Seat its nose
        // just outside the kerb without moving the walk or door steps.
        const {s:u,t}=r.project(x,z)
        if(u<47.26||u>49.36||t<2.34||t>7.57)continue
        const push=1.265*limit((4.26-t)/1.891)
        const a=x+.17917*push,b=z+.98382*push
        const height=grade.surface.height(a,b),old=pos.getY(i)
        // The original approach has a 78 mm brick cap and 8 mm joints.
        // Follow the corrected survey ramp on both edges and the centre.
        // The buried wall feet and the stairs beyond stay on their datum.
        const cap=mix(.016,.078,ease((t+push-3.634)/3.93))
        const seam=Math.round(ink.getX(i)*255)===108?.008:0
        pos.setXYZ(i,a,old<4.33?old:height+cap+seam,b)
        continue
      }
      const key=Math.round(ink.getX(i)*255)<<16|Math.round(ink.getY(i)*255)<<8|Math.round(ink.getZ(i)*255)
      if(road){
        const {s:u,d}=r.project(x,z)
        // The last yellow dash spans 290.8–293.1 m. Its end is
        // farther east than the hospital foreground and white bars.
        const yellow=key===0xd99732&&d<.065
        if(u<28||u>(yellow?294:290)||d>3.39)continue
        if(key===0xb1ad90)ink.setXYZ(i,.342,.339,.301)
        if(key===0xd99732)ink.setXYZ(i,.584,.451,.222)
        // Survey paint stood 97 mm above the three crossings and 47 mm
        // over the centre line. The fitted WSP under these strokes peaks
        // 9 mm above the support grid. Leave clearance for its triangles
        // and for the centre stroke crossing the western set of bars.
        if(u<288||yellow){
          const base=grade.surface.height(x,z)
          // The marking vertices still use the archived bed. Identify
          // them there before transferring each stripe to the new grade.
          const offset=pos.getY(i)-grade.survey.height(x,z)
          if(key===0xb1ad90&&d<2.96&&Math.abs(offset-.097)<.004)
            pos.setY(i,base+.014)
          if(yellow&&Math.abs(offset-.047)<.004)
            pos.setY(i,base+.019)
        }
      }else{
        const inner=animal&&z> -566.29&&Math.abs(x+921.754-(z+566.165)*.17311)<.82
        let color=inner?galleryFinish.get(key)??finish.get(key):finish.get(key)
        if(inner&&pos.getY(i)>=14&&galleryFinish.has(key)){
          const u=(x+921.754)*.17058+(z+566.165)*.98535
          const depth=-(x+921.754)*.98535+(z+566.165)*.17058
          // Retain the 48 gallery's rear windows. The rails, front of
          // each slab and every baluster share a single outward return.
          if(u>.4&&u<45.72&&depth>.268)
            pos.setXYZ(i,x-.9745,pos.getY(i),z+.1687)
        }
        if(vet&&x< -1036&&z< -550){
          const dx=x+992.051,dz=z+571.658
          const u=(-52.88*dx+9.103*dz)/53.658,d=(-9.103*dx-52.88*dz)/53.658
          if(u>54.21&&u<54.7&&d< -3.91&&d> -9.37&&stairFinish.has(key)){
            // Keep the original glass just clear of its backing. The
            // 01:13 and 01:14.5 views show slim dark flush transoms.
            const inset=(u-54.29)*.79
            pos.setXYZ(i,x+.9855*inset,pos.getY(i),z-.16965*inset)
            color=stairFinish.get(key)
          }else if(u>46&&u<53.3&&d>.30&&d<.34&&pos.getY(i)<12&&key===0x8d867c){
            // The one sill behind the garage louvre crosses the grille.
            pos.setXYZ(i,x+.0341,pos.getY(i),z+.198)
          }
        }
        if(vet){
          const at=vetPoint(pos.getX(i),pos.getY(i),pos.getZ(i))
          if(at)pos.setXYZ(i,...at)
        }
        if(color!==undefined)ink.setXYZ(i,(color>>16)/255,((color>>8)&255)/255,(color&255)/255)
      }
    }
    if(entries||road||vet||animal){
      pos.needsUpdate=true
      geo.computeBoundingBox()
      geo.computeBoundingSphere()
    }
    if(!entries)ink.needsUpdate=true
    finished.add(geo)
  })
}

// Each strip has its own contact page. Deck winding is independent of bank.
function section(m:Lot|undefined,place:Place|undefined,id:string){
  const decks:number[]=[],walls:number[]=[]
  function floor(a:P,b:P,c:P,d:P,ink:number,k=107){
    if((b[0]-a[0])*(d[2]-a[2])>(b[2]-a[2])*(d[0]-a[0]))[b,d]=[d,b]
    m?.quad(a,b,c,d,ink,k)
    if(place)decks.push(...a,...b,...c,...a,...c,...d)
  }
  function terrace(a:P,b:P,c:P,ink:number,k=107){
    if((b[0]-a[0])*(c[2]-a[2])>(b[2]-a[2])*(c[0]-a[0]))[b,c]=[c,b]
    m?.tri(a,b,c,ink,k)
    if(place)decks.push(...a,...b,...c)
  }
  function wall(a:P,b:P,c:P,d:P,ink:number,k=104){
    if(ink>=0)m?.quad(a,b,c,d,ink,k)
    if(place){
      if(b[1]!==c[1])walls.push(...a,...b,...c)
      if(a[1]!==d[1])walls.push(...a,...c,...d)
    }
  }
  function settle(){
    if(decks.length)place?.('hs2-vet-'+id+'-deck',decks,true)
    if(walls.length)place?.('hs2-vet-'+id+'-wall',walls)
  }
  return {m,floor,terrace,wall,settle}
}
type Strip=ReturnType<typeof section>
function face(m:Lot,at:Face,u:number,v:number,b:number,t:number,d:number,color:number,k=105){
  m.quad(at(u,b,d),at(v,b,d),at(v,t,d),at(u,t,d),color,k)
}
function ledge(m:Lot,at:Face,u:number,v:number,y:number,h:number,d:number,w:number,color:number){
  m.beam(at(u,y,d),at(v,y,d),w,h,color)
}
const buried=(s:SurfaceData,[x,y,z]:P):P=>[x,Math.min(y-.04,s.height(x,z)-.14),z]
function nib(m:Lot,p:P,h=.43,r=.14){
  m.pipe(p,lift(p,h),r,0xaaa89f,10,true)
  m.pipe(lift(p,h-.012),lift(p,h+.007),r+.004,0xd0cfc4,10,true)
}

// Broken polygon masonry in the two north retaining walls (00:54, 01:03).
// Leave a narrow, continuous grey mortar joint between the irregular stones.
function rubble(m:Lot,a:P,b:P,c:P,d:P,rows:number,side:number){
  const len=Math.hypot(b[0]-a[0],b[2]-a[2]),nx=side*(a[2]-b[2])/len,nz=side*(b[0]-a[0])/len
  const point=(u:number,v:number,offset:number):P=>{
    const p=blend(blend(a,b,u),blend(d,c,u),v)
    return [p[0]+nx*offset,p[1],p[2]+nz*offset]
  }
  const colors=[0xb1b0a7,0xbab9b3,0xbdbab1,0xa7a8a3,0xafaea8,0xc1bfb7]
  const n=Math.max(1,Math.round(len/.45))
  for(let j=0;j<rows;j++)for(let i=0;i<n;i++){
    const x=(i+.5)/n,y=(j+.5)/rows,dx=.478/n,dy=.47/rows
    const shade=colors[Math.floor(m.rand()*colors.length)],cut=.33+m.rand()*.5
    const outline=[[x-dx,y-dy*cut],[x-dx*.49,y-dy],[x+dx*.75,y-dy],[x+dx,y+.13*dy],
      [x+dx*cut,y+dy],[x-dx*.68,y+dy],[x-dx,y+dy*.45]].map(([u,v])=>point(u,v,.018+m.rand()*.013))
    const mid=point(x,y,.036)
    for(let k=0;k<outline.length;k++)m.tri(mid,outline[k],outline[(k+1)%outline.length],shade,104)
  }
}

// The 5 m service road is the earlier drive beside the white-green carport.
// Fan its two kerb returns out to the existing 7.2 m carriageway.
function westDrive(s:SurfaceData,road:Road,k:Strip,west:P[],east:P[]){
  const {m,wall,floor}=k
  const branch=onRoad(s,'918104241.0')
  const lip:[P[],P[]]=[[],[]]
  const edge=(distance:number,side:number)=>{
    if(distance<=3.701)return side<0?west[0]:east[0]
    // The near bank turns away for the broad western fan in f0102–0110.
    // Retain the 5.14 m drive beyond the sweep and its original far edge.
    const flare=side<0?4.818*(1-ease((distance-3.7)/6.84)):
      1.54*(1-ease((distance-3.7)/3.3))
    const p=branch.at(distance,side*(2.57+flare))
    p[1]+=.036+ease((distance-3.7)/9)*.218*(1-ease((distance-18.1)/8.8))
    return p
  }
  for(let i=0;i<29;i++){
    const a=3.7+i*.8,b=a+.8
    const flank=(d:number,sign:number)=>edge(d,sign)
    floor(flank(a,-1),flank(b,-1),flank(b,1),flank(a,1),i%6?0xbcb9ae:0xb6b4aa)
    for(const sign of [-1,1]){
      const l=flank(a,sign),r=flank(b,sign),height=(d:number)=>.815*ease((d-4.5)/2.25)*(1-ease((d-14.9)/3.2))
      const top=lift(l,height(a)),end=lift(r,height(b))
      if(a<18.09){
        lip[sign<0?0:1].push(end)
        if(i===0)continue
        wall(buried(s,l),buried(s,r),end,top,0x787974)
        if(m){
          if(i>1)rubble(m,l,r,end,top,2,sign<0?-1:1)
          m.beam(top,end,.17,.055,0xb9b7ac)
        }
      }
    }
  }
  // Bridge the verges to the *curved* edges of the service drive. Both
  // sides share every vertex with the flaring kerb and the upper bank.
  for(let j=0;j<2;j++){
    const side=j?east:west,rail=lip[j]
    const depth=([x,,z]:P)=>-road.project(x,z).t
    let a=side[0],b=rail[0],i=1,f=1
    while(i<side.length||f<rail.length){
      const useBank=f===rail.length||i<side.length&&depth(side[i])<depth(rail[f])
      const next=useBank?side[i++]:rail[f++],stone=depth(next)<5.7
      k.terrace(a,b,next,stone?0xc9c6ba:0x92a368,stone?88:4)
      if(useBank)a=next
      else b=next
    }
  }
  // F0108–0111 resolve 19.7 m from the first to the last green rib.
  // The mouth is open up to the bank return. The landing extends along
  // the east side only, outside the original turning envelope.
  const first=20.61,pitch=3.935,end=first+pitch*5
  const apron=(u:number,t:number)=>{
    const v=branch.at(u,t,.047)
    if(u<=26.9){
      const p=edge(u,1)
      v[1]=mix(p[1],v[1],ease((t-2.57)/4.4))
    }
    return v
  }
  const cuts=[18.1,18.9,19.7,20.5,21.3,22.1,22.9,23.7,24.5,25.3,26.1,26.9]
  for(let u=27.7;u<end+1.7;u+=.8)cuts.push(u)
  for(let i=1;i<cuts.length;i++){
    const a=cuts[i-1],b=cuts[i]
    floor(apron(a,2.57),apron(b,2.57),apron(b,7.85),apron(a,7.85),0xaaa99e,88)
  }
  const at=(u:number,t:number,y:number):P=>{
    const [x,,z]=branch.at(u,t)
    return [x,y,z]
  }
  const top=(u:number,t:number)=>at(u,t,9.795-.052*(t-2.74))
  for(let i=0;i<=5;i++){
    const v=first+i*pitch
    const p=apron(v,6.49),q=top(v,6.49)
    for(const d of [-.082,.082]){
      const a=apron(v-.079,6.49+d),b=apron(v+.079,6.49+d)
      wall(a,b,at(v+.079,6.49+d,q[1]),at(v-.079,6.49+d,q[1]),-1)
    }
    if(!m)continue
    m.pipe(lift(p,-.027),q,.096,0x245442,6)
    m.beam(lift(q,-.804),lift(top(v,4.32),-.132),.118,.173,0x295740)
    m.beam(lift(top(v,2.78),-.104),lift(top(v,7.52),-.104),.104,.166,0x28533e)
    if(i===5)break
    for(const d of [2.74,4.37,6.003,7.52])
      m.beam(top(v,d),top(v+pitch,d),.063,.089,0x31543e)
    for(let j=0;j<4;j++){
      const a=v+j*pitch/4,b=a+pitch/4
      const p=top(a,2.74),q=top(b,2.74),r=top(b,7.52),s=top(a,7.52)
      m.quad(p,q,r,s,0xe3dfce,105)
      m.quad(lift(s,.038),lift(r,.038),lift(q,.038),lift(p,.038),0xc7c8be,105)
      if(j)m.beam(top(a,2.74),top(a,7.52),.031,.034,0xbebdac)
    }
  }
  if(!m)return
  nib(m,road.at(58.94,-4.265,.129))
  const q=road.at(72.48,-4.27,.13)
  nib(m,q)
}

function northBank(s:SurfaceData,r:Road,k:Strip,lo:number,hi:number){
  const {m,floor,wall}=k
  const cross=(u:number)=>{
    // f0133 + f0137 put the coping end at station 125. The two
    // whitewashed trunks at 135.2 and 137.8 stand east of the ramp.
    const drive=ease((u-125.06)/1.19)*(1-ease((u-133.46)/1.21))
    const west=ease((u-28)/.238)*(1-ease((u-35.37)/2.68))
    const down=Math.max(drive,west,1-ease((Math.abs(u-65.26)-5.693)/1.32))
    const foot=(t:number)=>r.at(u,-t,mix(.11,.028,down))
    const a=foot(3.6),b=foot(3.78),c=foot(5.6)
    const high=mix(.76,.53,ease((u-115)/16))
    const stop=1-ease((u-157.5)/7.5)
    const rise=high*(1-down)*stop
    const join=1-ease((u-28)/3.18)
    const d=r.at(u,-5.6-.21*join)
    const lip=2.47*ease((u-108.54)/5.1)*(1-ease((u-126.62)/3.35))
    const eastStall=1.51*ease((u-141.59)/3.001)*(1-ease((u-157)/4))
    const deep=ease((u-94.76)/1.19)*(1-ease((u-144.41)/1.47))
    const w=mix(11.88-lip-eastStall,7.99,join),h=14.28+11.37*deep,ahead=r.at(u,-w)
    const deck=u<74?ahead[1]+1.23:mix(6.91,pad,ease((u-74)/25))
    const top=mix(mix(mix(deck,ahead[1]+.105,ease((u-164.5)/8)),ahead[1]+.065,west),ahead[1]-.05,join)
    const rampIn=mix(a[1],top,(5.6-3.6)/(w-3.6))
    if(drive>0)c[1]=mix(c[1],rampIn,drive)
    d[1]=c[1]+rise
    const crest=r.at(u,-w),back=r.at(u,-(h+3.8-2.26*ease((u-142.4)/3)))
    crest[1]=top
    back[1]=mix(back[1]+.04+.34*ease((u-77)/5)*(1-ease((u-93)/4)),top,ease((u-90)/6)*(1-ease((u-165)/7.5)))
    back[1]+=.164*ease((u-90)/2)*(1-ease((u-94)/2))
    const shoulder=blend(d,crest,mix(.056,.33/(w-5.81),join))
    shoulder[1]=mix(d[1]-.041*join,shoulder[1],Math.max(west,drive))
    const seam=blend(shoulder,crest,.5)
    const grassLip=.147*ease((u-111.7)/4.22)*(1-ease((u-124.8)/3.42))
    seam[1]+=(1-Math.max(west,drive,join))*(.068+grassLip)
    if(u<38.05){
      // The gate points are set out in the west survey frame. Keep the
      // common boundary with 374, then drop to the brick drive between
      // the two readers. The triangular return beside the left post is
      // outside the part used by vehicles.
      const at=(t:number)=>r.at(u,-t)
      const opening=1-ease((u-35.37)/2.68),corner=1-ease((u-28)/.238)
      const support=3.579+.013*(u-32.77)+.113*(1-ease((u-28.28)/1.71))
      const approach=(p:P,t:number)=>{
        const bed=s.height(p[0],p[2])
        const lane=mix(a[1],support,ease((t-3.6)/4.34))
        p[1]=mix(p[1],Math.max(lane,bed+.023),1-corner)
      }
      const settle=(p:P,t:number,cornerY:number)=>{
        const bed=s.height(p[0],p[2])
        const lane=mix(a[1],support,ease((t-3.6)/4.34))+.009*Math.max(0,t-8.7)
        p[1]=mix(p[1],mix(Math.max(lane,bed+.023),cornerY,corner),opening)
      }
      if(u<=35.37){
        approach(b,3.78)
        approach(c,5.6)
      }
      const q=(t:number,h:number,other:P)=>{
        const p=blend(other,at(t),join)
        settle(p,t,h)
        return p
      }
      settle(d,5.81,4.094)
      const outer=q(6.877,4.248,shoulder),inner=q(7.944,4.324,seam)
      const front=q(11.024,4.41,crest),tail=q(17.224,3.268,back)
      const plinth=.147*ease((u-35.37)/.83)*(1-ease((u-36.2)/1.5))
      outer[1]+=plinth*.363
      inner[1]+=plinth
      front[1]+=plinth*.815
      if(u===28)a[1]=b[1]=c[1]=3.334
      // Even where the wall runs out, share the mouth edge in plan.
      // A 21 cm difference in this taper leaves a ribbon of bare earth.
      c[0]=d[0];c[2]=d[2]
      if(u>28.238&&u<=35.37)d[1]=c[1]
      return {a,b,c,d,shoulder:outer,seam:inner,crest:front,back:tail,rise:d[1]-c[1],drive:west}
    }
    return {a,b,c,d,shoulder,seam,crest,back,rise,drive:Math.max(west,drive)}
  }
  let prev=cross(lo)
  const rim=(a:typeof prev)=>[a.a,a.b,a.d,a.shoulder,a.seam,a.crest,a.back]
  const first=rim(prev)
  const count=Math.ceil((hi-lo)/.75)
  const stations=Array.from({length:count},(_,i)=>mix(lo,hi,(i+1)/count))
  if(lo===28)stations.push(28.2,28.255,29.862,33.422,33.57,35.37,36.2,38.05)
  if(lo<125&&hi>135)stations.push(125.06,126.25,133.46,134.67)
  stations.sort((a,b)=>a-b)
  for(let i=1;i<=stations.length;i++){
    const u=stations[i-1],next=cross(u)
    const a=prev,b=next
    floor(a.a,b.a,b.b,a.b,0xbfbdaf)
    floor(a.b,b.b,b.c,a.c,i%4?0xcac8bd:0xc6c4b9,88)
    if(m)m.quad(buried(s,a.a),buried(s,b.a),b.a,a.a,0xaaa99f,104)
    if(a.rise+b.rise>.009){
      wall(a.c,b.c,b.d,a.d,0x989791)
      if(m){
        if(a.rise>.3&&b.rise>.3&&u<125.06)rubble(m,a.c,b.c,b.d,a.d,2,1)
        if(a.rise>.068&&b.rise>.068)m.beam(lift(a.d,-.023),lift(b.d,-.023),.132,.046,0xc4c1b4)
      }
    }
    const drive=a.drive+b.drive>1
    const lawn=drive?0xc1bfb4:0x93a563
    floor(a.d,b.d,b.shoulder,a.shoulder,drive?0xc1bfb4:0xc4c1b4,107)
    floor(a.shoulder,b.shoulder,b.seam,a.seam,lawn,drive?107:4)
    floor(a.seam,b.seam,b.crest,a.crest,lawn,drive?107:4)
    const paved=drive||u>94.5&&u<167
    floor(a.crest,b.crest,b.back,a.back,paved?0xc7c4b9:0x94a065,paved?107:4)
    if(u>=43.2&&u<56.7){
      // The double handrail behind the gate runs up the side bank.
      const a1=blend(a.crest,a.back,.33),b1=blend(b.crest,b.back,.33)
      floor(lift(a.crest,.047),lift(b.crest,.047),lift(b1,.047),lift(a1,.047),0xb7b6ab,88)
      for(const [p,q] of [[a.crest,b.crest],[a1,b1]]){
        wall(p,q,lift(q,1.012),lift(p,1.012),-1)
        if(m){
          for(const h of [.414,.665,1.012])m.pipe(lift(p,h),lift(q,h),h>.9?.029:.018,0xb1b7b5,6)
          if(i%2===0)m.pipe(p,lift(p,1.028),.026,0xafb4b1,6)
        }
      }
    }
    if(u>93&&u<167)wall(buried(s,a.back),buried(s,b.back),b.back,a.back,0x948a79)
    if(m){
      if(!drive&&u<65){
        for(const j of [-.088,0,.088]){
          const t=(p:typeof a,l:number)=>lift(blend(p.b,p.c,.51+l/1.82),.009)
          m.quad(t(a,j),t(b,j),t(b,j+.034),t(a,j+.034),0xb7b198,105)
        }
      }
      if(i%4===0&&u<131&&!drive)m.pipe(lift(a.c,.205),lift(blend(a.c,b.c,.013),.204),.03,0x514f46,6,true)
      if(!drive&&u>92&&u<126&&i%3===0)m.plant(blend(a.seam,a.crest,.31),.41,0)
      if(u>99.12&&u<106.64&&i%4===0){
        const p=blend(a.crest,a.back,.011),q=blend(a.crest,a.back,.26)
        m.beam(lift(p,.014),lift(q,.014),.071,.014,0xe9e5d2)
        m.beam(lift(blend(a.crest,a.back,.237),.063),lift(blend(b.crest,b.back,.237),.063),.12,.12,0x65645a)
      }
    }
    prev=b
  }
  if(m&&lo===28){
    // f0095–0098. The first aerial roots reach the rising bank behind
    // the purple wayfinding sign. Stay inside the original canopy.
    const tree=8482*6
    const [x,y,z]=s.trees.subarray(tree,tree+3)
    const b=wallFrame(x,z,48.49,-8.83)
    for(let j=0;j<13;j++){
      const u=(j-6)*.31,v=.43+.59*Math.sin(j*2.71)
      const base=b(u,y-.26,v),knee=b(u*.94,y+.94+.17*Math.cos(j*2.4),v*.89)
      const fork=b(u*.81,y+3.69+.58*Math.cos(j),v*.73)
      const end=b(.16*u,y+5.65+.44*Math.sin(j*2.98),.31*v)
      const wood=j%3===1?0x504338:0x635346
      const r=j%4?.073:.142
      m.pipe(base,knee,r+.032,0xc7c3b8,6)
      m.pipe(knee,fork,r,wood,6)
      m.pipe(fork,end,r+.022,wood,6)
      if(j%3===0)m.pipe(b(u,y+.52,v+.14),fork,.032,wood,5)
    }
  }
  if(m&&hi>136){
    // f0137–139. The two separate trunks share a buttressed base.
    // Reuse the registered trees and their actual planting elevations.
    for(const id of [428,492]){
      const i=id*6,x=s.trees[i],y=s.trees[i+1],z=s.trees[i+2]
      if(Math.abs(x+1065)>1.8||Math.abs(z+586.72)>.72)continue
      for(let j=0;j<13;j++){
        const t=j*Math.PI*2/13+.113*id
        const at=(r:number,h:number,f=0):P=>[x+r*Math.cos(t+f),y+h,z+r*Math.sin(t+f)]
        const base=at(.61+.094*Math.sin(j*9),-.088)
        const lower=at(.478,1.102+.065*Math.cos(t*4),-.062)
        const fork=at(.386+.169*Math.sin(j*11),2.314+.142*(j%4),.197)
        const root=at(.965+.122*Math.cos(2*j),-.197,.193)
        const ink=[0x584537,0x69584a,0x483b34,0x877567][j%4]
        m.pipe(root,base,.079,0x999385,5)
        m.pipe(base,lower,.124,0xcac7bb,6)
        m.pipe(lower,fork,.102,ink,6)
        const upper=at(.19,4.327+.12*(j%5),.27)
        m.pipe(fork,upper,.079,ink,6)
        if(j%3===0){
          const knot=at(.593,3.11,.088)
          m.pipe(at(.688,.033),knot,.024,ink,5)
          m.pipe(knot,upper,.026,ink,5)
        }
      }
    }
    // The four stalls and the loading aisle share the entrance datum.
    for(let i=0;i<=4;i++){
      const u=116.929+2.428*i
      const a=cross(u),b=cross(u+.87)
      const p=blend(a.crest,a.back,.007),q=blend(a.crest,a.back,.257)
      m.beam(lift(p,.012),lift(q,.012),.068,.015,0xf1eddd)
      if(i!==4)m.beam(lift(blend(a.crest,a.back,.257),.061),lift(blend(b.crest,b.back,.257),.061),.109,.12,0x696859)
    }
    // The small sloping information case stands outside the turn, in
    // the grass. Videogrammetry resolves its left corner in eight views.
    const p=cross(144.91),q=blend(p.shoulder,p.seam,.54)
    const sign=wallFrame(q[0],q[2],.985,-.173)
    const at=(u:number,v:number,d:number)=>sign(u,q[1]+v,d)
    for(const u of [-.56,.56])m.beam(at(u,-.24,0),at(u,.809,0),.086,.084,0x873733)
    const a=at(-.769,.613,.402),b=at(.769,.613,.402),c=at(.769,1.227,-.17),d=at(-.769,1.227,-.17)
    m.quad(a,b,c,d,0x983637,105)
    for(const [p,q] of [[a,b],[b,c],[c,d],[d,a]])m.beam(p,q,.044,.063,0x722e30)
    m.quad(at(-.43,.697,.338),at(.699,.697,.338),at(.699,1.153,-.088),at(-.43,1.153,-.088),0xd8d2bb,105)
  }
  return [first,rim(prev)]
}

// South side. Stay clear of hs.walk.d17-18.5. The stone wall starts
// after the dormitory path and tapers down before the service junction.
function southBank(s:SurfaceData,r:Road,k:Strip){
  const {m,floor,wall}=k
  const at=(u:number)=>{
    const w=ease((u-62)/8)*(1-ease((u-127)/11))
    // The sidewalk opens behind the kerb at the last pair of trees.
    // Its back edge meets the stone wall below the horizontal rail.
    const walk=ease((u-111.5)/5.5)
    const toe=r.at(u,3.83,.074),back=r.at(u,9.37,.053)
    const p=r.at(u,3.83+2.41*walk)
    p[1]=toe[1]-.012*walk
    const cap=lift(p,w*(1.23+.38*ease((u-79)/10)-.51*walk))
    const soil=r.at(u,5.31+1.98*walk)
    soil[1]=mix(cap[1],back[1],.146)
    return {toe,p,cap,soil,back,w,walk}
  }
  for(let u=62;u<138;u++){
    const a=at(u),b=at(u+1)
    if(a.walk||b.walk){
      if(a.walk)floor(a.toe,a.p,b.p,b.toe,0xbab9ae,88)
      else k.terrace(a.toe,b.p,b.toe,0xbab9ae,88)
      if(m)m.quad(buried(s,a.toe),a.toe,b.toe,buried(s,b.toe),0xa5a396,104)
    }
    const base=buried(s,a.p),end=buried(s,b.p)
    const h=(p:typeof a)=>lift(p.cap,.99*p.w)
    wall(end,base,h(a),h(b),-1)
    if(m){
      // Transparent rail above the masonry retains a solid contact.
      m.quad(end,base,a.cap,b.cap,0x817d72,104)
      if(a.w>.48&&b.w>.48)rubble(m,a.p,b.p,b.cap,a.cap,4,-1)
      m.beam(a.cap,b.cap,.235,.144,0xaaa698)
      if(u>64&&u<137){
        for(const f of [.24,.44,.64,.84,1])m.beam(blend(a.cap,h(a),f),blend(b.cap,h(b),f),.033,f===1?.061:.03,0xbbc1bc)
        if(u%2===0)m.pipe(a.cap,h(a),.039,0xbec5c0,6)
      }
    }
    floor(a.cap,b.cap,b.soil,a.soil,0x8f9e64,4)
    floor(a.soil,b.soil,b.back,a.back,0x9baa70,4)
  }
}

// 01:03 and 01:09 distinguish the projecting glazed lobby, a green screened
// service bay and the lower east wing with its line of roof condensers.
function hospitalFront(k:Strip,write?:Write){
  const {m,wall,floor}=k
  for(const [at,w] of [[clinic,47.38],[annex,21.46]] as const){
    wall(at(0,pad-.36,.32),at(w,pad-.36,.32),at(w,14.83,.32),at(0,14.83,.32),0xcdb496,106)
    if(!m)continue
    ledge(m,at,-.17,w+.17,14.73,.45,.307,1.01,0xd6bd9c)
    ledge(m,at,-.17,w+.17,14.94,.068,.315,1.036,0xe7d6bb)
    ledge(m,at,0,w,pad+.14,.31,.358,.107,0xb0997d)
    for(let u=.7;u<w-2.75;u+=4.78){
      if(at===clinic&&u<39.48-portalShift)continue
      face(m,at,u,u+3.06,11.5,13.32,.356,0x514f46)
      face(m,at,u+.06,u+3,11.56,13.25,.371,at===clinic?0x465252:0x677983,6)
      for(const d of [1.03,2.04])face(m,at,u+d,u+d+.042,11.52,13.27,.389,0xaaa9a1)
      face(m,at,u,u+3.06,12.9,12.96,.396,0xb0b1a8)
      ledge(m,at,u-.04,u+3.1,11.48,.087,.397,.197,0xddd1bc)
    }
  }
  // The short door landing sits clear of the road ramp and of the
  // parked cars. Four granite risers lead up from the pad.
  const near=25.68,far=30.45
  for(let j=0;j<4;j++){
    const d=2.488-j*.324,e=j===3?.338:d-.324
    const h=pad+.156*(j+1)
    const a=portal(near,h,d),b=portal(far,h,d),c=portal(far,h,e),f=portal(near,h,e)
    floor(a,b,c,f,0xd0cdc3,88)
    wall(lift(a,-.156),lift(b,-.156),b,a,0xada697)
    for(const [p,q] of [[a,f],[b,c]])wall(lift(p,pad-h),lift(q,pad-h),q,p,0xc5c0b5)
    m?.beam(lift(a,-.013),lift(b,-.013),.042,.029,0xedeadf)
  }
  // f0134–138: the white upper room ends just before the roof sign.
  const top=19.04,base=14.842
  const ga=clinic(11.32,top,-5.1),gb=clinic(26.08,top,-5.1)
  const gc=clinic(26.08,top,-9.18),gd=clinic(11.32,top,-9.18)
  for(const [a,b] of [[ga,gb],[gb,gc],[gc,gd],[gd,ga]])
    wall(lift(a,base-top),lift(b,base-top),b,a,0xe5e1d5)
  floor(ga,gb,gc,gd,0xe3e2d6)
  const [ex,,ez]=clinic(47.38,0),[ax,,az]=annex(0,0)
  const corner=wallFrame(ex,ez,ax-ex,az-ez),depth=Math.hypot(ax-ex,az-ez)
  wall(corner(0,10.235,.008),corner(depth,10.235,.008),corner(depth,14.923,.008),corner(0,14.923,.008),0xc6ad90,106)
  // f0116–0127. The top right corner of the green board and the
  // parapet above it resolve to the same end of the projecting wing.
  const wing:Face=(u,h,d=0)=>oldClinic(u,h,d-.88)
  const frontA=wing(0,15.38,.1),frontB=wing(15.34,15.38,.1)
  const backA=clinic(0,15.38,.305),backB=clinic(15.34,15.38,.305)
  floor(frontA,frontB,backB,backA,0xc8c2b4)
  for(const [a,b] of [[frontA,frontB],[frontB,backB],[backA,frontA]])
    wall(lift(a,-4.98),lift(b,-4.98),b,a,0xc7ad8e,106)
  if(!m)return
  // f0136–0138. The service windows sit below a continuous pale hood.
  // A recessed strip with dark dividers separates it from the parapet.
  const serviceStart=39.48-portalShift
  face(m,clinic,serviceStart,47.33,14.062,14.49,.483,0x66655d)
  for(let j=0;j<14;j++){
    const u=serviceStart+j*1.535
    face(m,clinic,u+.038,u+1.514,14.098,14.443,.496,0xb7b5a8)
    m.beam(clinic(u,14.065,.522),clinic(u,14.473,.522),.036,.045,0x67675e)
  }
  ledge(m,clinic,serviceStart,47.33,14.038,.079,.677,.696,0xe3d9c3)
  ledge(m,clinic,serviceStart,47.33,14.449,.071,.686,.721,0xefe7d5)
  // The small elevated plant room is separated from the white window pair.
  ledge(m,clinic,14.71,19.73,17.146,3.795,-5.903,1.853,0xddd9cb)
  for(const h of [17.46,17.89,18.32]){
    m.pipe(clinic(15.1,h,-4.854),clinic(19.72,h,-4.854),.037,0xa9a79d,6)
  }
  for(const u of [20.49,22.99]){
    face(m,clinic,u,u+2.204,16.23,18.46,-5.075,0x484b48)
    face(m,clinic,u+.074,u+2.13,16.31,18.39,-5.056,0x545a58,6)
    for(const d of [0,1.076,2.155])face(m,clinic,u+d,u+d+.049,16.23,18.46,-5.014,0xc5c6bc)
    for(const h of [16.23,17.88,18.44])ledge(m,clinic,u,u+2.204,h,.065,-5.011,.11,0xd2d1c8)
  }
  ledge(m,clinic,11.02,26.35,top,.219,-4.654,1.39,0xf1eee3)
  ledge(m,clinic,11.02,26.35,top+.117,.076,-3.997,.145,0xf6f5ed)
  for(let j=0;j<=8;j++){
    const u=11.46+j*1.676
    m.pipe(clinic(u,19.12,-4.32),clinic(u,19.83,-4.32),.022,0xa4a7a3,5)
  }
  for(const y of [19.47,19.81])m.pipe(clinic(11.46,y,-4.32),clinic(24.868,y,-4.32),.024,0xb6b9b5,6)
  // The sight line from the west crosses the lower entrance fascia.
  // Keep it above the drive, separate from the larger sign behind it.
  const at:Face=(u,h,d)=>portal(19.95+u,h,d)
  ledge(m,wing,-.09,15.41,15.2,.393,.119,.57,0xd8bf9e)
  ledge(m,wing,-.09,15.41,14.03,.095,.131,.547,0xe6d1b1)
  for(const [a,b] of [[frontB,backB],[frontA,backA]])m.beam(lift(a,-.169),lift(b,-.169),.237,.341,0xcfb697)
  face(m,wing,.561,4.96,11.187,12.932,.136,0x5c7478,6)
  for(const x of [.585,1.68,2.775,3.87,4.938])face(m,wing,x,x+.043,11.184,12.932,.152,0xcccdbe)
  face(m,wing,8.227,15.246,pad+.12,12.868,.169,0x99b541)
  for(let j=1;j<12;j++){
    const h=pad+.12+j*.182
    face(m,wing,8.227,15.246,h,h+.012,.185,0x6e8936)
  }
  for(let i=0;i<6;i++)face(m,wing,8.23+1.394*i,8.269+1.394*i,pad+.12,12.875,.193,0xd6d8a0)
  for(let i=0;i<5;i++){
    const a=6.18+2.531*i
    face(m,at,a,a+2.49,pad+.07,13.57,.408,i%2?0x536868:0x475958,6)
    face(m,at,a,a+2.49,12.84,12.906,.445,0xced1c7)
    for(const u of [a,a+1.251])face(m,at,u,u+.042,pad+.07,13.59,.452,0xd7d9ce)
  }
  for(const u of [27.02,27.41]){
    m.pipe(portal(u,11.913,.528),portal(u,12.424,.528),.021,0xcccbc0,6)
  }
  for(const a of [7.052,7.6]){
    face(m,at,a,a+.057,11.18,13.429,.471,0xced4cd)
  }
  for(const a of [6.01,13.509,18.941]){
    ledge(m,at,a-.11,a+.11,12.14,3.14,.68,.88,0xd9c3a4)
    ledge(m,at,a-.13,a+.13,10.78,.42,.69,.887,0xb8a993)
  }
  // f0123–0127: the tiled end pier stands in front of both lines of
  // lettering. The first character emerges past it as the camera passes.
  // Work in clinic coordinates throughout this junction.
  const pier=15.5,fascia=8.65,soffitStart=.35
  ledge(m,clinic,15.298,pier,12.955,4.85,9.84,.38,0xcab08c)
  ledge(m,clinic,15.298,pier,15.298,.184,10.023,.131,0xe1c8a7)
  ledge(m,clinic,15.326,pier,12.883,.08,10.056,.109,0xd5bd9c)
  // The green cabinet stops against the pier. Its control unit breaks
  // the regular drawer fronts on the street side.
  face(m,wing,12.275,12.834,11.654,12.838,.209,0xb6c966)
  face(m,wing,12.384,12.727,11.879,12.395,.213,0x344033)
  face(m,wing,12.408,12.706,11.947,12.373,.217,0x182923)
  face(m,wing,12.477,12.674,11.769,11.824,.216,0x4f5c3e)
  for(let j=0;j<3;j++)face(m,wing,12.347+j*.145,12.459+j*.145,12.55,12.633,.218,0x779438)
  ledge(m,wing,8.196,15.298,12.925,.099,.173,.149,0xe1d8c2)
  for(let j=0;j<3;j++)ledge(m,wing,8.196,15.279,13.31+j*.282,.009,.106,.013,0xbba17d)

  // The slab and its two edge trims terminate at the side wall.
  const reach=fascia-soffitStart
  ledge(m,clinic,15.34,26.09,13.427,.408,soffitStart+reach/2,reach,0xc9b08c)
  ledge(m,clinic,15.34,26.09,13.221,.077,fascia-.046,.166,0xe8dac3)
  ledge(m,clinic,15.34,26.09,13.667,.073,fascia-.069,.204,0xe7d5b8)
  for(let j=0;j<4;j++){
    const u=15.75+j*2.572
    ledge(m,clinic,u,u+2.33,13.214,.027,soffitStart+reach/2,reach-.08,0xe2cfaf)
    m.beam(clinic(u,13.17,.51),clinic(u,13.17,fascia-.075),.115,.095,0xc8b79f)
  }
  // The upper lobby glass is visible between the tiled corner and
  // the pale, more widely spaced letters above the rear roof line.
  ledge(m,clinic,15.34,24.91,17.129,.235,-.601,7.36,0xeee6d8)
  ledge(m,clinic,15.34,24.91,17.174,.187,3.08,.11,0xf7f4eb)
  face(m,clinic,15.34,24.15,14.89,17.015,2.176,0x687271,6)
  for(let i=0;i<=8;i++){
    const x=15.34+i*1.087
    face(m,clinic,x,x+.056,14.89,17.015,2.215,0xe1d9cc)
  }
  for(const y of [15.132,16.57,16.952])ledge(m,clinic,15.34,24.15,y,.06,2.21,.081,0xe4dccc)
  ledge(m,clinic,24.04,24.32,15.941,2.174,1.21,2.18,0xdfcdb3)
  const chars='华南农业大学动物医院'
  ledge(m,clinic,25.06,47.49,15.323,1.12,-1.551,8.092,0xd9c8aa)
  ledge(m,clinic,25.06,47.51,15.908,.101,2.426,.291,0xede4cf)
  ledge(m,clinic,26.05,51.86,15.864,2.257,-4.971,.58,0xeadfc7)
  ledge(m,clinic,26.02,51.89,16.99,.101,-4.935,.734,0xf2ebd7)
  const first=16.14,pitch=.927
  for(let i=0;i<chars.length;i++){
    const u=first+i*pitch,x=25.69+i*2.16
    m.pipe(clinic(u,13.65,fascia-.083),clinic(u,14.395,fascia-.083),.026,0x48504e,5)
    m.pipe(clinic(x,15.917,2.427),clinic(x,16.955,2.427),.033,0x85857a,5)
    write?.(m,chars[i],(a,b)=>clinic(x+a*1.106,17.121-1.055*b,2.5),0x706f61)
  }
  write?.(m,chars,(a,b)=>clinic(first+a*pitch,14.603-.87*b,fascia+.06),0x1e2c32)
  const line='SOUTH CHINA AGRICULTURAL UNIVERSITY VETERINARY HOSPITAL'
  write?.(m,line,(u,v)=>clinic(16.017+u*.168,13.59-v*.276,fascia+.066),0x273537)
  // Dark return at the right of the glazed clinic entrance. The short
  // railing guards only the stair cheek, leaving the outer drive open.
  for(const [h,ink] of [[.355,0xa4a69d],[.588,0x7a8584],[.927,0xc8cbc2]] as const){
    m.pipe(portal(far,11.184+h,.664),portal(far,11.184+h,1.51),.023,ink,6)
    m.pipe(portal(far,11.184+h,1.51),portal(far,10.716+h,2.488),.023,ink,6)
  }
  for(const d of [.671,1.51,1.834,2.158,2.482]){
    const h=11.184-Math.max(0,d-1.51)*.479
    m.pipe(portal(far,h-.092,d),portal(far,h+.925,d),.028,0x8f918a,6)
  }
  for(const u of [4.65,24.398,39.27,45.65]){
    m.pipe(clinic(u,pad+.06,.465),clinic(u,14.49,.465),.055,0xe3e3d9,7)
    m.pipe(clinic(u,14.49,.465),clinic(u,14.58,.308),.055,0xe3e3d9,7)
  }
  for(let j=0;j<5;j++){
    const u=5.12+j*1.18
    ledge(m,annex,u-.5,u+.5,15.55,1.21,-.195,.69,0xdad7cd)
    face(m,annex,u-.452,u+.452,15.08,16.04,.165,0x6d7474)
    for(let i=0;i<8;i++)face(m,annex,u-.422,u+.422,15.16+i*.11,15.174+i*.11,.178,0xaeb3ad)
  }
  // High transom and dark service door immediately before the side windows.
  face(m,clinic,28.81,31.25,10.587,13.674,.482,0x383734)
  face(m,clinic,28.95,31.11,12.696,13.574,.503,0x87938e,6)
  for(let i=0;i<=7;i++){
    const u=28.914+.318*i
    face(m,clinic,u,u+.033,12.662,13.604,.534,0xd3cdc1)
  }
  ledge(m,clinic,28.71,31.39,12.63,.114,.553,.432,0x998977)
  // The short recess between the two wings is visible from the ramp.
  face(m,corner,-.064,depth+.06,10.29,14.762,.427,0xb4a18b,106)
  ledge(m,corner,-.071,depth+.064,14.725,.414,.198,.963,0xd9bd9a)
  // Only the inside of the loading recess has a corrugated awning.
  ledge(m,corner,.49,depth-.05,13.78,.135,1.824,3.08,0xc3af94)
  ledge(m,corner,.49,depth-.05,13.724,.201,3.348,.099,0xd1bba1)
  for(let i=0;i<=20;i++){
    const u=mix(.52,depth-.08,i/20)
    m.beam(corner(u,13.681,.45),corner(u,13.681,3.316),.053,.071,0x887b6e)
  }
  for(const a of [.78,depth/2+.19]){
    const b=a+depth*.4
    // Pale wall in the canopy shade. No continuous dark shutters are
    // visible above the parked cars as the camera turns (f0136–0139).
    face(m,corner,a,b,10.48,13.403,.438,0xafa18e)
    ledge(m,corner,a,b,13.408,.117,.491,.116,0xc4b198)
    ledge(m,corner,a-.19,a,11.968,3.365,.517,.226,0xb6a18b)
  }
  // Bollard shields at the loading bays on the east wall (01:08–01:09).
  for(const [at,a] of [[clinic,40.748],[clinic,42.59],[annex,6.06]] as const){
    face(m,at,a,a+1.776,10.682,11.29,.473,0xe3af2f)
    for(let i=0;i<5;i++){
      const x=a+.327*i
      m.quad(at(x,10.694,.488),at(x+.14,10.694,.488),
        at(x+.435,11.278,.488),at(x+.295,11.278,.488),0x37372c)
    }
  }
  // West return masks the original generic strip windows on this corner.
  const turn=wallFrame(-1109.248,-606.666,4.178,19.913)
  face(m,turn,0,16.95,7.17,14.87,.435,0xd0b699,106)
  ledge(m,turn,0,16.95,14.74,.417,.39,.82,0xd4bd9f)
  for(let i=0;i<3;i++){
    const a=2.07+5.14*i
    face(m,turn,a,a+2.96,11.54,13.38,.45,0x64777a,6)
    face(m,turn,a+1.47,a+1.511,11.54,13.38,.47,0xbfc1b6)
    face(m,turn,a,a+2.96,12.97,13.03,.47,0x9eaba3)
  }
}

// F0113–115. The colour seams run diagonally between the two skirts.
// Follow the existing road surface without adding a second driving
// surface to the bend.
function clinicStripes(m:Lot,r:Road){
  const point=(j:number,k:number):P=>{
    const f=k/6
    const t=j===-6?-3.52:j===7?3.52:-.061+.529*j-.519*f
    // The centre paint stops before these panels. Bed the outer
    // seam in the asphalt and leave a low 12 mm crown over the grade.
    const crown=.018*Math.sin(Math.PI*f)*limit((3.52-Math.abs(t))/.28)
    return r.at(76.523+1.217*f+.099*t,t,crown-.006)
  }
  for(let j=-6;j<7;j++)for(let k=0;k<6;k++){
    const shoulder=k===0||k===5
    const ink=j%2?(shoulder?0xb79552:0xd8b769):(shoulder?0x363531:0x484640)
    m.quad(point(j,k),point(j+1,k),point(j+1,k+1),point(j,k+1),ink,105)
  }
}

function planter(s:SurfaceData,k:Strip,treeX:number,treeZ:number,y:number){
  const {m,wall,floor}=k
  const pool=wallFrame(treeX,treeZ,.97014,-.24256)
  const edge=(i:number,scale=1):P=>{
    // The two exposed rim corners in f0116–0129 are asymmetric about
    // the trunk. The back edge meets the bank, clear of the pavement.
    const t=i*Math.PI/8,x=Math.cos(t),z=Math.sin(t)
    if(scale<.72)return pool(x*scale*1.515,y,z*scale*(z<0?.9:1.515))
    const r=scale/Math.max(Math.abs(x),Math.abs(z),.54*(Math.abs(x)+Math.abs(z)))
    return pool(x*r*(x<0?2.72:2.48),y,z*r*(z<0?.62:1.393))
  }
  for(let i=0;i<16;i++){
    const a=edge(i),b=edge(i+1),base=(p:P):P=>[p[0],s.height(p[0],p[2])-.12,p[2]]
    wall(base(b),base(a),a,b,0xb6b3a7)
    const p=edge(i,.88),q=edge(i+1,.88)
    floor(a,b,q,p,0xbcb9ae)
    m?.beam(lift(a,-.024),lift(b,-.024),.063,.062,0xd0cec0)
    k.terrace(p,q,[treeX,y,treeZ],0x736448,4)
    if(!m)continue
    // Roots divide above the concrete rim. Keep hanging rootlets inside
    // the planter footprint so they never occupy the pedestrian pavement.
    const low=edge(i,.44+.11*m.rand()),high=lift(edge(i,.284),.77+m.rand())
    const trunk=lift(edge(i,.203),2.65+m.rand()*1.79)
    m.pipe(lift(low,-.083),high,.061+m.rand()*.056,0x615240,5)
    m.pipe(high,trunk,.049+m.rand()*.028,0x564b3d,5)
    const elbow=lift(edge(i+.3,.292),3.796+1.38*m.rand())
    const root=lift(edge(i,.36+m.rand()*.11),1.38+m.rand()*.54)
    m.pipe(root,elbow,.079+.043*m.rand(),i%2?0x615746:0x574e40,6)
    m.pipe(lift(edge(i,.469),.064),root,.067,0x746653,5)
    m.pipe(elbow,lift(edge(i+.56,.183),6.644),.055,0x5b4b3a,5)
    if(i%2===0){
      m.plant(edge(i,.745),.875,0)
      m.pipe(lift(edge(i,.34),.076),trunk,.014,0x756a53,4)
      for(let j=0;j<3;j++){
        const u=i+.115*j
        const a=lift(edge(u,.597),2.013+m.rand()*.943),b=lift(edge(u+.091,.602),4.97+m.rand()*.91)
        m.pipe(a,b,.012+.007*m.rand(),0x77674f,4)
        m.pipe(b,lift(edge(u+.34,.251),6.134),.021,0x675644,4)
      }
    }
    if(i%3!==0)m.plant(edge(i,.9),.4+.28*m.rand(),0)
  }
  if(!m)return
  // F0125–128. Low foliage follows the front lip and trails over the
  // concrete. The longer strands stop above the lower granite wall.
  for(let i=0;i<23;i++){
    const u=-2.32+i*.198
    m.plant(pool(u,y-.03,.82+.32*m.rand()),.35+.29*m.rand(),i%3?3:2)
    if(i%4===1)continue
    const len=.16+.46*m.rand(),dx=.124*(m.rand()-.5)
    const tip=(t:number)=>pool(u+dx*t,y+.064-len*t,1.437+.047*t)
    m.pipe(pool(u,y+.054,1.02),tip(0),.014,0x647437,4)
    m.pipe(tip(0),tip(1),.009,0x52612d,4)
    for(let j=0;j<6;j++){
      const t=j/6,p=tip(t),side=j%2?-1:1
      const mid=pool(u+dx*t+.045*side,p[1]-.044,1.532+.035*t)
      const end=pool(u+dx*t+.094*side,p[1]-.086,1.486+.04*t)
      m.quad(p,mid,end,lift(p,-.059),j%3?0x51652c:0x73833f,4)
    }
  }
  // The pale root collar divides into a fan of brown aerial roots.
  for(let j=0;j<9;j++){
    const t=.31+j*.35
    const root=(d:number,h:number)=>pool(d*Math.cos(t),y+h,d*Math.sin(t))
    const knuckle=root(.625,.87+.121*Math.sin(2*t))
    m.pipe(root(.93,-.047),knuckle,.112,0xd6d2c2,6)
    m.pipe(knuckle,root(.49,2.47),.083,0x675444,6)
  }
}

// f0094–0098. The arm stops before the western reader. The other lane
// and the public pavement stay open. Keep the actual swivel height.
function entryArm(r:Road,k:Strip){
  const {m,wall}=k
  const a:P=[-1169.898,4.312,-568.076],b:P=[-1166.577,4.381,-569.481]
  const q=wallFrame(-1166.54,-569.504,3.321,-1.405)
  wall(q(-.124,3.56),q(.124,3.56),q(.124,4.56),q(-.124,4.56),-1)
  wall(lift(a,-.05),lift(b,-.05),lift(b,.05),lift(a,.05),-1)
  if(!m)return
  m.box(q(0,4.056),.248,1.008,.26,0x414746)
  m.box(q(0,4.557),.255,.046,.271,0xbabbb3)
  m.beam(a,b,.075,.089,0xe0dfd9)
  for(let j=0;j<4;j++)m.beam(blend(a,b,.035+j*.25),blend(a,b,.148+j*.25),.079,.094,0xb83d42)
  for(const [x,z,h,top] of [[-1171.352,-567.088,3.636,4.91],[-1166.279,-568.897,3.604,4.86]]){
    m.pipe([x,h-.068,z],[x,top,z],.028,0x454b4a,7)
    m.box([x,top,z],.131,.119,.229,0x515b57)
    m.box([x,h+.64,z],.219,.19,.088,0x474d49)
    m.box([x,h+.64,z+.05],.156,.107,.023,0xc8cbbf)
  }
  const [x,,z]=r.at(36.2,-8.742)
  const plaque=wallFrame(x,z,.912,-.412)
  ledge(m,plaque,-.318,.318,4.722,1.56,.04,.084,0x8b275e)
  m.pipe(plaque(0,5.267,.088),plaque(0,5.267,.1),.087,0xd6b888,12,true)
  for(let j=0;j<3;j++){
    const a=-.18+j*.126
    m.beam(plaque(a+.035,4.506,.101),plaque(a-.037,4.447,.101),.025,.023,0xe5ceb5)
    m.beam(plaque(a-.037,4.447,.101),plaque(a+.035,4.388,.101),.025,.023,0xe5ceb5)
  }
}

// The garage road remains at the original drive grade. The long lay-by is
// recessed behind the planted strip, with breaks at both ends for vehicles.
function parkingSurface(r:Road){
  return (u:number,t:number)=>{
    const p=r.at(u,t)
    const island=ease((u-148.7)/1.6)*(1-ease((u-206.5)/2.5))
    const front=.036+island*.124
    const blend=ease((u-147)/7)*(1-ease((u-206)/9))
    const road=r.at(u,3.6)[1],level=apron(t,road)
    // At the middle door the first retained step (Y 10.24) belongs to
    // architecture-entry-1-8503653. Ramp gently into its foot, never
    // place a second high sidewalk on top of the stock treads.
    const gate=ease((u-175)/5)*(1-ease((u-184)/5))*ease((t-7.3)/5.66)
    const approach=mix(level,10.068,gate)
    const back=Math.max(p[1]+.045,approach+(t>13.65?.133*(1-gate):0))
    p[1]=mix(p[1]+.036,back,blend)
    if(t<=6.4)p[1]+=front-.036
    if(t>13.68)p[1]+=.075*ease((u-208)/1.62)*(1-ease((u-211)/2))*ease((t-13.68)/2.72)
    return p
  }
}
// F0147–151. The dropped return is nearly flush. Its dark joint
// curves around the tactile paving, with a metal cover beside the sign.
function garageReturn(m:Lot,seat:(u:number,t:number)=>P){
  const line=[
    [148.87,6.46],[148.81,6.93],[148.75,7.45],[148.72,7.94],
    [148.74,8.43],[148.81,8.94],[148.93,9.42],[149.09,9.88],
    [149.32,10.26],[149.59,10.51],[149.92,10.65],[150.27,10.68],
    [150.63,10.60],[151.02,10.47],[151.39,10.32],[151.78,10.21]
  ]
  const point=(i:number,d:number,h:number)=>{
    const [u,t]=line[i],a=line[Math.max(i-1,0)],b=line[Math.min(i+1,line.length-1)]
    const x=b[0]-a[0],z=b[1]-a[1],q=d/Math.hypot(x,z)
    return lift(seat(u+z*q,t-x*q),h)
  }
  for(let i=1;i<line.length;i++){
    const p=(d:number)=>point(i-1,d,.009),q=(d:number)=>point(i,d,.009)
    m.quad(p(-.014),q(-.014),q(.014),p(.014),0x736e63,105)
    m.quad(p(.014),q(.014),q(.157),p(.157),i%3?0xc7c4b9:0xbdbbb0,107)
    m.beam(point(i,.015,.012),point(i,.157,.012),.012,.005,0x817f74)
  }
  // Use the two measured lid diagonals. Break the cover into courses
  // so the edge sits on the same crossfall as the surrounding slabs.
  const lid=(u:number,v:number)=>lift(seat(150.5+u-.34*v,6.74+.61*u+.63*v),.013)
  for(let i=0;i<6;i++)for(let j=0;j<4;j++){
    const a=i/6,b=(i+1)/6,c=j/4,d=(j+1)/4
    m.quad(lid(a,c),lid(a,d),lid(b,d),lid(b,c),0x898579,105)
    for(const v of j===0?[0,1]:[])
      m.beam(lid(a,v),lid(b,v),.034,.012,0x676359)
    for(const u of i===0?[0,1]:[])
      m.beam(lid(u,c),lid(u,d),.034,.012,0x676359)
  }
  for(const u of [.105,.896])m.beam(lid(u,.41),lid(u,.59),.028,.009,0x564f47)
  // The two dotted slabs flank the post. The third runs past the cover.
  for(const [s,t] of [[149.84,7.049],[149.296,7.654],[151.706,7.026]]){
    const tile=(u:number,v:number)=>lift(seat(s+.854*u-.52*v,t+.52*u+.854*v),.011)
    m.quad(tile(-.19,-.19),tile(-.19,.19),tile(.19,.19),tile(.19,-.19),0xbab9ac,107)
    for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++){
      const p=tile(i*.073,j*.073)
      m.pipe(lift(p,-.004),lift(p,.009),.021,0xb1aea0,6,true)
    }
  }
}
function layBy(s:SurfaceData,r:Road,k:Strip){
  const {m,floor,wall}=k,at=parkingSurface(r)
  const curb=(u:number)=>limit((u-149)/1.05)*limit((209-u)/1.05)
  const bay=(u:number,t:number)=>{
    const p=at(u,t)
    if(t<=6.4)p[1]-=curb(u)*.117
    return p
  }
  for(let i=0;i<96;i++){
    const a=143+i*.75,b=a+.75
    for(const [d,e] of [[3.6,3.79],[3.79,6.22],[6.22,6.4]]){
      const grass=d===3.79&&curb(a)>.4
      floor(at(a,d),at(b,d),at(b,e),at(a,e),grass?0x7d9450:0xc5c2b6,grass?4:107)
    }
    for(const t of [6.4,8.4,10.4,12.4]){
      const w=Math.min(13.64,t+2),p=t===6.4?bay:at
      floor(p(a,t),p(b,t),at(b,w),at(a,w),i%5?0xc4c2ba:0xbfbdb4)
    }
    const walk=(u:number)=>{
      const p=at(u,13.64)
      if(u>147&&u<211)p[1]=Math.max(at(u,13.68)[1],p[1])
      return p
    }
    const l=walk(a),h=walk(b)
    if(a>=146.75&&a<215)wall(at(a,13.64),at(b,13.64),h,l,0xaca99c)
    floor(l,h,at(b,16.4),at(a,16.4),0xc5c2b7,88)
    if(m&&a>149&&a<211)m.beam(lift(l,-.022),lift(h,-.022),.139,.06,0xd0cfc3)
    if(m){
      const p=at(a,3.6),q=at(b,3.6)
      m.quad(buried(s,p),buried(s,q),q,p,0xb2b0a4,104)
      m.quad(bay(a,6.4),bay(b,6.4),at(b,6.4),at(a,6.4),0xb4b0a4,104)
      if(curb(a)>.5){
        for(const t of [4.02,4.56,5.07,5.68,6.04])m.plant(at(a+m.rand()*.6,t),.38+.174*m.rand(),0)
      }
      if(a>154&&a<204&&i%4===1&&(a<174||a>182)){
        const line=(d:number)=>lift(at(a-1.125,d),.017)
        m.beam(line(8.25),line(10.4),.065,.016,0xebe8d8)
        m.beam(line(10.4),line(12.4),.065,.016,0xebe8d8)
        m.beam(line(12.4),line(13.36),.065,.016,0xebe8d8)
      }
    }
    const tail=at(a,16.4),end=at(b,16.4)
    if(a<153||a>205){
      const inset=(u:number)=>ease((u-207.5)/1.7)*(1-ease((u-211)/2.6))
      const back=(u:number)=>r.at(u,17.91,.034+.095*inset(u))
      const centre=(u:number)=>r.at(u,17.13,.081+.104*inset(u))
      floor(tail,end,centre(b),centre(a),0xc5c2b7)
      floor(centre(a),centre(b),back(b),back(a),0xc5c2b7)
    }else{
      // Continue the landing to the surveyed wall. The seven treads
      // start near t=16.33 and rise independently of this lower slab.
      const rear=(u:number)=>{
        const depth=17.91+ease((u-153)/5.4)*(1-ease((u-200)/5))*Math.max(0,1.86+.106*(182-u))
        const p=r.at(u,depth)
        p[1]=at(u,16.4)[1]
        return p
      }
      const v=rear(a),w=rear(b)
      floor(tail,end,w,v,0xc5c2b7,88)
      wall(buried(s,v),buried(s,w),w,v,0xaba89c)
    }
  }
  // f0147–0150. The hydrant stands behind the kerb opposite the twin
  // louvres. Seat its guard on the walk, outside both parking and drive.
  const corners=[at(154.31,15.29),at(155.47,15.29),at(155.47,16.21),at(154.31,16.21)]
  for(let j=0;j<4;j++){
    const a=corners[j],b=corners[(j+1)%4]
    wall(lift(a,-.035),lift(b,-.035),lift(b,.925),lift(a,.925),-1)
    if(!m)continue
    m.pipe(lift(a,-.028),lift(a,.942),.021,0x858786,6)
    for(const h of [.116,.529,.924])m.pipe(lift(a,h),lift(b,h),.018,0xb7b8b2,6)
  }
  // F0147–150. Use the actual triangles on either side of the lowered
  // lip. The sign and the garage opening stay where they were surveyed.
  const seat=(u:number,t:number):P=>{
    const a=143+.75*Math.floor((u-143)/.75),b=a+.75
    const c=6.4+2*Math.floor((t-6.4)/2),d=c+2
    const x=(u-a)/.75,z=(t-c)/2
    const p=bay(a,c),q=at(b,d),v=x>z?bay(b,c):at(a,d)
    const value=(i:number)=>p[i]*(1-Math.max(x,z))+q[i]*Math.min(x,z)+v[i]*Math.abs(x-z)
    return [value(0),value(1),value(2)]
  }
  const stone=seat(149.52,7.26),radius=.135,top=.444
  const rim=(i:number):P=>[stone[0]-radius*Math.sin(i*Math.PI/5),stone[1],stone[2]-radius*Math.cos(i*Math.PI/5)]
  for(let i=0;i<10;i++){
    const a=rim(i),b=rim(i+1)
    wall(lift(a,-.022),lift(b,-.022),lift(b,top+.007),lift(a,top+.007),-1)
  }
  if(!m)return
  garageReturn(m,seat)
  const stem=at(154.89,15.75)
  m.pipe(lift(stem,-.035),lift(stem,.732),.087,0x962e29,10,true)
  for(const h of [.082,.465,.717])m.pipe(lift(stem,h),lift(stem,h+.048),.117,0xad3d31,10,true)
  m.pipe(lift(stem,.765),lift(stem,.824),.068,0x8f322c,8,true)
  m.pipe(lift(at(154.702,15.75),.592),lift(at(155.078,15.75),.592),.06,0x882d27,8,true)
  nib(m,lift(stone,-.012),top+.012,radius)
  nib(m,at(210,7.32))
}

function roadSigns(m:Lot,r:Road,write?:Write){
  const sign=(u:number,t:number,angle:number)=>{
    const [x,y,z]=r.at(u,t,.09)
    const p=wallFrame(x,z,Math.sin(angle),Math.cos(angle))
    return (a:number,b:number,d=0)=>p(a,b+y,d)
  }
  // f0140–0143 and the close pass in f0150 resolve two different
  // plates. The P panel overhangs the pole on the carriageway side.
  const [x,,z]=r.at(149.686,4.85)
  const base=r.at(149.686,3.6)[1]-.06
  const mount=wallFrame(x,z,.134,.991)
  const q:Face=(u,v,d=0)=>{
    if(v>2.8)return mount(u-.36,base+v-.12,d)
    if(v>2)return mount(u,base+v-.05,d)
    return mount(u*.68,base+1.55+(v-1.55)*.7,d)
  }
  m.pipe(mount(0,base),mount(0,base+3.49),.043,0xd5d4cb,8)
  m.pipe(mount(0,base+2.4),mount(.305,base+2.4),.026,0x858787,6)
  ledge(m,q,-.45,.45,1.33,.903,.063,.056,0xf4f1dd)
  face(m,q,-.435,.435,.705,1.964,.098,0x12477d)
  const label=(t:string,h:number,size:number,color:number)=>{
    write?.(m,t,(a,b)=>q((a-(t.length-1)/2)*size,h-b*size,.109),color)
  }
  label('温馨提示',1.915,.149,0xf7de98)
  label('右转道路',1.313,.146,0xf3f2e4)
  label('已经封闭',1.155,.146,0xf3f2e4)
  label('右转仅通往',.975,.11,0xf3d877)
  label('兽医地下车库',.851,.11,0xf3d877)
  m.pipe(q(0,1.55,.106),q(0,1.55,.116),.122,0xb5222c,20,true)
  m.pipe(q(0,1.55,.119),q(0,1.55,.13),.1,0xf6f3eb,20,true)
  face(m,q,-.092,.092,1.499,1.56,.134,0x1c2530)
  face(m,q,-.06,.06,1.56,1.604,.134,0x1c2530)
  m.quad(q(-.132,1.661,.138),q(-.111,1.68,.138),q(.134,1.443,.138),q(.11,1.42,.138),0xb5222c,105)
  m.pipe(q(.305,2.45,.01),q(.305,2.45,.134),.36,0xe7ded1,24,true)
  m.pipe(q(.305,2.45,.134),q(.305,2.45,.155),.317,0xb6c4c4,24,true)
  ledge(m,q,-.49,.49,3.235,1.046,.061,.058,0xf2f0e7)
  label('车辆请慢行，此路仅',3.082,.096,0x363a37)
  label('通往兽医学院地下车库',2.923,.09,0x363a37)
  face(m,q,-.483,.483,3.123,3.744,.094,0x194c82)
  write?.(m,'P↑',(a,b)=>q((a-.5)*.396,3.716-.61*b,.106),0xf4f5ed)
  const limitSign=sign(175.3,4.37,-.142)
  m.pipe(limitSign(0,-.15),limitSign(0,3.56),.061,0xe1e1d9,7)
  ledge(m,limitSign,-.47,.47,2.93,1.36,.067,.125,0xe5a22d)
  m.pipe(limitSign(0,3.165,.13),limitSign(0,3.165,.159),.293,0x992029,24,true)
  m.pipe(limitSign(0,3.165,.159),limitSign(0,3.165,.177),.245,0xf6f2e7,24,true)
  write?.(m,'30',(a,b)=>limitSign((a-.5)*.158,3.314-.304*b,.19),0x232528)
  face(m,limitSign,-.422,.422,2.706,2.868,.143,0x172722)
  face(m,limitSign,-.29,.29,2.274,2.567,.143,0x272720)
  write?.(m,'减速慢行',(a,b)=>limitSign((a-1.5)*.154,2.855-b*.148,.159),0x78e895)
  write?.(m,'您的速度',(a,b)=>limitSign((a-1.5)*.142,2.704-b*.136,.159),0x302f29)
}

// Full-height glazed landings in the two end walls. The window pitch is the
// installed 3.48 m storey. Retain the original long ribbon windows and vents.
function stairGlass(m:Lot,at:Face,left:number,right:number,y:number,top:number,d:number,panes=3){
  const metal=0x394742
  face(m,at,left,right,y,top,d,0x7c8883,6)
  for(let i=0;i<=panes;i++){
    const u=mix(left,right,i/panes)
    face(m,at,u-.026,u+.026,y,top,d+.055,metal)
  }
  for(let v=y;v<top-.05;v+=.87){
    face(m,at,left,right,v,v+.049,d+.063,metal)
    if(Math.round((v-y)/.87)%4===0)face(m,at,left,right,v+.054,Math.min(top,v+.308),d+.022,0x899592)
  }
}
// The survey footprint has a 2.75 m return behind the lettered pier.
// The west-facing door lies in that recess. Its flush top landing and
// shallow side ramp share the same slab as the court (01:24–01:26).
function scienceFront(k:Strip,write?:Write){
  const {m,wall,floor}=k
  const land=10.983,rise=.135,run=.332,far=5.547
  for(let j=0;j<4;j++){
    const h=land-rise*(3-j),u=3.151-run*j,v=u-run
    const a=endWall(.106,h,u),b=endWall(far,h,u),c=endWall(far,h,v),d=endWall(.106,h,v)
    floor(a,b,c,d,0xc7c6c0,88)
    wall(lift(a,-rise),lift(b,-rise),b,a,0xaaa7a0)
    wall(lift(a,10.405-h),lift(d,10.405-h),d,a,0xb7b5ad)
    m?.beam(lift(a,-.009),lift(b,-.009),.048,.021,0xe4e3da)
  }
  const edge=3.151-run*4
  const landing=(u:number,d:number)=>endWall(u,land,d)
  floor(landing(.106,edge),landing(6.997,edge),landing(6.997,.302),landing(.106,.302),0xd0d0c6,88)
  wall(endWall(.106,10.4,edge),endWall(.106,10.4,.302),landing(.106,.302),landing(.106,edge),0xbdb8ae)
  const toe=(u:number)=>endWall(u,10.368,5.958)
  floor(landing(far,edge),landing(6.997,edge),toe(6.997),toe(far),0xc8c6bf,88)
  for(const u of [far,6.997]){
    const a=landing(u,edge),b=toe(u)
    wall(endWall(u,10.381,edge),endWall(u,10.314,5.958),lift(b,.89),lift(a,.89),-1)
    if(!m)continue
    m.quad(endWall(u,10.39,edge),endWall(u,10.318,5.958),b,a,0xb0afa7)
    m.beam(lift(a,.036),lift(b,.036),.073,.072,0xacaba0)
    for(const h of [.279,.507,.893])m.pipe(lift(a,h),lift(b,h),h>.8?.033:.018,0x878d8c,6)
    for(let i=0;i<=4;i++){
      const p=blend(a,b,i/4)
      m.pipe(p,lift(p,.894),.024,0x656a65,6)
    }
  }
  const jamb=(u:number,h:number)=>endWall(u,h,.417)
  wall(jamb(.021,10.292),jamb(7.054,10.292),jamb(7.054,14.58),jamb(.021,14.58),0xdacabb,106)
  if(!m)return
  ribbon(m,science,5,7.241,11.44)
  const brick=0xa87268
  face(m,stair,0,8,9.96,41.68,.175,brick,106)
  face(m,endWall,0,7.09,8.78,41.68,.258,brick,106)
  // The short return carries the continuous stair glazing. The adjacent
  // two-metre strip on the entrance wall is a stack of separate windows.
  // f0169/0171/0187 leave 1.19 m of brick above the white canopy.
  const turn=wallFrame(-952.801,-568.978,-2.714,.465)
  const glassFoot=15.972
  face(m,turn,.237,2.91,10.35,41.68,.122,brick,106)
  stairGlass(m,turn,.258,2.907,glassFoot,41.68,.145)
  ledge(m,turn,.236,2.923,glassFoot-.059,.118,.171,.195,0x655a50)
  for(let j=0;j<7;j++){
    const y=glassFoot+.148+j*3.48
    face(m,endWall,5.031,6.981,y,y+2.398,.279,0x454e4e)
    face(m,endWall,5.092,6.92,y+.073,y+2.335,.297,0x798484,6)
    for(const u of [5.084,6.006,6.928])face(m,endWall,u-.026,u+.026,y+.039,y+2.36,.326,0xd9d9d1)
    for(const v of [.043,1.753,2.355])face(m,endWall,5.047,6.961,y+v-.026,y+v+.026,.338,0xd2d3cb)
    ledge(m,endWall,5.016,6.996,y-.045,.091,.336,.148,0xa99d94)
  }
  for(let i=0;i<8;i++){
    const h=18.14+3.48*i
    for(const u of [1.48,2.26,3.04]){
      face(m,endWall,u,u+.428,h,h+.415,.28,0xdad9ce)
      face(m,endWall,u+.056,u+.371,h+.054,h+.364,.3,0x38484a)
      // Small top-hinged vents sit clear of the opening. Their sashes
      // cast the diagonal shadow visible at the foot of the stair core.
      const a=endWall(u+.047,h+.373,.309),b=endWall(u+.383,h+.373,.309)
      const c=endWall(u+.383,h+.098,.454),d=endWall(u+.047,h+.098,.454)
      m.quad(a,b,c,d,0x535956,6)
      for(const [p,q] of [[a,d],[d,c],[c,b]])m.beam(p,q,.019,.021,0xe8e7d9)
    }
  }
  // f0186–0188 show a second set of square openings around the corner,
  // on the north face of the stair bay. Only the lower rows are visible.
  const flank:Face=(u,h,d=0)=>endWall(-d,h,u)
  for(const h of [14.66,18.14,21.62])for(const u of [-1.208,-1.988,-2.768]){
    face(m,flank,u,u+.428,h,h+.415,.053,0xdddace)
    face(m,flank,u+.043,u+.385,h+.037,h+.37,.064,0x354044)
    ledge(m,flank,u-.015,u+.443,h-.008,.038,.094,.134,0xaaa99c)
  }
  const name='动物科学学院'
  write?.(m,name,(a,b)=>stair(3.84+1.41*a,32.26-2.07*b,.215),0x613e2b,true)
  write?.(m,name,(a,b)=>stair(3.79+1.41*a,32.35-2.07*b,.244),0xe7cd90,true)
  ledge(m,endWall,-.059,7.12,14.654,.224,1.86,3.664,0xd6d1c4)
  ledge(m,endWall,-.079,7.14,14.713,.137,3.649,.152,0xf0eee2)
  ledge(m,endWall,-.015,7.103,14.48,.12,3.555,.103,0xaaa99f)
  for(const u of [.21,2.48,4.68,6.874]){
    m.pipe(endWall(u,14.735,3.494),endWall(u,16.94,.284),.032,0xc3c6bc,6)
    m.pipe(endWall(u,14.735,2.376),endWall(u,16.94,.284),.024,0xb3b7b3,6)
  }
  for(let i=0;i<14;i++){
    const u=.062+.532*i
    m.beam(endWall(u,14.497,.325),endWall(u,14.497,3.571),.148,.108,0xe3e0d8)
  }
  // A shallow closed soffit with narrow white battens, visible in f0187.
  ledge(m,endWall,-.031,7.106,14.428,.05,1.952,3.238,0xdedaca)
  for(let i=0;i<12;i++)
    ledge(m,endWall,.054,7.062,14.398,.011,.558+i*.256,.009,0xbdb9ac)
  for(const u of [1.55,3.516,5.482]){
    ledge(m,endWall,u-.25,u+.25,14.698,.386,3.07,.459,0xa4a59e)
    ledge(m,endWall,u-.233,u+.233,14.99,.209,3.02,.352,0xd6d6ce)
    ledge(m,endWall,u-.308,u+.308,14.38,.024,1.865,.304,0xf7f3e8)
  }
  // Left window, recessed pair of doors and dark display lintel.
  face(m,endWall,.112,1.95,11.138,14.311,.445,0x526366,6)
  face(m,endWall,2.472,4.813,10.977,14.194,.457,0x283533,6)
  for(const u of [.143,1.027,1.924,2.491,3.66,4.789])
    face(m,endWall,u-.038,u+.038,11.012,14.319,.505,0x9e9f94)
  for(const h of [11.168,12.219,13.513])
    face(m,endWall,.116,1.976,h,h+.067,.514,0xafafa5)
  for(const u of [3.527,3.793])m.pipe(endWall(u,11.946,.568),endWall(u,12.583,.568),.02,0xc1c2b9,7)
  ledge(m,endWall,2.225,5.319,13.937,.673,.567,.295,0x6a6961)
  face(m,endWall,2.281,5.265,13.679,14.182,.718,0x372528)
  for(const x of [2.065,4.929,5.295,5.669,6.202]){
    ledge(m,endWall,x-.033,x+.302,12.464,2.294,.469,.089,0x77634c)
    face(m,endWall,x,x+.271,11.362,13.566,.523,0xc69d60)
    face(m,endWall,x+.015,x+.031,11.406,13.537,.529,0xe9c886)
  }
  ledge(m,endWall,6.727,7.119,12.59,3.735,.422,.442,brick)
}

// Measured pitches of the seven 47 bays and five 48 bays. Each one
// contains six panes, with a separate high transom. Leave all installed
// dark glass, condensers and sill pans behind the new outer aluminium.
function ribbon(m:Lot,at:Face,bays:number,pitch:number,sill:number){
  const w=pitch-.805
  for(let row=0;row<9;row++){
    const y=sill+3.48*row
    for(let j=0;j<bays;j++){
      if(at===vet&&(j===0||row===0&&(j===3||j===6)))continue
      const short=at===vet&&j===6
      const a=.578+j*pitch,b=short?49.55:a+w
      // White glazed ribbon, blush brick spandrel, projecting lintel.
      const tint=(row+j)%3===0?0xb08276:0xa87268
      face(m,at,a-.08,b+.08,y+1.782,y+2.555,.116,tint,106)
      face(m,at,a-.055,b+.055,y+1.685,y+1.778,.158,0xe7e6dc)
      face(m,at,a-.061,b+.061,y-.074,y+.01,.149,0xdfdbcf)
      face(m,at,a-.033,b+.033,y+1.203,y+1.274,.152,0xedece3)
      const panes=short?3:6
      for(let i=0;i<=panes;i++){
        const u=mix(a,b,i/panes)
        face(m,at,u-.033,u+.033,y-.022,y+1.726,.153,0xeae9df)
      }
      if(row===2||row===5||row===8)ledge(m,at,a-.115,b+.115,y+1.76,.092,.158,.266,0xe5dbca)
      if(row>0&&row<=7&&(j+row)%3!==0&&!(at===vet&&(j===2||j===4))){
        const x=b-.675,h=y-.533
        ledge(m,at,x-.443,x+.443,h,.525,.311,.467,0xe3e1d6)
        face(m,at,x-.371,x+.113,h-.212,h+.21,.551,0x5b6263)
        for(let k=0;k<7;k++)face(m,at,x-.374,x+.121,h-.198+.06*k,h-.175+.06*k,.565,0xb4b9b3)
        face(m,at,x+.164,x+.32,h+.079,h+.143,.554,0x999d92)
        for(const l of [-.28,.284])m.beam(at(x+l,h-.292,.064),at(x+l,h-.292,.55),.04,.055,0x787e7b)
      }
    }
  }
}

function vetFront(k:Strip){
  const {m,wall}=k
  // Rails straddle the existing 3.8 m flight on architecture-entry-1.
  // Leave its seven rises, door position and landing height unchanged.
  for(const u of [25.017,28.533]){
    const a=vet(u,10.196,3.229),b=vet(u,11.19,1.03),c=vet(u,11.19,.359)
    wall(a,b,lift(b,.936),lift(a,.936),-1)
    wall(b,c,lift(c,.936),lift(b,.936),-1)
    if(!m)continue
    for(const h of [.334,.541,.936]){
      m.pipe(lift(a,h),lift(b,h),h>.9?.032:.017,0x8c9491,6)
      m.pipe(lift(b,h),lift(c,h),h>.9?.032:.017,0x8c9491,6)
    }
    for(const p of [a,blend(a,b,1/3),blend(a,b,2/3),b,c])m.pipe(lift(p,-.092),lift(p,.936),.023,0x747d79,5)
  }
  // The solid end bay on the right of the 01:24–01:26 view is a
  // projecting stair core. Its fronts and reveals cover the stock ribbon.
  const pier=(u:number,h:number)=>vet(u,h,.337)
  const brick=0xa87268
  wall(pier(.005,7.417),pier(7.637,7.417),pier(7.637,41.986),pier(.005,41.986),brick,106)
  for(const u of [.005,7.637])
    wall(vet(u,7.417,.016),pier(u,7.417),pier(u,41.986),vet(u,41.986,.016),0x945f59,106)
  // Three vertical edges of the stair tower, independently intersected
  // from eight views. The narrow glass front is behind the brick return.
  const near=vetFrame(48.026,0,-8.392),tip=vetFrame(49.824,0,-8.557),far=vetFrame(49.419,0,-12.58)
  const end=vetFrame(47.955,0,-4.559),rear=vetFrame(48.01,0,-12.435)
  for(const [a,b] of [[end,near],[near,tip],[tip,far],[far,rear]]){
    wall(lift(a,7.417),lift(b,7.417),lift(b,42.14),lift(a,42.14),a===near||a===tip?-1:0x945f59,106)
    if(m&&(a===near||a===tip)){
      const plane=wallFrame(a[0],a[2],b[0]-a[0],b[2]-a[2])
      const width=Math.hypot(b[0]-a[0],b[2]-a[2])
      stairGlass(m,plane,0,width,10.75,42.14,0,a===near?2:3)
      face(m,plane,0,width,7.417,10.751,0,0x8e675b,106)
    }
  }
  if(!m)return
  m.quad(lift(near,42.14),lift(tip,42.14),lift(far,42.14),lift(rear,42.14),0x908578,106)
  ribbon(m,vet,7,7.614,11.83)
  // f0143–0149. The last two window stacks above the garage have
  // aluminium condenser trays and screened openings below the sill.
  // Keep the visible dark openings between the two end supports.
  for(let row=1;row<=5;row++){
    const y=11.83+3.48*row
    for(const [a,b] of [[42.73,45.49],[46.32,49.49]]){
      face(m,vet,a,b,y-.879,y-.092,.192,0x4e5452)
      ledge(m,vet,a-.025,b+.025,y-.066,.079,.301,.47,0xe4dfd2)
      ledge(m,vet,a-.025,b+.025,y-.891,.061,.271,.406,0xb5b4a8)
      for(const u of [a,b])face(m,vet,u-.034,u+.034,y-.888,y-.074,.436,0xe5e3d6)
      const left=a+.086,right=a+1.273
      face(m,vet,left,right,y-.814,y-.139,.288,0x777c78)
      for(let j=0;j<9;j++){
        const h=y-.785+.074*j
        face(m,vet,left,right,h,h+.028,.303,0xc9c9bd)
      }
    }
  }
  ledge(m,vet,.008,7.63,41.964,.115,.32,.649,0xcdbeb4)
  // f0161–0169, both ends of the exposed fascia triangulate on the
  // same vertical line. Keep the head, return the thicker lower soffit.
  ledge(m,vet,6.585,10.005,13.893,.642,1.728,2.77,brick)
  ledge(m,vet,6.61,9.98,13.555,.043,1.72,2.755,0xdbd4c3)
  for(let i=0;i<12;i++){
    const p=(u:number)=>vet(.16+7.164*u,12.47-.327*4*u*(1-u),.644)
    m.pipe(p(i/12),p((i+1)/12),.016,0x656059,4)
  }
  // Stone returns, bronze panels and a glazed grid over the old lintel.
  for(const u of [24.861,28.688]){
    ledge(m,vet,u-.357,u+.357,12.335,3.305,.249,.42,0xd5d0c6)
    for(let j=0;j<5;j++)face(m,vet,u-.351,u+.351,10.955+.629*j,10.965+.629*j,.469,0xa29c92)
    face(m,vet,u-.144,u+.144,11.585,13.484,.474,0x695944)
    face(m,vet,u-.125,u+.125,11.608,13.464,.479,0xc6a56b)
  }
  for(const u of [25.449,26.114,26.779,27.444,28.109])
    face(m,vet,u-.024,u+.024,11.187,13.383,.407,0xc2c6bf)
  for(const h of [11.281,12.842,13.286])face(m,vet,25.42,28.142,h,h+.064,.415,0xc7c7bf)
  for(const u of [26.668,26.849])m.pipe(vet(u,12.041,.462),vet(u,12.617,.462),.024,0xbec4c3,6)
  ledge(m,vet,25.166,28.397,13.581,.461,.427,.18,0x9c9a90)
  face(m,vet,25.217,28.35,13.406,13.771,.525,0x462625)
  ledge(m,vet,24.205,29.357,14.154,.042,1.635,3.039,0xadbfbc)
  for(let i=0;i<=9;i++){
    const u=24.238+.565*i
    m.beam(vet(u,14.055,.128),vet(u,14.055,3.16),.08,.157,0xe3e2d8)
  }
  for(const d of [.173,1.643,3.139])ledge(m,vet,24.194,29.368,14.071,.165,d,.112,0xe6e6df)
  for(const u of [24.31,29.257])m.pipe(vet(u,14.14,3.081),vet(u,15.831,.171),.027,0xb9c0bc,6)
  // The original wall-ground runs to Y 7.44, but the red render mesh
  // ends at Y 9.873. Expose its plinth where the recessed bay meets it.
  const return1=wallFrame(-991.744,-569.886,-.307,-1.772)
  const return2=wallFrame(-989.123,-570.34,-2.621,.454)
  const return3=wallFrame(-988.088,-564.371,-1.035,-5.969)
  const fitted=(at:Face):Face=>(u,h,d)=>{
    const p=at(u,h,d)
    return vetPoint(...p)??p
  }
  for(const [at,w] of [[vet,53.68],[fitted(return1),1.8],[fitted(return2),2.66],[fitted(return3),6.06]] as const){
    face(m,at,0,w,7.43,9.96,.032,0xb98e80,106)
    ledge(m,at,0,w,9.94,.092,.071,.132,0xd8c9b1)
  }
  face(m,vet,49.47,53.66,10.28,42.12,.397,0xa87268,106)
  // Recessed twin louvres below the pale masonry lintel at the garage.
  face(m,vet,46.48,49.472,10.49,14.205,.358,0xd4d0c7,106)
  for(const u of [46.546,47.985]){
    face(m,vet,u,u+1.388,10.695,12.668,.37,0x354248)
    for(let i=0;i<20;i++)face(m,vet,u,u+1.388,10.719+i*.098,10.751+i*.098,.382,0x778282)
  }
  face(m,vet,47.934,47.986,10.66,12.709,.395,0xb8bfbc)
  ledge(m,vet,46.48,49.472,10.655,.089,.373,.153,0xbdbbb3)
  // f0147–0150. The service box and camera sit on the brick return
  // beside the pale lintel. The loose cable loops back to the wall.
  ledge(m,vet,49.71,49.896,13.843,.247,.453,.137,0x576260)
  const feed=vet(50.117,13.831,.436),hook=vetFrame(47.989,13.589,-5.29)
  m.pipe(feed,hook,.014,0x3a3434,5)
  m.pipe(feed,vet(50.117,13.187,.436),.013,0xd7cec3,5)
  m.pipe(vet(50.117,13.187,.355),vet(50.117,13.187,.629),.033,0xc5c3bc,6)
  const lens=vet(49.801,13.128,.707)
  m.beam(vet(50.117,13.187,.629),lens,.111,.095,0xe1e2dd)
  m.pipe(lens,vet(49.779,13.124,.713),.043,0x283333,7)
  const loop=[feed,vetFrame(47.991,13.372,-4.46),vetFrame(48.019,13.31,-4.75),vetFrame(48.011,13.433,-5.17),hook]
  for(let j=1;j<loop.length;j++)m.pipe(loop[j-1],loop[j],.012,0xc3b9af,5)
  for(const u of [7.78,23.02,45.9]){
    m.pipe(vet(u,10.79,.35),vet(u,41.78,.35),.059,0xd2cfbf,7)
    m.pipe(vet(u,10.79,.35),vet(u+.27,10.79,.35),.059,0xbabab1,6)
  }
}

// Static instances use the existing chassis, tyre spacing and local contact
// hulls. The hospital row faces the building, with a single parallel bay. Keep the
// access ramp, both end aisles and the centre vestibule entirely free.
export function parking(s:SurfaceData):ReturnType<typeof lakeParking>{
  const r=onRoad(s,'871350035.0'),at=parkingSurface(r)
  const sizes={
    sedan:[1.853,5.008,1.393,.7815,1.465],
    wagon:[1.938,4.841,1.3605,.8025,1.799],
    hatch:[1.824,4.658,1.326,.767,1.536]
  }
  const stalls=[
    ['hatch',115.42,-12.16,0x20222a],
    ['sedan',118.143,-12.18,0xeeeae3],
    ['sedan',120.571,-12.18,0xe1e3de],
    ['wagon',122.999,-12.18,0x4f5761],
    ['wagon',125.427,-12.18,0x21252b],
    ['hatch',146.973,-11.86,0x282b32],
    ['wagon',156.125,10.82,0x87322e],
    ['sedan',159.125,10.82,0xd4dadb],
    ['hatch',165.125,10.82,0xe5e5e2],
    ['sedan',168.125,10.82,0xe3e4e1],
    ['wagon',171.125,10.82,0xedece8],
    ['sedan',214.515,40.04,0x576167],
    ['wagon',218.705,40.04,0xeeeae2],
    ['sedan',227.085,40.04,0x424852],
    ['wagon',235.465,40.04,0xe9e7df]
  ] as const
  return stalls.map(([asset,u,t,color])=>{
    const [width,length,axle,w,height]=sizes[asset]
    const [x,,z]=r.at(u,t),dest=t<0&&u>141?r.at(u-1,t):r.at(u,t-1)
    const yaw=Math.atan2(x-dest[0],z-dest[2]),dx=-Math.sin(yaw),dz=-Math.cos(yaw)
    const tyre=(l:number,b:number)=>{
      if(t<0)return pad
      if(t>35)return courtY
      // Stay on the same two triangles as the car. At the far end of
      // this crossfall the raw ground can be almost a metre below them.
      const p=r.project(x+dx*l-dz*b,z+dz*l+dx*b)
      const a=143+.75*Math.floor((p.s-143)/.75),c=8.4+2*Math.floor((p.t-8.4)/2)
      const f=(p.s-a)/.75,g=(p.t-c)/2
      const h=at(a,c)[1],v=at(a+.75,c+2)[1]
      return (1-Math.max(f,g))*h+Math.min(f,g)*v+Math.abs(f-g)*(f>g?at(a+.75,c)[1]:at(a,c+2)[1])
    }
    const lf=tyre(axle,-w),rf=tyre(axle,w),lr=tyre(-axle,-w),rr=tyre(-axle,w)
    const slope=(lf+rf-lr-rr)/(4*axle),cross=(rf+rr-lf-lr)/(4*w)
    const y=(lf+rf+lr+rr-Math.abs(lf+rr-rf-lr))*.25
    const q=(l:number,b:number):P=>[x+dx*l-dz*b,y+slope*l+cross*b-.14,z+dz*l+dx*b]
    const h=height*.88+.14,A=length*.476,B=width*.478,hull:number[]=[]
    const outline=[q(A-.25,-B),q(A,-B+.25),q(A,B-.25),q(A-.25,B),
      q(.25-A,B),q(-A,B-.25),q(-A,.25-B),q(.25-A,-B)]
    for(let i=0;i<8;i++){
      const a=outline[i],b=outline[(i+1)%8]
      hull.push(...a,...b,...lift(b,h),...a,...lift(b,h),...lift(a,h))
    }
    return {asset,x,y,z,color,yaw,tilt:Math.atan(slope),roll:Math.atan(cross),hull,width,length,axle,w}
  })
}

// The five-metre 613986260.0 drive ends in a shared court, with a
// short island to its west and a tapering lawn in front of the 48 canopy.
// Build on the surveyed drive rather than adding a second connector.
const courtY=9.735
function forecourt(s:SurfaceData,r:Road,k:Strip,write?:Write){
  const {m,wall,floor}=k
  const corner=parkingSurface(r)
  const platform=(u:number,t:number)=>{
    const p=r.at(u,t)
    const toe=r.at(u,3.6)[1]+.033
    const lane=7.49+.065*(t-3.6)+(toe-7.49)*(1-ease((t-3.6)/14))
    const approach=mix(toe,lane,ease((t-3.6)/5))
    // f0187–188 show a separate level walk between the road trees and
    // the triangular lawn. Start the bank behind it. Preserve the 48
    // landing and round the last 80 cm of lawn into that same plane.
    const walk=toe+.108+(t-3.6)*.022
    const edge=toe+.108+(6.54-3.6)*.022
    const ramp=t<=6.54?walk:mix(edge,10.443,t<15.6?
      (t-6.54)/9.46:1-Math.max(0,16.4-t)**2/15.136)
    const gate=ease((u-225)/16.27)*(1-ease((t-24)/10))
    const surface=mix(mix(approach,ramp,gate),courtY,ease((t-28)/7))
    const base=p[1]+.037
    p[1]=Math.max(base,surface)
    if(t<=8.4&&u>225.45){
      const f=ease((u-225.45)/1.55)*(1-ease((t-6.54)/1.86))
      p[1]=mix(p[1],Math.max(base,walk),f)
    }
    if(u<216.08&&t<=17.91){
      const y=t<=16.4?corner(u,t)[1]:base+(t<17.91?.044:-.003)
      p[1]=mix(y,p[1],ease((u-215)/1.08))
    }
    return p
  }
  // Full depth pavement and twin radiused mouths. West boundary touches
  // the end of the parking lot, east boundary turns into the glazed lobby.
  const course=(t:number)=>{
    const arm=ease((t-3.6)/3.9)
    const length=241.37+2.92*ease((t-11)/5.5)*(1-ease((t-23.62)/1.3))
    const points=[215,216.08,218.18-(1-arm)*1.85,220.73,223.34+(1-arm)*1.85,225.45,227,229,231,233,235,237,239,240.5,length]
    return points.map(u=>platform(u,t))
  }
  // Sample the turn of the bank against the 2 m terrain triangles.
  // The previous 2.76 m chord cut through the grass beside the landing.
  const ts=[3.6,3.79,5.075,6.54,6.74,8.4,8.8,9.2,9.6,10,10.4,10.8,11.2,11.6,12,12.4,
    13.64,14.1,14.56,15.02,15.48,15.94,16.4,17.13,17.91,18.9,
    20.1,21.3,22.5,23.62,24.92,26,27,28,29,30,31,32,33,34,35,37,39,41,43,44.8,46.55,47.41]
  let prev=course(ts[0])
  for(let j=1;j<ts.length;j++){
    const next=course(ts[j]),last=next.length-1
    const path=ts[j]===6.54
    for(let i=0;i<last;i++){
      const planted=i>4&&ts[j]===5.075
      floor(prev[i],prev[i+1],next[i+1],next[i],planted?0x899d5e:
        i>4&&path?0xd4d0c4:i<2||i>4?0xcac8bc:0xc4c1b6,planted?4:107)
    }
    if(ts[j]>17.91){
      const edge=(u:number,t:number)=>{
        if(u===215)return platform(u,t)
        const inset=ease((u-207.5)/1.7)*(1-ease((u-211)/2.6))
        const p=r.at(u,t,.034+.095*inset)
        p[1]=mix(p[1],courtY,ease((t-28)/7))
        return p
      }
      for(let u=209.75;u<215;u+=.75){
        floor(edge(u,ts[j-1]),edge(u+.75,ts[j-1]),edge(u+.75,ts[j]),edge(u,ts[j]),0xc8c7bb)
      }
    }
    const a=prev[last],b=next[last]
    // Return the exposed side of the apron into the planted bank. The
    // old edge stopped in mid-slope in the oblique view down the street.
    if(ts[j]<=16.4){
      // Ease out past the first big trunk and back to the old shoulder
      // before the next one. The bank above t=8.4 keeps its survey edge.
      const shoulder=(t:number)=>{
        const v=t===3.79?3.644:t===5.075?3.79:t===6.54?5.058:t===6.74?5.258:t
        return r.at(248.55-2.3*ease((t-8.4)/8),v,.037)
      }
      const c=shoulder(ts[j]),d=shoulder(ts[j-1])
      const paving=path||ts[j]<=3.79
      floor(a,b,c,d,paving?0xd4d0c4:0x93a65c,paving?107:4)
      if(ts[j]===16.4)wall(buried(s,b),buried(s,c),c,b,0xab9e8d)
    }else wall(buried(s,a),buried(s,b),b,a,0xb8af9f)
    if(m&&[6.54,10.4,16.4,18.9,22.5,26,29,32,35,41,47.41].includes(ts[j-1]))
      m.beam(lift(prev[2],.004),lift(prev[4],.004),.015,.006,0x98968c)
    prev=next
  }
  function island(label:number){
    const edge=(i:number,west:boolean)=>{
      const v=i/13
      const t=label?6.74+v*15.2:6.74+v*10.38
      const corner=.61*(1-ease(i/1.45)+ease((i-11.55)/1.45))
      const u=label?(west?223.85+corner+.63*(1-ease(v*6)):239.8-9.21*v-corner)
        :(west?215.1+corner:217.82-corner)
      const g=platform(u,t)
      g[1]+=.104
      return g
    }
    for(let i=0;i<13;i++){
      const a=edge(i,true),b=edge(i,false),c=edge(i+1,false),d=edge(i+1,true)
      const mid=(a:P,b:P)=>{
        const [u,,z]=blend(a,b,.5),p=r.project(u,z)
        return lift(platform(p.s,p.t),.123)
      }
      const p=mid(a,b),q=mid(d,c)
      floor(a,p,q,d,0xa2ad66,4);floor(p,b,c,q,0x98a262,4)
      if(m){
        const rim=(a:P,b:P)=>{
          m.quad(lift(a,-.206),lift(b,-.206),b,a,0xb7b6a9,104)
          m.beam(lift(a,-.015),lift(b,-.015),.131,.06,0xd5d1c4)
        }
        rim(a,d);rim(b,c)
        if(i===0){rim(a,p);rim(p,b)}
        if(i===12){rim(d,q);rim(q,c)}
      }
    }
  }
  island(0);island(1)
  if(m){
    // The curb, root beds and path share one support. No hidden second
    // bank underneath the walk. The tactile ribs clear the blue sign.
    for(let j=0;j<21;j++){
      const a=225.62+j*.75,b=a+.75
      const p=platform(a,3.6),q=platform(b,3.6)
      m.quad(lift(p,-.173),lift(q,-.173),q,p,0xbcb9ad,104)
      for(const t of [4.02,4.46,4.87])m.plant(platform(a+.37,t),.343+m.rand()*.166,0)
      m.beam(platform(a,5.075),platform(b,5.075),.112,.075,0xc5c3b6)
      if(j%2===0)m.beam(lift(platform(a,5.075),.004),lift(platform(a,6.54),.004),.012,.006,0xa6a292)
      for(const t of [5.718,5.785,5.852,5.919])
        m.beam(lift(platform(a,t),.006),lift(platform(b,t),.006),.022,.009,0xbcb9a9)
    }
    const p=platform(241.37,3.6),q=r.at(248.55,3.6,.037)
    m.quad(lift(p,-.173),lift(q,-.082),q,p,0xbcb9ad,104)
  }
  // Keep the shallow planted strip behind the parked cars in both
  // the contact and the display pass.
  for(let i=0;i<30;i++){
    const u=210.5+i,low=(v:number)=>lift(platform(v,43.281),.093)
    const a=low(u),b=low(u+1),c=lift(platform(u+1,45.315),.097),d=lift(platform(u,45.315),.097)
    floor(a,b,c,d,0x9ca661,4)
    m?.quad(lift(a,-.101),lift(b,-.101),b,a,0xb1b0a7,104)
    m?.beam(lift(a,-.018),lift(b,-.018),.12,.058,0xcecbc1)
  }
  if(!m)return
  // f0187 and f0189 bound the blue face at 69 × 94 cm. Its right
  // edge recedes towards the lawn. Keep the post clear of tree 4669.
  const [sx,sy,sz]=platform(226.69,4.52)
  const board=wallFrame(sx,sz,.239,.971)
  const sign:Face=(u,v,d)=>board(u,v+sy,d)
  m.pipe(sign(0,0),sign(0,1.892),.036,0xced2ca,7)
  ledge(m,sign,-.356,.356,1.491,.965,.05,.07,0xf4f2df)
  face(m,sign,-.346,.346,1.019,1.963,.094,0x224e81)
  const row=(text:string,y:number,w:number,ink:number)=>
    write?.(m,text,(a,b)=>sign((a-(text.length-1)/2)*w,y-b*w,.106),ink)
  row('温馨提示',1.891,.13,0xf6df91)
  row('右转通往',1.69,.126,0xf6f4e7)
  row('兽医、动科学院',1.524,.084,0xf5de9f)
  row('其他校区',1.367,.134,0xfffeef)
  row('敬请直行',1.195,.132,0xf4db8b)
  // Modest supports on the two pruned island trees, 01:32.
  for(const [u,t] of [[227.84,16.55],[234.89,8.35],[215.99,11.4],[225.86,11.3]]){
    const a=lift(platform(u,t),.18)
    for(let i=0;i<3;i++){
      const f=i*2*Math.PI/3
      m.pipe([a[0]+.74*Math.cos(f),a[1]-.085,a[2]+.74*Math.sin(f)],lift(a,1.28),.023,0x61674d,5)
    }
  }
  const p=platform(238,35.91)
  for(let i=0;i<7;i++){
    const a=platform(212.42+4.19*i,37.49),b=platform(212.42+4.19*i,42.41)
    m.beam(lift(a,.009),lift(b,.009),.074,.012,0xe4dfcc)
  }
  nib(m,p,.457,.127)
}

// Within the court the science wing has open galleries, while the
// veterinary building continues its closed aluminium-framed windows.
function sideGalleries(m:Lot){
  ribbon(m,eastVet,4,7.523,11.83)
  face(m,eastVet,0,30.44,8.71,9.975,.032,0xb58a7b,106)
  ledge(m,eastVet,0,30.44,9.93,.137,.055,.192,0xc6b5a9)
  for(let row=1;row<=8;row++){
    const y=10.68+row*3.48
    for(let bay=0;bay<4;bay++){
      const u=.59+bay*8.124,v=u+7.32
      face(m,gallery,u-.066,v+.066,y+.049,y+.812,.131,0xb17a6b,106)
      face(m,gallery,u,v,y+.812,y+2.622,.137,0x788389,6)
      for(let j=0;j<=6;j++){
        const a=mix(u,v,j/6)
        face(m,gallery,a-.043,a+.043,y+.801,y+2.629,.163,0xdde0d7)
      }
      face(m,gallery,u,v,y+1.888,y+1.969,.166,0xe2ded5)
      face(m,gallery,u-.053,v+.053,y+2.637,y+3.399,.129,0xb07b70,106)
      ledge(m,gallery,u-.079,v+.079,y,.119,.256,.51,0xd2c6b9)
      for(const h of [.175,.46,.742,1.041])
        m.beam(gallery(u,y+h,.478),gallery(v,y+h,.478),.029,h>1?.054:.024,0xc6c6bd)
      for(let j=0;j<=6;j++){
        const a=mix(u,v,j/6)
        m.pipe(gallery(a,y,.478),gallery(a,y+1.06,.478),.016,0xd7d7ce,4)
      }
      if(row===8)ledge(m,gallery,u-.11,v+.11,y+2.879,.184,.291,.66,0xd9d3c9)
    }
  }
  // The wing seen behind the name board is the long WEST-facing
  // gallery, not the short north return. Its rail balusters are already
  // in the survey. Follow their measured 7.624 m pitch and 3.48 m lift.
  const inner=wallFrame(-921.754,-566.165,11.766,67.967)
  for(let row=0;row<9;row++){
    const y=10.64+3.48*row
    for(let i=0;i<6;i++){
      if(row===0&&i===4)continue
      const u=.47+7.624*i,v=u+7.044
      face(m,inner,u+.064,v-.064,y+1.739,y+1.819,.098,0xe1dfd5)
      face(m,inner,u+.061,v-.061,y+2.793,y+2.882,.097,0xdddcd1)
      const d=row===0?.417:1.406
      face(m,inner,u+.019,v-.019,y+1.006,y+1.066,d,0xd6d4cc)
      face(m,inner,u-.075,v+.075,y+3.24,y+3.331,d+.005,0xd5c8ba)
      if(row>0){
        // A 1.4 m balcony and recessed multi-pane openings break the
        // uniform flat side visible behind the brass name in f0169.
        ledge(m,inner,u-.072,v+.072,y+3.16,.174,.724,1.382,0xa18c83)
        for(const a of [u-.044,v+.044])
          ledge(m,inner,a-.104,a+.104,y+1.56,3.196,.724,1.382,0xa26d60)
        for(let j=0;j<6;j++){
          const x=u+.114+j*1.143,z=x+1.05
          if((i+j+row)%4===1){
            face(m,inner,x,z,y+1.306,y+2.767,.108,0x323e40,6)
            m.beam(inner(x,y+2.776,.102),inner(z,y+2.776,.102),.123,.056,0xe0e1d9)
          }
        }
        m.beam(inner(u,y+1.036,d),inner(v,y+1.036,d),.082,.066,0xdadad1)
      }
      if(row===8)ledge(m,inner,u-.221,v+.225,y+3.357,.16,.748,1.63,0xdad3c7)
    }
  }
  for(const u of [7.841,23.07,38.31]){
    m.pipe(inner(u,10.191,.26),inner(u,41.764,.26),.078,0xc9c1b8,6)
    for(let j=0;j<8;j++){
      const h=10.79+3.48*j
      m.pipe(inner(u,h,.26),inner(u,h,.048),.044,0xa19689,5)
    }
  }
  for(const [at,u] of [[gallery,7.81],[gallery,24.12],[eastVet,15.31]] as const){
    m.pipe(at(u,10.408,.213),at(u,41.644,.213),.059,0xb4aea5,6)
    for(let j=1;j<8;j++){
      const h=10.9+3.48*j
      m.pipe(at(u,h,.213),at(u,h,.035),.033,0x79786f,5)
    }
  }
}

// The low ochre block behind the court (01:32–01:34) has a stepped
// facade, a projecting middle bay and grilled lower openings. Its east
// return stops before the existing 8503652 footprint.
function courtAnnex(r:Road,k:Strip){
  const {m,wall,floor}=k
  // Both ends of the parapet break and the window bays can be followed
  // through f0183–0186. Keep the back edge clear of 8503652.
  const at=wallFrame(-939.83,-542.55,-.9791,.20338)
  for(const [u,v,d,top,n] of [[0,7.82,.03,15.38,2],[7.82,20.22,1.22,15.998,2],[20.22,32.22,.04,15.762,3]]){
    const back=-.826
    wall(at(u,8.2,d),at(v,8.2,d),at(v,top,d),at(u,top,d),0xccaf79,106)
    floor(at(u,top,d),at(v,top,d),at(v,top,back),at(u,top,back),0xb29877)
    for(const a of [u,v])wall(at(a,8.2,back),at(a,8.2,d),at(a,top,d),at(a,top,back),0xbc9f71,106)
    wall(at(v,8.2,back),at(u,8.2,back),at(u,top,back),at(v,top,back),0xc1a378,106)
    // Close the gap from the existing outer course to the annex foot.
    // The return on the left stops before the accessible drive.
    const foot=(a:number)=>at(a,courtY,-.03)
    const step=(a:number)=>{
      const p=foot(a),q=r.project(p[0],p[2])
      const base=r.at(q.s,47.41)
      base[1]=courtY
      return base
    }
    floor(step(u),step(v),foot(v),foot(u),0xbdbca9,88)
    if(!m)continue
    ledge(m,at,u-.17,v+.17,top-.066,.177,d,.741,0x9b7051)
    ledge(m,at,u,v,12.645,.161,d+.425,.932,0xcab180)
    for(let i=0;i<n;i++){
      const l=mix(u,v,(i+.5)/n)-.878
      for(const h of [10.257,13.243]){
        face(m,at,l,l+1.756,h,h+1.612,d+.044,0x796a50)
        face(m,at,l+.061,l+1.696,h+.062,h+1.55,d+.061,0x606b6d,6)
        face(m,at,l+.852,l+.905,h,h+1.61,d+.082,0xbdb3a0)
        face(m,at,l,l+1.756,h+1.212,h+1.268,d+.084,0xbdb3a0)
        if(h<12)for(let j=1;j<11;j++)face(m,at,l+.16*j,l+.16*j+.019,h,h+1.61,d+.091,0x55534a)
      }
    }
    if(u===7.82){
      // Three compressors and their short service loops sit on the
      // projecting ledge. The two openings below are behind grilles.
      for(const a of [10.681,11.728,15.997]){
        ledge(m,at,a-.414,a+.414,13.052,.664,d+.411,.45,0xbcb9ac)
        face(m,at,a-.322,a+.139,12.805,13.274,d+.647,0x636561)
        m.pipe(at(a+.327,13.388,d+.437),at(a+.427,14.125,d+.051),.021,0x787368,5)
      }
    }
  }
}

// North verge between the two campuses. End before the unnamed
// house's west return and leave the northern entrance open.
function upperVerge(s:SurfaceData,r:Road,k:Strip){
  const {m,floor}=k
  for(let j=0;j<85;j++){
    const lo=172.5+j*.75,hi=lo+.75
    const p=(u:number,t:number)=>r.at(u,-t,.11)
    const a=p(lo,3.6),b=p(hi,3.6),c=p(hi,3.83),d=p(lo,3.83)
    const e=p(hi,5.6),f=p(lo,5.6)
    floor(a,b,c,d,0xbdbbaf)
    floor(d,c,e,f,0x84984d,4)
    if(!m)continue
    m.quad(buried(s,a),buried(s,b),b,a,0xb5b3aa,104)
    m.quad(buried(s,e),buried(s,f),f,e,0xa3a091,104)
    for(let i=0;i<4;i++)m.plant(p(lo+m.rand()*.747,4.016+i*.427),.397+.159*m.rand(),0)
  }
}

// 01:36–01:43. The high footway overlooks the corrugated eaves. The
// two-metre break in the rail serves the original south entrance.
function lowSide(s:SurfaceData,r:Road,k:Strip){
  const {m,floor,wall}=k
  const at=(u:number,t:number)=>{
    const p=r.at(u,-t)
    const y=r.at(u,-3.6)[1]+.125+.018*(t-3.6)
    // Continue the old verge across the top of the retaining wall,
    // never down onto the first cut terrain cell behind the walk.
    const verge=r.at(u,-Math.min(t,5.6))[1]+.11
    p[1]=mix(verge,y,ease((u-236.25)/1.75))
    return p
  }
  // Short end return behind the old verge. The cut below the last
  // 2.78 m of paving would otherwise be open from its west side.
  const turn=at(236.25,5.6),endPost=at(236.25,8.38)
  wall(lift(turn,-.32),lift(endPost,-2.33),endPost,turn,0x9b998d)
  if(m)m.beam(lift(turn,-.029),lift(endPost,-.029),.098,.057,0xb2b2a6)
  for(let i=236;i<290;i++){
    const u=Math.max(236.25,i),v=i+1
    const a=at(u,3.6),b=at(v,3.6),c=at(v,8.38),d=at(u,8.38)
    if(i<238){
      const p=at(u,5.6),q=at(v,5.6)
      floor(a,b,q,p,0xc5c3b9,88)
      floor(p,q,c,d,0xc5c3b9,88)
    }else floor(a,b,c,d,0xc5c3b9,88)
    if(m){
      m.quad(buried(s,a),buried(s,b),b,a,0xb4b1a4,104)
      if(i%2===0)m.beam(lift(d,.003),lift(a,.003),.013,.006,0x9a9b92)
    }
    if(i===257||i===258)continue
    const low=(p:P):P=>[p[0],i<257?2.25:s.height(p[0],p[2])-.13,p[2]]
    wall(low(d),low(c),lift(c,1.13),lift(d,1.13),-1)
    if(!m)continue
    m.quad(low(d),low(c),c,d,0x999889,104)
    m.beam(lift(d,.057),lift(c,.057),.184,.14,0x9d9b90)
    for(const h of [.219,.994,1.122])m.beam(lift(d,h),lift(c,h),.04,.043,0x4f564c)
    for(let i=0;i<6;i++){
      const p=blend(d,c,i/6),post=i===0&&u%2===0
      m.pipe(lift(p,post?.116:.219),lift(p,post?1.164:.998),post?.028:.015,0x474f48,4)
    }
  }
  // The public threshold used to open straight over the road edge. Fit
  // the descent lengthwise between the moved facade and the abutment.
  const top=at(257,8.38),end=at(259,8.38)
  const start=top[0],stop=start-4.736,lo=-604.872,hi=-603.165
  const high=top[1],step=(high-landingY)/16
  const low=(x:number,z:number):P=>[x,landingY,z]
  const p:P=[start,high,hi],q:P=[end[0],end[1],hi]
  const a:P=[start,high,lo],b:P=[end[0],end[1],lo]
  floor(top,end,q,p,0xcac7ba,88)
  floor(p,q,b,a,0xcac7ba,88)
  for(const [x,z] of [[end,b],[a,b],[top,p]]){
    wall(low(x[0],x[2]),low(z[0],z[2]),z,x,0xadab9c)
    wall(x,z,lift(z,.96),lift(x,.96),-1)
    m?.beam(lift(x,.934),lift(z,.934),.05,.054,0x61665d)
    m?.pipe(x,lift(x,.954),.024,0x676d62,5)
  }
  for(let i=0;i<16;i++){
    const x=mix(start,stop,i/16),z=mix(start,stop,(i+1)/16),h=high-step*(i+1)
    const a:P=[x,h,hi],b:P=[x,h,lo],c:P=[z,h,lo],d:P=[z,h,hi]
    floor(a,b,c,d,0xbebcb0,88)
    wall(a,b,lift(b,step),lift(a,step),0xaaa69d)
    m?.beam(lift(a,-.014),lift(b,-.014),.043,.029,0xdad7cc)
    for(const [l,r] of [[a,d],[b,c]]){
      wall(lift(l,-step),lift(r,-step),lift(r,.955),lift(l,.955+step),-1)
      if(!m)continue
      if(i<15)m.quad(low(l[0],l[2]),low(r[0],r[2]),r,l,0x9e9e94,104)
      for(const d of [.45,.94])m.pipe(lift(l,d+step),lift(r,d),d>.8?.029:.019,0x555d58,6)
      if(i%3===0)m.pipe(l,lift(l,.944+step),.021,0x535853,5)
    }
  }
  floor(low(-963.25,-605.16),low(stop,-605.16),low(stop,-602.314),low(-963.25,-602.314),0xc2bdae,88)
  if(!m)return
  for(const u of [242.15,251.22,262.1,269.2,275.78]){
    const t=u<257?5.224:4.967,center=at(u,t)
    // Whitewashed, fluted root collars with a narrow unpainted stem.
    for(let i=0;i<8;i++){
      const a=i*Math.PI/4
      const p=(r:number,h:number):P=>[center[0]+Math.cos(a)*r,center[1]+h,center[2]+Math.sin(a)*r]
      const foot=p(.59+m.rand()*.157,.065),neck=p(.289,.541),top=p(.226,.978+.226*m.rand())
      m.pipe(foot,neck,.089,0xd6d2c7,5)
      m.pipe(neck,top,.074,0xd9d8cd,5)
      m.pipe(top,p(.211,2.4+.766*m.rand()),.055,0x594b3b,5)
      if(i%3===1)m.pipe(p(.52,1.275),p(.531,4.05),.017,0x65513b,4)
    }
    const point=(i:number)=>{
      const angle=i*Math.PI/6
      return lift(at(u+1.41*Math.cos(angle),t+1.046*Math.sin(angle)),.076)
    }
    for(let i=0;i<12;i++){
      const a=point(i),b=point(i+1)
      m.tri(a,b,lift(center,.104),0x788a47,4)
      m.beam(lift(a,-.033),lift(b,-.033),.086,.083,0xbdbbaf)
      m.plant(blend(a,lift(center,.104),.32),.32+m.rand()*.16,0)
    }
  }
  // Retain the mapped rigid frame. Pick out its seams and white gable
  // against the lower, red-roofed sheds seen beyond it.
  const roof=(x:number,z:number,y:number):P=>[x,y,z]
  for(let i=0;i<=36;i++){
    const x=mix(-962.945,-944.244,i/36)
    for(const [z,w] of [[-604.786,-610.098],[-615.921,-610.51]])
      m.beam(roof(x,z,6.159),roof(x,w,7.252),.041,.056,i%4===0?0x949896:0xc1c4bf)
  }
  m.beam(roof(-963.002,-610.3,7.286),roof(-944.179,-610.3,7.286),.437,.098,0xdae0d9)
  for(const x of [-962.97,-944.192]){
    const peak=roof(x,-610.305,7.223),east=roof(x,-604.813,6.132),west=roof(x,-615.879,6.132)
    if(x< -950)m.tri(west,east,peak,0xe3e0d4,106)
    else m.tri(east,west,peak,0xe3e0d4,106)
    for(const p of [west,east])m.beam(p,peak,.128,.131,0x797f7b)
    m.beam(west,east,.096,.156,0xb4b7b1)
  }
  const south=wallFrame(-962.6,-605.19,1,0)
  ledge(m,south,-.31,18.31,6.083,.158,.407,.111,0xd0d1c7)
  for(const x of [.048,3.017,12.12,15.057]){
    face(m,south,x,x+2.868,3.145,5.961,.424,0x4a5150,6)
    ledge(m,south,x-.039,x+.18,4.436,3.203,.457,.169,0xd5d5cc)
    face(m,south,x+.193,x+2.831,5.433,5.513,.445,0x9a9f9c)
    face(m,south,x+1.37,x+1.41,3.238,5.483,.451,0x75817b)
  }
  // The east gable has deep reveals between the cream posts.
  const gable=wallFrame(-944.414,-605.07,0,-1)
  for(let i=0;i<4;i++){
    const a=.071+2.609*i
    face(m,gable,a,a+2.608,2.747,6.021,.143,i===1?0x333d3c:0x394343)
    ledge(m,gable,a-.074,a+.104,4.4,3.394,.231,.167,0xe7e4da)
    if(i===3)ledge(m,gable,a+2.536,a+2.717,4.4,3.394,.231,.167,0xe7e4da)
    face(m,gable,a+.118,a+2.528,5.494,5.571,.157,0x787b6f)
  }
  ledge(m,gable,-.272,10.806,6.039,.134,.237,.174,0xf1eee3)
}

// The low red eave and rolled metal bay beyond the white gable remain
// visible between the trunks in frames 192–199. Keep a clear passage below
// them. Neither roof serves as an alternative road level.
function coveredYard(s:SurfaceData,k:Strip){
  const {m,floor,wall}=k
  const x0=-959.86,x1=-935.79,near=-616.28,far=-622.91
  const roof=(x:number,j:number):P=>[x,[6.311,6.852,6.404][j],[near,-619.438,far][j]]
  const post=(p:P)=>{
    const [x,y,z]=p,bottom=s.height(x,z)-.12
    const a:P=[x-.079,bottom,z],b:P=[x+.079,bottom,z]
    wall(a,b,[b[0],y,z],[a[0],y,z],-1)
    m?.pipe([x,bottom,z],p,.082,0xada99c,6)
  }
  // f0192–0198. The white ridge in the far court runs diagonally over
  // the two lower workshop roofs. Keep their doors and the nearer stair.
  const east:P=[-958.903,8.165,-629.779],west:P=[-971.442,8.165,-642.408]
  const eave=(p:P,side:number):P=>[p[0]+4.353*side,6.313,p[2]-4.322*side]
  for(const p of [east,west]){
    const a=eave(p,-1),b=eave(p,1)
    wall(a,b,p,a,0xe5e4db,106)
    m?.beam(lift(a,-.048),lift(b,-.048),.124,.17,0x978e7b)
    for(const q of [a,b])m?.beam(q,p,.088,.093,0x817e72)
  }
  for(const side of [-1,1]){
    const a=eave(east,side),b=eave(west,side)
    floor(a,b,west,east,0xe1e2db,106)
    for(let i=0;i<=4;i++)post(blend(a,b,i/4))
    if(!m)continue
    m.beam(a,b,.135,.158,0x908b7f)
    for(let i=1;i<32;i++){
      const k=i/32
      m.beam(lift(blend(a,b,k),.019),lift(blend(east,west,k),.019),.032,.048,0xbbc0b6)
    }
  }
  m?.beam(east,west,.147,.114,0xc6c9bd)
  for(let j=0;j<2;j++){
    for(let i=0;i<8;i++){
      const a=mix(x0,x1,i/8),b=mix(x0,x1,(i+1)/8)
      const p=roof(a,j),q=roof(b,j),u=roof(b,j+1),v=roof(a,j+1)
      const pale=i<4
      floor(p,q,u,v,pale?0xd7d8cc:0x9e5250,106)
      if(j===0){
        post(p)
        if(i===7)post(q)
      }
      if(!m)continue
      for(let r=0;r<8;r++)
        m.beam(lift(blend(p,q,r/8),.019),lift(blend(v,u,r/8),.019),.032,.044,pale?0xbec1b8:0xc27a69)
      if(j===0){
        m.beam(lift(p,-.049),lift(q,-.049),.148,.148,pale?0xcecfc2:0x9c6559)
        m.beam(lift(p,-.235),lift(q,-.235),.126,.273,0x544c44)
        m.beam(lift(p,-.667),lift(q,-.667),.065,.069,0x7c7566)
        for(const a of [p,blend(p,q,.5)])
          m.pipe(lift(a,-.187),lift(a,-.693),.03,0x6b6559,5)
      }
      m.beam(lift(v,.026),lift(u,.026),.118,.054,0xb69584)
    }
  }
  // A shallow barrel vault ends the covered bay. It stands clear of the
  // survey trees on both long edges and of 653660506.0 to the northeast.
  const arc=(i:number,z:number):P=>{
    const t=Math.PI*i/16
    return [-932.906-2.882*Math.cos(t),6.065+1.392*Math.sin(t),z]
  }
  for(let i=0;i<16;i++){
    const a=arc(i,near),b=arc(i+1,near),c=arc(i+1,far),d=arc(i,far)
    floor(a,b,c,d,i%2===0?0xc2c8c7:0xb3bab7,106)
    if(i===0){post(a);post(d)}
    if(i===15){post(b);post(c)}
    if(!m)continue
    m.beam(a,d,.036,.049,0xd9dad3)
    for(let j=0;j<=4;j++)m.beam(blend(a,d,j/4),blend(b,c,j/4),.048,.081,0x777e7c)
  }
}

// The vehicle sampler uses the very same contacts as walking and probing.
// Exclude the main carriageway before touching the local support pages.
export function pavement(s:SurfaceData,x:number,z:number){
  if(x< -1174||x> -908||z< -613||z> -532)return
  const dz=z+578.75+(x+1055.76)*(x< -1055.76?.16481:.1364)
  if(Math.abs(dz)<2.26||dz< -27.5||dz>(x>=-1043&&x<=-994?24:19.2)&&(x< -992||x> -941||dz>52.8))return
  const levels=s.levels(x,z),base=s.height(x,z)
  for(let j=levels.length-1;j>=0;j--){
    const {id,y}=levels[j]
    if(y<=base||!id.startsWith('surface.hs2-vet-')||!id.includes('-deck'))continue
    // Roofs are valid cast targets, never a second carriageway level.
    if(id.startsWith('surface.hs2-vet-canopy-')||id.startsWith('surface.hs2-vet-clinic-')&&y>14||
      id.startsWith('surface.hs2-vet-science-')&&y>15)continue
    return y
  }
}

export function build(s:SurfaceData,lot:Address,place?:Place,write?:Write){
  if(place){
    // The east end now crosses x=-992. Keep the original page keys
    // and include its shifted wall and roof in the adjacent lookup.
    const west=s.pages.get(s.cell(-995,-568)),east=s.pages.get(s.cell(-989,-568))
    if(west&&east)for(const part of west){
      if(part.kind!=='wall-ground'&&part.kind!=='wall-walls'&&
        part.kind!=='hsreal-roof-8503653'&&part.kind!=='hsreal-rim-8503653')continue
      if(!east.includes(part))east.push(part)
    }
    // Preserve the key of the source tile but also index the new footprint.
    const row=s.pages.get(s.cell(-1078.935,-579.305))?.find(item=>item.key===socket)
    const target=s.pages.get(s.cell(-1080.08,-570.22))
    if(row&&target&&!target.includes(row))target.push(row)
    // Some wall and roof triangles cross the z=-608 page edge. Keep
    // the original navigation/contact identifiers in both adjacent cells.
    for(const x of [-962,-947]){
      const near=s.pages.get(s.cell(x,-602)),deep=s.pages.get(s.cell(x,-611))
      if(near&&deep)for(const row of near){
        if(row.kind!=='wall-ground'&&row.kind!=='wall-walls'&&!row.kind.includes('45b2af78'))continue
        if(!deep.includes(row))deep.push(row)
      }
    }
  }
  const r=onRoad(s,'871350035.0')
  const strip=(u:number,t:number,id:string,title:string)=>{
    const m=lot(r.at(u,t),title)
    if(m)m.finishKind=105
    return section(m,place,id)
  }
  const west=strip(54,-10,'west','紫薇西路 · 西坡石驳岸与车棚')
  const [,westLip]=northBank(s,r,west,28,59.57)
  entryArm(r,west)
  const bank=strip(101,5,'bank','紫薇西路 · 医院对面石墙和不锈钢栏')
  southBank(s,r,bank)
  bank.settle()
  const fore=strip(121,-10,'hospital','动物医院 · 花岗岩步道、树池及上院坡口')
  const [eastLip]=northBank(s,r,fore,70.95,172.5)
  if(fore.m){
    clinicStripes(fore.m,r)
    // The reverse of the plate faces the west approach. Two stainless
    // bands attach it to the existing lamp, above the stone coping.
    const plate=wallFrame(-1106.073,-575.916,-.278,.961)
    ledge(fore.m,plate,-.201,.201,10.543,.813,0,.026,0x959a98)
    for(const h of [10.258,10.802]){
      const foot:P=[-1106.152,h,-575.913]
      fore.m.pipe(lift(foot,-.018),lift(foot,.018),.086,0x656963,9)
      fore.m.beam(plate(-.188,h,.024),plate(.188,h,.024),.027,.025,0x767b77)
    }
  }
  westDrive(s,r,west,westLip,eastLip)
  west.settle()
  planter(s,fore,-1087.77,-580.7,10.536)
  fore.settle()
  const lobby=strip(132,-18,'clinic','华南农业大学动物医院 · 门厅与东翼')
  hospitalFront(lobby,write)
  lobby.settle()
  const spaces=strip(178,8,'garage','兽医学院 · 地库岔口与内退停车带')
  layBy(s,r,spaces)
  upperVerge(s,r,spaces)
  vetFront(spaces)
  spaces.settle()
  if(spaces.m)roadSigns(spaces.m,r,write)
  const yard=strip(225,24,'science','动物科学学院与兽医学院 · 院路、绿岛及院末配楼')
  forecourt(s,r,yard,write)
  courtAnnex(r,yard)
  if(yard.m)sideGalleries(yard.m)
  yard.settle()
  const college=strip(245,16,'college','动物科学学院 · 西端玻璃梯塔与竖排院名')
  scienceFront(college,write)
  college.settle()
  const east=strip(263,-8,'rail','紫薇西路 · 低屋顶、临坡栏杆与下院入口')
  lowSide(s,r,east)
  east.settle()
  const sheds=strip(252,-20,'canopy','紫薇西路 · 低院后檐与弧形金属棚')
  coveredYard(s,sheds)
  sheds.settle()
}
