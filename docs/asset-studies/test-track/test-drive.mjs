// SPDX-License-Identifier: GPL-3.0-only
import {Vehicle,stops} from './drive.js';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const meta=process.argv[2]?(()=>{let b=readFileSync(process.argv[2]);return JSON.parse(b.subarray(20,20+b.readUInt32LE(12))).nodes.find(n=>n.name==='Zijing.04').extras})():{wheelbase_m:3.385,track_m:1.316,wheel_radius_m:.285,rear_axle_forward_m:-1.75,max_steer_deg:26,collision_half_width_m:.84,collision_half_length_m:2.7};
for(const rate of [30,60,120]){
 const c=new Vehicle(meta);
 let next=1;
 for(let step=0;step<rate*250&&next<17;step++){
   const p=stops[next%4];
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
