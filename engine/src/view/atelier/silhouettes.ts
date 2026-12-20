// SPDX-License-Identifier: MIT
import {mantle,parting} from './combs'
import {ramp} from './surface'
import type {Trace,Pin} from './tress'

// All points have the same millimetre frame as the scalp. A free end
// always tapers to zero. The braid and pony share a single rooted bundle.
export function gathered(lock:Trace,braided:boolean){
  // Do not mirror two tails at the tie. Stagger roots across the same
  // elliptical section, then curl into one wave running down the back.
  const lanes=braided?9:13
  for(let i=0;i<lanes;i++){
    const u=2*i/(lanes-1)-1,phase=2.418*i,offset=Math.sin(phase)
    const top:Pin[]=[
      [5*u,104,-109,3,2],[11*u,112+3*offset,-127,9,7],
      [15*u,118+7*offset,-148-2*offset,11,9],
      [23*u,108+7*offset,-171-4*offset,14,10],
      [24*u,87+4*offset,-177-7*offset,16,12]
    ]
    if(braided){
      top.push([12*u,78+3*offset,-178-5*offset,12,10],[5*u,54,-181,0,0])
      lock(top,phase,-.33)
      continue
    }
    const e=11*offset-13*u*u
    top.push([29*u-3,50,-180-11*offset,16,12],
      [30*u+4,4,-173-16*offset,17,13],[36*u+9,-41,-161-18*offset,18,12],
      [33*u-2,-81+e*.34,-154-17*offset,15,10],[30*u-12,-113+e*.74,-166-14*offset,12,8],
      [23*u-16,-144+e,-181-7*offset,8,4],[17*u-6+offset*6,-149+e,-192+5*offset,0,0])
    lock(top,phase,-.46)
    if(i%3===1)lock(top.map(([x,y,z,w,d],j)=>[x+u*j*.5,y+3*Math.sin(j),z-(8+j*.43),w*.073,d*.065]),phase*.73,-.3)
  }
  if(!braided)return
  // Three continuous bundles alternating over and under; thinner accent
  // strands follow their own bundle instead of a texture on a cylinder.
  for(let i=0;i<3;i++)for(let lane=0;lane<3;lane++){
    const p:Pin[]=[]
    for(let j=0;j<=24;j++){
      const t=j/24,q=6.2*Math.PI*t+i*Math.PI*2/3
      const taper=1-.49*t-.5*ramp(t,.86,1)
      const r=(lane===0?15:lane===1?10.2:1.8)*taper
      const radius=(lane===0?15:lane===1?21:27)*taper
      p.push([radius*Math.sin(q)+9*Math.sin(4.7*t),90-243*t,-178-13*t+radius*.60*Math.cos(q),
        j===24?0:r,j===24?0:r*.86])
    }
    lock(p,4.992*i+lane,-.39)
  }
  for(let i=0;i<6;i++){
    const k=i*.4-1
    lock([[-8,-118,-190,4,3],[k*7-8,-146,-191,7,6],
      [k*13-5,-171,-190+2*k,7,6],[k*11+4,-193,-198+k*4,5,3],[k*19+7,-198+4*k,-213,0,0]],i+2.28,-.28)
  }
}

