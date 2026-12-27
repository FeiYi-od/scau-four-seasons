// SPDX-License-Identifier: MIT
import {gatePoint} from '../content/huashanGate'
import {count,end,gateZ,half,stadiumJunction,stadiumSection,stadiumSpan,turn} from '../content/huashanStadium'
import type {Point as P} from '../content/xiyuanWest'
import type {Lot} from './xiyuanWest'

type Tree={p:P;radius:number;h:number;code:number;white:number}
const lift=([x,y,z]:P,h:number):P=>[x,y+h,z]
const mix=(a:number,b:number,f:number)=>a+(b-a)*f
export function stadiumTrees(data:Lot['grade']['surface'],trees:Tree[]){
  // Frame pairs 157..174 in the forward video resolve eleven distinct
  // whitewashed roots. Interpolate chainage between the two gate fixes.
  // [z, fraction across grass, crown radius, height, tree form, whitewash]
  const row=[
    [-296.02,.2749,3.46,7.79,1,1.05],
    [-300.69,.0970,2.14,4.88,0,1.02],
    [-305.75,.1358,2.91,6.21,0,1.09],
    [-311.17,.2254,3.19,7.56,1,1.16],
    [-316.34,.2091,2.31,5.08,0,1.20],
    [-321.21,.2231,2.17,4.56,0,1.09],
    [-325.93,.2149,3.66,7.81,1,1.16],
    [-331.13,.1974,3.10,6.78,0,1.12],
    [-335.82,.2001,2.12,5.01,0,1.08],
    [-341.16,.1966,2.57,6.16,0,1.11],
    [-345.34,.2210,3.06,7.04,1,1.18]
  ]
  for(const [z,r,radius,h,code,white]of row){
    const p=stadiumSection(data,z).turf(r,-.048)
    // A89–96: crowns overhang the path, the painted roots remain on the bank.
    trees.push({p,radius:radius*1.39,h:h*1.31,code,white})
  }
}
export function stadiumVerge(m:Lot){
  const data=m.grade.surface
  const at=(z:number)=>stadiumSection(data,z)
  stadiumJunction(data,(a,b,c,d)=>m.quad(a,b,c,d,0xb3b0a7,107))
  m.finishKind=88
  stadiumSpan(data,(p,q,gate,i)=>{
    // Warm, narrow slab paving and the low kerb at its carriageway edge.
    m.quad(p.edge(0,-.38),q.edge(0,-.38),q.edge(0),p.edge(0),0x918e83)
    m.quad(p.edge(0),q.edge(0),q.edge(1),p.edge(1),i%5?0xbbb8a9:0xb3b0a2)
    m.beam(p.edge(0,.004),q.edge(0,.004),.136,.036,i%2?0xb6b4a9:0xc1bfb2)
    m.beam(p.edge(.055,.002),p.edge(1,.002),.011,.007,0x85837a)
    for(const r of [.32,.66])m.beam(p.edge(r,.002),q.edge(r,.002),.01,.006,0x949188)
    if(!gate){
      for(let k=0;k<6;k++){
        const a=k/6,b=(k+1)/6
        m.quad(p.turf(a),q.turf(a),q.turf(b),p.turf(b),i%7?0x94a464:0x95a565,4)
      }
      if(i%3===1)m.plant(p.turf(.74,.004),.105+.04*m.rand(),5)
    }
    // The original fence beam spans long chords across a curved rise.
    // Close the reveal between its underside and the retaining bank.
    if(p.wall()[2]<=-300.36&&p.wall()[2]>-330.44){
      m.quad(p.wall(-.075,.02),q.wall(-.075,.02),q.wall(.261,.02),p.wall(.261,.02),0x91644e)
    }
    if(p.wall()[2]<=-330.44){
      m.quad(p.wall(-2.92),q.wall(-2.92),q.wall(.044),p.wall(.044),0x886a4b,89)
      m.quad(p.wall(-2.91,-.51),p.wall(.042,-.51),q.wall(.042,-.51),q.wall(-2.91,-.51),0x81634c,89)
      m.quad(p.wall(.04),q.wall(.04),q.wall(.04,-.51),p.wall(.04,-.51),0x888474)
      if(!gate)m.beam(p.wall(.167),q.wall(.167),.335,.344,0x9f7252)
    }
  })
  m.finishKind=105
  const q=(z:number,h:number,d=0)=>at(z).wall(h,d)
  const cap=(z:number)=>q(z,2.132)
  const pier=(z:number)=>{
    const section=at(z)
    m.box(section.wall(1.069),.43,2.12,.364,0xaa785a)
    m.box(cap(z),.485,.079,.393,0x9b7861)
    for(const h of [.093,.688,1.289,1.887])m.box(section.wall(h),.448,.032,.382,0xd6c6ae)
    for(const v of [-.109,-.03,.064,.133])m.box(q(z+v,1.069,.217),.01,1.995,.012,0x674a3c)
  }
  const rail=(a:number,b:number)=>{
    for(const h of [.394,1.731,1.856])m.beam(q(a,h),q(b,h),.045,.044,0x31362e)
    const n=Math.ceil(Math.abs(a-b)/.146)
    for(let i=0;i<n;i++){
      const z=mix(a,b,(i+.5)/n)
      m.box(q(z,1.146),.027,1.583,.028,0x343b30)
    }
  }
  const e=gateZ+half+.01,f=gateZ-half-.01
  for(let j=0;j<4;j++){
    const a=mix(-330.4,e,j/4),b=mix(-330.4,e,(j+1)/4)
    rail(a,b)
    if(j>0){pier(a+.31);pier(a-.31)}
  }
  rail(f,turn)
  const keys=[turn,turn-2.75,turn-5.07,turn-6.07,turn-7.08,end]
  for(let i=1;i<keys.length;i++){
    rail(keys[i-1],keys[i])
    if(i===1||i===2||i===5)pier(keys[i])
  }
  for(const side of [-1,1]){
    const z=gateZ+side*(half+.03)
    pier(z);pier(z-side*.564)
    for(const h of [.425,.914,1.40,1.882])m.beam(q(z,h),q(z-side*.564,h),.046,.056,0xaaa393)
  }
  // Fourteen visible risers from the return video, with pale tiled cheeks.
  const a=at(gateZ+half),b=at(gateZ-half)
  const corner=(i:number,t:number,h=0):P=>{
    const p=a.stair(i,h),q=b.stair(i,h)
    return [mix(p[0],q[0],t),mix(p[1],q[1],t),mix(p[2],q[2],t)]
  }
  for(let i=0;i<count;i++){
    const next=i+1
    const rise=(a.stair(next)[1]-a.stair(i)[1]+b.stair(next)[1]-b.stair(i)[1])*.5
    m.quad(corner(i,0),corner(i,1),corner(i,1,rise),corner(i,0,rise),0x625e53)
    m.quad(corner(i,0,rise),corner(i,1,rise),corner(next,1),corner(next,0),0xb7b19e,88)
    const l=corner(i,.016,rise+.004),r=corner(i,.984,rise+.004)
    m.beam(l,r,.037,.008,0x585550)
    for(let j=0;j<42;j++){
      const start=(j+.12)/42,finish=(j+.88)/42
      m.quad(corner(i-.014,start,.017),corner(i-.014,finish,.017),
        corner(i-.014,finish,rise-.016),corner(i-.014,start,rise-.016),0xbdb6a1)
    }
  }
  for(const [u,v]of [[0,.043],[.957,1]]){
    m.quad(corner(0,u,.14),corner(0,v,.14),corner(count,v,.14),corner(count,u,.14),0xd2cebb)
    for(const x of [u,v])m.quad(corner(0,x,-.32),corner(0,x,.14),corner(count,x,.14),corner(count,x,-.32),0x968f7e)
    for(let j=1;j<27;j++)m.beam(corner(count*j/27,u,.142),corner(count*j/27,v,.142),.014,.006,0x968e79)
  }
  // A closed, silver double leaf with a shallow curved upper rail.
  const door=(s:number,h:number)=>q(gateZ+s,h,.074)
  const arch=(s:number)=>1.924-.0412*s*s
  for(const sign of [-1,1]){
    const r=sign*1.875
    for(const h of [.087,.239,.817,1.071])m.beam(door(0,h),door(r,h),.049,.054,0xacada4)
    m.quad(door(0,.817),door(r,.817),door(r,1.071),door(0,1.071),0xb1afa1)
    for(let j=0;j<16;j++){
      const v=r*j/16,w=r*(j+1)/16
      m.beam(door(v,arch(v)),door(w,arch(w)),.045,.054,0xbebdb1)
      m.beam(door(v,arch(v)-.13),door(w,arch(w)-.13),.035,.031,0x8d9085)
      m.box(door(w,arch(w)*.5),.028,arch(w)-.124,.026,0x9b9e94)
    }
  }
  m.box(door(0,.963),.083,1.936,.069,0x9d9e92)
  const pole=at(gateZ-2.11).edge(.14,.008)
  m.pipe(pole,lift(pole,4.31),.059,0xe0e0d9,10,true)
  m.pipe(lift(pole,3.47),lift(pole,3.71),.077,0x8d8f83,10,true)
  m.beam(lift(pole,3.85),[pole[0],pole[1]+3.85,pole[2]+.76],.04,.046,0xdeddd6)
  m.box([pole[0],pole[1]+3.93,pole[2]+.744],.23,.096,.084,0xcfcec6)
}

