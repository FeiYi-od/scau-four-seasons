// SPDX-License-Identifier: MIT
// A coarse road foundation and the narrower surface strip use independent
// diagonals. At each extremum in their EXACT clipped overlap require the
// foundation to sit below the asphalt. Do not change the road or its XY.
import assert from 'node:assert/strict'
import type {Vec} from '../../../src/content/schema'
import type {RoadCorrection} from '../../../src/content/roadbed'
import type {SurfaceData,Atlas} from '../../../src/content/surface'
import type {Way} from '../../../src/content/roads'
import {SpatialPages} from '../../../src/adapters/mapGeometryPages'
import {pavement,turf,substrate,type Zone} from './source'

type Tri=[Vec,Vec,Vec]
type Ref={page:string;chunk:number;face:number}
type Patch={address:Ref;v:Tri;keys:string[];colour:number}
type Constraint={under:Patch;top:Patch;lambda:number[];delta:number}
const edge=([x,,z]:Vec,[u,,v]:Vec,p:Vec)=>(u-x)*(p[2]-z)-(v-z)*(p[0]-x)
const signature=(v:Vec)=>v.map(n=>Math.round(n*1000)).join('/')
function clip(v:Tri,t:Tri){
  let points:Vec[]=v
  const sign=Math.sign(edge(...t))
  for(let i=0;i<3&&points.length;i++){
    const a=t[i],b=t[(i+1)%3],out:Vec[]=[]
    let p=points.at(-1)!,d=sign*edge(a,b,p)
    for(const q of points){
      const e=sign*edge(a,b,q)
      if((d>0)!==(e>0)){
        const r=d/(d-e)
        out.push([p[0]+r*(q[0]-p[0]),p[1]+r*(q[1]-p[1]),p[2]+r*(q[2]-p[2])])
      }
      if(e>=0)out.push(q)
      p=q;d=e
    }
    points=out
  }
  return points
}
function bary(v:Tri,p:Vec){
  const d=edge(...v)
  return v.map((_,i)=>edge(v[(i+1)%3],v[(i+2)%3],p)/d)
}

export function clearance(atlas:Atlas,s:SurfaceData,zone:Zone,ways:Way[]){
  const pages=new SpatialPages(atlas,'.'),sources=pages.near(zone.x,zone.z,zone.r)
  const road:Patch[]=[],lower:Patch[]=[]
  const edges=ways.map(way=>{
    const [[x0,z0],[x1,z1]]=way[4],dx=x1-x0,dz=z1-z0
    return {x0,z0,dx,dz,length:Math.hypot(dx,dz),half:way[2]/2+1}
  })
  const inRange=([x,,z]:Vec)=>edges.some(({x0,z0,dx,dz,length,half})=>{
    const along=((x-x0)*dx+(z-z0)*dz)/length
    return along>0&&along<length&&Math.abs(((x-x0)*dz-(z-z0)*dx)/length)<half
  })
  for(const ref of sources)for(const block of pages.blocks(ref)){
    const {part:[n,x,y,z,h,m],position:p,ink,chunk}=block
    if(m!==0)continue
    const vertex=(j:number):Vec=>[x+h*p[j],y+h*p[j+1],z+h*p[j+2]]
    for(let face=0;face<n;face++){
      const c=face*12,i=face*9,colour=ink[c]*65536+ink[c+1]*256+ink[c+2],kind=ink[c+3]
      if(!(colour===pavement&&kind===5||colour===substrate&&kind===0||colour===turf&&kind===4))continue
      const v:Tri=[vertex(i),vertex(i+3),vertex(i+6)]
      if(Math.abs(edge(...v))<1e-6||!v.some(inRange))continue
      const patch={v,keys:v.map(signature),address:{page:ref.page,chunk,face},colour}
      ;(colour===pavement?road:lower).push(patch)
    }
  }
  const tolerance=.012,overlaps:Constraint[]=[]
  const guards=new Map<string,Set<number>>()
  for(const under of lower)for(const top of road){
    const points=clip(under.v,top.v)
    if(under.colour===turf&&points.length){
      const {page,chunk,face}=under.address,key=page+'/'+chunk
      if(!guards.has(key))guards.set(key,new Set())
      guards.get(key)!.add(face)
    }
    for(const p of points){
      const delta=p[1]-bary(top.v,p).reduce((n,w,i)=>n+w*top.v[i][1],0)
      if(delta> -tolerance)overlaps.push({under,top,delta,lambda:bary(under.v,p)})
    }
  }
  const shifts=new Map<string,number>()
  // A monotonic projection onto the violated half-spaces. Moving only
  // downwards can never invalidate a constraint already met by a neighbour.
  const residual=({under,lambda,delta}:Constraint)=>
    delta-lambda.reduce((n,w,i)=>n+w*(shifts.get(under.keys[i])??0),0)
  for(const pair of overlaps.sort((a,b)=>b.delta-a.delta)){
    const gap=residual(pair)+tolerance
    if(gap<1e-7)continue
    const l2=pair.lambda.reduce((n,v)=>n+v*v,0)
    for(const [i,w] of pair.lambda.entries()){
      if(w<1e-8)continue
      const key=pair.under.keys[i]
      shifts.set(key,(shifts.get(key)??0)+gap*w/l2)
    }
  }
  const edits:RoadCorrection[]=[]
  const applied=new Map<string,number>()
  for(const ref of sources)for(const b of pages.blocks(ref)){
    const {part:[faces,x,y,z,h,material],position:p,ink,chunk,fragment}=b
    if(material!==0)continue
    const lower:RoadCorrection['lower']=[]
    // Includes vertical sides at the same source vertices, even on other
    // render pages. No new split, loose edge or picking identity.
    for(let face=0;face<faces;face++){
      const c=face*12,colour=ink[c]*65536+ink[c+1]*256+ink[c+2]
      if(colour!==substrate&&colour!==turf)continue
      for(let j=9*face;j<9*face+9;j+=3){
        const before=p[j+1]
        const key=signature([x+h*p[j],y+h*before,z+h*p[j+2]])
        const shift=shifts.get(key)
        if(!shift)continue
        assert.ok(!s.layers?.elevation?.component(ref.page,fragment+face))
        const after=before-Math.ceil(shift/h)
        assert.ok(after>=-32768)
        const appliedShift=(before-after)*h
        applied.set(key,Math.min(applied.get(key)??Infinity,appliedShift))
        lower.push([j/3,before,after])
      }
    }
    const protectedFaces=guards.get(ref.page+'/'+chunk)
    const protect=protectedFaces&&[...protectedFaces].sort((a,b)=>a-b)
    if(lower.length)edits.push({page:ref.page,chunk,fragment,faces,lower,protect})
  }
  assert.equal(applied.size,shifts.size)
  const maxDrop=Math.max(...applied.values()),worst=Math.max(...overlaps.map(c=>c.delta))
  const high=Math.max(...overlaps.map(row=>row.delta-row.lambda.reduce(
    (n,w,i)=>n+w*(applied.get(row.under.keys[i])??0),0)))
  assert.ok(high<=-tolerance+1e-6)
  const stats={road:road.length,conflicts:overlaps.length,points:applied.size,vertices:edits.reduce((n,e)=>n+e.lower.length,0),
    protected:edits.reduce((n,b)=>n+(b.protect?.length??0),0),maxDrop,worst,after:high,example:{road:overlaps[0]?.top.address,under:overlaps[0]?.under.address}}
  return {edits,stats}
}
