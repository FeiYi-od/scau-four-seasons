// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import {compileAtlas} from '../src/content/compileAtlas'
import {assertLayerPayload} from './map-source'
import {GeometryPlacements} from '../src/adapters/mapGeometryPlacement'
import {Openings} from '../src/content/openings'
import {buildAscent} from '../scripts/inspection/ascent/build'
import {courses} from '../scripts/inspection/ascent/walk'
import {openings} from '../scripts/inspection/ascent/portals'

test('only the reviewed west corridor boxes retire, with stable active and source face addressing',()=>{
  const {meta}=compileAtlas('content/campus/atlas.json')
  const {proof,data,atlas,faces,bytes}=buildAscent()
  const index=new GeometryPlacements(data,atlas)
  assert.equal(proof.portals.length,4)
  assert.deepEqual(proof.portals.map(p=>p.index),[196,198,211,213])
  const installed=meta.layers!.find(r=>r.path===proof.ref.path)!
  assertLayerPayload(installed,proof.ref,bytes)
  assert.equal(faces.filter(f=>['bridge','training','glass','threshold'].includes(f.kind)).length,140)
  assert.equal(faces.filter(f=>f.kind.startsWith('r78-')).length,1419)
  for(const {centre:[x,h,z],id,start,faces:n,sources} of proof.portals){
    assert.ok(sources.length>0)
    assert.equal(n,12)
    for(let i=start;i<start+n;i++){
      const hit=index.contact({id,sourceFace:i})
      assert.equal(hit.retired,true)
      assert.equal(hit.activeTriangle,null)
      assert.equal(hit.placement?.sha256,proof.ref.sha256)
    }
    for(const sourceFace of [start-1,start+n]){
      const hit=index.contact({id,sourceFace})
      assert.equal(hit.retired,false)
      assert.ok(hit.activeTriangle)
      assert.equal(index.contact({id,activeFace:hit.activeFace!}).sourceFace,sourceFace)
    }
    for(let j=-4;j<=4;j++){
      const levels=data.levels(x-.07,z+j*.13)
      assert.ok(levels.some(r=>r.id.startsWith('surface.ascent-threshold.')&&Math.abs(r.y-h+.02)<.001))
    }
  }
  assert.equal(faces.filter(f=>f.kind==='bridge').length,52)
  assert.equal(faces.filter(f=>f.kind==='training').length,78)
  assert.ok(data.levels(251.4,557.78).some(l=>l.id.startsWith('surface.ascent-training.')))
  assert.ok(data.levels(-8,563.11).some(l=>l.id.startsWith('surface.ascent-bridge.')))
  assert.ok(data.levels(-3,563.11).some(l=>l.id.startsWith('surface.architecture-roof-')))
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
