// SPDX-License-Identifier: MIT
// West faces of 614119150 and 614119148. The normal points towards
// the lake. x,z are the existing north-west corners of the main walls;
// u runs along the corridor, t along the attached gable, h is world Y.
import type {Lot} from './xiyuanWest'
import {beds,treeBox,lowerGallery,back} from '../content/huashanGarden'
import {eastSite,edgeX,dressedGround} from '../content/huashanEastGround'
import {nineCameraBase} from '../content/huashanSeven'
import {eastX,eastZ,hallAxis,hallPoint,hallGallery,hallLevel,bayStation,sevenLine,sevenPoint,sevenDrop,cycleRow,cyclePose} from '../content/huashanEastSetback'
type P=[number,number,number]
type Plane=(u:number,t:number,h:number)=>P
type Write=(m:Lot,label:string,at:(u:number,v:number)=>P,ink:number)=>void
const walls=[
  {n:11,x:-1049.836,z:-339.991,y:-1.55,w:11.397,k:.00473,run:49.215,lo:2.67,levels:5},
  {n:10,x:-1035.725,z:-313.201,y:-.568,w:12.182,k:.00422,run:47.186,lo:2.67,levels:5},
  {n:9,x:-1032.602,z:-282.922,y:.42,w:13.057,k:0,run:26.92,lo:3.95,levels:3},
]
const ivory=0xe9e6df,plaster=0xdedcd3,green=0x8ea9a3,tile=0xbd887a,steel=0xbab6ad
function plaque(m:Lot,write:Write,p:Plane,text:string,z:number,h:number){
  const r=text==='10'?.271:text==='11'?.334:.401
  m.pipe(p(-.101,z,h),p(-.162,z,h),r,0xe7e7da,28,true)
  m.pipe(p(-.165,z,h),p(-.177,z,h),r-.034,0x354f84,28,true)
  const w=text==='10'?.229:text==='11'?.256:text.length===1?.435:.33
  const d=text==='9'||text==='10'?-.201:-.183
  write(m,text,(a,b)=>p(d,z+(text==='7'?-1:1)*(a-(text.length-1)*.5)*w,h+(text==='10'?.168-b*.346:text==='11'?.199-b*.417:text==='9'?.301-b*.634:.242-b*.511)),ivory)
}
// The lower original wall had a recessed blank panel in each bay. Fill
// only up to its own piers. Preserve the floor, returns and roof slabs.
function gable(m:Lot,q:typeof walls[number],p:Plane,write:Write){
  const {w,y,lo,n,levels}=q
  const pane=(a:number,b:number,l:number,h:number,d:number,col:number,k=106)=>
    m.quad(p(d,a,l),p(d,b,l),p(d,b,h),p(d,a,h),col,k)
  const stone=n===9?0xb68d7e:n===10?0xbc9581:0xb99182
  const end=lo+3.15*(levels-1)
  pane(0,w,n===9?lo-.76:y-.72,end,-.062,stone)
  pane(0,w,y-.68,n===9?y+.014:y+.38,-.083,0x83897d,88)
  if(n===9){
    // 11:34–11:38. The opaque west end below the number has pale gold
    // infill panels and a dark clerestory. The width is fixed by the two
    // existing jambs. Mullion spacing under the tree crowns is estimated.
    const a=.607,b=w-.607,sill=y+.014,head=lo-.76
    const frame=0x9e9986,dark=0x514c40
    pane(a,b,sill,head,-.056,dark,105)
    for(let j=0;j<8;j++){
      const l=a+(b-a)*j/8,r=a+(b-a)*(j+1)/8
      const tint=[0xb9a478,0xb39f74,0xbaa77e,0xbfaa80][j%4]
      for(const [low,high] of [[sill+.042,1.558],[1.613,2.677]])
        pane(l+.026,r-.026,low,high,-.069,tint,105)
      pane(l+.026,r-.026,2.768,head-.043,-.071,j%3?0x585447:0x665f4e,105)
      m.box(p(-.082,l,(sill+head)*.5),.046,head-sill,.043,frame)
      pane(l+.004,l+.018,sill+.047,head-.046,-.111,0xcfcbba,105)
    }
    m.box(p(-.082,b,(sill+head)*.5),.046,head-sill,.043,frame)
    for(const t of [sill+.019,1.586,2.719,head-.02]){
      m.beam(p(-.101,a,t),p(-.101,b,t),.068,t===2.719?.084:.049,frame)
      pane(a,b,t-.023,t-.008,-.138,dark,105)
    }
    // The deeper ceramic pier turns the corner under the open rails.
    // A green notice and red cabinet are visible on its west face.
    pane(-.052,.628,y-.26,lo-.398,-.242,ivory)
    for(const t of [-.052,.628])m.quad(p(-.242,t,y-.26),p(.016,t,y-.26),
      p(.016,t,lo-.398),p(-.242,t,lo-.398),plaster,106)
    pane(.044,.531,1.866,2.159,-.249,0xe6e5db,105)
    pane(.045,.532,2.028,2.159,-.255,0x387358,105)
    pane(.043,.203,1.869,2.031,-.256,0x387358,105)
    for(const h of [1.919,1.963])pane(.247,.493,h,h+.016,-.259,dark,105)
    m.box(p(-.303,.289,.989),.136,.803,.517,0xaba89a)
    pane(.061,.518,.62,1.36,-.376,0x9d342f,105)
    m.box(p(-.385,.468,1.013),.022,.089,.024,steel)
    m.pipe(p(-.29,.572,1.393),p(-.29,.572,3.372),.027,0xbbb5a5,6)
    m.pipe(p(-.29,.572,3.372),p(-.29,.018,3.477),.027,0xbbb5a5,6)
  }
  for(const a of [0,w-.6]){
    pane(a,a+.6,y-.57,end,-.097,ivory)
    for(const b of [a,a+.6])
      m.quad(p(-.1,b,y-.53),p(.072,b,y-.53),p(.072,b,end),p(-.1,b,end),plaster,106)
  }
  for(let j=0;j<levels;j++){
    const h=n===11&&!j?2.135:lo+j*3.15
    // Projected aprons share the same 3.15 m pitch as the existing GLB.
    const v=j===0&&n!==9?.208:.476
    for(const [a,b,d,c] of [[-.43,-.32,v-.040,0xb9b5a8],[-.32,-.222,v,ivory],
      [-.222,-.148,v+.028,green],[-.148,.056,v+.063,ivory],[.056,.127,v+.082,0xf4efe1]]){
      pane(.456,w+.03,h+a,h+b,-d,c)
      const cut=(z:number)=>m.quad(p(-d,z,h+a),p(.015,z,h+a),p(.015,z,h+b),p(-d,z,h+b),plaster)
      cut(.456);cut(w+.03)
      for(const y0 of [a,b])m.quad(p(-d,.456,h+y0),p(-d,w+.03,h+y0),p(.01,w+.03,h+y0),p(.01,.456,h+y0),c)
    }
    // The upper courses and the native profile meet at the same cap.
    if(j>0)pane(.48,w-.395,h+.127,h+.758,-.487,stone)
  }
  // F1384–89 and F1395–96 put the No. 9 disc above the shutter,
  // slightly nearer the white corner pier than the middle mullion.
  plaque(m,write,p,''+n,n===11?6.99:w*(n===10?.626:.624),n===11?3.43:lo+(n===10?1.687:1.86))
  if(n===10){
    // Small black on white building plate and meter on the service pier
    // are distinct from the circular number behind the palm in B030.
    pane(.03,.772,-.605,2.223,-.147,ivory)
    pane(.127,.68,1.176,1.577,-.164,0xdbd9cb)
    write(m,'10',(a,b)=>p(-.175,.425+(a-.5)*.19,1.524-b*.207),0x35403b)
    pane(.167,.59,1.236,1.26,-.177,0x41433f,105)
    m.box(p(-.211,.443,.524),.184,.792,.53,0x767a74)
    m.box(p(-.314,.443,.524),.035,.765,.492,0xd5d5c8)
    m.box(p(-.338,.622,.47),.023,.123,.026,0x74746c)
    for(const t of [.019,.095]){
      m.pipe(p(-.166,t,-.456),p(-.166,t,2.208),.025,0x736e64,7)
      m.pipe(p(-.168,t,.364),p(-.378,t,.364),.027,steel,7)
    }
    m.pipe(p(-.121,w-1.19,-.058),p(-.121,w-1.19,2.237),.046,0x535652,7)
  }
  if(n===11){
    pane(0,.636,y-.337,lo+6.3,-.141,ivory)
    for(const a of [0,.636])m.quad(p(-.141,a,y),p(.166,a,y),p(.166,a,lo+6.3),p(-.141,a,lo+6.3),plaster,106)
    // Meter cabinet and a short rainwater return at the pavement end.
    const lower=p(-.395,w-1.096,0),h=m.grade.surface.height(lower[0],lower[2])+.156
    const pt=(u:number,t:number,b:number)=>p(-.395+u,w-1.096+t,h+b)
    m.box(pt(0,0,.665),.54,1.33,1.125,0xa4aca4)
    m.box(pt(0,0,1.377),.594,.073,1.169,0xbfc5ba)
    for(const a of [-.258,.258]){
      m.box(pt(-.279,a,.665),.018,1.221,.484,0xc4c7b8)
      for(let i=0;i<4;i++)m.box(pt(-.295,a,.965+i*.045),.012,.016,.348,0x777e73)
      m.box(pt(-.306,a+.102,.756),.022,.121,.025,0x616a64)
    }
    for(const a of [-.556,-.477]){
      m.pipe(pt(.14,a,1.32),pt(.14,a,3.06),.024,0x565858,7)
      m.pipe(pt(.14,a,3.06),pt(.44,a,3.06),.024,0x565858,7)
    }
    pane(w-2.34,w-1.75,y+1.84,y+2.10,-.091,0x497a54)
  }
}
// Two tangent quarter circles use the 11/12/13 courtyard radii, the
// same jamb and the same number of divisions used by hs1113/court.py.
// A short return closes into the tile gable. The longer side remains open.
const rails=[.255,.448,.641,.834,1.027]
const nosing=[
  [-.470,0,-.405,.095,0xcac9bd],[-.405,.095,-.295,.095,ivory],
  [-.295,.095,-.199,.095,green],[-.199,.095,.003,.095,ivory],
  [.003,.095,.041,.095,0xf3f0e7],[.041,.095,.041,0,plaster],[.041,0,0,0,ivory]]
