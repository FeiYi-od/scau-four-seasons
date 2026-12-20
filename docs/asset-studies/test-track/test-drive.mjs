// SPDX-License-Identifier: GPL-3.0-only
import {Vehicle,ShuttleService,stops} from './drive.js';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const file=process.argv[2]&&readFileSync(process.argv[2]);
const nodes=file&&JSON.parse(file.subarray(20,20+file.readUInt32LE(12))).nodes;
const meta=nodes?nodes.find(n=>n.name==='Zijing.04').extras:{wheelbase_m:3.385,track_m:1.316,wheel_radius_m:.285,rear_axle_forward_m:-1.75,max_steer_deg:26,collision_half_width_m:.84,collision_half_length_m:2.7};
const seats=Array.from({length:16},(_,i)=>{
 const row=i===0?1:2+Math.floor((i-1)/3);
 if(!nodes)return {userData:{row}};
 const seat=nodes.find(n=>n.name==='Seat.'+String(i+1).padStart(2,'0'));
 assert.equal(seat.extras.row,row);
 assert.equal(seat.extras.entry,'Entry.0'+row);
 assert.equal(seat.extras.rear_facing,i>=13);
 if(!i)assert(Math.abs(seat.translation[0]+.38)<.001);
 return {userData:seat.extras};
});
if(nodes){
 assert.equal(meta.passenger_capacity,16);
 assert.equal(nodes.filter(n=>/^Seat\.\d+$/.test(n.name)).length,16);
 assert.equal(nodes.filter(n=>/^Entry\.\d+$/.test(n.name)).length,6);
 assert.equal(nodes.find(n=>n.name==='Driver').extras.row,1);
 for(let i=0;i<=16;i++){
   const base='Belt.'+String(i).padStart(2,'0')+'.';
   for(const state of ['Open','Closed']){
     const parts=nodes.filter(n=>n.name===base+state);
     assert.equal(parts.length,1,base+state);
     if(state==='Closed')assert.deepEqual(parts[0].scale,Array(3).fill(1/16384));
     assert(parts[0].children.length);
     for(const child of parts[0].children){
       assert.deepEqual(nodes[child].scale??[1,1,1],[1,1,1]);
       assert.deepEqual(nodes[child].translation??[0,0,0],[0,0,0]);
     }
   }
 }
}
for(const rate of [30,60,120]){
 const c=new Vehicle(meta);
 let next=1;
 for(let step=0;step<rate*250&&next<17;step++){
   const p=stops[next%stops.length];
   c.step(1/rate,{auto:true},p);
   assert(!c.blocked,'Route clipped kerb '+JSON.stringify(c));
   if(c.at(p)&&c.v===0){assert(Math.hypot(p.x-c.x,p.z-c.z)<.8);next++}
 }
 console.log('Autopilot',rate,next-1);
 assert.equal(next,17);
}
for (const dir of [-1,1]) {
 const car=new Vehicle(meta);
 for(let i=0;i<30;i++)car.step(1/60,{drive:dir,turn:dir});
 assert.equal(Math.sign(car.roll[0]),dir);
 assert(dir*(Math.abs(car.yaw[0])-Math.abs(car.yaw[1]))>0);
 assert(dir*(Math.abs(car.roll[3])-Math.abs(car.roll[2]))>0);
 for(let i=0;i<200;i++)car.step(1/60,{brake:true});
 assert.equal(car.v,0);
}
console.log('Drive, reverse, steering and brake passed');
{
 const car=new Vehicle(meta),run=new ShuttleService(car,seats);
 assert(run.locked&&!run.driverBelt&&!run.secured);
 for(const drive of [-1,1]){
   car.step(.1,{drive,lock:run.locked},run.stop);
   assert.equal(car.v,0);
 }
 run.service();
 run.exchange(.5);
 assert.equal(run.riders.length,1);
 assert(!run.riders[0].belted&&run.locked);
 assert(!run.togglePassengerBelt(run.riders[0].seat));
 run.exchange(4);
 assert(run.riders.every(r=>r.belted)&&!run.busy&&run.locked);
 run.exchange(1);
 assert(run.locked&&run.toggleBelt()&&!run.locked);
 // A missing belt independently prevents motion even outside a boarding sequence.
 const seat=run.riders[0].seat;
 assert(!run.togglePassengerBelt(seats.at(-1)));
 assert(run.togglePassengerBelt(seat));
 assert(run.locked&&!run.secured);
 car.step(.1,{drive:1,lock:run.locked},run.stop);
 assert.equal(car.v,0);
 assert(run.togglePassengerBelt(seat)&&run.secured);
 car.step(.1,{drive:1,lock:run.locked},run.stop);
 assert(car.v>0&&!run.toggleBelt()&&run.driverBelt);
 assert(!run.togglePassengerBelt(seat)&&run.secured);
 car.step(.1,{brake:true},run.stop);
 assert(car.v===0&&run.toggleBelt()&&run.locked);
}
for(const rate of [30,60,120]){
 const car=new Vehicle(meta),run=new ShuttleService(car,seats),dt=1/rate;
 const tick=()=>{
   car.step(dt,{auto:true,lock:run.locked},run.stop);
   if(run.driverBelt&&run.boardable&&Math.abs(car.v)<.01)run.service();
   run.exchange(dt);
   assert(!car.blocked);
   if(car.v!==0)assert(run.secured&&!run.busy&&!run.parked);
   if(run.riders.some(r=>!r.belted))assert(run.locked&&car.v===0);
   assert.equal(new Set(run.riders.map(r=>r.seat)).size,run.riders.length);
 };
 const until=predicate=>{
   for(let i=0;i<45*rate;i++){tick();if(predicate())return}
   assert.fail('Timed out at '+run.stop.name);
 };
 for(const originIndex of [0,4]){
   assert.equal(run.station,originIndex);
   assert(run.canPark&&run.toggleParking());
   assert(!run.toggleBelt());
   const origin=[car.x,car.z];
   for(let t=0;t<5*rate;t++)tick();
   assert.deepEqual([car.x,car.z],origin);
   assert(!run.busy&&run.parked&&run.toggleParking());
   for(let t=0;t<rate;t++)tick();
   assert(run.locked&&!run.driverBelt&&!run.busy&&run.toggleBelt());
   assert(!run.toggleParking()&&run.driverBelt);
   for(let i=0;i<4;i++){
     until(()=>run.riders.length===i+1);
     assert(!run.riders[i].belted&&run.locked&&!run.secured);
     until(()=>run.riders[i].belted);
     assert.equal(run.riders.length,i+1);
   }
   for(const i of [1,2,3]){
     until(()=>run.station===originIndex+i);
     assert.equal(run.riders.length,2+i*2);
     assert(!run.toggleParking());
     until(()=>run.busy);
     assert.equal(run.busy.exit,2);
     assert(!run.stop.terminal&&!run.toggleParking());
     const first=run.riders.find(r=>r.goal===run.station);
     assert(first.belted);
     for(let t=0;t<.5*rate;t++)tick();
     assert(run.riders.includes(first)&&!first.belted&&run.locked);
     for(let t=0;t<2.3*rate;t++)tick();
     assert.equal(car.v,0);
     assert.equal(run.riders.length,i*2);
     assert.equal(run.delivered,originIndex*4+i*2);
   }
   until(()=>run.stop.terminal);
   assert.equal(run.riders.length,10);
   until(()=>run.busy);
   assert.equal(run.busy.exit,10);
   assert(!run.toggleParking());
   until(()=>run.emptyEndpoint);
   assert(!run.canPark&&!run.toggleParking());
   assert(run.toggleBelt()&&run.canPark);
   assert.equal(run.riders.length,0);
   assert.equal(run.delivered,originIndex*4+16);
 }
 assert.equal(run.station,0);
 car.reset(1);run.station=1;
 assert(!run.toggleParking(),'Empty but not at an endpoint');
 console.log('Belt interlock, alighting, dwell and endpoint parking passed',rate);
}
