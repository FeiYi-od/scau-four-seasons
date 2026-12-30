import {pointsFor} from './battlefield.js';
// Command plans contain only declarative data. Never evaluate arbitrary
// expressions or carry a reference to another player's state into a plan.
export const stances=['assault','scout','guard'];
export const stanceName={assault:'强攻占点',scout:'前出侦察',guard:'依托固守'};
export const validForm=v=>['line','column'].includes(v)?v:'auto';
const zoneOK=(i,r)=>Number.isInteger(i)&&i>=0&&i<pointsFor(r).length;
export const missionText=m=>m==null?'待命':m.until?'限时 '+'ABCDEFGHI'[m.zone]:m.guard?'就地固守':m.kind==='focus'?'跟随焦点':m.kind==='reserve'?'留作预备':(m.kind==='rally'?'集结 ':'驻控 ')+'ABCDEFGHI'[m.zone];
export const clock=t=>[Math.floor(t/60),Math.floor(t%60)].map(i=>String(i).padStart(2,'0')).join(':');
export const triggerText=t=>t.kind==='manual'?'手动下令':t.kind==='time'?'T+'+clock(t.at):'我方占领 '+'ABCDEFGHI'[t.zone];
export function mission(r,m){
 if(!m||typeof m!=='object')return;
 const kind=m.kind;
 if(kind==='focus'&&r.mode!=='rotate'||kind==='zone'&&r.mode==='eliminate')return;
 if(!['focus','reserve','zone','rally'].includes(kind))return;
 const hasZone=kind==='zone'||kind==='rally';
 if(hasZone&&!zoneOK(m.zone,r))return;
 const stance=m.stance??'assault';
 if(!stances.includes(stance))return;
 return {kind,zone:hasZone?m.zone:-1,stance}
}
export function planFor(s,o){
 const first=mission(s.rules,o.first),second=mission(s.rules,o.second);
 if(!first||!second||!o.trigger)return;
 const {kind,zone,at}=o.trigger;
 let trigger;
 if(kind==='manual')trigger={kind};
 else if(kind==='time'&&Number.isInteger(at)&&at>s.time&&at<s.rules.limit)trigger={kind,at};
 else if(kind==='capture'&&s.rules.mode!=='eliminate'&&zoneOK(zone,s.rules))trigger={kind,zone};
 if(!trigger)return;
 return {id:s.planId+1,first,second,trigger,phase:1,phaseAt:s.time,formation:validForm(o.formation)}
}
export function note(s,t,text,log,units=[]){
 const history=s.commandLog[t];
 history.unshift({at:s.time,text,ids:units.filter(u=>u.t===t).map(u=>u.i)});if(history.length>36)history.length=36;
 log?.(s,text,t)
}
export function subjects(s,units){
 const armies=[...new Set(units.map(u=>u.army))];
 const groups=[...new Set(units.map(u=>u.group))];
 if(units.length===s.rules.size)return '全军';
 if(s.rules.pace==='realism'&&armies.length===1){
   if(units.length===52)return '第'+(armies[0]+1)+'营';
   const k=units[0].slot%52;
   if(units.length===12&&units.every(u=>Math.floor(u.slot%52/12)===Math.floor(k/12)))return (armies[0]+1)+'营'+(Math.floor(k/12)+1)+'连';
   if(groups.length===1&&units.length===3&&k<48)return (armies[0]+1)+'营'+(Math.floor(k/12)+1)+'连'+(Math.floor(k%12/3)+1)+'排'
  }
  if(armies.length===1&&units.length===4*s.rules.brigades)return '第'+(armies[0]+1)+'连';
 if(groups.length===1&&units.length===4)return (armies[0]+1)+'连'+(groups[0]%s.rules.brigades+1)+'排';
 return units.length+'支分队'
}
export function ready(s,t,plan){
 const q=plan.trigger;
 return q.kind==='time'?s.time+1e-7>=q.at:q.kind==='capture'?s.zones[q.zone].team===t:false
}
export function stance(u,kind){
 u.stance=kind;u.contact=-1;u.watchAt=0;
 u.evading=false;u.covered=false;u.lastReport=-100;u.evadeUntil=0;
 if(kind==='scout'){u.lock=-1;u.engage=-1;u.breach=null;if(u.mode==='target'||u.mode==='breach')u.mode='hold'}
}
// Cover for a dismounted element is found on the infantry graph. A vehicle
// can only use a nearby clear facing; it never jumps to a different spot.
function cover(P,u,m,damage,hull){
 if(u.k===2&&P.footCover){
  const a=P.footCover(u.x,u.z,8,{from:[u.x,u.z]});
  if(a&&Math.hypot(u.x-a[0],u.z-a[1])<=8&&P.clear(...a,m.r))return a;
 }
 const y=P.height(u.x,u.z)+1.25;
 let best=null,value=-Infinity;
 // Nearby solid surfaces protect one side without putting the hull in them.
 for(let j=0;j<12;j++){
  const a=j*Math.PI/6,dx=Math.cos(a),dz=Math.sin(a);
  const h=P.hit(u.x,y,u.z,u.x+dx*11,y,u.z+dz*11,damage);
  if(!h?.solid)continue;
  const d=Math.hypot(h.x-u.x,h.z-u.z),space=Math.max(m.r+.9,m.length*.53+.75);
  if(d<=space+1.4)return null;
  const run=Math.min(6,d-space),x=u.x+dx*run,z=u.z+dz*run;
  if(!P.clear(x,z,m.r)||!hull(x,z,u.yaw,m,damage))continue;
  const rank=-(d-run)-run*.25;
  if(rank>value){best=[x,z];value=rank}
 }
 return best
}
export function localDecisions(P,eq,seen,visible,hull,log,call,baseOrder){
 function observe(s,u){
  const prev=s.u[u.contact];
  if(!prev||prev.dead||!seen(s,u.t,prev.i)||!visible(u,prev,s))u.contact=-1;
  if(s.time>=u.watchAt){
   u.watchAt=s.time+.2;
   let closest=u.vision*u.vision+1e-6,contact=-1;
   for(const b of s.u)if(b.t!==u.t&&!b.dead&&seen(s,u.t,b.i)){
    const d=(u.x-b.x)**2+(u.z-b.z)**2;
    if(d<closest&&visible(u,b,s)){closest=d;contact=b.i}
   }
   if(contact!==-1&&contact!==u.contact&&s.time>u.lastReport+2){
    u.lastReport=s.time;s.stats[u.t].reports++;
    note(s,u.t,call(u)+' 侦察上报 · 发现 '+call(s.u[contact]),log,[u])
   }
   u.contact=contact;
  }
  if(u.contact<0)return false;
  const b=s.u[u.contact];
  const d=Math.hypot(u.x-b.x,u.z-b.z);
  if(d>u.vision){u.contact=-1;return false}
  // On first contact freeze the march. If an opponent closes, try a short
  // withdrawal while maintaining sight. Never plan from an unseen target.
  if(s.time-u.lastReport<.6||d>=u.vision*.88||u.evadeUntil>s.time)return true;

  const scale=Math.min(15,u.vision*.91-d)/Math.max(1,d);
  const x=u.x+(u.x-b.x)*scale,z=u.z+(u.z-b.z)*scale;
  if(!u.pending&&P.clear(x,z,eq[u.k].r)&&!P.hit(x,P.height(x,z)+eq[u.k].barrel,z,b.x,P.height(b.x,b.z)+eq[b.k].aim,b.z,s.damage)){
   if(baseOrder(s,u.t,{mode:'move',ids:[u.i],x,z,formation:'auto'})){u.evading=true;u.evadeUntil=s.time+.3}
  }else u.evadeUntil=s.time+1.25;
  return true
 }
 return (s,u)=>{
  if(u.stance==='scout'){
   if(u.evading&&(u.pending||u.path.length)){
    const foe=s.u[u.contact];
    if(!foe||foe.dead||!seen(s,u.t,foe.i)||!visible(u,foe,s)||Math.hypot(foe.x-u.x,foe.z-u.z)>=u.vision*.91){
     if(u.pending)return true;
     u.path=[];u.mode='hold';u.evading=false;u.contact=-1;u.evadeUntil=s.time+1.5
    }else return false
   }
   u.evading=false;
   return observe(s,u)
  }
  if(u.stance==='guard'&&!u.covered&&!u.pending&&!u.path.length&&u.mode==='hold'){
   u.covered=true;
   const q=cover(P,u,eq[u.k],s.damage,hull);
   if(q&&Math.hypot(q[0]-u.x,q[1]-u.z)>1.2)
    baseOrder(s,u.t,{mode:'push',x:q[0],z:q[1],ids:[u.i],formation:'auto'})
  }
  return false
 }
}
