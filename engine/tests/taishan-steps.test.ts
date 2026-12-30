// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import {skins} from '../scripts/inspection/entries/skins'
import {geometryReader} from '../src/adapters/mapGeometry'
import {approachPanels} from '../src/adapters/mapStairPaving'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {bedPanels} from '../src/content/pavingBed'
import {surfaceFor} from '../src/content/surface'
import {groundCourses} from '../src/view/grounds/lanes'

const def=compile(loadSources('campus'),'campus'),s=surfaceFor(def)!,relief=s.layers!.relief!
const page='daccc8bd46f7171f',side='68acf030a13f9290'
const steps=[[12,1736],[12,1738],[12,1740],[12,1716],[14,340]]

test('Taishan 10 west / retain the original tread boxes with their fitted vertical returns',()=>{
  const courses=groundCourses(undefined,relief)
  assert.deepEqual(courses(side,1),[37,42])
  assert.equal(courses(side,2),undefined)
  assert.equal(groundCourses()(side,1),undefined)
  assert.throws(()=>groundCourses(undefined,{fan:(p,i)=>p===page?relief.fan(p,i):undefined}),/Stale Taishan/)
  const read=geometryReader(def)
  for(const [chunk,sourceFace] of [...steps,[12,501],[12,503]]){
    const block=relief.fan(page,chunk)!
    const [,old,patch]=block[7].find(([n])=>n===sourceFace)!
    assert.equal(patch.length,27)
    assert.deepEqual(patch.slice(0,9),old)
    for(let i=1;i<=2;i++){
      const [x,,z,u,,v,r,,t]=patch.slice(i*9,i*9+9)
      assert((v-z)*(r-x)===(u-x)*(t-z))
      const face=read({schema:1,face:{page,chunk,sourceFace,child:i}})
      assert(face.available&&face.selected)
      assert.equal(face.selected.placement?.recipe,'tools/terrain_survey/taishan_steps.py#fit_steps')
      assert.equal(face.selected.tile.child,i)
    }
  }
  assert(!approachPanels(relief,page,12)?.has(498))
  for(const chunk of [6,12,14]){
    const block=relief.fan(page,chunk)!,panels=bedPanels(block)!
    const changed=structuredClone(block)
    changed[7].find(([n])=>panels.has(n))![2][1]++
    assert.throws(()=>bedPanels(changed),/Stale paving bed/)
    assert.throws(()=>bedPanels(block,new Uint8Array(block[3]*12)),/Changed paving bed/)
  }
})

test('Taishan 10 west / no open grass lip, original support on all seven treads',()=>{
  const skin=skins([1056,619,1060,630],-8.2,-7,true)
  for(let i=0;i<7;i++){
    const x=1058.65,z=620.15+1.315*i
    const y=skin(x,z,ink=>ink===0xa29e9428)
    const at=s.levels(x,z).find(l=>l.id.includes('architecture-steps-way-853584761-0'))
    assert(at&&Math.abs(at.y-y)<.006,String(i))
  }
  for(let i=0;i<=460;i++){
    const z=624+i/100,x=1057.437+(z-623.432)*.0061
    assert(Number.isFinite(skin(x,z,ink=>ink===0x99b76104)),String(z))
  }
  assert(Number.isFinite(skin(1057.491,628.699,ink=>ink===0x99b76104)))
  const x=1057.447019,z=625.414
  assert(Number.isFinite(skin(x,z,ink=>ink===0x99b76104)))
  assert(s.levels(x,z).some(l=>l.id.includes('853584761-0')&&Math.abs(l.y+7.25)<.001))
})