// The original hsporch pavement ends with a dark vertical skirt at
// offset +2.30. Continue the concrete across to the existing footway
// west of the tree island. The original street itself remains intact.
export function entryShoulder(m:Lot){
  const s=m.grade.surface
  const point=(z:number,i:number):P=>{
    const x0=z>=-284.59?-1325.99+.15157*(z+284.59):-1326.2+.0128*(z+301)
    const d=[2.227,2.318,2.61,3.49,4.541][i]
      // Follow the three westernmost joints in the original West Lake
      // polygon, leaving the walking edge and its kerb untouched.
      const bank=z< -301.6?-1323.1-(z+301.6)*1.8/18.8:
        z< -298.3?-1323.1+(z+301.6)*.8/3.3:
        z< -294.7?-1322.3+(z+298.3)*.8/3.6:-1321.5+(z+294.7)
      const x=i<3?x0+d:Math.min(x0+d,bank-(i===3?.27:.046))
    const reach=Math.max(0,Math.min(1,(z+302.3)/4.45,(-275.3-z)/4.4))
    return [x,s.height(x,z)-.111+reach*([.083,.115,.112,.092,-.111][i]+.111),z]
  }
  for(let j=0;j<90;j++){
    const a=-302.3+j*.3,b=a+.3
    for(let k=0;k<4;k++){
      m.quad(point(a,k),point(b,k),point(b,k+1),point(a,k+1),0xb0ada2,107)
    }
  }
}

// The left leaf sits behind the turnstiles. The right leaf is open into
// the field with its bars parallel to the through lane, not across it.
export function stadiumSteel(m:Lot){
  const q=gatePoint
  const steel=0xb4b7af
  m.finishKind=105
  for(const h of [.112,.299,1.055,2.252,2.369])m.beam(q(7.967,-2.17,h),q(7.967,-.554,h),.038,.033,steel)
  for(let j=0;j<=24;j++){
    const t=-2.155+j*1.594/24
    m.pipe(q(7.963,t,.131),q(7.963,t,2.374),.013,j%3?0xa1a49c:0xc5c7bd,5)
  }
  for(const t of [-2.168,-.546])m.pipe(q(7.908,t,.075),q(7.908,t,2.46),.031,0x979b95,8,true)
  const side=(f:number,h:number):P=>q(7.26+.966*f,2.105-.077*f,h)
  for(const h of [.17,.306,.958,1.342,2.328,2.415])m.beam(side(0,h),side(1,h),.043,.044,steel)
  for(let j=0;j<=14;j++){
    const f=j/14
    m.pipe(side(f,.168),side(f,2.403),j%14?.015:.027,0xb5b9ad,5)
  }
}
