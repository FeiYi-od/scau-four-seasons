// SPDX-License-Identifier: MIT
// Huashan 19, south-facing rooms on the north bank of West Lake.
// Coordinates below are the front chords of hsbank-614119145-0. They
// preserve its offsets at the two end wings and its unusual half bays.
import type {BufferGeometry,Group,Mesh} from 'three'
import {approaches19,ground19,walkway19,eave19,mast19,bridgeMast19,level19,pitch19,recess19,station19} from '../content/huashanNineteen'
import type {Lot} from './xiyuanWest'
import type {Point as P} from '../content/xiyuanWest'
import {parkingFloors19,westVerge19} from '../content/huashanNineteen'

type Pair=readonly [number,number]
type Lettering=(m:Lot,text:string,at:(u:number,v:number)=>P,ink:number,vertical?:boolean)=>void
const wings=[
  {a:-1336.607,b:-1318.779,z:-366.948,h:.022,n:5,rail:[
    [-1336.609,-365.638],[-1334.270,-365.502],[-1331.932,-365.499],[-1329.593,-365.629],
    [-1327.254,-365.493],[-1324.916,-365.490],[-1322.577,-365.621],[-1320.823,-365.581],[-1319.069,-365.616]
  ]},
  {a:-1318.779,b:-1270.538,z:-365.165,h:.067,n:12,rail:[
    [-1318.781,-363.855],[-1316.101,-363.676],[-1313.421,-363.673],[-1310.741,-363.844],
    [-1308.061,-363.665],[-1305.381,-363.662],[-1302.700,-363.833],[-1300.021,-363.654],
    [-1297.341,-363.650],[-1294.660,-363.822],[-1291.980,-363.643],[-1289.300,-363.639],
    [-1286.620,-363.810],[-1283.940,-363.632],[-1281.260,-363.628],[-1278.580,-363.799],
    [-1275.900,-363.621],[-1273.220,-363.617],[-1270.540,-363.788]
  ]},
  {a:-1270.528,b:-1251.400,z:-367.612,h:.033,n:5,rail:[
    [-1270.243,-366.302],[-1267.731,-366.144],[-1265.219,-366.139],[-1262.707,-366.289],
    [-1260.195,-366.131],[-1257.683,-366.126],[-1255.170,-366.276],[-1253.286,-366.229],[-1251.402,-366.269]
  ]}
] as const
const oldZ=(a:readonly Pair[],x:number)=>{
  const i=a.findIndex(([u])=>u>=x)
  if(i===0)return a[0][1]
  if(i<0)return a[a.length-1][1]
  const [u,v]=a[i-1],[s,h]=a[i]
  return v+(h-v)*(x-u)/(s-u)
}
// Use the bay end and the measured intermediate chord to recover the
// shallow arc. End wings finish with a half span instead of a complete bay.
const railZ=(a:readonly Pair[],x:number)=>{
  const i=a.findIndex(([u])=>u>=x)
  if(i<=0)return oldZ(a,x)+.023
  const lo=Math.floor((i-1)/3)*3,hi=Math.min(lo+3,a.length-1)
  const [u,v]=a[lo],[h,z]=a[hi],[q,g]=a[lo+1]
  const r=(q-u)/(h-u),s=(x-u)/(h-u)
  const rise=(g-v-r*(z-v))/(4*r*(1-r))
  return v+s*(z-v)+4*rise*s*(1-s)+.023
}
const tile=0xe0dfd6,white=0xeeeae1,rose=0xc6a788,steel=0x989e99
const treated=new WeakSet<BufferGeometry>()
// Preserve the original window openings and slab footprint. Only the
// infill of the front balcony is lowered, leaving the horizontal rails,
// glass and room dividers in place. The existing guard collision stands.
const finishedLamp=new WeakSet<BufferGeometry>()
function originalLamp19(root:Group){
  const o=root.getObjectByName('hsbank-lamp-0') as Mesh|undefined
  if(!o?.isMesh||finishedLamp.has(o.geometry))return
  const g=o.geometry,idx=g.index,p=g.getAttribute('position')
  if(!idx||p.count!==1440||idx.count!==2400)return
  if(Math.abs(p.getX(360)+1278.04)>.72||Math.abs(p.getZ(360)+354.84)>2.04)return
  if(Math.abs(p.getX(720)+1247.5)>1.02||Math.abs(p.getZ(720)+362.82)>2.04)return
  const ids:number[]=[]
  for(let i=0;i<idx.count;i+=3){
    const a=idx.getX(i),b=idx.getX(i+1),c=idx.getX(i+2)
    if(Math.min(a,b,c)>=360&&Math.max(a,b,c)<1080)continue
    ids.push(a,b,c)
  }
  if(ids.length!==1200)return
  const clone=g.clone()
  clone.setIndex(ids)
  o.geometry=clone;finishedLamp.add(clone)
}
function whiteLamp19(m:Lot,curved=false){
  const [x,y,z,h]=curved?bridgeMast19:mast19
  const a=curved?.411:.186,b=curved?.912:.9825
  const p=(u:number,r:number,v=0):P=>[x-a*u+b*v,y+r,z-b*u-a*v]
  const paint=0xd9dad5
  m.finishKind=105
  m.pipe(p(0,-.24),p(0,.072),.139,0xb8b7ac,12,true)
  m.pipe(p(0,.042),p(0,1.186),.091,paint,12,true)
  m.pipe(p(0,1.183),p(0,3.245),.064,paint,12,true)
  m.pipe(p(0,3.241),p(0,h+(curved?.026:.18)),.048,paint,10,true)
  for(const r of [1.18,3.23,h-.29,h-.065])m.pipe(p(0,r),p(0,r+.025),r<2?.096:.058,0xb7b9b3,10)
  if(curved){
    const q=(i:number)=>p(-.265*Math.sin(i*Math.PI/10),h-.26+.26*Math.cos(i*Math.PI/10))
    for(let i=0;i<10;i++)m.pipe(q(i),q(i+1),.027,0xc4c6c5,8)
    m.pipe(p(0,h-.54),p(.28,h-.55),.015,0xb7b9b1,7)
    m.pipe(p(0,h),p(1.32,h+.46),.026,0xc7cbc3,8)
    m.beam(p(1.29,h+.44),p(1.776,h+.603),.165,.097,0x9c9c94)
    m.beam(p(1.31,h+.387),p(1.708,h+.522),.122,.035,0xe4e4d7)
    return
  }
  m.pipe(p(0,h),p(1.442,h+.168),.027,0xbabeb9,8,true)
  m.pipe(p(.018,h-.126),p(.267,h+.031),.018,0xb4b8b6,7)
  m.beam(p(1.313,h+.144),p(1.831,h+.218),.171,.086,0x9b9e9b)
  m.beam(p(1.354,h+.09),p(1.78,h+.151),.136,.032,0xe2dfcf)
  for(let i=0;i<4;i++)m.pipe(p(1.357+.076*i,h+.116+.01*i,-.092),p(1.357+.076*i,h+.166+.01*i,-.092),.009,0x636663,5)
}
export function dorm19Finish(root:Group){
  originalLamp19(root)
  const o=root.getObjectByName('hsbank-614119145-0') as Mesh|undefined
  if(!o?.isMesh)return
  if(treated.has(o.geometry))return
  const g=o.geometry.clone(),p=g.getAttribute('position'),c=g.getAttribute('color')
  if(!c||p?.count!==49985||g.index?.count!==74661)return
  // Remove the two surplus gallery runs from this specific online mesh.
  // Keep the roof slopes, end returns, roof tanks, tower, the three lower
  // room bands and every ground opening. Leave the signed source untouched.
  const faces:number[]=[]
  for(let k=0;k<g.index.count;k+=3){
    const a=g.index.getX(k),b=g.index.getX(k+1),d=g.index.getX(k+2)
    const lo=Math.min(p.getY(a),p.getY(b),p.getY(d)),hi=Math.max(p.getY(a),p.getY(b),p.getY(d))
    const terrace=Math.abs(lo-10.96)<.001&&Math.abs(hi-10.96)<.001
    if(lo>=7.806&&hi<14.415&&!terrace)continue
    faces.push(a,b,d)
  }
  g.setIndex(faces)
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),z=p.getZ(i),y=p.getY(i)
    p.setXYZ(i,x,level19(y),station19(x,z))
    if(z< -369.1)continue
    const ink=Math.round(c.getX(i)*255)*65536+Math.round(c.getY(i)*255)*256+Math.round(c.getZ(i)*255)
    const w=wings.find(s=>x>=s.a-.008&&x<=s.b+.008)
    if(!w)continue
    if(ink===0x9d473a)c.setXYZ(i,.626,.462,.308)
    else if(ink===0xe0a18e||ink===0x6c5a2c||ink===0x791f16||ink===0x2f4661)c.setXYZ(i,.445,.392,.306)
    else if(ink===0x574638)c.setXYZ(i,.318,.321,.30)
    else if(ink===0xb54836)c.setXYZ(i,.734,.703,.62)
    else if(ink===0x698074)c.setXYZ(i,.552,.544,.505)
    else if(ink===0x1d2222)c.setXYZ(i,.332,.343,.32)
    else if(ink===0x243841)c.setXYZ(i,.221,.213,.174)
    else if(ink===0x0a1218)c.setXYZ(i,.133,.138,.118)
    else if(ink===0x0f191e)c.setXYZ(i,.125,.132,.116)
    else if(ink===0x09141b)c.setXYZ(i,.064,.069,.058)
    else if(ink===0x162329)c.setXYZ(i,.113,.118,.105)
    const level=(y+1.64)/3.15,j=Math.floor(level+.001)
    if(j<0||j>4||Math.abs(z-oldZ(w.rail,x))>.04)continue
    const h=y+1.64-j*3.15
    if((ink===0xd0c2ad||ink===0xe9e0cc||ink===0x1d2222)&&
       (Math.abs(h-.56)<.004||Math.abs(h-.625)<.004))p.setY(i,level19(y-.473))
  }
  p.needsUpdate=true;c.needsUpdate=true
  g.computeBoundingBox();g.computeBoundingSphere()
  o.geometry=g
  treated.add(g)
}

