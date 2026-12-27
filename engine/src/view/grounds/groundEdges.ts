// SPDX-License-Identifier: MIT
import type {SurfaceData} from '../../content/surface'
import type {Fragment} from '../pageGeometry'
import {finishRims} from './groundRims'

// A different material course can sit above, below or even cross its
// neighbour. Close just that exposed height, retaining both original tops.
// Every pair belongs to a single addressed Blender face; no extra mesh,
// contact, draw call or per-frame spatial query.
export function joinGroundEdges(s:SurfaceData,key:string,chunk:number,fragment:number,part:Fragment,
    p:Int16Array,ink:Uint8Array,parents?:Uint32Array){
  const table=s.layers?.relief?.groundEdges,block=table?.get(key,chunk)
  const rims=table?.rims?.get(key,chunk)
  if(!block)return rims?finishRims(rims,fragment,part,p,ink,parents):undefined
  const [n,,,,q,kind]=part,[,,first,original,before,stamp,shifts,sides]=block
  if(first!==fragment||n!==original||kind!==0||![.0005,.001,.002].includes(q)||p.length!==before*9||
     ink.length!==before*12||n+2*(parents?.length??0)!==before)
    throw Error('Stale ground-edge batch '+key+'/'+chunk)
  const extra=2*sides.length/3,out=new Int16Array(p.length+9*extra)
  const paint=extra?new Uint8Array(ink.length+12*extra):ink
  const ids=extra?new Uint32Array((before+extra-n)/2):parents
  out.set(p)
  if(extra){
    paint.set(ink)
    if(parents)ids!.set(parents)
  }
  const adjust=(i:number,dy:number)=>{
    const y=out[i+1]+dy
    if(Math.abs(dy)*q>.24||y< -32768||y>32767)throw Error('Ground edge outside page')
    return y
  }
  let signature=0
  for(const list of [shifts,sides]){
    const move=list===shifts,stride=move?2:3
    let corner=-1,h=0
    for(let k=0;k<list.length;k+=stride){
      corner+=list[k]
      const face=Math.floor(corner/3),a=corner*3,b=face*9+3*((corner+1)%3)
      const src=face*12,u=list[k+1],v=move?0:list[k+2]
      const swatch=(ink[src]<<24)|(ink[src+1]<<16)|(ink[src+2]<<8)|ink[src+3]
      h=(h*31+corner)|0;h=(h*31+swatch)|0
      for(let i=0;i<3;i++)h=(h*31+p[a+i])|0
      for(let i=0;i<3;i++)h=(h*31+p[b+i])|0
      h=(h*31+u)|0
      if(move){
        out[a+1]=adjust(a,u)
        continue
      }
      h=(h*31+v)|0
      const pair=k/3,start=p.length+18*pair
      ids![(before-n)/2+pair]=face<n?face:parents![Math.floor((face-n)/2)]
      paint.copyWithin(ink.length+pair*24,src,src+12)
      paint.copyWithin(ink.length+pair*24+12,src,src+12)
      const ax=out[a],ay=out[a+1],az=out[a+2],bx=out[b],by=out[b+1],bz=out[b+2]
      const left=adjust(a,u),right=adjust(b,v)
      if(u*v<0){
        // Meet at the crossing instead of drawing a self-overlapping quad.
        const t=u/(u-v),x=Math.round(ax+(bx-ax)*t),y=Math.round(ay+(by-ay)*t),z=Math.round(az+(bz-az)*t)
        out.set([ax,ay,az,ax,left,az,x,y,z, bx,by,bz,bx,right,bz,x,y,z],start)
      }else{
        // At a shared end one half has zero area, as for a retired fan.
        out.set([ax,ay,az,ax,left,az,bx,by,bz, bx,by,bz,bx,right,bz,ax,left,az],start)
      }
    }
    signature=(signature*65537+h)>>>0
  }
  if(signature!==stamp)throw Error('Stale ground-edge source '+key+'/'+chunk)
  if(rims){
    const filled=finishRims(rims,fragment,part,out,paint,ids)
    filled.extra+=extra
    return filled
  }
  return {position:out,ink:paint,parents:ids,extra}
}
