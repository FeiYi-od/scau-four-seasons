// SPDX-License-Identifier: MIT
// Static luminaires. Voxel traversal, attenuation and bounce are done only at
// build time. Encoding X,Z direction times energy keeps trilinear filtering
// well-defined across unlit cells. The unlit 4-byte cell is always identical.
import type {Vec} from '../../src/content/schema'
import {lightCells} from '../../src/view/lighting/field'
import {probeBudget} from '../../src/view/lighting/practicalField'
import {Transport} from './transport'

export type Bulb={p:Vec;power:number;reach:number;down:boolean}
const axes=[0,1,2] as const
const clamp=(x:number,lo=0,hi=1)=>Math.max(lo,Math.min(x,hi))
export function probeGrid(bulbs:Bulb[],target:number){
  if(!bulbs.length||bulbs.length>2048||!Number.isFinite(target)||target<.10||target>1)throw Error('Invalid lighting plan')
  const min=axes.map(i=>Math.floor(Math.min(...bulbs.map(b=>b.p[i]-b.reach))-.4)) as Vec
  const span=axes.map(i=>Math.ceil(Math.max(...bulbs.map(b=>b.p[i]+(i===1&&b.down?1.4:b.reach)))+.4)-min[i])
  if(span.some(n=>!Number.isFinite(n)||n<1||n>250))throw Error('Lights too far apart. Split the building.')
  for(let step=target;step<=2;step*=1.065){
    const size=span.map(x=>Math.max(3,Math.ceil(x/step))) as Vec
    if(size.some(n=>n>224)||lightCells({min,pitch:span as Vec,size})>probeBudget)continue
    return {size,min,pitch:span.map((d,i)=>d/size[i]) as Vec}
  }
  throw Error('Building exceeds lighting budget')
}

export function bakeProbes(t:Transport,bulbs:Bulb[]){
  const {grid,solid}=t
  const {min:[x0,y0,z0],size:[w,h,d],pitch:[sx,sy,sz]}=grid
  const total=lightCells(grid),sheet=w*d
  const energy=t.lamp,dx=new Float32Array(total),dz=new Float32Array(total)
  const bounce=new Float32Array(total)
  let visits=0
  for(const {p:[lx,ly,lz],power,reach:r,down} of bulbs){
    const x=(lx-x0)/sx,y=(ly-y0)/sy,z=(lz-z0)/sz
    const ix=clamp(Math.floor(x-r/sx),1,w-2),ex=clamp(Math.ceil(x+r/sx),1,w-2)
    const iy=clamp(Math.floor(y-r/sy),1,h-2),ey=clamp(Math.ceil(y+(down?.35:r)/sy),1,h-2)
    const iz=clamp(Math.floor(z-r/sz),1,d-2),ez=clamp(Math.ceil(z+r/sz),1,d-2)
    const rr=r*r
    visits+=(1+ex-ix)*(1+ey-iy)*(1+ez-iz)
    if(visits>40000000)throw Error('Reduce fixture reach or probe density')
    for(let j=iy;j<=ey;j++)for(let k=iz;k<=ez;k++)for(let i=ix;i<=ex;i++){
      const at=i+k*w+j*sheet
      if(solid[at])continue
      const u=x-i-.5,v=y-j-.5,q=z-k-.5
      const a=u*sx,b=v*sy,c=q*sz
      const dd=a*a+b*b+c*c
      if(dd>=rr)continue
      const dist=Math.sqrt(dd+.048),cone=down?clamp(.23+1.06*b/dist):1
      if(cone<=0)continue
      // Cell centres both exclude the emitter casing and don't treat the
      // receiver itself as an obstacle. Stop at the first opaque slab.
      const steps=Math.ceil(1.45*Math.max(Math.abs(u),Math.abs(v),Math.abs(q)))
      let clear=true
      for(let s=1;s<steps-1;s++){
        const f=s/steps
        const id=Math.floor(i+.5+u*f)+w*Math.floor(k+.5+q*f)+sheet*Math.floor(j+.5+v*f)
        if(solid[id]){clear=false;break}
      }
      if(!clear)continue
      const falloff=1-dd/rr
      const e=power*cone*falloff*falloff/(.78+dd*.55)
      energy[at]+=e;dx[at]+=a/dist*e;dz[at]+=c/dist*e
      if(solid[at-1]||solid[at+1]||solid[at-w]||solid[at+w]||solid[at-sheet]||solid[at+sheet])bounce[at]=energy[at]
    }
  }
  // One diffuse return from lit walls. A solid cell neither receives nor
  // transmits bounced light. Avoid allocating any additional GPU volume.
  const bleed=new Float32Array(total)
  for(let n=0;n<6;n++){
    const from=n%2?bleed:bounce,to=n%2?bounce:bleed
    for(let j=1;j<h-1;j++)for(let k=1;k<d-1;k++){
      const first=j*sheet+k*w+1
      for(let i=first,end=first+w-2;i<end;i++){
        if(solid[i])continue
        to[i]=Math.max(from[i]*.87,(from[i-1]+from[i+1]+from[i-w]+from[i+w]+from[i-sheet]+from[i+sheet])*.159)
      }
    }
  }
  const out=new Uint8Array(total*4)
  for(let i=0;i<total;i++){
    out[4*i]=out[4*i+1]=128
    const e=energy[i],b=bounce[i]
    if(e+b<.003)continue
    const level=Math.round(126*Math.sqrt(e/(1+e)))*2
    out[4*i]=clamp(128+2*Math.round(.245*level*dx[i]/Math.max(e,.001)),0,254)
    out[4*i+1]=clamp(128+2*Math.round(.245*level*dz[i]/Math.max(e,.001)),0,254)
    out[4*i+2]=Math.round(63*Math.sqrt(b/(1+b)))*4
    out[4*i+3]=level
  }
  return out
}
