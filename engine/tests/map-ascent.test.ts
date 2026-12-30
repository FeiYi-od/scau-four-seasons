// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import test from 'node:test'
import {gunzipSync,gzipSync} from 'node:zlib'
import {compileAtlas} from '../src/content/compileAtlas'
import {assertLayerPayload} from './map-source'
import {GeometryPlacements} from '../src/adapters/mapGeometryPlacement'
import {Openings} from '../src/content/openings'
import {ascentStack,buildAscent} from '../scripts/inspection/ascent/build'
import {courses} from '../scripts/inspection/ascent/walk'
import {openings} from '../scripts/inspection/ascent/portals'

test('HS17 supersedes the four interim openings without changing the bridge or training stairs',()=>{
  const {meta,surface}=compileAtlas('content/campus/atlas.json')
  const {proof,data,atlas,faces,bytes,mounted}=buildAscent()
  assert.deepEqual(atlas.layers,meta.layers)
  assert.deepEqual(data.layers?.relief?.file,surface.layers?.relief?.file)
  if(surface.layers?.relief)assert.notEqual(data.layers?.relief,surface.layers.relief)
  assert.ok(data.roads&&surface.roads)
  assert.notEqual(data.roads,surface.roads)
  assert.notEqual(data.roads.cost.buffer,surface.roads.cost.buffer)
  assert.deepEqual(data.roads.meta.roads,surface.roads.meta.roads)
  // Keep a failing TAP run from expanding both six-million-cell buffers.
  const live=surface.roads.cost
  if(Buffer.compare(data.roads.cost,live)){
    const i=data.roads.cost.findIndex((v,i)=>v!==live[i])
    assert.fail('Ascent road cost at cell '+i+': '+data.roads.cost[i]+' != '+live[i])
  }
  assert.deepEqual(data.roads.cost,surface.roads.cost)
  assert.deepEqual(data.roads.portals,surface.roads.portals)
  assert.deepEqual(data.roads.walk,surface.roads.walk)
  const index=new GeometryPlacements(data,atlas)
  const dorm=data.layers!.cuts!.sites.find(s=>s.asset==='hs17')!
  assert.ok(dorm)
  assert.equal(data.layers?.openings,undefined)
  assert.deepEqual(openings.boxes.map(b=>b[3]),[196,198,211,213])
  const installed=meta.layers!.find(r=>r.path===proof.ref.path)!
  assert.deepEqual(mounted,installed)
  assertLayerPayload(installed,proof.ref,bytes)
  assert.equal(faces.filter(f=>['bridge','training','glass','threshold'].includes(f.kind)).length,132)
  assert.equal(faces.filter(f=>f.kind==='threshold').length,0)
  assert.equal(faces.filter(f=>f.kind.startsWith('r78-')).length,1419)
  let survivors=0
  for(const [id,,start] of openings.boxes){
    for(let i=start;i<start+12;i++){
      const hit=index.contact({id,sourceFace:i})
      assert.equal(hit.retired,true)
      assert.equal(hit.activeTriangle,null)
      assert.equal(hit.placement?.sha256,dorm.sha256)
    }
    // The neighbours can also be withdrawn by the complete wing
    // replacement. The remaining tower must retain reversible addresses.
    const cuts=data.layers!.cuts!.all.flatMap(site=>site.physical.filter(row=>row.id===id))
    const remaining=cuts[0].faces-cuts.flatMap(row=>row.drop).reduce((n,[,count])=>n+count,0)
    assert.throws(()=>index.contact({id,activeFace:remaining}),/geometry-contact-out-of-range/)
    for(let activeFace=0;activeFace<remaining;activeFace++){
      const live=index.contact({id,activeFace})
      assert.ok(live.activeTriangle)
      assert.equal(index.contact({id,sourceFace:live.sourceFace}).activeFace,activeFace)
      survivors++
    }
  }
  assert.equal(survivors,14)
  assert.equal(faces.filter(f=>f.kind==='bridge').length,52)
  assert.equal(faces.filter(f=>f.kind==='training').length,78)
  assert.ok(data.levels(251.4,557.78).some(l=>l.id.startsWith('surface.ascent-training.')))
  assert.ok(data.levels(-8,563.11).some(l=>l.id.startsWith('surface.ascent-bridge.')))
  assert.ok(data.levels(-3,563.11).some(l=>l.id.startsWith('surface.architecture-roof-')))
})