function arc(m:Lot,p:Plane,h:number,edge:number,roof:boolean){
  const center=edge+1.77
  const v=(j:number,y:number,d=0):P=>{
    const a=j<10?1.5*Math.PI-j*Math.PI/20:Math.PI-(j-10)*Math.PI/30
    const r=(j<10?1.03:1.77)+d
    return p((j<10?.106:.846)+Math.cos(a)*r,center-Math.sin(a)*r,h+y)
  }
  const inner=(j:number,y:number)=>j<11?p(.166,center+1.03-j*.11,h+y)
    :p(.166+.68*(j-10)/15,center-.07-.329*(j-10)/15,h+y)
  for(let j=0;j<25;j++){
    const k=j+1
    for(const [a,d,b,e,c] of nosing)
      m.quad(v(j,a,d),v(k,a,d),v(k,b,e),v(j,b,e),c,106)
    m.quad(inner(j,-.47),inner(k,-.47),v(k,-.47),v(j,-.47),0xb5b4a8)
    m.quad(inner(j,0),v(j,0),v(k,0),inner(k,0),0xccc6b9,107)
    if(roof)continue
    if(j<9){
      m.quad(v(j,0),v(k,0),v(k,.848),v(j,.848),tile,106)
      m.beam(v(j,.852),v(k,.852),.123,.066,ivory)
    }
    for(const y of rails){
      if(j<9&&y<1)continue
      m.pipe(v(j,y,-.015),v(k,y,-.015),y>1?.028:.018,y>1?plaster:0x85918e,5)
    }
  }
  if(!roof)for(const j of [0,5,9,13,17,21,25])
    m.pipe(v(j,.028,-.015),v(j,1.035,-.015),.029,steel,6)
}
function front(m:Lot,q:typeof walls[number],p:Plane){
  const {run,lo,n,levels,y}=q
  const edge=n===10?-2.015:n===9?-1.858:n===7?-1.817:-1.409
  const start=.846,count=n===10?12:n===11?13:Math.round((run-start)/3.80)
  const station=(i:number,beg:number,qty:number)=>
    n===10||n===11?Math.max(beg,bayStation(n,false,i)):beg+i*(run-beg)/qty
  const rect=(a:number,b:number,l:number,h:number,d:number,col:number,k=106)=>
    m.quad(p(a,d,l),p(b,d,l),p(b,d,h),p(a,d,h),col,k)
  if(n!==11){
    // Full-height corner piers carry the projecting edge. Individual
    // lintels turn the corner beneath each floor.
    const top=lo+(levels-1)*3.15-.453
    rect(.022,.728,y-.226,top,-.535,ivory)
    for(const z of [.022,.728])
      m.quad(p(z,-.535,y-.226),p(z,.164,y-.226),p(z,.164,top),p(z,-.535,top),plaster,106)
    for(let j=0;j<levels;j++){
      const lower=lo+j*3.15-.58
      m.beam(p(.38,-.318,lower),p(.38,-1.384,lower),.45,.234,plaster)
    }
  }
  // The first two decks of 11 are already authored, including the
  // original tiled pier and guard. Extend the same section up to the roof.
  for(let j=n===11?2:0;j<levels;j++){
    const h=lo+j*3.15
    arc(m,p,h,edge,j===levels-1)
    for(const [a,d,b,e,c] of nosing){
      m.quad(p(start,edge-d,h+a),p(run,edge-d,h+a),p(run,edge-e,h+b),p(start,edge-e,h+b),c,106)
    }
    for(const y1 of [h-.47,h]){
      m.quad(p(start,edge,y1),p(run,edge,y1),p(run,-.007,y1),p(start,-.007,y1),y1<h?0xb5b4a8:0xccc6b9,107)
      m.tri(p(.166,edge+1.70,y1),p(start,edge+1.371,y1),p(start,.04,y1),y1<h?0xb5b4a8:0xccc6b9)
    }
    m.quad(p(run,edge,h-.47),p(run,-.007,h-.47),p(run,-.007,h),p(run,edge,h),plaster,106)
    if(j===levels-1)continue
    // The west end is the service side. A continuous exposed drain
    // runs behind the hanger brackets. High vents flank the doors.
    if(n===9||n===10||n===7){
      const d=n===7?-.154:-.451
      const back=(a:number,b:number,l:number,y:number,depth:number,c:number,k=106)=>
        rect(a,b,h+l,h+y,d-depth,c,k)
      if(n!==10)back(.72,run,.012,2.68,0,n===9?0xb78e7b:0xb78a76)
      m.pipe(p(.72,d-.111,h+2.48),p(run,d-.111,h+2.48),.045,0xd1ccc0,7)
      m.pipe(p(.72,d-.121,h+2.38),p(run,d-.121,h+2.38),.022,0x77766d,6)
      const rooms=n===10?12:Math.round((run-.8)/3.59)
      for(let i=0;i<rooms;i++){
        const a=station(i,.8,rooms),b=station(i+1,.8,rooms)
        const x=(a+b)*.5
        if(n===10)back(i===0?.72:a,b,.012,2.68,0,0xb78a76)
        back(x-.535,x+.535,.013,2.272,.016,0xcdbfa7)
        back(x-.493,x+.493,.033,2.232,.028,0x494944,105)
        back(x-.449,x+.449,.072,1.901,.041,0x807f76,105)
        back(x-.356,x+.356,.41,1.612,.047,0x79786e,105)
        back(x-.449,x+.449,1.976,2.179,.046,0x373b3a,105)
        for(const offset of [-.257,0,.257])
          back(x+offset-.016,x+offset+.016,1.976,2.179,.058,0xb4b4a9,105)
        const u=b-.52
        back(u-.219,u+.219,1.491,2.154,.016,0xdad1bd,105)
        back(u-.183,u+.183,1.53,2.115,.037,0x4e524f,105)
        back(u-.121,u+.121,1.572,2.073,.048,0x333c3c,105)
        const t=a+.469
        m.beam(p(t-.302,d-.157,h+1.948),p(t+.302,d-.157,h+1.948),.272,.484,0xc4c0b0)
        back(t-.246,t+.155,1.747,2.149,.312,0x757a74,105)
        for(let r=0;r<6;r++)
          back(t-.246,t+.155,1.77+r*.063,1.787+r*.063,.322,0xb4b5ae,105)
        for(const side of [-1,1])
          m.beam(p(t+side*.209,d,h+1.686),p(t+side*.209,d-.333,h+1.686),.047,.048,0x73746e)
        m.pipe(p(t-.267,d-.216,h+2.10),p(t-.267,d-.216,h+2.65),.023,plaster,6)
        m.beam(p(a,d-.107,h+2.638),p(a,edge+.13,h+2.638),.146,.128,0xc6c3b7)
      }
    }
    const passage=n===10?[[start,23.606],[26.165,run]]:[[start,run]]
    for(const [l,r] of passage)for(const y2 of rails)
      m.pipe(p(l,edge+.015,h+y2),p(r,edge+.015,h+y2),y2>1?.028:.018,y2>1?plaster:0x85918e,6)
    for(let i=0;i<count;i++){
      const a=station(i,start,count),unit=station(i+1,start,count)-a
      for(const r of [.25,.75]){
        const center=a+unit*r,w=n===9?(i%3===1?unit*.398:unit*.345):i===2||i===5?.98:1.21
        if(n===10&&center>23.39&&center<26.42)continue
        const x=center-w/2,z=center+w/2
        rect(x,z,h+.034,h+.895,edge-.045,n===9?0xc4917e:0xc89382)
        rect(x,z,h+.034,h+.895,edge+.084,0x946b60)
        m.beam(p(x-.022,edge+.018,h+.914),p(z+.022,edge+.018,h+.914),.176,.131,ivory)
        for(const u of [x,z]){
          m.quad(p(u,edge-.045,h+.032),p(u,edge+.084,h+.032),p(u,edge+.084,h+.895),p(u,edge-.045,h+.895),plaster,106)
          m.pipe(p(u,edge+.021,h+.041),p(u,edge+.021,h+1.032),.026,steel,6)
        }
      }
      for(const u of [a+.5*unit,a+unit])if(n!==10||u<23.606||u>26.165)m.pipe(p(u,edge+.018,h+.027),p(u,edge+.018,h+1.032),.019,steel,6)
    }
  }
  // Rooms and clerestories in the lower tier of 10.
  if(n!==10)return
  const h=lo-3.15,base=Math.min(h,y+.01),top=h+2.74
  for(let i=0;i<count;i++){
    const a=station(i,.728,count),b=station(i+1,.728,count)
    rect(a,b,base-.312,top,-.425,i%2?0xb58976:0xbe907c)
    const cut=(u:number,v:number,l:number,h:number)=>{
      rect(u-.05,v+.05,l-.045,h+.045,-.443,0xe0d8c6)
      rect(u,v,l,h,-.459,0x424846,105)
      rect(u+.019,(u+v)/2-.014,l+.027,h-.027,-.472,0x343432,105)
      rect((u+v)/2-.024,(u+v)/2+.026,l,h,-.481,0x929187,105)
      if(l<0)m.beam(p(u-.066,-.492,-.524),p(v+.066,-.492,-.524),.215,.073,0xafa99f)
    }
    cut(a+.284,a+1.055,base+.016,h+2.166);cut(b-1.037,b-.39,h+1.414,h+2.064)
    rect(b-.794,b-.302,h+2.30,h+2.396,-.46,0x686763,105)
    for(const l of [0,1])m.pipe(p(a+.174+l*.057,-.49,base),p(a+.174+l*.057,-.49,top),.021,0xd8d6c8,6)
    const sx=a+1.915
    m.beam(p(sx-.43,-.615,h+2.084),p(sx+.43,-.615,h+2.084),.324,.487,0xbab8ab)
    m.pipe(p(sx,-.762,h+2.08),p(sx,-.813,h+2.08),.185,0x6a716a,13,true)
    for(let u=-2;u<=2;u++)m.beam(p(sx-.18,-.822,h+2.08+u*.059),p(sx+.18,-.822,h+2.08+u*.059),.011,.019,0xa5a99f)
    m.pipe(p(sx+.28,-.716,h+1.877),p(sx+.28,-.716,h+.122),.028,0xc8c3b6,7)
  }
}
function parcel(m:Lot,write:Write,p:Plane){
  const sign=(u:number,v:number,l:number,h:number,t:number,c:number)=>
    m.quad(p(u,t,l),p(v,t,l),p(v,t,h),p(u,t,h),c,105)
  // Printed fascia on the opaque west return only. The locker aisle and
  // the doors beginning at u=14.2 are left unaltered.
  sign(.03,13.82,-.03,3.53,-.187,0x424643)
  for(let i=0;i<8;i++){
    const x=.16+i*1.69
    sign(x,x+1.578,.61,3.37,-.196,i%2===0?0x666a61:0x747569)
    sign(x,x+1.578,2.88,3.34,-.203,0x51574f)
    sign(x,x+.042,.6,3.37,-.218,steel)
  }
  for(const [a,b,c] of [[2.138,8.736,0x6887b9],[9.054,13.734,0xc4c5be]]){
    sign(a,b,.694,2.731,-.29,0xe6dec9)
    sign(a+.047,b-.047,.756,2.671,-.308,c)
    for(const h of [.694,2.723])m.beam(p(a-.023,-.287,h),p(b+.023,-.287,h),.115,.069,0x8c8476)
  }
  sign(6.5,8.647,2.22,2.641,-.339,0x9e5138)
  sign(5.292,8.639,.816,.94,-.355,0xd6a076)
  write(m,'校园通快递',(a,b)=>p(4.975-a*.521,-.368,2.382-b*.551),ivory)
  write(m,'自助取件',(a,b)=>p(4.457-a*.381,-.366,1.549-b*.448),ivory)
  write(m,'校园通快递柜',(a,b)=>p(13.178-a*.584,-.364,2.347-b*.581),0x233457)
  write(m,'自助取件',(a,b)=>p(12.291-a*.404,-.366,1.587-b*.428),0x30405c)
}
// Raised lawn under the windowless end walls. The road narrows to a
// tangential strip beside the meter box at 11. Use its own surface datum
// and preserve the paved approach and parking bays at each end.
function verge(m:Lot,q:typeof walls[number],p:Plane){
  if(q.n!==11)return
  const r=2.24
  const edge=(z:number)=>{
    const [x,,w]=p(0,z,0),room=x-edgeX(w)
    return Math.min(Math.max(.317,room-.57),Math.max(.38,r-Math.max(0,z-8.59)*.55))
  }
  const start=.32,stop=q.w-.06
  const at=(t:number,d:number,h:number):P=>{
    const a=p(-d,t,0);a[1]=m.grade.surface.height(a[0],a[2])+h
    return a
  }
  const count=Math.ceil((stop-start)/.78)
  for(let i=0;i<count;i++){
    const a=start+(stop-start)*i/count,b=start+(stop-start)*(i+1)/count
    const u=edge(a),v=edge(b)
    m.beam(at(a,u,.134),at(b,v,.134),.14,.132,0xa7a59a)
    m.quad(at(a,u,.168),at(b,v,.168),at(b,.012,.168),at(a,.012,.168),0x868c5e,4)
    for(let j=0;j<6;j++){
      const t=a+(b-a)*m.rand(),d=.244+(edge(t)-.461)*m.rand()
      if(t>8.72&&d<1.07)continue
      m.plant(at(t,d,.145),.09+m.rand()*.115,j%2?2:5)
    }
    if(a<1.22||a>8.22&&a<9.95)
      for(let j=0;j<5;j++)m.plant(at(a+(b-a)*m.rand(),.74+.49*m.rand(),.156),.335+.225*m.rand(),3)
  }
  for(const t of [start,stop])m.beam(at(t,edge(t)+.068,.134),at(t,.032,.134),.135,.132,0xb9b6ac)
}

