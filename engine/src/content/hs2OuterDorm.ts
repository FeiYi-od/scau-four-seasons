// SPDX-License-Identifier: MIT
// Street elevations of dorms 4–7. Distances are local to the source
// wall, not to the changing road centre line.
import type {Point as P} from './xiyuanWest'
import type {Lot} from '../view/xiyuanWest'
import type {BufferGeometry} from 'three'

type Plane=(u:number,d:number,y:number)=>P

// On approach to Six the brick end nearly meets the front edge of
// the first balcony. F0986–90 put the first two condenser stacks well
// behind the adjoining wing. Blend back at the shared corner.
const sixRun=Math.hypot(14.638,4.396)
export function sixLip(u:number){
  const t=Math.max(0,Math.min(1,u/sixRun))
  return .244+.756*t*t
}

// Follow the three stacks on the west wing in F0986–91. The two
// bays nearest the tiled end are shorter. Keep both corners fixed.
const sixOffset=.682
export function sixBay(u:number){
  return u>0&&u<sixRun?u-sixOffset*Math.sin(Math.PI*u/sixRun):u
}

// The old model wrapped a projecting half-cylinder round each end
// of each slab. Its solid cheek and black trim cut through the new
// tiled return. Remove only this short fan, leaving the wall behind.
export function trimDormEnds(g:BufferGeometry,seven:boolean){
  const p=g.getAttribute('position'),n=g.getAttribute('normal'),ix=g.index
  if(!ix||p?.count!==(seven?38033:34872))return
  const ends=seven?[[-1126.021,-262.909,19.876,2.503,1]]:
    [[-1198.858,-261.204,14.638,-4.396,1],[-1135.841,-265.058,-13.169,-2.062,-1]]
  const fan=new Uint8Array(p.count)
  for(const [x,z,dx,dz,sign] of ends){
    const length=Math.hypot(dx,dz)
    for(let i=0;i<p.count;i++){
      const a=p.getX(i)-x,b=p.getZ(i)-z
      if(Math.abs(a)>length+.5||Math.abs(b)>7)continue
      const u=(a*dx+b*dz)/length,d=sign*(b*dx-a*dz)/length
      if(u>-.79&&u<.021&&d>-.16&&d<1.34)fan[i]=u<-.07?2:1
      if(seven||sign<0||u<-.021||u>=length||d<=0||d>1.85)continue
      const y=p.getY(i),lower=y>=5.5&&y<15.17
      const k=sixLip(u),offset=(k-1)*d/length,along=lower?(sixBay(u)-u)/length:0
      p.setXYZ(i,x+a-offset*dz+along*dx,y,z+b+offset*dx+along*dz)
      // Inverse-transpose of the plan taper. Retain the imported
      // hard edges on the slab ends and the window reveals.
      if(n){
        const nx=n.getX(i),ny=n.getY(i),nz=n.getZ(i)
        const nd=(nz*dx-nx*dz)/(length*k)
        const stretch=lower?1-sixOffset*Math.PI/sixRun*Math.cos(Math.PI*u/sixRun):1
        const nu=((nx*dx+nz*dz)/length-nd*d*1.512*Math.max(0,u)/(sixRun*sixRun))/stretch
        const norm=Math.hypot(nu,nd,ny)||1
        n.setXYZ(i,(dx*nu-dz*nd)/(length*norm),ny/norm,(dz*nu+dx*nd)/(length*norm))
      }
    }
  }
  const faces:number[]=[]
  const same=(a:number,b:number)=>p.getX(a)===p.getX(b)&&p.getY(a)===p.getY(b)&&p.getZ(a)===p.getZ(b)
  for(let j=0;j<ix.count;j+=3){
    const a=ix.getX(j),b=ix.getX(j+1),c=ix.getX(j+2)
    if(fan[a]&&fan[b]&&fan[c]&&fan[a]+fan[b]+fan[c]>3)continue
    // A corner on Seven's upper return can round back to its
    // adjacent vertex when the terrace cut is stored as Float32.
    if(seven&&(same(a,b)||same(b,c)||same(c,a)))continue
    faces.push(a,b,c)
  }
  g.setIndex(faces)
  if(!seven){
    p.needsUpdate=true
    if(n)n.needsUpdate=true
  }
  g.computeBoundingBox();g.computeBoundingSphere()
}