// A paired metal outdoor unit, with its bracket, four feet, three-sided
// louvre and two fan rings, mounted only on the external tiled pier.
function condenser(m:Lot,p:(x:number,y:number,z:number)=>P,x:number,y:number,ink:number){
  const u=(s:number,h:number,d:number)=>p(x+s,y+h/(y> -1.64?pitch19:1),d)
  const panel=(a:number,b:number,l:number,h:number,d:number,c:number)=>
    m.quad(u(a,l,d),u(b,l,d),u(b,h,d),u(a,h,d),c)
  m.box(u(0,0,.249),.785,.594,.384,ink)
  const eye=(i:number,r:number,d:number)=>u(-.068+r*Math.cos(i*Math.PI/8),r*Math.sin(i*Math.PI/8),d)
  for(let i=0;i<16;i++){
    m.tri(eye(i,.221,.447),eye(i+1,.221,.447),u(-.068,0,.447),0x575d5b)
    m.quad(eye(i,.215,.456),eye(i,.237,.445),eye(i+1,.237,.445),eye(i+1,.215,.456),i<8?0x929b96:0xbec2b8)
    m.tri(eye(i,.039,.463),eye(i+1,.039,.463),u(-.068,0,.463),0xb4b7ae)
  }
  for(let j=-3;j<=3;j++){
    const h=.055*j,a=Math.sqrt(.216**2-h*h)
    panel(-.068-a,-.068+a,h,h+.008,.458,0xb6bbb8)
  }
  for(const s of [-.397,.397]){
    for(let j=0;j<6;j++){
      const h=.067*j-.205
      m.quad(u(s,h,.091),u(s,h,.33),u(s,h+.042,.33),u(s,h+.042,.091),0x646c68)
    }
  }
  panel(.191,.202,-.288,.286,.447,0xaaa89c)
  panel(.24,.348,.16,.212,.448,0x709099)
  for(const a of [-.273,.273]){
    m.beam(u(a,-.341,-.106),u(a,-.341,.457),.042,.038,0x656862)
    m.beam(u(a,-.536,-.022),u(a,-.35,.367),.026,.035,0x686964)
    panel(a-.031,a+.031,-.341,-.255,.395,0x777573)
  }
}
// Low-poly laundry with a short dark side return. Each row remains
// behind the sill and projects no farther than the existing balcony.
function line(m:Lot,x:number,y:number,z:number,n:number){
  const p=(u:number,h:number,d=0):P=>[x+u,y+h,z+d]
  m.beam(p(-1.51,0,-.16),p(1.51,0,-.16),.032,.028,steel)
  for(let i=0;i<n;i++){
    const u=(i-(n-1)*.5)*.4+.072*(m.rand()-.5),d=m.rand()*.193-.254
    const ink=[0xbabdba,0x484e57,0xedece2,0x303339,0x354454,0xb9c5ca,0x625f57,0x1e2428,0xecddd2,0x9c9182,0x777c78][Math.floor(m.rand()*11)]
    const a=.173+.068*m.rand(),b=.63+.61*m.rand()
    m.tri(p(u,-.006,-.17),p(u-a,-.108,d),p(u+a,-.108,d),ink)
    if(i%4===3){
      for(const q of [-1,1])m.quad(p(u,-.108,d),p(u+q*a,-.108,d),p(u+q*a*.98,-b-.231,d+.029),p(u+q*.025,-b-.242,d+.037),ink)
      continue
    }
    m.quad(p(u-a,-.108,d),p(u-a*.84,-b,d+.032),p(u+.014,-b-.015,d+.063),p(u+.008,-.106,d+.019),ink)
    m.quad(p(u+.008,-.106,d+.019),p(u+.014,-b-.015,d+.063),p(u+a*.91,-b+.019,d),p(u+a,-.108,d),ink)
    for(const v of [-1,1]){
      if(i%3!==2)m.quad(p(u+v*a,-.106,d),p(u+v*(a+.045),-.26,d),p(u+v*.14,-.29,d),p(u+v*.097,-.143,d+.021),ink)
      m.quad(p(u+v*a,-.108,d),p(u+v*(v>0?a*.91:a*.84),-b,d+.016),p(u+v*a*.83,-b,d-.086),p(u+v*a*.83,-.108,d-.086),ink)
    }
  }
}

