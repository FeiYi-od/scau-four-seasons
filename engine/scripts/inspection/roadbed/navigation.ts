// SPDX-License-Identifier: MIT
// Read the corrected page, route pin and Agent API from the same assembly.
// The road's own passability flags remain authoritative.
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {mapGround} from '../../../src/adapters/mapGround'
import {surfaceFor} from '../../../src/content/surface'
import {WaterField} from '../../../src/content/water'
import {RoadPlanner} from '../../../src/systems/roadPlanner'
import {compile} from '../../../src/content/compiler'
import {loadSources} from '../../../src/content/load'
import {trial} from './trial'

const [screen,out,folder]=process.argv.slice(2,5).map(p=>resolve(p))
const report=JSON.parse(readFileSync(screen,'utf8'))
const map=process.argv.includes('--stage')?(process.chdir(folder),compile(loadSources('campus'),'campus')):trial(folder,true)
const s=surfaceFor(map)!,a=map.atlas!,roads=s.roads!,water=WaterField.for(map,s)
const planner=new RoadPlanner(s),pages=new Set<string>(),checks=[]
assert.equal(report.contact,a.contact.sha256);assert.equal(report.geometry,a.geometry.sha256)
assert.deepEqual(report.layers,a.layers?.map(r=>r.sha256))
assert.ok(report.edgeChecks?.length)
let maxGap=0
for(const {x,z,grade,elevation,visible,support} of report.edgeChecks){
  const edge=s.roadEdge(x,z),y=planner.surfaceAt(x,z)
  assert.ok(Math.abs(s.height(x,z)-grade)<1e-6)
  if(!edge){
    assert.equal(y,roads.upper(x,z)??grade)
    assert.ok(grade>=elevation||s.isWet(x,z)||roads.nearDeck(x,z)||roads.bridge(x,z))
    continue
  }
  assert.equal(y,edge.y)
  assert.equal(edge.id,support)
  assert.ok(Math.abs(y-elevation)<.005&&!water.at(x,z))
  pages.add(edge.id);maxGap=Math.max(maxGap,Math.abs(visible-y))
  const q=mapGround(map,{schema:1,id:edge.id,point:[x,y,z]})
  assert.ok(q.available)
  const nav=q.probe?.navigation
  assert.ok(nav&&Math.abs(nav.y-y)<.0001&&nav.pavement)
  assert.equal(nav.pavement.support,edge.id);assert.equal(nav.pavement.face,edge.face)
  assert.equal(nav.pavement.sha256,s.layers!.roadbed!.file!.sha256)
  assert.deepEqual(nav.pavement.source,s.layers!.source(edge.id)!.edge!.faces[edge.face])
  checks.push({x,z,y,grade,visible,support,source:nav.pavement.source,allowed:planner.allowed(roads.cell(x,z))})
}
const samples=[]
for(const page of new Set([...s.pages.values()].flat().filter(row=>row.kind==='roadbed-edge'))){
  const q=mapGround(map,{schema:1,id:page.key})
  assert.ok(q.available&&q.items.length)
  const p=q.items[0].p!
  assert.equal(s.roadEdge(p[0],p[2])?.id,page.key)
  samples.push({id:page.key,p,source:q.probe?.navigation?.pavement})
}
const summary={sha256:s.layers!.roadbed!.file!.sha256,pages:samples.length,sampledPages:pages.size,
  points:checks.length,preserved:report.edgeChecks.length-checks.length,maxGap,allowed:checks.filter(p=>p.allowed).length}
assert.ok(summary.points&&summary.maxGap<.11)
console.log(summary)
writeFileSync(out,JSON.stringify({summary,checks,samples})+'\n')