export function eastHalls(m:Lot,write:Write){
  eastSite(m.grade.surface,(a,b,c,d,ink,kind)=>m.quad(a,b,c,d,ink,kind))
  dressedGround(m.grade.surface,(a,b,c,d,ink,kind)=>m.quad(a,b,c,d,ink,kind))
  courtArcade(m)
  palmTen(m)
  fanVerge(m)
  for(let i=0;i<22;i++){
    const x=-1045.684+i*.197,z=-277.996+.289*m.rand()
    m.plant([x,m.grade.surface.height(x,z)-.016,z],.201+.236*m.rand(),i%5?2:3)
  }
  const prev=m.finishKind;m.finishKind=105
  for(const q of walls){
    const shift=eastX(q.x,q.z)-q.x
    const p:Plane=(u,t,h)=>{
      const x=q.x+u+q.k*t,z=q.z+t-q.k*u
      return [u<1?x+shift:eastX(x,z),h,eastZ(Math.max(q.x,x),z)]
    }
    gable(m,q,p,write)
    if(q.n===9){front(m,q,p);parcel(m,write,p)}
    else verge(m,q,p)
  }
  // Wire baskets, blue headshields and lamps share the exact tyre
  // line and lean of the two native cycle batches in huashanEastMeshes.
  for(let i=0;i<cycleRow.length;i++){
    const q=cyclePose(m.grade.surface,i)
    const shield=(a:number,b:number,h:number,d:number,c:number)=>
      m.quad(q(-a,-d,h),q(a,-d,h),q(b,-d+.057,h+.186),q(-b,-d+.057,h+.186),c)
    shield(.118,.142,.324,.603,0x5589b0)
    shield(.142,.164,.51,.546,0x588cbb)
    m.beam(q(-.102,-.519,.612),q(.102,-.519,.612),.064,.064,0xe9e6da)
    m.beam(q(-.161,-.629,.782),q(.161,-.629,.782),.192,.176,0x273541)
    m.beam(q(-.18,-.744,.875),q(.18,-.744,.875),.021,.032,0x3f4f5f)
    m.beam(q(-.076,-.743,.782),q(.076,-.743,.782),.015,.049,0xa1b7bf)
    for(const a of [-.16,.16]){
      m.pipe(q(a,-.734,.869),q(a,-.418,.836),.014,0x252c30,5)
      m.pipe(q(a,-.724,.867),q(a*.84,-.678,.666),.011,0x252c30,5)
    }
    m.beam(q(-.125,-.404,.956),q(.125,-.404,.956),.068,.066,0x5985af)
  }
  m.finishKind=prev
}
type Facing=(m:Lot,start:number,end:number,at:(s:number,y:number,d:number)=>P,high:(s:number)=>number)=>void
// The taller return in the opposite direction is the open lower storey
// above the stone terrace. The retaining wall and deck follow one curve.
export function eastSeven(m:Lot,write:Write,rubble:Facing){
  const prev=m.finishKind;m.finishKind=105
  // Bracket, cabinet and two lenses on the post next to the tiled nose.
  const [px,py,pz]=nineCameraBase
  const post=(d:number,h:number,s=0):P=>[px-.786*d+.618*s,py+h,pz-.618*d-.786*s]
  m.box(post(0,.0435),.26,.087,.26,0x817e72)
  m.box(post(-.159,3.0795),.239,.553,.206,0xd7d7cb)
  for(let j=0;j<6;j++)m.beam(post(-.233,3.0005+j*.035,.111),post(-.103,3.0005+j*.035,.111),.019,.009,0x888b80)
  m.pipe(post(0,3.7395),post(.82,3.7395),.026,ivory,9)
  for(const [d,h] of [[.014,4.0865],[.8,3.8755]]){
    m.pipe(post(d,h-.15),post(d,h),.029,ivory,7)
    m.beam(post(d-.065,h),post(d+.069,h),.195,.108,0xedece6)
    m.beam(post(d-.068,h-.009,.107),post(d+.071,h-.009,.107),.027,.101,0x222828)
    m.pipe(post(d,h-.012,.122),post(d,h-.012,.15),.033,0x4b5258,8,true)
  }
  const p=sevenPoint
  const q={n:7,x:-1063.557,z:-276.72,w:11.82,y:2.143,k:0,lo:5.82,levels:5,run:21.3}
  gable(m,q,p,write)
  front(m,q,p)
  // Deep open reveal and matching projections in the basement. Dark
  // back walls behind the pier line replace the former exposed grey bay.
  const under=(width:number,side:boolean)=>{
    const pt:Plane=(u,t,h)=>side?p(t,u,h):p(u,t,h)
    const bays=Math.round(width/3.83)
    m.quad(pt(0,-.78,2.12),pt(width,-.78,2.12),pt(width,-.78,5.38),pt(0,-.78,5.38),side?0x4c4e49:0x8f927c,105)
    m.quad(pt(0,-1.87,5.37),pt(width,-1.87,5.37),pt(width,-.75,5.37),pt(0,-.75,5.37),0xb1ad9f)
    if(side){
      m.beam(pt(0,-1.11,5.585),pt(width,-1.11,5.585),1.42,.468,ivory)
      m.quad(pt(0,-1.827,5.526),pt(width,-1.827,5.526),pt(width,-1.827,5.622),pt(0,-1.827,5.622),green)
    }
    for(let j=0;j<bays;j++){
      const a=j*width/bays,b=(j+1)*width/bays
      m.quad(pt(a+.215,-.816,2.22),pt(b-.23,-.816,2.22),pt(b-.23,-.816,4.88),pt(a+.215,-.816,4.88),side?0x434a4b:0xaaa98a)
      for(const x of [a+.39,.5*(a+b),b-.51])
        m.beam(pt(x-.034,-.84,3.57),pt(x+.034,-.84,3.57),.084,pt(x,-.84,4.9)[1]-pt(x,-.84,2.22)[1],0x888d85)
      m.beam(pt(a+.197,-.928,4.43),pt(b-.23,-.928,4.43),.082,.091,0x8d9285)
      const drop=sevenDrop(pt(a,-1.343,2.13)[0])
      const base=pt(a,-1.343,2.115)[1]-drop,head=pt(a,-1.343,5.443)[1]
      const pier=(u:number)=>{const v=pt(u,-1.343,2.115);v[1]=(base+head)/2;return v}
      m.beam(pier(a-.215),pier(a+.215),.43,head-base,plaster)
      m.beam(pt(a-.292,-1.343,5.23),pt(a+.292,-1.343,5.23),.59,.354,ivory)
      m.beam(pt(a,-1.436,5.26),pt(b,-1.436,5.26),.282,.255,0xbcb9ab)
    }
    m.beam(pt(0,-1.37,2.104),pt(width,-1.37,2.104),1.205,.164,0x99958a)
  }
  under(q.run,false);under(9.19,true)
  m.finishKind=104
  // Finish both returns below the terrace deck. The original rear
  // subgrade drops away there by more than a metre.
  const dst=sevenLine
  for(const i of [0,dst.length-1]){
    const [x,z,s,t]=dst[i]
    const drop=sevenDrop(x)
    m.quad([x,-2.154,z],p(s,t,-2.154),p(s,t,2.128),[x,2.128-drop,z],0x858477,104)
    m.beam([x,2.084-drop,z],p(s,t,2.084),.258,.121,0xbcb8a9)
  }
  for(let k=0;k+1<dst.length;k++){
    const [x,z,s,t]=dst[k],[X,Z,S,T]=dst[k+1]
    const len=Math.hypot(X-x,Z-z),u=(X-x)/len,v=(Z-z)/len
    const at=(l:number,y:number,d:number):P=>[x+u*l-v*d,y-.86-sevenDrop(x+u*l),z+v*l+u*d]
    const west=x<=-1067.322
    m.quad(at(0,-1.31,0),at(len,-1.31,0),at(len,2.969,0),at(0,2.969,0),west?0x5b544c:0x66695e)
    if(west)m.rubble(0,len*1.24,(l,h,d)=>at(l/1.24,h/1.24,d),()=>2.938*1.24,.656)
    else rubble(m,0,len,at,()=>2.938)
    m.beam(at(-.058,2.958,-.076),at(len+.058,2.958,-.076),west?.177:.283,.119,0xbcb9a9)
    const far=p(S,T,2.128),near=p(s,t,2.128)
    if(west)m.quad(at(0,2.983,0),at(len,2.983,0),far,near,0xa09a88,104)
    else if(s===S&&t===T)m.tri(at(0,2.983,0),at(len,2.983,0),near,0x6a7949,4)
    else m.quad(at(0,2.983,0),at(len,2.983,0),far,near,0x6a7949,4)
    for(let d=.09;!west&&d<len;d+=.215+m.rand()*.21){
      m.plant(at(d,2.941,-.274),.29+m.rand()*.17,2)
      if(k!==0||d<3.0)m.plant(at(d,3.07,-.577),.46+m.rand()*.235,3)
    }
    if(k===0){
      for(let i=1.13;i<len-.15;i+=1.18){
        // A row of concrete containers is visible above the short
        // retaining wall in video 2, seconds 34 to 36.
        m.beam(at(i-.53,3.216,-.293),at(i+.53,3.216,-.293),.552,.403,0x979780)
        m.beam(at(i-.549,3.439,-.293),at(i+.549,3.439,-.293),.593,.059,0xc9c5b3)
        for(const b of [-.261,.027,.322])
          m.plant(at(i+b,3.437,-.299),.72+m.rand()*.214,3)
      }
    }
  }
  // Follow the ground at the restored toe, including the last return
  // to the path behind the wall. Keep foliage inside the grass strip.
  for(let i=0;i<108;i++){
    const [x,,z]=p(-.508+i*.2,-3.021-.763*m.rand(),0)
    const y=m.grade.surface.height(x,z)
    m.plant([x,y-.023,z],.225+.295*m.rand(),i%4?2:5)
    if(i>75&&i%2===0)m.plant([x,y-.034,z-.337],.512+.248*m.rand(),3)
  }
  m.finishKind=prev
}

