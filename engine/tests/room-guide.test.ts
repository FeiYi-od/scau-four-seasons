// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import {CourtGuide} from '../src/app/courtGuide'

test('controls stay until played, independent of waiting or lost focus',()=>{
  const guide=new CourtGuide()
  guide.select('serve')
  for(let t=0;t<24000;t+=100)assert.equal(guide.update(t,true),true)
  guide.played()
  assert.equal(guide.update(24000,false),false)
  assert.equal(guide.update(95000,true),true)
  for(let t=95100;t<=97000;t+=100)guide.update(t,true)
  assert.equal(guide.expanded,false)
  guide.select('receive')
  assert.equal(guide.expanded,true)
  guide.select('serve')
  assert.equal(guide.expanded,false)
  guide.toggle()
  for(let t=97000;t<=122000;t+=100)assert.equal(guide.update(t,true),true)
  guide.select('receive')
  assert.equal(guide.expanded,true)
  guide.toggle()
  assert.equal(guide.expanded,false)
  guide.reset()
  guide.select('serve')
  assert.equal(guide.expanded,true)
})

test('instant action keeps seven seconds of reading even across a break',()=>{
  const guide=new CourtGuide()
  guide.select('pitch')
  guide.played()
  for(let t=0;t<=3400;t+=100)assert.ok(guide.update(t,true))
  guide.update(3500,false)
  for(let t=40000;t<43600;t+=100)assert.ok(guide.update(t,true))
  assert.equal(guide.update(43600,true),false)
})
