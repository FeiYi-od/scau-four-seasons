// SPDX-License-Identifier: MIT
import type {Cage} from './cage'

// Preserve the artist's edge loops. Average *changes of position* over
// quad edges, never the diagonals chosen by the triangle renderer. This
// prevents the diagonal from giving the two sides different highlights.
// A small amount of base curvature is relaxed only on the broad planes.
type Brush={ids:Uint16Array;weights:Float32Array;offsets:Uint32Array;mask:Float32Array}
const links=new WeakMap<Float32Array,Brush>()
function fade(x:number,lo:number,hi:number){
  const k=Math.min(1,Math.max(0,(x-lo)/(hi-lo)))
  return k*k*(3-2*k)
}
function stencil(c:Cage,base:Float32Array){
  const cached=links.get(base)
  if(cached)return cached
  const n=c.tag.length,q=c.quads
  const adj=Array.from({length:n},()=>new Set<number>())
  for(let i=0;i<q.length;i++){
    const j=q[i],k=q[(i&~3)+((i+1)&3)]
    if(j===k||c.tag[j]!==0||c.tag[k]!==0)continue
    adj[j].add(k);adj[k].add(j)
  }
  const ids:number[]=[],weights:number[]=[],offsets=new Uint32Array(n+1),mask=new Float32Array(n)
  for(let i=0;i<n;i++){
    offsets[i]=ids.length
    if(adj[i].size<3)continue
    const a=5*i,x=Math.abs(base[a]),y=base[a+1],z=base[a+2]
    const face=fade(y,-113,-95)*fade(y,39,13)*fade(z,-83,-43)
    const mid=fade(x,13,29)*fade(Math.abs(y),8,20)*fade(x,72,55)
    const temple=fade(x,47,59)*fade(z,-65,-37)*fade(y,29,17)
    const lower=fade(y,-71,-86)*fade(z,-41,8)
    const seam=1-fade(x,38,24)*fade(Math.abs(y+63),19,10)
    const w=.83*face*Math.max(mid,temple,lower)*seam
    if(w<.004)continue
    let sum=0
    for(const j of adj[i]){
      const d=Math.hypot(base[a]-base[5*j],y-base[5*j+1],z-base[5*j+2])
      if(d>14)continue
      const s=1/Math.max(.6,d)
      ids.push(3*j);weights.push(s);sum+=s
    }
    if(ids.length-offsets[i]<3)continue
    for(let m=offsets[i];m<ids.length;m++)weights[m]/=sum
    mask[i]=w
  }
  offsets[n]=ids.length
  const plan={ids:Uint16Array.from(ids),weights:Float32Array.from(weights),offsets,mask}
  links.set(base,plan)
  return plan
}
export function fairFace(c:Cage,base:Float32Array,p:Float32Array,size:number){
  const {ids,weights,offsets,mask}=stencil(c,base)
  const field=new Float32Array(p.length),move=new Float32Array(p.length)
  for(let i=0;i<mask.length;i++){
    for(let k=0;k<3;k++)field[i*3+k]=p[3*i+k]-.72*size*base[5*i+k]
  }
  for(let pass=0;pass<3;pass++){
    for(let i=0;i<mask.length;i++){
      const strength=mask[i]
      if(!strength)continue
      for(let k=0;k<3;k++){
        let v=0
        for(let m=offsets[i];m<offsets[i+1];m++)v+=weights[m]*field[ids[m]+k]
        move[3*i+k]=Math.min(.52,Math.max(-.52,(v-field[3*i+k])*strength))
      }
    }
    for(let k=0;k<p.length;k++){p[k]+=move[k];field[k]+=move[k]}
  }
}
