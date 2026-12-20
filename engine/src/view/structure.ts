// SPDX-License-Identifier: MIT
// Some additive detail is essential to a silhouette. Keep a signed section
// of its existing mesh while the supporting masonry can still be seen.
import * as T from 'three'

type Pages=Record<string,number[][]> // chunk, original face count, first, length
type Parts={id:string;source:string;bounds:number[];minPixels:number;base:Pages;pages:Pages}
export type StructurePlan={geometry:string;groups:Parts[]}
type Chunk={mesh:T.Mesh;box:T.Box3;count:number;bytes:number;level:number;material:number;uploaded?:boolean}
type Slice={chunk:Chunk;first:number;count:number}
export type StructurePage={root:Structure;spans:number[][];level:0|1}

class Structure{
  readonly box:T.Box3
  readonly sphere:T.Sphere
  readonly size:number
  private readonly threshold:number
  readonly expected:number
  readonly mounted=new Map<string,Slice[]>()
  shown=false
  constructor(data:Parts,private coarse:number){
    const {bounds,minPixels}=data
    this.box=new T.Box3(new T.Vector3().fromArray(bounds),new T.Vector3().fromArray(bounds,3))
    this.sphere=this.box.getBoundingSphere(new T.Sphere())
    this.size=this.box.max.y-this.box.min.y
    const base=Object.keys(data.base).length
    this.expected=base+Object.keys(data.pages).length
    if(!data.id||!data.source||!base||this.expected<=base||bounds.length!==6||
       ![...bounds,minPixels].every(Number.isFinite)||this.box.isEmpty()||
       this.size<=0||minPixels<5)throw Error('Invalid structural group '+data.id)
    this.threshold=minPixels
  }
  visible(at:T.Vector3,frame:T.Frustum,focal:number,preload=false){
    if(!frame.intersectsBox(this.box))return false
    const distance=this.sphere.center.distanceTo(at)
    if(distance+this.sphere.radius>this.coarse)return false
    const pixels=focal*this.size/Math.max(.01,distance)
    return pixels>=this.threshold*(this.shown?.86:1)*(preload?.94:1)
  }
}

export class Structures{
  readonly pages=new Map<string,StructurePage[]>()
  private ready=new Set<Structure>()
  private extended=new Set<T.BufferGeometry>()
  private pending:Slice[]=[]
  private status={groups:0,draws:0,triangles:0,upload:0,deferred:0,blocked:0}
  constructor(sha:string,plan:StructurePlan,coarse:number){
    if(plan.geometry!==sha)return
    const seen=new Set<string>(),ids=new Set<string>()
    for(const record of plan.groups){
      const root=new Structure(record,coarse)
      if(ids.has(record.id))throw Error('Duplicate structural group '+record.id)
      ids.add(record.id)
      for(const level of [0,1] as const)for(const [key,spans] of Object.entries(level?record.pages:record.base)){
        if(!spans.length)throw Error('Empty structure page')
        for(const row of spans){
          const [i,n,first,count]=row,tag=key+'/'+i
          if(row.length!==4||!row.every(Number.isSafeInteger)||i<0||first<0||
             count<=0||first+count>n||seen.has(tag))throw Error('Invalid structural range '+tag)
          seen.add(tag)
        }
        if(!this.pages.has(key))this.pages.set(key,[])
        const entries=this.pages.get(key)!
        if(entries.length&&entries[0].level!==level)throw Error('Inconsistent structure level '+key)
        entries.push({root,spans,level})
      }
    }
  }
  attach(key:string,chunks:Chunk[]){
    const requests=this.pages.get(key)
    if(!requests)return
    // Validate the complete page before publishing any of its groups.
    const mounted=requests.map(({root,spans,level})=>({root,parts:spans.map(([i,n,first,count])=>{
      const chunk=chunks[i]
      // Road marking fits can append extra triangles to a mixed chunk.
      if(root.mounted.has(key)||!chunk||chunk.level!==level||chunk.material!==0||chunk.mesh.geometry.index||
         (chunk.mesh.userData.originalCount??chunk.count)!==n)throw Error('Stale structural range '+key)
      return {chunk,first,count}
    })}))
    for(const {root,parts} of mounted){
      root.mounted.set(key,parts)
      if(root.mounted.size===root.expected)this.ready.add(root)
    }
  }
  detach(key:string){
    const members=this.pages.get(key)
    if(!members)return
    for(const {root} of members){
      for(const span of root.mounted.get(key)??[]){
        const g=span.chunk.mesh.geometry
        if(this.extended.delete(g))g.setDrawRange(0,Infinity)
      }
      this.ready.delete(root)
      root.mounted.delete(key)
      root.shown=false
    }
  }
  draw(at:T.Vector3,frame:T.Frustum,focal:number,triangles:number,upload:number){
    // Restore any old short ranges. Normal page visibility has already
    // been recomputed and takes precedence over every extension.
    for(const g of this.extended)g.setDrawRange(0,Infinity)
    this.extended.clear()
    const stats=this.status
    stats.groups=stats.draws=stats.triangles=stats.upload=stats.deferred=stats.blocked=0
    for(const root of this.ready){
      root.shown=root.visible(at,frame,focal)
      if(!root.shown)continue
      stats.groups++
      const gaps=this.pending
      gaps.length=0
      let n=0,charge=0,supported=true
      for(const spans of root.mounted.values())for(const piece of spans){
        const c=piece.chunk
        if(c.mesh.visible||!frame.intersectsBox(c.box))continue
        if(c.level===0){supported=false;continue}
        gaps.push(piece)
        n+=piece.count
        if(!c.uploaded)charge+=c.bytes
      }
      if(!n)continue
      if(!supported||stats.triangles+n>triangles){
        stats.blocked++
        continue
      }
      if(charge&&stats.upload+charge>upload){
        stats.deferred++
        continue
      }
      stats.triangles+=n
      stats.upload+=charge
      stats.draws+=gaps.length
      for(const {chunk,first,count} of gaps){
        const g=chunk.mesh.geometry
        g.setDrawRange(first*3,count*3)
        this.extended.add(g)
        chunk.mesh.visible=true
      }
    }
    this.pending.length=0
    return stats
  }
  get metrics(){return {...this.status}}
}