// The west stair landings are a half-flight above the room slabs. Their
// centre heights are read from the 86, 87 and 88 second shots. In front
// of each window is a short grill, five rails and a white tiled pier.
function westStair19(m:Lot){
  const w=wings[0],x=-1324.1266,z0=railZ(w.rail,x)-recess19(x)
  const p=(a:number,y:number,d=0):P=>[x+a,y,z0-.034*a+d]
  const panel=(a:number,b:number,y:number,h:number,d:number,c:number,kind=106)=>
    m.quad(p(a,y,d),p(b,y,d),p(b,h,d),p(a,h,d),c,kind)
  const post=0xe4e4d9,low=-5.298
  panel(-1.676,1.676,low,9.434,.234,0xc2bfb3)
  for(const sign of [-1,1]){
    const u=1.573*sign
    m.box(p(u,2.091,.345),.265,14.779,.42,post)
    panel(u-.139,u+.139,low,9.731,.585,tile)
    m.quad(p(u+.135*sign,low,.128),p(u+.135*sign,low,.584),p(u+.135*sign,9.38,.584),p(u+.135*sign,9.38,.128),tile)
  }
  const levels=[-2.71,.685,4.12,7.583]
  for(let i=0;i<4;i++){
    const h=levels[i],floor=h-.535,soffit=i<3?levels[i+1]-.957:9.434
    panel(-1.47,1.47,floor,soffit,.256,i===0?0x62675c:0x6c6d65,105)
    if(i===0){
      panel(-1.474,1.474,low,floor+.02,.352,tile)
      panel(-1.411,1.412,-1.429,-.54,.285,0xa69e74,105)
      for(let k=0;k<24;k++){
        const u=-1.384+k*.12
        panel(u-.012,u+.012,-3.21,-.39,.314,0xb8b5a5,105)
      }
    }else{
      panel(-1.435,.025,floor+.092,soffit-.291,.287,i===1?0x92a38d:0xd4d4cc,105)
      panel(.04,1.443,floor+.013,soffit-.055,.324,0xb5b5a9,105)
      panel(-1.437,1.434,soffit-.248,soffit,.333,0xaaa89d)
      for(let k=0;k<3;k++){
        const q=-1.243+k*.578
        panel(q,q+.054,floor+.06,soffit-.21,.34,0x787971,105)
      }
      if(i===1){
        for(const [u,c] of [[-1.028,0x46514e],[-.762,0x363d40],[-.477,0x323536]]){
          m.quad(p(u-.115,floor+.115,.364),p(u+.125,floor+.114,.364),p(u+.096,floor+1.771,.36),p(u-.085,floor+1.806,.369),c,105)
        }
      }
    }
    panel(-1.463,1.465,floor-.416,floor+.067,.473,post)
    panel(-1.475,1.479,floor-.383,floor-.318,.489,0xbfbdb0)
    m.beam(p(-1.467,floor+.057,.377),p(1.459,floor+.057,.377),.232,.088,white)
    for(const rise of [.255,.448,.641,.834,1.027]){
      m.pipe(p(-1.458,floor+rise,.452),p(1.458,floor+rise,.452),rise>1?.025:.018,0xd4d5cb,6)
    }
    m.box(p(0,h,.495),1.016,1.077,.218,post)
    panel(-.519,.519,h-.535,h+.531,.641,tile)
    m.beam(p(-.53,h+.483,.51),p(.53,h+.483,.51),.303,.105,white)
    if(i===1){
      const q=(n:number)=>p(.327*Math.cos(n*Math.PI/14),h+.327*Math.sin(n*Math.PI/14),.652)
      for(let j=0;j<28;j++)m.tri(q(j),q(j+1),p(0,h,.652),0xa5bac4,105)
    }
  }
  panel(-1.442,1.447,9.423,10.643,.448,0xcbb298)
  m.beam(p(-1.745,12.134,.293),p(1.745,12.134,.293),.711,.121,white)
}
// Three clipped hedges beside the west entrance. Their outlines can be
// followed across 86–88 s. Reuse the low hedge kit, never a tree instance.
function entryShrubs19(m:Lot){
  const s=m.grade.surface
  for(const [x,z,rx,rz,tall] of [
    [-1323.48,-366.77,1.374,.639,.94],
    [-1320.38,-366.21,.763,.644,1.78],
    [-1317.98,-365.76,.762,.658,1.74]
  ]){
    const y=s.height(x,z)+.024
    const centre:P=[x,y,z]
    if(tall>1){
      m.pipe(centre,[x+.034,y+1.04,z-.013],.044,0x675b48,7)
      for(const sign of [-1,1])m.pipe([x,y+.404,z],[x+.343*sign,y+.891,z+.12],.026,0x715e41,6)
    }
    for(let k=0;k<3;k++){
      const n=k===2?4:tall>1?10:14
      for(let i=0;i<n;i++){
        const phase=i*2*Math.PI/n+k*.68
        const t=k===2?.21:k===0?.703:.91
        const a=x+rx*t*Math.cos(phase),b=z+rz*t*Math.sin(phase)
        const base=tall>1?[.34,.64,.849][k]:[-.033,.109,.162][k]
        m.plant([a,y+base,b],(tall>1?.94:.76)*(.923+.137*m.rand()),3)
      }
    }
  }
}

