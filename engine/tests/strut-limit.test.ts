// SPDX-License-Identifier: MIT
import test from 'node:test'
import assert from 'node:assert/strict'
import {compile} from '../src/content/compiler'
import type {Entity,Pack,Vec} from '../src/content/schema'
import {World} from '../src/kernel/world'
import {ready,type Physics} from '../src/kernel/physics'
import {DT} from '../src/kernel/protocol'
import {roadFit,strutLimit} from '../src/systems/suspension'

await ready()
function testCar(stroke?:number){
  const e:Entity={id:'test.car',name:'Test',p:[0,.72,0],body:{shape:'box',mode:'kinematic',size:[1.9,1.4,4.8]},
    ride:{offset:[0,.72,0],wheelbase:3,wheelRadius:.35,maxSpeed:15,summon:true,parking:[],frontHub:[0,.35,-1.5],rearHub:[0,.35,1.5],
      seat:[-.4,.4,0],foot:[-.25,.27,-.51],grip:[-.23,.815,-.47],steeringPivot:[-.4,.815,-.47],steeringAxis:[0,0,1],
      cabin:{track:1.65,steps:[[.7,.27,0]],entry:[[-1.5,0,.42],[1.5,0,.42]],steeringRatio:12,
        eye:[-.4,1.2,-.13],headlights:[],...stroke===undefined?{}:{springTravel:stroke}}}}
  const data:Pack={schema:1,id:'test',map:'test',title:'car',spawn:'test.start',entities:[
    {id:'test.start',name:'start',p:[3,0,0],anchor:{target:[0,1,0]}},
    {id:'test.deck',name:'deck',p:[0,-.1,0],body:{shape:'box',mode:'fixed',size:[12,.2,12]}},e]}
  return compile([{data,file:'test.json'}],'test')
}

test('short struts / each declared stop is physical, and legacy rigs retain the original travel',()=>{
  for(const height of [0,-.2,.193])assert.throws(()=>testCar(height))
  for(const height of [.072,.098,undefined]){
    const w=new World(testCar(height))
    try{
      const s=w.defs.get('test.car')!.ride!
      assert.equal(strutLimit(s),height??.155)
      const p={support:()=>({y:0})} as unknown as Physics,origin:Vec=[0,0,0]
      const fit=roadFit(p,s,origin,origin,0,{yaw:0,pitch:0,roll:0},0,0,DT,.178,true)
      assert(typeof fit!=='string')
      const limit=height??.155
      assert(Math.abs(fit.springs[0]-Math.min(limit,Math.tan(.178)*.825))<1e-7)
      assert(Math.abs(fit.springs[1]+fit.springs[0])<1e-7)
      const save=w.save()
      save.state.vehicles['test.car'].springs=[limit,-limit,0,0]
      w.load(save)
      assert.deepEqual(w.state.vehicles['test.car'].springs,[limit,-limit,0,0])
      if(height!==undefined){
        save.state.vehicles['test.car'].springs[2]=height+.001
        assert.throws(()=>w.load(save),/invalid-vehicle/)
      }
    }finally{w.dispose()}
  }
})
