// SPDX-License-Identifier: MIT
import {channelOf,expressionRoutes,type FaceDocument} from './expressions'

type Target={POSITION?:number;NORMAL?:number;COLOR_0?:number}
export interface MorphDocument extends FaceDocument {
  meshes:{primitives:{attributes:Target&{POSITION:number};mode?:number;targets?:Target[]}[];
    extras?:{targetNames?:string[]};weights?:number[]}[]
  accessors:{count:number;type:string}[]
  animations?:{channels:{target:{path:string;node?:number}}[]}[]
}

// Three allocates one RGBA32F layer per target for *every* geometry copy.
// Budget before GLTFLoader expands sparse accessors and creates its arrays.
// Count logical texels (24 MB before row padding) across the entire avatar.
const maxTargets=64,maxTexels=1_500_000

export function prepareMorphs(doc:MorphDocument){
  const face=expressionRoutes(doc),retained=new Map<number,number[]>()
  const instances=new Map<number,FaceDocument['nodes']>()
  for(const node of doc.nodes)if(node.mesh!==undefined){
    const group=instances.get(node.mesh)??[]
    group.push(node);instances.set(node.mesh,group)
  }
  let remaining=maxTexels,omitted=0,invalid=0
  // A large garment with many custom fit sliders must not starve a face
  // that happens to occur later in the scene.
  const priority=(id:number)=>{
    const names=doc.meshes[id].extras?.targetNames
    return Number(face.routes.has(id)||Array.isArray(names)&&names.some(channelOf))
  }
  const ordered=Array.from(instances,([id,nodes])=>({id,nodes,rank:priority(id)})).sort((a,b)=>b.rank-a.rank)
  for(const {id,nodes} of ordered){
    const mesh=doc.meshes[id],count=mesh.primitives[0]?.targets?.length??0
    if(!mesh.primitives.some(p=>p.targets?.length))continue
    let cost=0,valid=count>0
    for(const p of mesh.primitives){
      if(!Array.isArray(p.targets)||p.targets.length!==count){valid=false;break}
      const vertices=doc.accessors[p.attributes.POSITION].count
      let streams=0
      for(const target of p.targets){
        for(const [i,key] of (['POSITION','NORMAL','COLOR_0'] as const).entries()){
          const index=target?.[key]
          if(index===undefined)continue
          const a=doc.accessors[index]
          if(!a||a.count!==vertices||p.attributes[key]===undefined||!(a.type==='VEC3'||key==='COLOR_0'&&a.type==='VEC4'))valid=false
          streams=Math.max(streams,i+1)
        }
      }
      if(!streams)valid=false
      cost+=vertices*streams*nodes.length
    }
    const limit=valid&&cost>0?Math.min(maxTargets,Math.floor(remaining/cost)):0
    const named=mesh.extras?.targetNames
    const names=Array.isArray(named)&&named.length===count?named:undefined
    const keep:number[]=[],others:number[]=[]
    for(let i=0;i<count&&keep.length<limit;i++){
      if(face.routes.get(id)?.has(i)||channelOf(names?.[i]??''))keep.push(i)
      else if(others.length<limit)others.push(i)
    }
    keep.push(...others.slice(0,limit-keep.length));keep.sort((a,b)=>a-b)
    remaining-=keep.length*cost
    const weighted=[mesh,...nodes]
    const badWeights=weighted.some(o=>o.weights!==undefined&&(!Array.isArray(o.weights)
      ||o.weights.length!==count||!o.weights.every(Number.isFinite)))
    if(valid&&keep.length===count&&!badWeights)continue
    if(!valid||badWeights)invalid++
    if(valid)omitted+=count-keep.length
    retained.set(id,keep)
    for(const p of mesh.primitives){
      if(keep.length)p.targets=keep.map(i=>p.targets![i])
      else delete p.targets
    }
    if(names)mesh.extras!.targetNames=keep.map(i=>names[i])
    for(const entry of weighted)if(entry.weights!==undefined){
      const old=entry.weights
      if(keep.length&&Array.isArray(old))entry.weights=keep.map(i=>Number.isFinite(old[i])?old[i]:0)
      else delete entry.weights
    }
  }
  // The local pose controller owns animation. Avoid passing stale, wider
  // weights tracks to GLTFLoader when only some targets survived.
  if(retained.size&&doc.animations)doc.animations=doc.animations.filter(a=>{
    a.channels=a.channels.filter(({target})=>target.path!=='weights'||target.node===undefined
      ||!retained.has(doc.nodes[target.node]?.mesh??-1))
    return a.channels.length>0
  })
  const warnings:string[]=[]
  if(omitted)warnings.push('表情超限，已省略 '+omitted+' 个形态键')
  if(invalid)warnings.push('已跳过或修正 '+invalid+' 个网格的异常表情数据')
  return {face,retained,warnings}
}
