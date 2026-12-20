// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {assemble,inspect,levels,play,build,preview} from '../scripts/qa/assembly'
import {ready} from '../src/kernel/physics'

await ready()
for(const [grade,rise] of [[.12,3.24],[-.12,2.72],[.21,4.05],[0,3],[.23,4.2],[-.23,2.7]]){
  test('assembly / '+grade+' grade, '+rise+' m between floors',()=>{
    const a=assemble(grade,rise),{well,entrance}=a
    const {compatibility,version,...compiled}=build(a)
    const {version:ephemeral,...browser}=preview(a)
    assert.deepEqual(JSON.parse(JSON.stringify(browser)),JSON.parse(JSON.stringify(compiled)))
    const m=inspect(a)
    assert.deepEqual(m.issues,[])
    assert(m.visual<.002&&m.contact<.002)
    const lobby=levels(a,0,entrance+2)
    assert.deepEqual(lobby,[[10*grade,'lower.entry'],[10*grade+rise,'upper.entry']])
    const middle=(well.s[0]+well.s[1])/2+.06
    assert.equal(levels(a,3,middle).length,2)
    const opening=levels(a,0,middle)
    assert.equal(opening.length,1)
    assert.match(opening[0][1],/^tread\./)
    for(const route of ['walk','drive','down','edge'] as const){
      const t=play(a,route),s=-t.end[2]
      const target=route==='walk'||route==='edge'?well.top:well.bottom
      assert.equal(t.air,0,route)
      assert.equal(t.recovered,false,route)
      assert(Math.abs(t.end[1]-target)<.02,route)
      if(route==='edge'){
        assert(t.stopped.includes('guard.end')&&t.min>well.top&&s>=well.s[0]-.55&&s<well.s[0])
        continue
      }
      assert.deepEqual(t.stopped,[],route)
      if(route==='walk'||route==='drive'){
        for(const id of ['lane.base','lane.grade','lane.apron','lower.entry'])assert(t.parts.includes(id),id)
      }
      if(route==='drive')assert.equal(t.ride,'bike')
      else assert(t.parts.includes('flight')&&t.parts.includes('upper.landing')&&t.parts.includes('lower.entry'))
      assert(route==='walk'?s>well.s[1]:s>entrance&&s<well.s[0],route)
    }
  })
}
test('assembly / missing end wall produces a measured fall, separate from missing paint',()=>{
  const a=assemble(),guard=a.pack.entities.find(e=>e.id==='guard.end')!
  delete guard.view
  const seen=inspect(a).issues
  assert(seen.length&&seen.every(i=>i.id===guard.id&&i.kind==='open-render'))
  assert(play(a,'edge').stopped.includes(guard.id))
  a.pack.entities=a.pack.entities.filter(e=>e!==guard)
  const removed=inspect(a).issues
  for(const kind of ['open-contact','open-render'])assert(removed.some(i=>i.id===guard.id&&i.kind===kind))
  const t=play(a,'edge')
  assert(t.air>20&&t.min<a.well.top-1&&!t.recovered)
})

test('assembly / smaller than the visual bevel, a missing 3 mm joint is still a fault',()=>{
  for(const axis of [1,2]){
    const a=assemble(),slab=a.pack.entities.find(e=>e.id==='lane.apron')!
    slab.p[axis]-=.003
    assert(inspect(a).issues.some(i=>i.id===slab.id&&i.kind==='seam'))
  }
})

test('assembly / wide gap breaks both measurements, missing barriers identify the affected side',()=>{
  const a=assemble()
  a.pack.entities.find(e=>e.id==='lane.apron')!.p[2]-=.08
  const absent=['guard.base','guard.left','guard.right']
  a.pack.entities=a.pack.entities.filter(e=>!absent.includes(e.id))
  const {issues}=inspect(a)
  for(const kind of ['render','support'])assert(issues.some(i=>i.id==='lane.apron'&&i.kind===kind))
  for(const id of absent)for(const kind of ['open-contact','open-render'])assert(issues.some(i=>i.id===id&&i.kind===kind))
})
