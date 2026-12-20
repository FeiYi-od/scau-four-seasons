// SPDX-License-Identifier: MIT
// A signed half-pane is evidence of placement, not proof of ownership.
// Recover a single source rectangle, then check its full horizontal edge
// against surveyed wall lines before proposing any change to the other half.
import type {Vec} from '../../src/content/schema'

type Half={
  tile:{page:string;chunk:number;sourceFace:number};ordinal:number;originY:number;step:number
  p:Vec[];part?:string;paint:number;heights?:number[]
  source?:{tag:string;frame:number;face:number;before:Vec[]}|null
}
type Outline={id:string;key:string;shape:[number,number][][][];base:number}
const distance=(p:Vec,q:Vec)=>Math.hypot(p[0]-q[0],p[2]-q[2])
const round=(x:number)=>Math.round(x*1e6)/1e6
const vertex=(p:Vec)=>p.join('/')
const ints=(f:Half,y:number[])=>y.map(v=>Math.round((v-f.originY)/f.step))

function rectangle(a:Half,b:Half){
  if(!a.source||!b.source||a.paint!==b.paint||a.source.tag!=='walls'||b.source.tag!=='walls')return
  const vertices=new Map<string,Vec>()
  for(const v of [...a.source.before,...b.source.before])vertices.set(vertex(v),v)
  if(vertices.size!==4)return
  const [p,q,r,s]=[...vertices.values()].sort((u,v)=>u[1]-v[1])
  const width=distance(p,q)
  if(width<.3||q[1]-p[1]>.003||s[1]-r[1]>.003||r[1]-q[1]<.3)return
  if(Math.min(Math.max(distance(p,r),distance(q,s)),Math.max(distance(p,s),distance(q,r)))>.002)return
  const shared=a.source.before.filter(v=>b.source!.before.some(w=>vertex(v)===vertex(w)))
  if(shared.length!==2||distance(shared[0],shared[1])<width-.004||Math.abs(shared[0][1]-shared[1][1])<.3)return
  return {p,q,width}
}

function wall({p,q,width}:NonNullable<ReturnType<typeof rectangle>>,plot:Outline){
  for(const rings of plot.shape)for(const ring of rings)for(let i=0;i<ring.length;i++){
    const [x,z]=ring[i],[x1,z1]=ring[(i+1)%ring.length],len=Math.hypot(x1-x,z1-z)
    if(len<width*.6)continue
    const ux=(x1-x)/len,uz=(z1-z)/len
    const lateral=(v:Vec)=>ux*(v[2]-z)-uz*(v[0]-x)
    const along=(v:Vec)=>ux*(v[0]-x)+uz*(v[2]-z)
    const divergence=Math.abs(lateral(p)-lateral(q))/width
    const offset=Math.max(Math.abs(lateral(p)),Math.abs(lateral(q)))
    if(divergence>.01||offset>.22)continue
    const span=[along(p),along(q)]
    const overlap=(Math.min(len,Math.max(...span))-Math.max(0,Math.min(...span)))/width
    if(overlap<.6)continue
    return {offset:round(offset),divergence:round(divergence),overlap:round(overlap),edge:[[x,z],[x1,z1]]}
  }
}

export function paneOutlines(a:Half,b:Half,plots:Outline[],bases:Map<string,number>){
  const shape=rectangle(a,b)
  if(!shape)return []
  return plots.flatMap(plot=>{
    const from=bases.get(plot.key),proof=wall(shape,plot)
    if(from===undefined||!proof||shape.p[1]<from-.72)return []
    return [{part:plot.id+'.window',dy:plot.base-from,proof}]
  })
}

/** Output is a pre-compilation proposal. Rebuild any matched contacts from
 * the same owner assignment before shipping. Never patch a live WSP. */
export function reconcilePane(a:Half,b:Half,plots:Outline[],bases:Map<string,number>){
  if(a.part===b.part||!a.heights||!b.heights)return
  const candidates=paneOutlines(a,b,plots,bases)
  if(candidates.length!==1)return
  const {part,dy,proof}=candidates[0]
  if(a.part!==part&&b.part!==part)return
  function project(f:Half){
    const {frame,face,before}=f.source!
    const active=ints(f,f.heights!),y=ints(f,before.map(p=>p[1]+dy))
    const world=y.map(v=>f.originY+f.step*v)
    return {...f.tile,ordinal:f.ordinal,previous:f.part,frame,face,active,y,world}
  }
  const u=project(a),v=project(b)
  for(const t of [u,v]){
    if(t.y.some(y=>!Number.isSafeInteger(y)||y< -32768||y>32767))return
    if(t.previous===part&&t.y.some((y,i)=>Math.abs(y-t.active[i])>1))return
  }
  // Copy the already signed half verbatim, including its quantisation ties.
  const target=a.part===part?b:a,change=target===a?u:v
  const stable=target===a?b:a
  let maxGap=0
  for(const [i,p] of target.source!.before.entries()){
    const j=stable.source!.before.findIndex(v=>vertex(v)===vertex(p))
    if(j<0)continue
    const m=target.p[i],n=stable.p[j]
    maxGap=Math.max(maxGap,Math.hypot(m[0]-n[0],m[2]-n[2],change.world[i]-stable.heights![j]))
  }
  if(maxGap>.005)return
  return {part,dy,proof,maxGap:round(maxGap),change,
    witness:{...stable.tile,ordinal:stable.ordinal,active:ints(stable,stable.heights!)}}
}
