// SPDX-License-Identifier: MIT
import type {Vec} from '../../content/schema'
import type {Shape} from './shape'

import {streetAsphalt} from '../../content/landscape'

export const wearingCourse=streetAsphalt[0]
const stripe=0xe2dfa9

/** Preserve the two edge samples of each surveyed station. Only bridge
 * the missing area between the actual asphalt cuts. Each edge includes
 * all vertices of the approach, even at the skewed abutments. */
export function crossingDeck(batch:Shape,left:Vec[],right:Vec[],width:number,cuts:number[][][]){
  const [x,,z]=left[0],last=left.length-1
  const dx=left[last][0]-x,dz=left[last][2]-z,length=Math.hypot(dx,dz)
  const side=(p:number[])=>((p[2]-z)*dx-(p[0]-x)*dz)/length
  const station=(p:number[])=>((p[0]-x)*dx+(p[2]-z)*dz)/length
  const mix=(a:number,b:number,t:number)=>a+(b-a)*t
  const lips=cuts.map(row=>row.map(p=>({t:side(p),p})))
  const meet=(lip:typeof lips[number],t:number):Vec=>{
    const j=lip.findIndex(q=>q.t>=t)
    const k=j<0?lip.length-1:Math.max(1,j)
    const a=lip[k-1],b=lip[k],r=(t-a.t)/(b.t-a.t)
    if(r<-.01||r>1.01)throw Error('Missing approach paving')
    return [mix(a.p[0],b.p[0],r),mix(a.p[1],b.p[1],r),mix(a.p[2],b.p[2],r)]
  }
  const axis=width/2
  const [start,end]=lips.map(lip=>station(meet(lip,axis)))
  if(start<=0||end<=start||end>=length)throw Error('Unexpected crossing limits')
  const rows=Math.ceil((end-start)/.7)
  const across=Array.from({length:7},(_,i)=>width*i/6)
  const at=Array.from({length:rows+1},(_,i)=>i/rows)
  for(const lip of lips)for(const {t} of lip)if(t>0&&t<width)across.push(t)
  // The north approach has 150 mm dashes at 1.0, 8.6, 23.8, 31.4
  // and 39 m. Continue the same pattern through its measured opening.
  const marked=width===7.2
  if(marked){
    across.push(axis-.075,axis+.075)
    for(let a=1;a<end;a+=7.6)for(const s of [a,a+3])if(s>start&&s<end)at.push((s-start)/(end-start))
  }
  across.sort((a,b)=>a-b);at.sort((a,b)=>a-b)
  function row(t:number){
    const [a,b]=lips.map(lip=>meet(lip,t))
    const i0=station(a),i1=station(b)
    return at.map((u):Vec=>{
      if(u===0)return a
      if(u===1)return b
      const f=mix(i0,i1,u)/length*last,i=Math.floor(f)
      const h=(j:number)=>mix(left[j][1],right[j][1],t/width)
      return [mix(a[0],b[0],u),mix(h(i),h(i+1),f-i)+.009,mix(a[2],b[2],u)]
    })
  }
  let previous=row(0)
  for(let j=1;j<across.length;j++){
    const next=row(across[j])
    const line=marked&&Math.abs((across[j]+across[j-1])/2-axis)<.075
    for(let i=1;i<at.length;i++){
      const base=batch.count,s=mix(start,end,(at[i-1]+at[i])/2)
      const tint=line&&(s-1)%7.6<3?stripe:wearingCourse
      for(const p of [previous[i-1],next[i-1],next[i],previous[i]])batch.point(...p,tint)
      batch.quad(base,base+1,base+2,base+3)
    }
    previous=next
  }
}
