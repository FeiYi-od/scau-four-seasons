// SPDX-License-Identifier: MIT
// Project the installed axes. A contact here is never a walking or turning edge.
import assert from 'node:assert/strict'
import type {Way,XZ} from '../../../src/content/roads'
import {stations} from './roadWindows'

export const reach=6 // metres to search, not a snap tolerance
const eps=1e-7
export const mm=(x:number)=>+x.toFixed(3)
const exact=(x:number)=>+x.toFixed(7)
export const separation=([x,z]:XZ,[u,v]:XZ)=>Math.hypot(x-u,z-v)
const minus=([x,z]:XZ,[u,v]:XZ):XZ=>[x-u,z-v]
const dot=([x,z]:XZ,[u,v]:XZ)=>x*u+z*v
const cross=([x,z]:XZ,[u,v]:XZ)=>x*v-z*u
const clamp=(x:number)=>Math.min(1,Math.max(0,x))

export function axis(way:Way){
  const [id,name,width,type,line]=way
  assert(id&&width>0&&line.length>1&&line.every(p=>p.length===2&&p.every(Number.isFinite)),'Invalid axis '+id)
  const path=stations(line)
  let m=0
  const edges=line.slice(1).map((b,i)=>{
    const a=line[i],d=minus(b,a),len=separation(a,b)
    assert(len>=.001,'Sub-mm or empty road segment '+id+' '+i)
    const q={i,a,b,d,len,m}
    m+=len
    return q
  })
  return {id,name,width,type,edges,closed:separation(line[0],line.at(-1)!)<eps,...path}
}
export type Axis=ReturnType<typeof axis>
type Edge=Axis['edges'][number]
type Piece={road:Axis;edge:Edge}
type End='start'|'end'
export type Pin={id:string;segment:number;t:number;m:number;xz:XZ;end?:End;vertex?:number}
export type Joint={key:string;a:Pin;b:Pin;kind:'ends'|'tee'|'cross'|'near'|'overlap';gap:number;
  acute:number;parallel?:boolean;along?:[Pin,Pin];length?:number}

// The last vertex of a closed ring and its first one have the same address.
// For an internal vertex the outgoing segment wins, irrespective of which
// of its two edges the spatial search happened to visit first.
function pin({road:r,edge:e}:Piece,t:number):Pin{
  const limit=r.edges.length
  let vertex=t*e.len<eps?e.i:(1-t)*e.len<eps?e.i+1:undefined
  if(r.closed&&vertex===limit)vertex=0
  const end=r.closed?undefined:vertex===0?'start':vertex===limit?'end':undefined
  if(vertex!==undefined)e=r.edges[Math.min(vertex,limit-1)]
  const u=vertex===undefined?clamp(t):vertex-e.i
  return {id:r.id,segment:e.i,t:exact(u),m:exact(e.m+u*e.len),
    xz:[exact(e.a[0]+u*e.d[0]),exact(e.a[1]+u*e.d[1])],vertex,end}
}
function project(e:Edge,p:XZ){return dot(e.d,minus(p,e.a))/(e.len*e.len)}
function shared(a:Edge,b:Edge){
  const delta=minus(b.a,a.a),det=cross(a.d,b.d)
  if(Math.abs(det)>1e-12*a.len*b.len){
    const u=cross(delta,b.d)/det,v=cross(delta,a.d)/det
    if(Math.abs(u-clamp(u))*a.len<eps&&Math.abs(v-clamp(v))*b.len<eps)
      return {u,v}
  }else if(Math.abs(cross(delta,a.d))<eps*a.len){
    const x=project(a,b.a),y=project(a,b.b)
    const lo=Math.max(0,Math.min(x,y)),hi=Math.min(1,Math.max(x,y))
    if((lo-hi)*a.len>eps)return
    const v=(lo-x)/(y-x)
    return {u:lo,v,span:(hi-lo)*a.len>eps?[hi,(hi-x)/(y-x)]:undefined}
  }
}
function joint(a:Pin,b:Pin,e:Edge,f:Edge,near=false):Joint{
  const gap=separation(a.xz,b.xz),cos=Math.min(1,Math.abs(dot(e.d,f.d))/(e.len*f.len))
  const acute=mm(Math.acos(cos)*180/Math.PI)
  // Two parallel carriageways can have opposing tangents. A gap along
  // their axes is different from a gap across the strip between them.
  const sideways=Math.max(Math.abs(cross(e.d,minus(b.xz,a.xz)))/e.len,
    Math.abs(cross(f.d,minus(b.xz,a.xz)))/f.len)
  const parallel=near&&acute<=15&&sideways>gap*.5
  const kind=near?'near':a.end&&b.end?'ends':a.end||b.end?'tee':'cross'
  return {key:'',a,b,kind,gap:exact(gap),acute,parallel:parallel||undefined}
}
const address=(p:Pin)=>[p.id,p.m]
const pair=(a:Pin,b:Pin)=>JSON.stringify([address(a),address(b)])
const cell=32

