// SPDX-License-Identifier: MIT
import type {ContactPage,SurfaceData} from '../content/surface'

// The one metre road lattice predates some signed contact layers. Intersect
// solid walls with a knee-height plane above each candidate cell, in the
// actual street or bridge frame. A ground footprint would close archways
// and an absolute height would miss a retaining wall halfway up a slope.
const reach=.52 // half a street cell plus centimetre contact quantisation
const knee=.48  // above a walking step, below a waist-high guard wall

function crosses(v:Float32Array,i:number,x:number,y:number,z:number){
  let ax=0,az=0,found=false
  for(let a=i;a<i+9;a+=3){
    const b=a===i+6?i:a+3
    if((v[a+1]<y)===(v[b+1]<y))continue
    const t=(y-v[a+1])/(v[b+1]-v[a+1])
    const u=v[a]+(v[b]-v[a])*t,w=v[a+2]+(v[b+2]-v[a+2])*t
    if(!found){ax=u;az=w;found=true;continue}
    const dx=u-ax,dz=w-az,m=dx*dx+dz*dz
    const f=m?Math.min(1,Math.max(0,((x-ax)*dx+(z-az)*dz)/m)):0
    return (x-ax-f*dx)**2+(z-az-f*dz)**2<=reach*reach
  }
  return false
}

export class StreetWalls{
  private seen=new Set<number>()
  private scanned=new WeakSet<ContactPage>()
  constructor(private data:SurfaceData,private close:(k:number)=>void){}
  inspect(x:number,z:number){
    const tile=this.data.cell(x,z)
    if(this.seen.has(tile))return
    this.seen.add(tile)
    // A wall may be on the far side of a tile seam. Scan neighbouring
    // references once per archive. No physics paging during a map preview.
    for(let u=-1;u<=1;u++)for(let v=-1;v<=1;v++){
      const rows=this.data.pages.get(tile+u*65536+v)
      if(!rows)continue
      for(const row of rows)if(row.layer&&!row.support&&!this.scanned.has(row)){
        this.scanned.add(row)
        this.project(this.data.triangles(row))
      }
    }
  }
  private project(v:Float32Array){
    const s=this.data,g=s.roads!
    for(let i=0;i<v.length;i+=9){
      const ay=v[i+1],by=v[i+4],cy=v[i+7],lo=Math.min(ay,by,cy),hi=Math.max(ay,by,cy)
      if(hi-lo<.55)continue // ignore trims and individual stair risers
      const ax=v[i],az=v[i+2],bx=v[i+3],bz=v[i+5],cx=v[i+6],cz=v[i+8]
      const nx=(by-ay)*(cz-az)-(bz-az)*(cy-ay)
      const ny=(bz-az)*(cx-ax)-(bx-ax)*(cz-az)
      const nz=(bx-ax)*(cy-ay)-(by-ay)*(cx-ax)
      if(ny*ny>.25*(nx*nx+nz*nz))continue // at least 2:1 rise
      const x0=Math.ceil(Math.min(ax,bx,cx)-reach),x1=Math.max(ax,bx,cx)+reach
      const z0=Math.ceil(Math.min(az,bz,cz)-reach),z1=Math.max(az,bz,cz)+reach
      for(let x=x0;x<=x1;x++)for(let z=z0;z<=z1;z++){
        const k=g.cell(x,z)
        if(k<0||!(g.cost[k]&63))continue
        const y=(g.upper(x,z)??s.roadHeight(x,z))+knee
        if(y>lo&&y<=hi&&crosses(v,i,x,y,z))this.close(k)
      }
    }
  }
}
