// SPDX-License-Identifier: MIT
// Project a finely triangulated, bent surface onto the fixed contact grid.
// Exact at the grid nodes leaves a ridge between triangles with opposite
// diagonals. Minimise a bounded quadratic + quartic loss in centimetres
// over the visible road, keeping a measured prior at every approved node.
import type {SurfaceData} from '../../../src/content/surface'
import {pavement,approach,type profile} from './source'

type Row={k:number;x:number;z:number;after:number;measured:number}
type Term={k:number;weight:number}
type Constraint={terms:Term[];target:number}
type Incidence={q:Constraint;weight:number}
export function fit(s:SurfaceData,rows:Row[],sample:ReturnType<typeof profile>){
  const data=new Map<number,number>(),incidence=new Map<number,Incidence[]>()
  const {step}=s.shape,c=s.cols
  const cells=new Set<number>(),queries:Constraint[]=[]
  for(const {k,after} of rows){
    data.set(k,after);incidence.set(k,[])
    for(const v of [k,k-1,k-c,k-c-1])cells.add(v)
  }
  const at=(k:number)=>data.get(k)??s.grid[k]
  const residual=({terms,target}:Constraint)=>terms.reduce((n,{k,weight})=>n+weight*at(k),-target)
  // One observation in each 25 cm sub-cell. Use SurfaceData.height's exact
  // diagonal convention and reject occluders far outside this road grade.
  const count=8
  for(const k of cells){
    const x=s.shape.x+(k%c)*step,z=s.shape.z+Math.floor(k/c)*step
    for(let i=0;i<count;i++)for(let j=0;j<count;j++){
      const u=(i+.5)/count,v=(j+.5)/count
      const hit=sample.at(x+step*u,z+step*v)
      if(!hit||hit.kind!==5||![pavement,approach].includes(hit.colour))continue
      const w=Math.max(0,u+v-1)
      const terms=[{k,weight:1-u-v+w},{k:k+1,weight:u-w},{k:k+c,weight:v-w},{k:k+c+1,weight:w}]
        .filter(t=>t.weight>0)
      const q={terms,target:hit.top*100}
      if(!terms.some(t=>data.has(t.k))||Math.abs(residual(q))>25)continue
      queries.push(q)
      for(const t of terms)incidence.get(t.k)?.push({q,weight:t.weight})
    }
  }
  function stats(){
    const d=queries.map(q=>Math.abs(residual(q))).sort((a,b)=>a-b)
    return {count:d.length,max:d.at(-1),mean:d.reduce((a,b)=>a+b,0)/d.length,p95:d[Math.floor(d.length*.95)]}
  }
  const before=stats()
  // Each coordinate has a convex univariate objective. Bracket the unique
  // derivative zero within 7 cm of the measured grid vertex. Never edit a
  // node outside the trusted source region to improve an edge sample.
  for(let pass=0;pass<10;pass++)for(const {k,measured} of rows){
    const group=incidence.get(k)!
    if(!group.length)continue
    const constraints=group.map(({q,weight})=>({a:weight,b:residual(q)-weight*at(k)}))
    let lo=measured-7,hi=measured+7
    for(let j=0;j<16;j++){
      const m=(lo+hi)/2
      let d=4*(m-measured)
      for(const {a,b} of constraints){
        const r=m*a+b
        d+=a*r*(1+r*r/12)
      }
      if(d<0)lo=m
      else hi=m
    }
    data.set(k,(lo+hi)/2)
  }
  for(const row of rows)data.set(row.k,row.after=Math.round(at(row.k)))
  return {before,after:stats()}
}
