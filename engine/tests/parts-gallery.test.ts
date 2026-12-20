// SPDX-License-Identifier: MIT
import test from 'node:test'
import assert from 'node:assert/strict'
import {compile} from '../src/content/compiler'
import type {Pack} from '../src/content/schema'
import {ready} from '../src/kernel/physics'
import {survey,type Viewpoint} from '../scripts/inspection/parts/footing'

await ready()
const pack:Pack={schema:1,id:'stand',map:'test',title:'Camera tests',spawn:'stand.spawn',entities:[
  {id:'stand.spawn',name:'Spawn',p:[0,0,0],anchor:{target:[0,1,-1],travel:true}},
  {id:'stand.pad',name:'Pad',p:[0,-.1,0],body:{mode:'fixed',shape:'box',size:[10,.2,5]}},
  {id:'stand.wall',name:'Wall',p:[0,1,-1.25],body:{mode:'fixed',shape:'box',size:[2,2,.2]}},
  {id:'stand.beam',name:'Beam',p:[3,3.7,0],body:{mode:'fixed',shape:'box',size:[2,.2,1]}}
]}
const def=compile([{file:'stand.json',data:pack}],'test')
const poses:Viewpoint[]=[
  {name:'pad',pose:{eye:[0,1.6,0]}},
  {name:'wall',pose:{eye:[0,1.6,-1]}},
  {name:'high',pose:{eye:[0,4.6,0]}},
  {name:'under',pose:{eye:[3,4.6,0]}},
  {name:'void',pose:{eye:[12,1.6,0]}}
]
test('a supported but obstructed camera, a beam, a remote floor and a void remain distinct',()=>{
  const {counts,rows,method}=survey(def,poses)
  assert.deepEqual(counts,{standing:1,blocked:1,unsupported:2,both:1})
  assert.equal(method.route,'untested')
  assert.equal(rows[0].support?.id,'stand.pad')
  assert.equal(rows[1].blocker,'stand.wall')
  assert.equal(rows[2].support,null)
  assert(Math.abs(rows[2].belowFoot!.delta+3)<1e-5)
  assert.equal(rows[3].belowEye?.id,'stand.beam')
  assert.equal(rows[3].belowFoot?.id,'stand.pad')
  assert.equal(rows[4].belowFoot,null)
  assert.deepEqual(survey(def,[...poses].reverse()).rows.reverse(),rows)
})
test('camera IDs and measurements must be reproducible',()=>{
  assert.throws(()=>survey(def,[poses[0],poses[0]]),/duplicate/)
  assert.throws(()=>survey(def,[{name:'bad',pose:{eye:[NaN,1.6,0]}}]),/Invalid eye/)
})
