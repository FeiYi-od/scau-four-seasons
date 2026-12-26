// SPDX-License-Identifier: MIT
import test from 'node:test'
import assert from 'node:assert/strict'
import type {Vec} from '../../src/content/schema'
import type {World} from '../../src/kernel/world'
import type {Transition} from '../../src/kernel/protocol'
import {seatAngle} from '../src/seatAngle'
import {transferSample} from '../../src/systems/transfer'

function fixture(obstruction=true,vehicle=false){
 const slot='chair.place',host='chair'
 const seat={p:[0,0,0],yaw:0,height:.44,host,slot}
 const actor={seated:seat,transition:null as Transition|null,yaw:0}
 let reads=0
 const physics={castCamera:(from:Vec,to:Vec,_radius:number,skip:string[])=>{
   reads++
   assert(skip.includes(host)&&skip.includes('player'))
   if(obstruction&&Math.abs(to[0]-from[0])<.7)return {id:'trunk',distance:.75}
   return null
 }}
 const state={vehicles:vehicle?{[host]:{}}:{}}
 const w={actor,seats:{resolve:()=>seat},physics,state} as unknown as World
 const t:Transition={kind:'sit',host,id:slot,side:1,walk:[0,0,-1],via:[0,0,-.43],dock:[0,0,0],
   initialYaw:-1.43,yaw:0,initialPitch:-.19,index:0,duration:123,reversing:false}
 return {actor,t,read:seatAngle(w),casts:()=>reads}
}

test('the tree can select a shoulder once without steering a seated player or overriding the selected eye',()=>{
 const {actor,read,casts}=fixture()
 const view=read(false)!
 assert(view.yaw>0)
 const before=casts()
 actor.yaw=.42
 assert.equal(read(true),undefined)
 assert.equal(read(false)?.yaw,view.yaw)
 assert.equal(actor.yaw,.42)
 assert.equal(casts(),before)
 assert.equal(fixture(false).read(false)?.yaw,0)
 assert.equal(fixture(true,true).read(false),undefined)
})
test('a reversed sit retraces the same view and a new approach can use the opposite shoulder',()=>{
 const {actor,read,t}=fixture()
 actor.transition=t
 const sample=(i:number)=>{
   t.index=i
   actor.yaw=transferSample(t).yaw
   return read(false)!.yaw
 }
 assert.equal(Math.abs(sample(0)),0)
 const halfway=sample(24),end=sample(t.duration)
 assert(end<halfway&&halfway<0)
 t.reversing=true
 assert.equal(sample(24),halfway)
 assert.equal(Math.abs(sample(0)),0)
 actor.transition={...t,initialYaw:1.43,index:t.duration,reversing:false}
 actor.yaw=0
 assert.equal(read(false)?.yaw,-end)
})
