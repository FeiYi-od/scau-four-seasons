// SPDX-License-Identifier: MIT
import type {Fragment} from '../pageGeometry'
import {laneBatch} from './lanes'

// Match only the signed Liuyi WSP batches. The original white strokes,
// longitudinal splits and athlete support addresses are deliberately stable.
// Derive the green extension in the same frame as the field and markings.
export function fitPitch(key:string,chunk:number,part:Fragment,p:Int16Array,ink:Uint8Array){
  if(!laneBatch(key,chunk))return
  const [n,x,y,z,step,material]=part
  if(material!==0)return
  const c=.999996145,s=.002776596
  for(let i=0;i<n;i++){
    const k=12*i,j=9*i
    if(ink[k+3]!==0)continue
    const id=ink[k]*65536+ink[k+1]*256+ink[k+2]
    const apron=id===0xaba799,rubber=id===0xab5746
    const turf=id===0x73a54d||id===0x689747||id===0x6e9d4b
    if(!apron&&!rubber&&!turf)continue
    if(Math.abs(y+step*p[j+1]+(apron?2.97:rubber?2.94:2.87))>.002)continue
    const X=x+284.728+step*(p[j]+p[j+3]+p[j+6])/3,Z=z+626.657+step*(p[j+2]+p[j+5]+p[j+8])/3
    const radius=Math.hypot(c*X+s*Z,Math.max(0,Math.abs(c*Z-s*X)-42.195))
    if(radius>47.75||apron&&radius<45.95||rubber&&radius>36.78)continue
    if(apron)for(let a=j;a<j+9;a+=3){
      const dx=x+284.728+step*p[a],dz=z+626.657+step*p[a+2]
      const u=c*dx+s*dz,v=c*dz-s*dx,w=v-Math.max(-42.195,Math.min(42.195,v))
      const r=Math.hypot(u,w)
      if(r<=46.45)continue
      // The measured outer edge is at 48.20 m. Keep all shared corners
      // of the inside lip on their millimetre grid, including page seams.
      const bump=r>47.31?48.2-r:(r-46.45)*.89
      p[a]+=Math.round(bump*(c*u-s*w)/(step*r))
      p[a+2]+=Math.round(bump*(s*u+c*w)/(step*r))
    }
    const shade=apron?0x538575:rubber?0xbb5842:id===0x73a54d?0x72a44c:0x437043
    for(let b=k;b<k+12;b+=4){
      ink[b]=shade>>16;ink[b+1]=shade>>8&255;ink[b+2]=shade&255
    }
  }
}
