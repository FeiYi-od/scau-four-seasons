// Short-lived paths are private to each actor. They never replace the squad
// order or the endpoint object used by the command queue.
const sq=(x,z)=>x*x+z*z;
const sees=(P,m,x,z)=>P.segment(m.x,m.z,x,z,.32);
const distance=(m,p)=>sq(m.x-p[0],m.z-p[1]);

function follow(m,x,z){
 m.track=false;m.rejoining=true;
 m.tx=x;m.tz=z;m.post=null;m.requestAt=0;
 return true
}

function nextBend(P,m,path,now){
 // Take a visible shortcut, but never step through the inside of a bend.
 // Near the last centimetres, shorten the stopping radius instead of throwing
 // away the only point from which the next segment can be seen.
 for(let j=Math.min(path.length-1,5);j>=0;j--){
  const p=path[j];
  if(!sees(P,m,p[0],p[1]))continue;
  const d=distance(m,p);
  if(j)path.splice(0,j);
  if(m.bend?.[0]!==p[0]||m.bend?.[1]!==p[1]||d<m.bendD-.025){
   m.bend=p;m.bendD=d;m.bendAt=now
  }
  if(now-m.bendAt>5||d<.025**2)return false;
  m.returnPath=path;
  return follow(m,p[0],p[1])
 }
 return false
}

// A squadmate rounding the same corner can share the rest of a route.
// Copy only the remaining list. Coordinate pairs are never modified.
function joinPath(P,u,m,now){
 for(const q of u.men){
  const a=q.returnPath;
  if(!q.hp||q===m||!a?.length||!q.rejoining||sq(m.x-q.x,m.z-q.z)>14**2||
     distance(u,a.at(-1))>25**2||now-q.bendAt>3)continue;
  for(let j=Math.min(a.length-1,3);j>=0;j--){
   const p=a[j];
   if(distance(m,p)<.5**2||!sees(P,m,p[0],p[1]))continue;
   return nextBend(P,m,a.slice(j),now)
  }
 }
 return false
}

function visibleTrail(P,u,m,now){
 const trail=u.trail;
 for(let i=trail.length-1;i>=0;i-=i>trail.length-12?1:3){
  const p=trail[i];
  if(!sees(P,m,p.x,p.z))continue;
  const d=sq(m.x-p.x,m.z-p.z);
  if(d<.36**2||sq(p.x-u.x,p.z-u.z)>sq(m.x-u.x,m.z-u.z)+36)return false;
  if(p.x!==m.trailX||p.z!==m.trailZ||d<m.trailD-.12){
   m.trailX=p.x;m.trailZ=p.z;m.trailD=d;m.trailAt=now
  }
  if(now-m.trailAt>4)return false;
  return follow(m,p.x,p.z)
 }
 return false
}

export function rejoin(P,u,m,now,budget){
 const d=sq(u.x-m.x,u.z-m.z);
 if(d<14**2&&!m.returnPath&&!(u.path.length&&m.stuck>2.6))return false;
 if(sees(P,m,u.x,u.z)){
  m.returnPath=null;m.bend=null;m.requestAt=0;
  if(d>20**2)return follow(m,u.x,u.z);
  return false
 }
 if(m.returnPath?.length&&nextBend(P,m,m.returnPath,now))return true;
 m.returnPath=null;m.bend=null;
 if(visibleTrail(P,u,m,now)||joinPath(P,u,m,now))return true;
 // Keep the oldest request, independent of squad iteration order. Defer the
 // search until after steering, using that actor's actual final position.
 if(!P.route)return false;
 m.requestAt ||= now;
 if(now>=(m.searchAfter||0)&&(!budget.route||m.requestAt<budget.route.m.requestAt)){
  budget.route={u,m}
 }
 m.tx=m.x;m.tz=m.z;m.post=null;m.rejoining=true;m.track=false;
 return true
}

// A body can stand 32 cm away from a wall. A routed column needs more
// space and the centre of its first grid cell may lie in a fortification.
// Walk to a checked, connected departure point on the same side first.
export function departEdge(P,m,x,z){
 if(!P.clear||P.clear(m.x,m.z,.4)&&P.clear(Math.round(m.x),Math.round(m.z),.4))return;
 const direct=Math.atan2(z-m.z,x-m.x);
 let point=null,best=-Infinity;
 for(const r of [2.4,1.25,3.8])for(let j=0;j<12;j++){
  const a=direct+j*Math.PI/6;
  const X=Math.round(m.x+Math.cos(a)*r),Z=Math.round(m.z+Math.sin(a)*r);
  if(!P.clear(X,Z,.4)||!P.segment(m.x,m.z,X,Z,.32))continue;
  const d=sq(X-m.x,Z-m.z);
  if(d<1)continue;
  const score=(P.walkRoom?.(X,Z)?5:0)+Math.cos(a-direct)-.11*d;
  if(score>best){point=[X,Z];best=score}
 }
 return point
}

export function routeOne(P,request,now){
 if(!request)return;
 const {u,m}=request;
 const next=u.path[0];
 const moving=next&&sq(next[0]-u.x,next[1]-u.z)<17**2&&Math.abs(u.v)>.1;
 const x=moving?next[0]:u.x,z=moving?next[1]:u.z;
 m.requestAt=0;m.searchAfter=now+1.45+m.j*.082;
 const d=sq(x-m.x,z-m.z);
 // Long returns can use the pedestrian graph. Alternate on failure so that
 // a missing graph attachment cannot leave a member behind indefinitely.
 const out=departEdge(P,m,x,z);
 const graph=!out&&d>95**2&&P.footRoute&&!m.useGrid;
 const route=out?[out]:graph?P.footRoute(m.x,m.z,x,z,.4,{partial:true}):
  P.route(m.x,m.z,x,z,.4,{localBudget:m.useGrid?6400:2400});
 m.useGrid=!!graph&&!route?.length;
 if(route?.length&&nextBend(P,m,route,now)){
  m.searchAfter=now+.7;
  m.next=Math.min(m.next,now+.08)
 }
}
