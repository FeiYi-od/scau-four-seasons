// SPDX-License-Identifier: MIT
// A single trajectory in cross section. Report intersections of the recorded
// centre line with visible sheet geometry, not a claim that glass or trim
// must block motion. No smoothing, extrapolation or character warps.
import {HEIGHT,HZ} from '../../src/kernel/protocol'
import type {Vec} from '../../src/content/schema'
import type {Tap} from './support-tracks'

type Edge={from:Tap;to:Tap}
type Pass={tick:number;fraction:number;source:string;vertices:number[];at:Vec;up:number;inAir:boolean}
const cell=(x:number,z:number)=>Math.floor(x/2)*65536+Math.floor(z/2)
export class Section{
  private bins=new Map<number,Edge[]>()
  readonly hits:Pass[]=[]
  constructor(samples:Tap[]){
    for(let j=1;j<samples.length;j++){
      const from=samples[j-1],to=samples[j]
      if(from.part!=='feet'||to.part!=='feet')throw Error('Section expects one walking track')
      const [a,,b]=from.p,[x,,z]=to.p
      // Never bridge a teleport or a recovery with an invented segment.
      if(Math.hypot(x-a,z-b)>.2+6*(to.tick-from.tick)/HZ)continue
      for(let u=Math.floor(Math.min(a,x)/2);u<=Math.floor(Math.max(a,x)/2);u++)
        for(let v=Math.floor(Math.min(b,z)/2);v<=Math.floor(Math.max(b,z)/2);v++){
          const key=cell(2*u,2*v)
          if(!this.bins.has(key))this.bins.set(key,[])
          this.bins.get(key)!.push({from,to})
        }
    }
  }
  project(x:number,y:number,z:number,bx:number,by:number,bz:number,cx:number,cy:number,cz:number,source:()=>string){
    const u=bx-x,v=by-y,w=bz-z,r=cx-x,s=cy-y,t=cz-z
    const nx=v*t-w*s,ny=w*r-u*t,nz=u*s-v*r
    const area=Math.hypot(nx,ny,nz),up=Math.abs(ny)/area
    if(area<.000001||up>=.34)return
    const loX=Math.min(x,bx,cx),hiX=Math.max(x,bx,cx),loZ=Math.min(z,bz,cz),hiZ=Math.max(z,bz,cz)
    for(let i=Math.floor(loX/2);i<=Math.floor(hiX/2);i++)for(let j=Math.floor(loZ/2);j<=Math.floor(hiZ/2);j++){
      const group=this.bins.get(cell(i*2,j*2))
      if(!group)continue
      for(const {from,to} of group){
        const [a,b,c]=from.p,dx=to.p[0]-a,dy=to.p[1]-b,dz=to.p[2]-c
        const denom=dx*nx+dy*ny+dz*nz
        if(Math.abs(denom)<1e-10)continue
        const l=x-a,m=y-b-HEIGHT*.5,n=z-c
        const f=(l*nx+m*ny+n*nz)/denom
        if(f<=0||f>1)continue
        const h=m*dz-n*dy,k=n*dx-l*dz,o=l*dy-m*dx
        const p=(h*r+k*s+o*t)/denom,q=-(h*u+k*v+o*w)/denom
        if(p< -1e-7||q< -1e-7||p+q>1.0000001)continue
        const at:Vec=[a+f*dx,b+HEIGHT*.5+f*dy,c+f*dz]
        if(cell(at[0],at[2])!==cell(i*2,j*2))continue
        this.hits.push({tick:to.tick,fraction:f,at,up,inAir:!!to.air,source:source(),vertices:[x,y,z,bx,by,bz,cx,cy,cz]})
      }
    }
  }
}
