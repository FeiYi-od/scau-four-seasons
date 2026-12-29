// SPDX-License-Identifier: MIT
// Regression for camera paths, reassigned soldier rigs and the handoff to
// instanced poses. Run via optional/tests/command.test.ts or Node 24.
const assert=require('node:assert/strict');
const {createCameraMove,followTurn}=require('./zoom.js');
const {createCrowd}=require('./crowd.js');
const {makeTrooper,releaseTrooperAssets}=require('./trooper.js');
const near=(a,b)=>assert(Math.abs(a-b)<1e-6,[a,b].join(' vs '));
for(const hz of [24,60,144]){
 const orbit={rate:0};
 for(let i=0;i<hz;i++)assert(Math.abs(followTurn(orbit,Math.PI,9,1/hz))*hz<=1.261);
 assert.equal(followTurn(orbit,1.5,49,1/hz),0);
 assert(Math.abs(followTurn(orbit,-Math.PI,9,2))<=.064);
 const r={x:20,z:13,d:420,angle:3.12,tilt:.38,follow:-1,flight:-1};
 const move=createCameraMove(r);
 move.start(20,13,8.6,-3.12,.21,3);
 const target={x:20,z:13};
 let frames=0;
 while(move.active){
  const d=r.d;
  target.x+=.01;
  move.tick(1/hz,target);
  assert(r.d<=d&&r.d>=8.6-1e-6&&r.desired===r.d);
  assert(r.angle>=3.12&&r.angle<3.18);
  assert(++frames<3*hz)
 }
 near(r.x,target.x);near(r.d,8.6);assert.equal(r.follow,3);
 move.start(-620,217,8.6,-2.82,.42,-1);
 let top=0;
 while(move.active){move.tick(1/hz);top=Math.max(top,r.d)}
 assert(top>290);near(r.x,-620);near(r.z,217);near(r.d,8.6);
 move.start(85,-120,212,1.5,.1,4);
 move.tick(1/30,{x:85,z:-120});
 move.cancel();const held={...r};
 assert.equal(r.follow,-1);assert.equal(move.tick(.02,target),false);
 assert.deepEqual(r,held);
 move.start(85,-120,212,1.5,.1,4);
 move.tick(.021,null);
 assert(!move.active&&r.follow<0);
}
console.log('PASS zoom, moving subject, high arch, user interruption and lost contact');

// Use the same ESM instance as the rigs. The node:test wrapper awaits this promise.
module.exports=import('three').then(checkCrowd);
function checkCrowd(T){
 const scene=new T.Scene(),eye=new T.Vector3(0,1,0),aim=new T.Vector3(0,1,30);
 const crowd=createCrowd(scene,{height:()=>0});
 const patrols=()=>scene.children.filter(o=>o.visible&&o.name.startsWith('Patrol '));
 let time=1;
 function show(ids,z=5,reset=false){
  const foot=ids.flatMap((j,n)=>[j,4*n,z*100,0,0,100,0]);
  const s={time:time+=.05,u:[{t:0,i:6,k:2,x:0,z,people:ids.length,foot}]};
  crowd.draw(s,eye,.05,reset,false,()=>true,aim);
  return patrols()
 }
 const ref=new Map();
 for(let i=0;i<15;i++){
  const [p]=show([i]);
  ref.set(i,[p.name,p.children[0].geometry,p.children[0].scale.x])
 }
 assert.equal(new Set([...ref.values()].map(a=>a[0])).size,4);
 assert.equal(scene.children.filter(o=>o.name.startsWith('Patrol ')).length,1);
 for(const i of [6,14,3,1,12,0,2,9,6]){
  const [name,high,height]=ref.get(i);
  const [a]=show([i],6,true);
  assert.equal(a.name,name);assert.equal(a.children[0].geometry,high);
  near(a.children[0].scale.x,height);
  const [l]=show([i],26),low=l.children[0].geometry;
  assert.notEqual(low,high);assert.equal(l.name,name);
  show([i],41);
  const instanced=scene.children.filter(o=>o.visible&&o.morphTexture);
  assert.equal(instanced.length,1);
  const m=new T.Matrix4();instanced[0].getMatrixAt(0,m);
  near(m.elements[0],height);near(m.elements[5],height);
  assert.equal(instanced[0].geometry.attributes.uv,low.attributes.uv);
  show([i],5);
  assert.equal(a.children[0].geometry,high)
 }
 const models=show([1,2,3,4,5,6],5,true);
 for(const a of models){
  const [name,geometry]=ref.get(Math.round(a.position.x/.04)+1);
  assert.equal(a.name,name);assert.equal(a.children[0].geometry,geometry)
 }
 crowd.dispose();assert.equal(patrols().length,0);
 const soldier=makeTrooper(0,true,2),bones=soldier.root.children[0].skeleton;
 soldier.setStyle(1);assert.equal(soldier.root.children[0].skeleton,bones);
 bones.dispose();releaseTrooperAssets();
 console.log('PASS uniform, height and UV identity across all slots, recycled skeletons and LOD');
}
