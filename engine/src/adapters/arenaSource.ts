// SPDX-License-Identifier: MIT
import type {Object3D} from 'three'
import {registerLookup} from '../view/modelSource'
import index from './arenaInstances.json'

/** Generated from the read-only Blender scene via scripts/blender/index_instances.py.
 * Each half-open range has one collection, one instancer and an optional
 * starting vertex. Empty collection instances have no point index. */
export function arenaSource(root:Object3D){
  registerLookup(root,({node,ordinal,position,sha256})=>{
    if(sha256!==index.modelSha256)return
    const file={blend:index.blend,sha256:index.blendSha256}
    if(node==='north-left'||node==='north-right')return {
      blender:{...file,collection:'WS North / trial',object:node}}
    if(ordinal===undefined||!position)return
    const prototype=index.nodes[node as keyof typeof index.nodes]
    if(!prototype)return
    const run=prototype.runs.find(([lo,hi])=>ordinal>=Number(lo)&&ordinal<Number(hi))
    if(!run)return
    const [start,,collection,object,point]=run
    const vertex=point===null?undefined:Number(point)+ordinal-Number(start)
    const category=node.startsWith('instance-seat.')?'chair':node==='instance-bench.1800'?'bench':null
    const part=category?'arena.'+category+'.p'+position.map(n=>Math.round(n*1000)).join('-'):undefined
    return {part,blender:{...file,collection:String(collection),object:String(object),vertex,
      prototype:{collection:prototype.collection,object:prototype.object}}}
  })
}
