// SPDX-License-Identifier: MIT
import {dist} from '../../kernel/math'
import type {MatchDefinition} from './state'

type Ground=MatchDefinition['scrimmage']
const links=new WeakMap<Ground,Ground>()

// Enter and leave on the full graph. Keep station indices stable across
// stages, saves and actors. A path through a public corridor must never
// become an in-match shortcut.
export function transitGraph(g:Ground){return g}
export function matchGraph(g:Ground):Ground{
  if(!g.entrance)return g
  const cached=links.get(g)
  if(cached)return cached
  const outside=new Set(g.entrance.outside)
  const graph={...g,edges:g.edges.filter(([a,b])=>!outside.has(a)&&!outside.has(b))}
  links.set(g,graph)
  return graph
}
const neighbors=new WeakMap<Ground,number[][]>()
function adjacency(g:Ground){
  const cached=neighbors.get(g)
  if(cached)return cached
  const next=g.nodes.map(():number[]=>[])
  for(const [a,b] of g.edges){next[a].push(b);next[b].push(a)}
  neighbors.set(g,next)
  return next
}

/** Non-negative penalties can disfavor occupied lanes without introducing
 * unverified shortcuts. The source is excluded from every returned path. */
export function routes(g:Ground,from:number,penalty:(a:number,b:number)=>number){
  const {nodes}=g,edges=adjacency(g),cost=nodes.map(()=>Infinity),via=nodes.map(()=>-1),done=new Set<number>()
  cost[from]=0
  while(done.size<nodes.length){
    let k=-1,min=Infinity
    for(let j=0;j<cost.length;j++)if(cost[j]<min&&!done.has(j)){k=j;min=cost[j]}
    if(k<0)break
    done.add(k)
    for(const j of edges[k]){
      if(done.has(j))continue
      const next=min+dist(nodes[k],nodes[j])+penalty(k,j)
      if(next<cost[j]){via[j]=k;cost[j]=next}
    }
  }
  function path(to:number){
    const list:number[]=[]
    if(Number.isFinite(cost[to]))for(let k=to;k!==from;k=via[k])list.unshift(k)
    return list
  }
  return {cost,path}
}
