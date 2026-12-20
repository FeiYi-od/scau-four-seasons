// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {shoreline} from '../scripts/inspection/roadbed/dry'
import type {Basin} from '../src/content/water'

test('roadbed / reject tiny water slivers crossing a fine triangle between dry lattice points',()=>{
  const water:Basin={id:'lake',name:'Lake',depth:1,density:1000,flow:[0,0],carve:true,
    faces:[[[.1,-2,.1],[.3,-2,.1],[.2,-2,.2]]]}
  const dry=shoreline([water])
  assert.equal(dry(0,0,.5),false)
  assert.equal(dry(.5,.5,.5),true)
  assert.equal(dry(0,0,.05),true)
  assert.equal(dry(-.3,0,.5),false)
  assert.equal(dry(1,0,.5),true)
})
test('roadbed / retain the actual quay projection and its adjacent seam',()=>{
  const dry=shoreline([],[[[-16,3,0],[-15,3,0],[-16,3,1]]])
  assert.equal(dry(-16.5,0,.5),false)
  assert.equal(dry(-16.51,0,.5),true)
  assert.equal(dry(-15,1,.5),true)
  assert.equal(dry(-15,1,2),false)
})
