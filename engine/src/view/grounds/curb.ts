// SPDX-License-Identifier: MIT
import type {Fragment} from '../pageGeometry'
import corners from './curb.json'

// The signed WSP stores the rubber, apron and concrete at distinct
// heights without vertical returns. Join the two closed perimeters on
// their owning batches, keeping source indices for picking and reloads.
const edges:Record<string,Record<number,number[]>>=corners
const reserve=new Map(Object.entries(edges).map(([key,row])=>[key,
  Object.values(row).reduce((n,block)=>n+2*block.length,0)]))
export const curbReserve=(key:string)=>reserve.get(key)??0

export function trackCurb(key:string,chunk:number,part:Fragment,p:Int16Array,colour:Uint8Array,split?:Uint32Array){
  const list=edges[key]?.[chunk]
  if(!list)return
  const [n,,y,,step]=part,extra=2*list.length
  const position=new Int16Array(p.length+extra*9),ink=new Uint8Array(colour.length+extra*12)
  const parents=new Uint32Array((split?.length??0)+list.length)
  position.set(p);ink.set(colour)
  if(split)parents.set(split)
  for(let i=0;i<list.length;i++){
    const c=list[i],f=Math.floor(c/3),a=3*c,b=9*f+3*((c+1)%3)
    const src=12*f,rgb=colour[src]*65536+colour[src+1]*256+colour[src+2]
    const outer=rgb===0xaf4937
    if(f>=n||!outer&&rgb!==0xbb5842||Math.abs(y+p[a+1]*step+2.87)>.001||p[a+1]!==p[b+1])
      throw Error('Review Liuyi curb source')
    const floor=Math.round(((outer?-2.97:-2.94)-y)/step)
    const top=p[a+1],ax=p[a],az=p[a+2],bx=p[b],bz=p[b+2]
    position.set([bx,top,bz,ax,top,az,ax,floor,az,bx,top,bz,ax,floor,az,bx,floor,bz],p.length+i*18)
    // Original outer rubber and the off-white inner concrete lip.
    const paint=outer?[175,73,55,0]:[198,195,175,0]
    for(let j=0;j<6;j++)ink.set(paint,colour.length+i*24+j*4)
    parents[(split?.length??0)+i]=f
  }
  return {position,ink,parents,extra}
}
