// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import {skins} from '../scripts/inspection/entries/skins'
import {geometryReader} from '../src/adapters/mapGeometry'
import {approachPanels} from '../src/adapters/mapStairPaving'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {pavingAdditions,signedPaving} from '../src/content/pavingBed'
import {stairPaving} from '../src/content/stairPaving'
import {surfaceFor} from '../src/content/surface'
import {groundCourses} from '../src/view/grounds/lanes'

const def=compile(loadSources('campus'),'campus'),s=surfaceFor(def)!,relief=s.layers!.relief!
const page='52fdcd7997f935ef',fine='58f860ed6e6602ea'
const recipe='tools/terrain_survey/taishan_driveway.py#fit_driveway'

test('Taishan service drive / separate signed sheets retain each address on both bands',()=>{
  const read=geometryReader(def)
  for(const [key,chunk,old,id] of [[page,12,111,395],[fine,34,3,14]] as const){
    const block=relief.fan(key,chunk)!,extra=pavingAdditions(block)!
    const panels=approachPanels(relief,key,chunk)!
    assert.equal(panels.get(old)?.placement.way,'857689752.0')
    assert.equal(panels.get(id)?.placement.way,'857689753.0')
    assert.equal(extra.get(id)?.recipe,recipe)
    assert(!extra.has(old))
    assert.equal(signedPaving(block)?.size,stairPaving(block)!.size+extra.size)
    const first=structuredClone(block)
    first[7]=first[7].filter(([n])=>!extra.has(n))
    first[5]=0
    assert(!pavingAdditions(first))
    assert(signedPaving(first)?.has(old))
    for(const address of [old,id]){
      const bad=structuredClone(block)
      bad[7].find(([n])=>n===address)![2][1]++
      assert.throws(()=>signedPaving(bad),/Changed stair approach|Stale paving bed/)
    }
    const lost=structuredClone(block)
    lost[7]=lost[7].filter(([n])=>extra.has(n))
    assert.throws(()=>signedPaving(lost),/Missing earlier paving/)
  }
  const pieces=approachPanels(relief,page,12)!
  assert.equal(pieces.get(418)?.placement.way,undefined)
  assert(!pieces.has(428))
  for(const [key,chunk,id] of [[page,12,395],[page,12,460],[page,10,378],[fine,39,0],[page,12,418]] as const){
    const count=approachPanels(relief,key,chunk)?.get(id)?.added
    assert(count!==undefined)
    for(const child of new Set([0,count])){
      const hit=read({schema:1,face:{page:key,chunk,sourceFace:id,child}})
      assert(hit.available&&hit.selected?.structural)
      assert.equal(hit.selected.placement?.recipe,recipe)
      assert.equal(hit.selected.tile.child,child)
    }
  }
  // The patio and stone returns cover only the vertical edge. The
  // grounded walkway stays on its own unmodified source face.
  for(const [chunk,id] of [[10,279],[10,280],[12,94],[12,100],[12,108],[12,443],[12,364],[12,370]]){
    const piece=approachPanels(relief,page,chunk)!.get(id)!
    assert.equal(piece.added,2)
    assert.equal(piece.placement.way,id===364||id===370?'857689753.0':undefined)
    const p=piece.position
    for(const j of [9,18]){
      const u=[0,1,2].map(k=>p[j+3+k]-p[j+k])
      const v=[0,1,2].map(k=>p[j+6+k]-p[j+k])
      assert.equal(Math.abs(u[0]*v[2]-u[2]*v[0]),0)
      assert(Math.abs(u[0]*v[1]-u[1]*v[0])+Math.abs(u[1]*v[2]-u[2]*v[1])>0)
    }
  }
  assert.equal(pieces.get(126)?.added,2)
  assert.deepEqual(groundCourses(undefined,relief)(fine,1),[16,20,26,30,34,35,39,43])
  assert(!groundCourses(undefined,relief)(fine,2))
  assert(!groundCourses()(fine,1))
  assert(!relief.groundEdges?.get(fine,39))
})

test('Taishan service drive / old slope and both curbs track the unmodified foot survey',()=>{
  const skin=skins([1124,660,1145,692],-2.3,-.3)
  const street=(ink:number)=>ink===0x797b7705||ink===0xb5ad9900
  for(const [x,z] of [[1133.5,684],[1134.5,677.5],[1137,668.5]]){
    assert(Math.abs(s.height(x,z)+1.73)<.001)
    assert(Math.abs(skin(x,z,street)-s.height(x,z))<.002)
  }
  const length=Math.hypot(25.621,54.323)
  for(let i=0;i<=100;i++)for(const u of [-2.86,-1.9,0,1.9,2.83]){
    const t=3+.28*i
    const x=1127.854+(25.621*t+54.323*u)/length
    const z=691.822+(-54.323*t+25.621*u)/length
    assert(Math.abs(skin(x,z,street)-s.height(x,z))<.011,[x,z].join(','))
  }
  // Sample either side of the #89/#99 bank joint, including the fixed
  // three-piece planting cut. The 582 mm opening must not reappear.
  for(const [x,z] of [[1138.4,686],[1139.7,683.1],[1140.9,680.2]]){
    const lawn=(v:number)=>skin(v,z,k=>k===0x89936f09||k===0x99b76104)
    assert(Math.abs(lawn(x-.005)-lawn(x+.005))<.006,String(z))
  }
})
