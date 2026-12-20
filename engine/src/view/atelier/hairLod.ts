// SPDX-License-Identifier: MIT
import {BufferAttribute,type BufferGeometry} from 'three'

const original=new WeakMap<BufferAttribute,number>()
const unchanged=(_near:boolean)=>{}

// Keep both ends. Split the largest visible bends first, measuring the error
// across the entire ring so changes of width or twist also retain a row.
function rings(xyz:ArrayLike<number>,base:number,stride:number,xs:number[],rows:number,target:number,shell:boolean){
  // Keep adjoining rows around the hairline and the collapsed crown pole.
  const ys=shell&&target>=4?[0,1,rows-1,rows]:[0,rows]
  while(ys.length<=target){
    let best=-1,split=0,at=0
    for(let r=1;r<ys.length;r++){
      const a=ys[r-1],b=ys[r]
      for(let i=a+1;i<b;i++){
        const t=(i-a)/(b-a)
        let error=0
        for(const x of xs){
          const k=3*(base+i*stride+x),u=k+3*(a-i)*stride,v=k+3*(b-i)*stride
          const dx=xyz[k]-xyz[u]-t*(xyz[v]-xyz[u])
          const dy=xyz[k+1]-xyz[u+1]-t*(xyz[v+1]-xyz[u+1])
          const dz=xyz[k+2]-xyz[u+2]-t*(xyz[v+2]-xyz[u+2])
          error=Math.max(error,dx*dx+dy*dy+dz*dz)
        }
        // Millimetre-scale spacing term keeps straight locks supple under sway.
        error+=.25*(i-a)*(b-i)
        if(error>best){best=error;split=i;at=r}
      }
    }
    ys.splice(at,0,split)
  }
  return ys
}

function patch(out:number[],xyz:ArrayLike<number>,base:number,n:number,m:number,shell:boolean){
  // n and m count source quads around and along a patch. Shells spend one
  // full row on the two rims, locks keep 4–5 sides even at their tips.
  const stride=n+1,sides=shell?Math.max(4,Math.round(n*.4)):n>=7?5:4
  const w=m===1?n:Math.min(n,sides)
  const intervals=shell?1+Math.floor((.38*m-1)*n/w):Math.round((n===7?.342:.36)*m*n/w)
  const h=Math.min(m,Math.max(2,intervals))
  const xs=Array.from({length:w+1},(_,i)=>Math.round(i*n/w))
  const ys=rings(xyz,base,stride,xs,m,h,shell)
  for(let r=1;r<=h;r++){
    const a=base+ys[r-1]*stride,b=base+ys[r]*stride
    for(let j=0;j<w;j++){
      const lo=xs[j],hi=xs[j+1]
      // Stitch each full-density shell boundary (including the hairline)
      // directly to its reduced neighbour. Keep the UV seam duplicated.
      const mid=Math.round((lo+hi)/2)
      if(shell&&r===1){
        for(let k=lo;k<hi;k++)out.push(a+k,a+k+1,b+(k<mid?lo:hi))
        out.push(b+lo,a+mid,b+hi)
      }else if(shell&&r===h){
        for(let k=lo;k<hi;k++)out.push(b+k,a+(k<mid?lo:hi),b+k+1)
        out.push(a+lo,a+hi,b+mid)
      }else out.push(a+lo,a+hi,b+lo,b+lo,a+hi,b+hi)
    }
  }
}

/** Install once on the runtime coiffure before first upload. The original
 * triangles stay first, and both ranges use the same live sway attributes. */
export function hairLod(g:BufferGeometry):(near:boolean)=>void{
  const index=g.index,{position,chart}=g.attributes
  if(!index||!index.count||index.itemSize!==1||!(position instanceof BufferAttribute)||position.itemSize!==3||
    !chart||chart.itemSize!==4||chart.count!==position.count||g.groups.length)return unchanged
  let nearCount=original.get(index)
  if(nearCount===undefined){
    nearCount=index.count
    const data=index.array,out:number[]=[]
    let offset=0,base=0
    while(offset<nearCount){
      // Every independent strip starts with [base,base+1,base+stride].
      const start=offset,stride=data[offset+2]-base,n=stride-1
      if(!(n>0)||base+2*stride>position.count)return unchanged
      let m=0
      do{
        for(let j=0;j<n;j++,offset+=6){
          const v=base+m*stride+j
          if(data[offset]!==v||data[offset+1]!==v+1||data[offset+2]!==v+stride||
            data[offset+3]!==v+stride||data[offset+4]!==v+1||data[offset+5]!==v+stride+1)return unchanged
        }
        m++
      }while(data[offset]===base+m*stride)
      if(base+(m+1)*stride>position.count)return unchanged
      // Shells (3), locks (4), flyaways (5), ties (6). Leave extensions intact.
      const tag=chart.getW(base)
      // A close fade has no overlying locks to hide the chord error.
      // Its mobile scalp is already an 800-triangle convex hull.
      const fittedShell=tag===3&&n===40&&g.attributes.cavity?.getX(base)>0
      if(!fittedShell&&(tag===3||tag===4||tag===6))patch(out,position.array,base,n,m,tag!==4)
      else if(tag!==5)for(let i=start;i<offset;i++)out.push(data[i])
      base+=(m+1)*stride
    }
    if(base!==position.count)return unchanged
    const ArrayType=data instanceof Uint32Array?Uint32Array:Uint16Array
    const both=new ArrayType(nearCount+out.length)
    both.set(data);both.set(out,nearCount)
    const combined=new BufferAttribute(both,1)
    original.set(combined,nearCount)
    g.setIndex(combined)
  }
  const farCount=g.index!.count-nearCount
  g.setDrawRange(0,nearCount)
  return near=>g.setDrawRange(near?0:nearCount,near?nearCount:farCount)
}
