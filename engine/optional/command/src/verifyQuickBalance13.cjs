// SPDX-License-Identifier: MIT
const assert=require('node:assert/strict')
const B=require('./testSimulation.cjs')
const {siegeConfig,battleResult}=require('./siege.js');
const {forceLimit,ledger}=require('./forceLedger.js');
const {canEnter}=require('./sectorSpace.js');
const {frontIds}=require('./breakthrough.js');
const noop=()=>{};
const resolve=s=>battleResult(s,.05,(_,win,why)=>Object.assign(s,{win,why}),noop);
function claim(s,time){
 s.time=time;
 for(const id of frontIds(s.battle.phase))s.zones[id].secured=true;
 resolve(s)
}
{
 const s=B.init(siegeConfig(0,'quick')),b=s.battle,r=s.rules;
 const red=s.u.find(u=>u.t&&u.k===2&&u.dead&&!u.out),initial=b.arrived[1];
 assert(red&&red.cap>1);
 const limit=forceLimit(s,0);
 assert.equal(forceLimit(s,1),limit);
 assert.equal(b.defence.at(-1),limit);
 assert.equal(b.defence.length,5);
 for(const t of [0,1]){
  const view=B.perspective(s,t).battle;
  assert.deepEqual(view.defence,b.defence);
  assert.equal(view.tickets,b.capacity);assert.equal(view.bonus,b.bonus)
 }
 // A partial vacancy cannot admit a whole replacement. Crossing a line
 // increases the budget; it does not reset arrivals or spend the vacancy.
 for(let p=0;p<b.defence.length;p++){
  b.phase=p;b.arrived[1]=b.defence[p]-red.cap;
  assert(canEnter(s,red));
  b.arrived[1]++;
  assert(!canEnter(s,red));assert.equal(ledger(s,1).admission,red.cap-1);
  if(p<4){b.phase++;assert(canEnter(s,red))}
 }
 b.phase=0;b.arrived[1]=initial;
 const blue=s.u.find(u=>!u.t&&!u.dead&&u.people>=3);
 blue.people--;resolve(s);resolve(s);
 assert.equal(b.tickets,b.capacity-1);
 // Early sectors cannot mint extra time. Later crossings can use the
 // saved time, rounded down in the same 15-second units as the HUD.
 claim(s,190);assert.equal(b.tickets,b.capacity);assert.equal(b.carried,180);
 b.tickets=6;claim(s,571);
 assert.equal(b.tickets,Math.min(b.capacity,6+b.bonus));
 assert.equal(b.carried,375);assert.equal(b.deadline,571+r.sectorTime+375);
 claim(s,1402);assert.equal(b.carried,30);assert(b.deadline<=4*r.sectorTime);
 claim(s,1908);assert.equal(b.carried,0);assert(b.deadline<=r.limit);
 assert.equal(b.arrived[1],initial);
 b.tickets=1;blue.people--;resolve(s);
 assert.equal(b.tickets,0);assert.equal(s.win,1);assert.match(s.why,/票耗尽/)
}
{
 const s=B.init(siegeConfig(1,'quick')),b=s.battle;
 claim(s,120);claim(s,350);
 assert.equal(b.carried,480);
 s.time=b.deadline;resolve(s);
 assert.equal(s.win,1);assert.match(s.why,/守住/);
 const long=B.init(siegeConfig(0,'realism'));
 assert.deepEqual(long.battle.defence,[510,930,1350,1770,2205]);
 assert.equal(long.battle.capacity,1440);assert.equal(long.battle.bonus,780);
 claim(long,45);claim(long,120);assert.equal(long.battle.carried,240)
}
console.log('PASS phase admissions, public budgets, whole replacements, finite credit, time bank and deadlines')
// A real claim is required, even when the old bar or a marker suggests
// progress. A single extension cannot be reset by repeated contests.
function lastFlag(pace='quick'){
 const s=B.init(siegeConfig(0,pace)),b=s.battle;
 b.phase=4;s.time=b.deadline=s.rules.limit;
 const z=s.zones[8],u=s.u.find(a=>!a.t&&!a.dead&&a.k===2);
 Object.assign(z,{bar:-.3,present:true,contest:false});
 Object.assign(u,{claimZone:z.i,occupying:1});
 return {s,b,z,u}
}
{
 const {s,b,u}=lastFlag();u.occupying=0;
 resolve(s);assert.equal(s.win,1);assert.equal(b.overtimeAt,undefined)
}
{
 const {s,b,z}=lastFlag();z.bar=-1;z.present=false;
 resolve(s);assert.equal(s.win,1);assert.equal(b.overtimeAt,undefined)
}
{
 const {s,b,z}=lastFlag(),at=s.time;z.contest=true;z.present=false;
 resolve(s);
 assert.equal(s.win,-1);assert.equal(b.deadline,at+60);
 assert.equal(s.rules.limit,b.deadline);
 for(const t of [0,1])assert.equal(B.perspective(s,t).battle.overtimeAt,at);
 s.time=at+59.95;resolve(s);assert.equal(s.win,-1);
 s.time=at+60;resolve(s);assert.equal(s.win,1);assert.equal(b.deadline,at+60)
}
{
 const {s,b,z,u}=lastFlag(),at=s.time;resolve(s);
 u.occupying=0;z.present=false;
 s.time=at+1;resolve(s);s.time=at+3.95;resolve(s);assert.equal(s.win,-1);
 u.occupying=1;z.present=true;resolve(s);assert.equal(b.lostAt,undefined);
 z.present=false;s.time=at+5;resolve(s);
 s.time=at+8;resolve(s);assert.equal(s.win,1)
}
{
 const {s,b,z}=lastFlag();resolve(s);
 z.team=0;z.bar=1;z.held=s.rules.holdTime-.05;s.time+=.05;resolve(s);
 assert.equal(s.win,0);assert(z.secured);assert.equal(b.phase,4)
}
{
 const {s,b}=lastFlag('realism');resolve(s);
 assert.equal(s.win,1);assert.equal(b.overtimeAt,undefined)
}
{
 const {s}=lastFlag(),at=s.time;resolve(s);
 B.step(s,.05,0);assert.equal(s.time,at+.05,'clock froze at the normal limit')
}
console.log('PASS actual final claim, overtime clock, interruption, hold, hard stop and realism exclusion')
