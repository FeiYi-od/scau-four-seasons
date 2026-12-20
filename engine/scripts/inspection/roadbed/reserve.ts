// SPDX-License-Identifier: MIT
// Give independent placement compilers both the changed coarse vertices and
// all four parent vertices of each subdivided contact cell.
import assert from 'node:assert/strict'
import {gunzipSync} from 'node:zlib'
import {readFileSync,writeFileSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {hash} from '../../../src/content/compiler'
import {unpack} from '../../../src/content/surface'
import type {RoadbedSpec} from '../../../src/content/roadbed'
import type {Vec} from '../../../src/content/schema'
import {divisions as n} from '../../../src/content/roadRefinement'
import {trial} from './trial'
import {surfaceFor} from '../../../src/content/surface'

type Entry={row:number;key:string;index:number;width:number;route?:{
  centers:Vec[];outside:[number,number];halfDepth:number
}}
const [out,entries]=process.argv.slice(2).map(p=>resolve(p))
const map=trial(out),s=surfaceFor(map)!,h=s.shape,width=(s.cols-1)*n+1
const packet=readFileSync(join(out,'roadbed.bin.gz'))
const {header}=unpack<{contact:string;geometry:string;roadbed:RoadbedSpec}>(gunzipSync(packet))
assert.equal(header.contact,map.atlas!.contact.sha256)
assert.equal(header.geometry,map.atlas!.geometry.sha256)
const spec=header.roadbed,grid=spec.grid.map(([k])=>k),cells=new Set<number>(),occupied=new Set(grid)
for(const [row] of spec.refine??[]){
  const x=row%width/n,z=Math.floor(row/width)/n
  for(const i of [Math.ceil(x)-1,Math.floor(x)])for(const j of [Math.ceil(z)-1,Math.floor(z)]){
    cells.add(i+j*(s.cols-1))
    const k=i+j*s.cols
    for(const v of [k,k+1,k+s.cols,k+s.cols+1])occupied.add(v)
  }
}
const edgeCells=new Set<number>()
if(spec.edges){
  const placed=surfaceFor(trial(out,true))!,seen=new Set<string>()
  for(const pages of placed.pages.values())for(const page of pages){
    if(page.kind!=='roadbed-edge'||seen.has(page.key))continue
    seen.add(page.key)
    const p=placed.triangles(page)
    for(let t=0;t<p.length;t+=9){
      const x=[p[t],p[t+3],p[t+6]].map(v=>(v-h.x)/h.step)
      const z=[p[t+2],p[t+5],p[t+8]].map(v=>(v-h.z)/h.step)
      for(let i=Math.ceil(Math.min(...x))-1;i<=Math.max(...x);i++)
      for(let j=Math.ceil(Math.min(...z))-1;j<=Math.max(...z);j++){
        const k=i+j*s.cols
        edgeCells.add(i+j*(s.cols-1))
        for(const v of [k,k+1,k+s.cols,k+s.cols+1])occupied.add(v)
      }
    }
  }
}
const overlap=[]
let checked=0,points=0
if(entries){
  const portals=JSON.parse(gunzipSync(readFileSync(entries)).toString())
  assert.equal(portals.geometry,header.geometry)
  assert.equal(portals.contact,header.contact)
  for(const {row,key,index,width,route} of portals.items as Entry[]){
    if(!route)continue
    checked++
    const [dx,dz]=route.outside,[x,y,z]=route.centers.at(-1)!,reach=route.halfDepth+.94
    const path=[...route.centers,[x+reach*dx,y,z+reach*dz]]
    points+=path.length
    // Conservative capsule around every segment. A 2 m grid node can only
    // influence positions within step*sqrt(2) of the node.
    const corners=new Set<number>(),radius=width*.5+h.step*Math.SQRT2
    for(let i=1;i<path.length;i++){
      const [a,,b]=path[i-1],[u,,v]=path[i],m=u-a,l=v-b
      for(const k of occupied){
        const x=h.x+k%s.cols*h.step,z=h.z+Math.floor(k/s.cols)*h.step
        const t=Math.min(1,Math.max(0,((x-a)*m+(z-b)*l)/(m*m+l*l||1)))
        if((x-a-t*m)**2+(z-b-t*l)**2<=radius*radius)corners.add(k)
      }
    }
    if(corners.size)overlap.push({row,key,index,corners:[...corners]})
  }
}
const sorted=(set:Set<number>)=>[...set].sort((a,b)=>a-b)
const manifest={schema:1,sha256:hash(packet),x:h.x,z:h.z,step:h.step,cols:s.cols,grid,
  reserve:sorted(occupied),refinedCells:sorted(cells),edgeCells:sorted(edgeCells),checked,points,overlap}
writeFileSync(join(out,'reserved.json'),JSON.stringify(manifest)+'\n')
console.log({grid:grid.length,refined:cells.size,reserve:occupied.size,checked,points,overlap:overlap.length})
