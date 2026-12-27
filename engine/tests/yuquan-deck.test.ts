// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import {SpatialPages} from '../src/adapters/mapGeometryPages'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {yuquanTrim} from '../src/view/grounds/yuquanDeck'
import table from '../src/view/grounds/yuquanTrim.json'

test('Yuquan Road / verify every raised corner against its original WSP lattice and material',()=>{
  const pages=new SpatialPages(compile(loadSources('campus'),'campus').atlas!,'.')
  const corners=new Set<string>(),faces=new Set<string>()
  for(const [key,values] of Object.entries(table)){
    const [page,c,f,hex]=key.split('/'),chunk=+c,fragment=+f,colour=parseInt(hex,16)
    const block=pages.blocks(pages.locate({page,chunk,sourceFace:0}))[chunk]
    assert.equal(block.fragment,fragment)
    assert.ok(block.ink instanceof Uint8Array)
    for(const code of values){
      const face=Math.floor(code/65536),corner=Math.floor(code%65536/16384),shift=(code%16384-8192)/2000
      const id=page+'/'+chunk+'/'+face
      assert.ok(!corners.has(id+'/'+corner))
      corners.add(id+'/'+corner)
      faces.add(id)
      assert.ok(face>=0&&face<block.part[0])
      assert.ok(shift>.81&&shift<=2.786)
      assert.ok(Math.abs(shift/block.part[4]-Math.round(shift/block.part[4]))<1e-6)
      assert.equal(Buffer.from(block.ink.subarray(face*12,face*12+4)).toString('hex'),hex)
      assert.ok(yuquanTrim(page,chunk,fragment,face,colour,corner,shift))
      assert.equal(yuquanTrim(page,chunk,fragment,face,colour,corner,shift+.0005),false)
      assert.equal(yuquanTrim(page,chunk,fragment+1,face,colour,corner,shift),false)
      assert.equal(yuquanTrim(page,chunk,fragment,face,colour+1,corner,shift),false)
    }
  }
  assert.equal(faces.size,542)
  assert.equal(corners.size,1444)
})

test('Yuquan Road / reject a lift from the next corner, a reversed edit or a displaced source',()=>{
  const page='4d08c5ad93390857',ink=0xb5ad9900
  assert.ok(yuquanTrim(page,0,0,0,ink,0,2.0565))
  for(const shift of [0,.81,2.05649,2.0605,-2.0565,Infinity,NaN]){
    assert.equal(yuquanTrim(page,0,0,0,ink,0,shift),false)
  }
  assert.equal(yuquanTrim(page,0,0,0,ink,1,2.0565),false)
  assert.equal(yuquanTrim(page,0,0,0,ink,4,2.0565),false)
  assert.equal(yuquanTrim(page,0,0,0,ink+2**32,0,2.0565),false)
  assert.equal(yuquanTrim(page,0,0,999,ink,0,2.0565),false)
  assert.equal(yuquanTrim(page,1,0,0,ink,0,2.0565),false)
  assert.equal(yuquanTrim('4d08c5ad93390858',0,0,0,ink,0,2.0565),false)
})