// Continue the original up-stepping roof and the court-facing side. Each
// room centre uses its original bay. The central bridge remains passable.
export function eastUpper(m:Lot,n:10|11){
  const axis=hallAxis[n===10?1:0],q=walls[n===10?1:0]
  const saved=m.finishKind;m.finishKind=105
  const primary:Plane=(s,t,h)=>hallPoint(axis,s,t,h)
  front(m,q,primary)
  steppedReturns(m,axis)
  for(const south of n===11?[false,true]:[false]){
    const depth=south?1.859:n===10?2.015:1.409
    for(let level=0;level<=7;level++){
      const height=hallLevel(n,level)
      const northInfill=n===11&&!south&&level<2
      const finish=n===11&&!south&&level>=2&&level<4
      if(!south&&!northInfill&&!finish&&level<4)continue
      const start=northInfill?28.836:Math.max(0,level-4)*4.85
      const end=axis.run
      const dep=south&&level===0?.416:depth
      const pt=(s:number,y:number,d=0)=>hallGallery(axis,south,level,s,dep+d,height+(northInfill&&y<0?y*.35/.47:y))
      const vertical=(a:number,b:number,y:number,Y:number,d:number,c:number,k=106)=>{
        m.quad(pt(a,y,d),pt(b,y,d),pt(b,Y,d),pt(a,Y,d),c,k)
      }
      if(!finish&&(south||level!==4)){
        for(const [a,d,b,e,c] of nosing)m.quad(pt(start,a,d),pt(end,a,d),pt(end,b,e),pt(start,b,e),c,106)
        for(const y of [0,-.47])
          m.quad(pt(start,y),pt(end,y),pt(end,y,-dep),pt(start,y,-dep),y===0?0xc9c4b9:0xb2aea0,107)
        for(const x of [start,end])m.quad(pt(x,-.47),pt(x,-.47,-dep),pt(x,0,-dep),pt(x,0),ivory)
      }
      if(level===7)continue
      const rise=hallLevel(n,level+1)-height
      const wall=-(dep-.302)
      const open=n===10||south
      const gapA=-1012.11-axis.x,gapB=-1009.56-axis.x
      const doorA=-1012.48-axis.x-axis.dx,doorB=-1010.994-axis.x-axis.dx
      if(!finish){
        const spans=open?[[start,doorA],[doorB,gapA],[gapB,end]]:[[start,end]]
        for(const [a,b] of spans){
          if(a>=b)continue
          for(const r of rails)vertical(a,b,r-.019,r+.019,.012,r>1?plaster:0x999d96,105)
          m.beam(pt(a,1.038),pt(b,1.038),.05,.055,steel)
        }
      }
      // A balcony floor can extend to the previous wall. Rooms above it
      // start one complete terrace farther back, including the first
      // exposed storey at Y=15.27.
      const roomStart=Math.max(start,Math.max(0,level-3)*4.85)
      for(let bay=0;bay<axis.bays;bay++){
        const l=Math.max(start,bayStation(n,south,bay)),b=bayStation(n,south,bay+1)
        if(b-l<.36)continue
        const ctr=(l+b)/2
        if(!finish){
          if(!open||ctr<gapA||ctr>gapB){
            for(const f of [.24,.76]){
              const u=l+(b-l)*f
              if(open&&(u>gapA-.36&&u<gapB+.36||u>doorA-.65&&u<doorB+.65))continue
              const w=(b-l)*.159
              vertical(u-w,u+w,.035,.907,.044,0xc99787)
              vertical(u-w-.025,u+w+.025,.89,1.005,.081,ivory)
              vertical(u-w-.017,u-w+.017,.046,1.017,.069,steel,105)
              vertical(u+w-.017,u+w+.017,.046,1.017,.069,steel,105)
            }
            vertical(l+.012,l+.059,.02,1.034,.032,plaster,105)
          }
        }
        const a=Math.max(l,roomStart)
        if(b-a<.009||open&&ctr>gapA-.82&&ctr<gapB+.82)continue
        if(b-a<1.32){vertical(a,b,.017,rise-.427,wall,0xb58a79);continue}
        const room=(a+b)*.5
        const width=Math.min(.513,(b-a)*.188)
        vertical(a,b,.017,rise-.427,wall,0xb58a79)
        vertical(room-width-.05,room+width+.05,.013,2.308,wall+.023,0xd8d4c7)
        vertical(room-width,room+width,.032,2.256,wall+.041,0x484c48,105)
        vertical(room-width+.047,room+width-.047,.056,1.946,wall+.055,0x727671,105)
        vertical(room-.018,room+.018,1.978,2.251,wall+.064,steel,105)
        if(b-a>2.42){
          vertical(b-.82,b-.248,1.45,2.201,wall+.035,plaster)
          vertical(b-.77,b-.301,1.497,2.146,wall+.044,0x464e4d,105)
          vertical(b-.562,b-.531,1.487,2.167,wall+.058,steel,105)
        }
        m.beam(pt(a+.046,rise-.554,wall),pt(a+.046,rise-.554,-.095),.123,.184,plaster)
        vertical(a+.052,a+.134,.017,rise-.471,wall+.14,plaster)
      }
    }
  }
  m.finishKind=saved
}

