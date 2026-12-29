import {delegated} from './sectorCommand.js';
// Ephemeral occupancy belongs to a single simulation, and is never sent to
// another team. It is rebuilt from people, even if their squad has moved on.
const maps=new WeakMap();
const key=(x,z)=>Math.round(x/6)*4096+Math.round(z/6);
const offsets=[];
for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++)if(i*i+j*j<=5)offsets.push([i*4096+j,i,j]);
const d2=(x,z)=>x*x+z*z;
const length=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
// A warning can send several files out of the same street at once. Keep
// each actor's escape order and time window, but check where the adjacent
// file is heading before committing to an already occupied exit.
export function escapeLanes(P,s){
 for(const b of s.wg?.barrages||[]){
  if(b.done||b.kind!=='he'||b.at>s.time)continue;
  const nearby=[[],[]],moving=[];
  for(const u of s.u){
   if(u.dead||u.out||u.hidden||!u.men||u.t===b.t||
      d2(u.x-b.x,u.z-b.z)>(b.radius+18+(u.spreadBound||0))**2)continue;
   const auto=s.tasks?.[u.i]?.autoSector&&delegated(s,u);
   for(const m of u.men)if(m.hp&&d2(m.x-b.x,m.z-b.z)<(b.radius+15)**2){
    nearby[u.t].push(m);
    if(auto&&m.warn===b.id&&m.avoid&&!m.avoid.checked&&m.tx===m.avoid.x&&m.tz===m.avoid.z)moving.push([m,u.t])
   }
  }
  for(const [m,t] of moving){
   const aim=m.avoid;aim.checked=true;
   const neighbors=nearby[t].filter(p=>p!==m&&d2(p.x-m.x,p.z-m.z)<13**2&&P.segment(m.x,m.z,p.x,p.z,.32));
   if(neighbors.length<4)continue;
   const crowd=(x,z)=>{
    let cost=0;
    for(const p of neighbors){
     const q=p.avoid||p;
     const d=d2(q.x-x,q.z-z);
     if(d<36)cost+=(1-d/36)**2;
     const near=d2(p.x-x,p.z-z);
     if(near<16)cost+=.45*(1-near/16)**2
    }
    return cost
   };
   const risk=crowd(aim.x,aim.z);if(risk<1.1)continue;
   const start=Math.hypot(m.x-b.x,m.z-b.z),end=Math.hypot(aim.x-b.x,aim.z-b.z);
   const heading=Math.atan2(m.z-b.z,m.x-b.x);
   let best=risk-.5;
   // Deeper inside, preserve the outward progress of the original order.
   const reach=Math.max(start,Math.min(b.radius+1.2,end));
   for(const turn of [0,.45,-.45,.8,-.8,1.1,-1.1,1.34,-1.34]){
    const a=heading+turn,dx=Math.cos(a),dz=Math.sin(a);
    // A closer pocket is also an option if it clears the danger entirely.
    for(let step=6;step>=3;step-=3){
     const x=m.x+step*dx,z=m.z+step*dz,out=Math.hypot(x-b.x,z-b.z);
     if(out<reach-.01||step===3&&out<b.radius+1.2)break;
     if(!P.segment(m.x,m.z,x,z,.32))continue;
     const cost=crowd(x,z)+Math.abs(turn)*.35+Math.max(0,end-out)*.21;
     if(cost<best){best=cost;m.tx=aim.x=x;m.tz=aim.z=z}
    }
   }
  }
 }
}
const spokes=Array.from({length:12},(_,j)=>[10*Math.cos(j*Math.PI/6),10*Math.sin(j*Math.PI/6)]);
// Count usable approaches, including the full segment to each sample.
// One wall beside an open square still leaves room for a squad to spread.
export function postRoom(P,x,z){
 let n=0;
 for(const [dx,dz] of spokes)if(P.segment(x,z,x+dx,z+dz,.4))n++;
 return n
}
function cells(s){
 let f=maps.get(s);
 if(!f)maps.set(s,f={layers:[new Map(),new Map()],due:0});
 if(s.time<f.due)return f.layers;
 f.due=s.time+.48;
 for(const layer of f.layers)layer.clear();
 for(const u of s.u){
  if(u.dead||u.out||!u.men)continue;
  const layer=f.layers[u.t];
  for(const p of u.men)if(p.hp){
   const X=Math.round(p.x/6),Z=Math.round(p.z/6),k=X*4096+Z;
   for(const [off,i,j] of offsets){
    const r=d2(p.x-(X+i)*6,p.z-(Z+j)*6);
    if(r>=12*12)continue;
    let v=layer.get(k+off);
    if(!v)layer.set(k+off,v={n:0,per:new Map()});
    const w=r<64?1:.46;
    v.n+=w;v.per.set(u.i,(v.per.get(u.i)||0)+w)
   }
  }
 }
 return f.layers
}
const load=(map,id,x,z)=>{
 const a=map.get(key(x,z));return a?a.n-(a.per.get(id)||0):0
};
// A leader can be two bends beyond the tail of a file. Use the density
// grid as a broad filter, then count actual people on connected ground.
// A file about to leave must not stop for its own followers.
export function mergeAhead(P,s,u,row){
 if(!s.tasks?.[u.i]?.autoSector||!delegated(s,u)||u.mode!=='push'||u.pending||
    u.engage>=0||u.contact>=0||u.brakeUntil>s.time)return;
 const map=cells(s)[u.t];
 let best=0,site;
 for(const p of row.samples){
  if(!p.d)continue;
  if(p.d>24)break;
  const cell=map.get(key(p.x,p.z));
  if(!cell||cell.n-(cell.per.get(u.i)||0)<8)continue;
  let n=0,motion=0,groups=0,out=0;
  for(const [id] of cell.per){
   const v=s.u[id];
   if(!v||v===u||v.t!==u.t||v.dead||v.out||v.hidden||!v.men)continue;
   const lead=(v.x-u.x)*p.fx+(v.z-u.z)*p.fz;
   if(v.path.length&&v.engage<0){
    const align=Math.sin(v.yaw)*p.fx+Math.cos(v.yaw)*p.fz;
    if(align<-.35||lead<-.7||lead<.7&&u.i<v.i)continue
   }
   let count=0;
   for(const m of v.men)if(m.hp&&d2(m.x-p.x,m.z-p.z)<9**2&&P.segment(p.x,p.z,m.x,m.z,.32)){
    count++;motion+=Math.max(0,(m.vx||0)*p.fx+(m.vz||0)*p.fz);
    if(m.avoid?.until>s.time&&(m.avoid.x-m.x)*p.fx+(m.avoid.z-m.z)*p.fz< -1)out++
   }
   if(count>=2)groups++;
   n+=count
  }
  if(n<9||n<12&&groups<2)continue;
  // A relief column yields to people already running out of the street.
  // A squad evading the same threat must keep its escape path.
  const exiting=out>=2&&!u.men.some(m=>m.hp&&m.avoid?.until>s.time);
  const score=n-p.d*.23+(exiting?7:0);
  if(score>best){site={...p,n,pace:motion/n,exiting};best=score}
 }
 return site
}

