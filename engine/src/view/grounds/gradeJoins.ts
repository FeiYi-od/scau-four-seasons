// SPDX-License-Identifier: GPL-3.0-only
import type {Atlas,SurfaceData} from '../../content/surface'
import type {Fragment} from '../pageGeometry'
import {edgeWeights} from '../../content/pavingBed'
import built from './gradeJoins.json'

type Join={page:string;chunk:number;fragment:number;frame:number[];corners:number[][];fans:number[][];rebates?:number[][]}
const lookup=new Map<string,Map<number,Join>>()
const reserve=new Map<string,number>()
for(const item of built.rows as Join[]){
  if(!lookup.has(item.page))lookup.set(item.page,new Map())
  const row=lookup.get(item.page)!
  if(row.has(item.chunk))throw Error('Duplicate grade join')
  row.set(item.chunk,item)
  for(const fan of item.fans){
    const extra=(fan.length-21)/9
    if(extra<0||extra>126||extra%2)throw Error('Invalid grade reservation')
    reserve.set(item.page,(reserve.get(item.page)??0)+extra)
  }
}

function mounted(atlas:Pick<Atlas,'geometry'>,s:SurfaceData){
  return !!s.west&&atlas.geometry.sha256===built.geometry&&s.layers?.fit?.file.sha256===built.sitefit&&
    s.layers?.relief?.file.sha256===built.relief
}

export function gradeReserve(atlas:Pick<Atlas,'geometry'>,s:SurfaceData,page:string){
  return reserve.has(page)&&mounted(atlas,s)?reserve.get(page)!:0
}

// The paired capture signs the already draped corners. Never run on the
// survey frame, on an older release or on the GLB/collision layers.
export function settleGrade(atlas:Pick<Atlas,'geometry'>,s:SurfaceData,page:string,chunk:number,
    fragment:number,part:Fragment,p:Int16Array,c:Uint8Array|Float32Array,parents?:Uint32Array){
  if(!s.west||!lookup.has(page))return
  const item=lookup.get(page)!.get(chunk)
  if(!item||!mounted(atlas,s))return
  return settleFragment(item,fragment,part,p,c,parents)
}

export function settleFragment(item:Join,fragment:number,part:Fragment,
    p:Int16Array,c:Uint8Array|Float32Array,parents?:Uint32Array){
  const n=part[0],before=p.length/9
  function stale():never{throw Error('Stale fitted ground '+item.page+'/'+item.chunk)}
  if(fragment!==item.fragment||part[5]!==0||item.frame.length!==5||item.frame.some((v,i)=>part[i]!==v)||
    before!==n+2*(parents?.length??0)||!(c instanceof Uint8Array)||c.length!==before*12)return stale()
  const source=(i:number)=>i<n?i:parents?.[(i-n)>>1]
  const ink=(k:number)=>((c[k*4]<<24)|(c[k*4+1]<<16)|(c[k*4+2]<<8)|c[k*4+3])>>>0
  // Validate the whole update before the first write. A different grade
  // must not leave half a split applied to the browser's pooled buffer.
  for(const [k,id,x,y,z,paint,v] of item.corners)
    if(p[k*3]!==x||p[k*3+1]!==y||p[k*3+2]!==z||source(Math.floor(k/3))!==id||
       ink(k)!==paint||v<-32768||v>32767||!Number.isInteger(v))stale()
  // A backer exposed by removing an old stair has no stored verge.
  // Only uniform stone may receive its three signed continuation weights.
  const blends=new Map<number,Uint8Array>()
  for(const [i,...weights] of item.rebates??[]){
    if(blends.has(i)||weights.length!==3||weights.some(w=>!Number.isInteger(w)||w<100||w>103)||
       !item.fans.some(f=>f[0]===i&&f[2]===0xaeaa9900))stale()
    const pigment=c.slice(i*12,i*12+12)
    for(let j=0;j<3;j++)pigment[4*j+3]=weights[j]
    blends.set(i,pigment)
  }
  let added=0
  for(const fan of item.fans){
    const [i,id,paint]=fan
    const extra=(fan.length-21)/9
    if(extra<0||extra>126||extra%2||source(i)!==id)stale()
    if(paint>0xffffffff){
      // The same exact 48-bit RGB + three alpha signature as pavingBed.
      let stamp=0xaeaa99
      for(let j=0;j<3;j++){
        const tone=ink(i*3+j),a=tone&255
        if(tone>>>8!==0xaeaa99||a<100||a>103)stale()
        stamp=stamp*256+a
      }
      if(stamp!==paint)stale()
      blends.set(i,c.slice(i*12,i*12+12))
    }else if(ink(3*i)!==paint||ink(3*i+1)!==paint||ink(3*i+2)!==paint)stale()
    if(blends.has(i)){
      const projected=(k:number)=>(fan[k+5]-fan[k+2])*(fan[k+6]-fan[k])-
        (fan[k+3]-fan[k])*(fan[k+8]-fan[k+2])
      const area=projected(3)
      let sum=0
      for(let j=12;j<fan.length;j+=9){
        const a=projected(j)
        if(a<0)stale()
        sum+=a
      }
      if(area<=0||sum!==area)stale()
    }
    for(let j=0;j<9;j++)if(p[i*9+j]!==fan[j+3])stale()
    added+=extra
  }
  for(const [k,,,,,,v] of item.corners)p[3*k+1]=v
  if(!added&&!item.fans.length)return
  const end=before+added,position=new Int16Array(end*9),colour=new Uint8Array(end*12)
  const map=new Uint32Array((end-n)/2)
  position.set(p);colour.set(c)
  if(parents)map.set(parents)
  let at=before
  for(const fan of item.fans){
    const [i,id]=fan
    const blend=blends.get(i),tri=blend&&fan.slice(3,12)
    // Preserve the original face and add only pairs. This is the same
    // source mapping used by the surveyed soil fans and ray queries.
    for(let j=12;j<fan.length;j+=9){
      const target=j===12?i:at++
      for(let k=0;k<9;k++)position[target*9+k]=fan[j+k]
      if(j>12){
        colour.set(c.subarray(i*12,i*12+12),target*12)
        map[(target-n)>>1]=id
      }
      if(blend&&tri){
        colour.set(blend,target*12)
        edgeWeights(tri,fan,j,blend,0,colour,target)
      }
    }
  }
  return {position,ink:colour,parents:map,extra:added}
}
