// SPDX-License-Identifier: MIT
import type {SurfaceData,ContactPage} from './surface'
import type {Point as P} from './xiyuanWest'
import type {Place} from './huashanGate'

// West Lake, turn at Hall 1. Video A099–104 crosses the old triangular
// grass island between roads 865860594.0 and 613986272.0. Round only
// the inside corner. The two original centre lines and opposite kerbs stay.
const mix=(a:number,b:number,t:number)=>a+(b-a)*t
const smooth=(x:number)=>x<0?0:x>1?1:x*x*(3-2*x)
const curve=(t:number)=>{
  const u=1-t
  const interp=(a:number,b:number,c:number,d:number)=>a*u*u*u+3*b*t*u*u+3*c*t*t*u+d*t*t*t
  const x=interp(-1323.835,-1323.57,-1311.74,-1300.59)
  const z=interp(-294.18,-282.46,-277.6,-286.77)
  const dx=.265*u*u+23.66*t*u+11.15*t*t,dz=11.72*u*u+9.72*t*u-9.17*t*t
  const d=Math.hypot(dx,dz)
  return {x,z,nx:dz/d,nz:-dx/d}
}
function apron(s:SurfaceData,t:number){
  const {x,z,nx,nz}=curve(t)
  const reach=smooth(t/.148)*smooth((1-t)/.152)
  const y=s.height(x,z)+.123
  const point=(offset:number,h:number,drop=0):P=>{
    const a=x+nx*offset,b=z+nz*offset
    return [a,mix(y+h*reach,s.height(a,b)-.031,drop),b]
  }
  const width=.412+1.127*reach
  return [point(0,0),point(.027,.101),point(.189,.112),point(width,.125),
          point(width+.086,.095),point(width+.11+.58*reach,0,1)]
}
type Panel=(a:P,b:P,c:P,d:P,band:number,t:number)=>void
export function bookTurn(s:SurfaceData,visit:Panel){
  // Pair consecutive kerb points with the original road edges. The
  // hinge must be a full section at the junction, otherwise a radial
  // fan through the re-entrant corner would double back over itself.
  const section=(i:number)=>{
    const corner=-1321.855744
    const south=(x:number)=>-267.37-.734974*(x+1323.38)-2.342
    const z=mix(-294.18,south(corner),Math.min(1,i/34))
    const x=z> -284.59?-1325.99+.15157*(z+284.59):-1326.2+.0128*(z+301)
    const u=i<=34?x+2.049:mix(corner,-1300.59,(i-34)/38)
    const v=i<=34?z:south(u)
    const strip=apron(s,i/72),a=strip[0]
    const lane=[a]
    for(let j=1;j<=20;j++){
      const f=j/20,l=mix(a[0],u,f),r=mix(a[2],v,f)
      lane.push([l,s.height(l,r)+.123-.022*smooth((f-.86)/.14),r])
    }
    return {lane,strip}
  }
  let a=section(0)
  for(let i=1;i<=72;i++){
    const b=section(i)
    for(let j=0;j<20;j++)visit(a.lane[j],a.lane[j+1],b.lane[j+1],b.lane[j],0,i/72)
    for(let j=0;j<5;j++)visit(a.strip[j],b.strip[j],b.strip[j+1],a.strip[j+1],j+1,i/72)
    a=b
  }
}

// Keep lamp 0 intact, with its small obstacle in the original -41,-9
// page. The opposite four lamp assemblies use other 360-vertex ranges.
export function bookLamp(s:SurfaceData,x:number,y:number,z:number):P{
  const a=-1311.587,b=-283.303
  const u=x+1311.55,v=z+279.98
  const r=.676+.324*smooth((y+4.19)/.44)
  return [a+(.808*u-.589*v)*r,y+4.491+s.height(-1311.59,-282.01)+.242,b+(.589*u+.808*v)*r]
}
export function turnContacts(s:SurfaceData,edges:Map<ContactPage,Float32Array>,place:Place){
  const sheet:number[]=[]
  const lower=([x,y,z]:P):P=>[x,y-.035,z]
  bookTurn(s,(a,b,c,d,j)=>{
    if(j===5)return
    sheet.push(...lower(a),...lower(b),...lower(c))
    if(a!==d)sheet.push(...lower(a),...lower(c),...lower(d))
  })
  place('xiyuan-junction-bookshop',sheet,true)
  const original=s.pages.get(s.cell(-1311.55,-279.98))?.find(p=>p.key==='surface.hsreal-lamp.-41.-9')
  if(!original||original.length!==12)return
  const src=s.triangles(original)
  for(let i=0;i<src.length;i+=3)if(Math.abs(src[i]+1311.55)>.15||Math.abs(src[i+2]+279.98)>.15)return
  const out=src.slice()
  for(let i=0;i<src.length;i+=3)out.set(bookLamp(s,src[i],src[i+1],src[i+2]),i)
  edges.set(original,out)
}
