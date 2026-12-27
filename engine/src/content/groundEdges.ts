// SPDX-License-Identifier: MIT
import type {Page} from './surface'
import type {FoldedPaving} from './foldedPaving'
import {GroundRims,type RimBlock,type RimCourse} from './groundRims'

// Both command lists address corners in the existing render batch. Start
// at -1 and accumulate positive ordinal differences. All elevations are
// relative to the source vertex, in its own signed WSP quantum.
export type EdgeBlock=[page:string,chunk:number,fragment:number,original:number,before:number,
  stamp:number,shifts:number[],sides:number[]]

// Sparse world bounds in millimetres, rounded outwards by the seam bake.
export type RimBounds=[page:string,x0:number,y0:number,z0:number,x1:number,y1:number,z1:number]
export type EdgeTable=EdgeBlock[]|{schema:1;blocks:number;bytes:number;rims?:RimBlock[];rimCourses?:RimCourse[];rimBounds?:RimBounds[];folded?:FoldedPaving}

export function edgeBytes(plan?:EdgeTable){
  if(plan===undefined||Array.isArray(plan))return 0
  if(!plan||plan.schema!==1||!Number.isSafeInteger(plan.blocks)||plan.blocks<1||plan.blocks>16000||
    !Number.isSafeInteger(plan.bytes)||plan.bytes<plan.blocks*10+9||plan.bytes>4*1048576)
    throw Error('Invalid ground-edge payload')
  return plan.bytes
}

function validBlock(size:number,k:number,first:number,n:number,before:number){
  return k>=0&&k<size&&first>=0&&n>0&&first+n<=size&&before>=n&&before<=size*12+128
}

// A single tail after the surveyed runs, signed by the same layer. The page
// groups have strictly increasing chunk and face offsets. As each integer
// is read check its range once, then expose the same verified source rows.
function unpack(plan:Exclude<EdgeTable,EdgeBlock[]>,data:Uint8Array,counts:Map<string,number>,
    pages:Map<string,Map<number,EdgeBlock>>,totals:Map<string,number>){
  const raw=new DataView(data.buffer,data.byteOffset,data.length)
  const rows:EdgeBlock[]=[]
  let at=plan.blocks*4,commands=0
  const read=()=>{
    const a=data[at++]
    if(a<128)return a
    let v=a&127
    for(let shift=7;shift<=21&&at<data.length;shift+=7){
      const b=data[at++]
      if(!b)break
      v|=(b&127)<<shift
      if(b<128)return v
    }
    throw Error('Invalid ground-edge integer')
  }
  const signed=()=>{
    const v=read()
    if(v>960)throw Error('Invalid ground-edge height')
    return (v>>>1)^-(v&1)
  }
  while(rows.length<plan.blocks){
    if(at+8>data.length)throw Error('Missing ground-edge page')
    const page=raw.getUint32(at).toString(16).padStart(8,'0')+raw.getUint32(at+4).toString(16).padStart(8,'0')
    at+=8
    const count=read(),size=counts.get(page)
    if(!size||!count||rows.length+count>plan.blocks||pages.has(page))throw Error('Invalid ground-edge group')
    const group=new Map<number,EdgeBlock>()
    pages.set(page,group)
    let start=0,first=0,extra=0
    for(let j=0;j<count;j++){
      const k=start+read(),face=first+read(),n=read(),before=n+read(),m=read(),r=read()
      if(!validBlock(size,k,face,n,before)||!m&&!r||(commands+=m+r)>300000)
        throw Error('Invalid ground-edge range')
      const stamp=raw.getUint32(rows.length*4,true)
      const row:EdgeBlock=[page,k,face,n,before,stamp,new Array(m*2),new Array(r*3)]
      rows.push(row)
      group.set(k,row)
      start=k+1;first=face+n;extra+=2*r
    }
    totals.set(page,extra)
  }
  for(const row of rows){
    const shifts=row[6]
    let corner=-1
    for(let i=0;i<shifts.length;i+=2){
      const code=read(),tag=code%3
      const step=Math.floor(code/3)+1,dy=tag===0?1:tag===1?-1:signed()
      if((corner+=step)>=row[4]*3||tag===2&&Math.abs(dy)<2)throw Error('Invalid ground-edge shift')
      shifts[i]=step;shifts[i+1]=dy
    }
  }
  for(const row of rows){
    const sides=row[7]
    let corner=-1
    for(let i=0;i<sides.length;i+=3){
      const step=read(),a=signed(),b=signed()
      if(!step||(corner+=step)>=row[4]*3||!a&&!b)throw Error('Invalid ground-edge side')
      sides[i]=step;sides[i+1]=a;sides[i+2]=b
    }
  }
  if(at!==data.length)throw Error('Trailing ground-edge data')
}

