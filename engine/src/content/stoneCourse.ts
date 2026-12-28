// SPDX-License-Identifier: MIT
import type {ContactPage,SurfaceData} from './surface'

export type Course={kind:string;source:string;wall:string;count:number;stamp:number}
export type Lay={
  batch:number;stamp:number
  spans:[start:number,count:number,active:0|1][]
  moves:[x:number,z:number,dx:number,dy:number][]
}

const isStamp=(n:number)=>Number.isInteger(n)&&n>=0&&n<=0xffffffff
const cell=(x:number,z:number)=>65536*x+z
const check=(h:number,v:number)=>(Math.imul(31,h)+v)>>>0

/** Keep the archived contact tape available for exact restore and inspection.
 * A wall page can leave physics only after every cm corner of this batch
 * and the replacement support have been identified. Never match by area. */
export function retireSides(s:SurfaceData,bindings:Course[],sites:ReadonlyMap<string,{count:number}>,out:Map<string,ContactPage>){
  if(!Array.isArray(bindings)||!bindings.length||bindings.length>64)throw Error('Invalid stone courses')
  const pages=new Map<string,ContactPage>()
  for(const rows of s.pages.values())for(const row of rows){
    if(row.layer||row.support||row.kind!=='wall-life')continue
    if(pages.has(row.key)&&pages.get(row.key)!==row)throw Error('Ambiguous stone wall')
    pages.set(row.key,row)
  }
  const retired=new Map<string,ContactPage>()
  for(const {wall,kind,source,count,stamp} of bindings){
    const page=pages.get(wall)
    if(!page||retired.has(wall)||!sites.has(kind)||sites.get(kind)!.count<count||
       !Number.isInteger(count)||count<=0||count!==page.length||count%2||!isStamp(stamp)||
       !/^src\/campus\/[a-z0-9_]+\.py#[a-z0-9_]+$/.test(source))
      throw Error('Invalid stone contact '+wall)
    const old=s.triangles(page)
    let value=0
    for(const v of old)value=check(value,Math.round(v*100))
    if(old.length!==9*count||value!==stamp)throw Error('Stale course side '+wall)
    retired.set(wall,page)
  }
  archiveSides(s,retired,out)
}

export function archiveSides(s:SurfaceData,retired:Map<string,ContactPage>,out:Map<string,ContactPage>){
  for(const [key,rows] of s.pages){
    if(!rows.some(r=>retired.has(r.key)))continue
    const keep=rows.filter(r=>!retired.has(r.key))
    if(keep.length)s.pages.set(key,keep)
    else s.pages.delete(key)
  }
  for(const [id,row] of retired)out.set(id,row)
}

export function validateLay(plan:Lay,size:number,courses:Course[]){
  if(!plan||!Number.isSafeInteger(plan.batch)||!courses[plan.batch]||!isStamp(plan.stamp)||
     !Array.isArray(plan.spans)||!plan.spans.length||plan.spans.length>size||
     !Array.isArray(plan.moves)||!plan.moves.length||plan.moves.length>3*size)
    throw Error('Invalid stone layout')
  let end=0
  for(const row of plan.spans){
    if(!Array.isArray(row)||row.length!==3||!row.every(Number.isSafeInteger)||
        row[0]<end||row[1]<1||row[0]+row[1]>size||(row[2]!==0&&row[2]!==1))
      throw Error('Invalid stone span')
    end=row[0]+row[1]
  }
  let prev=-Infinity
  for(const row of plan.moves){
    if(!Array.isArray(row)||row.length!==4||!row.every(v=>Number.isInteger(v)&&Math.abs(v)<=32767)||
       Math.abs(row[2])>1250||Math.abs(row[3])>660||cell(row[0],row[1])<=prev)
      throw Error('Invalid stone move')
    prev=cell(row[0],row[1])
  }
}

// The indexed corners are shared by the browser, the authoring API and the
// offline aerial compiler. Reuse one record for both ends of a vertical edge.
export function layCourse(plan:Lay,q:number,p:Int16Array,ink:Uint8Array,out:Int16Array){
  const overlaps=(src:Int16Array|Uint8Array)=>src.buffer===out.buffer&&src.byteOffset<out.byteOffset+out.byteLength&&
    out.byteOffset<src.byteOffset+src.byteLength
  if(q!==.0005||p.length%9||ink.length!==p.length/9*12||overlaps(p)||overlaps(ink)||out.length<p.length)
    throw Error('Invalid stone frame')
  const bank=new Map(plan.moves.map(r=>[cell(r[0],r[1]),r]))
  let stamp=0
  for(const [first,n,active] of plan.spans)for(let i=first;i<first+n;i++){
    const a=9*i
    stamp=check(stamp,i)
    // The capture records a single flat pigment. Require that all three
    // WSP corners still use it, including faces the assembly will retire.
    for(let j=0;j<4;j++){
      const k=12*i+j
      if(k+8>=ink.length||ink[k+4]!==ink[k]||ink[k+8]!==ink[k])throw Error('Stale stone course')
      stamp=check(stamp,ink[k])
    }
    for(let j=0;j<9;j++)stamp=check(stamp,p[a+j])
    if(!active){
      // Preserve face-to-host ordinals, just as for retired buildings.
      out.copyWithin(a+3,a,a+3)
      out.copyWithin(a+6,a,a+3)
      continue
    }
    for(let j=a;j<a+9;j+=3){
      const row=bank.get(cell(p[j],p[j+2]))
      if(!row)throw Error('Stale paving corner')
      const x=p[j]+row[2],y=p[j+1]+row[3]
      if(Math.max(Math.abs(x),Math.abs(y))>32767)throw Error('Pavement outside frame')
      out[j]=x;out[j+1]=y
    }
  }
  if(stamp!==plan.stamp)throw Error('Stale stone course')
}
