// SPDX-License-Identifier: MIT
// Build-time diffuse lighting. This has no contact or navigation side effects.
import type {Vec} from '../../src/content/schema'
import {lightCells,checkLightPage,type Grid} from '../../src/view/lighting/field'

const clamp=(x:number,hi:number)=>Math.max(0,Math.min(hi,x))
export class Transport{
  readonly solid:Uint8Array
  readonly lamp:Float32Array
  constructor(readonly grid:Grid){
    const n=lightCells(grid)
    checkLightPage(grid,n*2)
    this.solid=new Uint8Array(n)
    this.lamp=new Float32Array(n)
  }
  private index(x:number,y:number,z:number){
    const [w,h,d]=this.grid.size
    return x<0||z<0||y<0||x>=w||z>=d||y>=h?-1:x+w*(z+d*y)
  }
  emit(x:number,y:number,z:number,power:number){
    const p=this.grid.pitch,o=this.grid.min
    const i=this.index(Math.floor((x-o[0])/p[0]),Math.floor((y-o[1])/p[1]),Math.floor((z-o[2])/p[2]))
    if(i>=0)this.lamp[i]=Math.min(2.2,this.lamp[i]+power)
  }
  // Sample on the dominant plane. The same rule handles a tilted wall and
  // a slab. A thin material projects a single occluder, independent of winding.
  surface(a:Vec,b:Vec,c:Vec){
    const {pitch:p,min:o,size}=this.grid
    const u=b[0]-a[0],v=b[1]-a[1],w=b[2]-a[2],r=c[0]-a[0],s=c[1]-a[1],t=c[2]-a[2]
    const nx=Math.abs((v*t-w*s)*p[0]),ny=Math.abs((w*r-u*t)*p[1]),nz=Math.abs((u*s-v*r)*p[2])
    const k=ny>=nx&&ny>=nz?1:nx>=nz?0:2,i=(k+1)%3,j=(k+2)%3
    const b0=b[i]-a[i],b1=b[j]-a[j],c0=c[i]-a[i],c1=c[j]-a[j],det=b0*c1-b1*c0
    if(Math.abs(det)<.024)return
    const stride=[1,size[0]*size[2],size[0]]
    const minI=clamp(Math.floor((Math.min(a[i],b[i],c[i])-o[i])/p[i]),size[i])
    const minJ=clamp(Math.floor((Math.min(a[j],b[j],c[j])-o[j])/p[j]),size[j])
    const maxI=clamp(Math.ceil((Math.max(a[i],b[i],c[i])-o[i])/p[i]),size[i])
    const maxJ=clamp(Math.ceil((Math.max(a[j],b[j],c[j])-o[j])/p[j]),size[j])
    for(let y=minJ;y<maxJ;y++){
      const dy=o[j]+(y+.5)*p[j]-a[j]
      for(let x=minI;x<maxI;x++){
        const dx=o[i]+(x+.5)*p[i]-a[i]
        const m=(dx*c1-dy*c0)/det,n=(dy*b0-dx*b1)/det
        if(m<-.001||n<-.001||m+n>1.001)continue
        const z=Math.floor((a[k]-o[k]+m*(b[k]-a[k])+n*(c[k]-a[k]))/p[k])
        if(z>=0&&z<size[k])this.solid[x*stride[i]+y*stride[j]+z*stride[k]]=1
      }
    }
  }

  resolve(){
    const {size:[w,h,d],pitch}=this.grid
    const plane=w*d,total=plane*h
    const {solid,lamp}=this
    // Trace the sky from above in 17 parallel directions. The phase of the
    // integer walk belongs to a whole slice, so the field never changes as
    // the view moves. A second term transports diffuse fixture illumination.
    const field=new Float32Array(total)
    const front=new Uint8Array(plane),back=new Uint8Array(plane)
    for(let k=0;k<=16;k++){
      const weight=!k?4:k<=8?2:1
      const slope=!k?0:k<=8?.73:2.35,phi=(k-1)*Math.PI*.25+(k>8?Math.PI*.125:0)
      const dx=slope*Math.cos(phi)*pitch[1]/pitch[0],dz=slope*Math.sin(phi)*pitch[1]/pitch[2]
      front.fill(1)
      let next=front,last=back
      for(let y=h-1;y>=0;y--){
        const ox=Math.round(dx*(y+1))-Math.round(dx*y),oz=Math.round(dz*(y+1))-Math.round(dz*y)
        const off=ox+oz*w
        let q=y*plane,j=0
        for(let z=0;z<d;z++)for(let x=0;x<w;x++,j++,q++){
          const clear=x+ox<0||x+ox>=w||z+oz<0||z+oz>=d?1:next[j+off]
          field[q]+=weight*clear
          last[j]=solid[q]?0:clear
        }
        const swap=next;next=last;last=swap
      }
    }
    // A low-amplitude bounce into recessed areas, and spatial light spread
    // from luminous surfaces. Solid neighbours cannot transmit a lamp.
    const glow=new Float32Array(total)
    const out=new Uint8Array(total*2)
    const lost=Math.exp(-.265*pitch[1])
    for(let y=h-1;y>=0;y--){
      for(let z=0;z<d;z++)for(let x=0;x<w;x++){
        const i=x+w*(z+d*y),up=i+plane
        const margin=x>0&&x<w-1&&z>0&&z<d-1
        let energy=0
        if(y+1<h&&margin){
          energy=(glow[up]*.29+(glow[up-1]+glow[up+1]+glow[up-w]+glow[up+w])*.1225+
            (glow[up-w-1]+glow[up-w+1]+glow[up+w-1]+glow[up+w+1])*.055)*lost
        }
        glow[i]=lamp[i]+(solid[i]?0:energy)
        const sky=margin?(field[i]*4+field[i+1]+field[i-1]+field[i-w]+field[i+w])*.125:field[i]
        out[i*2]=Math.round(clamp(sky/28,1)*63)*4
        out[i*2+1]=Math.round(127*clamp(1-Math.exp(-1.5*(energy+lamp[i])),1))*2
      }
    }
    return out
  }
}
