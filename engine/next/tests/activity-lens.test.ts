// SPDX-License-Identifier: MIT
import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera} from 'three'
import type {Vec} from '../../src/content/schema'
import type {World} from '../../src/kernel/world'
import type {View} from '../../src/view/scene'
import {activityLens} from '../src/activityLens'

function drop(obstruction?:'wall'|'load'){
 const camera=new PerspectiveCamera()
 const actor={p:[0,.1,0],stance:{low:true,phase:1},held:'toy'}
 const physics={castCamera:(from:Vec,_to:Vec,_r:number,skip:string[])=>{
   if(!skip.includes('toy')&&(from[2]<.01||obstruction==='load'))return {id:'toy',distance:0}
   if(obstruction==='wall')return {id:'wall',distance:1.25-from[2]}
   return null
 }}
 const frame=activityLens({actor,physics} as unknown as World,{camera,eyeView:false} as View)
 camera.position.set(0,.97,3.2)
 frame(1/60,true)
 actor.held=''
 camera.position.set(0,.97,3)
 frame(1/60,false)
 return camera.position.z
}
test('releasing a toy from a crouch cannot pull the chase camera into the player',()=>{
 assert(drop()>3.15)
})
test('the release camera still stops at other geometry and at a load crossing the lens',()=>{
 const z=drop('wall')
 assert(z>1.15&&z<1.21)
 assert(drop('load')<=.49)
})