export function dorm19(m:Lot,letters:Lettering){
  const old=m.finishKind
  whiteLamp19(m)
  whiteLamp19(m,true)
  westStair19(m)
  const down=(p:P):P=>[p[0],p[1]-.345,p[2]]
  approaches19(m.grade.surface,(a,b,c,d,border)=>{
    m.quad(a,b,c,d,border?0xb5afa0:0xc9c2af,104)
    if(!border)return
    const u=border>0?b:a,v=border>0?c:d
    m.quad(u,v,down(v),down(u),0xa39e93,104)
  })

  const mix=(a:P,b:P,t:number):P=>[a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1]),a[2]+t*(b[2]-a[2])]
  const up=(p:P):P=>[p[0],p[1]+.007,p[2]]
  parkingFloors19(m.grade.surface,(a,b,c,d,lip)=>{
    m.quad(a,b,c,d,lip?0xb5b1a3:0xbebaae,104)
    if(lip){
      const [x,y]=lip===-2?[a,d]:lip===2?[b,c]:lip<0?[a,b]:[d,c]
      m.quad(x,y,[y[0],y[1]-.91,y[2]],[x[0],x[1]-.91,x[2]],0x938e81,104)
      m.beam(up(x),up(y),.113,.046,0xb3afa2)
    }
    m.quad(up(a),up(b),up(mix(b,c,.026)),up(mix(a,d,.026)),0x938d80,104)
    m.quad(up(a),up(mix(a,b,.023)),up(mix(d,c,.023)),up(d),0xa5a196,104)
  })
  let course=0
  walkway19(m.grade.surface,(a,b,c,d,j)=>{
    if(j===0)course++
    const ink=j<2?0xb2ada1:j===2?0x948e83:j===3?0xc7c4b9:j===4?0xc8c3b4:0xb2ac9c
    m.quad(a,b,c,d,ink,j<2?107:104)
    if(j===4){
      for(let k=1;k<4;k++){
        const p=k/4
        m.quad(up(mix(a,d,p-.003)),up(mix(b,c,p-.003)),up(mix(b,c,p+.003)),up(mix(a,d,p+.003)),0xaaa798,104)
      }
      m.quad(up(a),up(mix(a,b,.016)),up(mix(d,c,.016)),up(d),0xaca797,104)
    }
    if(j===3&&course%2===0)m.quad(up(a),up(mix(a,b,.023)),up(mix(d,c,.023)),up(d),0x8e8b82,104)
    if(j===5)m.quad(c,d,down(d),down(c),0x9c9586,104)
  })
  ground19(m.grade.surface,(a,b,c,d,stone)=>{
    m.quad(a,b,c,d,stone?0xbdb9aa:0x95ae66,stone?104:4)
    if(stone===2||stone===-2)m.quad(a,d,down(d),down(a),0x938f81,104)
    if(stone>0)m.quad(b,c,down(c),down(b),0x938f81,104)
  })
  for(const [side,w] of wings.entries()){
    const {a,b,z,h,n,rail}=w,width=(b-a)/n
    const at=(x:number,y:number,d=0):P=>[x,level19(y),z+h*(x-a)/(b-a)+d-recess19(x)]
    const edge=(x:number,y:number,d=0):P=>[x,level19(y),railZ(rail,x)+d-recess19(x)]
    const panel=(fn:typeof at,x:number,u:number,y:number,v:number,d:number,c:number,k=106)=>
      m.quad(fn(x,y,d),fn(u,y,d),fn(u,v,d),fn(x,v,d),c,k)
    const entry=side===0?-1327.692:side===1?-1292.959:-1260.962
    // Cladding and reveals are fitted to the signed 3.15 m storey spacing.
    for(let i=0;i<n;i++){
      const l=a+width*i,r=l+width,x=(l+r)*.5
      const doorway=Math.abs(x-entry)<1.38
      m.finishKind=106
      panel(at,l,r,-5.07,-2.007,.014,rose)
      panel(at,l,r,-5.51,-4.79,.021,0xacaa9f,104)
      panel(at,l,l+.205,-5.36,-2.003,.091,tile)
      panel(at,r-.204,r,-5.36,-2.003,.091,tile)
      m.finishKind=105
      if(side===0&&i===2||side===2&&i<2){
        // Both outer approaches end under a shaded gallery. The entrance
        // recess extends from the front column line to the native shell.
        const u=side===0?entry:x,span=side===0?1.338:width*.5-.079
        const back=side===0?.335:.38
        panel(at,u-span,u+span,-4.785,-2.071,back,0x262b2b,105)
        panel(at,u-span+.12,u+span-.12,-3.86,-2.362,back+.018,side===0?0x485b38:0x191b1c,105)
        if(side===2){
          panel(at,u-span+.061,u+span-.092,-5.174,-4.71,back+.017,0x3c3c31,105)
          panel(at,u-.45,u+.25,-4.082,-2.924,back+.041,0x52584d,105)
          for(const d of [-.588,.293,.711])m.box(at(u+d,-3.416,back+.103),.083,2.506,.145,0x373e37)
          for(const d of [.53,.772])m.beam(at(u-span,-2.202,d),at(u+span,-2.202,d),.041,.082,0x676762)
        }
        if(side===0){
          for(let t=0;t<7;t++){
            const y=-4.702+.15*t
            panel(at,u-span+.23,u+span-.13,y,y+.022,back+.059,0x81847c,105)
          }
        }
        for(const sign of [-1,1]){
          const v=u+sign*span
          m.quad(at(v,-4.79,back),at(v,-4.79,1.363),at(v,-2.05,1.363),at(v,-2.05,back),0xa39a88)
          m.box(at(v,-3.477,1.286),.168,2.718,.207,tile)
          if(side===0){
            const box=(h:number,d:number):P=>at(v+sign*.014,h,d)
            m.pipe(box(-2.47,1.433),box(-2.057,1.433),.019,0x977544,6)
            m.pipe(box(-2.614,1.433),box(-2.304,1.433),.208,0xa8543b,12,true)
            for(const y of [-2.634,-2.329])m.pipe(box(y,1.433),box(y+.047,1.433),.115,0xc19f65,10,true)
            m.pipe(box(-2.786,1.433),box(-2.628,1.433),.024,0xa11916,6)
          }
        }
        m.quad(at(u-span,-2.052,back),at(u+span,-2.052,back),at(u+span,-2.052,1.45),at(u-span,-2.052,1.45),0x858074)
      }else if(side===1&&i===10){
        // Double leaf with the two small red paper diamonds in frame 93.
        const x=(l+r)*.5+.644
        m.beam(at(x-1.205,-4.867,.314),at(x+1.205,-4.867,.314),.61,.158,0xc4beb0)
        m.beam(at(x-1.252,-5.028,.465),at(x+1.252,-5.028,.465),.923,.165,0xb6b0a2)
        panel(at,x-1.076,x+1.076,-4.764,-2.536,.164,0x787463,105)
        for(const sign of [-1,1]){
          const u=x+.455*sign
          panel(at,u-.434,u+.434,-4.704,-2.714,.18,0x393f3e,105)
          m.quad(at(u,-2.924,.214),at(u+.207,-3.139,.214),at(u,-3.354,.214),at(u-.207,-3.139,.214),0xb5705e,105)
          m.pipe(at(x+sign*.079,-3.976,.201),at(x+sign*.079,-3.701,.201),.019,steel,6)
        }
        for(const q of [-1,1])panel(at,x+q*1.127-.067,x+q*1.127+.067,-4.533,-2.701,.136,0x95825d,105)
      }else if(side===0&&i===3){
        panel(at,l+.055,r-.055,-4.773,-2.033,.271,0x605f54,105)
        panel(edge,l,r,-5.37,-3.93,.013,tile)
        for(let j=0;j<25;j++){
          const u=l+.094+j*(width-.188)/24
          panel(edge,u-.01,u+.01,-4.06,-2.037,.038,0xb7b7a9,105)
        }
        for(let j=0;j<5;j++)panel(edge,l,r,-3.939+j*.163,-3.917+j*.163,.046,white,105)
        panel(edge,x-.531,x+.531,-4.051,-3.23,.085,tile)
        panel(edge,l,l+.13,-5.32,-1.9,.084,tile)
        panel(edge,r-.13,r,-5.32,-1.9,.084,tile)
      }else if(doorway){
        // Keep the original double door and landing fully visible.
        for(const q of [-1,1]){
          const d=entry+q*1.31
          m.box(at(d,-3.512,.199),.228,2.565,.207,tile)
          panel(at,d-.077,d+.077,-4.57,-2.505,.313,0xcdaa62,105)
          m.pipe(at(entry+.079*q,-3.902,.157),at(entry+.079*q,-3.523,.157),.019,0xbac0b4,6)
          for(const off of [.64,.952])panel(at,entry+off*q-.017,entry+off*q+.017,-4.677,-2.592,.127,steel,105)
        }
        m.beam(at(entry-1.523,-2.118,.417),at(entry+1.523,-2.118,.417),.779,.108,white)
        for(const u of [-.694,.694])m.box(at(entry+u,-2.215,.499),.631,.067,.18,0xece6cd)
      }else{
        // The glass and frame are the authored panes. Add their bars,
        // mullions and the white PVC pipe between successive windows.
        panel(at,x-1.23,x+1.23,-4.03,-3.914,.097,white)
        // Short inner cloth panels behind the original grilles leave a
        // small clear transom, visible between the first row of mullions.
        if(side===1&&(i===4||i===7||i===9||i===11)||side===0&&i===4){
          const a=i%2===0?x-1.123:x-.019
          panel(at,a,a+1.125,-3.882,-2.78,.076,i===7?0xb8ae90:0xa89e89,105)
          for(let k=0;k<7;k++){
            const q=a+.058+.153*k
            panel(at,q-.021,q+.021,-3.882,-2.78,.08,0x847d6c,105)
          }
        }
        for(let j=0;j<=16;j++){
          const u=x-1.141+j*.1426,d=j%4===0?.019:.006
          panel(at,u-d,u+d,-3.914,-2.264,.109,j%4===0?tile:0x999b90,105)
        }
        for(const q of [-2.709,-3.747])panel(at,x-1.172,x+1.172,q,q+.032,.121,tile,105)
      }
      if(i%2===0){
        const u=l+.23
        m.pipe(at(u,-5.25,.143),at(u,-2.163,.143),.052,0xd6d4c5,8)
        m.pipe(at(u,-2.163,.143),at(u+.131,-2.047,.143),.052,0xd6d4c5,8)
        m.pipe(at(u+.131,-2.047,.143),at(r-.137,-2.047,.143),.047,0xd6d4c5,8)
        for(const y of [-4.684,-3.46,-2.418])m.pipe(at(u,y,.143),at(u,y+.041,.143),.064,0x999b92,8)
      }
      if(!doorway&&side===1&&[1,4,8].includes(i)){
        condenser(m,at,x-.46,-4.276,0xe1e1d9)
      }
      for(let k=0;k<3;k++){
        const y=-1.64+3.15*k
        const u=side===1&&i===6?entry:x
        const tower=side===0&&i===3
        if(tower){
          panel(at,l+.095,r-.095,y+.07,y+2.705,.174,0x716f67,105)
          panel(at,x-.557,r-.109,y+.073,y+2.71,.19,0xbdbbad,105)
          panel(edge,l,l+.128,y-.491,y+2.87,.091,tile)
          panel(edge,r-.13,r,y-.491,y+2.87,.091,tile)
        }else{
          for(const a of [-1.462,-.429,.359,1.448])panel(at,x+a-.026,x+a+.026,y+.699,y+2.418,.109,0xdcd9c9,105)
          for(const h of [.704,2.01,2.369])panel(at,x-1.479,x+1.479,y+h-.025,y+h+.025,.111,0xd3d2c6,105)
        }
        // Small buff parapet at the centre of each balcony.
        panel(edge,u-.529,u+.529,y+.097,y+.934,.093,tower?0xddd9ce:0xc4a887)
        m.beam(edge(u-.566,y+.987,.089),edge(u+.566,y+.987,.089),.122,.121,white)
        if(i%2===0&&i>0||i===0&&side===1){
          const d=i===0?l+.042:l
          m.box(edge(d,y+1.407,.011),.223,2.778*pitch19,.191,0xe3e0d3)
          panel(edge,d-.118,d+.118,y+.028,y+2.81,.11,tile)
        }
        if(!tower&&m.rand()<(side===1?.96:.89)){
          line(m,x,level19(y+2.55),railZ(rail,x)-recess19(x)-.08,4+Math.floor(4*m.rand()))
        }
      }
    }
    // The end of each bay turns through the white coping. The original
    // 19 balcony span determines the radius and the 12/13 reveal returns.
    const top=(x:number,y:number,d=0):P=>[x,eave19+y,railZ(rail,x)+d-recess19(x)]
    for(let j=1;j<rail.length;j++){
      const a=rail[j-1][0],b=rail[j][0],n=Math.ceil((b-a)/.465)
      for(let k=0;k<n;k++){
        const l=a+(b-a)*k/n,r=a+(b-a)*(k+1)/n
        const draw=(y:number,v:number,d:number,c:number)=>m.quad(top(l,y,d),top(r,y,d),top(r,v,d),top(l,v,d),c,106)
        draw(-.421,1.238,.119,tile)
        draw(.174,1.042,.137,0xceb394)
        draw(-.265,-.179,.142,0xc6c6b6)
        draw(1.04,1.286,.165,white)
        m.quad(top(l,1.286,.165),top(r,1.286,.165),top(r,1.286,-.123),top(l,1.286,-.123),white,105)
        m.quad(top(l,1.286,-.123),top(r,1.286,-.123),top(r,.133,-.123),top(l,.133,-.123),tile,106)
        m.quad(top(l,-.421,.119),top(r,-.421,.119),top(r,-.421,-.38),top(l,-.421,-.38),0xc5bfaf,105)
      }
    }
    if(side===0){
      const l=a+3*width,r=l+width
      // Raised west stair head. Narrow, pale returns and the buff band
      // sit over the passage adjoining the lanterns.
      m.beam(top(l,1.403,-.476),top(r,1.403,-.476),1.479,2.1,tile)
      m.beam(top(l-.138,2.52,-.583),top(r+.138,2.52,-.583),1.96,.134,white)
      m.beam(top(l+.139,.97,.326),top(r-.139,.97,.326),.156,1.127,rose)
      for(const x of [l,r])m.box(top(x,.847,.287),.213,2.458,.263,tile)
    }
    // Paired outdoor units use the original bay dividers. Keep the lower
    // units above the path and support the upper units from the same pier.
    const dividers=side===1?[0,2,4,6,8,10,12]:[2,4]
    for(const j of dividers){
      const x=a+j*width+(j===0?.372:j===n?-.446:0)
      const top=3
      m.pipe(edge(x-.319,-1.976,.117),edge(x-.319,-1.64+top*3.15,.117),.025,0x998e79,7)
      for(let k=0;k<top;k++){
        const y=-1.64+k*3.15
        for(const high of [false,true]){
          if(j===0&&high&&k<2)continue
          const h=y+(high?1.393:.567)
          condenser(m,edge,x,h,m.rand()<.48?0xe2e2d7:0xdcd8cd)
          m.pipe(edge(x-.334,h-.16,.175),edge(x-.318,h-.292,.088),.018,0xb8b5a6,5)
        }
      }
    }
    for(let k=0;k<3;k++){
      const y=-1.64+3.15*k
      for(let j=1;j<rail.length;j++){
        const x=rail[j-1][0],u=rail[j][0]
        const count=Math.ceil((u-x)/.66)
        for(let k0=0;k0<count;k0++){
          const p=x+(u-x)*k0/count,q=x+(u-x)*(k0+1)/count
          // The 12/13 arc has a 470 mm tiled skirt and five steel rails
          // mounted at these levels. Match its joints to the 19 bay ends.
          panel(edge,p,q,y-.47,y+.003,.027,tile)
          panel(edge,p,q,y-.295,y-.199,.032,0xadae9e)
          panel(edge,p,q,y-.102,y+.086,.046,white)
          panel(edge,p,q,y-.471,y-.423,.044,0xcac7b9)
          m.quad(edge(p,y-.47,.027),edge(q,y-.47,.027),edge(q,y-.47,-.257),edge(p,y-.47,-.257),0xc5c2b4)
          m.quad(edge(p,y+.086,.046),edge(q,y+.086,.046),edge(q,y+.086,-.099),edge(p,y+.086,-.099),white)
          for(const h of [.255,.448,.641,.834,1.027]){
            const r=h>1?.023:.014
            panel(edge,p,q,y+h-r,y+h+r,.076,steel,105)
            if(h>1)m.quad(edge(p,y+h+r,.076),edge(q,y+h+r,.076),edge(q,y+h+r,.032),edge(p,y+h+r,.032),0xd6d7cf,105)
          }
          panel(edge,p,p+.006,y-.42,y+.075,.049,0xbcbcb4)
        }
        for(const a of [x,(x+u)*.5]){
          panel(edge,a-.017,a+.017,y+.061,y+1.052,.062,0x9fa59f,105)
        }
      }
    }
  }
  const z=(x:number)=>railZ(wings[1].rail,x)-recess19(x)
  const badge=(u:number,v:number,d:number):P=>[-1292.959+u,-1.168+v,z(-1292.959+u)+d]
  const circle=(i:number,r:number,d:number)=>badge(r*Math.cos(i*Math.PI/16),r*Math.sin(i*Math.PI/16),d)
  for(let i=0;i<32;i++){
    m.tri(badge(0,0,.114),circle(i,.316,.114),circle(i+1,.316,.114),0x527fa9,105)
    m.quad(circle(i,.313,.116),circle(i,.328,.115),circle(i+1,.328,.115),circle(i+1,.313,.116),0xc4d1d0,105)
  }
  letters(m,'19',(u,v)=>badge((u-.5)*.205,.232-v*.445,.13),0xf8f7ea)
  // The caption runs over the ground-floor windows to the right of 19.
  // Spaces are measured along the actual strings of balcony chords.
  const words=['悠扬牧歌','蚕丝泉涌','蓄德牧道','精业践行']
  for(let j=0;j<words.length;j++){
    const start=-1289.732+4.69*j
    const at=(u:number,v:number):P=>{
      const i=Math.floor(u+.500001)
      const x=start+i*.947+(u-i)*.509
      return [x,-1.599-v*.431,z(x)+.111]
    }
    letters(m,words[j],at,0x4e7775)
  }
  entryShrubs19(m)
  // Continue the low pink border seen beside the field. The kerb and
  // the soil share vertices with the dry support in setback19.
  westVerge19(m.grade.surface,(a,b,c,d,k)=>{
    m.quad(a,d,c,b,k===3?0x786447:k===1?0xbdb8a6:0x868275,104)
    if(k!==3)return
    const width=Math.hypot(d[0]-a[0],d[2]-a[2])
    for(let i=0;i<3;i++){
      const f=(i+m.rand())/3
      const p=mix(mix(a,b,f),mix(d,c,f),(.23+.54*m.rand())*Math.min(1,.95/width))
      const size=.42+.16*m.rand()
      m.plant(p,size,i===1?2:3)
      for(let j=0;j<3;j++){
        const x=p[0]+.28*m.rand()-.14,z=p[2]+.28*m.rand()-.14,y=p[1]+size*.67+.08*m.rand()
        const ink=[0xc42558,0xce2a65,0xe65589,0xf28bad][Math.floor(4*m.rand())]
        const q=(t:number):P=>[x+.073*Math.cos(t),y+.09,z+.073*Math.sin(t)]
        for(let h=0;h<5;h++)m.tri([x,y,z],q(h*1.257),q((h+1)*1.257),ink,93)
      }
    }
  })
  m.finishKind=old
}
