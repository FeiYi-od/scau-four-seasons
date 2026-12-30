// SPDX-License-Identifier: MIT
// 12:18–12:23. Temporary works around HS-035, across the upper path
// from 45. Coordinates follow the long south face of plot 693341411.
import type {SurfaceData} from './surface'
import type {Point as P} from './xiyuanWest'
import type {Place} from './huashanGate'
import type {Lot} from '../view/xiyuanWest'

type Lots=(pivot:P,label:string)=>Lot|undefined
type Frame=(u:number,y:number,d?:number)=>P
type Corner=[u:number,v:number]
const length=Math.hypot(40.949,7.21),c=40.949/length,sn=7.21/length
const at=(u:number,v:number,y:number):P=>[-990.177+c*u+sn*v,y,-413.496-sn*u+c*v]
// The narrow return at the east end follows the 2.16 m setback. The
// outer rails lie within the old 1.65 m apron and clear the condensers.
const corners:Corner[]=[
  [-1.218,-15.128],[-1.108,1.112],[16.41,1.112],[25.214,1.112],
  [42.598,1.112],[42.762,-1.097],[49.713,-.972],[49.645,-3.148]
]
const bays=[10,10,5,10,1,4,1]
const grid=(k:number)=>9.327+k*3.83/3
const cap=grid(18)+.548
const pipe=0x413f3d,tie=0x303134,galvanised=0x696763
const cloth=[
  [0x727576,0x6e7274,0x757879,0x707476],
  [0x55595b,0x585b5c,0x525658,0x575a5b],
  [0x636769,0x686b6d,0x646869,0x606466]
]

// The side-lit mesh has a shallow fold between ties. The open seam
// and occasional missing strip along the head expose the structure.
function clothBay(m:Lot,p:Frame,a:number,b:number,k:number,side:number,vent:boolean){
  const l=a+.024,r=b-.024,mid=l+(r-l)*(.422+.155*m.rand())
  const low=grid(k)+.031,high=grid(k+1)-(vent?.138:.033)
  const sag=.012+.046*m.rand(),d=-.073-.022*m.rand()
  const colors=cloth[side],ink=colors[Math.floor(m.rand()*colors.length)]
  const top=p(mid,high-sag,d-sag),foot=p(mid,low-sag*.456,d-sag*.621)
  m.quad(p(l,low,d),foot,top,p(l,high,d),ink)
  m.quad(foot,p(r,low,d),p(r,high,d),top,ink+0x030302)
  if(vent){
    const y=grid(k+1)
    m.quad(p(l,y-.12,d),p(r,y-.12,d),p(r,y-.09,d),p(l,y-.09,d),tie)
  }
  if(m.rand()<.24){
    // A narrow doubled edge catches the light outside the dark mesh.
    m.quad(p(l,low+.017,d+.003),p(l+.032,low+.017,d+.003),
      p(l+.032,high-.027,d+.003),p(l,high-.027,d+.003),ink+0x0c0c0b)
  }
}

