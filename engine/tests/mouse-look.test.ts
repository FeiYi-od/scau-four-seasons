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
  for(let i=0;i<3;i++)assert(Math.abs(turn.take()!.x-.18)<1e-8)
  assert(Math.abs(turn.take()!.x-.06)<1e-8)
  assert.equal(turn.take(),undefined)
  turn.add(3,2)
  const {x,y}=turn.take()!
  assert(Math.hypot(x,y)<=.181)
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
  // A new session without capture must never compare absolute coordinates
  // across two different visits to the canvas or replay a cursor warp.
  const fallback=new EventTarget() as HTMLCanvasElement
  let pan=0
  const free=new MouseLook(fallback,x=>pan+=x,()=>{})
  free.enter()
  const drag=(x:number)=>free.follow({clientX:x,clientY:20,pointerType:'mouse',target:fallback} as unknown as PointerEvent)
  drag(13);drag(23);drag(801);drag(796)
  assert.equal(pan,5)
  fallback.dispatchEvent(new Event('pointerleave'))
  drag(760);drag(774)
  assert.equal(pan,19)
})
