// SPDX-License-Identifier: MIT
import test from 'node:test'
import assert from 'node:assert/strict'
import {campusController,courtyardLink} from '../src/app/controller'

test('A compiled campus starts on the fitted controller for solo and room arrivals',()=>{
  for(const q of ['', 'season=autumn','open=map','open=phone','movement=1','qa','character=ning','movement=other']){
    const p=new URLSearchParams(q)
    assert.equal(campusController(true,'campus',p),true,q)
    assert.equal(campusController(false,'campus',p),false,q)
    assert.equal(campusController(true,'arena',p),false,q)
  }
  for(const q of ['movement=0','season=summer&movement=0','capture','capture&manualPhone']){
    assert.equal(campusController(true,'campus',new URLSearchParams(q)),false,q)
  }
  assert.equal(campusController(true,'campus',new URLSearchParams('capture&movement=1')),true)
})
test('The legacy vehicle shortcut cannot override normal spawn, season or invitation',()=>{
  const old=new URLSearchParams('movement=1')
  assert.equal(courtyardLink(old,'',''),true)
  assert.equal(courtyardLink(new URLSearchParams(),'',''),false)
  for(const q of ['season=summer','character=ning','open=map']){
    assert.equal(courtyardLink(new URLSearchParams('movement=1&'+q),'',''),false)
  }
  for(const route of ['arena','campus','gate','admission','here_940_-4700_270_0_720'])assert.equal(courtyardLink(old,route,'#'+route),false)
  assert.equal(courtyardLink(old,'','#room='+'A'.repeat(32)),false)
  assert.equal(courtyardLink(old,'arena',''),false)
})
