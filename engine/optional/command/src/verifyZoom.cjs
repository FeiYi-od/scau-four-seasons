const assert=require('node:assert/strict');
const {wheelScale,advance,shiftPivot,fieldPitch,fieldFov,createMapZoom}=require('./zoom.js');
const nw=(dy,mode=0)=>wheelScale({deltaMode:mode,deltaY:dy});
const close=(a,b,eps=1e-8)=>assert(Math.abs(a-b)<eps,[a,b].join(' vs '));
close(nw(100),1.19);close(nw(3,1),1.19);close(nw(0),1);close(nw(1)*nw(-1),1);
close(nw(4)**12,nw(48));close(nw(NaN),1);
for(const hz of [24,30,60,90,120,144,240]){
 const z={};let d=260;
 for(let i=0;i<hz;i++){
  const next=advance(z,d,260/1.19,1/hz);
  assert(next<=d&&next>=260/1.19);d=next
 }
 close(d,260/1.19)
}
for(const target of [4.3,3600]){
 const s={};let d=260;
 for(let i=0;i<130;i++){
  const next=advance(s,d,target,i%2?1/30:1.2);
  assert(Math.abs(Math.log(next/d))<=.060001);d=next
 }
 close(d,target)
}
let cam={x:100,z:-30,d:112,angle:.4,tilt:.225,follow:-1,flight:-1};
const point={x:.7,y:-.2,height:-1.45,aspect:1.6};
shiftPivot(cam,230,point);assert(cam.x!==100);
cam.d=230;shiftPivot(cam,112,point);close(cam.x,100);close(cam.z,-30);
cam.follow=1;shiftPivot(cam,112,point);close(cam.x,100);close(cam.z,-30);
let q=0;for(let d=4.3;d<=3600;d*=1.003){
 const h=fieldPitch(d,true);assert(h>=q-1e-8);q=h;
 assert(fieldFov(d,1.6)>=46&&fieldFov(d,1.6)<=62)
}
const g={mx:-800,mz0:-90,mz:5.35,big:true,s:{battle:{}}};
const map=createMapZoom(g,()=>true),p={x:-730,z:-130};
for(const dir of [-1,1]){
 map.request(nw(dir*100),p);
 for(let i=0;i<60;i++){map.tick(1/60);close((p.x-g.mx)*g.mz,70*5.35);close((p.z-g.mz0)*g.mz,-40*5.35)}
}
close(g.mz,5.35);close(g.mx,-800);
map.request(100,p);for(let i=0;i<100;i++)map.tick(.02);assert.deepEqual([g.mx,g.mz0,g.mz],[0,-160,1]);
const x=g.mx;map.request(100,p);map.tick(.02);close(g.mx,x);
map.request(.5,p);g.mx=11;map.tick(.02);close(g.mx,11);
map.frame(-1190,-155,3.8);for(let i=0;i<75;i++)map.tick(.02);
close(g.mx,-1190);close(g.mz0,-155);close(g.mz,3.8);
map.frame(0,-160,1);assert(map.whole);for(let i=0;i<60;i++)map.tick(.02);
close(g.mx,0);close(g.mz0,-160);close(g.mz,1);
map.frame(-920,-134,4);map.tick(.01);g.mx=98;map.tick(.02);close(g.mx,98);
console.log('PASS proportional wheel, reverse, stall cap, ramps, cursor, map limit, retarget, 24–240 Hz');
{
 const {pinchGesture}=require('./zoom.js');
 const touch=(pointerId,clientX)=>({pointerType:'touch',pointerId,clientX,clientY:250});
 const events=[],pair=pinchGesture((...event)=>events.push(event));
 assert(!pair.begin(touch(10,110)));
 assert(pair.begin(touch(20,210)));
 assert(pair.move(touch(20,310)));
 assert.deepEqual(events,[[.5,210,250]]);
 assert(pair.end(touch(10,110)));
 assert(pair.move(touch(20,212)));
 assert(pair.end(touch(20,212)));
 assert(!pair.begin(touch(30,90)));assert(!pair.end(touch(30,90)));
 assert(!pair.begin({pointerType:'mouse',pointerId:1}));
 pair.clear();assert.equal(events.length,1);
 console.log('PASS pinch, release suppression and independent taps')
}
