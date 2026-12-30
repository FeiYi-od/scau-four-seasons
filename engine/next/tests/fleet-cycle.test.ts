// SPDX-License-Identifier: MIT
// Exercise the same controls for every fitted driver, including the SO7
// base rig. The display-only HN-001 has no seat to enter.
import assert from 'node:assert/strict'
import {readFileSync,readdirSync} from 'node:fs'
import test,{after} from 'node:test'
import {fixture} from './fixture'
import {additions} from '../src/court'
import {Ground} from '../src/ground'
import {Motor} from '../src/drive'
import {blank,Game} from '../src/sim'
import type {Mount} from '../src/fleet/schema'

const dir='local/v15/rebind/fleet/'
const models:Mount[]=readdirSync(dir).filter(n=>n.endsWith('.json')).map(n=>JSON.parse(readFileSync(dir+n,'utf8')))
const g=await fixture(additions)
const wall=14
const lane=new Ground(g.data,[['pad',0,74.94,0,18,.12,48,0],['wall',0,76,wall,18,2,.04,0]],[],false)
lane.world.step()
after(()=>{g.world.free();lane.world.free()})

test('only the autonomous exhibit lacks a driving position',()=>{
  assert.deepEqual(models.filter(m=>!m.seats.length).map(m=>m.id),['hn001'])
})

for(const model of [undefined,...models.filter(m=>m.seats.length)]){
  const name=model?.id??'so7'
  test(name+' / board, drive, steer both ways, stop and leave on foot',()=>{
    const s=new Game(g,undefined,model,false),c=s.car
    const transfer=()=>{
      s.step({...blank(),actions:['use']})
      for(let i=0;i<810&&s.trip;i++)s.step(blank())
      assert(!s.trip)
    }
    transfer()
    assert(s.ride&&!s.rear)
    const start=c.at(0,0,0)
    for(const side of [1,-1]){
      for(let i=0;i<30;i++)s.step({...blank(),move:1,left:side*.26})
      assert(c.steer*side>.01)
    }
    assert(c.speed>.35&&Math.hypot(c.x-start.x,c.z-start.z)>.3)
    for(let i=0;i<120;i++)s.step({...blank(),brake:true})
    assert(Math.abs(c.speed)<.05)
    transfer()
    assert(!s.onBoard&&s.p.grounded&&g.safe(s.p))
    assert.deepEqual(s.events.filter(e=>e.name==='car.enter'||e.name==='car.leave'||e.name==='support.recover').map(e=>e.name),
      ['car.enter','car.leave'])
  })
  test(name+' / thin barrier stops the entire chassis and leaves reverse available',()=>{
    const c=new Motor(0,75,0,0,model)
    c.speed=8
    let impact=0
    for(let i=0;i<180;i++){
      c.drive(lane,1,0,false,true)
      impact=Math.max(impact,c.impact)
      assert(c.z+c.dims.length/2<wall)
    }
    const end=c.z
    assert(impact>1&&Math.abs(c.speed)<.06)
    for(let i=0;i<90;i++)c.drive(lane,-1,0,false,true)
    assert(c.speed<-.2&&c.z<end-.2)
  })
}
