// SPDX-License-Identifier: MIT
import type {ContactRow} from '../../../src/content/surface'
import type {Vec} from '../../../src/content/schema'

/** Spatial contact pages use signed centimetres per vertex, axis and tile. */
export function encode(name:string,tile:number,faces:{kind:string;triangle:Vec[]}[]){
  const pagesByKey=new Map<string,{kind:string;tx:number;tz:number;points:Vec[]}>()
  for(const {kind,triangle} of faces){
    const tx=Math.floor(triangle.reduce((s,t)=>s+t[0],0)/(3*tile)),tz=Math.floor(triangle.reduce((s,t)=>s+t[2],0)/(3*tile))
    const k=kind+'/'+tx+'/'+tz,group=pagesByKey.get(k)??{kind:name+'-'+kind,tx,tz,points:[] as Vec[]}
    group.points.push(...triangle.map(q=>q.map(n=>Math.round(n*100)) as Vec));pagesByKey.set(k,group)
  }
  const rows:ContactRow[]=[],parts:Buffer[]=[]
  for(const {kind,tx,tz,points}of pagesByKey.values()){
    const n=points.length/3,buf=Buffer.alloc(n*18)
    const xs=points.map(p=>p[0]/100),zs=points.map(p=>p[2]/100)
    rows.push([tx,tz,kind,n,Math.floor(Math.min(...xs)),Math.floor(Math.min(...zs)),Math.ceil(Math.max(...xs)),Math.ceil(Math.max(...zs))])
    for(const [i,[x,y,z]] of points.entries())for(const [j,v]of [x-tx*tile*100,y,z-tz*tile*100].entries()){
      if(Math.abs(v)>32767)throw Error('ascent-bounds')
      const offset=Math.floor(i/3)+2*n*(3*(i%3)+j)
      buf[offset]=v;buf[offset+n]=v>>8
    }
    parts.push(buf)
  }
  return {rows,parts}
}
