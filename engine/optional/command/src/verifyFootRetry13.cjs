// A standing order can be reissued while a squad waits on an uphill merge.
// Exercise a real path gap, replacement endpoint and the contact queue.
const assert=require('node:assert/strict');
const {footFlow}=require('./footFlow.js');
const {waitForSpace}=require('./contact.js');
function scene(moveAt,width=Infinity){
 const u={i:0,t:0,k:2,men:[],people:15,path:[[40,0]],mode:'push',
  x:0,z:0,v:0,engage:-1,contact:-1,stance:'assault',yaw:Math.PI/2};
 const task={zone:1,autoSector:true,since:1,retries:0};
 const s={time:1,battle:{},tasks:[task],u:[u]};
 for(const i of [1,2])s.u.push({...u,i,x:7+i,z:i-1,path:[],
  men:Array.from({length:7},(_,j)=>({x:5+j,z:i-1,hp:1}))});
 const flow=footFlow({segment:(x,z,X,Z)=>Math.abs(Z)<=width},{active:()=>null,local:()=>false});
 const tick=time=>{s.time=time;flow.update(s);return flow.pace(u,1.8)};
 const gap=()=>{
  u.path=[];u.waitLine=u.lineAt=u.passUntil=0;task.retries++;
  tick(9.05);u.mode='hold';u.pending=true;tick(9.1)
 };
 const renew=(time=9.15)=>{
  u.pending=false;u.path=[[43,0]];u.mode='push';s.tasks[0].retries=0;
  return tick(time)
 };
 assert.equal(tick(1),0);
 for(let j=1;j<=16;j++){
  const t=1+j*.5;
  if(t===moveAt)u.x+=1.4;
  tick(t)
 }
 return {s,u,task,tick,gap,renew,row:()=>flow.records.get(u)}
}
{
 const {s,u,gap,renew,row,tick}=scene();
 gap();assert(renew()>.35);
 assert.equal(row().last.at,1);assert.equal(row().mergeAt,1);
 assert(!waitForSpace(s,u));
 u.x=1.5;tick(10);assert.equal(row().last.at,10);
 assert(u.passUntil<11);
}
{
 // The file has been in traffic since t=1 but last moved at t=2.5.
 // A new path should start smoothly, without all the earlier queue time.
 const {s,u,gap,renew,row,tick}=scene(2.5);
 gap();const speed=renew();
 assert.equal(row().last.at,2.5);
 assert.equal(row().mergeAt,2.5);
 assert(speed>0&&speed<.35);
 const x=u.x;
 for(let n=1;n<=160;n++){
  const v=tick(9.15+n*.05);
  if(!waitForSpace(s,u))u.x+=.05*v*.46
 }
 assert(u.x-x>1,'advance uphill before another eight-second retry')
}
{
 // An ordinary route change without a failed search cannot borrow a release.
 const {renew,row,u}=scene();
 assert.equal(renew(),0);assert.equal(row().last.at,9.15);
 assert(!u.passUntil)
}
{
 // A completed route followed by a fresh order is not a retry either.
 const {renew,row,u,tick}=scene();
 u.path=[];tick(9.05);assert(!row());
 assert.equal(renew(),0);assert(!u.passUntil)
}
{
 // Pending searches that outlive the short handoff window lose priority.
 const {renew,row,u,tick,gap}=scene();
 gap();tick(12);assert(!row());
 assert.equal(renew(12.05),0);assert(!u.passUntil)
}
{
 const {gap,renew,row,u}=scene(5);
 gap();assert.equal(renew(),0);
 assert.equal(row().last.at,9.15);assert(!u.passUntil)
}
for(const change of [
 ({s,task})=>s.tasks[0]={...task},
 ({task})=>task.zone++,
 ({task})=>task.since++,
 ({u})=>u.x=1.6
]){
 const test=scene();test.gap();change(test);
 assert.equal(test.renew(),0);assert.equal(test.row().last.at,9.15);
 assert(!test.u.passUntil)
}
{
 const {u,gap,renew}=scene();gap();u.manualOrder=true;
 assert.equal(renew(),1.8);assert(!u.passUntil)
}
{
 const {u,gap,renew,row}=scene();gap();u.contact=1;
 assert.equal(renew(),1.8);assert.equal(row().last.at,9.15);
 assert(!u.passUntil)
}
{
 const {u,gap,renew,row}=scene(undefined,1.1);
 gap();renew();
 assert(row().link.single&&row().merge);assert(!u.passUntil)
}
{
 const {s,u,gap,renew}=scene();gap();
 for(const m of s.u[1].men)m.avoid={x:m.x-5,z:m.z,until:12};
 renew();assert(!u.passUntil)
}
console.log('PASS uphill retry, new assignment, movement, manual and exit priority');
