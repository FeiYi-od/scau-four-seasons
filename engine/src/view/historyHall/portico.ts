// SPDX-License-Identifier: GPL-3.0-only
// The same 0.5 mm WSP vertices used at arm's length. Put the six columns
// in one indexed batch attached to the load-bearing beam, including the
// bases and capitals formerly in the shortest-lived detail band.
import * as T from 'three'
import type {Fragment} from '../pageGeometry'
import {registerSourceRanges,type SourceRange} from '../sourceRanges'
import directory from './index.json'

const data=directory.portico
const ranges:SourceRange[]=[]
const donors=new Map<string,Map<number,{count:number;parts:SourceRange[]}>>()
let size=0
for(const [key,chunk,fragment,count,first,length] of data.spans){
  const page=data.pages[key]
  const span={at:size,end:size+length,page,fragment,first,chunk}
  size+=length
  ranges.push(span)
  if(!donors.has(page))donors.set(page,new Map())
  const pageTable=donors.get(page)!
  if(!pageTable.has(chunk))pageTable.set(chunk,{count,parts:[]})
  const block=pageTable.get(chunk)!
  if(count!==block.count||first<0||first+length>count)throw Error('Invalid column range')
  block.parts.push(span)
}

export function columnReserve(key:string){return key===data.host?size:0}

export function colonnade(key:string,chunk:number,part:Fragment,p:Int16Array,paint:Uint8Array,material:T.Material){
  const block=donors.get(key)?.get(chunk)
  if(block){
    if(part[0]!==block.count||part[5]!==0||part[4]!==.0005)throw Error('Stale column source')
    // Never rewrite another layer's child, original ordinals or materials.
    for(const span of block.parts)for(let j=span.at;j<span.end;j++){
      const i=span.first+j-span.at
      const ink=12*i,color=data.nodes[4*data.indices[3*j]+3]
      if(paint[ink]!==color>>16||paint[ink+1]!==((color>>8)&255)||
        paint[ink+2]!== (color&255)||paint[ink+3]!==0)throw Error('Column pigment mismatch')
      const a=i*9
      p.copyWithin(a+3,a,a+3)
      p.copyWithin(a+6,a,a+3)
    }
  }
  if(key!==data.host||chunk!==data.chunk)return
  if(part[0]!==data.count||part[4]!==.001||part[5]!==0||data.origin.some((v,i)=>v!==part[i+1]))
    throw Error('Stale column frame')
  const source=data.nodes,count=source.length/4
  const points=new Float32Array(count*3),ink=new Uint8Array(count*4)
  const triangles=Uint16Array.from(data.indices)
  for(let i=0;i<count;i++){
    const a=i*4,rgb=source[a+3]
    // Half-millimetres are exactly representable in the host frame.
    for(let k=0;k<3;k++)points[i*3+k]=source[a+k]*.5
    ink[a]=rgb>>16;ink[a+1]=rgb>>8;ink[a+2]=rgb
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.BufferAttribute(points,3))
  g.setAttribute('ink',new T.BufferAttribute(ink,4,true))
  g.setIndex(new T.BufferAttribute(triangles,1))
  g.computeBoundingBox();g.computeBoundingSphere()
  registerSourceRanges(g,ranges)
  const mesh=new T.Mesh(g,material)
  mesh.matrixAutoUpdate=false
  mesh.castShadow=mesh.receiveShadow=true
  mesh.name='校史馆 · 西廊六柱'
  return {mesh,bytes:points.byteLength+ink.byteLength+triangles.byteLength,count:size}
}
