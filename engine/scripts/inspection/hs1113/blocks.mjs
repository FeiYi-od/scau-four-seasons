// SPDX-License-Identifier: MIT
// Send source-addressed, in-game surfaces to survey.py. No intermediate files.
import {compileAtlas} from '../../../src/content/compileAtlas.ts'
import {SpatialPages} from '../../../src/adapters/mapGeometryPages.ts'
import {alignJoints} from '../../../src/view/joints.ts'
import {openGarageApron} from '../../../src/view/grounds/terrain.ts'
import {writeSync} from 'node:fs'
import {strict as assert} from 'node:assert'

const [x0,z0,x1,z1]=process.argv.slice(2).map(Number)
assert([x0,z0,x1,z1].every(Number.isFinite)&&x0<x1&&z0<z1)
const {meta:atlas,surface:s}=compileAtlas('content/campus/atlas.json')
const pages=new SpatialPages(atlas,'.')
function send(bytes){
  let off=0
  while(off<bytes.length)off+=writeSync(1,bytes,off,bytes.length-off)
}
function emit(header,bytes){
  const json=Buffer.from(JSON.stringify(header))
  const len=Buffer.alloc(8)
  len.writeUInt32LE(json.length)
  len.writeUInt32LE(bytes.length,4)
  send(len);send(json);send(bytes)
}
for(const ref of pages.near((x0+x1)/2,(z0+z1)/2,Math.max(x1-x0,z1-z0)/2+2)){
  const {level,page}=ref
  const bb=ref.bounds
  if(bb[4]>x1+2||bb[7]<x0-2||bb[6]>z1+2||bb[9]<z0-2)continue
  for(const {chunk,fragment,part,position,ink} of pages.blocks(ref)){
    const [size,ox,oy,oz,q,material]=part
    openGarageApron(page,chunk,part,position)
    s.layers?.elevation?.adjust(page,fragment,position)
    s.layers?.cuts?.render(page,chunk,fragment,position)
    s.layers?.roadbed?.render(page,chunk,fragment,position)
    alignJoints(s.shape.joins,position,ox,oy,oz,q)
    if(ink instanceof Uint8Array)s.layers?.fit?.render(page,chunk,fragment,position,ink)
    const out=Buffer.allocUnsafe(size*44)
    let at=0
    for(let i=0;i<size;i++){
      const j=i*9
      if(position[j]===position[j+3]&&position[j+1]===position[j+4]&&position[j+2]===position[j+5])continue
      if(ox+Math.min(position[j],position[j+3],position[j+6])*q>x1||
         ox+Math.max(position[j],position[j+3],position[j+6])*q<x0||
         oz+Math.min(position[j+2],position[j+5],position[j+8])*q>z1||
         oz+Math.max(position[j+2],position[j+5],position[j+8])*q<z0)continue
      out.writeUInt32LE(i,at)
      if(material<2)out.set(ink.subarray(i*12,i*12+4),at+4)
      else out.writeUInt32LE(0x00ffffff,at+4) // UV-only face, no RGB tint.
      for(let a=0;a<9;a++)out.writeFloatLE(position[j+a]*q+part[1+a%3],at+8+4*a)
      at+=44
    }
    if(at)emit({key:['wsp',level,page,chunk].join(':'),fragment,size,material,oy,q},out.subarray(0,at))
  }
}
const rows=new Set()
const tile=s.shape.tile
for(let x=Math.floor(x0/tile);x<=Math.floor(x1/tile);x++)
  for(let z=Math.floor(z0/tile);z<=Math.floor(z1/tile);z++)
    for(const row of s.pages.get(x*65536+z)??[])rows.add(row)
for(const row of rows){
  const p=s.triangles(row)
  if(p.length)emit({key:row.key,size:row.length,layer:row.layer||'surface',support:!!row.support},
    Buffer.from(p.buffer,p.byteOffset,p.byteLength))
}
const points=[]
const {x,z,step}=s.shape
for(let j=Math.ceil((z0-z)/step);z+j*step<=z1;j++)
  for(let i=Math.ceil((x0-x)/step);x+i*step<=x1;i++){
    const k=j*s.cols+i
    points.push([x+i*step,s.grid[k]*.01,z+j*step,k])
  }
const trees=[]
for(let j=0;j<s.trees.length;j+=6){
  const [x,y,z]=s.trees.subarray(j,j+3)
  if(x>=x0-2&&x<=x1+2&&z>=z0-2&&z<=z1+2)trees.push([x,y,z,j/6,s.height(x,z)])
}
emit({done:true,geometry:atlas.geometry.sha256,contact:atlas.contact.sha256,points,trees},Buffer.alloc(0))
