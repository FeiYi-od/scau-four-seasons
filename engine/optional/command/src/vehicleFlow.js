import {delegated} from './sectorCommand.js';
import {shoulder,turnout} from './vehicleTurnout.js';
// Rebuild the short driving forecast before moving any hull. Each side
// sees only its own intentions. Current orders stop at the first queued
// endpoint even if another command would cross the same junction later.
const sq=(x,z)=>x*x+z*z;
const clamp=(n,l,h)=>Math.max(l,Math.min(h,n));
function trace(u,m,end,rolling){
 const legs=[],dots=[];
 let x=u.x,z=u.z,d=0,sample=0,curve=Infinity,last=null;
 if((u.engage<0||rolling)&&!u.lostLinkAt)for(let i=0;i<Math.min(14,u.path.length)&&d<30;i++){
  const p=u.path[i],dx=p[0]-x,dz=p[1]-z,len=Math.hypot(dx,dz);
  if(len>.01){
   const fx=dx/len,fz=dz/len,n=Math.min(len,30-d);
   if(last&&last.fx*fx+last.fz*fz<.66)curve=Math.min(curve,Math.sqrt(4+8*d));
   const leg={x,z,fx,fz,d,n};legs.push(leg);last=leg;
   for(;sample<d+n;sample+=2.5)dots.push({x:x+(sample-d)*fx,z:z+(sample-d)*fz,d:sample,fx,fz});
   x=p[0];z=p[1];d+=n
  }
  if(p===end)break
 }
 return {u,m,legs,dots,curve,d,cap:Infinity,other:null,kind:'',gap:Infinity}
}
// Find real occupants ahead, including those just beyond a turn. The
// leading hull projects a different width and depth at every heading.
function occupied(P,a,b){
 const {u,m}=b,sn=Math.sin(u.yaw),cs=Math.cos(u.yaw);
 let front=null;
 for(const l of a.legs){
  const x=u.x-l.x,z=u.z-l.z,s=x*l.fx+z*l.fz;
  const tail=!u.path.length&&a.legs.length===1&&a.d<30?(a.m.length+m.length)*.5:.25;
  if(s<-.1||s>l.n+tail||l.d+s<=.01)continue;
  const dot=l.fx*sn+l.fz*cs,side=Math.abs(l.fx*cs-l.fz*sn);
  const lateral=Math.abs(x*l.fz-z*l.fx);
  const extent=m.r*Math.abs(dot)+m.length*.5*side;
  if(lateral>a.m.r+extent+(u.path.length?.55:.32))continue;
  const near=clamp(s,0,l.n);
  if(!P.segment(l.x+l.fx*near,l.z+l.fz*near,u.x,u.z,.4))continue;
  const h=b.legs[0],align=h?h.fx*l.fx+h.fz*l.fz:0;
  const gap=l.d+s-a.m.length*.5-(m.length*.5*Math.abs(dot)+m.r*side);
  if(!front||gap<front.gap)front={gap,align}
 }
 return front
}
function constrain(a,b,kind,gap,lead=0){
 const stop=kind==='merge'?4.6:kind==='opposite'?2.7:4.1;
 // A moving queue opens roughly one second of extra headway. Approach
 // a stationary line with a braking envelope, without a minimum crawl.
 const room=gap-stop;
 const cap=Math.max(0,Math.min(Math.sqrt(lead*lead+8*Math.max(0,room)),(room+1.24*lead)/2.1));
 if(cap>=a.cap)return;
 a.cap=cap;a.gap=gap;a.kind=kind;a.other=b.u
}
function meeting(P,a,b){
 let best=Infinity,gate;
 for(const p of a.dots)for(const q of b.dots){
  if(p.d+q.d>=best||!p.d||!q.d)continue;
  const d=sq(p.x-q.x,p.z-q.z);
  if(d>(a.m.r+b.m.r+.9)**2||!P.segment(p.x,p.z,q.x,q.z,.4))continue;
  best=p.d+q.d;gate={p,q}
 }
 return gate
}
function pair(P,a,b){
 if(!a.legs.length&&!b.legs.length||sq(a.u.x-b.u.x,a.u.z-b.u.z)>57**2)return;
 const ab=occupied(P,a,b),ba=occupied(P,b,a);
 if(ab?.align<-.62||ba?.align<-.62){
  if(ab)constrain(a,b,'opposite',ab.gap);
  if(ba)constrain(b,a,'opposite',ba.gap);
  return
 }
 // An occupant has priority over a vehicle approaching from a branch.
 // A single comparison prevents the pair yielding to each other on bends.
 if(ab||ba){
  const follows=ab&&(!ba||ab.gap>ba.gap+.5||Math.abs(ab.gap-ba.gap)<=.5&&a.u.i>b.u.i);
  if(follows)constrain(a,b,'follow',ab.gap,Math.max(0,ab.align*b.u.v));
  else constrain(b,a,'follow',ba.gap,Math.max(0,ba.align*a.u.v));
  return
 }
 if(!a.dots.length||!b.dots.length)return;
 const gate=meeting(P,a,b);if(!gate)return;
 const {p,q}=gate,dot=p.fx*q.fx+p.fz*q.fz;
 if(dot<-.62)return; // Leave room for the oncoming shoulder manoeuvre.
 const first=p.d<q.d-1||Math.abs(p.d-q.d)<=1&&a.u.i<b.u.i;
 const wait=first?b:a,go=first?a:b;
 const d=first?q.d:p.d;
 // A turning vehicle needs to clear the intersection with its rear, too.
 constrain(wait,go,'merge',d-wait.m.length*.5-go.m.r)
}
export function vehicleFlow(P,nav,equipment){
 const frames=new WeakMap(),memory=new WeakMap();
 function update(s){
  const lanes=[[],[]];
  for(const u of s.u){
   if(!u||u.k===2||u.dead||u.hidden||u.out)continue;
   const rolling=memory.get(u.path)?.go>s.time;
   const row=trace(u,equipment[u.k],nav.active(u)?.end||u.path.at(-1),rolling);
   row.sight=s.sight?(s.sight[u.t]||[]):null;
   for(const other of lanes[u.t])pair(P,row,other);
   lanes[u.t].push(row);frames.set(u,row)
  }
  for(const lane of lanes)for(const a of lane){
   const {u,other}=a;
   if(!u.path.length&&u.engage<0)continue;
   let history=memory.get(u.path);
   if(!history)memory.set(u.path,history={next:0,tries:0,by:-1});
   a.history=history;a.now=s.time;
   if(!other||a.cap>.9||u.v>1.1){
    history.by=-1;
    continue
   }
   if(history.by!==other.i){
    history.by=other.i;history.at=s.time;history.tries=0
   }
   a.held=s.time-history.at;
   if(a.held>2.5&&a.kind==='follow'&&a.gap<5.5&&u.v<.45&&!u.pending&&other.engage>=0){
    const head=frames.get(other);
    if(!head.waiter||a.gap<head.waiter.gap)head.waiter=a
   }
   // A moving line keeps its orders. An immobile lead must eventually
   // leave the local search and return to ordinary route recovery.
   if(a.held<17)u.waitLine=s.time+1.7
  }
 }
 // A vehicle firing from a single-lane bend can block the column until
 // its target disappears. Only delegated assaults may continue under fire.
 // Short bounds preserve the ordered route and use normal driver checks.
 function clearLane(s,u,e){
  const a=frames.get(u),h=a?.history;
  const task=s.tasks?.[u.i];
  if(!h||!s.battle||!e||u.pending||u.lock>=0||u.lostLinkAt||u.routeFailed||
     (u.mode!=='push'&&u.mode!=='hold')||
     task?.autoSector!==true||!delegated(s,u)||
     memory.get(u.path)!==h||s.sight&&s.sight[u.t]?.[e.i]!==1)return false;
  if(h.turnout&&u.path.includes(h.turnout))return true;
  // Damage increases the distance the crew keeps from its current
  // opponent. Being damaged alone is no reason to park in the choke.
  const wear=u.maxHp>0?clamp(1-u.hp/u.maxHp,0,1):0;
  const standOff=(e.k===2?38:48)+20*wear;
  if(u.sup>=50||sq(e.x-u.x,e.z-u.z)<standOff**2)return false;
  if(h.go>s.time)return true;
  if(!a.waiter||h.rest>s.time)return false;
  if(a.waiter.held<10&&shoulder(P,a)){h.rest=s.time+1.5;return false}
  if(u.mode==='hold'&&!u.path.length&&!task.post&&!u.retryOrder){
   // Between automatic assignments, a stopped vehicle has no forward
   // order. A short lateral move is possible without picking a new post.
   if(!nav.local(s.u))return false;
   h.rest=s.time+5;
   const bay=turnout(P,s,a,e,equipment);
   if(!bay)return false;
   nav.cancel(s,u);
   h.turnout=bay;h.go=s.time+9;
   u.path.push(bay);return false
  }
  if(u.mode!=='push'||!u.path.length)return false;
  h.go=s.time+8;h.rest=h.go+1.5;
  // Include this lead's path in the next common forecast before starting.
  return false
 }
 return {update,frames,memory,clearLane}
}
