// SPDX-License-Identifier: MIT
// Separate the soil and the signed treads before the game compiles its
// navigation mesh. Retain the road compiler's samples, including road cuts.
// No portal number or route outcome is an input to the construction.
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {resolve,join} from 'node:path'
import {gunzipSync,gzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
import {compile,hash} from '../../../src/content/compiler'
import {loadSources} from '../../../src/content/load'
import {surfaceFor} from '../../../src/content/surface'
import {Roadbed} from '../../../src/content/roadbed'
import {divisions,RoadRefinement} from '../../../src/content/roadRefinement'
import {readSpatialAsset} from '../../../src/content/compileAtlas'
import {flightCeilings} from './clearance'
import {WaterField} from '../../../src/content/water'

const [root,soil,out]=process.argv.slice(2).map(v=>resolve(v))
if(!root||!soil||!out)throw Error('grade.ts STAGE_WITH_ROADS_AND_STAIRS SOIL.json.gz NEW_OUTPUT')
const table=readFileSync('content/authoring/structures/entrances.json.gz')
const catalog=JSON.parse(gunzipSync(table).toString())
const decoded=gunzipSync(readFileSync(soil),{maxOutputLength:32<<20})
const input=JSON.parse(decoded.toString())
const dataHash=hash(decoded)
assert.equal(dataHash,'e21c0466cfc41177bcab913a3a3836ed67e633dce9509a9645aae8d2265769b9','audit new terrain observations')
assert.equal(input.course,hash(table))
process.chdir(root)
const map=compile(loadSources('campus'),'campus'),s=surfaceFor(map)!,a=map.atlas!,h=s.shape
const parent=s.layers!.roadbed!,water=WaterField.for(map,s)
const roads=s.roads!,base=parent.file!
assert.equal(input.source,a.source)
assert.equal(catalog.geometry,a.geometry.sha256)
assert.equal(catalog.contact,a.contact.sha256)
assert.deepEqual(input.origin,[h.x,h.z])
assert.equal((s.cols-1)*divisions+1,input.pitch)
assert.equal(input.step*divisions,h.step)
const spec=structuredClone(parent.spec)
const fixed=new Set([...(s.layers?.cuts?.sites??[]).flatMap(q=>q.grid.map(r=>r[0])),...spec.grid.map(r=>r[0])])
const locks=new Set(spec.refine?.map(r=>r[0]))
const previousRoots=new Set(spec.roots.map(r=>r[0]))
const coverage=new Map<number,{height:number;part:string}>()
const toIndex=(v:number,ref:number)=>(v-ref)/input.step
// Rasterise exact active triangular tops. Only the *same* top plane, present
// both in the pinned original and this layer, may vacate a coarse sample.
for(const p of new Set([...s.pages.values()].flat())){
  if(!p.layer)continue
  const part=s.layers!.source(p.key)?.component?.id
  if(!part||!part.includes('.entry-'))continue
  const t=s.triangles(p)
  for(let k=0;k<t.length;k+=9){
    const ax=toIndex(t[k],h.x),az=toIndex(t[k+2],h.z)
    const bx=toIndex(t[k+3],h.x)-ax,bz=toIndex(t[k+5],h.z)-az
    const cx=toIndex(t[k+6],h.x)-ax,cz=toIndex(t[k+8],h.z)-az
    const det=bx*cz-bz*cx
    assert.ok(Math.abs(det)>.0001)
    const loI=Math.ceil(ax+Math.min(0,bx,cx)),hiI=Math.floor(ax+Math.max(0,bx,cx))
    const loJ=Math.ceil(az+Math.min(0,bz,cz)),hiJ=Math.floor(az+Math.max(0,bz,cz))
    for(let i=loI;i<=hiI;i++)for(let j=loJ;j<=hiJ;j++){
      const u=((i-ax)*cz-(j-az)*cx)/det,v=((j-az)*bx-(i-ax)*bz)/det
      if(u< -1e-6||v< -1e-6||u+v>1.000001)continue
      const height=t[k+1]*(1-u-v)+u*t[k+4]+v*t[k+7],id=i+j*input.pitch
      if(height>(coverage.get(id)?.height??-Infinity))coverage.set(id,{height,part})
    }
  }
}
assert.ok(coverage.size,'Missing surveyed entry surfaces')
type Sample=[number,number|null,number,number,number|null,number[]]
const stats:Record<string,number>={}
const skip=(tag:string)=>{stats[tag]=(stats[tag]??0)+1;return false}
const witnesses=[],updated=new Set<number>(),refined=new Set<number>()
const grid=s.grid.slice(),cols=s.cols
function status(id:number){
  const i=id%input.pitch,j=Math.floor(id/input.pitch)
  const l=Math.floor(i/divisions),m=Math.floor(j/divisions),k=m*cols+l
  const x=h.x+input.step*i,z=h.z+input.step*j
  const point=Math.round(i/divisions)+cols*Math.round(j/divisions)
  const cells=[k]
  if(i%divisions===0)cells.push(k-1)
  if(j%divisions===0)cells.push(...cells.map(c=>c-cols))
  return {i,j,k,x,z,cells,point}
}
function safe({point,x,z,cells}:ReturnType<typeof status>){
  if((s.wet[point>>3]&(1<<(point&7)))||water.at(x,z)||roads.bridge(x,z)||roads.nearDeck(x,z))return skip('shore-or-deck')
  for(const k of cells){
    if(s.omitted(k-Math.floor(k/cols)))return skip('omitted')
    if([k,k+1,k+cols,k+cols+1].some(n=>fixed.has(n)))return skip('independent-road')
  }
  return true
}
// A tread is a solid stone, not an isolated floating face. Use the
// survey's true terminal cross-section on both sides of its front edge.
// These are signed dimensions from 门外坡脚 and the original sill survey.
type Portal={row:number;status:string;approach?:{edge:number[];width:number;y:number;transition?:number}
  route:{outside:number[];centers:number[][]}}
const ledger=new Map((catalog.items as Portal[]).filter(r=>r.approach&&r.status==='exterior').map(e=>[e.row,e]))
const soften=(v:number)=>v<=0?0:v>=1?1:v*v*(3-2*v)
function shoulder(doors:number[],x:number,z:number,soil:number){
  let value=Infinity
  for(const id of doors){
    const e=ledger.get(id)
    if(!e)continue
    const a=e.approach!,[u,v]=e.route.outside
    const dx=x-a.edge[0],dz=z-a.edge[1]
    const along=dx*u+dz*v,across=Math.abs(dz*u-dx*v)-a.width/2
    const depth=Math.min(1.12,a.transition??.9)
    const blend=soften((.52-across)/.55)*soften((along+depth)/Math.min(.46,depth*.65))*soften((1.4-along)/1.05)
    if(!blend)continue
    const target=a.y*100-Math.max(0,along)*1.4
    if(along>=0&&Math.abs(target-soil)>35)continue
    value=Math.min(value,soil+blend*(target-soil))
  }
  return Number.isFinite(value)?value:soil
}
// A second, higher road or terrace can occupy the same XZ as an old
// threshold. Retain that entire cross-section pending a source-level
// decision. Never grade a neighbouring floor down into the doorway.
const separate=new Set<number>()
for(const [id,top,ground,,,doors] of input.rows as Sample[]){
  if(top!==null)continue
  const {x,z}=status(id)
  for(const key of doors){
    const e=ledger.get(key)
    if(!e)continue
    const a=e.approach!,[u,v]=e.route.outside,dx=x-a.edge[0],dz=z-a.edge[1]
    const along=dx*u+dz*v,across=Math.abs(dz*u-dx*v)
    if(along<0||along>.98||across>Math.min(.62,a.width/2))continue
    if(Math.abs(ground-1000*a.y)>350||Math.abs(s.height(x,z)-a.y)>.55)separate.add(key)
  }
}
const ceilings=flightCeilings(s),superseded=new Set(s.layers?.cuts?.renewal?.entries.map(e=>e.row))
const accepted=new Map<number,number>()
for(const [id,top,ground,,,doors] of input.rows as Sample[]){
  const surface=coverage.get(id)
  const removed=top!==null&&!surface&&doors.every(key=>superseded.has(key))
  if(!removed&&doors.some(key=>separate.has(key)||superseded.has(key))){skip('different-grade');continue}
  if(!removed&&top!==null&&(!surface||Math.abs(top-surface.height*1000)>8))continue
  const spot=status(id)
  const {k,i,j,x,z}=spot
  const approach=removed?ground/10:shoulder(doors,x,z,ground/10)
  if(top===null&&Math.abs(approach-ground/10)<1.5)continue
  if(!safe(spot))continue
  const after=Math.min(Math.round(approach),top===null||removed?Infinity:Math.floor(top/10-2),ceilings.get(id)??Infinity)
  accepted.set(id,after)
  if(i%divisions||j%divisions)continue
  const before=s.grid[k]
  if(Math.abs(10*before-(top??ground))>(removed?21:6)){skip('other-support');accepted.delete(id);continue}
  if(after===before)continue
  updated.add(k)
  grid[k]=after
  spec.grid.push([k,before,after])
  witnesses.push({id,x,z,part:surface?.part,doors,top,ground,before,after})
}
const extra=new Set<number>()
for(const [id,after] of ceilings){
  if(accepted.has(id)||locks.has(id))continue
  const spot=status(id)
  if(!safe(spot))continue
  const {i,j,k,x,z}=spot
  extra.add(id)
  accepted.set(id,after)
  if(i%divisions||j%divisions)continue
  const before=s.grid[k]
  if(after>=before)continue
  updated.add(k)
  grid[k]=after
  spec.grid.push([k,before,after])
  witnesses.push({id,x,z,part:'renewal',before,after})
}
const touches=(cells:number[])=>cells.some(k=>[k,k+1,k+cols,k+cols+1].some(v=>updated.has(v)))
const targets:Sample[]=input.rows.slice()
for(const id of extra)targets.push([id,null,0,0,null,[]])
for(const [id,top,ground]of targets){
  if(locks.has(id)||refined.has(id))continue
  const spot=status(id),{i,j,x,z,cells}=spot
  if(!(i%divisions||j%divisions))continue
  const target=accepted.get(id)
  if(target==null&&(top!==null||!touches(cells)||!safe(spot)))continue
  const delta=Math.round((target??ground/10)-s.height(x,z,grid)*100)
  if(Math.abs(delta)<3)continue
  if(Math.abs(delta)>250){skip('vertical-discontinuity');continue}
  ;(spec.refine??=[]).push([id,delta])
  refined.add(id)
}
for(const rows of [spec.grid,spec.refine!])rows.sort((a,b)=>a[0]-b[0])
const fine=new RoadRefinement(s,spec.refine!)
function revised(x:number,z:number){
  const a=(x-h.x)/h.step,b=(z-h.z)/h.step,k=Math.floor(a)+cols*Math.floor(b),u=a%1,v=b%1
  return s.height(x,z,grid)+.01*(fine.offset(k,u,v)-(parent.grade?.offset(k,u,v)??0))
}
// A tree attached to terrain keeps its original stem depth. Trees on a
// planter or a different floor are never snapped to a flight below them.
for(let i=0;i<s.trees.length;i+=6){
  if(previousRoots.has(i/6))continue
  const x=s.trees[i],z=s.trees[i+2]
  if(!s.inBounds(x,z,.01))continue
  const y=s.height(x,z),before=Math.round(s.trees[i+1]*100),dy=Math.round((revised(x,z)-y)*100)
  if(dy&&Math.abs(.01*before-y)<.12)spec.roots.push([i/6,before,before+dy])
}
spec.roots.sort((a,b)=>a[0]-b[0])
// Preserve every independently signed road edge triangle and its WSP
// binding. Only the grid, root and refinement arrays can change here.
const original=gunzipSync(readSpatialAsset(base,root))
const end=4+original.readUInt32LE()
const meta=JSON.parse(original.subarray(4,end).toString())
assert.equal(meta.name,'roadbed')
assert.equal(meta.geometry,a.geometry.sha256)
assert.equal(meta.contact,a.contact.sha256)
assert.deepEqual(meta.roadbed,parent.spec)
const header=Buffer.from(JSON.stringify({...meta,roadbed:spec}))
const size=Buffer.alloc(4);size.writeUInt32LE(header.length)
const bytes=gzipSync(Buffer.concat([size,header,original.subarray(end)]),{level:9})
const ref={path:base.path,sha256:hash(bytes),bytes:bytes.length}
new Roadbed(spec,a.navigation!.sha256,ref,a.pages)
const summary={parent:base.sha256,ceilings:ceilings.size,extra:extra.size,verified:accepted.size,samples:updated.size,refinements:refined.size,
  roots:spec.roots.length-previousRoots.size,ref,stats}
const proof={schema:1,separate:[...separate].sort((a,b)=>a-b),source:a.source,geometry:a.geometry.sha256,contact:a.contact.sha256,dataHash,
  compiledFrom:map.version,summary,witnesses,refinements:spec.refine!.filter(([id])=>refined.has(id))}
mkdirSync(out)
writeFileSync(join(out,'roadbed.bin.gz'),bytes)
writeFileSync(join(out,'proof.json'),JSON.stringify(proof)+'\n')
writeFileSync(join(out,'ref.json'),JSON.stringify(ref)+'\n')
console.log(summary)
