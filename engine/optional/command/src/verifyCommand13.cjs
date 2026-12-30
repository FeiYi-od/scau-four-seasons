// SPDX-License-Identifier: MIT
const assert=require('node:assert/strict')
const B=require('./testSimulation.cjs')
const {siegeConfig,battleResult,battleAI}=require('./siege.js');
const {relieve,destination,frontCapacity}=require('./sectorSpace.js');
const {directives}=require('./directives.js');
const {distribution,laneReport,rebalance}=require('./sectorCommand.js');
const noop=()=>{};
{
 const {flagState}=require('./frontStatus13.js');
 const {vehicleSupport}=require('./routeQueue.js');
 const z={x:0,z:0,name:'测试',i:0,team:1,bar:-.5};
 const s={time:1,rules:{radius:32,holdTime:45},u:[]};
 const u={x:-130,z:15,k:1,t:0,i:5,path:[]};
 const terrain={clear:()=>true,segment:()=>true,connected:()=>true};
 for(let i=0;i<4;i++)s.u.push({i,x:2,z:2,t:i%2,k:1,claimZone:0,occupying:1,path:[]});
 assert.equal(vehicleSupport(terrain,s,u,z,2,[]),null);
 const hid={...s.u[0],hidden:true,i:8};
 s.u.push(hid);
 assert.equal(vehicleSupport(terrain,s,u,z,2,[]),null);
 const p=flagState(s,z,0);assert.equal(p.fill,25);assert(p.title.includes('2 车'));
 assert.equal(flagState(s,{...z,team:0,held:22,contest:true},1).line,'争夺 22/45');
 assert.equal(flagState(s,{...z,team:0,secured:true},0).fill,100);
 assert.equal(flagState(s,{...z,closed:15},0).tone,'alert');
 s.u.push({...u,x:-81,path:[[1,1]]});
 const berth=vehicleSupport(terrain,s,{...u,i:6},z,2,[]);
 assert(berth&&Math.hypot(...berth)>s.rules.radius);
 assert.equal(vehicleSupport({...terrain,connected:()=>false},s,{...u,i:6},z,2,[]),null);
 console.log('PASS vehicle post capacity, visibility, task flag states')
}
function row(t,n){
 const s={time:100,battle:{phase:0,review:[0,0],ops:[null,null],intel:[0,0]},rules:{pace:'realism',radius:32},
  zones:[{i:0,x:0,z:0,team:1},{i:1,x:300,z:0,team:1,secured:true}],tasks:[],plans:[],u:[],
  sight:[new Uint8Array(n+1),new Uint8Array(n+1)]};
 for(let i=0;i<n;i++){
  s.u.push({t,i,k:2,slot:i,army:0,group:Math.floor(i/3),people:15,cap:15,x:12,z:0,
    engage:-1,contact:-1,stance:'assault',path:[],occupying:0,claimZone:-1});
  s.tasks.push({zone:0,forZone:0,sector:0,kind:'zone',autoSector:true,seat:i,
   duty:i<(t?3:6)?'入点':'侧翼',life:0,formation:'auto'})
 }
 return s
}
{
 const s=B.init(siegeConfig(0,'realism'));
 const lanes=s.battle.approaches;
 assert.equal(lanes.length,9);
 assert(lanes[7]<=3&&lanes[0]>=6);
 assert.deepEqual(s.zones.map(z=>frontCapacity(s,0,z)),lanes.map(n=>n<6?4:6));
 assert(s.zones.every(z=>frontCapacity(s,1,z)===3));
 for(const [width,retries,swap] of [[2,0,false],[2,3,true],[7,0,true]]){
  const test=row(0,7);test.battle.approaches=[width,8];
  for(let i=0;i<7;i++){
   test.tasks[i].duty=i<(width<6?4:6)?'入点':'侧翼';
   if(i>0&&i<6)test.u[i].occupying=2;
  }
  test.u[0].x=124;test.u[0].path=[[104,2],[21,3]];
  test.tasks[0].retries=retries;
  test.u[6].x=55;
  const changed=[];
  relieve(test,0,(_,u)=>changed.push(u.i));
  assert.equal(changed.includes(0),swap,'entry width '+width+' / tries '+retries);
  assert.equal(test.u[0].path.length,swap?0:2);
 }
}
console.log('PASS campus frontage, protected crossing, release on jam, ordinary handover');
for(const t of [0,1]){
 const n=t?3:6,s=row(t,n+3);
 for(const v of s.u.slice(0,n))Object.assign(v,{occupying:2,claimZone:0});
 Object.assign(s.u[0],{x:90,people:3,occupying:0,engage:22});
 Object.assign(s.u[1],{x:168,occupying:0});
 Object.assign(s.u[2],{people:1});
 Object.assign(s.tasks[0],{progressAt:35,lastDistance:91});
 for(let i=n;i<n+3;i++)s.u[i].x=60+6*(i-n);
 const positions=s.u.map(u=>[u.x,u.z]),touched=[];
 relieve(s,t,(_,v)=>touched.push(v.i));
 assert.equal(touched.length,4);assert.equal(new Set(touched).size,4);
 assert(!touched.includes(2),'last contributor was rotated out');
 assert(s.u.slice(0,2).every(u=>s.tasks[u.i].duty!=='入点'));
 assert.equal(new Set(s.tasks.map(a=>a.seat)).size,n+3);
 assert.equal(s.tasks.filter(a=>a.duty==='入点').length,n);
 assert.deepEqual(s.u.map(u=>[u.x,u.z]),positions);
 s.time+=3;relieve(s,t,()=>assert.fail('reversed a fresh hand-off'));
}
console.log('PASS two bounded exchanges, actual occupancy, cooldown, unique seats, both sides');
{
 const s=row(0,7),a=s.tasks[0];
 s.u[0].x=212;s.u[0].path=[[195,24],[10,0]];s.u[6].x=198;
 a.post={x:10,z:0,zone:0};a.lastRoute={left:320,post:a.post};
 a.lastDistance=190;a.progressAt=1;
 relieve(s,0,()=>assert.fail('valid moving detour was cancelled'));
 assert.equal(a.progressAt,s.time);
 for(const field of ['pending','aa','safe','jobSite','infil','manualOrder']){
  const x=row(0,7);x.u[0].x=310;x.u[6].x=51;x.u[6][field]=true;
  relieve(x,0,()=>assert.fail('overrode '+field))
 }
 const q=row(0,1),u=q.u[0];
 q.tasks[0].post={x:12,z:0,zone:0};let sent=0;
 for(let i=0;i<3;i++){directives(q,0,()=>sent++,noop);q.time+=3}
 assert.equal(sent,1);assert.equal(q.tasks[0].post,undefined);
 u.occupying=1;u.claimZone=0;q.time+=10;directives(q,0,()=>sent++,noop);
 assert.equal(sent,1);
}
console.log('PASS detour progress, protected assignments, marker behind a wall, physical control');
{
 const q=row(0,8);
 for(let i=0;i<2;i++){
  const u=q.u[i],a=q.tasks[i];
  Object.assign(u,{x:21,engage:40,people:2,men:[{x:144,z:0,hp:2},{x:146,z:0,hp:2}]});
  Object.assign(a,{lastDistance:21,progressAt:10});
  q.u[6+i].x=182+i*12;
 }
 relieve(q,0,noop);
 assert(q.tasks.slice(0,2).every(a=>a.duty!=='入点'));
 assert(q.tasks.slice(6).every(a=>a.duty==='入点'));
 console.log('PASS two detached markers cannot block fresh squads on a long approach')
}
{
 const s=row(0,12);s.zones[1].secured=false;
 for(const u of s.u)u.x=u.i<6?55:257;
 const enemy={t:1,i:12};
 for(const k of ['x','z','people','cap','dead'])Object.defineProperty(enemy,k,{get(){throw Error('hidden '+k)}});
 const units=[...s.u];s.u.push(enemy);
 const allocation=distribution(s,0,units);
 assert(units.every(u=>allocation.get(u)===+(u.i>=6)));
 assert(laneReport(s,0).every(l=>l.seen===0));
 s.sight[0][12]=1;
 s.u[12]={t:1,i:12,x:301,z:0,k:2,cap:15,people:15};
 assert.deepEqual(laneReport(s,0).map(l=>l.seen),[0,1]);
 s.sight[0][12]=0;s.u[12]=enemy;
 const clustered=row(0,12);clustered.zones[1].secured=false;clustered.zones[1].x=850;
 const split=distribution(clustered,0,clustered.u);
 assert.equal(new Set(split.values()).size,2,'neglected a completely empty objective');
 for(let k=0;k<12;k+=3)assert.equal(new Set(clustered.u.slice(k,k+3).map(u=>split.get(u))).size,1);
 for(const a of s.tasks)a.autoSector=a.seat>=9;
 rebalance(s,0,noop);
 assert.deepEqual(s.tasks.map(a=>a.zone),Array.from({length:12},(_,i)=>+(i>=9)));
 const old=s.tasks.map(a=>a.zone);s.time+=3;rebalance(s,0,noop);
 assert.deepEqual(s.tasks.map(a=>a.zone),old);
 s.zones[0].secured=true;Object.assign(s.tasks[0],{held:0,zone:1,since:5});
 s.time+=18;rebalance(s,0,noop);
 assert.equal(s.tasks[0].held,undefined,'idle guard failed to release');
}
console.log('PASS grouped distribution, one transfer, fixed-point protection, released guard, hidden state inaccessible');
{
 const P={clear:()=>true,connected:()=>true,hit:()=>null,height:()=>0,
  segment:(x,z,X,Z)=>Math.abs(x-510)>100||Math.abs(Z-z)<1};
 for(const t of [0,1]){
  const s=row(t,1),a=s.tasks[0],u=s.u[0];
  const z=s.zones[7]={i:7,x:510,z:480};
  s.battle.phase=3;Object.assign(u,{x:t?720:220,z:480});
  Object.assign(a,{zone:7,forZone:7,duty:'接替',seat:22});
  const post=destination(P,s,u,a,z,.4);
  assert(post&&(post[0]-z.x)*(t?1:-1)>100);
  a.duty='入点';a.seat=0;
  const entry=destination(P,s,u,a,z,.4);
  assert(entry&&Math.hypot(entry[0]-z.x,entry[1]-z.z)<s.rules.radius);
  assert(a.directPost&&P.segment(...entry,z.x,z.z,.4));
  a.duty='侧翼';a.seat=t?3:6;
  const approach=destination(P,s,u,a,z,.4);
  assert(a.relayPost&&a.directPost&&P.segment(...approach,z.x,z.z,.4));
  assert((approach[0]-z.x)*(t?1:-1)>s.rules.radius);
  a.seat+=2;destination(P,s,u,a,z,.4);
  assert(!a.relayPost&&!a.directPost)
 }
 const s=row(0,1);Object.assign(s.u[0],{infil:true,safe:true});
 const op=s.battle.ops[0]={id:0,zone:0,progress:0,advanced:1,best:12};
 const stop=[];
 battleAI(s,0,()=>assert.fail('manual relay was preempted'));
 op.automatic=true;s.time+=6;
 battleAI(s,0,(_,t,o)=>{stop.push([o.mode,o.action]);return 1});
 assert.deepEqual(stop,[['infil','cancel']]);
}
console.log('PASS two-sided staging and relay timeout limited to automated assignments');
for(const pace of ['quick','realism']){
 const s=B.init(siegeConfig(0,pace));
 assert.equal(B.order(s,0,{mode:'hold',ids:[0]}),1);
 assert.equal(B.order(s,0,{mode:'front',front:1,ids:[1]}),1);
 assert.equal(B.order(s,0,{mode:'assign',kind:'reserve',ids:[2]}),1);
 assert.equal(B.order(s,1,{mode:'hold',ids:[s.rules.size]}),1);
 const waiting=s.u.find(u=>!u.t&&u.dead);
 assert.equal(B.order(s,0,{mode:'hold',ids:[waiting.i]}),1);
 assert(waiting.manualOrder&&waiting.dead);
 B.step(s,.05,2);
 for(const i of [0,s.rules.size]){
  const team=s.u[i].t;
  assert(s.u[i].manualOrder&&s.tasks[i]===null);
  assert(B.perspective(s,team).u[i].manualOrder);
  assert(!B.perspective(s,1-team).u[i].manualOrder)
 }
 assert.equal(s.tasks[1].autoSector,false);assert.equal(s.tasks[1].zone,1);
 assert.equal(s.tasks[2].kind,'reserve');assert(s.u[2].manualOrder);
 assert.equal(s.tasks[waiting.i],null);
 assert(B.perspective(s,0).tasks[1].assigned);
 assert(s.tasks.some(a=>a?.autoSector));
 assert.equal(B.order(s,0,{mode:'front',front:-1,ids:[0]}),1);
 assert(s.tasks[0].autoSector&&!s.u[0].manualOrder);
 assert(B.perspective(s,0).tasks[0].reason);
 assert(!B.perspective(s,1).tasks[0]);
 assert.equal(B.order(s,0,{mode:'front',front:0,ids:[0]}),1);
 const z=s.zones[0];Object.assign(z,{team:0,present:true,bar:1,contest:false});
 const before=s.u.map(u=>[u.x,u.z]);
 battleResult(s,s.rules.holdTime,noop,noop);
 assert.deepEqual(s.u.map(u=>[u.x,u.z]),before);
 assert.equal(s.tasks[0].zone,1);
 assert.equal(B.order(s,0,{mode:'move',x:s.zones[1].x,z:s.zones[1].z,ids:[0]}),1);
 assert(!s.u[0].changeLine);
 assert.equal(B.order(s,0,{mode:'front',front:0,ids:[0]}),0);
 assert(s.u[0].manualOrder&&!s.tasks[0]);
 B.step(s,.05,2);
 assert(s.u[0].pending||s.u[0].path.length);
 assert.equal(B.order(s,0,{mode:'cancel',ids:[0]}),1);
 s.battle.review[0]=0;B.step(s,.05,2);
 assert(s.u[0].manualOrder&&s.tasks[0]===null);
 assert(s.tasks[1].zone===1&&s.tasks[2].kind==='reserve');
 const dest=s.zones[1];
 assert.equal(B.order(s,0,{mode:'line',action:'move',x:dest.x-5,z:dest.z,x2:dest.x+5,z2:dest.z,ids:[1]}),1);
 assert(s.u[1].manualOrder&&!s.tasks[1]);
 assert.equal(B.order(s,0,{mode:'front',front:-1,stance:'assault',ids:[1]}),1);
 assert(!s.u[1].manualOrder&&s.tasks[1].autoSector);
 console.log('PASS',pace,'manual and delegated orders, rejected orders, same-tick transfer, fog redaction')
}
const {initialSeats}=require('./sectorSpace.js');
const {fieldDemand,fieldCover,fieldPost}=require('./fieldPosts.js');
for(const t of [0,1]){
 const s=row(t,12),z=s.zones[0],lead=()=>s.tasks.filter(a=>a.duty==='入点');
 s.battle.openGround=[true,false];
 Object.assign(z,{team:t,bar:t?-1:1});
 // The single scoring squad stays even if it is not the nearest marker.
 Object.assign(s.u[0],{claimZone:0,occupying:10,x:26});
 const frozen=s.u.at(-1),fixed=s.u.at(-2);
 frozen.manualOrder=true;s.tasks[fixed.i].autoSector=false;
 for(const u of [frozen,fixed])u.path=[[17,12],[22,12]];
 const changed=[],cancel=(_,u)=>changed.push(u.i);
 for(const time of [100,103,106]){
  s.time=time;const n=changed.length;
  relieve(s,t,cancel);assert(changed.length-n<=2)
 }
 assert.deepEqual(lead(),[s.tasks[0]]);
 assert.equal(fieldDemand(s,t,z),1);
 z.contest=true;s.time=109;relieve(s,t,cancel);
 assert.equal(lead().length,3);assert(lead().includes(s.tasks[0]));
 z.contest=false;s.time=112;relieve(s,t,cancel);
 assert.equal(lead().length,3,'oscillated on a brief break in contact');
 s.time=140;relieve(s,t,cancel);
 assert.deepEqual(lead(),[s.tasks[0]]);
 for(const u of [frozen,fixed]){
  assert(!changed.includes(u.i));assert.deepEqual(u.path,[[17,12],[22,12]])
 }
 assert.equal(new Set(s.tasks.map(a=>a.seat)).size,s.u.length);
 const start=row(t,14),point=start.zones[0];
 start.battle.openGround=[true,false];
 Object.assign(point,{team:-1,bar:0});
 for(const a of start.tasks){delete a.seat;delete a.duty}
 const enemy={i:14,t:1-t,get x(){throw Error('read hidden position')},get dead(){throw Error('read hidden state')}};
 start.u.push(enemy);
 initialSeats(start,start.u.slice(0,14),point);
 assert.equal(start.tasks.filter(a=>a.duty==='入点').length,2);
 assert.equal(new Set(start.tasks.map(a=>a.seat)).size,14);
 start.time+=3;start.sight[t][14]=1;start.u[14]={i:14,t:1-t,x:2,z:2};
 assert.equal(fieldDemand(start,t,point),3);
 start.time+=18;start.sight[t][14]=0;start.u[14]=enemy;
 Object.assign(start.u[0],{claimZone:0,occupying:14});point.bar=t?-.3:.3;
 assert.equal(fieldDemand(start,t,point),1)
}
{
 const s=row(1,3),z=s.zones[0];
 s.battle.openGround=[true,false];z.bar=-1;
 Object.assign(s.u[0],{claimZone:0,occupying:12});
 relieve(s,1,noop);
 assert.equal(s.tasks.filter(a=>a.duty==='入点').length,1);
 z.contest=true;s.time=103;relieve(s,1,noop);
 assert.equal(s.tasks.filter(a=>a.duty==='入点').length,1);
 s.time=112;relieve(s,1,noop);
 assert.equal(s.tasks.filter(a=>a.duty==='入点').length,3,'last reserves failed to return')
}
console.log('PASS open objective initial limit, bounded withdrawal, pressure, stable lead, manual overrides, fog');
{
 const s=row(0,1),u=s.u[0],a=s.tasks[0];
 const z=s.zones[8]={i:8,x:1072,z:-155};
 s.battle.phase=4;
 Object.assign(u,{x:990,z:-155});
 Object.assign(a,{zone:8,forZone:8,duty:'侧翼',seat:6});
 const P={clear:()=>true,segment:()=>true,connected:()=>true,height:()=>0,hit:()=>null};
 const prop={team:-1,id:-3,hp:80,built:true,dx:2,dz:1,x:1019,z:-155};
 const site={...prop,id:7,team:0,built:false};
 s.obstacles=[prop];s.sites=[{team:1,get built(){throw Error('hidden enemy works')}},site];
 const post=terrain=>fieldPost(terrain,s,u,a,z,.4);
 const d=p=>Math.hypot(p[0]-z.x,p[1]-z.z);
 assert.deepEqual(fieldCover(s,0,z).list,[prop]);
 const g=destination(P,s,u,a,z,.4);
 assert(d(g)>=40&&a.openPost==='cover'&&a.fieldSite===prop.id);
 s.terrainChanges={[prop.id]:{pending:1,known:[{...prop},null]}};
 prop.hp=0;s.obstacles=[];
 assert.equal(post(P).id,prop.id,'used unobserved destruction');
 assert.equal(fieldCover({...s,sites:[]},1,z).list.length,0);
 delete s.terrainChanges;
 assert.equal(post(P).kind,'space','used destroyed cover or incomplete works');
 site.built=true;
 assert.equal(post(P).id,site.id);
 site.hp=0;
 const edge=post({...P,hit:(x,y,b,X,Y,B)=>x>1000&&X<1000?
  {solid:true,x:1000,z:b+(B-b)*(x-1000)/(x-X),nx:1,ny:0,nz:0}:null});
 assert.equal(edge.kind,'edge');assert(d(edge.point)>=40);
 assert.equal(post({...P,connected:()=>false}),null);
 Object.assign(a,{duty:'入点',seat:0});
 assert(d(post(P).point)<s.rules.radius);
 assert.equal(destination({...P,hit:()=>({solid:true})},s,u,a,z,.4),null);
 console.log('PASS building edges, completed shelters, observed destruction, no disconnected or screened posts')
}
{
 const s=row(0,4),z=s.zones[8]={i:8,x:1072,z:-155,bar:1,team:0};
 s.battle.phase=4;
 s.obstacles=[];s.sites=[];
 const P={clear:()=>true,segment:()=>true,connected:()=>true,height:()=>0,hit:()=>null};
 for(const u of s.u){
  const i=u.i,x=i?970:1052,y=-155+20*i;
  Object.assign(u,{x,z:y,claimZone:i?-1:8,occupying:i?0:12});
  Object.assign(s.tasks[i],{zone:8,forZone:8,duty:i?'侧翼':'入点',seat:i?i+5:0,
    post:{x,z:y,zone:8},openPost:'space',fieldKey:''})
 }
 const site={team:0,id:1,hp:80,built:false,dx:2,dz:1,x:1019,z:-155};
 s.sites.push(site);s.u[2].manualOrder=true;
 const moved=[],review=()=>{relieve(s,0,(_,u)=>moved.push(u.i),P);s.time+=3};
 review();assert.equal(moved.length,0);
 site.built=true;
 review();assert.deepEqual(moved,[1]);assert.equal(s.tasks[1].fieldSite,1);
 review();assert.deepEqual(moved,[1],'allied posts clustered on a single structure');
 site.hp=0;s.time+=45;review();
 assert.deepEqual(moved,[1],'recalled a squad without a better shelter');
 assert.equal(s.tasks[1].fieldSite,undefined);assert.equal(s.tasks[1].reason,'外围分散');
 console.log('PASS one outer reassignment per review, no claim from planned works, manual path retained')
}
