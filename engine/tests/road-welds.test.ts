// SPDX-License-Identifier: GPL-3.0-only
import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {compileAtlas} from '../src/content/compileAtlas'
import {SpatialPages} from '../src/adapters/mapGeometryPages'
import {groundProjection,originalFace} from '../src/adapters/mapGroundProjection'
import {bakeRoadStages} from '../scripts/inspection/sitefit/bakeRoadWelds'
import {roadCourses} from '../src/view/grounds/roadCourses'
import {activeRoads,roadSurfaces} from '../src/view/roads'
import {roadWelds,composeWelds,weldStamp} from '../src/view/grounds/roadWelds'
import built from '../src/view/grounds/roadWelds.json'
import transfers from '../src/view/grounds/roadCourses.json'

const {meta:atlas,surface:s}=compileAtlas('content/campus/atlas.json')
const pages=new SpatialPages(atlas,'.'),active=activeRoads(atlas)
const raw=roadSurfaces(atlas),live=roadSurfaces(atlas,true,s)
const source=(page:string)=>pages.locate({page,chunk:0,sourceFace:0})

test('Road welds / reproduce from addresses, validate every incident owner after the full projection',()=>{
  const {stats,plan}=bakeRoadStages(built.frames.slice().reverse())
  assert.equal(JSON.stringify(plan)+'\n',readFileSync('src/view/grounds/roadWelds.json','utf8'))
  assert.deepEqual(stats,{corners:83,faces:71,edges:77,stations:14,checked:[4,4,1]})
  assert.deepEqual([plan.owners.length,plan.probes.length],[10,72])
})

test('Road welds / live projection preserves panel and pick ordinals, parental ink, XZ, and draw budgets',()=>{
  const bed=s.grid.slice(),seen=new Set<string>()
  let moved=0
  for(const page of built.pages){
    const ref=source(page),before=groundProjection(atlas,s,ref.bounds,raw),after=groundProjection(atlas,s,ref.bounds)
    assert.equal(raw.reserve(page),live.reserve(page))
    for(const b of pages.blocks(ref)){
      const {part,chunk,fragment,ink}=b
      if(part[5]||!(ink instanceof Uint8Array))continue
      const a=before(chunk,fragment,part,b.position.slice(),ink.slice())
      const c=after(chunk,fragment,part,b.position.slice(),ink.slice())
      const plan=built.frames.find(f=>f.page===page&&f.chunk===chunk)
      for(const [i,old,next] of plan?.ties??[]){
        assert.equal(i%3,1)
        assert.equal(Math.abs(next-old),1)
        assert.equal(a.position[i],old)
        assert.equal(c.position[i],next)
        const id=Math.floor(i/9)
        assert.equal(originalFace(id,part[0],c.parents),id)
        assert.equal(Buffer.from(ink.subarray(id*12,id*12+4)).toString('hex'),'797b7705')
        seen.add(page+'/'+chunk+'/'+id)
        a.position[i]=next
        moved++
      }
      assert.deepEqual(c,a,page+'/'+chunk)
    }
  }
  assert.deepEqual([moved,seen.size],[43,39])
  assert.deepEqual(s.grid,bed)
})

test('Road welds / decline a changed local cell, missing source or ownership conflict without masking the old parcel',()=>{
  const applied=roadWelds(atlas,s,active)
  assert.equal(applied.length-active.length,5)
  const porch=active.find(c=>c.page==='ebaa24b3cd0f89a1'&&c.chunk===4)!
  const merged=applied[active.indexOf(porch)]
  assert.equal(merged.panels,porch.panels)
  assert.equal(porch.ties,undefined)
  assert.equal(merged.ties!.length,8)
  const face=porch.panels![0][0]
  const conflict={...built.frames.find(f=>f.page===porch.page&&f.chunk===4)!,ties:[[face*9+1,0,1]]}
  assert.throws(()=>composeWelds(active,[conflict]),/Claimed/)
  assert.equal(roadWelds({...atlas,pages:atlas.pages.filter(row=>row[11]!==built.pages[0])},s,active),active)
  const layers=atlas.layers!.filter(l=>l.path!==s.layers!.fit!.file.path)
  assert.equal(roadWelds({...atlas,layers},s,active),active)
  const unmounted=atlas.layers!.filter(l=>l.path!==s.layers!.relief!.file.path)
  const detached=Object.assign(Object.create(s),{layers:{...s.layers,relief:undefined}})
  assert.equal(roadWelds({...atlas,layers:unmounted},s,active),active)
  assert.equal(roadWelds(atlas,detached,active),active)
  const missing=active.filter(c=>c!==porch)
  assert.equal(roadWelds(atlas,s,missing),missing)
  const h=s.shape,[u,v]=built.probes[0],grid=s.grid.slice()
  const other=Object.assign(Object.create(s),{grid})
  grid[0]++
  assert.equal(weldStamp(other,built,active),built.stamp)
  grid[Math.floor((u/2000-h.x)/h.step)+s.cols*Math.floor((v/2000-h.z)/h.step)]++
  assert.equal(roadWelds(atlas,other,active),active)
  for(const f of built.frames){
    const b=pages.blocks(source(f.page))[f.chunk],p=b.position.slice()
    p[f.ties.at(-1)![0]]++
    const copy=p.slice()
    assert.throws(()=>live.stitch(f.page,f.chunk,b.part,p),/Stale road seam/)
    assert.deepEqual(p,copy)
  }
})

test('Road welds / no transferred L1 or L2 corner shares a welded XZ in the affected host cells',async()=>{
  const locations=new Set<string>()
  for(const f of built.frames){
    const b=pages.blocks(source(f.page))[f.chunk],[,x,,z,q]=b.part
    for(const [i] of f.ties)locations.add([Math.round((x+b.position[i-1]*q)*2000),Math.round((z+b.position[i+1]*q)*2000)].join())
  }
  assert.equal(locations.size,14)
  // Reuse the production packet decoder on only the signed source cells,
  // avoiding a campus-wide build. Dynamic returns were checked above as
  // projected WSP children before any donor is retired.
  const hosts=transfers.hosts.filter(h=>built.pages.includes(atlas.pages[h.host][11]))
  const data=new Map<string,ArrayBuffer>()
  const packets=hosts.map(h=>{
    const path=String(h.host),raw=Uint8Array.from(Buffer.from(h.data,'base64'))
    data.set(path,raw.buffer)
    return {path,rows:[[h.host,h.count,raw.byteLength,...h.donors]]}
  })
  const stream=roadCourses(atlas,s,{...transfers,retained:[],packets},async key=>data.get(key)!)!
  let count=0
  for(const page of built.pages){
    for(const {page:donor,points,faces,x,z} of (await stream.load(page))!){
      assert(source(donor).level>0)
      for(let j=0;j<points.length;j+=4)
        assert(!locations.has([x*2000+points[j],z*2000+points[j+2]].join()))
      count+=faces.length/5
    }
  }
  assert.equal(count,765)
})
