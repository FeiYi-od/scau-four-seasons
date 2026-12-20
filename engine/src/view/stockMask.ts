// SPDX-License-Identifier: MIT
// A page can contain parts of a dozen parked vehicles, at different detail
// levels. Preserve every face number for wushan.pick and every shared draw.
// Only a visible page's decoded copy changes, never the signed asset.
import type {Box3,BufferAttribute} from 'three'
import type {StockProjection} from '../content/surface'

type Profile={id:string;faces:number;p:number[];bakedP:number[]
  pitch:number;yaw:number;bakedPitch:number;bakedAxis:number;bakedYaw:number}
type Points=Int16Array|Float32Array
type Unit={profile:Profile;hidden:boolean;bound:Set<Range>}
type Range={unit:Unit;start:number;end:number;attribute?:BufferAttribute;saved?:Points}
type Pages=Map<string,Map<number,Range[]>>
function apply(r:Range){
  const a=r.attribute
  if(!a||r.unit.hidden===!!r.saved)return
  const data=a.array as Points
  if(r.unit.hidden){
    r.saved=data.slice(r.start,r.end)
    // Collapse triangles to one local point. This affects colour, shadow,
    // reflection and ray-casts identically, without a material/group split.
    data.fill(0,r.start,r.end)
  }else{
    data.set(r.saved!,r.start)
    r.saved=undefined
  }
  a.needsUpdate=true
}
export class StockMask{
  private readonly pages:Pages=new Map()
  private readonly units=new Map<string,Unit>()
  revision=0
  constructor(index:StockProjection|undefined,geometry:string){
    if(!index)return
    if(geometry!==index.geometry)throw Error('Stock geometry changed. Rebuild vehicle face index.')
    for(const [id,p,bakedP,yaw,pitch,bakedAxis,bakedPitch,faces,spans,bakedYaw=yaw] of index.units){
      const row={id,p,bakedP,yaw,pitch,bakedAxis,bakedPitch,faces,bakedYaw}
      if(this.units.has(row.id))throw Error('Duplicate stock vehicle')
      if(row.p?.length!==3||row.bakedP?.length!==3||
         ![...row.p,...row.bakedP,row.pitch,row.yaw,row.bakedAxis,row.bakedPitch,row.bakedYaw].every(Number.isFinite))
        throw Error('Invalid stock pose')
      const unit:Unit={profile:row,hidden:false,bound:new Set()}
      this.units.set(row.id,unit)
      let count=0
      for(let i=0;i<spans.length;i+=4){
        const page=index.pages[spans[i]],chunk=spans[i+1],first=spans[i+2],n=spans[i+3]
        if(typeof page!=='string'||typeof chunk!=='number'||typeof first!=='number'||typeof n!=='number'||
          ![chunk,first,n].every(Number.isSafeInteger)||chunk<0||first<0||n<=0)
          throw Error('Invalid vehicle face range')
        let p=this.pages.get(page)
        if(!p)this.pages.set(page,p=new Map())
        let batch=p.get(chunk)
        if(!batch)p.set(chunk,batch=[])
        batch.push({unit,start:9*first,end:9*(first+n)})
        count+=n
      }
      if(!count||count!==row.faces)throw Error('Incomplete vehicle face coverage')
    }
    for(const chunks of this.pages.values())for(const list of chunks.values()){
      list.sort((a,b)=>a.start-b.start)
      if(list.some((r,i)=>i>0&&r.start<list[i-1].end))throw Error('Overlapping stock geometry')
    }
  }
  /** Relocated racks can reach past the original page's frustum box. */
  bounds(page:string,b:Box3){
    const chunks=this.pages.get(page)
    if(chunks)for(const list of chunks.values())for(const r of list){
      const [x,y,z]=r.unit.profile.p
      b.min.set(Math.min(b.min.x,x-1.4),Math.min(b.min.y,y-.6),Math.min(b.min.z,z-1.4))
      b.max.set(Math.max(b.max.x,x+1.4),Math.max(b.max.y,y+2),Math.max(b.max.z,z+1.4))
    }
    return b
  }
  /** Original grade edits shift vertex heights independently. Remove the
   * old axle slope, then rotate around the fitted tyre contacts. Only
   * fragments exceeding the original signed range require wider storage. */
  align(page:string,chunk:number,points:Int16Array,x:number,y:number,z:number,step:number):Points{
    const list=this.pages.get(page)?.get(chunk)
    if(!list)return points
    let out:Points=points
    for(const span of list){
      const {p,bakedP,bakedAxis,bakedPitch,bakedYaw,yaw,pitch}=span.unit.profile
      if(span.end>out.length)throw Error('Stock face exceeds signed page')
      const cos=Math.cos(yaw),sin=Math.sin(yaw),s=Math.sin(pitch),c=Math.cos(pitch),m=Math.tan(bakedPitch)
      // Strip the original object's heading before applying the assigned
      // parking orientation. Older packs use one heading for both.
      const cx=bakedYaw===yaw?cos:Math.cos(bakedYaw),sx=bakedYaw===yaw?sin:Math.sin(bakedYaw)
      for(let i=span.start;i<span.end;i+=3){
        const dx=x+out[i]*step-bakedP[0],dz=z+out[i+2]*step-bakedP[2]
        const right=cx*dx-sx*dz,back=sx*dx+cx*dz
        const up=y+out[i+1]*step-bakedAxis+m*back
        const along=up*s+back*c
        const X=Math.round((p[0]-x+right*cos+along*sin)/step)
        const Y=Math.round((p[1]-y+up*c-back*s)/step)
        const Z=Math.round((p[2]-z-right*sin+along*cos)/step)
        if(out===points&&Math.max(Math.abs(X),Math.abs(Y),Math.abs(Z))>32767)
          out=new Float32Array(points)
        out[i]=X;out[i+1]=Y;out[i+2]=Z
      }
    }
    return out
  }
  /** Only publish a fully decoded page. Canceled jobs never retain memory. */
  attach(page:string,get:(index:number)=>BufferAttribute|undefined){
    const chunks=this.pages.get(page)
    if(!chunks)return
    for(const [index,list] of chunks){
      const v=get(index)
      if(v?.itemSize!==3||!(v.array instanceof Int16Array||v.array instanceof Float32Array)||
        list.at(-1)!.end>v.array.length||list[0].attribute)
        throw Error('Vehicle page layout mismatch')
    }
    for(const [index,list] of chunks){
      const v=get(index)!
      for(const r of list){
        r.attribute=v
        r.unit.bound.add(r)
        apply(r)
      }
    }
  }
  /** The backing geometry is about to be disposed, so release, don't copy. */
  detach(page:string){
    const chunks=this.pages.get(page)
    if(!chunks)return
    for(const list of chunks.values())for(const r of list){
      r.saved=r.attribute=undefined
      r.unit.bound.delete(r)
    }
  }
  setHidden(id:string,hidden:boolean){
    const unit=this.units.get(id)
    if(!unit)return false
    if(unit.hidden!==hidden){
      unit.hidden=hidden
      for(const span of unit.bound)apply(span)
      this.revision++
    }
    return true
  }
}