function span(s:SurfaceData,m:Lot|undefined,id:number,barriers:number[]){
  const [u,v]=corners[id],[x,z]=corners[id+1],n=bays[id]
  const len=Math.hypot(x-u,z-v),du=(x-u)/len,dv=(z-v)/len
  const p:Frame=(a,y,d=0)=>at(u+a*du-d*dv,v+a*dv+d*du,y)
  const grade=(a:number)=>{
    const [x,,z]=p(a,0)
    return s.height(x,z)
  }
  // The original projecting hood reaches 12.776 m. Span the full
  // porch, both jambs, the outside steps and their landing with one
  // lintel. No posts or contacts across the opening.
  const over=id===2,first=over?3:0
  if(!m){
    if(!over)for(let i=0;i<n;i++){
      const a=i*len/n,b=(i+1)*len/n
      const l=p(a,grade(a)-.084),r=p(b,grade(b)-.084)
      const q=p(b,grid(2)),t=p(a,grid(2))
      barriers.push(...l,...r,...q,...l,...q,...t)
    }
    return
  }

  const side=id===0?0:id===1||id===4||id===6?1:2
  for(let j=0;j<=n;j++){
    // Each shared corner receives exactly one standard.
    if(j===0&&id>0&&id!==3||j===n&&id===2)continue
    const a=j*len/n,y=over?grid(first):grade(a)
    if(!over){
      m.box(p(a,y+.032),.206,.094,.192,0x524e46)
      m.pipe(p(a,y+.028),p(a,y+.214),.059,tie,6)
    }
    m.pipe(p(a,y-.019),p(a,cap+.023+.114*m.rand()),.038,pipe,6)
    for(let k=first;k<=18;k++){
      const y=grid(k)
      // Coupler shadows and the exposed end of each transverse tube.
      m.quad(p(a-.053,y-.044,.054),p(a+.053,y-.044,.054),
        p(a+.053,y+.052,.054),p(a-.053,y+.052,.054),tie)
      if((k+j)%3===0)
        m.pipe(p(a,y+.014,-.346),p(a,y+.014,.12+.157*m.rand()),.029,galvanised,5,true)
    }
  }
  for(let k=first;k<=18;k++){
    const y=grid(k)
    m.pipe(p(-.068,y,.026),p(len+.068,y,.026),.032,k%3?pipe:tie,5)
    if(k%3===0){
      // Thin edge of the work platform, just inside the outside rail.
      m.quad(p(0,y-.069,-.441),p(len,y-.069,-.441),p(len,y-.069,.015),p(0,y-.069,.015),0x3e3c39)
      m.quad(p(0,y-.099,.015),p(len,y-.099,.015),p(len,y-.051,.015),p(0,y-.051,.015),0x645e54)
    }
    if(k===18)break
    for(let j=0;j<n;j++){
      const vent=(k>=6&&k%3===2&&(id===0||j%3===1))||k===17
      clothBay(m,p,len*j/n,len*(j+1)/n,k,side,vent)
    }
  }
  m.pipe(p(0,cap),p(len,cap),.032,pipe,5)
  // Let the bottom hem descend with the fall of the eastern apron.
  // Leave the foot plates and the last part of each tube exposed.
  if(!over)for(let j=0;j<n;j++){
    const a=j*len/n,b=(j+1)*len/n,h=grid(0)-.055
    const l=Math.min(h-.022,grade(a)+.248),r=Math.min(h-.022,grade(b)+.248)
    if(h-Math.min(l,r)<.173)continue
    m.quad(p(a,l,-.089),p(b,r,-.089),p(b,h,-.089),p(a,h,-.089),cloth[side][2])
    m.pipe(p(a,l,-.039),p(b,r,-.039),.025,pipe,5)
  }
  if(n>=4){
    const w=len/n
    for(let k=first;k<18;k+=6){
      const right=((k-first)/6+id)%2===0
      const a=(right?n-3:0)*w,b=a+3*w
      const h=grid(Math.min(k+5,18))
      m.pipe(p(right?a:b,grid(k),.083),p(right?b:a,h,.083),.035,galvanised,6)
      if(id===0||id===1)
        m.pipe(p(right?b:a,grid(k),.099),p(right?a:b,h,.099),.032,pipe,5)
    }
  }
  if(over){
    for(let i=0;i<2*n;i++){
      const a=i*len/(2*n),b=(i+1)*len/(2*n)
      m.pipe(p(a,grid(i%2?4:3),.074),p(b,grid(i%2?3:4),.074),.035,pipe,5)
    }
  }
}

// Review date only. The recording date has not been established.
// Keep scaffolding and its foot barriers together for historical views.
// The surveyed HS-035 walls, entrance hood and steps are a separate asset.
export const worksite={
  reviewedOn:'2026-12-27',permanent:false,sourceFrames:[1476,1486],
  enabled:false
} as const

export function build(s:SurfaceData,lot:Lots,place?:Place){
  if(worksite.enabled)buildWorksite(s,lot,place)
}
export function buildWorksite(s:SurfaceData,lot:Lots,place?:Place){
  const m=lot([-968.57,20.842,-422.33],'旧兽医学院办公楼 · 临时施工围网')
  if(m)m.finishKind=105
  const walls:number[]=[]
  for(let i=0;i<bays.length;i++)span(s,m,i,walls)
  if(walls.length)place?.('hs2-screen-wall',walls)
}
