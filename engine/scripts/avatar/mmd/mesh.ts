// SPDX-License-Identifier: MIT
import type {Material,Model} from './read'
import {targets} from './rig'

export type Piece={
  material:Material
  vertices:Uint32Array
  indices:Uint16Array|Uint32Array
  targets:Map<string,Float32Array>
}

/** Compact each material separately. GLTFLoader creates a geometry for
 * each primitive and the runtime charges for every POSITION accessor. */
export function pieces(model:Model){
  const local=new Int32Array(model.geometry.position.length/3).fill(-1)
  const pieces:Piece[]=[]
  let start=0,total=0
  for(const material of model.materials){
    const n=material.count
    if(!n)continue
    const vertices=new Uint32Array(Math.min(n,local.length)),indices=new Uint32Array(n)
    let count=0
    for(let j=0;j<n;j++){
      const v=model.indices[start+j]
      if(local[v]===-1){vertices[count]=v;local[v]=count++}
      indices[j]=local[v]
    }
    start+=n
    total+=count
    if(total>600_000)throw Error('按材质拆分后超过 600000 个顶点，请合并材质或简化模型')
    for(let j=0;j<count;j++)local[vertices[j]]=-1
    pieces.push({material,vertices:vertices.subarray(0,count),indices:count<65536?new Uint16Array(indices):indices,targets:new Map()})
  }
  return pieces
}

/** Charge only the materials actually deformed by a vertex morph. All
 * sections of a shape are kept together or skipped together. */
export function expressions(model:Model,parts:Piece[],budget:number){
  const morphs=model.morphs
  if(!morphs.length)return []
  const names=targets(morphs)
  const first=new Int32Array(model.geometry.position.length/3).fill(-1)
  const n=morphs.reduce((n,m)=>n+m.vertices.length,0)
  const next=new Int32Array(n),id=new Uint16Array(n),offset=new Uint32Array(n)
  let k=0
  for(const [i,m] of morphs.entries())for(let j=0;j<m.vertices.length;j++){
    const v=m.vertices[j]
    id[k]=i;offset[k]=j*3
    next[k]=first[v];first[v]=k++
  }
  const relevant=morphs.map(()=>new Set<Piece>())
  let visits=0
  for(const p of parts)for(const v of p.vertices)for(let i=first[v];i!==-1;i=next[i]){
    if(++visits>6_000_000)throw Error('共享顶点的表情数据过密，请精简后再试')
    relevant[id[i]].add(p)
  }
  let room=Math.min(1_500_000,Math.floor(budget/12)),draws=0
  const retained:string[]=[]
  for(const {name,i} of [...names].sort((a,b)=>Number(b.priority)-Number(a.priority))){
    const targets=relevant[i]
    if(!targets.size)continue
    let cost=0
    for(const p of targets)cost+=p.vertices.length
    if(cost>room||draws+targets.size>4096||[...targets].some(p=>p.targets.size>=64)){
      model.warnings.add('已按引擎和文件预算优先保留常用表情')
      continue
    }
    room-=cost
    draws+=targets.size
    retained.push(name)
    for(const p of targets)p.targets.set(name,new Float32Array(p.vertices.length*3))
  }
  for(const p of parts)for(let j=0;j<p.vertices.length;j++){
    for(let i=first[p.vertices[j]];i!==-1;i=next[i]){
      const d=p.targets.get(names[id[i]].name)
      if(!d)continue
      const source=morphs[id[i]].delta
      for(let z=0;z<3;z++)d[j*3+z]+=source[offset[i]+z]
    }
  }
  return retained
}
