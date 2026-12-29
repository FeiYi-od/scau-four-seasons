// SPDX-License-Identifier: MIT
const assert=require('node:assert/strict')
const B=require('./testSimulation.cjs')
const {siegeConfig,battleResult}=require('./siege.js');
const {objectiveOpen}=require('./breakthrough.js');
const {changeSector}=require('./sectorCommand.js');
const {frameCampus}=require('./zoom.js');
const {requestDrop}=require('./airSupport.js');
const drain=s=>{let ticks=0;while(B.pendingCount(s)){assert(++ticks<4000);B.pump(s)}};
for(const pace of ['quick','realism']){
 const s=B.init(siegeConfig(0,pace)),u=s.u[0],ids=[0],last=s.zones[8];
 const here={x:last.x,z:last.z};
 assert.equal(B.order(s,0,{ids,mode:'move',...here}),1);
 drain(s);assert(u.path.length&&u.manualOrder&&!u.routeFailed);
 assert(Math.hypot(u.path.at(-1)[0]-here.x,u.path.at(-1)[1]-here.z)<5);
 const path=u.path;
 assert.equal(B.order(s,0,{ids,mode:'front',front:2}),0);
 assert.equal(B.order(s,0,{ids,mode:'assign',kind:'zone',zone:8}),0);
 assert.equal(B.order(s,0,{ids,mode:'infil',zone:8}),0);
 assert.equal(B.order(s,0,{ids,mode:'move',x:NaN,z:0}),0);
 assert.equal(B.order(s,0,{ids,mode:'move',x:1601,z:0}),0);
 assert.equal(B.order(s,0,{ids,mode:'line',x:-1300,z:15,x2:1601,z2:50}),0);
 assert.equal(B.order(s,0,{ids,mode:'artillery',kind:'smoke',...here}),1);
 assert.equal(s.wg.barrages.at(-1).x,here.x);
 const jet={k:2,t:0,mode:'orbit',hp:1};
 assert.equal(requestDrop(s,jet,undefined,()=>{},here.x,here.z),1);
 assert.deepEqual(jet.goal,[here.x,here.z]);assert.equal(jet.zone,-1);
 const squad=s.u.find(v=>!v.t&&!v.dead&&v!==u&&v.k===2);
 assert.equal(B.order(s,0,{ids:[squad.i],mode:'front',front:0}),1);
 drain(s);
 const original=squad.path;
 assert(original.length);squad.mode='push';squad.v=1;
 for(const i of [0,1])Object.assign(s.zones[i],{team:0,present:true,held:s.rules.holdTime,contest:false});
 battleResult(s,.05,()=>assert.fail('skipped stage'),()=>{});
 assert.equal(s.battle.phase,1);
 assert.equal(last.team,1);assert(!last.secured);assert(!objectiveOpen(s,8));
 assert(!objectiveOpen(s,1));assert(objectiveOpen(s,3));
 assert.equal(u.path,path);assert(!s.tasks[u.i]);
 assert.equal(squad.path,original);assert.equal(squad.v,1);
 assert(s.tasks[squad.i].handoff!=null);
 const goal=s.tasks[squad.i].zone;assert([2,3].includes(goal));
 B.step(s,.05,0);drain(s);
 assert(!squad.routeFailed&&squad.path.length&&squad.path!==original);
 assert.equal(s.tasks[squad.i].handoff,undefined);
 const dest=squad.path.at(-1),z=s.zones[goal];
 assert(Math.hypot(dest[0]-z.x,dest[1]-z.z)<200);
 changeSector(s,squad,goal,'交接中',4,undefined,true);
 assert(s.tasks[squad.i].handoff>s.time);
 const chosen=squad.path;B.step(s,.05,0);assert.equal(squad.path,chosen);
 assert.equal(B.order(s,0,{mode:'hold',ids:[squad.i]}),1);
 for(let i=0;i<84;i++) B.step(s,.05,0);
 assert.equal(s.tasks[squad.i],null);assert(!squad.pending&&!squad.path.length);
 assert.equal(squad.mode,'hold');assert.equal(s.battle.phase,1);
 console.log('PASS',pace,'full campus route, locked scoring, continuing route, manual override')
}
for(const [w,h] of [[320,490],[1440,735],[1920,840],[2560,820]]){
 const p={mx:-1400,mz0:650,mz:1};frameCampus(p,w,h);
 assert.equal(Math.abs(p.mx),0);assert.equal(p.mz0,-160)
}
console.log('PASS map frame across aspect ratios');
