// SPDX-License-Identifier: GPL-3.0-only
// Requires Node and three; no browser, network or GPU needed.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Group, Box3} from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {Ride,loop,road,scale,wheelSet,startS} from './motion.js';
import {mounts} from './mounts.js';

const [input,html]=process.argv.slice(2);
assert(input, 'Usage: node test.mjs Campus-Cart.glb [ride.html]');
const bin=await readFile(input);
const {scene:cart}=await new GLTFLoader().parseAsync(
  bin.buffer.slice(bin.byteOffset,bin.byteOffset+bin.byteLength),'');
const group=new Group();
cart.rotation.y=-Math.PI/2;
cart.scale.setScalar(scale);
group.add(cart);
const anchors=mounts(group);
assert.equal(Object.keys(anchors).length,5);
for(const node of Object.values(anchors))assert(!node.isMesh);
group.updateMatrixWorld(true);
const grip=cart.getObjectByName('HandleChrome');
assert(grip);
const bounds=new Box3().setFromObject(grip,true);
for(const n of [anchors.left,anchors.right])assert(bounds.containsPoint(n.position));
const seat=anchors.seat.position;
assert(seat.y>new Box3().setFromObject(cart.getObjectByName('Basket_ribsWire'),true).min.y);
assert(seat.y<new Box3().setFromObject(cart.getObjectByName('Basket_beltsWire'),true).max.y);
assert(anchors.eye.position.y>seat.y);
assert(anchors.push.position.z<anchors.left.position.z);
const ride=new Ride(), wheels=wheelSet(cart);
assert.equal(wheels.length,4);
const dt=1/120;
function assertGround() {
  cart.updateWorldMatrix(true,true);
  for(const {wheel} of wheels) {
    const box=new Box3().setFromObject(wheel,true);
    assert(Math.abs(box.min.y)<.0015);
  }
}
assertGround();
function advance(seconds,actions={}) {
  for(let i=0;i<Math.round(seconds/dt);i++){
    const v=ride.speed;
    ride.step(dt,actions);
    if(!ride.paused)wheels.forEach(w=>w.roll((v+ride.speed)*.5,ride.yawRate,dt));
    const {x,z}=ride.pose;
    const offset=Math.hypot(x,Math.max(0,Math.abs(z)-60))-24;
    assert(Math.abs(offset-ride.offset)<1e-5);
    assert(Math.abs(offset)<3.58);
    assert(Number.isFinite(ride.m+ride.steps+ride.angle));
  }
}
advance(10);
for(const {wheel,r} of wheels)assert(Math.abs(wheel.rotation.z+ride.m/r)<1e-5);
advance(54);
assert(ride.pose.z>60 && ride.yawRate>0);
assert(wheels[0].caster.rotation.y>0 && wheels[2].caster.rotation.y<0);
assert(Math.abs(wheels[0].wheel.rotation.z)<Math.abs(wheels[1].wheel.rotation.z));
assertGround();
advance(233);
assert(ride.s>startS+loop && ride.s<startS+loop*2);
assert.deepEqual(Object.keys(road(0,1)),Object.keys(ride.pose));
ride.paused=true;
const frozen=JSON.stringify(ride);
advance(3,{walk:true,steer:1});
assert.equal(frozen,JSON.stringify(ride));
ride.paused=false;
ride.auto=false;
advance(2,{stop:true});
assert.equal(ride.speed,0);
advance(15,{walk:true,steer:1});
assert(ride.offset< -3);
advance(15,{walk:true,steer:-1});
assert(ride.offset>3);
ride.auto=true;
advance(20);
assert(Math.abs(ride.offset-1.64)<.001);
ride.reset();wheels.forEach(w=>w.reset());
assert.equal(ride.fraction,0);
assert(wheels.every(w=>w.caster.rotation.y===0&&w.wheel.rotation.z===0));
if(html){
  const s=await readFile(html,'utf8');
  assert(s.includes('Copyright')&&s.includes('three.js authors'));
  assert(!s.includes('/*BUNDLE*/'));
  assert(!/<(?:img|script|link)[^>]+\s(?:src|href)=/i.test(s));
}
console.log('PASS: GLB, handgrips, ground, turns, one lap, manual steering, braking, pause, reset');