// Three recessed return walls coincide with the roof outline of the
// original building. Close both ends of each course, including the
// short ledge where a long facade meets the transverse wall.
function steppedReturns(m:Lot,axis:typeof hallAxis[number]){
  const a=axis.n===10?-2.015:-1.409,b=axis.w+(axis.n===10?1.341:1.859)
  for(let i=0;i<3;i++){
    const s=(i+1)*4.85,h=15.27+i*3.15,H=i===2?25.39:h+3.15
    const p=(t:number,y:number,d=0)=>hallPoint(axis,s-d,t,y)
    const wall=(u:number,v:number,y:number,Y:number,d:number,c:number)=>
      m.quad(p(u,y,d),p(v,y,d),p(v,Y,d),p(u,Y,d),c,106)
    wall(-.365,axis.w+.373,h-.067,H-.316,.141,0xbc9380)
    for(const [u,v] of [[-.403,.276],[axis.w-.302,axis.w+.407]]){
      wall(u,v,h-.084,H-.3,.171,ivory)
      for(const t of [u,v])
        m.quad(p(t,h-.084,.173),p(t,h-.084,-.164),p(t,H-.301,-.164),p(t,H-.301,.173),plaster,106)
    }
    // Soffit, ceramic trim and top surface share the emitted end section.
    for(const [l,d,r,e,c] of nosing){
      m.quad(p(a,H+l,.196+d),p(b,H+l,.196+d),p(b,H+r,.196+e),p(a,H+r,.196+e),c,106)
      for(const t of [a,b])m.quad(p(t,H+l,.196+d),p(t,H+r,.196+e),p(t,H+r,-.016),p(t,H+l,-.016),c,106)
    }
    for(const y of [H-.47,H+.041])
      m.quad(p(a,y,.298),p(b,y,.298),p(b,y,-.059),p(a,y,-.059),y>H?ivory:0xb3b2a6,107)
    // The terrace remains open to the sky. A low parapet and two tubes
    // follow its actual outer rim across the end of the two galleries.
    const at=(t:number,y:number)=>p(t,h+y,4.848)
    m.beam(at(a+.063,.31),at(b-.062,.31),.156,.592,0xc49986)
    m.beam(at(a+.036,.634),at(b-.03,.634),.209,.079,ivory)
    for(const y of [.83,1.036])m.pipe(at(a+.06,y),at(b-.05,y),.025,steel,6)
    const count=Math.ceil((b-a)/1.22)
    for(let j=0;j<=count;j++){
      const t=a+.062+(b-a-.117)*j/count
      m.pipe(at(t,.613),at(t,1.048),.024,steel,5)
    }
  }
}

