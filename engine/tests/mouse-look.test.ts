// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import {MouseLook,MousePan} from '../src/app/mouseLook'

test('mouse / ordinary aim is immediate, batched events are bounded and reversing cancels overshoot',()=>{
  const turn=new MousePan()
  turn.add(.02,.01)
  assert.deepEqual(turn.take(),{x:.02,y:.01})
  turn.add(.07,0);turn.add(-.07,0)
  assert.equal(turn.take(),undefined)
  turn.add(.25,0);turn.add(.35,0)
  assert.equal(turn.take()!.x,.36)
  assert(Math.abs(turn.take()!.x-.24)<1e-8)
  assert.equal(turn.take(),undefined)
  turn.add(3,2)
  const {x,y}=turn.take()!
  assert(Math.hypot(x,y)<=.361)
  turn.add(-.01,-.02)
  assert.deepEqual(turn.take(),{x:-.01,y:-.02})
  turn.add(1,0);turn.clear()
  assert.equal(turn.take(),undefined)
})

test('mouse / first relative frame belongs to the player, even before pointerlockchange',t=>{
  const doc=Object.assign(new EventTarget(),{
    pointerLockElement:null as EventTarget|null,
    exitPointerLock(){} // Delay acknowledgement, as the browser does.
  })
  for(const [key,value] of Object.entries({window:{clearTimeout,setTimeout,innerWidth:1600,innerHeight:900},document:doc})){
    const before=Object.getOwnPropertyDescriptor(globalThis,key)
    Object.defineProperty(globalThis,key,{value,configurable:true})
    t.after(()=>{if(before)Object.defineProperty(globalThis,key,before);else Reflect.deleteProperty(globalThis,key)})
  }
  const canvas=Object.assign(new EventTarget(),{requestPointerLock:async()=>{}})
  let dx=0,releases=0
  const mouse=new MouseLook(canvas as unknown as HTMLCanvasElement,x=>dx+=x,()=>releases++)
  const relative=()=>doc.dispatchEvent(Object.assign(new Event('mousemove'),{movementX:7,movementY:0}))
  const change=()=>doc.dispatchEvent(new Event('pointerlockchange'))
  mouse.enter()
  doc.pointerLockElement=new EventTarget()
  relative()
  assert.equal(dx,0)
  doc.pointerLockElement=canvas
  // pointermove is consumed, so an active aim/drag cannot count the same delta twice.
  assert(mouse.follow({pointerType:'mouse'} as PointerEvent))
  relative()
  assert.equal(dx,7)
  change();relative()
  assert.equal(dx,14)
  doc.dispatchEvent(Object.assign(new Event('mousemove'),{movementX:-800,movementY:450}))
  assert.equal(dx,14)
  mouse.suspend();relative()
  assert.equal(dx,14)
  doc.pointerLockElement=null;change()
  mouse.resume()
  doc.pointerLockElement=canvas;relative();change()
  assert.equal(dx,21)
  doc.pointerLockElement=null;relative();change()
  assert.equal(dx,21)
  assert.equal(releases,1)
  assert(!mouse.engaged)
})