/** All road pairs, including partial overlaps. Share the exact same
 * construction for a local review and a whole-map comparison, so a
 * regional boundary cannot silently discard the road on the other side. */
export function roadGeometry(ways:Way[]){
  const roads=ways.map(axis).sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0)
  assert.equal(new Set(roads.map(r=>r.id)).size,roads.length,'Duplicate road id')
  const buckets=new Map<string,Piece[]>(),contacts=new Map<string,Joint>(),bounds=new Set<string>()
  const nearby=new Map<string,Joint>(),ends:Pin[]=[]
  const index=(e:Edge,pad:number,visit:(key:string)=>void)=>{
    const [a,b]=e.a,[c,d]=e.b
    for(let x=Math.floor((Math.min(a,c)-pad)/cell);x<=Math.floor((Math.max(a,c)+pad)/cell);x++)
      for(let z=Math.floor((Math.min(b,d)-pad)/cell);z<=Math.floor((Math.max(b,d)+pad)/cell);z++)visit(x+','+z)
  }
  function encounter(a:Piece,b:Piece){
    const e=a.edge,f=b.edge,hit=shared(e,f)
    if(!hit)return
    const x=pin(a,hit.u),y=pin(b,hit.v)
    if(a.road===b.road&&!hit.span&&x.m===y.m)return
    const link=joint(x,y,e,f),k=pair(x,y)
    if(hit.span){
      const [l,r]=hit.span
      link.kind='overlap'
      link.along=[pin(a,l),pin(b,r)]
      link.length=exact((l-hit.u)*e.len)
      bounds.add(k);bounds.add(pair(...link.along))
    }
    if(hit.span||!contacts.has(k))contacts.set(k,link)
  }
  for(const road of roads)for(const edge of road.edges){
    const piece={road,edge},seen=new Set<Piece>()
    index(edge,eps,k=>{
      const group=buckets.get(k)??[]
      for(const other of group)if(!seen.has(other)){
        seen.add(other)
        encounter(other,piece)
      }
      group.push(piece)
      buckets.set(k,group)
    })
  }
  // At each open end retain the nearest projection on *each* foreign
  // axis. Include offset parallel lanes as explicit rejected neighbours.
  for(const road of roads)if(!road.closed)for(const t of [0,1]){
    const edge=t?road.edges.at(-1)!:road.edges[0],p=pin({road,edge},t)
    ends.push(p)
    const best=new Map<string,Joint>()
    index({...edge,a:p.xz,b:p.xz},reach,k=>{
      for(const other of buckets.get(k)??[]){
        if(other.road===road)continue
        const e=other.edge,q=pin(other,project(e,p.xz))
        if(separation(p.xz,q.xz)>reach)continue
        const rec=road.id<q.id?joint(p,q,edge,e,true):joint(q,p,e,edge,true)
        const prior=best.get(q.id)
        if(!prior||rec.gap<prior.gap)best.set(q.id,rec)
      }
    })
    for(const m of best.values())if(m.gap>eps)nearby.set(pair(m.a,m.b),m)
  }
  const links=[...Array.from(contacts).filter(([k,v])=>v.kind==='overlap'||!bounds.has(k)).map(([,v])=>v),...nearby.values()]
  const group=(l:Joint)=>encodeURIComponent(l.a.id)+'|'+encodeURIComponent(l.b.id)
  links.sort((a,b)=>group(a)<group(b)?-1:group(b)<group(a)?1:a.a.m-b.a.m||a.b.m-b.b.m)
  // No row numbers in the key. Preserve the same approach through a
  // vertex insertion, a reordering of the source table or a small gap.
  const keys=new Map<string,number>()
  for(const j of links){
    const k=group(j),n=keys.get(k)??0
    j.key=k+'#'+n
    keys.set(k,n+1)
  }
  return {roads,ends,links}
}