// The solitary, narrow-stemmed palm in front of 10 is visible in both
// side and front views of the original video (B027–030).
function palmTen(m:Lot){
  const state=m.finishKind;m.finishKind=105
  const stem=(t:number):P=>[-1034.195+.04*Math.sin(.54*t),-.257+t,-306.845-.055*t]
  for(let i=0;i<22;i++){
    const u=i*.285,r=i<3?.068-i*.004:.047-.011*i/22
    m.pipe(stem(u),stem(u+.285),r,i>18?0x667745:i%4===0?0x838056:0x7d765a,8)
    if(i>1)m.pipe(stem(u+.246),stem(u+.278),r+.004,0x6a654b,8)
  }
  const leaves=[0x374b31,0x47653e,0x345136,0x42633b,0x3a5537]
  for(let i=0;i<11;i++){
    const a=2.399963*i+.22,c=Math.cos(a),s=Math.sin(a),base=stem(5.986+.022*i)
    const radius=1.683-.072*i+.13*Math.sin(i*2.73),up=1.452+.028*i,drop=2.36-.188*i
    const point=(t:number,d=0,h=0):P=>[base[0]+radius*t*c-d*s,base[1]+up*t-drop*t*t+h,base[2]+radius*t*s+d*c]
    for(let j=0;j<8;j++)m.pipe(point(j/8),point((j+1)/8),.021-.0017*j,0x637646,5)
    for(let j=0;j<15;j++){
      const t=.138+.054*j,w=(.206+.103*Math.sin(j*.31))*(1-.37*i/11)
      for(const k of [-1,1]){
        const a=point(t),b=point(t+.061),c=point(t+.139,k*w*.89,-.083)
        const tip=point(t+.157,k*w,-.162-.068*Math.cos(j*.7))
        m.tri(a,b,c,leaves[(i+j)%5],105)
        m.tri(a,c,tip,leaves[(i+j+1)%5],105)
      }
    }
  }
  m.finishKind=state
}

