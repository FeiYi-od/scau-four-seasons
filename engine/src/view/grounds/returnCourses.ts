// SPDX-License-Identifier: MIT
import type {GroundEdges,EdgeBlock} from '../../content/groundEdges'
import type {SurfaceData} from '../../content/surface'
import type {Fragment} from '../pageGeometry'
import {slabs,asphalt} from '../groundPaint'

// L1 is complementary to L0. The road and verge can have no triangles
// at all below a fine strip. Select existing small batches only. Even a
// mixed batch shares its near attributes, so bound their first upload too.
const maxSource=1024,maxCourse=160
const fits=(row:EdgeBlock)=>row[7].length>0&&row[4]<=maxSource
export function hasReturns(edges:GroundEdges|undefined,page:string,level:number){
  if(level!==1)return false
  const rows=edges?.batches(page)
  if(rows)for(const row of rows)if(fits(row))return true
  return false
}

// Match the survey's ground palette and upward test, before verge normals
// reuse two colour channels. A distant lamp, window or wall can share a
// fragment, never the return of a signed edge. Keep all the latter's
// partners, including the zero-area second half at a tapered end.
const plain=new Set([...slabs,0xb3ab92])
const whole=new Uint16Array(0)
export function returnIndex(s:SurfaceData,block:EdgeBlock|undefined,part:Fragment,p:Int16Array,ink:Uint8Array){
  if(!block||!fits(block))return
  const [page,k,,original,before,,,sides]=block
  let end=before+2*sides.length/3
  if(end*9!==p.length){
    // Rims can recut a few signed stones in a mixed batch. A recut
    // retires the long edge, so both near and far need its children.
    // Keep the same size guard for unrelated or stale appended geometry.
    const rim=s.layers?.relief?.groundEdges?.rims?.get(page,k)
    if(!rim||rim[4]!==end)return
    for(const [,,,faces]of rim[6])end+=2*Math.ceil(faces.length/18)
  }
  const [n,x,y,z,q,material]=part
  if(n!==original||material||end*9!==p.length||ink.length!==12*end)return
  const keep=new Uint8Array(before)
  let tops=0
  for(let i=0;i<before;i++){
    const j=i*12,kind=ink[j+3],paint=ink[j]*65536+ink[j+1]*256+ink[j+2]
    if(!(kind===0&&plain.has(paint)||kind===5&&asphalt.includes(paint)||
        kind>=100&&kind<=103&&paint===0xaeaa99||kind===4&&paint===0x99b761||kind===7&&paint===0x637f42))continue
    const k=i*9,ax=p[k+3]-p[k],ay=p[k+4]-p[k+1],az=p[k+5]-p[k+2]
    const bx=p[k+6]-p[k],by=p[k+7]-p[k+1],bz=p[k+8]-p[k+2]
    if(az*bx-ax*bz<=.5*Math.hypot(ay*bz-az*by,ax*by-ay*bx))continue
    const u=x+q*(p[k]+(ax+bx)/3),v=z+q*(p[k+2]+(az+bz)/3)
    if(Math.abs(y+q*(p[k+1]+(ay+by)/3)-s.height(u,v))<=.24){
      if(++tops>maxCourse)return
      keep[i]=1
    }
  }
  // Cap the input courses, independently of the number of sides sewn
  // onto them. A later seam bake cannot push an existing kerb out of L0.
  let corner=-1
  for(let i=0;i<sides.length;i+=3){
    corner+=sides[i]
    keep[Math.floor(corner/3)]=1
  }
  let count=end-before
  for(const yes of keep)count+=yes
  if(count===end)return whole
  const out=new Uint16Array(count*3)
  let at=0
  for(let i=0;i<end;i++)if(i>=before||keep[i]){
    out[at++]=i*3;out[at++]=i*3+1;out[at++]=i*3+2
  }
  return out
}
