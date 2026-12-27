// SPDX-License-Identifier: MIT
// Compile RoadOverlay.stitch instructions from the unedited WSP, never from
// a previously welded projection. The road-joints test runs the east parcel.
import type {Block} from '../../../src/adapters/mapGeometryPages'
import type {SurfaceData} from '../../../src/content/surface'
import type {RoadProjection} from '../../../src/view/roadOverlay'

type Frame=RoadProjection['chunks'][number]
type Ground=Pick<SurfaceData,'layers'|'roads'|'height'|'isWet'>
type Corner={block:Block;i:number;y:number;next:string;end:number;prev:string;start:number;valid:boolean}

// An edge signature covers the two ends even if only one is moved.
// Keep the whole parent intact, including already commissioned splits.
function claimed(s:Ground,b:Block,frame?:Frame){
  const used=new Set<number>(),g=s.layers?.relief?.groundEdges
  const fan=s.layers?.relief?.fan(b.ref.page,b.chunk)
  for(const edit of fan?.[6]??[])used.add(Math.floor(edit/8))
  for(const [i] of fan?.[7]??[])used.add(i)
  const e=g?.get(b.ref.page,b.chunk)
  if(e)for(const k of [6,7] as const){
    let n=-1
    for(let i=0;i<e[k].length;i+=k===6?2:3){
      n+=e[k][i]
      used.add(Math.floor(n/3))
    }
  }
  for(const [i,p] of g?.rims?.get(b.ref.page,b.chunk)?.[6]??[]){used.add(i);used.add(p)}
  for(const [i] of frame?.ties??[])used.add(Math.floor(i/9))
  for(const [i] of frame?.panels??[])used.add(i)
  for(const [i] of frame?.marks??[])used.add(i)
  for(const [i,n] of frame?.covers??[])for(let j=i;j<i+n;j++)used.add(j)
  return used
}

/** Supply the unsplit L0 blocks intersecting the parcel, including neighbouring
 * pages. Integer half-mm coordinates let us distinguish a real shared end
 * from a nearly parallel border. Only the fine frame can receive a tie. */
export function roadJoints(s:Ground,blocks:Block[],frame:Frame,colour=0x797b7705){
  const fine=blocks.find(b=>b.ref.page===frame.page&&b.chunk===frame.chunk)
  if(!fine||fine.ref.level!==0||fine.part[5]!==0||frame.frame.length!==5||frame.frame.some((v,i)=>fine.part[i]!==v))
    throw Error('Missing native road frame')
  const pitch=fine.part[4]
  if(pitch!==.0005&&pitch!==.001)return []
  const rings=new Map<string,Corner[]>()
  for(const b of [fine,...blocks.filter(b=>b!==fine&&b.ref.level===0)]){
    const [n,x,y,z,q,m]=b.part,p=b.position,c=b.ink
    const origin=[x,y,z],coord=(i:number)=>origin[i%3]+p[i]*q
    const key=(i:number)=>Math.round(coord(i)*2000)+','+Math.round(coord(i+2)*2000)
    const native=(b===fine||q===2*pitch)&&m===0&&origin.every(v=>Number.isSafeInteger(v*2000))
    const used=claimed(s,b,b===fine?frame:undefined)
    for(let a=0;a<n*9;a+=9){
      const keys=[key(a),key(a+3),key(a+6)]
      if(b!==fine&&!keys.some(k=>rings.has(k)))continue
      const heights=[1,4,7].map(i=>Math.round(coord(a+i)*2000))
      const orient=(p[a+5]-p[a+2])*(p[a+6]-p[a])-(p[a+3]-p[a])*(p[a+8]-p[a+2])
      // Direct road skin is 4 mm below support here, plus the coarser
      // native grid step. Only trust the measured bed, never a crossing.
      const valid=native&&orient>0&&!used.has(a/9)&&[0,1,2].every(j=>{
        const i=a+3*j,u=coord(i),v=coord(i+2),k=4*i/3
        return ((c[k]<<24|c[k+1]<<16|c[k+2]<<8|c[k+3])>>>0)===colour&&
          !s.isWet(u,v)&&!s.roads?.bridge(u,v)&&!s.roads?.nearDeck(u,v)&&Math.abs(s.height(u,v)-coord(i+1))<=.006
      })
      keys.forEach((key,j)=>{
        if(b===fine&&!rings.has(key))rings.set(key,[])
        const next=(j+1)%3,prev=(j+2)%3
        rings.get(key)?.push({block:b,i:a+3*j+1,y:heights[j],next:keys[next],end:heights[next],
          prev:keys[prev],start:heights[prev],valid})
      })
    }
  }
  // Walk the entire fan via opposite directed edges. A broken boundary,
  // two distinct fans meeting at a point or any ambiguous layer is a veto.
  const selected=new Map<string,{needs:string[];ties:number[][]}>()
  for(const [key,ring] of rings){
    const a=ring[0],b=ring.find(r=>r.block!==fine)
    if(!b||Math.abs(b.y-a.y)!==pitch*2000||
       ring.some(r=>!r.valid||(r.block!==fine&&r.block!==b.block)||r.y!==(r.block===fine?a.y:b.y)))continue
    const byStart=new Map(ring.map(r=>[r.next,r]))
    if(byStart.size!==ring.length)continue
    const needs:string[]=[],ties:number[][]=[]
    let r:Corner|undefined=a
    while(r&&byStart.delete(r.next)){
      if(r.block===fine){
        const old=fine.position[r.i]
        ties.push([r.i,old,old+Math.sign(b.y-a.y)])
      }
      const other:Corner|undefined=byStart.get(r.prev)??(r.prev===a.next?a:undefined)
      if(other&&r.start!==other.end){
        if(r.block===other.block){r=undefined;break}
        needs.push(r.prev)
      }
      r=other
    }
    if(r===a&&!byStart.size)selected.set(key,{needs,ties})
  }
  // If one end of a split edge cannot be joined, leave that whole chain alone.
  let count
  do{
    count=selected.size
    for(const [key,{needs}] of selected)if(needs.some(k=>!selected.has(k)))selected.delete(key)
  }while(selected.size<count)
  return [...selected.values()].flatMap(r=>r.ties).sort((a,b)=>a[0]-b[0])
}
