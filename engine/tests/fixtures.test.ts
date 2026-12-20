// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {bindFixtures,type FixtureFace,type FixtureTarget} from '../src/content/fixtures'
import {buildFixtures} from '../scripts/campus/fixtures'
import type {Vec} from '../src/content/schema'
import {forward,right,vadd} from '../src/kernel/math'

const target:FixtureTarget={id:'studio.ledge',name:'Test ledge',top:[11,.42,22],yaw:.58,
  floor:0,width:1.5,depth:.4,slots:[{id:'l',x:-.36},{id:'r',x:.36}]}
const at=(x:number,z:number,h=0)=>vadd(vadd(vadd(target.top,right(target.yaw),x),forward(target.yaw),-z),[0,h,0])
const face=(a:Vec,b:Vec,c:Vec,source='asset.A'):FixtureFace=>({source,points:[a,b,c]})
const slab=(x0=-.75,x1=.75,z0=-.2,z1=.2,h=0)=>{
  const a=at(x0,z0,h),b=at(x1,z0,h),c=at(x1,z1,h),d=at(x0,z1,h)
  return [face(a,b,c),face(c,d,a)]
}
test('fixtures / preserve logical host and slots across rebatching, tessellation and a 1 cm shift',()=>{
  const {entities:[original]}=bindFixtures([target],slab())
  const parts=[...slab(-.74,.01),...slab(.01,.76)].map(f=>({...f,source:'asset.B'}))
  const props=slab(-.13,.08,-.03,.08,.001)
  const result=bindFixtures([target],[...parts,...props])
  const {entities:[next],evidence:[e]}=result
  assert.deepEqual(bindFixtures([target],[...props,...parts].reverse()),result)
  assert.deepEqual(next.body,original.body)
  assert.notDeepEqual(next.p,original.p)
  assert.deepEqual(next.seat?.slots.map(s=>next.id+'.'+s.id),original.seat?.slots.map(s=>original.id+'.'+s.id))
  assert.deepEqual(e.sources,['asset.B'])
  assert.equal(e.coverage,1)
  assert.equal(next.view,undefined)
  const [solid]=bindFixtures([{...target,slots:undefined}],slab()).entities
  assert.deepEqual(solid.body,original.body)
  assert.equal(solid.seat,undefined)
})

test('fixtures / fail closed on ambiguous, unsupported, drifting or multiply claimed surfaces',()=>{
  const reject=(faces:FixtureFace[],why:RegExp,anchors=[target])=>assert.throws(()=>bindFixtures(anchors,faces),why)
  reject([],/missing-surface/)
  reject([...slab(),...slab(-.75,.75,-.2,.2,.01)],/ambiguous-height/)
  reject([...slab(),...slab()],/overlapping-surfaces/)
  reject(slab(-.71,.79),/geometry-drift/)
  reject(slab(),/already-bound/,[target,{...target,id:'studio.other'}])
  reject(slab(),/duplicate-or-invalid-id/,[target,target])
  reject(slab(),/overhang/,[{...target,slots:[{id:'off',x:.66}]}])
  reject(slab(),/overlap/,[{...target,slots:[{id:'a',x:0},{id:'b',x:.43}]}])
  // Join the two halves along one rim while leaving an unsupported centre.
  reject([...slab(-.75,-.03),...slab(.03,.75),...slab(-.03,.03,-.2,-.11)],/unsupported-interior/)
})

test('fixtures / every authored campus solid is reproduced from the public batched render pages',()=>{
  const {pack,evidence,parts}=buildFixtures()
  assert.deepEqual(pack,JSON.parse(readFileSync('content/packs/campus.fixtures.json','utf8')))
  assert.deepEqual(parts,JSON.parse(readFileSync('content/campus/fixtures.json','utf8')))
  assert.equal(evidence.length,64*3)
  assert.equal(parts.filter(p=>p.kind==='seat').length,64*4)
  assert.equal(parts.filter(p=>p.reason).length,12)
  assert(evidence.every(e=>e.coverage>.96&&e.sources.every(s=>s.startsWith('scene.wsp#'))))
  assert(pack.entities.every(e=>e.body?.mode==='fixed'&&!e.view))
  assert.equal(pack.entities.flatMap(e=>e.seat?.slots??[]).length,244)
})
