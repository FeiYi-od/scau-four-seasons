// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import {unpack} from '../src/content/surface'

// Shared with test_fan_tape.py. An unaligned buffer and a 35-byte entry
// exercise both word alignments. The first parent repaints, the second retires.
const xyz='0180fdff010002006300ff7f2a00f9ff0000',ramp='000001000200030004000500060007000800'
const tape=Buffer.from(xyz+ramp+xyz+ramp+ramp,'hex')
const body=Buffer.alloc(40,0x5a)
function header(){
  return {name:'relief',pages:[[0,0,'steps',1]],fanTape:{schema:1,bytes:90,stamp:215507744},
    relief:{bytes:22,fans:[['0123456789abcdef',2,17,4,4,4,[0],[[3,null,3,true],[1,null,0]]]]}}
}
function raw(head:unknown,binary=tape,prefix=body){
  const h=Buffer.from(JSON.stringify(head)),pad=Buffer.alloc(7)
  pad.writeUInt32LE(h.length,3)
  return Buffer.concat([pad,h,prefix,binary]).subarray(3)
}

test('Fan tape / old, new and combined packets yield exactly the same ordered vertices',()=>{
  const a=[-32767,-3,1,2,99,32767,42,-7,0],b=[0,1,2,3,4,5,6,7,8]
  const fans=[['0123456789abcdef',2,17,4,4,4,[0],[[3,a,[...b,...a,...b],true],[1,b,[]]]]]
  const {fanTape,...base}=header()
  const legacy={...base,relief:{bytes:22,fans}}
  const plain=unpack(raw(legacy,Buffer.alloc(0)))
  assert.equal(fanTape.bytes,tape.length)
  assert.deepEqual(plain,{header:legacy,data:body})
  assert.deepEqual(unpack(raw(header())),plain)
  const entries={recipes:['r'],blocks:[{before:10,edits:[],extension:[]}]}
  const h={...header(),entryTape:{schema:1,bytes:35,counts:[1]},relief:{...base.relief,entries}}
  const one=Buffer.from('000007000000007bff05'+xyz+'0100feff030000','hex')
  const result=unpack(raw(h,tape,Buffer.concat([body,one])))
  const prior={...entries,blocks:[{...entries.blocks[0],edits:[[7,[0,123,255,5],a,[1,-2,3],0]]}]}
  const expected={...legacy,relief:{...legacy.relief,entries:prior}}
  assert.deepEqual(result,{header:expected,data:body})
  assert.equal(JSON.stringify(result.header),JSON.stringify(expected))
  assert.throws(()=>unpack(raw(h,Buffer.concat([tape,one]))))
})

test('Fan tape / reject stale addresses, forged lengths, word overflow and shifted boundaries',()=>{
  const changes:((h:ReturnType<typeof header>)=>void)[]=[
    h=>{h.name='other'},h=>{h.fanTape.schema++},h=>{h.fanTape.bytes++},h=>{h.fanTape.stamp++},
    h=>{h.relief.bytes--},h=>{h.pages[0][3]=2},h=>{h.relief.fans[0][1]=3},
    h=>{h.relief.fans[0][7]=[[1,null,0],[3,null,3,true]]},
    h=>{h.relief.fans[0][7]=[[1,null,3,true],[1,null,0]]},
    h=>{h.relief.fans[0][7]=[[3,null,2,true],[1,null,1]]},
    h=>{h.relief.fans[0][7]=[[3,null,129],[1,null,0]]},
    h=>{h.relief.fans[0][7]=[[3,null,3],[1,null,0]]},
  ]
  for(const change of changes){
    const h=header()
    change(h)
    assert.throws(()=>unpack(raw(h)),/fan/)
  }
  for(const i of [0,17,18,71,89]){
    const bad=Buffer.from(tape)
    bad[i]^=1
    assert.throws(()=>unpack(raw(header(),bad)),/fan/)
  }
  const overflow=Buffer.from(tape)
  overflow.writeInt16LE(-32768,36)
  assert.throws(()=>unpack(raw(header(),overflow)),/fan coordinate/)
  assert.throws(()=>unpack(raw(header(),tape.subarray(1))),/boundary/)
  assert.throws(()=>unpack(raw(header(),Buffer.concat([tape,Buffer.of(0)]))),/boundary/)
})
