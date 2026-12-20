// SPDX-License-Identifier: MIT
// Authoring only. A batched surface is evidence for a logical host. Mesh
// names, face order, chunk layout and build numbers are never its identity.
import type {Entity,Vec} from './schema'
import {forward,right,vadd} from '../kernel/math'

export type FixtureFace={source:string;points:[Vec,Vec,Vec]}
export type FixtureTarget={
  id:string;name:string;top:Vec;floor:number;yaw:number;width:number;depth:number
  slots?:{id:string;x:number}[]
}
export type FixtureEvidence={
  id:string;top:Vec;width:number;depth:number;coverage:number;triangles:number;sources:string[]
}
export class FixtureError extends Error{
  constructor(readonly host:string,readonly issue:string){
    super(host+': '+issue)
  }
}

const rounded=(v:number)=>Math.round(v*1e4)/1e4
const token=(x:string)=>/^[a-z][a-zA-Z0-9_-]*(?:\.[a-zA-Z0-9_-]+)*$/.test(x)&&x.length<=100&&
  !x.split('.').some(s=>['prototype','constructor','__proto__'].includes(s))
const finite=(v:number)=>Number.isFinite(v)&&Math.abs(v)<1e5
const valid=(p:Vec)=>p.length===3&&Array.from(p).every(finite)
type Facet={y:number;area:number;points:Vec[];source:string;index:number}
const cross=(a:Vec,b:Vec,x:number,z:number)=>(b[0]-a[0])*(z-a[2])-(b[2]-a[2])*(x-a[0])
function covers({points:[a,b,c]}:Facet,x:number,z:number){
  const i=cross(a,b,x,z),j=cross(b,c,x,z),k=cross(c,a,x,z)
  return Math.min(i,j,k)>=-1e-9||Math.max(i,j,k)<=1e-9
}

// Keep a separate prop (such as a card lying flat on a table) out of
// that table's area. A quantised edge can differ by 2.5 mm across pages.
function islands(row:Facet[]){
  const remaining=new Set(row),result:Facet[][]=[]
  for(const start of remaining){
    remaining.delete(start)
    const group=[start]
    for(const tri of group)for(const next of remaining){
      if(!tri.points.some(p=>next.points.some(q=>Math.hypot(p[0]-q[0],p[2]-q[2])<.003)))continue
      remaining.delete(next)
      group.push(next)
    }
    result.push(group)
  }
  return result
}

/** Fit a horizontal rectangular contact from the visible triangles. The
 * author's oriented search window disambiguates repeated identical objects,
 * but does not determine the returned bounds, height or coverage. */
