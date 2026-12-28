// SPDX-License-Identifier: MIT
import type {BufferGeometry} from 'three'

/** Original WSP addresses for an indexed display batch assembled from
 * multiple native chunks. Each contiguous run preserves face ordering. */
export type SourceRange={at:number;end:number;page:string;chunk:number;fragment:number;first:number}
const batches=new WeakMap<BufferGeometry,readonly SourceRange[]>()

export function registerSourceRanges(g:BufferGeometry,ranges:readonly SourceRange[]){
  let next=0
  for(const r of ranges){
    if(r.at!==next||r.end<=r.at||!r.page||![r.chunk,r.fragment,r.first,r.end].every(n=>Number.isSafeInteger(n)&&n>=0))
      throw Error('Invalid WSP source range')
    next=r.end
  }
  if(!g.index||!next||next*3!==g.index.count)throw Error('Incomplete WSP source ranges')
  batches.set(g,ranges)
}

export function transferredFace(g:BufferGeometry,face:number|null|undefined){
  if(face==null)return
  const r=batches.get(g)?.find(r=>face>=r.at&&face<r.end)
  if(r)return {page:r.page,chunk:r.chunk,fragment:r.fragment,sourceFace:r.first+face-r.at}
}
