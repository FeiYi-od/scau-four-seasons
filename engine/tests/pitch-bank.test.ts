// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {surfaceFor} from '../src/content/surface'
import {checkPitchBank,pitchBankNode,pitchBankSource} from '../src/content/pitchBank'
import receipt from '../src/content/pitchBank.json'
import {geometryReader} from '../src/adapters/mapGeometry'
import {Rays,type Observation} from '../scripts/qa/support-pages'

const world=compile(loadSources('campus'),'campus'),surface=surfaceFor(world)!
const layer=surface.layers?.relief,plan=layer?.spec.entries
const active=!!plan?.recipes?.includes(pitchBankSource)

test('Liuyi bank / only the complete dry contact and matching drawn parents admit a deep revision',()=>{
  assert.equal(receipt.nodes.length,87)
  for(const [k,old,next] of receipt.nodes){
    assert(pitchBankNode(k,old,next))
    assert(!pitchBankNode(k,old+1,next))
    assert(!pitchBankNode(k,old,next+1))
  }
  assert(!pitchBankNode(-1,0,1))
  if(!plan)return
  assert(!checkPitchBank({...plan,recipes:[]},undefined))
  assert.throws(()=>checkPitchBank({...plan,recipes:[pitchBankSource],coarse:[]},undefined),/Incomplete pitch bank/)
  if(!active)return
  const fans=layer!.spec.fans!
  assert(checkPitchBank(plan,fans))
  assert.throws(()=>checkPitchBank({...plan,coarse:plan.coarse.filter(r=>r[0]!==receipt.nodes[0][0])},fans),/Incomplete/)
  assert.throws(()=>checkPitchBank(plan,undefined),/Missing pitch bank sheet/)
  const index=fans.findIndex(([page,i])=>page==='c78090533f3e60dc'&&i===2)
  const block=structuredClone(fans[index])
  const patch=block[7].find(([i])=>i===24)!
  patch[2][1]++
  assert.throws(()=>checkPitchBank(plan,fans.map((b,i)=>i===index?block:b)),/Changed pitch bank/)
})

test('Liuyi bank / original, picked, measured surface and QA rays agree through prior track splits',()=>{
  const read=geometryReader(world)
  const parent=read({schema:1,face:{page:'c78090533f3e60dc',chunk:2,fragment:903,sourceFace:24}})
  assert(parent.available&&parent.selected)
  assert.equal(parent.selected.tile.child,undefined)
  assert.equal(parent.selected.triangle[0][1],-3.09)
  if(!active){
    assert.notEqual(parent.selected.placement?.recipe,pitchBankSource)
    return
  }
  const taps:Observation[]=[],owners:number[]=[]
  for(const [k,,y] of receipt.nodes){
    const {x,z,step}=surface.shape
    const u=x+k%surface.cols*step,v=z+Math.floor(k/surface.cols)*step
    assert(Math.abs(surface.height(u,v)*100-y)<1e-5)
    taps.push({tick:k,p:[u,y/100,v],part:'feet',faces:[]})
  }
  const south='bc0a0b65edc46ae1'
  const sheet=layer!.fan(south,16)!
  for(const [i,source] of [[748,23],[749,23],[750,135]]){
    const patch=sheet[7].find(([j])=>j===i)![2]
    const mean=(k:number)=>(patch[k]+patch[k+3]+patch[k+6])/3000
    taps.push({tick:i,p:[-272+mean(0),-1+mean(1),-554+mean(2)],part:'feet',faces:[]})
    owners.push(source)
  }
  taps.push({tick:24,p:[-254.5,1.195564,-534],part:'feet',faces:[]})
  owners.push(24)
  new Rays(world,taps,false).read()
  for(const [index,{tick,p:[x,y,z],faces}] of taps.entries()){
    const query=read({schema:1,xz:[x,z]})
    assert(query.available)
    const candidates=query.layers.filter(f=>f.placement?.recipe===pitchBankSource)
    const expected=owners[index-receipt.nodes.length]
    const hit=candidates.find(f=>expected===undefined||f.tile.sourceFace===expected)
    assert(hit&&hit.tile.child!==undefined,String(tick))
    assert(faces.some(f=>f.face===hit.tile.sourceFace&&f.kind===4&&f.chunk===hit.tile.chunk&&
      world.atlas!.pages[f.page][11]===hit.tile.page&&Math.abs(f.y-hit.y)<.00001),String(tick))
    assert(Math.abs(hit.y-y)<(expected===undefined ? .018 : .00001),String(tick))
    if(expected!==undefined){
      const picked=read({schema:1,face:hit.tile})
      assert(picked.available&&picked.selected?.structural)
      const {child,...tile}=hit.tile
      const replay=read({schema:1,hit:{point:[x,y,z],tile:{...tile,triangle:picked.selected.structural.triangle}}})
      assert(replay.available&&replay.selected)
      assert.equal(replay.selected.tile.child,child)
    }
  }
})
