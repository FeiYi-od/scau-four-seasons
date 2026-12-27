// SPDX-License-Identifier: MIT
// Normalize the inspected Huashan 5 walk ends and the later Huashan 4
// underlay. The caller must still compare every other grade and model.
import {strict as assert} from 'node:assert'
import {digest} from '../../../src/authoring/storage'
import type {GradedPart} from '../../../src/content/relief'

const lake='hslake-road_mesh-0',apron='hsporch-road_mesh-0',walk='hsporch-entries-mesh'
const turf='hsporch-verge-0'
const prior='38008a2d91c6a919ceaeb3c524afe001a6a5640b9a0d0e89dfde082bd5c65ed6'
const signatures=new Map([
  [lake,'35ef51457fe277279174271cc0ded1d2d4a94c6e44d36d0b3d68afa669f51c1e'],
  [apron,'f450aa4990186dda1b46974f72f342f60e99b9772c435e8b93618f72ca75c043'],
  [walk,'0cb070770c1ace4cd641ec0b415722b8b25714ae94c0122b2d1d93f40ce07d88'],
  [turf,'c2e9f5bdc89e645ca8436b073906f27168db06fac80816e23e38681ee4860b13']
])

export function priorHuashanGrades(graded:GradedPart[],models:Record<string,string>){
  const edits=graded.filter(p=>p.asset==='hsporch'||p.part.startsWith('hsporch-')||
    p.part===lake||p.asset==='hslake'&&p.part!=='hslake-verge-0')
  const roads=edits.filter(p=>p.part===lake)
  assert.equal(roads.length,1,'Missing or duplicate Huashan court road')
  const road=roads[0]
  assert.equal(models.hslake,road.sha256,'Huashan lake source mismatch')
  if(edits.length===1&&!Object.hasOwn(models,'hsporch')){
    assert.equal(digest(road),prior,'Changed Huashan court or partial walk welds')
    return {graded,models}
  }
  const count=edits.some(p=>p.part===turf)?4:3
  assert.equal(edits.length,count,'Incomplete Huashan walk ends')
  assert.equal(new Set(edits.map(p=>p.part)).size,count,'Duplicate Huashan walk end')
  for(const p of edits){
    assert.equal(digest(p),signatures.get(p.part),'Unknown Huashan walk edit '+p.part)
    assert.equal(models[p.asset],p.sha256,'Huashan walk source mismatch')
  }
  const {weld,...original}=road
  assert.equal(digest(original),prior,'Prior Huashan court grade changed')
  const {hsporch,...rest}=models
  return {graded:graded.filter(p=>p.asset!=='hsporch').map(p=>p===road?original:p),models:rest}
}
