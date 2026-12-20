// SPDX-License-Identifier: MIT
/** Check both the signed terrain archive and the live water surfaces. No
 * browser or modifying the archive required. All figures use world metres. */
import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
import {compile} from '../../src/content/compiler'
import {loadSources} from '../../src/content/load'
import {surfaceFor} from '../../src/content/surface'
import {WaterField} from '../../src/content/water'
import type {Vec,WorldDef} from '../../src/content/schema'
import {SpatialPages} from '../../src/adapters/mapGeometryPages'
import {groundBackdrop} from '../../src/view/groundBackdrop'

type Tri=[Vec,Vec,Vec]
const side=([x,,z]:Vec,[u,,v]:Vec,p:Vec)=>(u-x)*(p[2]-z)-(v-z)*(p[0]-x)
function height([a,b,c]:Tri,x:number,z:number){
  const den=side(a,b,c)
  return a[1]+((x-a[0])*((b[1]-a[1])*(c[2]-a[2])-(c[1]-a[1])*(b[2]-a[2]))+
    (z-a[2])*((c[1]-a[1])*(b[0]-a[0])-(b[1]-a[1])*(c[0]-a[0])))/den
}
function contains([a,b,c]:Tri,p:Vec){return side(a,b,p)<=1e-6&&side(b,c,p)<=1e-6&&side(c,a,p)<=1e-6}

// Clip a real face against each backdrop facet in XZ. A height difference
// between two planes is affine, so a maximum on the intersection is always
// attained at a clipped vertex, including intersections away from grid nodes.
function excess(f:Tri,mesh:Tri[]){
  let max=-Infinity
  for(const t of mesh){
    let polygon:Vec[]=f
    for(let i=0;i<3&&polygon.length;i++){
      const a=t[i],b=t[(i+1)%3],out:Vec[]=[]
      let p=polygon.at(-1)!,d=side(a,b,p)
      for(const q of polygon){
        const e=side(a,b,q)
        if((d>0)!==(e>0)){
          const r=d/(d-e)
          out.push([p[0]+r*(q[0]-p[0]),p[1]+r*(q[1]-p[1]),p[2]+r*(q[2]-p[2])])
        }
        if(e<=0)out.push(q)
        p=q;d=e
      }
      polygon=out
    }
    for(const [x,y,z] of polygon)max=Math.max(max,height(t,x,z)-y)
  }
  return max
}
function tally(){return {faces:0,before:0,after:0,worstBefore:-Infinity,worstAfter:-Infinity}}
function record(stats:ReturnType<typeof tally>,before:number,after:number){
  stats.faces++
  if(before>.0001)stats.before++
  if(after>.0001)stats.after++
  stats.worstBefore=Math.max(stats.worstBefore,before)
  stats.worstAfter=Math.max(stats.worstAfter,after)
}
function triangles(p:Int16Array,[,x,y,z,h]:number[]){
  const out:Tri[]=[]
  function vertex(i:number):Vec{return [x+h*p[i],y+h*p[i+1],z+h*p[i+2]]}
  for(let i=0;i<p.length;i+=9)out.push([vertex(i),vertex(i+3),vertex(i+6)])
  return out
}

export function surveyBackdrop(def:WorldDef,root='.'){
  const atlas=def.atlas!,surface=surfaceFor(def)!,pages=new SpatialPages(atlas,root)
  const refs=pages.near(0,0,100000)
  assert.equal(refs.length,atlas.pages.length)
  const block=pages.blocks(refs.find(r=>r.page==='f647a6b352435262')!)[4]
  const fitted=groundBackdrop(block.ref.page,block.chunk,block.part,block.position,block.ink)!
  const orig=triangles(block.position,block.part),next=triangles(fitted.position,block.part)
  const ceiling=Math.max(...[...orig,...next].flat().map(v=>v[1]))
  const water=tally(),soil=tally(),road=tally(),affectedWater:string[]=[]
  const giants:{page:string;chunk:number;face:number;span:number;paint:number}[]=[]
  let count=0
  for(const ref of refs)for(const b of pages.blocks(ref)){
    const {part:[faces,x,y,z,h,m],position:p,ink,chunk}=b
    count+=faces
    for(let i=0,k=0;i<faces;i++,k+=9){
      const dx=Math.max(p[k],p[k+3],p[k+6])-Math.min(p[k],p[k+3],p[k+6])
      const dz=Math.max(p[k+2],p[k+5],p[k+8])-Math.min(p[k+2],p[k+5],p[k+8])
      const span=h*Math.max(dx,dz),paint=ink[i*12+3]
      if(span>250)giants.push({page:ref.page,chunk,face:i,span,paint})
      if(ref.page===block.ref.page&&chunk===block.chunk||m>1)continue
      const stats=paint===5?road:paint===4||paint===7||paint===8||paint===9?soil:null
      if(!stats)continue
      if(y+h*Math.min(p[k+1],p[k+4],p[k+7])>ceiling||
        x+z+h*Math.min(p[k]+p[k+2],p[k+3]+p[k+5],p[k+6]+p[k+8])>0)continue
      const [f]=triangles(p.subarray(k,k+9),b.part)
      if(Math.abs(side(...f))<1e-8)continue
      record(stats,excess(f,orig),excess(f,next))
    }
  }
  const field=WaterField.for(def,surface)
  for(const body of field.bodies){
    const before=water.before
    for(const f of body.faces)record(water,excess(f,orig),excess(f,next))
    if(water.before>before)affectedWater.push(body.id)
  }
  const h=surface.shape
  const grid={points:0,before:0,after:0,wetBefore:0,wetAfter:0,worstBefore:-Infinity,worstAfter:-Infinity}
  for(let i=0;i<surface.grid.length;i++){
    const x=h.x+(i%surface.cols)*h.step,z=h.z+Math.floor(i/surface.cols)*h.step
    const p:Vec=[x,.01*surface.grid[i],z]
    if(!contains(orig[0],p))continue
    const t=next.find(t=>contains(t,p))
    assert.ok(t,'backdrop-hole')
    const old=height(orig[0],x,z)-p[1],now=height(t,x,z)-p[1]
    grid.points++
    if(old>0){grid.before++;if(surface.isWet(x,z))grid.wetBefore++}
    if(now>0){grid.after++;if(surface.isWet(x,z))grid.wetAfter++}
    grid.worstBefore=Math.max(grid.worstBefore,old)
    grid.worstAfter=Math.max(grid.worstAfter,now)
  }
  return {source:atlas.source,geometry:atlas.geometry.sha256,pages:refs.length,triangles:count,
    giants,bodies:field.bodies.length,affectedWater,water,soil,road,grid}
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const report=surveyBackdrop(compile(loadSources('campus'),'campus'))
  console.log(JSON.stringify(report,null,2))
  assert.equal(report.giants.length,1)
  for(const set of [report.grid,report.water,report.soil,report.road]){
    assert.ok(set.before>0)
    assert.equal(set.after,0)
  }
}
