// Resolve a queue without dropping the current task, waypoint or following orders.
const point=u=>[u.x,u.z];
const d=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
export function bypass(P,nav,s,u,blocker,attempt){
 const path=u.path,start=point(u),end=nav.active(u)?.end||path.at(-1);
 if(!end||!P.route||!P.bounds)return false;
 // A parallel file behind a rail, or a unit on another level, should not
 // send the squad around the entire crossing to bypass an apparent queue.
 if(u.flowing&&(blocker.engage<0||!P.segment(...start,...point(blocker),.4)))return false;
 let a=start,goal=null,count=0,left=attempt?47:30;
 for(const p of path){
  const len=d(a,p);
  if(len>left){
   goal=[a[0]+(p[0]-a[0])*left/len,a[1]+(p[1]-a[1])*left/len];break
  }
  count++;goal=a=p;left-=len;
  if(p===end)break
 }
 if(!goal||d(start,goal)<4||d(point(blocker),goal)<3)return false;
 if(!nav.local(s.u))return null;
 const [x0,z0,x1]=P.bounds,w=x1-x0+1,occupied=new Set(),heat=new Map();
 const index=(x,z)=>Math.round(x)-x0+(Math.round(z)-z0)*w;
 // Temporary exclusions are private to this one search. Terrain and
 // construction masks still apply. Avoid creating a ring around the start.
 const width=Math.max(0,Math.min(attempt?3.8:7.2,d(start,point(blocker))-.95,d(goal,point(blocker))-.95));
 const first=index(...start),last=index(...goal);
 for(const v of s.u){
  if(v===u||v.dead||v.out||v.t!==u.t||Math.abs(v.x-u.x)>48||Math.abs(v.z-u.z)>48)continue;
  const f=v===blocker?8:v.k===2?5:4;
  for(let dz=-f;dz<=f;dz++)for(let dx=-f;dx<=f;dx++){
   const x=Math.round(v.x)+dx,z=Math.round(v.z)+dz,r2=(x-v.x)**2+(z-v.z)**2;
   if(r2>f*f)continue;
   const id=index(x,z);
   if(v===blocker&&id!==first&&id!==last&&r2<=width*width)occupied.add(id);
   heat.set(id,Math.min(26,(heat.get(id)||0)+(v===blocker?20:v.v<.4?8:3)))
  }
 }
 const opts={blocked:occupied,heat:(x,z)=>heat.get(index(x,z))||0,localBudget:2200};
 const leg=P.route(...start,...goal,.4,opts);
 if(!leg?.length||d(leg.at(-1),goal)>.01)return false;
 let prev=start,total=0;
 for(const p of leg){
  total+=d(prev,p);
  if(total>92||!P.segment(...prev,...p,.4))return false;
  prev=p
 }
 // Preserve the endpoint object used by the order queue for its next leg.
 leg[leg.length-1]=goal;
 if(d(leg[0],start)<.04)leg.shift();
 if(!leg.length)return false;
 path.splice(0,count,...leg);
 u.wait=0;u.reroutedAt=s.time;u.bypasses=(u.bypasses||0)+1;
 return true
}
