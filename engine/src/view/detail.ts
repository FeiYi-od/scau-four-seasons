// SPDX-License-Identifier: MIT
import * as T from 'three'
import {unpack} from '../content/surface'
type Detail={schema:1;source:string;nodes:{name:string;indices:number;vertices:number;levels:[number,number,number][]}[]}

export function detailDriver(mesh:T.Object3D,bytes:Uint8Array,digest:string,software:boolean,compact:boolean){
  const {header,data}=unpack<Detail>(bytes)
  if(header.schema!==1||header.source!==digest)throw Error('Mismatched vehicle detail')
  const jobs=header.nodes.map(row=>{
    const node=mesh.getObjectByName(row.name)
    if(!(node instanceof T.Mesh)||node.geometry.index?.count!==row.indices||node.geometry.attributes.position.count!==row.vertices||
      row.levels.length!==3)throw Error('Changed vehicle mesh '+row.name)
    const indices=row.levels.map(([start,length,error])=>{
      if(start<0||length<6||start+length>data.length||length%6||error>.037)throw Error('Invalid detail indices')
      const index=new Uint16Array(data.slice(start,start+length).buffer)
      if(index.some(n=>n>=row.vertices))throw Error('Detail vertex out of bounds')
      return new T.BufferAttribute(index,1)
    })
    return {g:node.geometry,indices:[node.geometry.index,...indices]}
  })
  let current=0
  const at=software?[1.52,3.92,12.5]:compact?[4.8,10,25]:[7.2,16,36]
  return (distance:number)=>{
    let level=current
    while(level<3&&distance>at[level]*1.08)level++
    while(level>0&&distance<at[level-1]*.94)level--
    if(level!==current){
      for(const {g,indices} of jobs)g.setIndex(indices[level])
      current=level
    }
    return level
  }
}
