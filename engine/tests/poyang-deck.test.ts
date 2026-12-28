// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import {SpatialPages} from '../src/adapters/mapGeometryPages'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {deckTrim} from '../src/view/grounds/poyangDeck'
import table from '../src/view/grounds/poyangTrim.json'

test('Poyang / check every extended travel against the real page, ink and lattice',()=>{
  const pages=new SpatialPages(compile(loadSources('campus'),'campus').atlas!,'.')
  const faces=new Set<string>()
  for(const [key,ticks] of Object.entries(table)){
    const [page,c,f,hex]=key.split('/'),chunk=+c,fragment=+f,colour=parseInt(hex,16)
    const block=pages.blocks(pages.locate({page,chunk,sourceFace:0}))[chunk]
    assert.equal(block.fragment,fragment)
    assert.ok(block.ink instanceof Uint8Array)
    assert.equal(ticks.length,new Set(ticks).size)
    for(const code of ticks){
      const face=Math.floor(code/8192),shift=((code%8192)-4096)/2000
      assert.ok(face>=0&&face<block.part[0])
      assert.ok(Math.abs(shift)>.81&&Math.abs(shift)<=1.31)
      assert.ok(Math.abs(shift/block.part[4]-Math.round(shift/block.part[4]))<1e-6)
      assert.equal(Buffer.from(block.ink.subarray(face*12,face*12+4)).toString('hex'),hex)
      assert.ok(deckTrim(page,chunk,fragment,face,colour,shift))
      assert.equal(deckTrim(page,chunk,fragment,face,colour,shift+.00001),false)
      assert.equal(deckTrim(page,chunk,fragment+1,face,colour,shift),false)
      assert.equal(deckTrim(page,chunk,fragment,face,colour+1,shift),false)
      faces.add(page+'/'+chunk+'/'+face)
    }
  }
  assert.equal(faces.size,168)
})

test('Poyang / never grant an allowance to the next bank, ordinary shifts or a reversed edit',()=>{
  const page='bbabc238a88025e1'
  for(const shift of [0,.81,1.188,-1.187,Infinity,NaN]){
    assert.equal(deckTrim(page,5,2333,297,0x777c7c00,shift),false)
  }
  assert.ok(deckTrim(page,5,2333,297,0x777c7c00,1.187))
  assert.equal(deckTrim(page,5,2333,297,0x1777c7c00,1.187),false)
  assert.equal(deckTrim(page,5,2333,2980,0x777c7c00,1.187),false)
})
