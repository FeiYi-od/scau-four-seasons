// SPDX-License-Identifier: MIT
import * as T from 'three'
import {random} from '../grounds/shape'

/** A tile of short, interlocking grass below the standing shoots.
 * The small stamp wraps at all four edges. Paint roots to tips so
 * crossing blades overlap, retaining dark gaps between their bases. */
export function turf(){
  const n=256,map=new Uint8Array(n*n),rng=random(317935)
  for(let i=0;i<map.length;i++)map[i]=67+41*rng()
  const dab=(x:number,z:number,v:number,a:number)=>{
    const i=(x&255)+((z&255)<<8)
    map[i]+=(v-map[i])*a
  }
  for(let i=0;i<589;i++){
    const x=256*rng(),z=256*rng(),angle=6.283185*rng(),tint=.64+.36*rng()
    for(let j=0;j<6;j++){
      const turn=angle+2.4*j,dx=Math.sin(turn),dz=Math.cos(turn)
      const len=7+15*rng(),land=rng()*4,skew=.85*(rng()-.5)
      const tone=tint*(184+71*rng())
      for(let k=0;k<len;k++){
        const t=k/len,side=skew*t*t*len
        const u=x+dx*(land+k)+dz*side,v=z+dz*(land+k)-dx*side
        const a=Math.floor(u),b=Math.floor(v),r=u-a,s=v-b
        const gain=1-.123*t*t,light=(.23+.77*t)*tone
        dab(a,b,light,gain*(1-s)*(1-r))
        dab(a+1,b,light,gain*r*(1-s))
        dab(a,b+1,light,gain*s*(1-r))
        dab(a+1,b+1,light,gain*r*s)
      }
    }
  }
  const tex=new T.DataTexture(map,n,n,T.RedFormat)
  tex.name='Turf · short blade relief'
  tex.minFilter=T.LinearMipmapLinearFilter
  tex.magFilter=T.LinearFilter
  tex.wrapS=tex.wrapT=T.RepeatWrapping
  tex.anisotropy=2
  tex.generateMipmaps=true
  tex.needsUpdate=true
  return tex
}
