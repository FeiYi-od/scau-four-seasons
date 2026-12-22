// SPDX-License-Identifier: MIT
import {pathStone,roadCoats} from '../content/landscape'
import type {Fragment} from './pageGeometry'

// Optional, offline-verified accessory projection. No coordinates, colours
// or surface heuristics are needed in the renderer. Source page addresses
// stay stable even if two sides of the same stripe load independently.
export type RoadProjection={geometry:string;chunks:Frame[]}
// A panel stores the authored face, its nine quantised coordinates, one
// RGBA swatch, then an odd number of replacement triangles. Extra pairs
// inherit their parent's entity, material and visibility mask.
type Frame={page:string;chunk:number;frame:number[];covers:number[][];marks:number[][];ties?:number[][];panels?:number[][];paving?:number[];coats?:number[][]}
type Page={pieces:Map<number,Frame>;extra:number}

export class RoadOverlay{
  private pages=new Map<string,Page>()
  constructor(geometry:string,projection:RoadProjection){
    if(geometry!==projection.geometry)return
    for(const record of projection.chunks){
      const {page,chunk,frame,covers,marks}=record
      let p=this.pages.get(page)
      if(!p)this.pages.set(page,p={pieces:new Map(),extra:0})
      if(p.pieces.has(chunk)||frame.length!==5)throw Error('Invalid road overlay frame')
      p.pieces.set(chunk,record)
      // A seam is compiled on the source vertices, before subdivision.
      // Each axis has one owner. Don't mask an unrelated parcel update.
      let previous=-1
      for(const tie of record.ties??[]){
        const [i,old,next]=tie
        if(tie.length!==3||!tie.every(Number.isSafeInteger)||i<=previous||i>=frame[0]*9||
           old===next||[old,next].some(v=>v< -32768||v>32767))throw Error('Invalid road seam')
        previous=i
      }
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
      const coats=new Map(record.coats?.map(r=>[r[0],r]))
      if(coats.size!==(record.coats?.length??0))throw Error('Repeated surface cut')
      const paving=new Set(record.paving)
      if(paving.size!==(record.paving?.length??0))throw Error('Repeated paving')
      for(const row of record.panels??[]){
        check(row[0])
        if(row.length<23||row.length>23+18*48||(row.length-23)%18!==0||
          !row.slice(1).every((v,i)=>Number.isSafeInteger(v)&&
            (i>=9&&i<13?v>=0&&v<=255:v>=-32768&&v<=32767)))
          throw Error('Invalid road subdivision')
        p.extra+=(row.length-23)/9
        const coat=coats.get(row[0])
        if(coat){
          if(paving.has(row[0])||![0,4,5].includes(row[13])||coat.length!==1+(row.length-14)/9||
             !coat.slice(1).every(i=>Number.isSafeInteger(i)&&i>=0&&i<roadCoats.length))
            throw Error('Invalid road surface assignments')
          coats.delete(row[0])
        }
        if(paving.delete(row[0])&&row[13]!==5)throw Error('Expected the retired road surface')
      }
      if(paving.size||coats.size)throw Error('Unverified paving')
    }
  }
  // Keep existing faces, draw calls and picks. Every original corner of a
  // split grass fan must move before drape() creates the child triangles.
  stitch(page:string,chunk:number,fragment:Fragment,p:Int16Array){
    const f=this.pages.get(page)?.pieces.get(chunk)
    if(!f?.ties?.length)return
    if(fragment[5]!==0||f.frame.some((v,i)=>fragment[i]!==v)||p.length!==f.frame[0]*9||
       f.ties.some(([i,old])=>p[i]!==old))throw Error('Stale road seam')
    for(const [i,,next] of f.ties)p[i]=next
  }
  reserve(page:string){return this.pages.get(page)?.extra??0}

  fit(page:string,chunk:number,fragment:Fragment,p:Int16Array,ink:Uint8Array,parents?:Uint32Array){
    const f=this.pages.get(page)?.pieces.get(chunk)
    if(!f)return
    if(fragment[5]!==0||f.frame.some((v,i)=>fragment[i]!==v)||
       p.length!==9*(fragment[0]+2*(parents?.length??0))||ink.length*3!==p.length*4)
      throw Error('Stale road overlay projection')
    const panels=f.panels??[]
    if(panels.length){
      const used=new Set(parents)
      for(const row of panels){
        const face=row[0]
        if(used.has(face))throw Error('Road already subdivided')
        for(let i=0;i<9;i++)if(p[face*9+i]!==row[1+i])throw Error('Stale road vertex')
        for(let i=0;i<12;i++)if(ink[face*12+i]!==row[10+i%4])throw Error('Stale road surface')
      }
    }
    // The old centre image becomes the pedestrian landing. Validate all
    // original vertices and paint above before changing a single swatch.
    for(const face of f.paving??[])for(let i=face*12;i<face*12+12;i+=4)
      ink.set(pathStone,i)
    for(const [first,n,dy] of f.covers)
      for(let j=first*9+1;j<(first+n)*9;j+=3)p[j]+=dy

    // A long triangle is sampled across both sides in integer local space.
    // Adjacent strips share the exact diagonal, including midpoint ties.
    const extra=f.marks.reduce((n,item)=>n+item.length-5,0)+panels.reduce((n,r)=>n+(r.length-23)/9,0)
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
    const coats=f.coats&&new Map(f.coats.map(r=>[r[0],r]))
    for(const row of panels){
      const face=row[0],index=12*face,begin=end
      const coat=coats?.get(face)
      for(let i=0;i<9;i++)position[9*face+i]=row[14+i]
      for(let i=23;i<row.length;i+=18){
        for(let j=0;j<18;j++)position[end+j]=row[i+j]
        const at=end/9*12
        paint.set(ink.subarray(index,index+12),at)
        paint.set(ink.subarray(index,index+12),at+12)
        source![k++]=face
        end+=18
      }
      if(coat){
        // Set ink only after all children have inherited the original swatch.
        for(let i=1;i<coat.length;i++){
          const shade=roadCoats[coat[i]]
          if(!shade)continue
          const offset=i===1?index:begin/9*12+(i-2)*12
          for(let j=0;j<3;j++)paint.set(shade,offset+4*j)
        }
      }
    }
    return {position,ink:paint,extra,parents:source}
  }
}