type Free='lob'|'silk'|'pixie'
// Three different cutting lines share a crown. Guide transforms use the
// undeformed pin so styling is independent of stature, pose or skin colour.
export function looseStyle(lock:Trace,style:Free){
  const short=style==='pixie',waves=style==='lob'
  const ground:Trace=(pins,seed=0,bias)=>{
    const side=Math.sign(pins[6][0]),q=seed*1.76
    lock(pins.map(([x,y,z,w,d],j):Pin=>{
      const t=ramp(y,40,-106),u=Math.abs(x),ear=ramp(u,59,91)
      if(short){
        const tap=ramp(y,22,-93)
        const height=(31+25*ear)*tap+11*ramp(-y,76,104)
        return [x*(.93-.058*tap),y+height-2.8*ear*ear*tap*Math.sin(q),
          Math.min(z+tap*(10-34*ear),-25-42*ramp(-y,53,96)-9*ear+96*(1-tap)),w*(1-.36*tap),d*.9]
      }
      if(waves){
        const fold=Math.sin(y*.045+side*.8+.31*q)*t
        return [x+t*(side*(6+6*fold)-5-8*side*ramp(-y,88,115)),
          y-t*(53+8*Math.sin(q)),z+t*(8*fold-36+32*ear),w*(1-.12*t),d]
      }
      const lean=Math.sin(q)*2
      return [x*(1+t*.035)+t*lean,y-t*(144+12*Math.cos(q)),
        z-t*(57+48*ear)+2*t*lean,w*(1-.19*t),d*(1-.15*t)]
    }),seed,bias)
  }
  mantle(ground,false)
  // Face framing: parting swept in the opposite direction on the short
  // cut; a straighter perimeter for glass hair, and long S bends for lob.
  if(!short&&waves){
    parting((path,seed=0,bias)=>{
      const s=Math.sign(path[path.length-1][0])
      lock(path.map(([x,y,z,w,d]):Pin=>{
        const t=ramp(y,33,-52)
        return [x+s*t*(4+7*Math.cos(.055*y)),y-t*65,z+t*(6*Math.sin(y*.037)+14),w,d]
      }),seed,bias)
    },false)
    return
  }
  for(const s of [-1,1]){
    const sweep=(path:Pin[],k:number,bias=.14)=>lock(path.map(([x,y,z,w,d])=>[s*x,y,z,w,d]),k+1.41*s,bias)
    // Off-centre seam and nested sheets from crown to ear.
    for(let j=0;j<8;j++){
      const u=j/7,k=short?1:0,r=Math.sin(2.84*j+s)
      const part=short?-17*s:-9*s
      const a:Pin[]=[
        [part,84,-79*u,3,2],[part+9,108+9*u,-97*u+21,15,11],
        [37+part*.5,104+3*r-6*u,19-u*123,22,13],
        [68,83-11*u,10-u*130,19,15],
        [84,52-8*u,-7-119*u,20,13],
        [90-3*k,12,-24-109*u,17,13],
        [91-6*k,-33+19*k,-33-102*u-k*12,16,10]]
      if(short)a.push([81,-30+7*r,-72-47*u,9,6],[67,-42+8*r,-104-28*u,0,0])
      else a.push([89,-87,-61-85*u,14,9],[91,-132,-83-80*u,14,9],
        [89,-177,-103-68*u,13,7],[92,-222+13*r,-111-61*u,8,5],[85,-260+9*r,-123-54*u,0,0])
      sweep(a,j*.872,.12)
    }
    if(short){
      const h=s===1?1:0
      sweep([[-19*s,69,6,4,2],[-12*s,92,32,12,8],[24,93-h*21,39,17,12],
        [51,70-h*27,28,21,12],[69,43-h*27,14,15,9],[80,16-h*26,-11,11,7],[74,-16-h*21,-43,0,0]],4.57,.51)
      sweep([[13,85,23,2,1],[43,78-h*22,32,6,3],[66,53-h*23,20,8,4],
        [72,23-h*19,-2,7,5],[78,-3-h*11,-25,3,2],[73,-36,-35,0,0]],5.85,.51)
    }else{
      // A soft curtain, with a few wisps on one side of the part.
      for(let j=0;j<7;j++){
        const u=j/6,h=s===1?1:0,tip=s===1?14:25
        const e=17+16*Math.sin(j*.84+s*.34)**2-39*u*u
        const x=tip+(65-tip)*u**.82
        const b=-9*s+13*u
        sweep([[b,89,-19,3,2],[b+2,107,8,11,8],
          [b+6+9*u,93,32-12*u,12,9],
          [x*.46-8*h,72-u*2,43-18*u*u,10,6],
          [x*.73-3*h,49-u*6,44-18*u*u,7,4],
          [x-3,e+10,40-29*u*u,3.9,2.5],[x+1+3*Math.sin(j),e,37-32*u*u,0,0]],j*.68,.53)
      }
      if(s===1)for(let j=0;j<3;j++){
        const x=-4+6*j
        sweep([[-4,80,13,4,3],[-10,91,31,5,3],[-12+j*3,65,43,4,3],
          [x-6,42,46,2.1,2],[x,28+3*j,43,1.2,1],[x+3,21+5*j,41,0,0]],3.2+j,.45)
      }
      sweep([[33,72,7,4,3],[56,68,25,15,9],[68,32,14,14,11],[72,-14,4,11,7],[72,-46,-4,9,5],
        [78,-78,-20,6,4],[74,-108,-32,0,0]],7.5,.46)
    }
  }
}
