// SPDX-License-Identifier: MIT
import test from 'node:test'
import assert from 'node:assert/strict'
import {BoxGeometry,Group,Mesh,Vector3} from 'three'
import {VehicleDetails} from '../src/view/vehicle/proximity'

function model(segments=1){
  const root=new Group(),part=new Mesh(new BoxGeometry(1,1,1,segments,segments,segments))
  part.name='Rotor';root.add(part)
  return {root,part}
}
const flush=()=>new Promise<void>(resolve=>setImmediate(resolve))

test('vehicle detail / one request, independent steering, shared fine geometry and a stable distance band',async()=>{
  const a=model(),b=model(),fine=model(3),base=a.part.geometry,eye=new Vector3(0,0,120)
  let n=0
  const levels=new VehicleDetails(async()=>{n++;return fine.root},false)
  levels.bind(a.root,'sample');levels.bind(b.root,'sample')
  b.root.position.z=120
  levels.update(new Vector3(0,0,60),.56)
  assert.equal(n,0)
  eye.z=8
  levels.update(eye,.56)
  assert.equal(a.part.geometry,base)
  a.part.rotation.x=2.12
  await flush()
  levels.update(eye,.56)
  assert.equal(a.part.geometry,fine.part.geometry)
  assert.equal(a.part.rotation.x,2.12)
  assert.notEqual(b.part.geometry,fine.part.geometry)
  b.root.position.z=0
  eye.z=13
  levels.update(eye,.56)
  assert.equal(a.part.geometry,fine.part.geometry)
  assert.notEqual(b.part.geometry,fine.part.geometry)
  eye.z=8
  levels.update(eye,.56)
  assert.equal(b.part.geometry,fine.part.geometry)
  assert.equal(n,1)
  eye.z=22;levels.update(eye,.56)
  assert.equal(a.part.geometry,base)
})

test('vehicle detail / leave while pending, then request a stationary showroom preview',async()=>{
  const a=model(),preview=model(),fine=model(2),base=a.part.geometry
  const requests:AbortSignal[]=[]
  const levels=new VehicleDetails(async(_,signal)=>{requests.push(signal);return fine.root},true)
  levels.bind(a.root,'near')
  levels.update(new Vector3(),.56)
  levels.update(new Vector3(0,0,50),.56)
  assert(requests[0].aborted)
  await flush()
  let done=false
  levels.preview(preview.root,'near',()=>{done=true})
  await flush()
  assert(done)
  assert.equal(a.part.geometry,base)
  assert.equal(preview.part.geometry,fine.part.geometry)
})
