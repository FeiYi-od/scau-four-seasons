// SPDX-License-Identifier: MIT
// Each course spawns at its start. Only look and move are accepted on the trip.
import {readFileSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'
import {compile} from '../../../../src/content/compiler'
import {loadSources} from '../../../../src/content/load'
import {ready} from '../../../../src/kernel/physics'
import {World} from '../../../../src/kernel/world'
import type {Vec} from '../../../../src/content/schema'
import {walk} from '../walk'

process.chdir(resolve(process.argv[2]))
const d=compile(loadSources('campus'),'campus')
const {points,cores}:{points:Vec[];cores:Record<string,Vec[]>}=JSON.parse(readFileSync('dorm9-path.json','utf8'))
const proof=JSON.parse(readFileSync('dorm9-proof.json','utf8'))
assert.equal(proof.sha256,d.models.dorm9?.sha256)
assert.equal(points.length,117)
assert.deepEqual(Object.keys(cores).sort(),['east','west'])
await ready()
const courses=[{id:'dorm9',points},...Object.entries(cores).map(([name,points])=>({id:'dorm9.'+name,points}))]
for(const c of courses){
  const {trace,...r}=walk(d,{...c,zone:'taishan'})
  console.log(c.id,r.ok,r.steps,r.distance,r.longestAir,r.delta,r.error,r.marks.length,r.marks.at(-1))
  const w=new World(d)
  const hits=[]
  try{
    for(const [i,pt] of c.points.entries()){
      w.physics.ensure(pt)
      const floor=w.physics.support(pt,.27,.54)
      const blocked=w.physics.standBlocker(pt,['player'],.235)
      hits.push({i,pt,floor,blocked})
    }
  }finally{w.dispose()}
  writeFileSync(c.id+'-walk.json',JSON.stringify({version:d.version,...r,hits,trace}))
  assert.ok(r.ok&&r.stage==='return'&&r.longestAir===0&&r.marks.length===2*c.points.length+1)
  const invalid=hits.filter(h=>!h.floor||Math.abs(h.floor.y-h.pt[1])>.22||h.blocked)
  assert.equal(invalid.length,0,JSON.stringify(invalid))
  assert.ok(trace.every(t=>t[4]&&t[5]?.startsWith('dorm9.')))
  const reached=r.marks[c.points.length]
  const supports=new Set(trace.map(t=>t[5]))
  const flights=[...supports].filter(t=>t&&/\.run[01]\.t[0-8]$/.test(t))
  if(c.id==='dorm9'){
    assert.equal(flights.length,36)
    assert.equal(reached.support,'dorm9.f3.1.wing1')
    assert.ok(supports.has('dorm9.room.sill')&&supports.has('dorm9.room.balsill'))
  }else{
    assert.equal(flights.length,126)
    assert.equal(reached.support,'dorm9.f8.hall')
  }
}
