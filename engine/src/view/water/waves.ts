// SPDX-License-Identifier: MIT
import * as T from 'three'

/** Tileable derivative atlas. All components use integer frequencies and
 * random phase so both height and slope agree across every wrap boundary.
 * Two scales of this texture move at different phase velocities in GLSL. */
export function slopes(n=128){
  const data=new Float32Array(n*n*3),tau=2*Math.PI
  let state=2371773
  const random=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296)
  const unit=tau/n
  for(let j=0;j<46;j++){
    const direction=-.35+(random()+random()-1)*1.53+(j%7===0?1.94:0)
    const scale=2.2*Math.pow(15,(j+random())/46)
    const u=Math.round(scale*Math.cos(direction)),v=Math.round(scale*Math.sin(direction))
    const magnitude=Math.hypot(u,v)
    const amp=(.54+random()*.65)/Math.pow(magnitude,.14)
    const phase=random()*tau
    const cx=Math.cos(unit*u),sx=Math.sin(unit*u)
    for(let y=0,k=0;y<n;y++){
      let a=Math.cos(phase+unit*y*v),b=Math.sin(phase+unit*y*v)
      for(let x=0;x<n;x++){
        data[k++]+=u*amp*a/magnitude
        data[k++]+=v*amp*a/magnitude
        data[k++]+=amp*b*4/magnitude
        const t=a*cx-b*sx
        b=b*cx+a*sx;a=t
      }
    }
  }
  const bytes=new Uint8Array(n*n*4)
  for(let i=0;i<n*n;i++){
    for(let j=0;j<3;j++)bytes[4*i+j]=Math.max(0,Math.min(255,128+Math.round(data[3*i+j]*14)))
    bytes[4*i+3]=random()*256
  }
  const map=new T.DataTexture(bytes,n,n,T.RGBAFormat)
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.generateMipmaps=true;map.anisotropy=2
  map.minFilter=T.LinearMipMapLinearFilter;map.magFilter=T.LinearFilter
  map.needsUpdate=true;map.name='湖面 · 风浪斜率'
  return map
}
