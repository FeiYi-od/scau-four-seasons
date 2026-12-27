// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {CloseCombat} from '../src/app/closeCombat'
import {DT} from '../src/kernel/protocol'
import type {World} from '../src/kernel/world'
import type {Vec} from '../src/content/schema'
import {OnFoot,desiredVelocity,moveVelocity} from '../src/vendor/leonida/OnFoot'
import {ThirdPersonCamera} from '../src/vendor/leonida/ThirdPersonCamera'
import {AdaptiveResolution} from '../src/vendor/kinema/AdaptiveResolution'
import {computeRunLean} from '../src/vendor/kinema/runLean'

const near=(a:number,b:number)=>assert(Math.abs(a-b)<1e-6,`expected ${b} got ${a}`)
test('LEONIDA / diagonals, camera-relative travel, braking and the vertical channel',()=>{
  const keys=new Set(['KeyW','KeyD']),move=new OnFoot(keys)
  const axis=move.moveAxis(move.axis)
  const v:Vec=[0,2.3,0],want=desiredVelocity(axis.x,axis.y,Math.PI/2,5.7)
  near(Math.hypot(want[0],want[2]),5.7)
  assert(want[0]<0&&want[2]<0)
  moveVelocity(v,want,DT)
  near(Math.hypot(v[0],v[2]),20*DT)
  for(let i=0;i<30;i++)moveVelocity(v,want,DT)
  near(v[0],want[0]);near(v[2],want[2])
  moveVelocity(v,[0,0,0],DT)
  near(Math.hypot(v[0],v[2]),5.7-28*DT)
  assert.equal(v[1],2.3)
  keys.clear()
  assert.deepEqual(move.moveAxis(axis),{x:0,y:0})
})
test('LEONIDA / a projected shoulder offset and smooth aim do not turn the player',()=>{
  const cam=new ThirdPersonCamera(),player={position:new Vector3(1,0,2)}
  cam.computeThirdPerson(player,Math.PI/2,0,3,.35,1.3,0)
  near(cam.desiredPos.x,4);near(cam.desiredPos.y,1.3);near(cam.desiredPos.z,1.65)
  near(cam.updateAim(true,.125),.5)
  near(cam.updateAim(true,.125),1)
  near(cam.updateAim(false,.22),0)
  assert.deepEqual(player.position.toArray(),[1,0,2])
})
test('combat / a click is not a hold, drag, chord, cancelled press or dodge',()=>{
  const c=new CloseCombat()
  c.press(21,300);assert(c.release(25,354));assert(!c.release(25,355))
  c.press(31,430);c.drag(-4,5);c.drag(4,-5);assert(!c.release(34,489))
  c.press(34,502);c.engage();assert(c.guarding);assert(!c.release(35,508))
  c.press(38,603);c.update(55);assert(c.guarding);assert(!c.release(56,625))
  c.press(61,705);c.cancel();assert(!c.guarding&&!c.release(62,722))
  c.press(81,1000);assert(!c.release(84,1330))
  const w={state:{tick:150}} as World
  c.press(150,2020);assert(c.evade(w,0,0))
  const now=c.update(162)!
  assert(now.y<0&&now.x===0&&now.lean>.97)
  assert(!c.evade(w,1,0))
  assert(!c.release(162,2100))
  assert(!c.update(178))
  assert(!c.evading)
})
test('combat / lock keeps one visible standing person, checks cover and drops a fall',()=>{
  const c=new CloseCombat()
  const a={p:[.22,0,-.98],impact:undefined as {response:string}|undefined},b={p:[0,0,-2.95]}
  let blocked=false,casts=0
  const scene={
    actor:{p:[0,0,0]},state:{tick:0,social:{people:{a,b}}},
    society:{neighbours:[{id:'a'},{id:'b'}],active:()=>true,kits:new Set(),errands:{}},
    physics:{cast(){casts++;return blocked?{id:'wall'}:undefined}}
  }
  const w=scene as unknown as World
  assert.equal(c.bearing(w,.2,DT),.2);assert.equal(casts,0)
  c.press(0,0);c.update(20);scene.state.tick=20
  assert(c.bearing(w,0,DT)<0);assert.equal(c.target,'a')
  b.p=[0,0,-.7];scene.state.tick++
  c.bearing(w,0,DT);assert.equal(c.target,'a')
  blocked=true;scene.state.tick+=6;c.bearing(w,0,DT)
  assert.equal(c.target,null)
  scene.state.tick+=35;c.bearing(w,0,DT);assert.equal(c.target,null)
  blocked=false;scene.state.tick+=10;c.bearing(w,0,DT);assert.equal(c.target,'b')
  Object.assign(b,{impact:{response:'fall'}})
  c.bearing(w,0,DT);assert.equal(c.target,null)
  c.cancel();assert(!c.guarding)
})
test('Kinema / lean clamps, one load spike is ignored, CPU limits do not keep blurring the picture',()=>{
  near(computeRunLean(0,5),0)
  near(computeRunLean(5.7,9),-.22);near(computeRunLean(5.7,-9),.22)
  const ar=new AdaptiveResolution()
  ar.update(480);near(ar.scale,1)
  for(let i=0;i<20;i++)ar.update(26)
  near(ar.scale,.9)
  for(let i=0;i<120;i++)ar.update(26)
  near(ar.scale,1)
})
