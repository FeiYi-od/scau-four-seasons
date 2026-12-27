// SPDX-License-Identifier: MIT
// Small street fittings and planting use the same road lines, source
// coordinates and face/foliage budgets as the rest of the site fit.
import {bridgeHeads} from './huashanArchEnds'
import {longBank,median,onRoad,roadPoint} from '../content/huashanAvenue'
import type {Point as P,WestGrade} from '../content/xiyuanWest'
import type {Lot} from './xiyuanWest'

const up=([x,y,z]:P,h:number):P=>[x,y+h,z]
type Tree={p:P;radius:number;h:number;code:number;white:number}
export function avenues(grade:WestGrade,trees:Tree[]){
  const data=grade.surface
  const plant=(p:P,index:number,radius:number,height:number,species:number)=>{
    const [x,y,z]=p
    if(data.isWet(x,z)||!data.inBounds(x,z))return
    const cost=data.roads!.cost[data.roads!.cell(x,z)]&63
    if(cost<=15||data.roads!.bridge(x,z))return
    const f=data.trees
    for(let j=0;j<f.length;j+=6)
      if((x-f[j])**2+(z-f[j+2])**2<9.61)return
    if(trees.some(t=>(x-t.p[0])**2+(z-t.p[2])**2<10.24))return
    if(Math.abs(y-data.height(x-.48,z))>.82||Math.abs(y-data.height(x+.48,z))>.82)return
    if(data.levels(x,z).some(k=>k.y>y+1.6))return
    trees.push({p:[x,y-.057,z],radius:radius+.64*Math.sin(index*2.34),
      h:height+1.38*Math.cos(index*2.02),code:species,white:1.25})
  }
  // One verified trunk behind the rescue ring in the return footage.
  const north=onRoad(data,'613986274.0')
  plant(north.at(108.60,4.00),7,5.22,11.41,0)
}
// Dry lip over the rough old shore. Use the exact section sampled by the
// running surface, then take the front of the masonry below the waterline.
export function eastBend(m:Lot){
  const {at}=longBank(m.grade.surface)
  m.finishKind=92
  for(let s=222;s<298;s+=.5){
    const a=at(s,-2.225,.109),b=at(s+.5,-2.225,.109)
    const c=at(s,-2.022,.105),d=at(s+.5,-2.022,.105)
    const base=(t:number):P=>{
      const [x,,z]=at(t,-2.62)
      return [x,-6.65,z]
    }
    m.quad(a,b,d,c,0xbcb9a8)
    // The graded walk carries the bank through the bend. Only close its
    // eastern return here, where that shared grade has ended.
    if(s>=294)m.quad(a,b,base(s+.5),base(s),0x878579,88)
    if(s>226&&s<295)m.beam(up(a,.014),up(b,.014),.191,.143,s%3===0?0xb4b0a5:0xc3bfb4)
  }
}
// Small paper-flower clusters. No billboards or replacement trees.
function blooms(m:Lot,p:P,r:number,ink:number){
  const a=m.rand()*Math.PI*2
  for(let i=0;i<3;i++){
    const d=a+i*2.0944
    const q=(t:number,k:number,h:number):P=>[p[0]+Math.cos(d+t)*k*r,p[1]+r*h,p[2]+Math.sin(d+t)*k*r]
    m.tri(p,q(-.8,.76,.61),q(0,1,1.04),ink,93)
    m.tri(p,q(0,1,1.04),q(.8,.76,.61),ink,93)
  }
}
export function northShore(m:Lot){
  const data=m.grade.surface,{at}=onRoad(data,'613986274.0')
  const shades=[0xce2a65,0xcc386d,0xea6091,0xf198b3,0xc62458,0x932442,0xac3065]
  for(const [start,end] of [[22.5,92.5]]){
    for(let s=start;s<end;s+=.5){
      const base=at(s,2.98)
      if(data.isWet(base[0],base[2])||data.roads!.bridge(base[0],base[2]))continue
      if(Math.abs(base[1]-at(s,.44)[1])>.6)continue
      m.beam(at(s,2.656,.125),at(s+.5,2.656,.125),.175,.246,0x999786)
      for(let k=0;k<5;k++){
        const t=2.85+m.rand()*.57
        const p=at(s+m.rand()*.49,t,-.017)
        if(data.isWet(p[0],p[2]))continue
        const height=.41+.19*Math.sin(.31*s)+m.rand()*.224
        m.plant(p,.42+.51*height,k%2?3:2)
        if(k<3){
          for(let j=0;j<5;j++){
            const q:P=[p[0]+m.rand()*.36-.18,p[1]+height-.079+m.rand()*.145,p[2]+m.rand()*.32-.16]
            blooms(m,q,.039+.079*m.rand(),shades[Math.floor(m.rand()*shades.length)])
          }
        }
      }
    }
  }
  bridgeHeads(m)
}
export function avenue(m:Lot){
  const data=m.grade.surface,p=(s:number,t:number,h=.082)=>roadPoint(data,s,t,h)
  for(const [s,t] of median){
    const y=p(s,t,0)[1]
    const q=(a:number,b:number,h:number):P=>{
      const [x,,z]=p(s+a,t+b)
      return [x,y+h,z]
    }
    const ring=(a:number,b:number,h:number)=>[q(-a,-b,h),q(a,-b,h),q(a,b,h),q(-a,b,h)]
    const bottom=ring(.246,.153,.071),top=ring(.326,.208,.519)
    m.finishKind=105
    for(let i=0;i<4;i++){
      const j=(i+1)%4
      m.quad(bottom[i],bottom[j],top[j],top[i],i%2===1?0x6e7378:0x7a8283)
      m.beam(top[i],top[j],.056,.069,0x909698)
    }
    m.solid(ring(.31,.191,.451),.042,0x4a3c32)
    for(let i=0;i<11;i++){
      const a=.52*m.rand()-.26,b=.29*m.rand()-.145,h=.72+.41*m.rand()
      m.plant(q(a,b,.454),.381+.38*m.rand(),i%2?2:5)
      const stem=q(a,b,h)
      m.pipe(q(a,b,.48),stem,.009,0x657139,4)
      for(let j=0;j<4;j++)blooms(m,q(a+.12*m.rand()-.06,b+.11*m.rand()-.05,h+.076*m.rand()),.043,i%4?0xe3d047:0xf2b99b)
    }
  }
}
