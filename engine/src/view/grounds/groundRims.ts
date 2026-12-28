// SPDX-License-Identifier: MIT
import {normalY,pavingTag,rimReplacement,type RimBlock} from '../../content/groundRims'
import {edgeWeights} from '../../content/pavingBed'
import type {RimBounds} from '../../content/groundEdges'
import type {Box3} from 'three'
import type {Fragment} from '../pageGeometry'

import {streetAsphalt,streetSlabs,streets} from '../../content/landscape'

const pavingPaint=new Set([...streetAsphalt.map(c=>c*256+streets.asphalt.kind),
  ...streetSlabs.map(c=>c*256+streets.walk.kind),0xaeaa9964,0xaeaa9965,0xaeaa9966,0xaeaa9967])
function paved(ink:Uint8Array,src:number,bytes:number){
  const rgba=(ink[src]*65536+ink[src+1]*256+ink[src+2])*256+ink[src+3]
  if(!pavingPaint.has(rgba))return false
  if(bytes===4)return true
  // Only planted granite blends weights. Never blend two paint families.
  for(let j=src;j<src+12;j+=4)
    if(ink[j]!==174||ink[j+1]!==170||ink[j+2]!==153||ink[j+3]<100||ink[j+3]>103)return false
  return true
}

// The streaming index is built before any WSP fragment is decoded. Its
// ancestors must already enclose the far side of a cross-page return.
export function encloseRims(box:Box3,extent?:RimBounds){
  if(extent){
    const [,x,y,z,X,Y,Z]=extent,{min,max}=box
    min.set(Math.min(min.x,x/1000),Math.min(min.y,y/1000),Math.min(min.z,z/1000))
    max.set(Math.max(max.x,X/1000),Math.max(max.y,Y/1000),Math.max(max.z,Z/1000))
  }
  return box
}

// Extend the original batch. Copy the source ink, including the material
// channel. Every pair of children resolves to the same face for picking,
// coarse views, highlighting and author tools.
export function finishRims(block:RimBlock,fragment:number,part:Fragment,p:Int16Array,
    ink:Uint8Array,parents?:Uint32Array){
  const [page,chunk,first,n,before,unit,patches]=block
  const stale=()=>Error('Stale ground opening '+page+'/'+chunk)
  if(fragment!==first||part[0]!==n||part[5]!==0||Math.round(part[4]*1e6)!==unit||
      p.length!==before*9||ink.length!==before*12||n+2*(parents?.length??0)!==before)throw stale()
  if(unit===4000&&(part[1]!==-328||part[2]!==-2||part[3]!==-263))throw stale()
  const replacement=rimReplacement(block)
  let extra=0
  for(const row of patches)extra+=2*Math.ceil(row[3].length/18)
  const position=new Int16Array(p.length+9*extra),colour=new Uint8Array(ink.length+12*extra)
  const ids=new Uint32Array((before+extra-n)/2)
  position.set(p);colour.set(ink)
  if(parents)ids.set(parents)
  let end=before
  for(const [at,parent,stamp,faces] of patches){
    const src=12*at
    if((at<n?at:parents![Math.floor((at-n)/2)])!==parent)throw stale()
    let h=parent
    for(let i=0;i<9;i++)h=(h*31+p[9*at+i])|0
    // Uniform paint has a single RGBA value. A graded apron needs the
    // entire blend signature, including the two other vertex weights.
    let bytes=4
    for(let i=4;i<12;i++)if(ink[src+i]!==ink[src+i%4]){bytes=12;break}
    for(let i=0;i<bytes;i++)h=(h*31+ink[src+i])|0
    for(const t of faces)h=(h*31+t)|0
    if(replacement?.paving?.has(parent)){
      if(part[4]!==unit/1e6||normalY(p,9*at)<=0||!paved(ink,src,bytes))throw stale()
      h^=pavingTag
    }
    if((h>>>0)!==stamp)throw stale()
    const replacing=replacement?.cut(parent)
    if(replacing){
      // Keep the immutable WSP ordinal but omit its obsolete long chord.
      // All replacements, including the first, are addressed as children.
      const i=9*at
      position.copyWithin(i+3,i,i+3)
      position.copyWithin(i+6,i,i+3)
    }
    const start=end
    position.set(faces,end*9)
    const stop=end+2*Math.ceil(faces.length/18)
    // One orphan has a zero-area partner at the same vertex, never at
    // the frame origin. This is also how the existing edge runs end.
    if(faces.length%18)for(let k=0;k<3;k++)for(let j=0;j<3;j++)
      position[9*(stop-1)+3*k+j]=faces[faces.length-9+j]
    while(end<stop){
      ids[(end-n)/2]=parent
      colour.copyWithin(12*end,src,src+12)
      colour.copyWithin(12*end+12,src,src+12)
      end+=2
    }
    // A planted stone carries three distinct blend weights. Project
    // the signed cut onto the original XZ triangle, including the lip
    // below it. Additive joins retain their archived colour order.
    if(replacing&&bytes===12&&ink[src+3]>=100&&ink[src+3]<=103){
      const original=Array.from(p.subarray(at*9,at*9+9))
      for(let j=0;j<faces.length;j+=9)edgeWeights(original,faces,j,ink,src,colour,start+j/9)
    }
  }
  return {position,ink:colour,parents:ids,extra}
}
