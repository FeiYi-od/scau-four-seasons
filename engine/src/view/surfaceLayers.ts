// SPDX-License-Identifier: MIT
// Author-confirmed substrates in layered facades. The byte codes below
// 256 belong to panes, the next two 14-bit bands hold lathe normals.
export const backingCorner=0xff00
type Layer={id:string;source:string;clearanceMm:number;pages:Record<string,number[][]>}
export type SurfaceLayerPlan={geometry:string;backings:Layer[]}
type Span={faces:number;begin:number;end:number;corner:number}

export class SurfaceLayers{
  private pages=new Map<string,Map<number,Span[]>>()
  constructor(sha:string,plan:SurfaceLayerPlan){
    if(plan.geometry!==sha)return
    for(const group of plan.backings){
      if(!group.id||!group.source)throw Error('Missing surface layer provenance')
      const {clearanceMm}=group
      if(!Number.isSafeInteger(clearanceMm)||clearanceMm<1||clearanceMm>255)
        throw Error('Invalid backing clearance')
      for(const [key,ranges] of Object.entries(group.pages)){
        if(!this.pages.has(key))this.pages.set(key,new Map())
        const page=this.pages.get(key)!
        for(const row of ranges){
          const [chunk,faces,first,count]=row
          if(row.length!==4||!row.every(Number.isSafeInteger)||chunk<0||first<0||
             count<=0||first+count>faces)throw Error('Invalid backing span')
          if(!page.has(chunk))page.set(chunk,[])
          const parts=page.get(chunk)!
          const begin=first*3,end=begin+count*3
          if(parts.some(s=>s.faces!==faces||s.begin<end&&s.end>begin))
            throw Error('Overlapping or stale backing layer')
          parts.push({faces,begin,end,corner:backingCorner+clearanceMm})
        }
      }
    }
  }
  encode(key:string,chunk:number,total:number,ink:Uint8Array,panes?:Uint8Array){
    const spans=this.pages.get(key)?.get(chunk)
    if(!spans)return
    const packed=new Uint16Array(ink.length/4)
    if(panes)packed.set(panes)
    for(const span of spans){
      if(total!==span.faces||packed.length<3*total)throw Error('Stale backing span')
      for(let j=span.begin;j<span.end;j++){
        if(packed[j]||ink[4*j+3]!==0)throw Error('Invalid backing material')
        packed[j]=span.corner
      }
    }
    return packed
  }
}
