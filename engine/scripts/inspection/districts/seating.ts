// SPDX-License-Identifier: MIT
/** Release an authored seat only after testing a supported stance, the entire
 * turn, the seated capsule and a return to the aisle in a real Rapier world.
 * Run on the freshly compiled pack, before publication. Never delete a step,
 * relocate a person through a wall, or renumber neighbours around an obstacle. */
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {dirname} from 'node:path'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {compile} from '../../../src/content/compiler'
import {loadSources} from '../../../src/content/load'
import type {Pack} from '../../../src/content/schema'
import {World} from '../../../src/kernel/world'
import {ready} from '../../../src/kernel/physics'
import {forward,vadd} from '../../../src/kernel/math'
import {planTransfer,seatReach} from '../../../src/systems/transfer'

const [, , file, ...flags]=process.argv
if(!file||!/^content\/packs\/[a-z][a-z0-9.-]*\.json$/.test(file)||flags.some(x=>x!=='--write'))throw Error('Expected content/packs/<district>.json [--write]')
const pack:Pack=JSON.parse(readFileSync(file,'utf8'))
const path='content/authoring/districts/'+pack.id+'.aisles.json'
const prepared=loadSources(pack.map)
assert(prepared.some(s=>s.file===file))
const def=compile(prepared,pack.map)
await ready()
const w=new World(def),p=w.physics
const blocked:Record<string,Record<string,{reason:string,source?:string,at:number[]}>>={}
const hash=(a:unknown)=>createHash('sha256').update(JSON.stringify(a)).digest('hex')
const seats=()=>pack.entities.flatMap(e=>e.seat?[[e.id,e.seat.slots]]:[])
const candidates=hash(seats())
let verified=0,raw=0
try{
  w.advance(16)
  for(const e of pack.entities){
    if(!e.seat)continue
    assert.equal(e.body?.mode,'fixed','Movable chairs must be queried at runtime')
    const allowed=e.seat.slots.filter(slot=>{
      raw++
      const id=e.id+'.'+slot.id,s=w.seats.resolve(id)!
      p.ensure(s.p)
      const approach=seatReach(p,s)
      const q=vadd(s.p,forward(s.yaw),approach)
      p.ensure(q)
      const floor=p.support(q,.5,.7)
      const unavailable=(reason:string)=>{
        const row=blocked[e.id]??={}
        row[slot.id]={reason,source:slot.source,at:slot.at}
        return false
      }
      const dock=p.standBlocker(s.p,['player',s.host])
      if(dock)return unavailable('body / '+dock)
      if(!floor)return unavailable('missing footing')
      q[1]=floor.y+.012
      const aisle=p.standBlocker(q,['player'])
      if(aisle)return unavailable('aisle / '+aisle)
      if(!planTransfer(p,{p:q,yaw:s.yaw+Math.PI,pitch:0},'sit',s.host,id,s.p,s.yaw))return unavailable('turn / '+floor.id)
      if(!planTransfer(p,{p:s.p,yaw:s.yaw,pitch:0},'stand',s.host,id,s.p,s.yaw))return unavailable('exit / '+floor.id)
      verified++
      return true
    })
    if(allowed.length)e.seat.slots=allowed
    else delete e.seat
  }
}finally{w.dispose()}
assert(verified>0)
const result={schema:1,file,candidates,ready:hash(seats()),raw,verified,unavailable:raw-verified,blocked}
if(flags.includes('--write')&&raw!==verified){
  // The same process can read back its filtered output without destroying
  // the original diagnostic. New authoring starts with a fresh Blender pack.
  writeFileSync(file,JSON.stringify(pack,null,2)+'\n')
  mkdirSync(dirname(path),{recursive:true})
  writeFileSync(path,JSON.stringify(result)+'\n')
}
console.log(JSON.stringify({...result,blocked:Object.keys(blocked).length}))