// Video 2, B024–026. Three distinct traveller's palm fans can be read
// against the tiled wall of eleven. Keep the existing forest tree and
// the power cabinet in the two intervening gaps.
function fanVerge(m:Lot){
  const old=m.finishKind;m.finishKind=105
  const colors=[0x435939,0x49653e,0x324d35,0x547242,0x3b5b39,0x49633e]
  for(const [x,z,h,l,w,count] of [[-1049.024,-336.813,.32,5.051,2.39,9],
      [-1049.21,-335.45,.067,2.371,1.415,8],[-1049.26,-331.65,2.552,4.414,2.058,11]]){
    const y=m.grade.surface.height(x,z)+.122,lean=h>2?.34:.07
    const seg=(f:number):P=>[x-.06*f,y+h*f,z+lean*f]
    if(h>.09){
      const n=h>2?18:3
      for(let j=0;j<n;j++){
        const r=(.146-.048*j/n)*(1+.075*Math.cos(j*2.35))
        m.pipe(seg(j/n),seg((j+1)/n),r,j/n*h<.728&&h>2?0xe2e2d4:j%3?0x635744:0x80705b,8)
        if(j>4)m.pipe(seg((j-.025)/n),seg((j+.16)/n),r+.011,0x504433,8)
      }
    }
    const base=seg(1)
    for(let j=0;j<count;j++){
      const d=j*2/(count-1)-1,r=Math.abs(d),out=d*w
      const rise=l*(1-.381*r*r)*(1+.061*Math.sin(j*2.27))
      const side=.231*Math.cos(j*5.09),tilt=.36*Math.sin(j*3.31)
      const pt=(u:number,v=0,s=0):P=>{
        const t=Math.max(0,(u-.438)/.562),curve=rise*u-l*.233*r*Math.pow(t,2.2)
        return [base[0]+side*u+v,base[1]+curve-.117*Math.abs(v)+s,base[2]+out*(.63*u+.37*u*u)+tilt*v]
      }
      m.pipe(pt(-.041),pt(.441),h>1?.032:.025,j%2?0x738153:0x7e9054,5)
      m.pipe(pt(.441),pt(.687),.018,0x536641,5)
      const tone=colors[j%colors.length],other=colors[(j+1)%colors.length]
      for(let k=0;k<9;k++){
        const a=.437+k*.0625,b=a+.0625
        const shape=(i:number)=>Math.pow(Math.max(0,Math.sin(i*Math.PI/9)),.433)*(.202+.017*l)
        for(const f of [-1,1]){
          const cut=(j+3*k+f+13)%7===2
          const u=pt(a,f*shape(k),-.018),v=pt(b-(cut?.016:0),f*shape(k+1),-.024)
          m.quad(pt(a),u,v,pt(b),f<0?tone:other)
        }
      }
    }
  }
  m.finishKind=old
}

