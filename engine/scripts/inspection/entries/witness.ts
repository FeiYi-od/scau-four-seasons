// SPDX-License-Identifier: MIT
import {Triangle,Vector3} from 'three'
import {GeometryPlacements} from '../../../src/adapters/mapGeometryPlacement'
import type {Vec} from '../../../src/content/schema'
import {surfaceFor,type SurfaceData} from '../../../src/content/surface'
import {plane} from '../../../src/kernel/math'
import {HEIGHT,RADIUS} from '../../../src/kernel/protocol'
import type {World} from '../../../src/kernel/world'
import type {Flight} from './flights'
import {traverse} from './replay'
import {riserProbe} from './riser'

type Block={id:string;p:Vec}
type Lane={from:Vec;to:Vec;offset:number;expected:number;approach?:string;skip?:string}

export function lanes(s:SurfaceData,row:Flight,count:1|3){
  const bottom=row.treads[0],first=bottom.p,last=row.treads.at(-1)!.p
  const d=plane(first,last),u=(last[0]-first[0])/d,v=(last[2]-first[2])/d
  const width=Math.min(...row.treads.map(t=>t.width)),offset=Math.min(width*.22,width*.5-RADIUS-.04,2)
  const rise=(last[1]-first[1])/(row.treads.length-1)
  // A measured approach may be on a bridge, so prefer the layer nearest
  // to a single rise below the first stone. A ground several metres below
  // a balcony cannot serve as its approach.
  return (count===1||offset<=0?[0]:[0,-offset,offset]).map((side):Lane=>{
    const reach=bottom.depth/2+.94
    const x=first[0]-u*reach+v*side,z=first[2]-v*reach-u*side
    const expected=first[1]-rise,to:Vec=[last[0]+v*side,last[1],last[2]-u*side]
    const base={offset:side,expected,to}
    if(!s.inBounds(x,z,.4)||!s.inBounds(to[0],to[2],.4))
      return {...base,from:[x,expected,z],skip:'outside'}
    const support=s.levels(x,z).sort((a,b)=>Math.abs(a.y-expected)-Math.abs(b.y-expected))[0]
    const from:Vec=[x,support?.y??expected,z]
    return {...base,from,approach:support?.id,
      skip:!support?'missing-approach':Math.abs(support.y-expected)>.85?'wrong-level':undefined}
  })
}

/** A blocked event identifies the collider but not a triangle. Report
 * the nearest face of that same page to samples up the capsule axis,
 * including both original and compacted addresses. Never assign a wall
 * by proximity alone: entities, tree trunks and terrain have no such row. */
export function nearbyFace(placements:GeometryPlacements,{id,p}:Block){
  const s=placements.surface,t=s.shape.tile,[x,y,z]=p
  for(const u of [-t,0,t])for(const v of [-t,0,t]){
    const page=s.pages.get(s.cell(x+u,z+v))?.find(q=>q.key===id)
    if(!page)continue
    const mesh=s.triangles(page),tri=new Triangle(),eye=new Vector3(),point=new Vector3()
    let best=.75**2,index=-1
    for(let i=0;i<mesh.length;i+=9){
      if(Math.min(mesh[i],mesh[i+3],mesh[i+6])>x+.75||Math.max(mesh[i],mesh[i+3],mesh[i+6])<x-.75||
         Math.min(mesh[i+2],mesh[i+5],mesh[i+8])>z+.75||Math.max(mesh[i+2],mesh[i+5],mesh[i+8])<z-.75)continue
      tri.a.fromArray(mesh,i);tri.b.fromArray(mesh,i+3);tri.c.fromArray(mesh,i+6)
      for(let j=0;j<=8;j++){
        eye.set(x,y+RADIUS+(HEIGHT-2*RADIUS)*j/8,z)
        const distance=tri.closestPointToPoint(eye,point).distanceToSquared(eye)
        if(distance<best){index=i/9;best=distance}
      }
    }
    if(index<0)return
    const face=placements.contact({id,activeFace:index})
    return {kind:page.kind,asset:face.source?.path,sourceFace:face.sourceFace,activeFace:index,
      triangle:face.activeTriangle,axisDistance:Math.sqrt(best)}
  }
}

/** A completed crossing can still be on the wrong surface throughout.
 * Compare the actual feet on the uphill leg to the nearest recorded frame
 * at each stone. Retain partial observations on obstructed routes. */
export function witness(world:World,rows:Flight[],count:1|3,trace=false){
  const s=surfaceFor(world.def)!,placements=new GeometryPlacements(s,world.def.atlas)
  const probe=trace?riserProbe(placements):undefined
  return rows.flatMap(row=>lanes(s,row,count).map(lane=>{
    const base={id:row.id,lane}
    if(lane.skip)return {...base,status:'unresolved' as const}
    const result=traverse(world,lane.from,lane.to,true)
    const {frames,blockedBy,...walk}=result
    const blocks=blockedBy.map(b=>({...b,nearby:nearbyFace(placements,b)}))
    const end=frames!.findIndex(f=>plane(f.p,lane.to)<.08)
    const up=end<0?frames!:frames!.slice(0,end+1)
    const samples=row.treads.map(({p,depth},i)=>{
      const [a,,b]=lane.from,[c,,d]=lane.to,L=plane(lane.from,lane.to)
      const centre:Vec=[p[0]+(d-b)*lane.offset/L,p[1],p[2]-(c-a)*lane.offset/L]
      let best=Infinity,at=-1
      for(const [j,f] of up.entries()){
        const q=plane(centre,f.p)
        if(q<best){at=j;best=q}
      }
      if(at<0||best>Math.max(.18,depth*.5))return {i,centre}
      const frame=up[at],next=row.treads[i+1]
      const riser=frame.grounded&&next?probe?.(frame.p,next):undefined
      return {i,centre,at,foot:frame.p,dy:frame.p[1]-centre[1],support:frame.support,riser}
    })
    const status=result.stage==='approach'?'unresolved':result.stage!=='complete'?'incomplete':
      result.air?'airborne':samples.some(t=>t.dy===undefined||Math.abs(t.dy)>.14)?'off-stone':'passed'
    return {...base,status,walk:{...walk,blockedBy:blocks,frames:trace?frames:undefined},samples}
  }))
}
