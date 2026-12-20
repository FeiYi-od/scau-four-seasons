// SPDX-License-Identifier: MIT
// Optional source-side alternative to per-vertex grade for the generic
// 'walls' stream. Never apply this on top of a corrected scene or mix the
// resulting facades with an uncorrected structure.
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import type {Vec} from '../../src/content/schema'

type Plot={id:string;key:string;shape:[number,number][][][];base:number;site?:string;patches:string[];hits:{walls?:number}}
type Frame={g:number[];offset:number}
type Run=[frame:number,first:number,count:number,plot:number]
const hash=(data:Buffer)=>createHash('sha256').update(data).digest('hex')
const datum=6.13
const cell=(x:number,z:number)=>Math.floor(x/32)*65536+Math.floor(z/32)
const vertexId=([x,y,z]:Vec)=>[x,y,z].map(v=>Math.round(v*1000)).join('/')
type Edge=[number,number,number,number]
function distance(edges:Edge[],x:number,z:number){
  let d=Infinity
  for(const [a,b,u,v] of edges){
    const t=Math.max(0,Math.min(1,((x-a)*u+(z-b)*v)/(u*u+v*v||1)))
    d=Math.min(d,(x-a-u*t)**2+(z-b-v*t)**2)
  }
  return Math.sqrt(d)
}

function frames(data:Buffer,tag:string,raw:Buffer){
  let offset=0
  const list=(JSON.parse(data.toString())[tag] as number[][]).map(g=>{
    const frame={g,offset}
    offset+=g[0]*14
    return frame
  })
  if(offset!==raw.length)throw Error('rigid-frame-size')
  return list
}

export function sourceVertex(b:Buffer,g:number[],o:number):Vec{
  return [g[2]+b.readInt16LE(o)*g[5],g[4]+b.readInt16LE(o+4)*g[7]-datum,-g[3]-b.readInt16LE(o+2)*g[6]]
}

function triangle(raw:Buffer,{offset,g}:Frame,face:number){
  return [0,14,28].map(i=>sourceVertex(raw,g,offset+42*face+i))
}

function sourceData(capture:string){
  const open=(path:string)=>readFileSync(join(capture,path))
  const raw=open('unassembled/walls.raw'),layout=open('unassembled/groups.json')
  const plots=readFileSync('content/campus/plots.json'),blocks=open('blocks.json')
  const inputs=JSON.parse(open('inputs.json').toString())
  const manifest=JSON.parse(readFileSync('content/campus/upstream.json','utf8'))
  if(inputs.rev!==manifest.rev||Object.keys(manifest.sources).some(k=>inputs.sources[k]!==manifest.sources[k])||
     hash(blocks)!==inputs.sources['src/campus/terrain74/inputs/terrain74/blocks.json'])throw Error('rigid-source-mismatch')
  const origin={revision:inputs.rev as string,tag:'walls',walls:hash(raw),layout:hash(layout),
    plots:hash(plots),blocks:hash(blocks)}
  return {raw,list:frames(layout,'walls',raw),origin,plots:JSON.parse(plots.toString()) as Plot[],
    blocks:JSON.parse(blocks.toString()) as [string|number,string,string,number,number,number][]}
}

/** The original block datum and a complete shell provide independent
 * checks. A nearby name or window colour never selects a height. */