export class GroundEdges {
  readonly rims?:GroundRims
  readonly rimBounds?:ReadonlyMap<string,RimBounds>
  private readonly pages=new Map<string,Map<number,EdgeBlock>>()
  private readonly totals=new Map<string,number>()
  constructor(plan:EdgeTable,pages?:Page[],data?:Uint8Array){
    if(!plan||!pages||edgeBytes(plan)!==(data?.length??0)||Array.isArray(plan)&&plan.length>16000)
      throw Error('Invalid ground-edge table')
    const counts=new Map(pages.filter(p=>p[0]===0||p[0]===1).map(p=>[p[11],p[3]]))
    if(!Array.isArray(plan)){
      unpack(plan,data!,counts,this.pages,this.totals)
      if(plan.rims!==undefined)this.rims=new GroundRims(plan.rims,pages,plan.rimCourses)
      else if(plan.rimCourses!==undefined)throw Error('Missing ground openings')
      if(plan.rimBounds!==undefined)this.rimBounds=this.bounds(plan.rimBounds,pages,plan.rims)
      return
    }
    let commands=0
    for(const row of plan){
      if(!Array.isArray(row)||row.length!==8)throw Error('Invalid ground-edge block')
      const [key,k,first,n,before,stamp,shifts,sides]=row
      const count=counts.get(key)
      if(!count||![k,first,n,before,stamp].every(Number.isSafeInteger)||
          !validBlock(count,k,first,n,before)||stamp<0||stamp>0xffffffff||
          !Array.isArray(shifts)||!Array.isArray(sides)||!shifts.length&&!sides.length||
          (commands+=shifts.length/2+sides.length/3)>300000)
        throw Error('Invalid ground-edge range')
      for(const list of [shifts,sides]){
        const stride=list===shifts?2:3
        let corner=-1
        for(let i=0;i<list.length;i+=stride){
          const step=list[i],a=list[i+1],b=stride===3?list[i+2]:0
          if(!Number.isSafeInteger(step)||step<1||(corner+=step)>=before*3||!Number.isSafeInteger(a)||
            !Number.isSafeInteger(b)||!a&&!b||Math.max(Math.abs(a),Math.abs(b))>480)
            throw Error('Invalid ground-edge command')
        }
      }
      if(!this.pages.has(key))this.pages.set(key,new Map())
      const blocks=this.pages.get(key)!
      if(blocks.has(k))throw Error('Duplicate ground-edge block')
      blocks.set(k,row)
      this.totals.set(key,this.reserve(key)+2*sides.length/3)
    }
  }
  private bounds(rows:RimBounds[],pages:Page[],rims?:RimBlock[]){
    if(!rims||!Array.isArray(rows)||rows.length>rims.length)throw Error('Invalid rim bounds')
    const source=new Map(pages.map(p=>[p[11],p])),out=new Map<string,RimBounds>()
    const span=new Map<string,number>()
    for(const [page,,,,,unit]of rims)span.set(page,Math.max(span.get(page)??0,Math.ceil(32768*unit/1000)))
    for(const row of rows){
      if(!Array.isArray(row)||row.length!==7||!row.slice(1).every(Number.isSafeInteger))
        throw Error('Invalid rim bounds')
      const [key,...box]=row,p=source.get(key),reach=span.get(key)
      if(!p||!reach||out.has(key))throw Error('Unknown or duplicate rim bounds')
      let outside=false
      const base=[p[4],p[5],p[6],p[7],p[8],p[9]]
      for(let i=0;i<3;i++){
        const lo=1000*base[i],hi=1000*base[3+i]
        if(box[i]>box[3+i]||box[i]<lo-reach||box[3+i]>hi+reach)throw Error('Rim bounds exceed page frame')
        if(box[i]<lo||box[3+i]>hi)outside=true
      }
      if(!outside)throw Error('Redundant rim bounds')
      out.set(key,row)
    }
    return out
  }
  batches(page:string){return this.pages.get(page)?.values()}
  get(page:string,chunk:number){return this.pages.get(page)?.get(chunk)}
  reserve(page:string){return (this.totals.get(page)??0)+(this.rims?.reserve(page)??0)}
}
