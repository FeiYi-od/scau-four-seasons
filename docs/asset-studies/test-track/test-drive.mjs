// SPDX-License-Identifier: GPL-3.0-only
import {Vehicle,ShuttleService,stops,motion} from './drive.js';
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
 assert(run.service());run.exchange(.5);
 assert.equal(run.riders.length,1);
 assert(!run.riders[0].belted&&run.riders[0].board<0&&run.locked);
 assert(!run.togglePassengerBelt(run.riders[0].seat));
 for(let i=0;i<80;i++)run.exchange(.1);
 assert(run.riders.every(r=>r.belted)&&!run.busy&&run.locked);
 assert(run.toggleBelt()&&run.locked);
 run.exchange(.72);assert(run.driver.strap>0&&run.driver.strap<1&&!run.driverBelt);
 assert(!run.toggleBelt()&&!run.toggleParking()&&!run.service());
 run.exchange(.8);assert(!run.locked);
 const seat=run.riders[0].seat;
 assert(!run.togglePassengerBelt(seats.at(-1)));
 assert(run.togglePassengerBelt(seat));
 assert(run.locked&&!run.secured);
 car.step(.1,{drive:1,lock:run.locked},run.stop);
 assert.equal(car.v,0);
 run.exchange(1.5);
 assert(run.togglePassengerBelt(seat)&&!run.secured);
 run.exchange(1.5);assert(run.secured);
 car.step(.1,{drive:1,lock:run.locked},run.stop);
 assert(car.v>0&&!run.toggleBelt()&&run.driverBelt);
 assert(!run.togglePassengerBelt(seat)&&run.secured);
 car.step(.1,{brake:true},run.stop);
 assert(car.v===0&&run.toggleBelt()&&run.locked);
}
for(const rate of [30,60,120]){
 const car=new Vehicle(meta),run=new ShuttleService(car,seats),dt=1/rate;
 let peak=0;
 const tick=()=>{
   car.step(dt,{auto:true,lock:run.locked},run.stop);
   if(run.driverBelt&&run.boardable&&Math.abs(car.v)<.01)run.service();
   const prev=run.riders.map(r=>[r,r.board,r.strap]);
   run.exchange(dt);
   assert(!car.blocked);
   if(car.v!==0)assert(run.secured&&!run.busy&&!run.parked&&!run.door);
   if(run.riders.some(r=>!r.belted))assert(run.locked&&car.v===0);
   for(const [r,t,b] of prev){
     assert(Math.abs(t-r.board)<dt/.9);
     assert(Math.abs(b-r.strap)<dt/.9);
     if(r.strap>1e-6)assert(r.board===1,'belt before sitting');
     if(r.belted)assert.equal(r.strap,1);
   }
   const walk=run.riders.filter(r=>r.board<1).map(r=>r.seat.userData.row);
   assert.equal(new Set(walk).size,walk.length,'two actors on one step');
   assert.equal(new Set(run.riders.map(r=>r.seat)).size,run.riders.length);
   for(const r of run.riders){
     assert(r.seat.userData.row<6,'rear entrance blocked by guard');
     if(r.leaving&&r.board<1){
       const outside=run.riders.some(q=>q.seat.userData.row===r.seat.userData.row&&
         seats.indexOf(q.seat)>seats.indexOf(r.seat));
       assert(!outside,'outer passenger still blocking exit');
     }
   }
   peak=Math.max(peak,run.riders.length);
 };
 const until=predicate=>{
   for(let i=0;i<60*rate;i++){tick();if(predicate())return}
   assert.fail('Timed out at '+run.stop.name);
 };
 for(const originIndex of [0,4]){
   assert.equal(run.station,originIndex);
   assert(run.canPark&&run.toggleParking());
   assert(!run.toggleBelt()&&!run.toggleParking()&&run.door);
   const origin=[car.x,car.z];
   until(()=>run.driver.board<.6);
   assert(!run.parked&&run.locked&&!run.service());
   until(()=>run.parked);
   assert.equal(run.driver.board,0);
   assert.deepEqual([car.x,car.z],origin);
   assert(!run.busy&&run.toggleParking());
   until(()=>!run.parked);
   assert(run.driver.board===1&&run.locked&&!run.driverBelt&&!run.busy&&run.toggleBelt());
   assert(!run.toggleParking()&&!run.driverBelt);
   until(()=>run.driverBelt);
   until(()=>run.riders.length===4);
   assert(run.riders.every(r=>!r.belted)&&run.locked);
   until(()=>run.riders[0].strap>.25);
   assert(run.riders[0].board===1&&!run.secured);
   for(const i of [1,2,3]){
     until(()=>run.station===originIndex+i);
     assert.equal(run.riders.length,2+i*2);
     assert(run.secured&&!run.toggleParking());
     until(()=>run.busy);
     assert.equal(run.busy.exit,i===3?4:2);
     assert(!run.stop.terminal&&!run.toggleParking());
     const first=run.busy.actions[0].r;
     assert(!first.belted&&first.strap>0);
     until(()=>first.board<1);
     assert(!first.strap&&run.locked&&run.busy.dwell>=3);
     until(()=>!run.riders.includes(first));
     assert(run.riders.every(r=>r.leaving||r.belted));
   }
   until(()=>run.station===(originIndex+4)%8&&!run.busy);
   assert.equal(run.riders.length,8);
   until(()=>run.emptyEndpoint&&run.hold>0);
   assert.equal(run.riders.length,0);
   assert(run.toggleBelt()&&!run.canPark);
   until(()=>run.canPark);
 }
 assert.equal(run.delivered,32);
 assert.equal(peak,8);
 console.log('Driver transitions, restraints, boarding, terminal parking, 32 trips passed at',rate,'Hz');
}

