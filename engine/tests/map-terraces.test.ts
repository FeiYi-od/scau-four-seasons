// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import {structuralSource} from './map-source'
import {buildTerraces,onPlane,terraceVariant} from '../scripts/inspection/terraces/build'
import {inspectSupports} from '../scripts/inspection/terraces/verify'

test('roof coverage follows real triangles without extending over courtyards',()=>{
  const vertices:Parameters<typeof onPlane>[0]=[[0,1,0],[0,3,2],[2,5,0]]
  assert.equal(onPlane(vertices,.5,.5),2.5)
  assert.equal(onPlane(vertices,1.5,1.5),undefined)
})

test('signed WSP terrace recipe round-trips through the real contact reader',()=>{
  const {root}=structuralSource()
  const trial=buildTerraces(root)
  const stations=trial.proof.groups.filter(g=>g.site!=='ring')
  assert.deepEqual(stations.map(g=>g.faces),[7,216,216])
  assert.equal(trial.items.length,trial.proof.added+trial.proof.retained.length)
  const installed=terraceVariant(root,trial)
  const supports=inspectSupports(trial,installed)
  assert.equal(supports.checked,trial.items.length)
  assert.deepEqual(supports.misses,[])
  assert.ok(supports.worst<.012)
  const before=terraceVariant(root)
  assert.ok(!before.meta.layers?.some(r=>r.path===trial.proof.ref.path))
  assert.ok(installed.meta.layers?.some(r=>r.sha256===trial.proof.ref.sha256))
})
