// SPDX-License-Identifier: MIT
import type {SurfaceData} from './surface'

// Surveyed carriageway sections in centimetres at 2 m spacing. The middle
// three columns of each strip share a grade, outer columns retain the bank.
// Poyang: two lake samples used to cut the lane below water, then the
// road rose 46 cm in 2 m immediately before the fixed bridge apron.
// Taishan: two 16.4 m kerb strips reach -0.84 m across the carriageway.
const sections=[
  {x:-370,z:298,alongX:true,check:[-666,-642,-441],probe:19,
    y:[-666,-675,-685,-696,-707,-718,-729,-738,-744,-747,-747,-744,-738,-729,-717,-702,-685,-666,
       -646,-626,-606,-586,-567,-551,-540,-533,-530,-528,-525,-521,-515,-507,-496,-482,-463,-441]},
  {x:814,z:544,alongX:false,check:[-111,-106,-100],probe:3,y:[-111,-105,-91,-82,-89,-99,-100]},
  {x:814,z:616,alongX:false,check:[-86,-104,-113],probe:3,y:[-86,-78,-78,-81,-83,-96,-113]}
]
export function roadProfile(s:SurfaceData){
  const {step,x,z}=s.shape
  if(step!==2||!s.layers?.fit||!s.roads?.meta.roads.some(w=>w[0]==='962341680.0'))return
  const strips=sections.map(({x:ox,z:oz,alongX,check,probe,y})=>{
    const base=(oz-z)/step*s.cols+(ox-x)/step
    const key=(i:number,j:number)=>base+(alongX?i+j*s.cols:j+i*s.cols)
    const n=y.length,offsets=new Int16Array(5*n)
    if([0,probe,n-1].some((k,i)=>s.grid[key(k,2)]!==check[i]))return
    for(let j=0;j<4;j++)for(let i=0;i<n-1;i++){
      const u=ox+(alongX?i:j)*step,v=oz+(alongX?j:i)*step
      const edge=v===304&&(u===-348||u===-346)
      if(s.isWet(u,v)&&!edge||s.roads!.bridge(u,v)||s.omitted(key(i,j)-(v-z)/step))return
    }
    for(let i=1;i<n-1;i++)for(let j=1;j<=3;j++){
      const k=key(i,j)
      offsets[j*n+i]=y[i]-s.grid[k]
      if(Math.abs(offsets[j*n+i])>64)return
    }
    return {ox,oz,n,alongX,offsets,key}
  })
  // Don't partially apply a stale section to a new map.
  if(strips.some(r=>!r))return
  const active=strips.filter(r=>!!r)
  for(const {key,n,offsets} of active)
    for(let j=1;j<=3;j++)for(let i=1;i<n-1;i++)s.grid[key(i,j)]+=offsets[j*n+i]
  // Match the same split triangles as SurfaceData.height. Offset only the
  // ground sheet, leaving the authored retaining walls and guardrails fixed.
  return (p:Int16Array,cx:number,cy:number,cz:number,scale:number)=>{
    for(const {ox,oz,n,alongX,offsets} of active){
      const span=32768*scale
      if(cx+span<ox||cx-span>ox+(alongX?n-1:4)*step||cz+span<oz||cz-span>oz+(alongX?4:n-1)*step)continue
      for(let k=0;k<p.length;k+=3){
        const x=cx+p[k]*scale,z=cz+p[k+2]*scale
        const fx=(alongX?x-ox:z-oz)/step,fz=(alongX?z-oz:x-ox)/step
        if(fx<=0||fx>=n-1||fz<=0||fz>=4)continue
        const i=Math.floor(fx),j=Math.floor(fz),u=fx-i,v=fz-j,a=j*n+i
        const dy=.01*(offsets[a]+(offsets[a+1]-offsets[a])*u+(offsets[a+n]-offsets[a])*v+
          Math.max(0,u+v-1)*(offsets[a]-offsets[a+1]-offsets[a+n]+offsets[a+n+1]))
        const old=cy+p[k+1]*scale
        // Reading a later entry cut here would change which side of the
        // 23 cm limit a previously signed road vertex falls on.
        if(Math.abs(old+dy-s.height(x,z,s.grid,s.layers?.relief?.entries?.heights))<.23)
          p[k+1]+=Math.round(dy/scale)
      }
    }
  }
}
