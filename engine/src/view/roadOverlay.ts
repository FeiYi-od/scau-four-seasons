// SPDX-License-Identifier: MIT
import type {Fragment} from './pageGeometry'

// Optional, offline-verified accessory projection. No coordinates, colours
// or surface heuristics are needed in the renderer. Source page addresses
// stay stable even if two sides of the same stripe load independently.
type Frame={page:string;chunk:number;frame:number[];covers:number[][];marks:number[][]}
type Page={pieces:Map<number,Frame>;extra:number}

export class RoadOverlay{
  private pages=new Map<string,Page>()
  constructor(geometry:string,projection:{geometry:string;chunks:Frame[]}){
    if(geometry!==projection.geometry)return
    for(const record of projection.chunks){
      const {page,chunk,frame,covers,marks}=record
      let p=this.pages.get(page)
      if(!p)this.pages.set(page,p={pieces:new Map(),extra:0})
      if(p.pieces.has(chunk)||frame.length!==5)throw Error('Invalid road overlay frame')
      p.pieces.set(chunk,record)
      const assigned=new Set<number>()
      const check=(index:number)=>{
        if(!Number.isSafeInteger(index)||index<0||index>=frame[0]||assigned.has(index))
          throw Error('Overlapping or invalid road overlay face')
        assigned.add(index)
      }
      for(const [first,n,dy] of covers){
        if(!Number.isSafeInteger(n)||n<1||!Number.isSafeInteger(dy))throw Error('Invalid cover span')
        for(let i=first;i<first+n;i++)check(i)
      }
      for(const [face,apex,...ys] of marks){
        check(face)
        if(![0,1,2].includes(apex)||ys.length<3||ys.length%2!==1||ys.length>65||
          ys.some(y=>!Number.isSafeInteger(y)||Math.abs(y)>32767))throw Error('Invalid marking stations')
        p.extra+=ys.length-3
      }
    }
  }
  reserve(page:string){return this.pages.get(page)?.extra??0}

  fit(page:string,chunk:number,fragment:Fragment,p:Int16Array,ink:Uint8Array,parents?:Uint32Array){
    const f=this.pages.get(page)?.pieces.get(chunk)
    if(!f)return
    if(fragment[5]!==0||f.frame.some((v,i)=>fragment[i]!==v)||
       p.length!==9*(fragment[0]+2*(parents?.length??0))||ink.length*3!==p.length*4)
      throw Error('Stale road overlay projection')
    for(const [first,n,dy] of f.covers)
      for(let j=first*9+1;j<(first+n)*9;j+=3)p[j]+=dy

    // A long triangle is sampled across both sides in integer local space.
    // Adjacent strips share the exact diagonal, including midpoint ties.
    const extra=f.marks.reduce((n,item)=>n+item.length-5,0)
    const position=extra?new Int16Array(p.length+extra*9):p
    const paint=extra?new Uint8Array(ink.length+extra*12):ink
    const source=extra?new Uint32Array((parents?.length??0)+extra/2):parents
    let end=p.length,k=parents?.length??0
    if(extra){
      position.set(p);paint.set(ink)
      if(parents)source!.set(parents)
    }
    for(const [face,apex,...ys] of f.marks){
      const a=9*face,b=a+apex*3,c=a+((apex+1)%3)*3,d=a+((apex+2)%3)*3
      if(ys.length===3){
        for(let i=0;i<3;i++)position[a+3*i+1]=ys[i]
        continue
      }
      const n=(ys.length-1)/2
      const point=(id:number,i:number,h:number)=>[
        Math.round((p[b]*(n-i)+p[id]*i)/n),h,Math.round((p[b+2]*(n-i)+p[id+2]*i)/n)]
      let left=[p[b],ys[0],p[b+2]],right=left
      for(let i=1;i<=n;i++){
        const l=point(c,i,ys[2*i-1]),r=point(d,i,ys[2*i])
        // Keep the first triangle in place. Additional pairs follow the
        // existing pick.ts convention and inherit the original face ID.
        if(i===1)position.set([...left,...l,...r],a)
        else{
          position.set([...left,...l,...r,...left,...r,...right],end)
          const j=end/9*12,src=face*12
          paint.set(ink.subarray(src,src+12),j)
          paint.set(ink.subarray(src,src+12),j+12)
          source![k++]=face
          end+=18
        }
        left=l;right=r
      }
    }
    return {position,ink:paint,extra,parents:source}
  }
}
