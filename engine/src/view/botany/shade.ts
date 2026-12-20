// SPDX-License-Identifier: MIT
import * as T from 'three'
import type {SurfaceData} from '../../content/surface'
import type {Season} from '../sky'
import {seasons} from './materials'
import {turf} from './turf'

/** Small moving, world-aligned canopy field. Only repainted on tile
 * boundaries. Each texel stores cover, root contact, source class and
 * source elevation. Lighting stays on the GPU, including changing weather.
 * The arena slab already has its own contact field. */
export class ShadeField{
  readonly uniforms
  private size:number
  private bytes:Uint8Array
  private centre=new T.Vector3(Infinity,Infinity,Infinity)
  constructor(private data:SurfaceData,compact:boolean,private authored:Float32Array=new Float32Array(0)){
    const n=this.size=compact?256:512
    this.bytes=new Uint8Array(n*n*4)
    const map=new T.DataTexture(this.bytes,n,n,T.RGBAFormat)
    map.magFilter=map.minFilter=T.LinearFilter
    map.name='Tree shelter · local metres'
    this.uniforms={turf:{value:turf()},treeShade:{value:map},treeCentre:{value:this.centre},groundSeason:{value:0}}
  }
  update(eye:T.Vector3,season:Season){
    this.uniforms.groundSeason.value=seasons[season]
    const c=this.centre
    if(Math.abs(eye.x-c.x)<9&&Math.abs(eye.z-c.z)<9&&Math.abs(eye.y-c.y)<19)return
    c.set(Math.round(eye.x/16)*16,Math.round(eye.y/8)*8,Math.round(eye.z/16)*16)
    const a=this.data.trees,t=this.data.shape.tile,n=this.size,b=this.bytes
    const scale=n/160
    b.fill(0)
    const draw=(a:Float32Array,k:number)=>{
      const x=(a[k]-c.x+80)*scale-.5,z=(a[k+2]-c.z+80)*scale-.5
      const r=a[k+3],species=a[k+5],reach=r*1.4+.48
      const level=Math.round(128+(a[k+1]-c.y)*4)
      if(level<1||level>255)return
      const width=reach*scale,rr=1/(width*width)
      const trunk=scale*(1.04+.13*r),density=species===5?.49:species===4?.62:.78
      const low=Math.max(0,Math.floor(x-width)),end=Math.min(n-1,Math.ceil(x+width))
      const north=Math.max(0,Math.floor(z-width)),south=Math.min(n-1,Math.ceil(z+width))
      for(let v=north;v<=south;v++)for(let u=low;u<=end;u++){
        const d=(u-x)*(u-x)+(v-z)*(v-z),q=1-d*rr
        if(q<=0)continue
        const p=4*(v*n+u),shade=q*q*density
        if(shade*255>b[p]){
          b[p+2]=(species+1)*24;b[p+3]=level
        }
        b[p]+=Math.round((255-b[p])*shade)
        const weight=Math.max(0,1-d/(trunk*trunk))
        b[p+1]=Math.max(b[p+1],Math.round(255*weight*weight*weight))
      }
    }
    for(let i=Math.floor((c.x-96)/t);i<=Math.floor((c.x+96)/t);i++)
    for(let j=Math.floor((c.z-96)/t);j<=Math.floor((c.z+96)/t);j++){
      const ids=this.data.forest.get(i*65536+j)
      if(!ids)continue
      for(const k of ids)draw(a,k)
    }
    for(let k=0;k<this.authored.length;k+=6)draw(this.authored,k)
    this.uniforms.treeShade.value.needsUpdate=true
  }
}
