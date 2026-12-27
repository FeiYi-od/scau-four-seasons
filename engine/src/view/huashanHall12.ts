// SPDX-License-Identifier: MIT
// Infill on the solid west end of the existing gallery and on the signed
// hs17 apron. Keep the projecting curved common corridor and utility door.
import {cutBack12,quayPole,quaySocket,posts,poleLevel} from '../content/huashanTwelve'
import {westPier13} from '../content/huashanLake'
import {apronY,bayInfill,courtLink,bayEdge,stand12,roofLevel,postTop} from '../content/huashanCycleBay'
import type {BufferGeometry} from 'three'
import type {Point as P,WestGrade} from '../content/xiyuanWest'
import type {Lot} from './xiyuanWest'

type Tree={p:P;radius:number;h:number;code:number;white:number}
// HS17 uses local coordinates. The two blocks share a buffer. On No.13
// the original plinth must recede with the arcade pier and its collider.
export function shortenPlinth(g:BufferGeometry){
  const p=g.getAttribute('position')
  if(p?.count!==48||g.index?.count!==72)return
  for(let i=0;i<p.count;i++){
    if(Math.abs(p.getZ(i)-20.772)<.003&&p.getX(i)< -44.43&&p.getX(i)> -47.7)
      p.setZ(i,p.getZ(i)-cutBack12)
    if(Math.abs(p.getZ(i)+20.772)<.003&&p.getX(i)< -61.31&&p.getX(i)> -66.4)
      p.setZ(i,p.getZ(i)+westPier13+.018)
  }
  p.needsUpdate=true
  g.computeBoundingBox()
  g.computeBoundingSphere()
}
export function hall12Trees(g:WestGrade,trees:Tree[]){
  if(!g.court)return
  // Only the supplemental row. Keep the original surveyed trees and their
  // physics. In the film the water and the white masts can be seen here.
  for(let i=trees.length-1;i>=0;i--){
    const {p:[x,,z]}=trees[i]
    if(x< -1116.1||x> -1077||z< -382||z> -344)continue
    const a=x+1108.48,b=z+380.11
    const t=(b-.99*a)*.713
    if(t>2.19){
      trees.splice(i,1)
      continue
    }
  }
}

// Horizontal bearing of hsreturns-south_gallery-16. Offset the new
// cladding 0.04 m from its finished face, well behind the arc handrail.
const point=(s:number,y:number,d=0):P=>[-1087.637+.003*s-d,y,-374.953+s+.003*d]

function plaque(m:Lot){
  const at=(u:number,v:number,d:number)=>point(4.01+u,5.563+v,d)
  const ring=(i:number,r:number,d:number)=>at(Math.cos(i*Math.PI/24)*r,Math.sin(i*Math.PI/24)*r,d)
  const blue=0x213762,white=0xeeeee9
  // Mount the white enamel digits on a double-edged, round blue plaque.
  for(let i=0;i<48;i++){
    const j=i+1
    m.quad(ring(i,.368,.003),ring(j,.368,.003),ring(j,.368,.057),ring(i,.368,.057),0x252f43)
    m.quad(ring(i,.368,.057),ring(j,.368,.057),ring(j,.351,.062),ring(i,.351,.062),blue)
    m.quad(ring(i,.351,.062),ring(j,.351,.062),ring(j,.339,.062),ring(i,.339,.062),white)
    m.tri(at(0,0,.062),ring(i,.339,.062),ring(j,.339,.062),blue)
  }
  const glyph=(x:number,y:number)=>at(x,y,.072)
  const stroke=(a:number,b:number,c:number,d:number,w=.056)=>{
    const k=w/(2*Math.hypot(c-a,d-b)),u=(b-d)*k,v=(c-a)*k
    m.quad(glyph(a-u,b-v),glyph(c-u,d-v),glyph(c+u,d+v),glyph(a+u,b+v),white)
  }
  stroke(-.211,.131,-.124,.215,.049)
  stroke(-.124,.228,-.124,-.218,.061)
  const curve=(a:number):[number,number]=>[.094+.105*Math.cos(a),.099+.105*Math.sin(a)]
  for(let i=0;i<16;i++){
    const [x,y]=curve(Math.PI-.241*i),[u,v]=curve(Math.PI-.241*(i+1))
    stroke(x,y,u,v,.055)
  }
  stroke(.177,.037,-.017,-.189)
  stroke(-.035,-.197,.224,-.197,.057)
}

