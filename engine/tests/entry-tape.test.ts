// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {unpack} from '../src/content/surface'

// Shared with test_entry_tape.py. Non-zero byte offset, a face above 65535,
// signed extrema, and a full-coordinate edit in the middle of a block.
const tape=Buffer.from(
  '010007000000007bff050180fdff010002006300ff7f2a00f9ff000001800000ff7f00'+
  '010070110100007bff050180fdff010002006300ff7f2a00f9ff000001000200fdff01','hex')
const old=[-32767,-3,1,2,99,32767,42,-7,0],ink=[0,123,255,5]
const before=[7,ink,old,[-32767,0,32767],0],middle=[22,ink,old,old,0],after=[70000,ink,old,[1,2,-3],1]
const body=Buffer.alloc(18+22,0x5a)
function header(){
  return {name:'relief',pages:[[0,0,'steps',1]],entryTape:{schema:1,bytes:70,counts:[0,2]},
    relief:{bytes:22,entries:{recipes:['a','b'],blocks:[
      {before:1,extension:[],edits:[]},{before:70001,extension:[],edits:[middle]}]}}}
}
function raw(head:unknown,tail=tape){
  const h=Buffer.from(JSON.stringify(head)),pad=Buffer.alloc(11)
  pad.writeUInt32LE(h.length,7)
  return Buffer.concat([pad,h,body,tail]).subarray(7)
}
test('Entries / binary and inline edits reconstruct the exact legacy packet in source order',()=>{
  const h=header()
  const {entryTape,...legacy}=header()
  legacy.relief.entries.blocks[1].edits=[before,middle,after]
  const plain=unpack(raw(legacy,Buffer.alloc(0)))
  assert.deepEqual(plain.header,legacy)
  assert.deepEqual(plain.data,body)
  assert.deepEqual(unpack(raw(h)),plain)
  assert.equal(JSON.stringify(unpack(raw(h)).header),JSON.stringify(legacy))
  assert.equal(entryTape.bytes,tape.length)
})
test('Entries / reject forged counts, wrong layer, truncated boundaries and unowned bytes',()=>{
  const changes:((h:ReturnType<typeof header>)=>void)[]=[
    h=>{h.name='other'},
    h=>{h.entryTape.schema++},h=>{h.entryTape.bytes++},h=>{h.relief.bytes--},
    h=>{h.entryTape.counts=[2]},h=>{h.entryTape.counts=[1,1]},
    h=>{h.entryTape.counts=[0,64001]},h=>{h.entryTape.counts=[1.5,.5]}
  ]
  for(const alter of changes){
    const h=header()
    alter(h)
    assert.throws(()=>unpack(raw(h)),/entry tape/)
  }
  assert.throws(()=>unpack(raw(header()).subarray(0,-1)),/boundary/)
  assert.throws(()=>unpack(raw(header(),Buffer.concat([tape,Buffer.of(0)]))),/boundary/)
})
test('Entries / reject crossed owners, duplicate faces, bad recipe and noncanonical signed words',()=>{
  for(const [at,value] of [[0,0],[2,22],[34,2],[35,0],[37,7],[37,70001],[10,32768],[63,32768]]){
    const changed=Buffer.from(tape)
    if(at===2||at===37)changed.writeUInt32LE(value,at)
    else if(at===10||at===63)changed.writeUInt16LE(value,at)
    else changed[at]=value
    assert.throws(()=>unpack(raw(header(),changed)),/entry/)
  }
})
