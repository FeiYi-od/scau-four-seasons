// SPDX-License-Identifier: MIT
// Build the Liuyi placement's reversible grid edits from the published
// mesh. Sample in the native grid, before interpolation or support checks.
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {compile} from '../../../src/content/compiler'
import {loadSources} from '../../../src/content/load'
import {isField,localPoint} from '../../../src/content/pitch'
import {surfaceFor} from '../../../src/content/surface'
import {Rays,type Observation} from '../../qa/support-pages'

const path='scripts/inspection/liuyi/replaced.json'
const spec=JSON.parse(readFileSync(path,'utf8'))
const d=compile(loadSources('campus'),'campus'),s=surfaceFor(d)!,field=d.entities.find(isField)!
assert.equal(spec.geometry,d.atlas!.geometry.sha256)
assert.equal(spec.contact,d.atlas!.contact.sha256)
const {shape:h}=s,sites=s.layers!.cuts!.sites,owner=sites.find(v=>v.asset==='liuyi')!
const source=new Map(owner.grid.map(([i,y])=>[i,y]))
const reserved=new Set(sites.flatMap(v=>v===owner?[]:v.grid.map(([i])=>i)))
for(const [i] of s.layers!.roadbed!.spec.grid)reserved.add(i)
const taps:Observation[]=[],vertices=[]
assert.equal(h.step,2)
for(let z=-718;z<=-534;z+=h.step)for(let x=-334;x<=-234;x+=h.step){
  const i=(x-h.x)/h.step+(z-h.z)/h.step*s.cols
  const [u,,w]=localPoint(field,[x,0,z]),r=Math.hypot(u,Math.max(0,Math.abs(w)-42.195))
  if(r>49.25||r<36&&Math.abs(w)<54.5)continue
  vertices.push({i,w,r,x})
  taps.push({p:[x,s.height(x,z),z],tick:taps.length,part:'feet',faces:[]})
}
new Rays(d,taps,false).read()
const rubber=[0xbb5842,0xc6634b,0xaf4937]
const edits:typeof owner.grid=[],changes={lanes:0,curb:0,apron:0,verge:0}
for(const [n,{i,r,w,x}] of vertices.entries()){
  const faces=taps[n].faces.filter(f=>f.kind===0)
  const has=(y:number,...rgb:number[])=>faces.some(f=>rgb.includes(f.rgb)&&Math.abs(f.y*100-y)<.35)
  // Keep the 10 cm concrete drop and 7 cm red buffer. Leave a full
  // cell behind each goal. The withdrawn basketball surface and old sand
  // triangles no longer hold the grid above the red rubber.
  const before=source.get(i)??s.grid[i]
  let tag:keyof typeof changes,after:number
  if(has(-287,...rubber)){
    tag='lanes'
    after=-287
  }else if(has(-297,0xaba799)){
    // A 2 m cell spans both edges of the concrete. Blend at the
    // inner lip to avoid a sawtooth under the outermost wheel path.
    tag='curb'
    after=-287-Math.max(0,Math.min(10,Math.round(11*(r-46.1))))
  }else if(Math.abs(w)>54.5&&r<36.5&&has(-294,0xab5746)){
    tag='apron'
    // Bring the buffer up to the inner edge over its last metre.
    after=-287-Math.max(0,Math.min(7,Math.round(7*(36.5-r))))
  }else if(r>=47.44&&r<49.25&&before>-293&&w<0&&x>=-275&&x<=-258){
    tag='verge'
    after=Math.min(before,-297+Math.round(10*(r-47.4)))
  }else if(r>=47.44&&r<48.2&&before< -297&&w>83){
    tag='verge'
    after=Math.max(before,-297-Math.round(10*(r-47.4)))
  }else continue
  if(before===after)continue
  // Only blend bare ground in the two abrupt transitions at the
  // concrete edge. Do not adjust the neighbouring grass mesh.
  if(tag==='verge')assert(!faces.length&&taps[n].faces.some(f=>f.kind===4&&f.rgb===0x99b761))
  assert(!reserved.has(i),'Conflicting placement '+i)
  edits.push([i,before,after])
  changes[tag]++
}
if(process.argv.includes('--write')){
  spec.cuts.liuyi.grid=edits
  writeFileSync(path,JSON.stringify(spec)+'\n')
}else{
  assert.deepEqual(spec.cuts.liuyi.grid,edits)
  assert.deepEqual(owner.grid,edits)
  for(const [i,,height] of edits)assert.equal(s.grid[i],height)
}
console.log({compatibility:d.compatibility,vertices:vertices.length,edits:edits.length,changes})
