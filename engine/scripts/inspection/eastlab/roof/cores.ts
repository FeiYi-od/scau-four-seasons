// SPDX-License-Identifier: MIT
// Exercise original stairs and 423 corridors using only look + move inputs.
import assert from 'node:assert/strict'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {compile} from '../../../../src/content/compiler'
import {loadSources} from '../../../../src/content/load'
import type {Vec} from '../../../../src/content/schema'
import {ready} from '../../../../src/kernel/physics'
import {walk} from '../../ascent/walk'

type Core={id:string;up:Vec[];room:Vec[];roof:boolean}
process.chdir(resolve(process.argv[2]))
const filter=process.argv.slice(3)
const {cores}:{cores:Core[]}=JSON.parse(readFileSync('source.json','utf8')).roof
assert.equal(cores?.length,6)
assert.equal(new Set(cores.map(c=>c.id)).size,6)
assert.deepEqual(cores.filter(c=>c.roof).map(c=>c.id),['east.s.core3'])
const def=compile(loadSources('campus'),'campus')
const {version}=def
assert.equal(version,JSON.parse(readFileSync('evidence.json','utf8')).version)
await ready()
mkdirSync('checks/cores',{recursive:true})
let total=0
for(const core of cores){
  for(const key of ['up','room'] as const){
    const id=core.id+'.'+key
    if(filter.length&&!filter.includes(core.id)&&!filter.includes(id))continue
    assert.ok(core.up.some(p=>p.every((v,j)=>v===core.room[0][j])))
    assert.deepEqual(core.room.at(-1),cores[0].room.at(-1))
    const {trace,...r}=walk(def,{id,points:core[key],zone:'east'})
    writeFileSync('checks/cores/'+id+'.json',JSON.stringify({version,...r,samples:trace.length}))
    total+=1
    console.log(id,r.ok,r.stage,r.distance.toFixed(2),r.marks.length,r.longestAir,r.error||'',r.ok?'':JSON.stringify(r.marks.at(-1)))
    if(!r.ok)process.exitCode=1
  }
}
assert.ok(total)