// Trees and plantings are distinct. Only the original trunk occupies the
// bench planter. The leaves below are low clipped shrubs at soil level.
function courtArcade(m:Lot){
  const old=m.finishKind;m.finishKind=105
  for(const bed of [treeBox,...beds]){
    const [x,X,z,Z]=bed,tree=bed===treeBox
    const n=Math.floor((X-x)/.374)
    for(let i=0;i<n;i++){
      const u=x+.224+i*(X-x-.41)/Math.max(1,n-1)
      const y=lowerGallery+(tree?.129:.033)
      for(const d of [z+.287,Z-.284])
        m.plant([u,y,d+.076*(m.rand()-.5)],.203+.266*m.rand(),i%4?2:3)
      if(i%3!==1&&!tree)m.plant([u+.064,y,(z+Z)/2+.126*m.rand()],.231+.288*m.rand(),i%2?2:5)
    }
  }
  for(let i=0;i<21;i++)
    m.plant([-1038.49+i*.172,-.185,-314.13+.322*m.rand()],.179+m.rand()*.103,2)

  // Window returns of the rear entrance and the edge above the garden.
  const pp=(u:number,v:number,d=0):P=>[back-.047-d,v,u]
  const panel=(a:number,b:number,y:number,Y:number,d:number,c:number)=>
    m.quad(pp(a,y,d),pp(b,y,d),pp(b,Y,d),pp(a,Y,d),c)
  for(const z of [-323.201,-320.953,-318.734])for(const h of [lowerGallery,2.67]){
    const a=h+.598,b=h+2.211
    panel(z-.845,z+.845,a-.084,b+.08,.031,0xe4ded1)
    panel(z-.76,z+.76,a,b,.042,0x4e5d63)
    panel(z-.026,z+.026,a,b,.054,0xd5d3c9)
    panel(z-.76,z+.76,b-.387,b-.335,.052,0xd5d3c9)
    panel(z-.892,z+.892,a-.104,a-.043,.102,0xaaa89f)
  }
  m.finishKind=old
}
