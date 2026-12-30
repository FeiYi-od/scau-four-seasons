// SPDX-License-Identifier: MIT
// Geometry at the two ends of the original corridors. The white tiled
// nosing, narrow green rebate and inner rail follow the section of hs17.
import {galleryCourses} from '../view/huashanGable'
import type {Lot} from '../view/xiyuanWest'
import type {SurfaceData} from './surface'
import type {Place} from './huashanGate'
import {roadPoint} from './huashanAvenue'
type P=[number,number,number]
type Ink=(m:Lot,text:string,p:(u:number,v:number)=>P,c:number)=>void
type Face=(u:number,y:number,d?:number)=>P
type Plane={p:Face,w:number}
const white=0xf2f0ea,ivory=0xe5e1d5,shadow=0xb5a895,peach=0xd2a18c,bead=0x55776e,metal=0xc5c9c3
const pi=Math.PI
const make=(data:SurfaceData,a:number,b:number,c:number,d:number):Plane=>{
  const w=Math.hypot(c-a,d-b),l=(c-a)/w,h=(d-b)/w
  return {w,p:(u,y,v=0)=>{
    const [x,,z]=roadPoint(data,a+l*u-h*v,b+h*u+l*v)
    return [x,y,z]
  }}
}
const gable=(data:SurfaceData,n:number)=>n===17?make(data,39.24,-16.54,46.72,-10.64)
  :n===16?make(data,77.5,-9.47,83.5,-4.97):make(data,110.13,-15.64,118.2,-9.66)
const store=(data:SurfaceData)=>make(data,83.5,-4.97,91.18,-15.21)
// The original door canopies on parcel 317145478 start at 20.2 and
// 29.38 m along the two sides. End the lower additions one bay clear.
const entryEnd=19.2,backEntryEnd=28.9
const floors=(n:number,right=false)=>n===17?[5.8,8.95,12.10,15.25,18.4,22.22]:
  n===16?[6.32,9.4,12.47,15.54,18.59,21.62,24.94]:
  right?[6.87,9.77,12.67,15.57,18.47,21.37,24.94]:[8.36,11.01,13.66,16.31,18.97,21.62,24.94]
