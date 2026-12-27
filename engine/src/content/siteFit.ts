// SPDX-License-Identifier: MIT
import {covers} from './landscape'
// Optional outputs of the site compiler. One survey is shared by hidden
// physics tiles, terrain queries and rendered pages. No proximity triggers.
import type {XZ,Way} from './roads'
import type {Page,SurfaceData,ContactPage,FileRef} from './surface'
type Change=[offset:number,before:number,after:number]
type Span=[firstFace:number,count:number]
type Block={page:string;chunk:number;fragment:number;faces:number;move?:Change[];omit?:Span[];finish?:[number,number,number][]}
type Retraction=[x:number,z:number,baseX:number,baseZ:number,newX:number,newZ:number]
type Contact={page:string;faces:number;retract?:Retraction[];move?:Change[];omit?:Span[];divide?:[number,number[],number[]][]}
type PaintPlan={size:number;axes:number[][];rect:number[];volume:number[]}
type Transplant=[index:number,x:number,y:number,z:number,targetX:number,targetY:number,targetZ:number]
type GallerySource={page:string;source:string;floor:[number,number][];lip:[number,number][]}
export type Apron={gallery?:GallerySource;transplants?:Transplant[];id:string;name:string;source:string;hosts:string[];origin:[number,number,number];faces:number;clumps:number;contacts:number}
export function paintBytes(fit:SiteFitSpec){
  if(fit.aprons&&(!fit.paint||!Array.isArray(fit.aprons)||fit.aprons.length>128))throw Error('Invalid site additions')
  const palette=fit.paint?4*fit.paint.size**2:0
  return (fit.aprons??[]).reduce((n,r)=>n+22*r.faces+10*r.clumps,palette)
}
export type SiteFitSpec={
  lanes?:{id:string;before:XZ[];after:XZ[]}[];costs?:Change[]
  schema:1;roadbed:string;paint?:PaintPlan;aprons?:Apron[];grid:Change[];roots:Change[];display:Block[];contact:Contact[]
}

function guard(value:unknown):asserts value{
  if(!value)throw Error('Stale or conflicting site boundary')
}
const integer=Number.isSafeInteger
// A single open-ended rectangular wall can be shortened along its two
// long edges. Tie all incident triangles to the exact old columns in cm.
// A changed page, taper, reversal, extension or unrelated wall is rejected.
function shorten(p:Float32Array,lines:Retraction[]){
  guard(p.length===10*9&&Array.isArray(lines)&&lines.length===2)
  const columns=new Set<string>(),y=new Set<number>(),q=p.slice()
  for(let i=0;i<p.length;i+=3){
    columns.add(Math.round(p[i]*100)+','+Math.round(p[i+2]*100))
    y.add(Math.round(p[i+1]*100))
  }
  guard(columns.size===4&&y.size===2)
  for(const row of lines){
    guard(Array.isArray(row)&&row.length===6&&row.every(integer))
    const [x,z,a,b,u,v]=row,n=Math.hypot(x-a,z-b)
    guard(columns.delete(x+','+z)&&columns.delete(a+','+b)&&n>2&&
      Math.abs((x-a)*(v-b)-(z-b)*(u-a))<=n&&
      (u-a)*(x-a)+(v-b)*(z-b)>0&&Math.hypot(u-a,v-b)<n)
    for(let i=0;i<p.length;i+=3)if(Math.round(p[i]*100)===x&&Math.round(p[i+2]*100)===z){
      q[i]=u*.01;q[i+2]=v*.01
    }
  }
  const [left,right]=lines
  for(const k of [0,1])guard(Math.abs((left[k]-left[k+4])-(right[k]-right[k+4]))<=1&&
    Math.abs((left[k]-left[k+2])-(right[k]-right[k+2]))<=1)
  return q
}

function changes(rows:Change[],count:number,get?:(i:number)=>number){
  guard(Array.isArray(rows)&&rows.length<=count)
  let prev=-1
  for(const r of rows){
    guard(Array.isArray(r)&&r.length===3&&r.every(integer))
    const [i,from,to]=r
    guard(i>prev&&i<count&&from!==to&&Math.abs(to)<=32767&&Math.abs(from)<=32768&&(!get||get(i)===from))
    prev=i
  }
}
function validateRanges(list:(Span|[number,number,number])[],faces:number,style=false){
  guard(Array.isArray(list)&&list.length<=faces)
  let end=0
  for(const r of list){
    guard(Array.isArray(r)&&r.length===(style?3:2)&&r.every(integer)&&r[0]>=end&&r[1]>0&&r[0]+r[1]<=faces)
    if(style)guard(r[2]!>=80&&r[2]!<=87||r[2]!>=96&&r[2]!<=99||r[2]!>100&&r[2]!<=163)
    end=r[0]+r[1]
  }
}

