// SPDX-License-Identifier: MIT
// node --import tsx scripts/inspection/five/retire/check.ts
// Compare the two withdrawals against all other placements in memory.
// This works before integration as well as on the installed campus.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {SpatialPages} from '../../../../src/adapters/mapGeometryPages'
import {compileAtlas} from '../../../../src/content/compileAtlas'
import {SiteCuts,type SiteCut} from '../../../../src/content/siteCuts'

const {meta,surface}=compileAtlas('content/campus/atlas.json','.')
const layers=surface.layers!,existing=layers.cuts!,elevation=layers.elevation!
const pages=new SpatialPages(meta,'.')
const records=[
  ['house15','383469181',2232,430,186,196],
  ['heyuan77','205491391',5362,971,512,392]
] as const
const replacements=records.map(([asset,parcel]):SiteCut=>{
  const data=readFileSync(new URL(asset+'.json',import.meta.url))
  const cut:Pick<SiteCut,'retire'|'physical'|'render'>=JSON.parse(data.toString())
  assert.deepEqual(cut.retire,['campus.plot.'+parcel+'.roof'])
  const live=existing.sites.find(s=>s.asset===asset)
  if(live){
    assert.deepEqual(live.retire,cut.retire)
    // install.py appends the new site's separately reviewed apron edits.
    const site=JSON.parse(readFileSync(new URL('../'+asset+'/site.json',import.meta.url),'utf8'))
    assert.deepEqual(live.render,[...cut.render,...(site.render??[])])
    assert.deepEqual(live.physical,[...cut.physical,...(site.physical??[])])
    assert.ok(!layers.components('campus.plot.'+parcel).some(p=>p.added))
  }
  return {site:asset,asset,sha256:createHash('sha256').update(data).digest('hex'),grid:[],...cut}
})
const retained=existing.sites.filter(s=>!replacements.some(r=>r.asset===s.asset))
const setup=(sites:SiteCut[])=>new SiteCuts(sites,meta.pages,existing.renewal,elevation,layers.fit)
const before=setup(retained),after=setup([...retained,...replacements])
after.verifyRoadbed(layers.roadbed?.spec.render??[])
const allPages=new Map([...surface.pages.values()].flat().map(r=>[r.key,r]))
for(const [index,site] of replacements.entries()){
  const [key,parcel,renderCount,contactCount,roofCount,windowCount]=records[index]
  const host='campus.plot.'+parcel
  const components=elevation.components(host)
  const source=new Map(components.map(p=>[p.id,0]))
  const lod=[0,0,0]
  for(const r of site.render){
    const ref=pages.locate({page:r.page,chunk:r.chunk,sourceFace:r.drop[0][0]})
    const b=pages.blocks(ref)[r.chunk]
    assert.equal(r.fragment,b.fragment)
    assert.equal(r.faces,b.part[0])
    const signed=b.position.slice()
    elevation.adjust(r.page,b.fragment,signed)
    const project=(cuts:SiteCuts,waiting=false)=>{
      const xyz=signed.slice()
      cuts.render(r.page,b.chunk,b.fragment,xyz,waiting)
      layers.roadbed?.render(r.page,b.chunk,b.fragment,xyz)
      if(b.ink instanceof Uint8Array)layers.fit?.render(r.page,b.chunk,b.fragment,xyz,b.ink.slice())
      return xyz
    }
    // A streamed out replacement must leave the same fallback mesh.
    assert.deepEqual(project(after,true),project(before,true))
    const old=project(before),next=project(after)
    for(const [start,count] of r.drop)for(let i=start;i<start+count;i++){
      const part=elevation.component(r.page,r.fragment+i)
      if(part){
        assert.equal(part.host,host)
        source.set(part.id,source.get(part.id)!+1)
      }
      lod[ref.level]++
      const k=i*9
      old.copyWithin(k+3,k,k+3)
      old.copyWithin(k+6,k,k+3)
    }
    // Compare every coordinate, including unchanged roads and neighbours.
    assert.deepEqual(next,old,r.page+'/'+b.chunk)
  }
  for(const part of components){
    assert.equal(source.get(part.id),part.faces,part.id)
    if(part.added){
      assert.equal(before.supersedes(part.id),false)
      assert.equal(after.supersedes(part.id),true)
    }
  }
  assert.equal(components.find(p=>p.role==='roof')?.added,roofCount)
  assert.equal(source.get(host+'.window'),windowCount)
  assert.equal(lod.reduce((a,b)=>a+b,0),renderCount)
  assert.ok(lod.every(n=>n>0))
  let removed=0
  for(const row of site.physical){
    const page=allPages.get(row.id)
    // Already superseded architecture supports are absent after integration.
    if(!page)assert.ok(row.id.startsWith('surface.architecture-entry-')&&existing.sites.some(s=>s.asset===key))
    else assert.equal(page.length,row.faces)
    const ordinal=Float32Array.from({length:row.faces*9},(_,i)=>Math.floor(i/9))
    const keep=new Uint8Array(row.faces).fill(1)
    for(const [start,count] of row.drop){keep.fill(0,start,start+count);removed+=count}
    const original=before.physical(row.id,ordinal.slice())
    const expected=original.filter(n=>!!keep[n])
    assert.deepEqual(after.physical(row.id,ordinal),expected,row.id)
    if(page&&existing.sites.some(s=>s.asset===key)){
      const mounted=surface.triangles(page)
      assert.equal(mounted.length,existing.physical(row.id,new Float32Array(row.faces*9)).length,row.id)
    }
  }
  assert.equal(removed,contactCount)
  console.log(key,{lod,removed,roofCount,windowCount})
}
// Row 148 is the neighbour's dogleg stair alongside Heyuan's NW wall.
const neighbour='campus.plot.1018954948.entry-2'
assert.equal(elevation.components('campus.plot.1018954948').find(p=>p.id===neighbour)?.added,32)
assert.ok(!after.supersedes(neighbour))