function panel(m:Lot,p:Face){
  const face=(a:number,b:number,y:number,z:number,d:number,c:number,k=106)=>
    m.quad(p(a,y,d),p(b,y,d),p(b,z,d),p(a,z,d),c,k)
  const rib=(a:number,b:number,y:number,z:number,d:number,c:number,q=0)=>
    m.solid([p(a,y,d),p(b,y,d),p(b,y,q),p(a,y,q)],z-y,c)
  return {face,rib}
}
function badge(m:Lot,p:Face,x:number,y:number,d:number,n:number,ink:Ink){
  const at=(i:number,r:number,q=0)=>p(x+r*Math.cos(i*pi/14),y+r*Math.sin(i*pi/14),d+q)
  for(let i=0;i<28;i++){
    m.tri(p(x,y,d+.003),at(i,.332),at(i+1,.332),0x3d5887,105)
    m.quad(at(i,.332),at(i,.37),at(i+1,.37),at(i+1,.332),white,105)
  }
  ink(m,String(n),(u,v)=>p(x+(u-.5)*.274,y+(.5-v)*.413,d+.018),white)
}
// The slab is 60 cm deep at its outer edge. The moulding narrows by
// 28 mm at the green band. The soffit is set back from the drip edge.
function arc(m:Lot,p:Face,s:number,z:number,k:number,h:number,roof:boolean){
  const q=(i:number,r:number,l:number=0)=>p(s+k*r*Math.sin(i*pi/24),h+l,z+r*Math.cos(i*pi/24))
  const ring=(i:number,a:number,b:number,c:number,d:number,col:number,mat=106)=>
    m.quad(q(i,a,b),q(i+1,a,b),q(i+1,c,d),q(i,c,d),col,mat)
  for(let i=0;i<12;i++){
    for(const [lo,hi,d,col] of galleryCourses){
      const r=1.811+d
      ring(i,r,lo-.602,r,hi-.602,col)
      ring(i,r,hi-.602,1.871,hi-.602,col,105)
    }
    ring(i,2.098,0,1.75,0,ivory)
    ring(i,2.11,-.6,1.73,-.6,ivory);ring(i,1.73,-.6,1.73,-.42,shadow)
    m.tri(q(i,0,-.42),q(i,1.73,-.42),q(i+1,1.73,-.42),0xb7ad9e,105)
    m.tri(q(i,0),q(i+1,1.75),q(i,1.75),0xd7d1c4,106)
    ring(i,1.82,0,1.82,.12,white)
    if(i<6||roof){
      const top=roof ? .605:1.026
      ring(i,1.82,.12,1.82,top-.148,roof?white:peach)
      ring(i,1.82,top-.148,1.82,top,white)
      ring(i,1.82,top,1.69,top,ivory)
      ring(i,1.69,top,1.69,0,shadow)
    }else{
      ring(i,1.82,.12,1.68,.12,ivory)
      for(const h of [.276,.458,.64,.823,1.026]){
        ring(i,1.72,h-.022,1.72,h+.01,0x85857d,105)
        ring(i,1.72,h+.01,1.705,h+.029,0xf0f0e7,105)
      }
      if(i%2===0)m.pipe(q(i,1.72,.105),q(i,1.72,1.039),.021,metal,4)
    }
  }
  if(!roof){
    for(const i of [6,12])m.pipe(q(i,1.713,.07),q(i,1.713,1.056),.043,metal,6)
    m.quad(q(6,1.82,.12),q(6,1.69,.12),q(6,1.69,1.026),q(6,1.82,1.026),ivory,106)
  }
}
function blade(m:Lot,p:Face,w:number,h:number,z:number,roof:boolean){
  const {face}=panel(m,p)
  const inset=panel(m,(u,y,d=0)=>p(u,y,d+1.426)).face
  const a=(u:number,y:number,d:number)=>p(u,h+y,d)
  const stripe=(y:number,k:number,d:number,c:number)=>face(0,w,h+y,h+k,d,c)
  for(const [lo,hi,d,col]of galleryCourses){
    const lip=1.811+d
    stripe(lo-.602,hi-.602,lip,col)
    m.quad(a(0,hi-.602,lip),a(w,hi-.602,lip),a(w,hi-.602,1.871),a(0,hi-.602,1.871),ivory,105)
  }
  for(const [y,d,e,q,c]of [[-.602,1.941,1.73,-.602,ivory],[-.602,1.73,1.73,-.42,shadow],[-.42,1.73,-.045,-.42,0xb7ad9e],
    [0,-.045,2.098,0,0xd7d1c4]])
    m.quad(a(0,y,d),a(w,y,d),a(w,q,e),a(0,q,e),c,105)
  if(roof){stripe(0,.598,1.82,white);return}
  const bays=Math.max(1,Math.round(w/6.56)),b=w/bays
  stripe(0,.12,1.82,white)
  for(let j=0;j<bays;j++){
    const x=j*b,t=x+b,r=x+.148,l=t-1.048
    face(r,l,h+.12,h+.778,1.82,peach)
    face(r,l,h+.778,h+1.026,1.82,white)
    m.quad(a(r,1.026,1.82),a(l,1.026,1.82),a(l,1.026,1.695),a(r,1.026,1.695),ivory,106)
    for(const u of [r,l]){
      m.quad(a(u,.12,1.82),a(u,.12,1.694),a(u,1.026,1.694),a(u,1.026,1.82),ivory,106)
      m.pipe(a(u,.02,1.738),a(u,1.034,1.738),.025,metal,4)
    }
    for(const v of [.276,.458,.64,.823,1.026]){
      face(l,j===bays-1?t:t+.148,h+v-.014,h+v+.022,1.72,metal,105)
      if(j===0)face(0,r,h+v-.014,h+v+.022,1.72,metal,105)
    }
    if(z>.01){
      inset(x,t,h,h+z,.025,0x865543)
      if(b>5){
        const c=x+b*.48
        inset(c-.947,c+.927,h+.89,h+z-.51,.043,0x313939,105)
        for(const f of [c-.962,c,c+.908])inset(f,f+.047,h+.88,h+z-.474,.07,0xaaa99e,105)
        for(const v of [.87,z-.51])inset(c-.962,c+.954,h+v,h+v+.052,.073,0xc4bfb1,105)
      }
      inset(x+.18,x+.966,h+.02,h+z-.57,.044,0x56483e,105)
      inset(x+.28,x+.88,h+1.22,h+z-.65,.056,0x323e40,105)
      inset(t-1.846,t-.31,h+.94,h+z-.51,.041,0x303b3d,105)
      for(const f of [t-1.88,t-1.11,t-.322])inset(f,f+.057,h+.9,h+z-.462,.064,0xcecac0,105)
      for(const y of [.92,z-.516])inset(t-1.89,t-.27,h+y,h+y+.055,.066,0xcecac0,105)
      if(j%2===0) m.pipe(a(t-.108,.01,1.541),a(t-.108,z-.395,1.541),.035,0xaca69d,5)
    }
  }
}
function endFront(m:Lot,n:number,write:Ink){
  const {p,w}=gable(m.grade.surface,n),h=floors(n,n===15),{face,rib}=panel(m,p)
  const wet=n===16,front=wet ? .235:n===15 ? .336:.139
  for(let i=0;i<h.length-1;i++){
    face(0,w,h[i]-.061,h[i+1]+.01,front,peach)
    face(0,w,h[i]-.218,h[i]+.36,front+.023,white)
  }
  rib(0,.55,h[0]-.042,h[h.length-1],front+.035,white,front-.162)
  rib(w-.564,w,h[0]-.042,h[h.length-1],front+.035,white,front-.162)
  rib(-.02,w+.02,h[h.length-1]-.53,h[h.length-1]+.47,front+.076,white,front-.43)
  if(wet)badge(m,p,w*.331,9.34,front+.071,16,write)
  // Both distant dormitories keep the level spacing of the installed model.
  for(const k of [-1,1]){
    if(wet&&k===1)continue
    const steps=floors(n,k>0),origin=k<0?0:w
    const c=wet?-1.648:-.971
    const path:Face=(u,y,d=0)=>p(origin+k*d,y,c-u)
    const length=wet?34.27:k<0&&n===17?5.16:12.845
    // The wall is the back of the extension, never in front of the original windows.
    for(let i=0;i<steps.length;i++){
      const roof=i===steps.length-1,y=steps[i],next=roof?0:steps[i+1]-y
      const width=wet&&i<2?backEntryEnd+c:length
      arc(m,p,origin,c,k,y,roof)
      if(n!==17||k<0)blade(m,path,width,y,wet?next:0,roof)
      if(!roof){
        const j=p(origin,y,c)
        m.pipe(j,p(origin,steps[i+1]-.367,c),.088,0xb69b8e,6)
      }
      // Short returns prevent a sky slit where the two floor widths differ.
      const q=(u:number,d:number,h:number)=>path(u,y+h,d)
      if(n!==17||k<0)m.quad(q(width,2.11,0),q(width,2.11,-.60),q(width,-.04,-.60),q(width,-.04,0),ivory,106)
      if(wet&&!roof){
        const R=(u:number,b:number)=>p(origin+.05,b,u)
        m.quad(R(c,y),R(front,y),R(front,steps[i+1]),R(c,steps[i+1]),0xb58671,106)
      }
    }
  }
}
// Recessed sash windows, two-level condenser brackets, clothes rails and
// the pale yellow opaque screens visible on the shop-side balconies.
function dormSide(m:Lot,write:Ink,n=16){
  const g=gable(m.grade.surface,n)
  const p:Face=n===16?store(m.grade.surface).p:(u,y,d=0)=>g.p(g.w+1.894+d,y,-.971-u)
  const {face,rib}=panel(m,p)
  const h=floors(n,true),length=n===16?25.6:22.4
  const steel=0xc1bdb2
  const unit=(x:number,y:number)=>{
    rib(x-.376,x+.376,y,y+.537,.31,0xe5e0d4,-.113)
    for(const u of [x-.29,x+.29])rib(u-.028,u+.028,y-.054,y-.009,.337,0x8c8376,-.14)
    const fan=(i:number,r:number)=>p(x-.087+r*Math.cos(pi*i/8),y+.256+r*Math.sin(pi*i/8),.321)
    for(let i=0;i<16;i++){
      m.tri(p(x-.087,y+.256,.321),fan(i,.191),fan(i+1,.191),0x8b8e87,105)
      if(i%2===0)m.tri(p(x-.087,y+.256,.327),fan(i,.181),fan(i+1,.123),0x7b7d77,105)
    }
    face(x+.173,x+.312,y+.411,y+.463,.322,0xadac9c,105)
  }
  const hanging=[0xdcd8c8,0x423733,0x30313e,0xaaa79f,0xe4dfd1,0x605250,0x5b3035,0xefebe0,0x4b5b5f]
  const laundry=(a:number,b:number,y:number,z:number,k:number)=>{
    m.pipe(p(a,y+z-.605,-.327),p(b,y+z-.605,-.327),.022,steel,4)
    for(let j=0;j<6;j++){
      const x=a+.185+j*(b-a-.368)/5,t=y+z-.65-.083*m.rand()
      const w=.154+.072*m.rand(),bot=t-.517-.505*m.rand(),d=-.232-.194*m.rand()
      const c=hanging[(j*7+k)%hanging.length]
      m.quad(p(x-.065,t,d),p(x+.073,t,d),p(x+w,t-.18,d+.053),p(x-w,t-.18,d+.015),c,105)
      m.quad(p(x-w,t-.18,d+.015),p(x+.036,t-.18,d+.082),p(x+.012,bot,d+.105),p(x-w-.031,bot+.062,d),c,105)
      m.quad(p(x+.036,t-.18,d+.082),p(x+w,t-.18,d+.053),p(x+w-.027,bot+.04,d+.019),p(x+.012,bot,d+.105),c,105)
    }
  }
  for(let i=0;i<h.length;i++){
    const y=h[i],next=h[i+1]
    const width=n===16&&i<2?entryEnd:length
    face(0,width,y-.484,y+.075,.074,white)
    face(0,width,y-.302,y-.238,.082,bead,105)
    m.quad(p(0,y-.481,.072),p(width,y-.481,.072),p(width,y-.481,-1.43),p(0,y-.481,-1.43),shadow,105)
    m.quad(p(0,y+.075,.072),p(width,y+.075,.072),p(width,y+.075,-1.43),p(0,y+.075,-1.43),ivory,105)
    if(i===h.length-1)continue
    const pitch=next-y
    for(let j=0;j<Math.round(width/3.2);j++){
      const a=3.2*j,b=a+3.2
      face(a,b,y,next,-1.43,0x946957)
      face(a+.18,b-.138,y+.177,next-.55,-1.382,j%2===0?0x414039:0x4a5151,105)
      for(let k=0;k<4;k++){
        const u=a+.197+k*.697
        face(u,u+.058,y+.153,next-.544,-1.35,0xb3b3a9,105)
        const tint=[0x827d70,0x555659,0x716859,0x77736b][(k+i+j)%4]
        face(u+.085,u+.653,y+.357,next-.907,-1.348,tint,105)
      }
      face(a+.18,b-.138,next-1.04,next-.981,-1.316,0xc4bfb1,105)
      const col=j%2?0xd1a188:white
      rib(a-.142,a+.142,y-.18,next+.034,.127,col,-1.48)
      if(j%2===0)rib(a-.335,a+.335,y-.12,next+.013,.131,white,-.15)
      if(!i){
        face(a+.13,b-.13,y+.032,y+.838,.024,0xd9c574)
        face(a+.13,b-.13,y+.838,y+.886,.027,white)
      }else{
        face(a+.13,b-.13,y+.058,y+.239,.046,ivory)
        for(const v of [.408,.623,.852,1.027]){
          face(a+.128,b-.128,y+v-.024,y+v+.022,.037,steel,105)
          face(a+.128,b-.128,y+v+.022,y+v+.035,.047,white,105)
        }
        for(const v of [.215,1.59,2.963])m.pipe(p(a+v,y+.196,.041),p(a+v,y+1.043,.041),.026,steel,4)
      }
      if(j%2||i===0&&j===2){
        unit(a+(j%2===0 ? .04:0),y+.134)
        if(i||j===1)unit(a,y+.79)
      }
      if((i*3+j)%7!==0)laundry(a+.296,b-.303,y,pitch,3*i+j)
    }
  }
  if(n===16)badge(m,p,6.565,10.49,.193,16,write)
  // The edge outside the stair entry is an original white tiled pier.
  const lo=h[0]-.121,hi=h[h.length-1]
  rib(-.158,.158,lo,hi,.15,white,-1.532)
  if(n===16)rib(entryEnd-.158,entryEnd+.158,lo,h[2],.15,white,-1.532)
  rib(length-.158,length+.158,n===16?h[2]-.484:lo,hi,.15,white,-1.532)
  if(n===16)m.quad(p(0,lo,0),p(0,lo,-2.01),p(0,hi,-2.01),p(0,hi,0),white,106)
  else{
    const back:Face=(u,y,d=0)=>p(u,y,-.459+d)
    const {face,rib}=panel(m,back)
    face(0,length,1.333,lo-.277,0,0x695c4b,105)
    for(let j=0;j<7;j++){
      const x=3.2*j
      rib(x-.157,x+.157,1.441,lo,.52,ivory,-.356)
      face(x+.209,x+2.983,3.37,lo-.504,.026,0x343633,105)
      for(let k=0;k<4;k++)face(x+.26+.647*k,x+.309+.647*k,3.41,lo-.526,.036,shadow,105)
    }
  }
}
// Solid floor and side return under the market. The adjoining entrance
// ramp and public pavement are not part of the upper corridor mesh.
type Quad=(a:P,b:P,c:P,d:P,col:number,k?:number)=>void
function undercroft(data:SurfaceData,wall:Quad){
  const {p}=gable(data,16)
  const at=(i:number,h:number)=>p(-1.875*Math.sin(i*pi/24),h,-1.648+1.751*Math.cos(i*pi/24))
  for(let i=0;i<12;i++){
    wall(at(i,2.06),at(i+1,2.06),at(i+1,5.91),at(i,5.91),i<3?ivory:0x98b0bb,106)
  }
  for(let i=0;i<11;i++){
    const u=1.648+i*2.84,v=u+2.84
    wall(p(-1.875,2.06,-u),p(-1.875,2.06,-v),p(-1.875,5.924,-v),p(-1.875,5.924,-u),0x8b907f,106)
  }
  wall(p(-1.875,2.06,-32.888),p(7.487,2.06,-32.888),p(7.487,6.24,-32.888),p(-1.875,6.24,-32.888),0xa28471,106)
}
function marketSide(m:Lot){
  const {p}=gable(m.grade.surface,16),left:Face=(u,y,d=0)=>p(-1.875-d,y,-1.648-u)
  const {face,rib}=panel(m,left)
  undercroft(m.grade.surface,(a,b,c,d,f,k)=>m.quad(a,b,c,d,f,k))
  for(let i=0;i<10;i++){
    const a=.06+i*2.84,b=a+2.84
    face(a,b,3.13,5.731,.064,[0x8cabb8,0x8fa3be,0xb2c3cb,0xbad0d2,0x8fa99f,0x91aaa0][i%6],105)
    rib(a-.061,a+.079,2.62,5.78,.196,white,-.093)
    rib(a,b,5.52,5.708,.294,0xcacbbf,-.058)
    face(a+.17,b-.16,4.68,4.921,.078,0xd2d2bf,105)
    for(let j=0;j<4;j++){
      const x=a+.155+j*.636
      face(x,x+.52,3.672,4.343,.087,[0x678d69,0xb8c0a4,0xc5d1bb,0x6b8391][(j+i)%4],105)
    }
  }
}
// Concentric tiled returns of the two glazed common rooms. Their walls,
// front apron and step thresholds share one set of coordinates.
function lobby(data:SurfaceData,n:number,wall:Quad,slab:Quad,m?:Lot){
  const l=n===17
  // The new 17/18 flights finish at t=7.9 in the entry frame. Move
  // the whole curved room, including its apron, so the threshold lands
  // inside the shared upper paving instead of on the last two risers.
  const measured=data.west?.court??
    data.layers?.fit?.file.sha256==='de5e09c3a8095a6c2f332d2a9a5c59ab8fa8ecf42392033f1197da7b01cf70ba'
  const recess=l&&measured?2.30:0
  const s=l?19.04:91.84,w=l?10.86:9.48
  const y=l?3.102:3.413,win=l?5.827:6.55,head=l?7.47:8.525,top=l?8.95:9.77
  const a=l?-14.17:-15.7,b=l?1.07:1.7,c=l?.838:1.236
  const station=(s:number,t:number,y:number):P=>{
    const [x,,z]=roadPoint(data,s,t-recess)
    return [x,y,z]
  }
  const at=(u:number,h:number,d=0)=>station(s+w*u,a+b*u+c*Math.sin(pi*u)+d,h)
  const count=20
  const colour=[0x636663,0x615f59,0x454949,0x515451,0x535554,0x72736c,0x67685d]
  for(let i=0;i<count;i++){
    const u=i/count,v=(i+1)/count
    const face=(lo:number,hi:number,d:number,col:number,k=106)=>{
      m?.quad(at(u,lo,d),at(v,lo,d),at(v,hi,d),at(u,hi,d),col,k)
    }
    const strip=(h:number,d:number,e:number,col:number)=>{
      m?.quad(at(u,h,d),at(v,h,d),at(v,h,e),at(u,h,e),col,106)
    }
    const under=win-1.232
    wall(at(u,y-1.226,-.438),at(v,y-1.226,-.438),at(v,top,-.438),at(u,top,-.438),0xb79a84)
    const threshold=(x:number)=>station(s+w*x,l?-12.647:-10.52,l?3.093:3.402)
    slab(at(u,y,-.447),at(v,y,-.447),threshold(v),threshold(u),i%4===0?0xcbbda9:0xd3c4ae)
    // The apron below 15 and 16 is one continuous tiled surface.
    if(!m)continue
    face(y-.044,under+.293,-.417,0x796d5c,105)
    const door=i>=9&&i<=11
    face(door?y+.034:y+.574,under+.26,-.391,door?0x3d4544:colour[(i+2)%7],105)
    face(under+.15,under+.23,-.351,0xd1cdbf,105)
    if(!door)face(y+.473,y+.559,-.318,0xd1cdbf,105)
    if(i%2===0||door)m.pipe(at(u,door?y+.056:y+.468,-.314),at(u,under+.295,-.314),.029,0xcac5b9,4)
    if(door&&i>9)m.pipe(at(u,y+.758,-.273),at(u,y+1.119,-.273),.028,metal,4)
    // Deep ledge and fine shadow line beneath the window breast.
    strip(under+.252,-.481,.071,0xafa798)
    face(under+.252,under+.581,.071,ivory)
    face(under+.581,under+.612,.075,0x736d5d,105)
    face(under+.612,win,.069,white)
    face(win,win+.047,.082,ivory)
    strip(win+.047,-.097,.081,white)
    face(win,head,-.09,colour[(i+3)%7],105)
    face(head-.515,head-.466,-.027,white,105)
    face(head-.464,head,-.04,colour[(i+5)%7],105)
    face(head,head+.377,.078,white)
    strip(head,-.093,.079,ivory)
    face(head+.377,head+.422,.07,0x8c8379,105)
    face(head+.422,top-.093,.069,peach)
    face(top-.093,top+.064,.073,ivory)
    strip(top+.064,.074,-2.746,0xb5a994)
    m.pipe(at(u,win+.04,-.014),at(u,head+.073,-.014),.031,white,4)
    if(i%4===0)m.pipe(at(u,win+.032,.004),at(u,head+.012,.004),.061,ivory,6)
    if(i===1||i===17||i===8&&l){
      const p=(x:number,d:number)=>at(x,y-.802,d)
      m.solid([p(u,-.252),p(v,-.252),p(v,.078),p(u,.078)],under-y+1.152,ivory)
    }
  }
  for(const k of [0,1]){
    wall(at(k,y-1.226,-.438),at(k,y-1.226,-2.745),at(k,top,-2.745),at(k,top,-.438),0xb09888)
    if(m){
      for(const [lo,hi,col] of [[y-1.16,win-.96,0xb09680],[win-.96,win,ivory],[win,head,0x64665f],[head,head+.38,white],[head+.38,top,peach]])
        m.quad(at(k,lo,.06),at(k,lo,-2.752),at(k,hi,-2.752),at(k,hi,.06),col,106)
      m.pipe(at(k,y-.246,.033),at(k,head+.351,.033),.121,white,8)
    }
    const toe=station(s+w*k,l?-12.647:-10.52,l?3.093:3.402)
    wall(at(k,y,-.447),toe,station(s+w*k,l?-12.647:-10.52,y-1.389),at(k,y-1.389,-.447),0xb59a84)
  }
  wall(at(0,y-.744,-2.744),at(1,y-.744,-2.744),at(1,top,-2.744),at(0,top,-2.744),0xaa8c78)
}
function greenShop(m:Lot){
  const {p,w}=gable(m.grade.surface,15),{face,rib}=panel(m,p)
  const a=1.782,b=w-1.979
  face(.07,w-.07,2.54,6.87,.296,ivory)
  face(a,b,2.54,6.279,.327,0x91b97e)
  rib(a-.204,b+.24,6.252,6.774,.391,ivory,.153)
  for(let j=0;j<6;j++){
    const x=a+.174+j*(b-a-.31)/6,h=x+(b-a-.31)/6-.095
    face(x,h,j===5?3.001:3.787,5.865,.352,j%2===0?0x4d5747:0x525a4c,105)
    for(const u of [x-.024,h])face(u,u+.046,3.506,5.934,.377,ivory)
    for(const y of [3.698,4.763,5.836])face(x,h,y,y+.074,.382,ivory)
    if(j===5)continue
    for(let i=0;i<8;i++){
      const q=(k:number,r:number)=>p((x+h)/2+r*Math.cos(k*pi/4),5.329+r*Math.sin(k*pi/4),.391)
      m.quad(q(i,.174),q(i+1,.174),q(i+1,.138),q(i,.138),white,105)
    }
    face(x+.133,h-.131,3.903,4.426,.389,0xcacbb0,105)
  }
}
export function dormitoryFrontages(grade:Lot['grade'],lot:typeof Lot,ink:Ink){
  return [17,16,15].map(n=>{
    const {p}=gable(grade.surface,n)
    const m=new lot(grade,p(3,10,-9),12862+n)
    m.finishKind=106
    endFront(m,n,ink)
    if(n===16){dormSide(m,ink);marketSide(m)}
    if(n===17)dormSide(m,ink,17)
    if(n===15)greenShop(m)
    if(n!==16){
      const draw:Quad=(a,b,c,d,k)=>m.quad(a,b,c,d,k,106)
      lobby(grade.surface,n,draw,draw,m)
    }
    return m.finish('hsbalcony'+n,'华山 '+n+' 栋 · 主街廊道','huashan/871201137.0',['district.hsroads.north','district.hsroads.yard'])
  })
}
export function dormitoryContacts(data:SurfaceData,place:Place){
  const walls:number[]=[],soffit:number[]=[]
  const add=(v:number[]):Quad=>(a,b,c,d)=>v.push(...a,...b,...c,...a,...c,...d)
  const wall=add(walls),slab=add(soffit),{p}=gable(data,16)
  undercroft(data,wall)
  slab(p(-1.875,5.896,-1.61),p(-1.875,5.896,-32.888),p(7.47,5.896,-32.888),p(7.47,5.896,-1.61),0)
  slab(p(.01,5.895,.228),p(.01,5.895,-1.61),p(7.47,5.895,-1.61),p(7.47,5.895,.228),0)
  wall(p(.02,6.02,.235),p(7.49,6.02,.235),p(7.49,24.94,.235),p(.02,24.94,.235),0)
  wall(p(7.49,6.02,.235),p(7.49,6.02,-entryEnd),p(7.49,24.94,-entryEnd),p(7.49,24.94,.235),0)
  const beam=floors(16)[2]-.484
  wall(p(7.49,beam,-entryEnd),p(7.49,beam,-25.6),p(7.49,24.94,-25.6),p(7.49,24.94,-entryEnd),0)
  place('hs16-front-walls',walls)
  place('hs16-front-soffit',soffit)
  const a:number[]=[],b:number[]=[]
  for(const n of [15,17])lobby(data,n,add(a),add(b))
  place('hs-lobby-walls',a)
  place('hs-lobby-decks',b,true)
}
