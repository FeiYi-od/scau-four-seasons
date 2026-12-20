import assert from 'node:assert/strict'
import test from 'node:test'
import {vehicleTitle,titleFrame} from '../src/ui/rideTitle'
import type {Entity} from '../src/content/schema'
import {HZ} from '../src/kernel/protocol'

test('model names do not depend on a parking bay, and a new vehicle can supply its own',()=>{
  const badge={name:'东风里 09',category:'轻型电动车'}
  const model:Entity={id:'bike',p:[0,0,0],name:'北门 · 090',view:{kind:'vehicle',badge}}
  assert.deepEqual(vehicleTitle(model),badge)
  assert.deepEqual(vehicleTitle({...model,name:'南门 · 017'}),badge)
  assert.equal(vehicleTitle({...model,view:undefined}).name,model.name)
})
test('mount caption eases in and clears completely within 4.2 seconds of game time',()=>{
  assert.equal(titleFrame(10,9),undefined)
  assert.equal(titleFrame(10,10)?.opacity,0)
  assert.equal(titleFrame(10,10+HZ)?.opacity,1)
  assert.ok(titleFrame(10,10+4*HZ)!.opacity<.35)
  assert.equal(titleFrame(10,10+Math.ceil(4.2*HZ)),undefined)
})