export function bindFixtures(targets:FixtureTarget[],faces:FixtureFace[]){
  const entities:Entity[]=[],evidence:FixtureEvidence[]=[],names=new Set<string>()
  const used=new Map<number,string>()
  for(const [i,f] of faces.entries()){
    if(!f.source?.trim()||f.points.length!==3||!f.points.every(valid))
      throw new FixtureError(String(i),'invalid-face')
  }
  for(const t of targets){
    const fail=(why:string):never=>{throw new FixtureError(t.id,why)}
    if(!token(t.id)||names.has(t.id))fail('duplicate-or-invalid-id')
    names.add(t.id)
    if(!valid(t.top)||![t.yaw,t.floor,t.width,t.depth].every(finite)||
      !t.name.trim()||t.depth<=0||t.width<=0||t.top[1]<=t.floor)fail('invalid-anchor')
    const [x,y,z]=t.top,r=right(t.yaw),f=forward(t.yaw)
    const local=([u,h,v]:Vec):Vec=>[(u-x)*r[0]+(v-z)*r[2],h,-(u-x)*f[0]-(v-z)*f[2]]
    const found:Facet[]=[]
    for(let i=0;i<faces.length;i++){
      const face=faces[i]
      if(Math.abs(face.points[0][1]-y)>.016)continue
      const points=face.points.map(local)
      const [a,b,c]=points,level=(a[1]+b[1]+c[1])/3
      if(points.some(p=>Math.abs(p[1]-level)>.0016||Math.abs(p[0])>t.width/2+.045||Math.abs(p[2])>t.depth/2+.045))continue
      const area=Math.abs(cross(a,b,c[0],c[2]))*.5
      if(area>1e-7)found.push({area,y:level,points,source:face.source,index:i})
    }
    const planes:Facet[][]=[]
    for(const tri of found.sort((a,b)=>a.y-b.y)){
      const last=planes.at(-1)
      if(!last||tri.y-last[0].y>.003)planes.push([tri])
      else last.push(tri)
    }
    const area=(row:Facet[])=>row.reduce((n,p)=>n+p.area,0)
    const substantial=planes.filter(row=>area(row)>=t.width*t.depth*.35)
    if(!substantial.length)fail('missing-surface')
    if(substantial.length>1)fail('ambiguous-height')
    const groups=islands(substantial[0]).filter(row=>area(row)>=t.width*t.depth*.35)
    if(!groups.length)fail('fragmented-surface')
    if(groups.length>1)fail('ambiguous-surface')
    const row=groups[0],total=area(row)
    let x0=Infinity,x1=-Infinity,z0=Infinity,z1=-Infinity
    for(const tri of row){
      if(used.has(tri.index))fail('already-bound-to-'+used.get(tri.index))
      used.set(tri.index,t.id)
      for(const [u,,v] of tri.points){
        x0=Math.min(x0,u);x1=Math.max(x1,u);z0=Math.min(z0,v);z1=Math.max(z1,v)
      }
    }
    const width=x1-x0,depth=z1-z0,cx=(x1+x0)*.5,cz=(z1+z0)*.5
    const coverage=total/(width*depth)
    if(Math.abs(t.width-width)>.036||Math.abs(t.depth-depth)>.036||Math.hypot(cx,cz)>.033)fail('geometry-drift')
    if(coverage>1.004)fail('overlapping-surfaces')
    if(coverage<.86)fail('insufficient-coverage')
    // A rectangle's overall extent can hide a gap directly under the user.
    for(let i=1;i<10;i++)for(let j=1;j<6;j++)
      if(!row.some(p=>covers(p,x0+i*width/10,z0+j*depth/6)))fail('unsupported-interior')
    const level=row.reduce((h,p)=>h+p.area*p.y,0)/total
    const top=vadd(vadd([x,level,z],r,cx),f,-cz).map(rounded) as Vec
    const sources=[...new Set(row.map(tri=>tri.source))].sort()
    const height=rounded(level-t.floor),size:Vec=[rounded(width),height,rounded(depth)]
    if(height<=0)fail('inverted-host')
    const entity:Entity={id:t.id,name:t.name,p:[top[0],rounded(t.floor+height/2),top[2]],yaw:t.yaw,
      body:{mode:'fixed',shape:'box',size}}
    if(t.slots?.length){
      const source=sources.join('+')
      if(source.length>180)fail('source-too-long')
      if(height<.24||height>.78||depth<.18||depth>.8)fail('invalid-seat-dimensions')
      entity.seat={slots:t.slots.map(({id,x},i)=>{
        const key=t.id+'.'+id
        if(!token(id)||names.has(key)||key.length>100)fail('duplicate-or-invalid-id')
        names.add(key)
        if(!finite(x)||Math.abs(x)+.18>width/2||t.slots!.slice(0,i).some(s=>Math.abs(x-s.x)<.49))
          fail('slot-overlap-or-overhang')
        return {id,at:[x,height/2,0],height,depth:size[2],source}
      })}
    }
    evidence.push({id:t.id,top,width:size[0],depth:size[2],coverage:rounded(coverage),triangles:row.length,sources})
    entities.push(entity)
  }
  return {entities,evidence}
}
