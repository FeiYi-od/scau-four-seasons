// SPDX-License-Identifier: MIT
import test,{after} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {fixture} from './fixture'
import {Ground,type Box} from '../src/ground'
import {Motor,step} from '../src/drive'
import {stockName} from '../src/parking'
import type {Entity} from '../../src/content/schema'
import type {Mount} from '../src/fleet/schema'

const campus=await fixture()
// Short, level slabs keep sphere casts precise over the whole straight.
// The synthetic strip crosses unrelated campus land-cover cells.
const road:Box[]=Array.from({length:132},(_,i)=>['pad'+i,0,74.94,(i-1)*32,12,.12,32,0])
const g=new Ground(campus.data,road,[],false)
g.kind=()=> 'paved'
g.world.step()
after(()=>{g.world.free();campus.world.free()})
const pack=JSON.parse(readFileSync('content/packs/campus.fleet76.json','utf8'))
const arrow=pack.entities.find((e:Entity)=>e.id==='fleet.arrow')
const race:Mount=JSON.parse(readFileSync('local/v15/rebind/fleet/'+stockName(arrow)+'.json','utf8'))

test('Arrow 26 accelerates through the gears on four contact patches and brakes to rest',t=>{
  assert.equal(race.id,'f76Arrow26')
  const car=new Motor(0,75,0,0,race)
  const times:number[]=[]
  for(let i=1;i<=40/step;i++){
    car.drive(g,1,0,false,true)
    if(times.length<3&&car.speed*3.6>=100*(times.length+1))times.push(i*step)
  }
  const top=car.speed*3.6,z=car.z
  assert(times[0]>=2.4&&times[0]<=2.61)
  assert(times[1]>=4.5&&times[1]<=5.5)
  assert(times[2]>times[1]&&times[2]<12)
  assert(top>348&&top<352&&Math.abs(car.y-75)<.03)
  let frames=0
  while(car.speed>.01&&frames<360){car.drive(g,0,0,true,true);frames++}
  const distance=car.z-z
  assert(Math.abs(car.speed)<.02&&distance>120&&distance<210)
  t.diagnostic(JSON.stringify({times,top,braking:frames*step,distance}))
  for(let i=0;i<180;i++)car.drive(g,-1,0,false,true)
  assert(car.speed< -4&&car.speed>= -6.81)
})

test('Arrow 26 full-speed sweep stops before a thin barrier',()=>{
  const lane=new Ground(campus.data,[road[1],road[2],['rail',0,75.8,20,12,1.6,.04,0]],[],false)
  try{
    lane.world.step()
    const car=new Motor(0,75,0,0,race)
    car.speed=350/3.6
    let peak=0
    for(let i=0;i<45;i++){
      car.drive(lane,1,0,false,true)
      peak=Math.max(peak,car.z)
      assert(car.z+race.length/2<20)
    }
    assert(peak>17)
  }finally{lane.world.free()}
})
