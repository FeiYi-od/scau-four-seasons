// SPDX-License-Identifier: MIT
import type {SurfaceData} from '../../content/surface'

/** The cut, grass and neighbouring low-detail tile have different topology.
 * Interpolate the normals of the same four terrain samples for each copy of
 * a corner. Do this once on a page's final render copy, after all placements.
 * Only three exact, constant swatches are eligible. Their colours can be
 * restored in the vertex shader, so two channels can hold the slope without
 * an extra attribute, texture, draw or change to the source/query geometry. */
export function vergeNormals(s:SurfaceData,p:Int16Array|Float32Array,ink:Uint8Array,
  x:number,y:number,z:number,step:number){
  const {grid:h,cols:c,rows,shape}=s,r=shape.step
  // A heightfield is not a normal map for terraces, bridges or vertical banks.
  for(let i=0,j=0;i<p.length;i+=9,j+=12){
    const kind=ink[j+3]
    if(kind===4){
      if(ink[j]!==153||ink[j+1]!==183||ink[j+2]!==97)continue
    }else if(kind===7){
      if(ink[j]!==99||ink[j+1]!==127||ink[j+2]!==66)continue
    }else if(kind<100||kind>103||ink[j]!==174||ink[j+1]!==170||ink[j+2]!==153)continue
    const dx=p[i+3]-p[i],dz=p[i+5]-p[i+2],ex=p[i+6]-p[i],ez=p[i+8]-p[i+2]
    if(Math.abs(dx*ez-dz*ex)*step*step<.0001||Math.max(Math.abs(dx),Math.abs(dz),Math.abs(ex),Math.abs(ez))*step>20)continue
    for(let a=i,b=j;a<i+9;a+=3,b+=4){
      const u=(x+p[a]*step-shape.x)/r,v=(z+p[a+2]*step-shape.z)/r
      const m=Math.floor(u),n=Math.floor(v)
      if(m<1||n<1||m>=c-2||n>=rows-2)continue
      const k=m+n*c,l=k+c
      const f=u-m,g=v-n
      const w=(1.-f)*(1.-g),d=f*(1.-g),e=(1.-f)*g,t=f*g
      if(Math.abs((h[k]*w+h[k+1]*d+h[l]*e+h[l+1]*t)*.01-y-p[a+1]*step)>2.12)continue
      const nx=(h[k-1]-h[k+1])*w+(h[k]-h[k+2])*d+(h[l-1]-h[l+1])*e+(h[l]-h[l+2])*t
      const nz=(h[k-c]-h[l])*w+(h[k-c+1]-h[l+1])*d+(h[k]-h[l+c])*e+(h[k+1]-h[l+c+1])*t
      const scale=127/Math.sqrt(nx*nx+nz*nz+40000*r*r)
      ink[b]=128+Math.round(nx*scale)
      ink[b+1]=128+Math.round(nz*scale)
      ink[b+2]=0
    }
  }
}
