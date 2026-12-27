// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {test} from 'node:test'
import {skins} from '../scripts/inspection/entries/skins'
import {geometryReader} from '../src/adapters/mapGeometry'
import {approachPanels} from '../src/adapters/mapStairPaving'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {bedPanels} from '../src/content/pavingBed'
import {surfaceFor} from '../src/content/surface'
import flags from '../src/content/adminStone.json'

const world=compile(loadSources('campus'),'campus'),surface=surfaceFor(world)!
const layer=surface.layers!.relief!,page='fb7d6d8e144dfdd6'

test('East wing / the exposed flags meet the walkable ground without moving the drive or interior floor',()=>{
  // The building's soffit 665 is wound down, unlike the passage flags.
  const height=skins([-481,205,-441,219],-2.2,-1,true)
  const flag=(colour:number)=>colour===0xaeaa9900
  const floor=(colour:number)=>colour===0x96918500
  const road=(colour:number)=>colour===0x72757505
  const gap=(x:number,z:number)=>Math.abs(height(x,z,flag)-surface.height(x,z))
  for(const [x,z] of [[-467.2,209.1],[-465.3,209.1],[-463,209.45],[-461.2,210.2],[-453,215.55]]){
    assert(gap(x,z)<.004,'detached east flag at '+[x,z,gap(x,z)])
  }
  // Also sample the covered flags on the underside of the rising drive.
  for(let i=0;i<352;i++)for(let j=0;j<94;j++){
    const x=-478.96+i/10,z=207.43+j/10
    assert(gap(x,z)<.008,'passage join '+[x,z,gap(x,z)])
  }
  for(const x of [-478,-471,-467,-463,-453,-445]){
    const soffit=height(x,207.30,floor),asphalt=height(x,207.45,road)
    assert(Number.isFinite(soffit)&&Number.isFinite(asphalt))
    assert(height(x,207.30,flag)<soffit-.05,'covered indoor floor')
    assert(height(x,207.45,flag)>asphalt+.08,'lower asphalt visible at wall')
  }
})

test('East wing / each flag retains its WSP parent, including the half-millimetre south join',()=>{
  const read=geometryReader(world)
  type Index=[string,number,number,number,number,[number,number[]][]]
  const totals:number[][]=[]
  for(const [key,chunk,fragment,size,,groups] of flags as Index[]){
    const block=layer.fan(key,chunk)!
    assert.deepEqual(block.slice(2,4),[fragment,size])
    const panels=approachPanels(layer,key,chunk)!,signed=bedPanels(block)!
    const ids=groups.flatMap(g=>g[1])
    let extra=0
    for(const id of ids){
      const p=panels.get(id)!
      assert.equal(p.placement.status,'fitted')
      assert.equal(p.placement.recipe,'tools/terrain_survey/admin_stone.py#fit')
      assert.deepEqual(signed.get(id),[174,170,153,0,174,170,153,0,174,170,153,0])
      assert.equal(p.added%2,0)
      extra+=p.added
      if(chunk===16&&(id===213||id===194)){
        for(const child of [0,p.added]){
          const r=read({schema:1,face:{page:key,chunk,sourceFace:id,child},limit:1})
          assert(r.available&&r.selected?.structural)
          assert.equal(r.selected.tile.sourceFace,id)
          assert.equal(r.selected.tile.child,child)
          assert.deepEqual(r.selected.placement,p.placement)
        }
      }
    }
    totals.push([chunk,ids.length,extra])
    const corrupt=structuredClone(block)
    corrupt[7].find(row=>row[0]===ids[0])![2][1]++
    assert.throws(()=>bedPanels(corrupt),/Stale paving bed/)
    const partial=structuredClone(block)
    partial[7].splice(partial[7].findIndex(row=>row[0]===ids[0]),1)
    assert.throws(()=>bedPanels(partial),/Stale paving bed/)
  }
  assert.deepEqual(totals,[[5,5,56],[16,70,432],[40,2,0]])
  const cut=approachPanels(layer,page,16)!.get(123)!
  assert.equal(cut.added,24)
  assert.equal(cut.placement.status,'lowered')
  // Every prior ramp toe, return and underside triangle, in slot order.
  const retained=[0,1,3,5,6,7,8,9,10,11,12].map(i=>[...cut.position.slice(9*i,9*i+9)])
  assert.equal(createHash('sha256').update(JSON.stringify(retained)).digest('hex'),
    'b412c536f66609b560e99a959b77dd90d3cf80878a6a58d4b8e9984c322d1f6e')
})
