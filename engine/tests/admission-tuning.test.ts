// SPDX-License-Identifier: MIT
import test from 'node:test'
import assert from 'node:assert/strict'
import {firstPrint} from '../src/app/admissionLook'
import {fineControls,parts,recipeIndex} from '../src/ui/admission/tuning'
import {recipes,tabs,type Axis} from '../src/ui/atelier/catalogue'
import {isPlayerPortrait} from '../src/systems/playerPortrait'

for(const sex of ['female','male'] as const){
  test('Admission / '+sex+' exposes each adjustable atelier axis once and preserves the player rig',()=>{
    const p=firstPrint(sex).model
    const all:Axis[]=[]
    const sections=parts.map((_,index)=>fineControls(p,index,k=>{all.push(k);return ''})).join('')
    const adjustable=tabs.flatMap(t=>t.panes.flatMap(([,axes])=>axes)).filter(k=>k!=='height'&&k!=='bodyFrame')
    const body:Axis[]=[]
    fineControls(p,parts.findIndex(([name])=>name==='身形'),k=>{body.push(k);return ''})
    for(const key of ['strength','chestDepth','waist','posture','shoulders'] as const)
      assert.ok(body.includes(key),key)
    assert.ok(!body.includes('height')&&!body.includes('bodyFrame'))
    assert.equal(new Set(all).size,all.length)
    assert.deepEqual(all.sort(),adjustable.sort())
    assert.equal((sections.match(/data-ink=/g)??[]).length,5)
    assert.ok(all.includes('lipLine')&&all.includes('lipEdge')&&all.includes('hairWave')&&all.includes('flyaway'))
    for(const [section,choices] of Object.entries(recipes)){
      assert.ok(sections.includes('data-feature="'+section+'"'))
      for(const [i,[name,overlay]] of choices.entries()){
        const next={...p,...overlay}
        assert.ok(isPlayerPortrait(next),name)
        assert.equal(recipeIndex(section,next),i,name)
        assert.equal(next.attire,p.attire)
      }
    }
  })
}