// The blue roundel between the screened windows and the lobby sits
// on the street-facing fascia, one bay east of the old centre. The
// small rectangular plate is visible beside it from both directions.
// F0994–98 and F1199–1201 constrain the diameter and the turn of the
// brackets relative to the bowed slab.
export function sixRoundel(m:Lot,q:Plane,length:number,h:number,arc:(u:number)=>number,draw:(p:Plane)=>void){
  const u=length*.9,step=length/16
  const skin=(u:number)=>{
    const l=Math.floor(u/step)*step
    return arc(l)+(arc(l+step)-arc(l))*(u-l)/step
  }
  const depth=skin(u)+.097
  const yaw=.096,cs=Math.cos(yaw),sn=Math.sin(yaw)
  const at:Plane=(x,d,y)=>q(u+cs*x-sn*d,depth+sn*x+cs*d,h-.043+y)
  for(const x of [-.264,.264]){
    const a=u+cs*x
    m.pipe(q(a,skin(a)-.018,h-.043),at(x,.006,0),.034,0x696c68,6)
  }
  draw((x,d,y)=>at(x*1.212,d,y*1.212))
  const l=length*.965,r=length*.988
  const p=(u:number,y:number)=>q(u,skin(u)+.021,h+y)
  m.quad(p(l,-.156),p(r,-.156),p(r,.035),p(l,.035),0x334e61)
  m.quad(p(l,-.006),p(r,-.006),p(r,.012),p(l,.012),0xa5bcc4)
}

// The east roof of Six has a white coping and a short bank of tilted
// collectors. F1176–1185 expose their triangular frames against the sky.
export function sixCollectors(m:Lot,q:Plane,length:number,y:number){
  const lead=1.034,end=length-.806
  m.beam(q(lead,.075,y-.045),q(end,.075,y-.045),.946,.136,0xeae8df)
  for(let j=0;j<4;j++){
    const a=lead+.357+j*2.61,b=a+1.971
    const low=(d:number)=>q(a,d,y+.091)
    const high=(d:number)=>q(b,d,y+.686)
    for(const d of [-.302,.292]){
      m.beam(low(d),high(d),.061,.062,0x64737a)
      m.pipe(q(b,d,y),high(d),.027,0x52616a,5)
      m.pipe(q(b,d,y),q(a+.901,d,y+.363),.018,0x7e8c91,5)
    }
    m.quad(low(-.301),low(.291),high(.291),high(-.301),0x344857)
    m.pipe(high(-.339),high(.339),.048,0x687b83,6,true)
  }
}

// F0987–989 show the vented left side almost edge-on. The return
// F1208 exposes the brackets, grey grille and service connections.
export function condenser(m:Lot,q:Plane,u:number,h:number,lip:number,near=false){
  const p=(x:number,d:number,y:number)=>q(u+x,lip+d,h+y)
  m.beam(p(-.412,.215,0),p(.412,.215,0),.374,.572,0xf5f3e8)
  for(const x of [-.292,.292]){
    m.quad(p(x,-.061,-.354),p(x,.441,-.354),p(x,.441,-.283),p(x,-.061,-.283),0x747772)
    m.quad(p(x-.019,-.053,-.573),p(x+.019,-.053,-.573),p(x+.019,.37,-.328),p(x-.019,.37,-.328),0x585951)
  }
  const side=(a:number,b:number,y:number,t:number,x:number,ink:number)=>
    m.quad(p(x,a,y),p(x,b,y),p(x,b,t),p(x,a,t),ink)
  side(.051,.378,-.237,.237,-.419,0x303735)
  side(.205,.225,-.24,.24,-.424,0xc2c4bc)
  for(let j=-4;j<=4;j++)side(.048,.381,.049*j,.049*j+.012,-.427,0xdcded7)
  if(near){
    side(.052,.369,-.224,.218,.417,0x454c4b)
    for(let j=-4;j<=4;j++)side(.053,.368,.049*j,.049*j+.013,.421,0xcacdc7)
    side(.076,.095,-.224,.218,.426,0xe1e1d5)
    m.quad(p(-.398,.037,-.29),p(.403,.037,-.29),p(.403,.393,-.29),p(-.398,.393,-.29),0x797972)
    m.pipe(p(.337,.053,-.166),p(.517,-.134,-.517),.024,0x858882,5)
  }
  const fan=(j:number)=>p(-.064+.23*Math.cos(Math.PI*j/7),.408,.23*Math.sin(Math.PI*j/7))
  for(let j=0;j<14;j++)m.tri(p(-.064,.408,0),fan(j),fan(j+1),0x596164)
  for(let j=-4;j<=4;j++){
    const y=.046*j,w=Math.sqrt(.052-y*y)
    m.quad(p(-.064-w,.415,y),p(-.064+w,.415,y),p(-.064+w,.415,y+.01),p(-.064-w,.415,y+.01),0xc7c8bf)
  }
  m.quad(p(.265,.409,.125),p(.366,.409,.125),p(.366,.409,.183),p(.265,.409,.183),0x68848e)
  if(near)m.pipe(p(-.064,.414,0),p(-.064,.426,0),.059,0x949691,8,true)
  m.quad(p(.414,.208,.161),p(.414,.208,.188),p(.578,.116,.27),p(.578,.116,.238),0x696964)
  m.quad(p(.578,.116,.238),p(.578,.116,.27),p(.601,-.329,.362),p(.601,-.329,.336),0x706d69)
}

