// SPDX-License-Identifier: MIT
// Reading distance for groups of lettering built into an existing WSP.
// No texture recreation or type substitution. The source page remains
// the loading unit, including groups that span multiple draw calls.
import * as T from 'three'

type Group={
  id:string;source:string;page:string
  bounds:number[];front:number[];height:number;minPixels:number
  spans:number[][] // chunk, number of source faces, first face, span length
}
export type InscriptionPlan={geometry:string;groups:Group[]}
const delta=new T.Vector3()

export class Inscription{
  private box:T.Box3
  private centre:T.Vector3
  private normal:T.Vector3
  shown=false
  readonly count:number
  constructor(readonly data:Group){
    const {bounds,front,height,minPixels,spans}=data
    this.box=new T.Box3(new T.Vector3().fromArray(bounds),new T.Vector3().fromArray(bounds,3))
    this.centre=this.box.getCenter(new T.Vector3())
    this.normal=new T.Vector3().fromArray(front).normalize()
    if(!data.id||!data.source||!data.page||bounds.length!==6||front.length!==3||!spans.length||
      ![...bounds,...front,height,minPixels].every(Number.isFinite)||this.box.isEmpty()||
      !this.normal.lengthSq()||height<=0||minPixels<3)throw Error('Invalid inscription '+data.id)
    this.count=spans.reduce((a,s)=>a+s[3],0)
  }
  // Conservative estimate of the shorter projected character dimension.
  // Looking edge-on or through the back of a wall should never prefetch it.
  pixels(eye:T.Vector3,frustum:T.Frustum,focal:number){
    if(!frustum.intersectsBox(this.box))return 0
    delta.subVectors(eye,this.centre)
    const facing=delta.dot(this.normal)
    return facing<=0?0:focal*this.data.height*facing/Math.max(1e-8,delta.lengthSq())
  }
  readable(pixels:number,preload=false){
    return pixels>=this.data.minPixels-(this.shown?2:0)-(preload?.5:0)
  }
}

export function inscriptions(hash:string,plan:InscriptionPlan){
  const byPage=new Map<string,Inscription[]>()
  if(hash!==plan.geometry)return byPage
  const used=new Set<string>()
  for(const row of plan.groups){
    const item=new Inscription(row)
    for(const span of row.spans){
      const [i,total,first,count]=span,key=row.page+'/'+i
      if(used.has(key)||span.length!==4||!span.every(Number.isSafeInteger)||i<0||
         count<=0||first<0||first+count>total)throw Error('Invalid lettering range '+key)
      used.add(key)
    }
    if(!byPage.has(row.page))byPage.set(row.page,[])
    byPage.get(row.page)!.push(item)
  }
  return byPage
}

/** In a mixed chunk use the same mesh and switch its draw range. Most
 * authored groups lie at a boundary and need no additional buffer. If
 * there are other surfaces on both sides, an index joins the two body
 * ranges, retaining the original vertex addresses for pick(). */
export class InscriptionRange{
  private label:number
  private body:number
  readonly count:number
  readonly bytes:number
  active=false
  constructor(private geometry:T.BufferGeometry,private total:number,first:number,count:number){
    if(geometry.index||geometry.getAttribute('position').count!==3*total)throw Error('Stale inscription geometry')
    this.count=count
    this.label=first
    this.body=first===0?count:0
    let bytes=0
    if(first>0&&first+count<total){
      const type=total*3<65535?Uint16Array:Uint32Array
      const index=new type(total*3)
      let k=0
      for(let j=0;j<3*first;j++)index[k++]=j
      for(let j=3*(first+count);j<index.length;j++)index[k++]=j
      for(let j=3*first;j<3*(first+count);j++)index[k++]=j
      geometry.setIndex(new T.BufferAttribute(index,1))
      geometry.userData.sourceCorners=true
      this.label=total-count
      bytes=index.byteLength
    }
    this.bytes=bytes
  }
  reserve(on:boolean){
    this.active=on
    if(on)this.geometry.setDrawRange(3*this.label,3*this.count)
    else this.geometry.setDrawRange(3*this.body,3*(this.total-this.count))
  }
  includeBody(){
    if(this.active)this.geometry.setDrawRange(0,3*this.total)
  }
}