function hallFace(m:Lot){
  const p=point,white=0xe3dfd2,pink=0xbb8d7a
  const band=(a:number,b:number,y:number,h:number,d:number,col:number,k=106)=>
    m.quad(p(a,y,d),p(b,y,d),p(b,h,d),p(a,h,d),col,k)
  const side=(s:number,y:number,h:number,d:number,e:number,col:number,k=106)=>
    m.quad(p(s,y,d),p(s,h,d),p(s,h,e),p(s,y,e),col,k)
  const ledge=(a:number,b:number,h:number,d:number,e:number,col:number)=>
    m.quad(p(a,h,d),p(b,h,d),p(b,h,e),p(a,h,e),col)
  band(-.205,8.18,-3.65,-1.52,0,0x768276)
  band(-.205,8.18,-1.52,3.45,0,pink)
  band(-.205,8.18,4.092,7.246,0,pink)
  band(-.205,8.18,7.411,10.537,0,pink)
  band(-.205,8.18,10.711,13.817,0,pink)
  // A white tiled corner and narrow reveal at the open corridor. Keep
  // all returns tight to masonry, without covering its side entrance.
  for(const [l,r,d] of [[-.964,.004,.146],[7.947,8.568,.117]]){
    band(l,r,-2.97,3.451,d,white)
    side(r,-2.97,3.45,d,r>8?-3.55:-.042,white)
    side(l,-2.97,3.45,d,-.06,0xd5cdbf)
    band(l,r,-1.876,-1.655,d+.006,0x859187)
  }
  // The apron below the open southern return is retained masonry.
  band(8.17,8.552,-3.06,.64,-.30,0xc29c87)
  band(8.17,8.552,.58,.657,-.289,white)
  // The side of the former plinth is now open down to the ramp. Line
  // the supporting wall behind the returned canopy, clear of cyclists.
  band(8.55,9.577,-3.04,.928,-3.512,0xb38a77)
  band(8.55,9.577,.81,.939,-3.503,white)
  band(8.55,9.577,-2.75,-1.565,-3.51,0x708178)
  band(-2.196,-.938,-3.47,.665,.918,0x8a958a)
  side(-.94,-3.47,.665,.928,.123,0x8e968f)
  band(-2.196,-.938,.608,.822,.919,0xc4bfb2)
  // The existing slab datum is preserved. This is its fascia alone.
  for(const level of [3.445,6.745,10.045,13.345]){
    const l=level<4?-.972:1.808
    for(const [lo,hi,d,col] of [
      [0,.036,.087,0x7a7a6f],[.036,.263,.169,white],
      [.263,.326,.132,0x657067],[.326,.429,.132,0x849087],
      [.429,.445,.193,0xaaa796],[.445,.67,.206,0xf1ecdf]
    ]){
      band(l,8.603,level+lo,level+hi,d,col)
      side(8.603,level+lo,level+hi,d,-3.694,col)
      side(l,level+lo,level+hi,d,-.089,0xcbc6b7)
      ledge(l,8.603,level+lo,d,-.023,0xb6b0a3)
      ledge(l,8.603,level+hi,-.023,d,col)
    }
    if(level<13)band(7.98,8.568,level+.67,level+3.3,.103,white)
  }
  plaque(m)
  const wire=0x674f43
  m.pipe(p(-.89,1.913,.182),p(-.89,3.39,.182),.016,wire,6)
  m.pipe(p(-.89,1.91,.182),p(.031,1.91,.182),.014,wire,6)
  m.pipe(p(.031,1.91,.182),p(.081,1.91,.031),.015,wire,6)
  m.pipe(p(.081,1.91,.031),p(7.912,1.91,.031),.017,wire,6)
  m.pipe(p(7.91,1.91,.031),p(7.987,1.91,.165),.014,wire,6)
  m.pipe(p(7.987,1.91,.165),p(8.599,1.91,.165),.014,wire,6)
  m.pipe(p(7.81,-1.791,.046),p(7.81,1.931,.046),.031,0x49423d,8)
  m.pipe(p(7.81,1.931,.046),p(7.81,2.408,.046),.016,wire,6)
  m.pipe(p(7.81,2.408,.046),p(8.09,2.588,.162),.016,wire,6)
  for(const y of [-.93,-.04,.84,1.725])m.pipe(p(7.81,y,.046),p(7.81,y+.038,.046),.042,0x787269)
  // Small green wayfinding board on the tiled pier.
  band(8.037,8.532,.45,.824,.133,0x438968,105)
  band(8.051,8.515,.495,.682,.138,white,105)
  for(const h of [.535,.584,.637])band(8.08,8.291,h,h+.014,.145,0x51554e,105)
  m.tri(p(8.345,.527,.145),p(8.445,.594,.145),p(8.345,.646,.145),0x438968)
}

// The first covered parking rack is tied into the solid service plinth.
// The two braces are confined above the original, non-walkable wall.
function hood(m:Lot){
  const top=(x:number,z:number,h=0):P=>[x,.956-.066*(z+363.90)+h,z]
  const a=-1086.995,b=-1084.165,c=-366.627,d=-363.827
  m.quad(top(a,c),top(b,c),top(b,d),top(a,d),0x955d44)
  m.quad(top(a,d,-.04),top(b,d,-.04),top(b,c,-.04),top(a,c,-.04),0x8b7768)
  for(let i=0;i<18;i++){
    const x=a+i*(b-a)/18
    m.beam(top(x,c,.012),top(x,d,.012),.048,.027,0xb8835e)
  }
  for(const z of [c,d]){
    m.beam(top(a,z,-.061),top(b,z,-.061),.108,.119,0x978374)
    m.beam(top(a,z,-.11),top(b,z,-.11),.086,.05,0xd6d1c4)
  }
  for(const x of [a+.071,b-.063]){
    m.beam(top(x,c,-.116),top(x,d,-.116),.082,.134,0x8c8178)
    const z=c+.092
    m.box([x,.752,z],.066,.639,.079,0xb4b1a7)
    m.beam([x,.591,z],top(x,z+.842,-.173),.044,.041,0xc1bcae)
    m.beam([x,.632,z],top(x,z+1.985,-.173),.041,.037,0x979388)
  }
}

