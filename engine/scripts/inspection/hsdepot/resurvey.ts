// SPDX-License-Identifier: MIT
// Recalculate this survey's two targets. The prior world still has to
// match all signed inputs, including both generations of access paths.
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {compile} from '../../../src/content/compiler'
import {loadSources} from '../../../src/content/load'
import {surfaceFor} from '../../../src/content/surface'
import {simulationKey} from '../../../src/content/compatibility'

const file='content/campus/checkpoints.json'
const original=readFileSync(file,'utf8')
const inputs=loadSources('campus')
const rows=inputs.find(i=>i.atlas)!.upgrades!
const route=rows.find(r=>r.reliefHistory?.revision)!
assert(route&&route.relief&&route.from.length===1)
const from=route.from[0],to=route.to
const map=compile(inputs.map(({upgrades,...i})=>i),'campus')
const atlas=map.atlas!,layer=surfaceFor(map)!.layers!.relief!
assert(!layer.spec.street?.access,'Reconstruct the street parent before recalculating its key')
assert.equal(atlas.layers!.at(-1)!.sha256,layer.file.sha256)
const parent=simulationKey({...map,atlas:{...atlas,layers:atlas.layers!.slice(0,-1)}})
const current=map.compatibility!
const expected:typeof rows=JSON.parse(original)
for(const table of [rows,expected]){
  const gate=table.find(r=>r.reliefHistory?.revision)!
  for(const row of table){
    assert(row.to===from||row.to===to,'Unexpected host, rebase the approvals first')
    row.to=row.to===from?parent:current
  }
  gate.from=[parent]
  gate.relief=layer.file.sha256
}
const checked=compile(inputs,'campus')
assert.equal(checked.compatibility,current)
assert.equal(checked.upgrades?.length,rows.length)
const result=original.replaceAll('"to": "'+from+'"','"to": "'+parent+'"')
  .replaceAll('"to": "'+to+'"','"to": "'+current+'"')
  .replace('"from": [\n      "'+from+'"','"from": [\n      "'+parent+'"')
  .replace(/"relief": "[a-f0-9]{64}"/,'"relief": "'+layer.file.sha256+'"')
assert.deepEqual(JSON.parse(result),expected)
console.log({parent,current,version:checked.version,accepted:checked.upgrades!.flatMap(u=>u.from).length})
if(result!==original){
  assert(process.argv.includes('--write'),'Targets changed. Review this survey before running with --write.')
  assert.equal(readFileSync(file,'utf8'),original)
  writeFileSync(file,result)
}