export function rigidTable(capture:string){
  const {raw,list,origin,plots,blocks}=sourceData(capture)
  const bases=new Map(blocks.map(row=>[String(row[0]),row[5]-datum]))
  const grid=new Map<number,number[]>()
  const outlines=plots.map((p,index)=>{
    const edges=p.shape.flat().flatMap(ring=>ring.map(([x,z],i):Edge=>{
      const [a,b]=ring[(i+1)%ring.length]
      return [x,z,a-x,b-z]
    }))
    const xs=edges.map(e=>e[0]),zs=edges.map(e=>e[1])
    for(let i=Math.floor((Math.min(...xs)-3)/32);i<=Math.floor((Math.max(...xs)+3)/32);i++)
      for(let j=Math.floor((Math.min(...zs)-3)/32);j<=Math.floor((Math.max(...zs)+3)/32);j++){
        const k=i*65536+j,ids=grid.get(k)??[]
        ids.push(index);grid.set(k,ids)
      }
    return {edges,perimeter:edges.reduce((n,[,,u,v])=>n+Math.hypot(u,v),0),
      base:bases.get(p.key)??NaN,length:0,caps:[] as number[],cap:NaN}
  })
  const split=readFileSync(join(capture,'split/ground.raw'))
  const layout=readFileSync(join(capture,'split/groups.json'))
  for(const frame of frames(layout,'ground',split)){
    for(let i=0;i<frame.g[0]/3;i++){
      if(split[frame.offset+42*i+9]!==11||frame.g[1])continue
      const p=triangle(split,frame,i)
      const lo=Math.min(...p.map(v=>v[1])),hi=Math.max(...p.map(v=>v[1]))
      const [x,,z]=p[0]
      const ids=grid.get(cell(x,z))?.filter(id=>{
        const {edges,base}=outlines[id],depth=base-lo
        return hi-base>3&&Math.min(Math.abs(depth-2),Math.abs(depth-3))<.015&&
          p.every(([x,,z])=>distance(edges,x,z)<.13)
      })
      if(ids?.length!==1)continue
      const lot=outlines[ids[0]]
      lot.length+=Math.max(...p.map(([u,,v])=>Math.hypot(u-x,v-z)))/2
      lot.caps.push(hi)
    }
  }
  const eligible=new Set<number>()
  for(const [id,lot] of outlines.entries()){
    const p=plots[id]
    if(!p.site&&!p.patches.length&&p.hits.walls&&lot.length>.95*lot.perimeter&&lot.length<1.05*lot.perimeter){
      lot.cap=lot.caps.sort((a,b)=>a-b)[Math.floor(lot.caps.length/2)]
      eligible.add(id)
    }
  }

  // Ownership in the original quantised space. Adjacent culling frames
  // can contain the same corner. A conflict blocks the entire affected
  // plot, preventing a local fix from tearing its neighbours apart.
  const owners=new Map<string,number>(),blocked=new Set<number>()
  const runs:Run[]=[]
  for(const [frame,info] of list.entries()){
    if(info.g[1])continue
    for(let i=0;i<info.g[0]/3;i++){
      const p=triangle(raw,info,i)
      const lo=Math.min(...p.map(v=>v[1])),hi=Math.max(...p.map(v=>v[1]))
      const ids=grid.get(cell(p[0][0],p[0][2]))?.filter(id=>{
        const lot=outlines[id]
        return eligible.has(id)&&lo>lot.base-.72&&hi<lot.cap+5&&
          p.every(([x,,z])=>distance(lot.edges,x,z)<2.2)
      })
      const owner=ids?.length===1?ids[0]:-1
      for(const v of p){
        const key=vertexId(v),previous=owners.get(key)
        if(previous!==undefined&&previous!==owner){blocked.add(previous);blocked.add(owner)}
        else owners.set(key,owner)
      }
      if(owner<0)continue
      const last=runs.at(-1)
      if(last&&last[0]===frame&&last[1]+last[2]===i&&last[3]===owner)last[2]++
      else runs.push([frame,i,1,owner])
    }
  }
  const accepted=runs.filter(r=>!blocked.has(r[3]))
  const selected=[...new Set(accepted.map(r=>r[3]))].sort((a,b)=>a-b)
  const anchors=selected.map(id=>({index:id,id:plots[id].id,from:outlines[id].base,to:plots[id].base,
    outlineRatio:outlines[id].length/outlines[id].perimeter}))
  return {schema:1 as const,origin,split:{raw:hash(split),layout:hash(layout)},anchors,
    faces:accepted.reduce((n,r)=>n+r[2],0),eligible:eligible.size,runs:accepted}
}

/** Resolve at original pre-grade face ordinals. All three world corners
 * get one translation. No writes to source bytes, WSP or contact data. */
export function rigidProjection(capture:string,table:ReturnType<typeof rigidTable>){
  const {origin,raw,list,plots,blocks}=sourceData(capture)
  if(table.schema!==1||Object.keys(origin).some(key=>origin[key as keyof typeof origin]!==table.origin[key as keyof typeof origin])||
     table.split.raw!==hash(readFileSync(join(capture,'split/ground.raw')))||
     table.split.layout!==hash(readFileSync(join(capture,'split/groups.json')))||
     table.faces!==table.runs.reduce((n,r)=>n+r[2],0))throw Error('rigid-table-mismatch')
  const bases=new Map(blocks.map(row=>[String(row[0]),row[5]-datum]))
  const anchors=new Map(table.anchors.map(a=>[a.index,a]))
  const byFrame=new Map<number,Run[]>()
  for(const run of table.runs){
    const [frame,first,count,id]=run,lot=plots[id],anchor=anchors.get(id)
    const ranges=byFrame.get(frame)??[],prev=ranges.at(-1)
    if(!list[frame]||!lot||!anchor||anchor.id!==lot.id||lot.base!==anchor.to||anchor.from!==bases.get(lot.key)||
       !run.every(Number.isSafeInteger)||first<0||count<=0||first+count>list[frame].g[0]/3||
       (prev&&first<prev[1]+prev[2]))throw Error('rigid-table-range')
    ranges.push(run);byFrame.set(frame,ranges)
  }
  return (frame:number,face:number)=>{
    if(!Number.isSafeInteger(face)||face<0)throw Error('rigid-face')
    const run=byFrame.get(frame)?.find(r=>face>=r[1]&&face<r[1]+r[2])
    if(!run)return
    const {id,from,to}=anchors.get(run[3])!
    const p=triangle(raw,list[frame],face)
    for(const v of p)v[1]+=to-from
    return {id,p}
  }
}

if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  if(!process.argv[2])throw Error('Usage: tsx scripts/inspection/map-geometry-rigid.ts AUDIT_PAIR')
  console.log(JSON.stringify(rigidTable(process.argv[2])))
}
