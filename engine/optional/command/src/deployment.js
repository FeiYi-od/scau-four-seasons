import {divert} from './footTraffic.js';
import {footFlow} from './footFlow.js';
import {vehicleFlow} from './vehicleFlow.js';
import {bypass} from './passage.js';
import {routeQueue} from './routeQueue.js';
// World-space positions in the original Five Hills scene. Four-unit platoons
// share the two existing road entrances and stagger at neighbouring approaches.
const BLUE=[
 [-655,-131],[-669,-131],[-677,-128],[-688,-131],
 [-655,-216],[-668,-217],[-677,-217],[-688,-218],
 [-701,-132],[-715,-132],[-724,-131],[-735,-132],
 [-701,-218],[-714,-219],[-724,-219],[-735,-219],
 [-754,-170],[-754,-158],[-753,-148],[-754,-136],
 [-745,-219],[-755,-219],[-746,-133],[-758,-116]
];
const RED=[
 [-534,-193],[-520,-197],[-513,-200],[-498,-202],
 [-541,-98],[-530,-102],[-519,-105],[-506,-110],
 [-486,-202],[-473,-201],[-464,-200],[-451,-198],
 [-493,-113],[-480,-117],[-470,-118],[-456,-122],
 [-501,-142],[-490,-142],[-478,-141],[-464,-142],
 [-440,-194],[-440,-179],[-436,-166],[-435,-153]
];
const clamp=(v,a,b)=>Math.max(a,Math.min(v,b));
const diff=(v,a)=>Math.atan2(Math.sin(v-a),Math.cos(v-a));
const live=u=>!!u&&!u.dead&&!u.hidden&&!u.out&&Number.isFinite(u.x)&&Number.isFinite(u.z);
const point=u=>[u.x,u.z],dist=(p,q)=>Math.hypot(p[0]-q[0],p[1]-q[1]);
const stop=(u,ok)=>{u.path=[];u.mode='hold';u.regroup=false;u.routeFailed=!ok;u.v=0;u.wait=0;return ok};
export function deployment(P,equipment){
 const nav=routeQueue(P,equipment);
 const flow=footFlow(P,nav);
 const cars=vehicleFlow(P,nav,equipment);
 function pump(s){
  const stats=nav.pump(s);
  flow.update(s);
  cars.update(s);
  return stats
 }
 function spawns(size=4){
  if(![4,8,12,16,24].includes(size))throw RangeError('Expected 4, 8, 12, 16 or 24 units per side');
  return [...BLUE.slice(0,size),...RED.slice(0,size)].map(pair=>pair.slice());
 }
 // Pairwise separating axes of the two oriented hulls allow vehicles to
 // pass side by side. A rotation may not swing a bumper into a bystander.
 function overlap(x,z,yaw,m,a){
  const other=equipment[a.k],dx=x-a.x,dz=z-a.z;
  const w=m.r+.10,l=Math.max(m.length*.5,m.r)+.10,W=other.r+.10,L=Math.max(other.length*.5,other.r)+.10;
  if(Math.abs(dx)>l+L+w+W||Math.abs(dz)>l+L+w+W)return 0;
  const sn=Math.sin(yaw),cs=Math.cos(yaw),us=Math.sin(a.yaw),uc=Math.cos(a.yaw);
  // A foot unit can sidestep and turn without a swinging vehicle bumper.
  // Use exact circle vs. oriented rectangle contact in both directions.
  if(m.r<=.55||a.k===2){
   if(m.r<=.55&&a.k===2)return Math.max(0,w+W-Math.hypot(dx,dz));
   const walker=m.r<=.55;
   const s=walker?us:sn,c=walker?uc:cs;
   const ex=Math.max(0,Math.abs(dx*c-dz*s)-(walker?W:w));
   const ez=Math.max(0,Math.abs(dx*s+dz*c)-(walker?L:l));
   return Math.max(0,(walker?w:W)-Math.hypot(ex,ez));
  }
  const v=Math.abs(sn*us+cs*uc),s=Math.abs(sn*uc-cs*us);
  return Math.max(0,Math.min(l+L*v+W*s-Math.abs(dx*sn+dz*cs),w+W*v+L*s-Math.abs(dx*cs-dz*sn),
      L+l*v+w*s-Math.abs(dx*us+dz*uc),W+w*v+l*s-Math.abs(dx*uc-dz*us)));
 }
 // Replan the next 16 m around nearby hulls. A wide pass leaves room for
 // a complete turn. A final 31 m search can use a tighter lane with exact
 // hull checks during movement. All searches share the route budget.
 const attempts=new WeakMap(),look=new WeakMap(),retreated=new WeakMap(),anchor=new WeakMap();
 // Direct movement and return orders should finish their selected route.
 // A push is interruptible by contact and already reviewed by standing
 // orders, so avoid long autonomous turns away from the engagement.
 const transit=u=>u.mode==='move'||u.mode==='return';
 const reverseEnds=new WeakSet();
 function detour(u,all,m,contact,wide=false,tight=false){
  const last=anchor.get(u.path);
  if(!last||dist(point(u),last)>15){
   attempts.set(u.path,0);anchor.set(u.path,point(u));retreated.delete(u.path);
  }
  const tries=attempts.get(u.path)||0;
  if(!wide&&tries>=5){
   if(!transit(u)||tries>5||u.wait<2)return false;
   wide=true;
  }
  if(!nav.local(all))return null;
  if(wide&&tries>=5)attempts.set(u.path,tries+1);
  // Capture nearby footprints once per search. Only the current collision
  // can add an opposing hull to this local map.
  const origin=point(u),range=wide?32:21,others=[];
  for(const v of all){
   if(v===u||v.t!==u.t&&v!==contact||!live(v)||dist(origin,point(v))>=range+9)continue;
   const o=equipment[v.k];
   others.push({x:v.x,z:v.z,s:Math.sin(v.yaw),c:Math.cos(v.yaw),l:Math.max(o.r,o.length*.5),r:o.r});
  }
  const end=nav.active(u)?.end||(u.k!==2&&u.path.at(-1));
  let a=origin,goal,left=tight?31:wide?26:16,skip=0;
  for(let b of u.path){
   const d=dist(a,b);
   if(d>left){
    goal=[a[0]+(b[0]-a[0])*left/d,a[1]+(b[1]-a[1])*left/d];break;
   }
   goal=a=b;left-=d;skip++;
   if(b===end)break;
  }
  // Replace stale temporary turns if the command endpoint itself is now
  // inside the local search window. Keep every following queued leg.
  if((u.k!==2||transit(u))&&end&&dist(origin,end)<(tight?31.5:wide?28:17)&&u.path.includes(end)){
   goal=end;skip=u.path.indexOf(end)+1;
  }
  const pad=u.k===2?m.r+.48:tight?m.r+.44:wide?Math.hypot(m.r+.1,m.length*.5+.1)+.1:m.r+.68;
  const clear=(x,z)=>{
   if(!P.clear(x,z,m.r))return false;
   for(let v of others){
    const p=x-v.x,q=z-v.z;
    if(p*p+q*q>64)continue;
    const along=Math.max(0,Math.abs(p*v.s+q*v.c)-v.l);
    const across=Math.max(0,Math.abs(p*v.c-q*v.s)-v.r);
    if(along*along+across*across<pad*pad)return false;
   }
   return true;
  };
  const side=2*range+1,centre=range*(side+1),Q=new Int16Array(side*side),prev=new Int16Array(Q.length);
  let read=0,write=1,best=centre,error=dist(origin,goal);
  Q[0]=centre;prev.fill(-1);prev[centre]=centre;
  const at=i=>[u.x+i%side-range,u.z+(i/side|0)-range];
  const xok=(p,q)=>clear(p[0],q[1])&&clear(q[0],p[1]);
  while(read<write&&error>.71){
   const k=Q[read++],from=at(k);
   for(let delta of [1,-1,side,-side,side+1,side-1,-side+1,-side-1]){
    const i=k+delta;
    if(i<0||i>=Q.length||prev[i]!==-1||Math.abs(i%side-k%side)>1)continue;
    const p=at(i);
    if(!clear(...p))continue;
    if(Math.abs(delta)>1&&Math.abs(delta)!==side&&!xok(p,from))continue;
    prev[i]=k;Q[write++]=i;
    const d=dist(p,goal);
    if(d<error){error=d;best=i}
   }
  }
  if(best===centre||error>4.2)return false;
  const raw=[];
  for(let i=best;i!==centre;i=prev[i])raw.push(at(i));
  raw.reverse();
  if(clear(...goal)&&error<1.1)raw[raw.length-1]=goal;
  const path=[];
  const straight=(p,q)=>{
   if(!P.segment(...p,...q,m.r))return false;
   const d=dist(p,q),n=Math.ceil(d/.39);
   for(let i=1;i<=n;i++)if(!clear(p[0]+(q[0]-p[0])*i/n,p[1]+(q[1]-p[1])*i/n))return false;
   return true;
  };
  for(let i=0;i<raw.length;){
   let j=raw.length-1;
   while(j>i&&!straight(path.at(-1)||origin,raw[j]))j--;
   if(!P.segment(...(path.at(-1)||origin),...raw[j],m.r))return false;
   path.push(raw[j]);i=j+1;
  }
  // Repeating an identical first turn just resets the wait timer while
  // the same bumper is still in the way. Allow the reverse manoeuvre.
  if(!path.length||dist(path[0],u.path[0])<.18)return false;
  if((u.k!==2||skip<u.path.length)&&path.at(-1)!==goal){
   // A currently occupied final berth can open while the driver approaches.
   // Keep the final order after the last safe point, but never shortcut a
   // blocked intermediate waypoint or erase the next queued command.
   const berth=tight&&goal===end&&end===u.path.at(-1)&&error<4;
   if(u.k!==2&&!berth&&!clear(...goal))return false;
   if(!P.segment(...path.at(-1),...goal,m.r))return false;
   path.push(goal);
  }
  u.path.splice(0,skip,...path);
  attempts.set(u.path,tries+1);return true;
 }
 // A lower-priority friendly gives way before the two hulls meet.
 // Test both shoulders and the rejoin segment, without reading enemy plans.
 const priorities=[2,4,1,3],priority=u=>u.engage>=0?5:priorities[u.k];
 const yielding=new WeakMap();
 const pivots=new WeakMap();
 // A clear grid point is not necessarily a safe pivot for the whole hull.
 // When rotation itself is blocked, roll along the current heading first.
 // The inserted point uses normal acceleration, collision and gear checks.
 function freePivot(u,all,m,hull,damage){
  const old=pivots.get(u.path),near=old&&Math.hypot(old.x-u.x,old.z-u.z)<6;
  if(near&&old.count>=2)return false;
  const [tx,tz]=u.path[0],fx=Math.sin(u.yaw),fz=Math.cos(u.yaw);
  pivots.set(u.path,{x:u.x,z:u.z,count:near?old.count+1:1});
  // Old saves can start with two hulls inside each other. Give the rear
  // vehicle room to reverse by a full vehicle length before turning.
  const behind=all.some(v=>{
   if(!v||v===u||v.t!==u.t||v.k===2||!live(v)||Math.cos(v.yaw-u.yaw)<.55)return false;
   const dx=v.x-u.x,dz=v.z-u.z,f=dx*fx+dz*fz;
   return dx*dx+dz*dz<m.r*m.r&&(f>.01||Math.abs(f)<=.01&&u.i<v.i)
  });
  const traffic=all.filter(v=>v&&v!==u&&v.t===u.t&&v.k!==2&&live(v)&&Math.abs(v.x-u.x)<12&&Math.abs(v.z-u.z)<12&&
   !overlap(u.x,u.z,u.yaw,m,v));
  const safe=(x,z,yaw)=>hull(x,z,yaw,m,damage)&&!traffic.some(v=>overlap(x,z,yaw,m,v)>0);
  let fallback=null;
  for(const gear of [-1,1]){
   for(let j=1;j<=(behind&&gear<0?30:14);j++){
    const x=u.x+gear*fx*j*.25,z=u.z+gear*fz*j*.25;
    if(!P.segment(u.x,u.z,x,z,m.r)||!safe(x,z,u.yaw))break;
    if(j<4||!P.segment(x,z,tx,tz,m.r))continue;
    let turn=diff(Math.atan2(tx-x,tz-z),u.yaw);
    if(Math.abs(turn)>2.4&&Math.hypot(tx-x,tz-z)<8)turn=diff(turn,Math.PI);
    const n=Math.ceil(Math.abs(turn)/.07);
    let k=1;
    for(;k<=n;k++)if(!safe(x,z,u.yaw+turn*k/n))break;
    if(k<=n)continue;
    if(gear<0&&behind&&j*.25<m.length+.55){fallback=[x,z];continue}
    u.path.unshift([x,z]);u.v=u.wait=0;
    return true
   }
   if(fallback){u.path.unshift(fallback);u.v=u.wait=0;return true}
  }
  return false
 }
 function giveWay(u,all,b,m,d,hull,damage){
  if(d<7)return false;
  const fx=Math.sin(b),fz=Math.cos(b),p=priority(u);
  let hazard=null,nearest=19;
  for(const a of all){
   if(a===u||a.t!==u.t||!live(a)||!a.path?.length)continue;
   const other=priority(a);
   if(p>other||p===other&&u.i<a.i)continue;
   const dx=a.x-u.x,dz=a.z-u.z,along=dx*fx+dz*fz;
   if(along<4||along>nearest||Math.abs(dx*fz-dz*fx)>m.r+equipment[a.k].r+.65)continue;
   if(Math.cos(a.yaw-b)>-.63)continue;
   hazard=a;nearest=along;
  }
  if(!hazard)return false;
  const offset=m.r+equipment[hazard.k].r+1.2;
  const side=(hazard.x-u.x)*fz-(hazard.z-u.z)*fx>0?-1:1;
  for(let dir of [side,-side]){
   const shoulder=a=>[u.x+a*fx+dir*offset*fz,u.z+a*fz-dir*offset*fx];
   const start=shoulder(Math.min(d*.32,4.8)),end=shoulder(Math.min(d*.72,Math.max(6,nearest*.75)));
   if(!P.segment(u.x,u.z,...start,m.r)||!P.segment(...start,...end,m.r))continue;
   const path=[start,end];
   // A short passing bay can close well before the next road waypoint.
   // Rejoin on the original segment just beyond the oncoming vehicle.
   if(!P.segment(...end,...u.path[0],m.r)){
    if(u.k===2)continue;
    const along=Math.max(nearest,dist(start,end)+9);
    const back=[u.x+along*fx,u.z+along*fz];
    if(along>=d||!P.segment(...end,...back,m.r)||!P.segment(...back,...u.path[0],m.r))continue;
    path.push(back)
   }
   if([start,end].some(p=>!hull(...p,b,m,damage)||all.some(a=>a!==u&&a.t===u.t&&live(a)&&overlap(...p,b,m,a)>0)))continue;
   if(!nav.local(all))return false;
   u.path.unshift(...path);yielding.set(u.path,4);return true;
  }
  return false;
 }
 function move(u,all,dt,speed,damage,hull,present=all){
  const m=equipment[u.k];if(!u.path.length)return stop(u,true);
  speed=flow.pace(u,nav.pace(u,speed));
  const traffic=u.k!==2&&cars.frames.get(u);
  const cooldown=yielding.get(u.path)||0;
  if(cooldown>0)yielding.set(u.path,cooldown-dt);
  const [x,z]=u.path[0],d=Math.hypot(x-u.x,z-u.z),b=Math.atan2(x-u.x,z-u.z);
  if(d<.0001){u.path.shift();u.wait=0;return u.path.length?true:stop(u,true)}
  const reverse=u.k!==2&&d<8&&Math.abs(diff(b,u.yaw))>2.4;
  const rate=dt*(u.k===2?8:1.55),delta=diff(reverse?b+Math.PI:b,u.yaw),yaw=u.yaw+clamp(delta,-rate,rate);
  // Anticipate a stationary queue before the bumper reaches it. Looking
  // ahead leaves space for the vehicle to rotate into the bypass lane.
  const until=(look.get(u.path)||0)-dt;
  if(until<=0&&Math.abs(delta)<.42&&dist(point(u),u.path.at(-1))>7){
   look.set(u.path,.6);
   if(!reverse&&cooldown<=0&&giveWay(u,all,b,m,d,hull,damage))return true;
   const range=u.k===2?Math.min(d,5.5):0;
   let obstruction=false;
   for(let j=1;j<=range+.01&&!obstruction;j+=1){
    const a=u.x+Math.sin(b)*j,q=u.z+Math.cos(b)*j;
    obstruction=present.some(o=>o!==u&&o.t===u.t&&live(o)&&(o.k===2)===(u.k===2)&&o.v<.05&&
     !(u.flowing&&o.path?.length&&o.engage<0)&&overlap(a,q,yaw,m,o)>0);
   }
   if(obstruction&&detour(u,all,m)){u.v=0;u.wait=0;return true}
  }else look.set(u.path,until);

  const grade=(P.height(x,z)-P.height(u.x,u.z))/d;
  let target=(reverse ? .48 : 1)*speed*clamp(1-2*grade,.46,1.1)*clamp(1.25-Math.abs(delta),0,1);
  if(traffic&&!reverse){
   const {cap,curve,other,held,history,now}=traffic;
   if(cap<target*.72)u.regroup=true;
   target=Math.min(target,cap,curve);
   if(other&&held>1.35&&u.v<.5&&other.v<.5){
    const end=nav.active(u)?.end||u.path.at(-1);
    const remaining=dist(point(u),end);
    if(remaining<8.6&&!other.path.length){
     if(end===u.path.at(-1))return stop(u,true);
     // A late arrival can occupy an intermediate stop. Start the next
     // queued order only if its first segment is still traversable.
     const index=u.path.indexOf(end),next=u.path[index+1];
     if(index>=0&&next&&P.segment(u.x,u.z,...next,m.r)){
      u.path.splice(0,index+1);u.v=u.wait=0;nav.active(u);return true
     }
    }
    const head=cars.frames.get(other);
    const patience=other.engage>=0?8:head?.other?6:traffic.kind==='merge'?4:1.35;
    // Do not make the rear of a line detour while the head is already
    // moving into a passing bay or through the bend.
    const clearing=head?.history?.go>now||head?.other&&cars.frames.get(head.other)?.history?.go>now;
    if(clearing)history.next=Math.max(history.next,now+1);
    if(!clearing&&remaining>=8.6&&held>patience&&history.tries<4&&now>=history.next){
     // Try a turn with room to spare, a local bypass, then a longer
     // narrow route. Retry the last one only after traffic has had time.
     const pass=history.tries;
     const changed=detour(u,all,m,other,pass!==1,pass>=2);
     // A full route budget is not a failed search.
     if(changed===null)history.next=now+.15;
     else{
      history.tries++;history.next=now+(pass>=2?5:pass?3.5:1.5);
      if(changed){u.wait=u.v=0;return true}
     }
    }
    if(held>18&&cap<.06)return stop(u,false)
   }
  }
  const v=clamp(target,u.v-dt*10,u.v+dt*4.5);
  const step=Math.abs(delta)>1.18?0:Math.min(v*dt,d);
  let nx=u.x+(x-u.x)*step/d,nz=u.z+(z-u.z)*step/d;
  let fixed=!P.segment(u.x,u.z,nx,nz,m.r)||!hull(nx,nz,yaw,m,damage)||
   (u.k===2&&step>0&&P.hit(u.x,P.height(u.x,u.z)+.87,u.z,nx,P.height(nx,nz)+.87,nz,damage));
  const obstructs=(a,X,Z)=>{
   if(a===u||!live(a)||a.t===u.t&&(a.k===2||u.k===2))return false;
   const amount=overlap(X,Z,yaw,m,a);
   return amount>0&&amount>overlap(u.x,u.z,u.yaw,m,a)+1e-6
  };
  // Rotation itself must also obey the same physical separation.
  if(fixed&&step>0&&Math.abs(delta)>.08&&hull(u.x,u.z,yaw,m,damage)&&
     !present.some(a=>obstructs(a,u.x,u.z))){
   u.yaw=yaw;u.v=0;u.wait=(u.wait||0)+dt*.5;return true;
  }
  // Give direct moves and returns their normal wide turn first.
  if(fixed&&(!transit(u)||u.wait>.7)&&m.r>.6&&Math.abs(delta)>.07&&!hull(u.x,u.z,yaw,m,damage)&&
     freePivot(u,all,m,hull,damage))return true;
  const blocker=present.find(a=>obstructs(a,nx,nz));
  // Static-obstacle unstuck recovery: if wedged on a thin roadside obstacle (tree/lamppost/curb)
  // for >1.1s, sidestep laterally or smoothly slide back onto the valid road waypoint.
  if(fixed&&(u.wait||0)>=1.1){
   const fx=Math.sin(b),fz=Math.cos(b);
   for(const lat of [2.2,-2.2,3.6,-3.6]){
    const tx=u.x+fx*1.6+fz*lat,tz=u.z+fz*1.6-fx*lat;
    const turn=diff(Math.atan2(tx-u.x,tz-u.z),u.yaw);
    if(P.segment(u.x,u.z,tx,tz,m.r)&&hull(tx,tz,b,m,damage)&&
       (u.k===2||transit(u)||hull(u.x,u.z,u.yaw+clamp(turn,-rate,rate),m,damage))){
     u.path.unshift([tx,tz]);u.wait=0;return true;
    }
   }
   // No unchecked slide through a wall. Continue into the bounded detour.
  }
  if(fixed||blocker){
   u.v=0;
   const old=u.wait||0;
   u.wait=old+dt;
   const last=u.path.at(-1),remaining=dist(point(u),last);
   if(remaining<7&&u.wait>.85)return stop(u,true);
   const delay=fixed?0:blocker.t!==u.t?1.45:blocker.v>.1?1.45:
     priority(u)<priority(blocker) ? .38 : priority(u)===priority(blocker) ? .65 : .85;
   if(u.wait>=delay&&(old<=delay||Math.floor((old-delay)/1.25)<Math.floor((u.wait-delay)/1.25))){
    if((fixed||u.wait<1.8)&&detour(u,all,m,blocker)){u.wait=0;return true}
    // A short move can free the hull when turning at a corner. Check the
    // usable steering angle on each approach and recheck on every move.
    const backs=retreated.get(u.path)||0;
    if(m.r>.6&&u.wait>1.3&&backs<2&&remaining>7){
     const friendly=blocker?.t===u.t;
     const limit=friendly&&priority(u)<priority(blocker)?16:11;
     // A front or rear corner can be trapped. Check both gears.
     // A reverse manoeuvre may account for visible hulls and physical
     // contact. Never inspect an opponent's future course.
     const known=o=>o.t===u.t?o.k!==2&&u.k!==2:o===blocker||!traffic?.sight||traffic.sight[o.i]===1;
     const nearby=all.filter(o=>o!==u&&live(o)&&known(o)&&Math.hypot(u.x-o.x,u.z-o.z)<14);
     const safe=(x,z,a)=>!nearby.some(o=>overlap(x,z,a,m,o)>0)&&hull(x,z,a,m,damage);
     const sx=Math.sin(u.yaw),sz=Math.cos(u.yaw);
     let shift=0,best=0;
     for(const gear of [-1,1]){
      for(let j=1;j<=limit;j++){
       const len=j*.25*gear,a=u.x+len*sx,h=u.z+len*sz;
       if(!P.segment(u.x,u.z,a,h,m.r)||!safe(a,h,u.yaw))break;
       if(j<2)continue;
       const turn=diff(Math.atan2(x-a,z-h),u.yaw);
       let clear=0;
       for(let k=1;k<=6;k++){
        if(!safe(a,h,u.yaw+clamp(turn,-k*.16,k*.16)))break;
        clear++;
       }
       const score=clear*1.25+j*.08+(gear<0 ? .18 : 0);
       if(score>best){shift=len;best=score}
      }
     }
     if(Math.abs(shift)>=.5){
      retreated.set(u.path,backs+1);
      const escape=[u.x+shift*sx,u.z+shift*sz];
      if(backs>0&&transit(u))reverseEnds.add(escape);
      u.path.unshift(escape);u.wait=0;
      attempts.set(u.path,Math.min(3,attempts.get(u.path)||0));
      return true;
     }
    }
    if(u.wait>=1.8&&!fixed&&detour(u,all,m,blocker)){u.wait=0;return true}
    if(fixed||u.wait>2.3){
     // A close stationary unit can occupy the exact requested destination.
     // Settle at the nearest free adjacent spot instead of endlessly queuing.
     if(remaining<10&&blocker&&blocker.t===u.t&&!blocker.path.length)return stop(u,true);
    }
   }
   if(u.wait>(fixed?2.8:12))return stop(u,false);
   return true;
  }
  u.wait=0;u.x=nx;u.z=nz;u.yaw=yaw;u.v=v;
  if(step>=d-.00001){
   u.x=x;u.z=z;
   const last=u.path.shift();
   if(!u.path.length)return stop(u,true);
   if(reverseEnds.has(last))detour(u,all,m,null,true);
  }
  return true;
 }
 const steering=[attempts,look,retreated,anchor,yielding,pivots,cars.memory];
 function routeState(s){
  const record=nav.routeState(s);
  record.travel=[];
  for(const u of s.u)if(u?.path.length&&!u.dead&&!u.out){
   const p=u.path;
   record.travel.push([u,flow.records.get(u),steering.map(m=>m.get(p)),p.filter(x=>reverseEnds.has(x))])
  }
  return record
 }
 function restoreRoutes(s,record){
  nav.restoreRoutes(s,record);
  for(const u of s.u)if(u){
   flow.records.delete(u);
   for(const map of steering)map.delete(u.path);
   for(const x of u.path)reverseEnds.delete(x)
  }
  for(const [u,lane,values,ends] of record?.travel||[]){
   if(!live(u)||s.u[u.i]!==u)continue;
   if(lane?.path===u.path)flow.records.set(u,lane);
   values.forEach((v,i)=>{if(v!==undefined)steering[i].set(u.path,v)});
   for(const p of ends)reverseEnds.add(p)
  }
 }
 return {...nav,pump,routeState,restoreRoutes,spawns,move,clearLane:cars.clearLane,divert:(s,u)=>divert(P,nav,s,u,flow.records.get(u)),pass:(s,u,b,n)=>bypass(P,nav,s,u,b,n)};
}