// A short lane change can use the free side of the same street without
// sending a squad around the entire block. Keep the actual order endpoint.
export function sideLane(P,nav,s,u,row){
 const p=row.merge;
 if(!p||p.d<11||row.nextSide>s.time||row.link?.single||row.yielding||
    row.shoulder===u.path[0]||u.passUntil>s.time)return false;
 row.nextSide=s.time+3;
 let a=[u.x,u.z],goal,left=p.d+12,skip=0;
 for(const q of u.path){
  const len=length(a,q);
  if(len>left){goal=[a[0]+(q[0]-a[0])*left/len,a[1]+(q[1]-a[1])*left/len];left=0;break}
  goal=a=q;skip++;left-=len;
  if(q===row.end)break
 }
 if(left>6||!goal||d2(goal[0]-p.x,goal[1]-p.z)<6**2)return false;
 const map=cells(s)[u.t],start=[u.x,u.z];
 let turn,score=load(map,u.i,p.x,p.z)-4;
 for(const offset of [6,-6,9,-9,12,-12]){
  const b=[p.x+p.fz*offset,p.z-p.fx*offset];
  const penalty=load(map,u.i,...b)+Math.abs(offset)*.24;
  if(penalty>=score||length(start,b)+length(b,goal)>p.d+20||
    !P.segment(...start,...b,.4)||!P.segment(...b,...goal,.4))continue;
  const approach=load(map,u.i,(b[0]+u.x)*.5,(b[1]+u.z)*.5);
  if(approach>p.n+2)continue;
  turn=b;score=penalty
 }
 if(!turn||!nav.local(s.u))return false;
 u.path.splice(0,skip,turn,goal);
 row.nextSide=s.time+18;row.until=0;
 u.passUntil=s.time+4;u.reroutedAt=s.time;u.wait=u.waitLine=u.queueStart=0;
 u.detours=(u.detours||0)+1;return true
}
export function footCost(s,u,P){
 if(!s.battle||u.k!==2)return null;
 const map=cells(s)[u.t];
 // Prefer approaches with room for more than a single file. A constricted
 // crossing remains usable if it is the only way to the destination.
 return (x,z)=>Math.min(46,Math.max(0,load(map,u.i,x,z)-2)*3.4)+(P?.clear&&!P.clear(x,z,.54)?7:0)
}
// Sample the actual polyline, including turns. Do not route around a queued
// waypoint, or a teammate standing just behind the moving formation.
function ahead(u,map,end){
 let a=[u.x,u.z],d=0,peak=7,site=null;
 for(const b of u.path){
  const step=length(a,b);
  for(let j=0;j<step;j+=4){
   const s=d+j;if(s<12)continue;if(s>75)return site;
   const x=a[0]+(b[0]-a[0])*j/step,z=a[1]+(b[1]-a[1])*j/step;
   if(d2(x-u.x,z-u.z)<12**2||d2(x-end[0],z-end[1])<12**2)continue;
   const n=load(map,u.i,x,z);
   const score=n-s*.035;
   if(score>peak){site={x,z,n,s};peak=score}
  }
  if(b===end)break;
  a=b;d+=step
 }
 return site
}
export function divert(P,nav,s,u,lane){
 // Do not redirect a file already inside the link or a group pulling off
 // to let another out. A tail approaching a backed-up entrance can detour.
 if(u.flowing&&(!lane?.link||lane.path!==u.path||lane.link.entry<12||lane.yielding||
    lane.shoulder===u.path[0]||!lane.ahead||lane.cap>.85))return;
 if(!s.battle||!u.men||!u.path.length||u.pending||u.infil||u.jobSite||
    u.mode!=='push'||u.engage>=0||u.contact>=0||u.brakeUntil>s.time||
    u.scanTraffic>s.time||!P.route||!P.bounds)return;
 u.scanTraffic=s.time+.9+u.i%5*.07;
 const end=nav.active(u)?.end||u.path.at(-1),map=cells(s)[u.t];
 const site=ahead(u,map,end);if(!site)return;
 if(u.nextArc>s.time||u.arcTarget===end&&u.arcCount>=2)return;
 u.nextArc=s.time+5+u.i%7*.46;
 let a=[u.x,u.z],goal=null,len=0,count=0;
 for(const p of u.path){
  len+=length(p,a);goal=a=p;count++;
  if(p===end||len>=site.s+76)break
 }
 const start=[u.x,u.z],r=Math.min(14,Math.hypot(site.x-u.x,site.z-u.z)-3,length([site.x,site.z],goal)-3);
 if(r<6||!nav.local(s.u))return;
 const heat=(x,z)=>Math.min(60,Math.max(0,load(map,u.i,x,z)-2)*2.7+
   Math.max(0,1-d2(x-site.x,z-site.z)/((r+10)**2))*90);
 // A long arc may need to go around a whole building. Use the pedestrian
 // network first, then the clearance grid if its shortcut still crosses the jam.
 const check=path=>{
  if(!path?.length||length(path.at(-1),goal)>.01)return false;
  let last=start,total=0;
  for(const p of path){
   const n=length(last,p);total+=n;
   if(total>len+Math.min(134,44+site.n*4)||!P.segment(...last,...p,.4))return false;
   const f=n?Math.max(0,Math.min(1,((site.x-last[0])*(p[0]-last[0])+(site.z-last[1])*(p[1]-last[1]))/(n*n))):0;
   if(d2(last[0]+(p[0]-last[0])*f-site.x,last[1]+(p[1]-last[1])*f-site.z)<r*r)return false;
   last=p
  }
  return true
 };
 let route=P.footRoute?.(...start,...goal,.4,{heat});
 if(!check(route)){
  if(P.footRoute&&!nav.local(s.u))return;
  const [x0,z0,x1]=P.bounds,W=x1-x0+1;
  const blocked={has:k=>d2(k%W+x0-site.x,(k/W|0)+z0-site.z)<(r+.72)**2};
  route=P.route(...start,...goal,.4,{heat,blocked,localBudget:6000});
  if(!check(route))return
 }
 route[route.length-1]=goal;
 u.arcCount=u.arcTarget===end?(u.arcCount||0)+1:1;u.arcTarget=end;
 u.path.splice(0,count,...route);u.nextArc=s.time+28;
 u.wait=0;u.waitLine=u.queueStart=0;u.passUntil=s.time+5;
 u.reroutedAt=s.time;if(u.flowing){u.flowing=false;lane.until=0}u.detours=(u.detours||0)+1
}