// The central white steel roof is a separate span. Its outer posts and
// ridge are visible above the scooter bays in frames f_0041 and f_0042.
function cycleRoof(m:Lot){
  const p=(u:number,v:number,h=0):P=>[
    -1080.681+1.904*u+2.486*v,
    roofLevel(u,v)+h,
    -362.004+4.531*u-.133*v
  ]
  const white=0xdad8cf,steel=0x92918d
  m.quad(p(0,0),p(1,0),p(1,1),p(0,1),0xb98154)
  m.quad(p(0,1,-.022),p(1,1,-.022),p(1,0,-.022),p(0,0,-.022),0xc5ac93)
  for(let i=0;i<33;i++){
    const t=i/32
    m.beam(p(t,0,.011),p(t,1,.011),.041,.023,i%2?0xc19772:0xd1a174)
  }
  for(const t of [0,.251,.5,.745,1]){
    m.beam(p(t,0,-.069),p(t,1,-.069),.088,.093,white)
    m.beam(p(t,0,-.023),p(t,1,-.023),.097,.027,steel)
  }
  for(const v of [0,.503,1]){
    m.beam(p(0,v,-.087),p(1,v,-.087),.096,.108,v===.503?steel:white)
    m.beam(p(0,v,-.014),p(1,v,-.014),.047,.028,0x8a644e)
  }
  for(const [i,[x,z]]of stand12.entries()){
    const base=apronY(x,z),top=postTop(i)
    m.box([x,(base+top)*.5,z],.117,top-base+.075,.123,white)
    m.box([x,base+.049,z],.147,.116,.149,steel)
    m.beam([x,top-.019,z],p(i?.54:.345,.91,-.109),.092,.126,white)
    m.beam([x,top-.573,z],p(i?.85:.05,.01,-.115),.051,.067,white)
    m.beam([x,top-.598,z],p(i?.53:.342,.46,-.127),.048,.076,0xaea99c)
    m.beam([x,top-.027,z],p(i?.54:.345,0,-.107),.103,.129,white)
  }
}

function mast(m:Lot){
  const [x,z]=quayPole
  const floor=quaySocket(x,z)
  const p=(h:number,d=0,l=0):P=>[x+.731*d+.682*l,floor+h,z-.682*d+.731*l]
  m.pipe(p(-.78),p(.03),.142,0xa7a493,12,true)
  m.pipe(p(.017),p(.986),.085,0xd2d0c6,12,true)
  m.pipe(p(.971),p(6.235),.062,0xe2e2dc,12,true)
  m.pipe(p(6.128),p(6.293,1.196),.049,0xe0e1db,10)
  m.pipe(p(6.121,.068),p(5.909,.068),.031,0xbbbbb4,8)
  m.beam(p(6.282,1.073),p(6.31,1.671),.217,.095,0xd2d3c9)
  m.beam(p(6.235,1.098),p(6.25,1.615),.197,.038,0x939080)
  m.beam(p(6.207,1.163),p(6.23,1.567),.172,.022,0xe6d9b0)
  for(const y of [2.95,3.278])m.pipe(p(y,.025),p(y,.18),.016,0x77776d,7)
  m.box(p(3.118,.163),.113,.402,.133,0xe2e2df)
}

export function hall12(m:Lot){
  if(!m.grade.court)return
  const k=m.finishKind
  m.finishKind=105
  hallFace(m)
  hood(m)
  cycleRoof(m)
  bayInfill((a,b,c,d)=>m.quad(a,b,c,d,0xc1b2a1,106))
  courtLink(m.grade.surface,(a,b,c,d)=>m.quad(a,b,c,d,0xb2a795,106))
  bayEdge(m.grade.surface,(a,b,c,d,col)=>{
    m.quad(a,b,c,d,col,104)
    // Close the underside where the native lane uses a coarser diagonal.
    if(col===0x989994)m.quad(a,[a[0],a[1]-.213,a[2]],[b[0],b[1]-.213,b[2]],b,col,104)
  })
  mast(m)
  for(const post of posts){
    const h=poleLevel(m.grade.surface,post)+(post.s===1?3.57:3.24)
    const at=(d:number,y:number):P=>[post.u+.68*d,h+y,post.v-.733*d]
    m.box(at(.169,0),.114,.493,.128,0xe3e0d5)
    m.box(at(.195,-.253),.111,.026,.121,0x989991)
    for(const y of [-.202,.212])m.pipe(at(.048,y),at(.204,y),.014,0xa7aaa3,6)
  }
  m.finishKind=k
}