const linen=[0xe7e2d9,0x303643,0xeeeadd,0xc6c6c4,0x303133,0x655651,0xd4d1c7,0x414751,0x888996,0x323337,0xac7876]
export function drying(m:Lot,q:Plane,u:number,y:number,width:number,lip?:(u:number)=>number){
  const half=Math.min(width*.405,1.39),depth=1.009+.077*m.rand()
  const d=lip?Math.min(depth,.628*lip(u-half)):depth
  m.quad(q(u-half,d,y+2.372),q(u+half,d,y+2.372),q(u+half,d,y+2.401),q(u-half,d,y+2.401),0x999992)
  for(const x of [u-half+.062,u+half-.062])
    m.quad(q(x,d,y+2.385),q(x+.019,d,y+2.385),q(x+.019,d,y+2.78),q(x,d,y+2.78),0x7d7c74)
  const count=3+Math.floor(m.rand()*5)
  const first=u-half+.223+m.rand()*(2*half-.48-.244*(count-1))
  for(let j=0;j<count;j++){
    const a=first+.244*j+.053*m.rand(),w=.097+.082*m.rand(),h=.604+.51*m.rand()
    const c=linen[Math.floor(m.rand()*linen.length)],side=m.rand()-.5
    const spread=lip?Math.min(.226,d*.39):.203
    const p=(t:number,f:number,fold=0)=>q(a+t*w+.085*side*f,d+t*spread+fold+.081*f,y+2.316-h*f)
    m.tri(q(a-.017,d,y+2.389),q(a+.017,d,y+2.389),p(0,.087),0x757471)
    m.quad(p(-1,.083),p(0,0,.054),p(0,.966,.082),p(-.92,1),c)
    m.quad(p(0,0,.054),p(1,.076),p(.865,.98),p(0,.966,.082),c)
    m.tri(p(-1,.083),p(-.62,.383,.047),p(-1.41,.284,.038),c)
    m.tri(p(1,.076),p(.56,.347,.037),p(1.36,.282,.025),c)
    if(lip){
      m.tri(p(-.62,.083),p(0,-.032,.035),p(.62,.08),0x9a978b)
      m.quad(p(-.92,1),p(0,.966,.082),p(0,1.014,.078),p(-.81,1.041),c)
      if(j%3===0){
        for(const side of [-1,1])
          m.quad(p(side*.88,.936),p(side*.108,.972,.079),p(side*.199,1.318,.043),p(side*.83,1.354),c)
      }
    }
  }
}

// F0970, F0999 and F1199. Only the bays directly above the lobby
// have full-height stainless screens. Keep them behind the iron rail.
export function screen(m:Lot,q:Plane,a:number,b:number,h:number,lip:(u:number)=>number){
  const p=(u:number,t:number)=>q(u,lip(u)-.091,h+t)
  const count=Math.ceil((b-a)/.111)
  for(let i=1;i<count;i++){
    const x=a+i*(b-a)/count
    m.quad(p(x-.011,.331),p(x+.011,.331),p(x+.011,2.751),p(x-.011,2.751),0xcacbc5)
  }
  for(const t of [1.39,1.978,2.634])for(let i=0;i<4;i++){
    const l=a+i*(b-a)/4,r=l+(b-a)/4
    m.quad(p(l,t),p(r,t),p(r,t+.023),p(l,t+.023),0xcacac0)
  }
}

// Full-height unbanded stair-core returns separate the short wings
// from the centre block. The recessed entrance below remains open.
export function core(m:Lot,q:Plane,a:number,b:number,base:number,top:number,downpipes=false){
  const face=(l:number,r:number,d:number,c:number)=>
    m.quad(q(l,d,base),q(r,d,base),q(r,d,top),q(l,d,top),c,106)
  face(a,b,1.586,0xf4f0e8)
  face(a+.19,b-.19,1.6,0xc3978e)
  if(downpipes){
    face(a+.19,a+.229,1.606,0x9c756e)
    face(b-.232,b-.19,1.606,0x946e67)
    for(let y=base+.135;y<top-.012;y+=.135)
      m.quad(q(a+.229,1.605,y),q(b-.232,1.605,y),q(b-.232,1.605,y+.008),q(a+.229,1.605,y+.008),0xaf8178,106)
    for(const u of [a+.077,b-.077]){
      m.pipe(q(u,1.634,base),q(u,1.634,top),.036,0xd1d0c3,7)
      for(let y=base+.549;y<top-.059;y+=3.15)m.pipe(q(u,1.634,y),q(u,1.634,y+.053),.047,0xa4a395,7)
    }
  }
  for(const u of [a,b])
    m.quad(q(u,.03,base),q(u,1.586,base),q(u,1.586,top),q(u,.03,top),0xefece2,106)
  m.quad(q(a,.03,top),q(b,.03,top),q(b,1.586,top),q(a,1.586,top),0xe6e3dc)
  m.quad(q(a,.03,base),q(b,.03,base),q(b,1.586,base),q(a,1.586,base),0xaca998)
}
