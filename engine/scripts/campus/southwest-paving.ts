// SPDX-License-Identifier: MIT
// node --import tsx scripts/campus/southwest-paving.ts [--write]
// The plaza in avenue24.py is made of separate 24 cm thick prisms. Project
// the exposed tops from WSP, preserving both tree wells cut in underfoot24.py.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync,writeFileSync} from 'node:fs'
import {gunzipSync,gzipSync} from 'node:zlib'
import {readSpatialAsset} from '../../src/content/compileAtlas'
import type {Vec} from '../../src/content/schema'
import {unpack,type Atlas} from '../../src/content/surface'
import {encode} from '../inspection/ascent/encode'
import {surveyFaces} from './triangles'

const file='content/campus/atlas.json',name='southwest',path='campus/southwest.bin.gz'
const atlas:Atlas=JSON.parse(readFileSync(file,'utf8'))
const {tile}=unpack<{tile:number}>(gunzipSync(readSpatialAsset(atlas.contact))).header
const cos=Math.cos(.14471),sin=Math.sin(.14471)
function local([x,y,z]:Vec):Vec{
  return [(x+683.794)*cos-(z-487.591)*sin,y,(x+683.794)*sin+(z-487.591)*cos]
}
function world([x,y,z]:Vec):Vec{
  return [-683.794+x*cos+z*sin,y,487.591-x*sin+z*cos]
}
const paving=new Set([0xaeaba3,0xb3b0a8,0xa29d93,0x9e9a92])
const faces=surveyFaces(([level,,,,x0,,z0,x1,,z1])=>{
  if(level!==1||x0> -660||x1< -702||z0>516||z1<492)return
  return (x,y,z)=>x> -702&&x< -660&&z>492&&z<516&&y> -6.1&&y< -4.8
},(r,g,b,k)=>k===0&&(paving.has((r<<16)|(g<<8)|b)||(r===156&&g===155&&b===144)))
const tops:{kind:string;triangle:Vec[]}[]=[]
for(const {points} of faces){
  const [a,b,c]=points
  const area=(b[2]-a[2])*(c[0]-a[0])-(b[0]-a[0])*(c[2]-a[2])
  if(area<.03)continue
  const triangle=points.map(local)
  if(triangle.some(([u,,v])=>Math.abs(u)>18.94||v<8.15||v>24.89))continue
  const kind=triangle.every(([,,v])=>v<8.29)?'kerb':'slab'
  tops.push({kind,triangle})
}
assert.equal(tops.filter(p=>p.kind==='slab').length,711*2)
assert.equal(tops.filter(p=>p.kind==='kerb').length,60*2)

// Neighbouring tile edges are inset 3 mm. Weld only their millimetre
// joints, before centimetre contact encoding; leave missing slabs open.
for(const kind of ['slab','kerb']){
  const points=tops.filter(f=>f.kind===kind).flatMap(f=>f.triangle)
  for(const axis of [0,2]){
    points.sort((a,b)=>a[axis]-b[axis])
    for(let start=0;start<points.length;){
      let end=start+1
      while(end<points.length&&points[end][axis]-points[start][axis]<.016)end++
      const centre=(points[start][axis]+points[end-1][axis])*.5
      for(let i=start;i<end;i++)points[i][axis]=centre
      start=end
    }
  }
}
const {rows,parts}=encode(name,tile,tops.map(({kind,triangle})=>({kind,triangle:triangle.map(world)})))
const supports=['southwest-slab','southwest-kerb']
const header=Buffer.from(JSON.stringify({schema:1,name,geometry:atlas.geometry.sha256,
  contact:atlas.contact.sha256,pages:rows,supports,materials:Object.fromEntries(supports.map(k=>[k,'stone']))}))
const length=Buffer.alloc(4)
length.writeUInt32LE(header.length)
const bytes=gzipSync(Buffer.concat([length,header,...parts]),{level:9})
const ref={path,bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')}
const layers=atlas.layers!,item=layers.find(r=>r.path===path)
if(process.argv.includes('--write')){
  if(item)Object.assign(item,ref)
  else layers.push(ref)
  writeFileSync('public/'+path,bytes)
  writeFileSync(file,JSON.stringify(atlas))
}else{
  assert.deepEqual(item,ref)
  assert(bytes.equals(readFileSync('public/'+path)))
}
console.log(JSON.stringify({...ref,triangles:tops.length,pages:rows.length}))
