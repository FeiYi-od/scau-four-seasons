// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import {walkReport} from './walk-report.mjs'

test('route timing isolates crossings, repeated callbacks, shader calls and cached transfers',()=>{
  const initial={p:[0,1,0],bytes:5}
  const shots=[{at:20,end:60,p:[3,9,4],bytes:15,phase:'first'},
    {at:60,end:100,p:[0,1,0],bytes:20,phase:'return'}]
  const bench={start:20,frames:[[21,18,0,200],[48,26,1,5],[52,4,1,5],[56,4,2,2],[83,27,3,6],[94,11,4,3]],
    ops:[[2,'compileShader'],[59,'linkProgram'],[60,'bufferData']],long:[[4,52]],
    assets:[['/x',58,67,211],['/x',70,71,0]]}
  const {initial:start,legs:[a,b]}=walkReport({initial,shots,bench})
  assert.deepEqual([start.compiles,start.longTasks,start.rafMs],[1,1,null])
  assert.deepEqual([a.over25,a.links,a.rafMs.count,a.submitMs.count,a.submitMs.p95],[1,1,3,2,5])
  assert.deepEqual([a.transfers,a.transferBytes,a.displacement,a.readBytes],[1,211,5,10])
  assert.deepEqual([b.over25,b.requests,b.transfers,b.links,b.bufferUploads],[0,1,0,0,1])
})