// Match the browser's automatic dispatcher, including its eight-avatar
// pool for departing passengers and people waiting next to the vehicle.
{
 const car=new Vehicle(meta),run=new ShuttleService(car,seats),dt=1/60;
 const {riders,driver}=run;
 for(const seat of [-1,17,1.5,NaN,'1'])assert.throws(()=>run.beginRide(seat),RangeError);
 for(let seat=1;seat<=16;seat++){
   const viewer=run.beginRide(seat);
   assert(run.personal===viewer&&viewer.personal&&viewer.seat===seats[seat-1]);
   assert(run.car===car&&run.riders===riders&&run.driver===driver);
   assert.equal(viewer.goal,null);
   assert.equal(run.station,0);
   assert(car.at(stops[0])&&!run.delivered&&!run.hold&&!car.v&&!run.busy);
   assert(run.adjust.r===driver&&!driver.belted&&!viewer.belted&&run.locked);
   const row=viewer.seat.userData.row,visits=[];
   let driverMotion=false,passengerMotion=false,peak=0;
   for(let frame=0;frame<360*60;frame++){
     car.step(dt,{auto:true,lock:run.locked},run.stop);
     assert(!car.blocked);
     if(run.boardable&&Math.abs(car.v)<.01){
       assert(run.service());
       visits.push(run.station);
       if(run.busy.arrival)assert(run.stop.terminal&&run.busy.exit>0&&!run.busy.board);
       else assert(run.busy.board>0);
       if(!run.stop.terminal)assert(run.busy.exit>0&&run.busy.dwell>=3);
     }
     run.exchange(dt);
     if(driver.strap>0&&driver.strap<1){
       assert(!viewer.strap&&!run.driverBelt);
       driverMotion=true;
     }
     if(viewer.strap>0&&viewer.strap<1){
       assert(run.driverBelt&&!viewer.belted);
       passengerMotion=true;
     }
     assert(viewer.board===1&&!viewer.leaving&&riders.includes(viewer)&&!run.canPark);
     assert(!run.toggleBelt()&&!run.togglePassengerBelt(viewer.seat));
     if(car.v!==0)assert(run.secured&&viewer.belted&&!run.locked);
     if(!run.secured)assert(!car.v&&run.locked);
     const b=run.busy;
     if(b){
       let active=riders.length;
       for(const a of b.actions){
         assert(a.r.seat.userData.row!==row);
         if(row===6)assert(a.r.seat!==seats[5]);
         if(!a.out&&b.t>=b.dwell&&!a.started)active++;
         if(a.out&&a.done&&b.t-a.cleared<motion.clearance)active++;
       }
       assert(active<=8,'avatar overflow in seat '+seat);
       peak=Math.max(peak,active);
     }
     if(visits.length===11&&car.v>0)break;
   }
   assert(driverMotion&&passengerMotion&&peak>1);
   assert.deepEqual(visits,[0,1,2,3,4,4,5,6,7,0,0]);
   assert(car.v>0&&run.delivered>0&&run.station===1);
 }
 // Switching during a belt animation or a boarding sequence cancels it.
 run.beginRide(3);run.exchange(.6);
 assert.equal(run.beginRide(0),null);
 assert(run.service());run.exchange(.7);assert(riders.length);
 run.beginRide(0);
 assert(!run.personal&&!run.busy&&!run.door&&!run.parked&&!run.adjust);
 assert(!run.delivered&&!run.lastServed&&!run.hold&&!run.station&&car.at(run.stop));
 assert(!riders.length&&driver.board===1&&!driver.strap&&!run.driverBelt&&run.locked);
 assert(run.canPark&&run.toggleBelt());
 console.log('All 16 passenger seats: belt sequence, stops, two termini, restart and driver reset passed');
}
