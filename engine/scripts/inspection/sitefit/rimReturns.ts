// SPDX-License-Identifier: MIT
import type {RimBlock} from '../../../src/content/groundRims'

// Each vertical triangle with just two plan points spans an interval of
// heights at each end. Its bounds are linear between the two. Two such
// faces are disjoint iff one stays wholly above the other at both ends.
// This also catches an old bake where both wedges shared the upper edge
// instead of a diagonal, despite having the right area and vertex set.
type Range={lo:number;hi:number}
type Strip={a:Range;b:Range;source:number;ordinal:number;index:number}
const below=(p:Strip,q:Strip)=>p.a.hi<=q.a.lo&&p.b.hi<=q.b.lo

export function checkRimReturns(blocks:RimBlock[]){
  let sides=0,pairs=0
  for(const [page,chunk,,,,,parents] of blocks){
    const lines=new Map<string,Strip[]>()
    for(const [ordinal,source,,verts] of parents){
      for(let i=0;i<verts.length;i+=9){
        const ends=new Map<string,Range>()
        for(let j=i;j<i+9;j+=3){
          const key=verts[j]+','+verts[j+2],y=verts[j+1],bound=ends.get(key)
          if(bound){bound.lo=Math.min(bound.lo,y);bound.hi=Math.max(bound.hi,y)}
          else ends.set(key,{lo:y,hi:y})
        }
        if(ends.size!==2)continue
        const [x,z]=[...ends.keys()].sort(),a=ends.get(x)!,b=ends.get(z)!
        if(a.lo===a.hi&&b.lo===b.hi)continue
        const key=x+'>'+z,list=lines.get(key)??[]
        const strip={a,b,source,ordinal,index:i/9}
        for(const other of list){
          if(!below(other,strip)&&!below(strip,other))
            throw Error(`Overlapping ground returns ${page}/${chunk} at ${key} from source ${other.source} (${other.ordinal}+${other.index}) and ${source} (${ordinal}+${i/9})`)
          pairs++
        }
        list.push(strip);lines.set(key,list);sides++
      }
    }
  }
  return {sides,pairs}
}
