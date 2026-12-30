// SPDX-License-Identifier: GPL-3.0-only
// Run in engine/. Use the installed contact surface and the actual streamed
// triangle buffers; the authoring .blend and the bare centimetre grid differ.
import assert from 'node:assert/strict'
import {writeFileSync} from 'node:fs'
import {SpatialPages} from '../../../../src/adapters/mapGeometryPages'
import {groundProjection} from '../../../../src/adapters/mapGroundProjection'
import {compile} from '../../../../src/content/compiler'
import {loadSources} from '../../../../src/content/load'
import {surfaceFor} from '../../../../src/content/surface'
const d=compile(loadSources('campus'),'campus'),s=surfaceFor(d)!,a=d.atlas!
const reader=new SpatialPages(a,'.'),facets:number[][]=[]
for(const info of reader.near(-286,94,18)){
  const project=groundProjection(a,s,info.bounds)
  for(const {chunk,fragment,part,position,ink} of reader.blocks(info)){
    if(part[5]||!(ink instanceof Uint8Array))continue
    const {position:p}=project(chunk,fragment,part,position.slice(),ink.slice())
    for(let i=0;i<p.length;i+=9){
      const t=Array.from(p.subarray(i,i+9),(v,j)=>part[1+j%3]+v*part[4])
      if(Math.min(t[0],t[3],t[6])> -282||Math.max(t[0],t[3],t[6])< -291||
        Math.min(t[2],t[5],t[8])>100||Math.max(t[2],t[5],t[8])<88||
        Math.min(t[1],t[4],t[7])>1.5||Math.max(t[1],t[4],t[7])< -1)continue
      if((t[5]-t[2])*(t[6]-t[0])>(t[3]-t[0])*(t[8]-t[2]))facets.push(t)
    }
  }
}
const roots=[]
for(let i=0;i<s.trees.length;i+=6){
  const [x,y,z]=s.trees.subarray(i,i+3)
  if(x> -297&&x< -278&&z>84&&z<110)roots.push([i/6,x,y,z])
}
const cells=Array.from({length:241},(_,j)=>Array.from({length:181},(_,i)=>s.height(-291+i*.05,88+j*.05)))
// The original close-up looks into the awning from below. Stand back
// on the plaza so the five characters clear it at standing eye height.
const road=[113.5,111,108,105,102,100].map(z=>[-296.6,s.height(-296.6,z),z])
assert(facets.length>10&&roots.some(t=>t[0]===5667))
console.log('station',d.version,facets.length,roots,road)
writeFileSync(process.argv[2],JSON.stringify({facets,cells,roots,road}),{flag:'wx'})
