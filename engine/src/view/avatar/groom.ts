// SPDX-License-Identifier: MIT
import type {sockets} from './sockets'

const ramp=(t:number)=>{
  t=Math.min(1,Math.max(0,t))
  return t*t*(3-2*t)
}

/** Lift the forelocks and part along the scan's natural direction. Duplicate
 * vertices at a texture seam see the same contour. The analytic slope turns
 * the lighting normal along each lock without adding hair cards or draws. */
export function groom(body:ReturnType<typeof sockets>){
  const {pos:p,normals:n}=body
  for(let i=0;i<p.length;i+=3){
    const x=p[i],y=p[i+1],z=p[i+2]
    if(y<1.64)continue
    const temple=1.643+Math.max(0,-z-.023)*.71
    const taper=ramp((y-temple)*32)
    if(!taper)continue
    const crown=ramp((y-1.673)*24)
    const forelock=ramp((-z-.005)*17)*crown
    const part=x-.37*z+.039-.79*(y-1.744)
    const groove=1-ramp(Math.abs(part)*102)
    const a=229*x+79*z+68*y
    const b=93*z-128*x+75*y
    const c=301*z+177*x-32*y
    const crest=.00245*Math.sin(a)+.00168*Math.sin(b)+.00112*Math.sin(c)
    const rise=taper*(crest-.0024*groove*crown+.0016*crown)
    const len=Math.hypot(x,y-1.64,z)
    p[i]+=rise*x/len+.0026*forelock
    p[i+1]=Math.min(1.76,y+rise*(y-1.64)/len)
    p[i+2]+=rise*z/len-.0057*forelock
    const u=Math.cos(a),v=Math.cos(b),w=Math.cos(c)
    const lean=127*taper*(.116+.123*crown)
    const nx=n[i]-lean*(.561*u-.215*v+.198*w)
    const ny=n[i+1]-lean*(.167*u+.126*v-.036*w)
    const nz=n[i+2]-lean*(.194*u+.156*v+.337*w)
    const scale=127/Math.hypot(nx,ny,nz)
    n[i]=Math.round(nx*scale)
    n[i+1]=Math.round(ny*scale)
    n[i+2]=Math.round(nz*scale)
  }
  return body
}