test('Ascent keeps the signed stack only for an exact authored payload, independent of gzip encoding',()=>{
  const path='campus/ascent.bin.gz',body=Buffer.from('bridge training glass '.repeat(100))
  const file=(path:string,b:Buffer)=>({path,bytes:b.length,sha256:createHash('sha256').update(b).digest('hex')})
  const installed=gzipSync(body,{level:0}),old=file(path,installed),fresh=file(path,gzipSync(body,{level:9}))
  const base=file('campus/architecture.bin.gz',body),fit=file('campus/sitefit.bin.gz',body)
  const relief=file('campus/relief.bin.gz',body),stack=[base,old,fit,relief]
  const load=(r:typeof old)=>r===old?gunzipSync(installed):Buffer.from(r.path)
  const same=ascentStack(stack,relief.path,fresh,body,load)
  assert.notEqual(old.sha256,fresh.sha256)
  assert.deepEqual(same.refs,stack)
  assert.equal(same.mounted,old)
  assert.equal(same.packets[1],body)

  const changed=Buffer.from(body)
  changed[changed.length-1]^=1
  const next=file(path,gzipSync(changed))
  const replacement=ascentStack(stack,relief.path,next,changed,load)
  assert.deepEqual(replacement.refs,[base,next,fit])
  assert.equal(replacement.mounted,next)
  assert.equal(replacement.packets[1],changed)
  const initial=ascentStack([base,fit,relief],relief.path,fresh,body,load)
  assert.deepEqual(initial.refs,[base,fit,fresh])
  assert.deepEqual(stack,[base,old,fit,relief])
})

test('opening metadata rejects stale spans, overlapping boxes and non-building pages',()=>{
  const file={path:'campus/ascent.bin.gz',bytes:20,sha256:'0'.repeat(64)}
  const stale=new Openings(openings,file)
  assert.throws(()=>stale.mount([]),/Opening page/)
  const boxes=openings.boxes
  assert.throws(()=>new Openings({...openings,boxes:[boxes[0],boxes[0]]},file),/overlapping/)
  for(const [id,count,start,wall] of [boxes[0]]){
    assert.throws(()=>new Openings({...openings,boxes:[[id,count,count-11,wall]]},file),/opening/)
    assert.throws(()=>new Openings({...openings,boxes:[[id.replace('building','floor'),count,start,wall]]},file),/opening/)
  }
})

test('ascent routes begin outside and retain the full climb from each ground entrance',()=>{
  const list=courses()
  assert.equal(new Set(list.map(r=>r.id)).size,list.length)
  for(const c of list){
    assert.ok(c.points.length>1)
    assert.ok(c.points.every(v=>v.length===3&&v.every(Number.isFinite)))
    assert.ok(Math.max(...c.points.map(v=>v[1]))>c.points[0][1]+2)
    if(c.id.startsWith('hs')){
      assert.deepEqual(c.points[0],[-1008,6.32,-385])
      assert.ok(c.points.length>37)
    }
  }
})

test('college entry requires the reviewed rigid stair and preserves both public doorstep routes',async()=>{
  const {flightCourses,flights}=await import('../scripts/inspection/ascent/flights')
  const reader=(ys:number[])=>(page:string,chunk:number,sourceFace:number,kind:string)=>({red:0,face:{
    page,chunk,sourceFace,kind,triangle:ys.map((y,i):[number,number,number]=>[i,y,-2])
  }})
  assert.equal(flights(reader([5.078,5.33,4.972])),undefined)
  assert.throws(()=>flights(reader([5.388,5.388,4.972])),/college-datum/)
  assert.throws(()=>flights(reader([5.388,5.388,5.388])),/flight-count/)
  const [college,library]=flightCourses()
  assert.equal(college.id,'sx5')
  assert.equal(library.id,'lib1')
  assert.equal(college.points.length,22)
  assert.ok(Math.abs(college.points.at(-1)![1]-21.166)<.001)
  assert.equal(library.points.at(-1)![1],8.75)
})
