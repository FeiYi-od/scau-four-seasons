// SPDX-License-Identifier: MIT
import {readFileSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {gunzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
import {compile,hash} from '../../../../src/content/compiler'
import {loadSources} from '../../../../src/content/load'
import {surfaceFor} from '../../../../src/content/surface'
import {mapComponents} from '../../../../src/adapters/mapComponents'
import {SpatialPages} from '../../../../src/adapters/mapGeometryPages'

process.chdir(resolve(process.argv[2]))
const read=(file:string)=>JSON.parse(readFileSync(file,'utf8'))
const d=compile(loadSources('campus'),'campus')
const proof=read('dorm9-proof.json'),asset=d.models.dorm9
const page=readFileSync('content/authoring/dorm9.json.gz')
assert.equal(hash(page),proof.signatures['components.json.gz'])
assert.equal(hash(readFileSync('content/packs/campus.dorm9.json')),proof.signatures['pack.json'])
assert.equal(hash(readFileSync('dorm9-path.json')),proof.signatures['path.json'])
const catalog=JSON.parse(gunzipSync(page).toString())
const keys=new Set(catalog.objects.map((o:{id:string})=>o.id))
assert.equal(keys.size,1559)
assert.equal(proof.sha256,asset.sha256)
assert.equal(catalog.glbSHA256,asset.sha256)
assert.equal(catalog.packet,proof.packet)
assert.equal(catalog.parcel,'205502451')
const installed=mapComponents(d,{schema:1,site:'TS-021',limit:1})
assert.ok(installed.available&&installed.total===keys.size)
const seats=mapComponents(d,{schema:1,site:'205502451',room:'305',role:'seat'})
assert.ok(seats.available&&seats.total===4)
for(const item of seats.items){
  assert.equal(item.binding.host,item.source.previewHost)
  assert.deepEqual(item.binding.capabilities,[])
  assert.deepEqual(item.source.contacts,[item.binding.host])
}
const surf=surfaceFor(d)!,cuts=surf.layers!.cuts!
const site=cuts.sites.find(s=>s.asset==='dorm9')!
assert.deepEqual(site,proof.placement)
assert.equal(site.sha256,asset.sha256)
assert.equal(site.grid.length,0)
assert.ok(cuts.supersedes('campus.plot.205502451.roof'))
const pages=new SpatialPages(d.atlas!,'.')
let retired=0,adjusted=0
for(const {page,chunk,drop,lower} of site.render){
  const block=pages.blocks(pages.locate({page,chunk,sourceFace:drop[0][0]}))[chunk]
  const p=block.position.slice()
  surf.layers?.elevation?.adjust(page,block.fragment,p)
  assert.ok(cuts.render(page,chunk,block.fragment,p))
  surf.layers?.roadbed?.render(page,chunk,block.fragment,p)
  for(const [vertex,old,next]of lower){
    assert.equal(block.position[3*vertex+1],old)
    assert.equal(p[3*vertex+1],next)
    adjusted++
  }
  for(const [i,n]of drop){
    for(let j=i*9;j<(i+n)*9;j+=9){
      assert.ok(p.subarray(j,j+6).every((v,k)=>v===p[j+k+3]))
    }
    retired+=n
  }
}
assert.equal(adjusted,proof.approachDigest?29:0)
assert.equal(retired,proof.faces)
assert.equal(retired,proof.approachDigest?74646:73805)
if(proof.approachDigest){
  // Legacy elevated paving which used to cross the original by 18.6 cm.
  const page='b0788cc09005782e',chunk=5,sourceFace=733
  const row=site.render.find(r=>r.page===page&&r.chunk===chunk)
  assert.ok(row?.drop.some(([first,n])=>sourceFace>=first&&sourceFace<first+n))
}
assert.equal(site.physical.flatMap(r=>r.drop).reduce((n,r)=>n+r[1],0),5251)
const courses=['dorm9','dorm9.west','dorm9.east'].map(id=>{
  const r=read(id+'-walk.json')
  assert.equal(r.version,d.version)
  assert.ok(r.ok&&r.stage==='return'&&r.longestAir===0&&r.steps===r.trace.length)
  assert.equal(r.marks.length,id==='dorm9'?235:351)
  return {id,distance:r.distance,ticks:r.steps,checks:r.marks.length,delta:r.delta}
})
const cameras=read('checks/dorm9/picks.json')
assert.deepEqual(cameras.map((s:{name:string})=>s.name),['front','west','door','room','desk','balcony','bag','wide'])
const shots=[]
for(const camera of cameras){
  assert.equal(camera.version,d.version)
  assert.ok(camera.hits.length)
  const file='checks/dorm9/'+camera.name+'.jpg'
  for(const {glb,point} of camera.hits){
    assert.equal(glb.sha256,asset.sha256)
    const found=mapComponents(d,{schema:1,hit:{point,glb}})
    assert.ok(found.available&&found.total===1&&found.items[0].id===glb.sourceId)
    assert.ok(keys.has(glb.sourceId)&&catalog.batches[glb.node].includes(glb.sourceId))
  }
  shots.push({file,sha256:hash(readFileSync(file)),hits:camera.hits.length})
}
const result={version:d.version,asset,retired,courses,shots}
writeFileSync('dorm9-report.json',JSON.stringify(result,null,2)+'\n')
console.log(d.version,asset.sha256,shots.length,courses.length)
