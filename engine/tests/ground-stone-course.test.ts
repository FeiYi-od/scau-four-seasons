// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {SpatialPages} from '../src/adapters/mapGeometryPages'
import {GeometryPlacements} from '../src/adapters/mapGeometryPlacement'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {surfaceFor,type ContactPage} from '../src/content/surface'
import {layCourse,retireSides} from '../src/content/stoneCourse'

const world=compile(loadSources('campus'),'campus'),s=surfaceFor(world)!
const entries=s.layers!.relief!.entries!,plan=entries.spec
const pages=new SpatialPages(world.atlas!,'.')

test('Five / never retire even the first wall on a stale tape or incomplete replacement',()=>{
  const signed=plan.courses!.find(r=>r.kind==='relief-steps-614119155')!
  const wall=entries.retiredWalls.get(signed.wall)!
  assert.equal(wall.length,334)
  // The same wall can have multiple streaming neighbours. Rebuild a small
  // view over the actual archived tape, without detaching the live surface.
  const neighbour=[...new Set([...s.pages.values()].flat())].find(r=>r.kind==='wall-life'&&!r.layer&&r.key!==wall.key)!
  const snapshot=new Map([[0,[wall,neighbour]],[1,[wall]]])
  const view=Object.create(s,{pages:{value:new Map(snapshot)}}) as typeof s
  const removed=new Map<string,ContactPage>()
  const apply=(...bindings:typeof signed[])=>retireSides(view,bindings,entries.sites,removed)
  for(const stale of [
    ()=>apply({...signed,stamp:signed.stamp^1}),
    ()=>apply(signed,{...signed,wall:wall.key+'.missing'}),
    ()=>apply(signed,signed),
    ()=>apply({...signed,count:wall.length-2}),
    ()=>apply({...signed,kind:'relief-steps-0'}),
  ]){
    assert.throws(stale,/Invalid stone contact|Stale course side/)
    assert.equal(removed.size,0)
    assert.deepEqual(view.pages,snapshot)
    assert.deepEqual(view.pages.get(0),[wall,neighbour])
  }
  apply(signed)
  assert.deepEqual([...removed.values()],[wall])
  assert.deepEqual([...view.pages],[[0,[neighbour]]])
})

function pavers(){
  const row=plan.blocks.find(b=>b.course?.spans.some(r=>!r[2]))!
  const ref=pages.locate({page:row.page,chunk:row.chunk,sourceFace:0})
  const block=pages.blocks(ref)[row.chunk],course=row.course!
  const first=course.spans.find(r=>!r[2])![0]
  const ink=block.ink
  assert(ink instanceof Uint8Array)
  return {block,course,first,ink}
}

test('Five / an Agent asking for a retired stone first still checks the raw page',()=>{
  const {block,first}=pavers(),reader=new GeometryPlacements(s,world.atlas!)
  const p=block.position.slice()
  p[9*first+4]++
  assert.throws(()=>reader.edit({...block,position:p},first),/Stale stone course/)
  assert.equal(reader.edit(block,first)?.placement.status,'retired')
})

test('Five / validate both other corner colours and reject overlapping source and destination buffers',()=>{
  const {block,course,first,ink}=pavers()
  const p=block.position.slice(),q=block.part[4]
  for(const lane of [0,4,8]){
    const paint=ink.slice()
    paint[12*first+lane+1]^=1
    assert.throws(()=>layCourse(course,q,p,paint,p.slice()),/Stale stone course/)
  }
  assert.throws(()=>layCourse(course,q,p,ink,p.subarray()),/Invalid stone frame/)
  assert.throws(()=>layCourse(course,q,p,ink.subarray(12),p.slice()),/Invalid stone frame/)
  assert.deepEqual(p,block.position)
  const next=p.slice()
  layCourse(course,q,p,ink,next)
  assert.deepEqual(next.slice(9*first,9*first+3),next.slice(9*first+3,9*first+6))
})