export class SiteFit{
  private readonly pages=new Map<string,Map<number,Block>>()
  private readonly contact=new Map<string,Float32Array>()
  readonly frontages:{spec:Apron;data:Uint8Array}[]=[]
  readonly palette?:PaintPlan&{data:Uint8Array}
  constructor(readonly spec:SiteFitSpec,pages:Page[],roadbed:string|undefined,readonly file:FileRef,readonly payload?:Uint8Array){
    guard(spec?.schema===1&&roadbed&&spec.roadbed===roadbed&&Array.isArray(spec.display)&&spec.display.length<=8192&&
      Array.isArray(spec.contact)&&spec.contact.length<=1024)
    if(spec.paint){
      const bytes=payload
      const {size,axes,rect,volume}=spec.paint
      guard([256,384,512].includes(size)&&bytes?.length===paintBytes(spec)&&Array.isArray(axes)&&axes.length===3&&
        axes.every(a=>Array.isArray(a)&&a.length===4&&a.every(Number.isFinite)&&Math.hypot(a[2],a[3])>.2&&Math.hypot(a[2],a[3])<3)&&
        Array.isArray(rect)&&rect.length===4&&rect.every(Number.isFinite)&&rect[2]>0&&rect[3]>0&&
        Array.isArray(volume)&&volume.length===3&&volume.every(Number.isFinite)&&volume[0]<volume[1]&&volume[2]>0)
      let at=size*size*4
      this.palette={size,axes,rect,volume,data:bytes!.subarray(0,at)}
      const used=new Set<string>()
      for(const a of spec.aprons??[]){
        guard(a&&/^[a-z0-9]{1,30}$/.test(a.id)&&!used.has(a.id)&&typeof a.name==='string'&&typeof a.source==='string'&&
          Array.isArray(a.origin)&&a.origin.length===3&&a.origin.every(x=>Number.isFinite(x)&&Math.abs(x)<1e5)&&
          Array.isArray(a.hosts)&&a.hosts.length>0&&a.hosts.length<16&&a.hosts.every(s=>typeof s==='string'&&s.length<160)&&
          [a.faces,a.clumps,a.contacts].every(n=>integer(n)&&n>=0)&&a.faces>0&&a.faces<=65536&&a.clumps<4096&&a.contacts<=a.faces)
        used.add(a.id)
        const end=at+22*a.faces+10*a.clumps
        const data=bytes!.subarray(at,end)
        for(let i=21;i<a.faces*22;i+=22)guard(data[i]>=88&&data[i]<=95)
        for(let i=a.faces*22+6;i<data.length;i+=10)guard(data[i]>0&&data[i+1]<covers.length&&data[i+2]<=2)
        this.frontages.push({spec:a,data});at=end
      }
      guard(at===bytes!.length)
    }else guard(!spec.aprons&&!payload?.length)
    const bounds=new Map(pages.map(p=>[p[11],p[3]]))
    for(const {gallery:g} of spec.aprons??[]){
      if(!g)continue
      guard(bounds.has(g.page)&&/^[a-f0-9]{64}$/.test(g.source))
      const seen=new Set<string>()
      for(const part of [g.floor,g.lip]){
        guard(Array.isArray(part)&&part.length>0&&part.length<=256)
        for(const row of part){
          guard(Array.isArray(row)&&row.length===2&&row.every(n=>integer(n)&&n>=0&&n<bounds.get(g.page)!))
          const key=row.join('/')
          guard(!seen.has(key))
          seen.add(key)
        }
      }
    }
    for(const b of spec.display){
      const table=this.pages.get(b?.page)??new Map<number,Block>()
      guard(bounds.has(b.page)&&!table.has(b.chunk)&&[b.chunk,b.fragment,b.faces].every(integer)&&
        b.chunk>=0&&b.fragment>=0&&b.faces>0&&b.fragment+b.faces<=bounds.get(b.page)!)
      changes(b.move??[],b.faces*9)
      validateRanges(b.omit??[],b.faces)
      validateRanges(b.finish??[],b.faces,true)
      guard(!b.finish?.length||this.palette)
      table.set(b.chunk,b);this.pages.set(b.page,table)
    }
  }
  mount(s:SurfaceData){
    const {spec}=this
    changes(spec.grid,s.grid.length,i=>s.grid[i])
    changes(spec.roots,s.trees.length/6,i=>Math.round(s.trees[6*i+1]*100))
    for(const [k] of spec.grid)guard(!(s.wet[k>>3]&(1<<(k&7))))
    const base=new Map<string,ContactPage>()
    const need=new Set(spec.contact.map(a=>a?.page))
    for(const list of s.pages.values())for(const row of list)if(need.has(row.key)){
      guard(!row.layer&&['land','floor','retaining','wall-ground','building'].includes(row.kind)&&(!base.has(row.key)||base.get(row.key)===row))
      base.set(row.key,row)
    }
    guard(base.size===spec.contact.length)
    // Validate against already-mounted road and structure ownership. Do not
    // renumber unrelated faces when an edge is split at existing T vertices.
    const edits=new Map<string,Float32Array>()
    for(const r of spec.contact){
      const row=base.get(r.page)!,p=s.triangles(row)
      guard(p.length===9*r.faces&&integer(r.faces))
      if(r.retract!==undefined){
        guard(row.kind==='building'&&!r.move&&!r.divide&&!r.omit&&row.length===r.faces)
        edits.set(r.page,shorten(p,r.retract))
        continue
      }
      if(r.omit){
        guard(row.kind==='building'&&!r.move&&!r.divide&&row.length===r.faces)
        validateRanges(r.omit,r.faces)
        const dropped=r.omit.reduce((n,entry)=>n+entry[1],0)
        guard(dropped>0&&dropped<r.faces)
        const out=new Float32Array(p.length-dropped*9)
        let start=0,at=0
        for(const [first,n]of r.omit){
          out.set(p.subarray(start,9*first),at);at+=9*first-start;start=9*(first+n)
        }
        out.set(p.subarray(start),at);edits.set(r.page,out)
        continue
      }
      guard(row.kind!=='building')
      changes(r.move??[],p.length,i=>Math.round(100*p[i]))
      for(const [i,,to] of r.move??[]){guard(i%3===1&&row.kind!=='floor');p[i]=to*.01}
      let prev=-1,extra=0
      guard(Array.isArray(r.divide??[]))
      for(const [face,source,parts] of r.divide??[]){
        guard(row.kind==='floor'&&integer(face)&&face>prev&&face<r.faces&&source.length===9&&
          source.every((v,k)=>integer(v)&&v===Math.round(100*p[9*face+k]))&&parts.length>=18&&parts.length%9===0&&parts.length<=9*512)
        const lo=[0,1,2].map(i=>Math.min(source[i],source[i+3],source[i+6]))
        const hi=[0,1,2].map(i=>Math.max(source[i],source[i+3],source[i+6]))
        guard(parts.every((v,k)=>integer(v)&&v>=lo[k%3]-1&&v<=hi[k%3]+1))
        prev=face;extra+=parts.length-9
      }
      const q=new Float32Array(p.length+extra)
      q.set(p)
      let at=p.length
      for(const [face,,parts] of r.divide??[]){
        for(let i=0;i<9;i++)q[face*9+i]=parts[i]*.01
        for(let i=9;i<parts.length;i++)q[at++]=parts[i]*.01
      }
      edits.set(r.page,q)
    }
    // Forest cell indices have already been built. A verge may resite an
    // existing trunk within its own cell, without changing owner or species.
    const transplants=new Map<number,Transplant>()
    const owned=new Set([...spec.roots.map(r=>r[0]),...s.layers?.cuts?.sites.flatMap(c=>c.trees?.map(r=>r[0])??[])??[]])
    for(const {spec:{transplants:rows}} of this.frontages){
      if(rows===undefined)continue
      guard(Array.isArray(rows)&&rows.length<=256)
      for(const row of rows){
        guard(Array.isArray(row)&&row.length===7&&row.every(integer))
        const [k,x,y,z,u,h,v]=row
        guard(k>=0&&k*6<s.trees.length&&!owned.has(k)&&!transplants.has(k)&&
          [x,y,z].every((q,j)=>Math.round(s.trees[6*k+j]*100)===q)&&
          Math.hypot(u-x,v-z)<=1600&&Math.abs(h-y)<300&&s.inBounds(u/100,v/100)&&!s.isWet(u/100,v/100)&&
          s.cell(u/100,v/100)===s.cell(s.trees[k*6],s.trees[k*6+2]))
        transplants.set(k,row)
      }
    }
    if(spec.lanes||spec.costs){
      const roads=s.roads
      guard(roads&&Array.isArray(spec.lanes)&&spec.lanes.length>0&&spec.lanes.length<=32&&
        Array.isArray(spec.costs)&&spec.costs.length<=8192)
      const routes=new Map<Way,XZ[]>()
      for(const {id,before,after} of spec.lanes){
        const way=roads.meta.roads.find(r=>r[0]===id)
        guard(way&&!routes.has(way)&&JSON.stringify(way[4])===JSON.stringify(before)&&
          Array.isArray(after)&&after.length>=2&&after.length<=512&&after.every((p,i)=>
            Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)&&roads.cell(p[0],p[1])>=0&&
            (!i||p[0]!==after[i-1][0]||p[1]!==after[i-1][1])))
        routes.set(way,after)
      }
      // Preference only. Preserve permissions and zero-cost barriers.
      changes(spec.costs,roads.cost.length,i=>roads.cost[i])
      for(const [,from,to]of spec.costs)guard((from&63)>0&&(to&63)>0&&(from&~63)===(to&~63))
      for(const [way,path]of routes)way[4]=path
      for(const [i,,to]of spec.costs)roads.cost[i]=to
    }
    for(const [k,,,,x,y,z]of transplants.values())s.trees.set([x/100,y/100,z/100],6*k)
    s.layers?.cuts?.settleRoots(spec.roots)
    for(const [i,,to]of spec.grid)s.grid[i]=to
    for(const [i,,to]of spec.roots)s.trees[6*i+1]=.01*to
    for(const [key,q]of edits)this.contact.set(key,q)
  }
  block(page:string,chunk:number){return this.pages.get(page)?.get(chunk)}
  // A surveyed canopy may have been moved in a previous release. The
  // fallback still needs that edit while the detailed model is streaming.
  // Only a verified withdrawal on THIS decode supersedes its old moves.
  private readonly withdrawn=new WeakMap<Int16Array,{block:Block;offsets:Set<number>}>()
  withdraw(page:string,chunk:number,drop:Span[],p:Int16Array){
    const block=this.block(page,chunk)
    if(!block?.move?.length||!drop.length)return
    let cursor=0,entry=this.withdrawn.get(p)
    for(const [offset,source] of block.move){
      const face=Math.floor(offset/9)
      while(cursor<drop.length&&face>=drop[cursor][0]+drop[cursor][1])cursor++
      if(cursor===drop.length)break
      if(face<drop[cursor][0])continue
      guard(p[offset]===source)
      if(!entry)this.withdrawn.set(p,entry={block,offsets:new Set()})
      guard(block===entry.block&&!entry.offsets.has(offset))
      entry.offsets.add(offset)
    }
  }
  activeSpan([key,first,n]:[string,number,number]):[string,number,number]{
    let before=0
    for(const [i,len]of this.spec.contact.find(r=>r.page===key)?.omit??[]){
      if(first+n<=i)break
      guard(first>=i+len)
      before+=len
    }
    return [key,first-before,n]
  }
  parent(page:string,face:number){
    const r=this.spec.contact.find(c=>c.page===page)
    if(!r?.divide||face<r.faces)return
    let n=r.faces
    for(const [source,,parts]of r.divide){
      n+=parts.length/9-1
      if(face<n)return source
    }
  }
  physical(page:string){return this.contact.get(page)?.slice()}
  render(page:string,chunk:number,start:number,p:Int16Array,ink:Uint8Array){
    const b=this.pages.get(page)?.get(chunk)
    if(!b)return
    guard(b.fragment===start&&p.length===b.faces*9&&ink.length===b.faces*12)
    const retired=this.withdrawn.get(p)
    if(retired){
      guard(retired.block===b)
      for(const offset of retired.offsets){
        const j=offset-offset%9
        for(let k=3;k<9;k++)guard(p[j+k]===p[j+k%3])
      }
      this.withdrawn.delete(p)
    }
    const active=retired?b.move!.filter(([i])=>!retired.offsets.has(i)):b.move??[]
    changes(active,p.length,i=>p[i])
    for(const [first,n,style]of b.finish??[])for(let j=first*12+3;j<(first+n)*12;j+=4){
      guard(!ink[j])
      if(style>100)guard(ink[j-3]===174&&ink[j-2]===170&&ink[j-1]===153)
    }
    for(const [k,,to]of active)p[k]=to
    // Keep the face address of every surviving triangle and all parent
    // offsets. Degenerate at the first vertex, never at the page origin.
    for(const [first,n]of b.omit??[])for(let j=first*9;j<(first+n)*9;j+=9){
      p.copyWithin(j+3,j,j+3);p.copyWithin(j+6,j,j+3)
    }
    for(const [first,n,style]of b.finish??[])for(let j=first*12;j<(first+n)*12;j+=12){
      if(style<100){ink[j+3]=ink[j+7]=ink[j+11]=style;continue}
      // Each original corner gets a two-bit blend weight. WebGL interpolates
      // the three values without a new sampler or a vertex buffer.
      const packed=style-100
      for(let k=0;k<3;k++)ink[j+3+k*4]=100+(packed>>(k*2)&3)
    }
  }
}
