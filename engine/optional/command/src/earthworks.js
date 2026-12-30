import {splashScale} from './terrainStock.js';
import {sceneryDamage} from './matchTerrain.js';
import {hasRole} from './specialty.js';
// Match-local, axis-aligned game obstacles. The placement preview, route
// budget, surface intersections and meshes all use the same footprint.
import {PROJECTS,buildTime,maxWorks} from './fieldworks.js';
const clamp=(a,l,h)=>Math.max(l,Math.min(h,a));
export const gap=(b,x,z)=>Math.hypot(Math.max(0,Math.abs(b.x-x)-b.dx),Math.max(0,Math.abs(b.z-z)-b.dz));
export function shape(kind,x,z,turn=0){
 const [w,d,h]=PROJECTS[kind]?.size||(kind==='aid'?[2,2,2.55]:[3,.75,2.12]);
 return {kind,x:Math.round(x*2)/2,z:Math.round(z*2)/2,turn:turn===1?1:0,
  dx:turn===1?d:w,dz:turn===1?w:d,h}
}
export function inspect(P,s,b,skip=0){
 const {x,z,dx,dz}=b;
 if(!Number.isFinite(x+z)||Math.abs(x)>1595||z< -1147||z>827)return '超出校区';
 if(s.sites?.some(a=>a.id!==skip&&Math.abs(a.x-x)<dx+a.dx+.7&&Math.abs(a.z-z)<dz+a.dz+.7))return '与其他工事重叠';
 if(s.obstacles?.some(a=>Math.abs(a.x-x)<dx+a.dx+.7&&Math.abs(a.z-z)<dz+a.dz+.7))return '与场景障碍重叠';
 if(s.zones.some(a=>Math.hypot(a.x-x,a.z-z)<5))return '请避开信标中心';
 const y=P.height(x,z);b.y=y;
 for(let a=-dx;a<=dx+.01;a+=.5){
  for(let c=-dz;c<=dz+.01;c+=.5){
   if(!P.clear(x+a,z+c,.44))return '地表不可通行';
   if(Math.abs(P.height(x+a,z+c)-y)>.4)return '高差过大'
  }
  if(b.h>3&&P.hit(x+a,y+.5,z,x+a,y+b.h,z,s.damage))return '上方空间不足';
  if(P.hit(x+a,y+.6,z-dz,x+a,y+.6,z+dz,s.damage)||P.hit(x+a,y+2,z-dz,x+a,y+2,z+dz,s.damage))return '建筑或障碍遮挡';
 }
 for(const u of s.u)if(!u.dead&&!u.out&&!u.hidden&&gap(b,u.x,u.z)<(u.k===2?.65:3.8))return '施工区有单位';
 return ''
}
// Slab clipping returns the first point and face normal, or null.
export function clip(b,x,y,z,X,Y,Z,pad=0){
 let lo=0,hi=1,nx=0,ny=0,nz=0;
 const vx=X-x,vy=Y-y,vz=Z-z;
 if(Math.min(x,X)>b.x+b.dx+pad||Math.max(x,X)<b.x-b.dx-pad||Math.min(z,Z)>b.z+b.dz+pad||Math.max(z,Z)<b.z-b.dz-pad)return null;
 for(const [p,v,a,d,i] of [[x,vx,b.x-b.dx-pad,b.x+b.dx+pad,0],[z,vz,b.z-b.dz-pad,b.z+b.dz+pad,2],[y,vy,b.y-.42,b.y+b.h,1]]){
  if(!v){if(p<a||p>d)return null;continue}
  const r=((v>0?a:d)-p)/v;
  if(r>lo){lo=r;const k=-Math.sign(v);nx=i===0?k:0;ny=i===1?k:0;nz=i===2?k:0}
  hi=Math.min(hi,((v>0?d:a)-p)/v);if(lo>hi)return null
 }
 return {x:x+lo*vx,y:y+lo*vy,z:z+lo*vz,nx,ny,nz,solid:true,fort:b.id,q:lo}
}
export function layered(base){
 let current=null,epoch=-1,blocks=[],mask=new Map();
 const near=new Map(),far=new Map(),empty=[];
 const bin=(x,z)=>Math.floor(x/48)+Math.floor(z/48)*256;
 function buildCells(map,r){
  map.clear();
  if(blocks.length<=5)return;
  for(const b of blocks){
   const d=r+Math.max(b.dx,b.dz);
   for(let i=Math.floor((b.x-d)/48);i<=Math.floor((b.x+d)/48);i++)
    for(let j=Math.floor((b.z-d)/48);j<=Math.floor((b.z+d)/48);j++){
     const k=i+j*256;let a=map.get(k);if(!a){a=[];map.set(k,a)}a.push(b)
    }
  }
 }
 function subset(x,z,d){
  if(blocks.length<=5||d>92)return blocks;
  return (d<=12?near:far).get(bin(x,z))||empty
 }
 const P=Object.create(base);
 function use(s){
  if(s===current&&epoch===(s?.terrainEpoch||0))return;
  current=s;epoch=s?.terrainEpoch||0;blocks=(s?.sites||[]).filter(b=>b.built&&b.hp>0);mask=new Map();
  if(s?.obstacles)for(const b of s.obstacles)if(b.hp>0)blocks.push(b);
  buildCells(near,12);buildCells(far,92)
 }
 function occupancy(r){
  if(!blocks.length)return;
  if(mask.has(r))return mask.get(r);
  const m=new Set(),[x0,z0,x1]=base.bounds;
  for(const b of blocks)for(let x=Math.floor(b.x-b.dx-r-1);x<=b.x+b.dx+r+1;x++)
   for(let z=Math.floor(b.z-b.dz-r-1);z<=b.z+b.dz+r+1;z++)
    if(gap(b,x,z)<r+.5)m.add(x-x0+(z-z0)*(x1-x0+1));
  mask.set(r,m);return m
 }
 P.use=use;
 if(base.walkRoom)P.walkRoom=(x,z)=>base.walkRoom(x,z)&&!subset(x,z,2.4).some(b=>gap(b,x,z)<2.4);
 P.clear=(x,z,r=.4)=>base.clear(x,z,r)&&!subset(x,z,r).some(b=>gap(b,x,z)<r);
 P.segment=(x,z,X,Z,r=.4)=>{
  if(!base.segment(x,z,X,Z,r))return false;
  for(const b of subset(x,z,Math.max(Math.abs(X-x),Math.abs(Z-z))+r)){
   if(Math.abs(x-b.x)>b.dx+r+Math.abs(X-x)||Math.abs(z-b.z)>b.dz+r+Math.abs(Z-z))continue;
   if(clip(b,x,b.y,z,X,b.y,Z,r))return false
  }
  return true
 };
 P.route=(x,z,X,Z,r=.4,o)=>{
  if(!blocks.length)return base.route(x,z,X,Z,r,o);
  const fixed=occupancy(r),extra=o?.blocked;
  const blocked=extra?{has:i=>fixed.has(i)||extra.has(i)}:fixed;
  const [x0,z0,x1]=base.bounds;
  const key=(a,b)=>Math.round(a)-x0+(Math.round(b)-z0)*(x1-x0+1);
  // The conservative grid adds half a cell around fieldworks. A surviving
  // member taking over as the squad anchor can be legally standing there.
  // Connect the exact endpoint to a free cell on the same side of the wall.
  // Keep the grid intact, including any caller-provided occupancy mask.
  function access(a,b){
   if(!P.clear(a,b,r)||extra?.has(key(a,b)))return null;
   let step=null,best=Infinity;
   const u=Math.round(a),v=Math.round(b);
   for(let i=u-2;i<=u+2;i++)for(let j=v-2;j<=v+2;j++){
    const d=(i-a)**2+(j-b)**2;
    if(d>=best||blocked.has(key(i,j))||!P.segment(a,b,i,j,r))continue;
    best=d;step=[i,j]
   }
   return step
  }
  const from=fixed.has(key(x,z)),to=fixed.has(key(X,Z));
  if(!from&&!to)return base.route(x,z,X,Z,r,{...o,blocked});
  const A=from?access(x,z):[x,z],B=to?access(X,Z):[X,Z];
  if(!A||!B)return null;
  const path=base.route(...A,...B,r,{...o,blocked});
  if(!path?.length)return null;
  if(from&&(path[0][0]!==A[0]||path[0][1]!==A[1]))path.unshift(A);
  if(to)path.push([X,Z]);
  return path
 };
 if(base.footRoute)P.footRoute=(x,z,X,Z,r,o)=>{
  const path=base.footRoute(x,z,X,Z,r,o);
  if(path&&blocks.length){
   const sx=x,sz=z;
   for(let j=0;j<path.length;j++){
    const [a,c]=path[j];
    if(!P.segment(x,z,a,c,r)){
     // Only an individual rejoining a moving formation may take a prefix.
     // A player order must still reach the requested destination in full.
     if(o?.partial&&j&&(x-sx)**2+(z-sz)**2>16**2)return path.slice(0,j);
     return null
    }
    x=a;z=c
   }
  }
  return path
 };
 P.hit=(x,y,z,X,Y,Z,damage,originSite)=>{
  let h=base.hit(x,y,z,X,Y,Z,damage);
  if(!blocks.length)return h;
  let best=h?(h.x-x)**2+(h.y-y)**2+(h.z-z)**2:Infinity;
  for(const b of subset(x,z,Math.max(Math.abs(X-x),Math.abs(Z-z)))){
   if(originSite===b.id)continue;
   const a=clip(b,x,y,z,X,Y,Z);
   if(a){const d=(a.x-x)**2+(a.y-y)**2+(a.z-z)**2;if(d<best){h=a;best=d}}
  }
  return h
 };
 return P
}
export function visibleSites(s,t){
 return s.sites?.filter(b=>b.team===t||b.seen&(1<<t)).map(b=>{
  if(b.team===t){const {guard,nextFire,...rest}=b;return {...rest,staffed:guard!=null}}
  const {id,team,x,y,z,turn,dx,dz,h,kind,hp,built}=b;return {id,team,x,y,z,turn,dx,dz,h,kind,hp,built}
 })||[]
}
const active=u=>u&&!u.dead&&!u.out&&u.k===2;
const total=(s,t)=>s.sites.filter(b=>b.team===t).length;
function remove(s,b){
 s.sites=s.sites.filter(a=>a!==b);
 for(const z of s.zones)if(z.work?.siteId===b.id)delete z.work;
 if(b.built)s.terrainEpoch++;
}
export function dent(s,id,n,log){
 if(id<0)return sceneryDamage(s,s.obstacles?.find(b=>b.id===id),n);
 const b=s.sites?.find(b=>b.id===id);
 if(!b||!b.built)return;
 b.hp=Math.max(0,b.hp-n);
 if(!b.hp){remove(s,b);log?.(s,PROJECTS[b.kind].name+'已损毁 · 通路重新开放',b.team)}
}
export function blastSites(s,x,z,r,power,log){
 for(const b of s.obstacles||[]){
  const d=gap(b,x,z);if(d<r){
   const loss=1-(1-(splashScale[b.kind]??1))*Math.min(1,d/Math.max(1,r*.33));
   sceneryDamage(s,b,Math.ceil(power*loss*(1-d/r)))
  }
 }
 if(!s.sites?.length)return;
 for(const b of s.sites){
  const d=gap(b,x,z);if(d<r)dent(s,b.id,Math.ceil(power*(1-d/r)),log)
 }
}
const approach=(P,b,u,s)=>{
 const a=[];
 for(let d of [2,3.8,5.5])for(let k=0;k<8;k++){
  const x=b.x+Math.round(Math.cos(k*Math.PI/4)*(b.dx+d)),z=b.z+Math.round(Math.sin(k*Math.PI/4)*(b.dz+d));
  if(gap(b,x,z)<1||!P.clear(x,z,.4)||P.hit(x,P.height(x,z)+1,z,b.x,b.y+1,b.z,s.damage))continue;
  if(P.connected&&!P.connected(u.x,u.z,x,z,.4))continue;
  a.push({x,z,cost:Math.hypot(u.x-x,u.z-z)+d})
 }
 return a.sort((a,b)=>a.cost-b.cost)[0]
};
function near(P,s,b,u){
 return active(u)&&u.t===b.team&&gap(b,u.x,u.z)<6.6&&gap(b,u.x,u.z)>.64&&
 !P.hit(u.x,P.height(u.x,u.z)+1,u.z,b.x,b.y+1,b.z,s.damage)
}
export function buildOrder(P,s,t,o,base,cancel,log){
 if(!s.sites||!s.engineers)return 0;
 const e=s.engineers[t];
 if(o.kind==='remove'){
  const b=s.sites.find(a=>a.id===o.zone&&a.team===t);if(!b)return 0;
  if(!b.built)e.supply=Math.min(120,e.supply+Math.floor(PROJECTS[b.kind].cost*.5));
  const u=s.u[b.worker];if(u&&u.jobSite===b.id){base(s,t,{mode:'hold',ids:[u.i]});delete u.jobSite}
  remove(s,b);P.use(s);log(s,b.built?'工事拆除':'撤销工程 · 已退回一半物资',t);return 1
 }
 const rescue=o.kind==='resume'?s.sites.find(a=>a.team===t&&a.id===o.zone&&!a.built):null;
 if(!rescue&&(!Object.hasOwn(PROJECTS,o.kind)||!Number.isFinite(o.x)||!Number.isFinite(o.z)))return 0;
 const b=rescue||shape(o.kind,o.x,o.z,o.action==='turn'?1:0),a=PROJECTS[b.kind];
 if(!rescue&&(e.supply<a.cost||total(s,t)>=maxWorks(s.rules)||inspect(P,s,b)))return 0;
 const list=s.u.filter(u=>active(u)&&u.t===t&&!u.jobSite&&!u.infil&&!s.plans[u.i]&&(!o.assigned||o.ids?.includes(u.i)));
 // The protocol requires at least one seat-owned ID. The fallback ID is
 // not an order to send squad one across the whole map.
 const score=u=>gap(b,u.x,u.z)+(u.engage>=0?95:0)+(u.manualOrder?24:0)-(hasRole(u,s.rules,2)?16:0);
 list.sort((u,v)=>(o.autoPick?0:Number(o.ids.includes(v.i))-Number(o.ids.includes(u.i)))||score(u)-score(v)||u.i-v.i);
 b.team=t;
 for(const u of list){
  const at=near(P,s,b,u),dest=at?null:approach(P,b,u,s);
  if(!at&&!dest)continue;
  if(!base(s,t,{mode:at?'hold':'move',ids:[u.i],...dest}))continue;
  if(!rescue){
   e.supply-=a.cost;
   Object.assign(b,{id:++s.siteSequence,seen:1<<t,built:false,hp:a.hp,progress:0,paused:true});
   s.sites.push(b)
  }
  const last=s.u[b.worker];if(last?.jobSite===b.id)delete last.jobSite;
  delete u.changeLine;if(s.battle&&!o.assigned)u.manualOrder=true;
  s.tasks[u.i]=null;u.jobSite=b.id;u.stance='assault';u.safe=false;
  if(rescue&&!o.assigned){delete b.automaticZone;delete b.observedWork;delete b.advancedAt}
  b.worker=u.i;b.state=at?'施工':'赶赴现场';b.paused=!at;
  log(s,'第 '+(u.slot+1)+' 队受领'+a.name+'工程',t);return 1
 }
 return 0
}
export function buildTick(P,s,dt,base,log){
 if(!s.sites)return;
 // Objective shortcuts and the AI reserve real terrain just like free sites.
 for(const z of s.zones){
  const w=z.work;if(!w||w.siteId)continue;
  search:for(const r of [11,16,21,25])for(let k=0;k<12;k++){
   const b=shape(w.kind,z.x+r*Math.cos(k*.524),z.z+r*Math.sin(k*.524),k%2);
   if(inspect(P,s,b))continue;
   w.siteId=++s.siteSequence;
   s.sites.push({...b,id:w.siteId,anchor:z.i,team:w.team,hp:w.hp,built:false,progress:0,seen:3});break search
  }
  if(!w.siteId){const e=s.engineers[w.team];e.supply=Math.min(120,e.supply+PROJECTS[w.kind].cost);delete z.work}
 }
 for(const b of s.sites){
  const a=PROJECTS[b.kind],seconds=buildTime(b.kind,s.rules);
  if(!(b.seen&(1<<(1-b.team)))&&s.u.some(u=>u.t!==b.team&&!u.dead&&Math.hypot(u.x-b.x,u.z-b.z)<u.vision&&
    !P.hit(u.x,P.height(u.x,u.z)+1.6,u.z,b.x,b.y+b.h+.2,b.z,s.damage)))b.seen=3;
  const shortcut=b.anchor!=null;
  if(shortcut){
   const w=s.zones[b.anchor].work;
   if(w?.siteId!==b.id){remove(s,b);continue}
   w.hp=b.hp;b.paused=w.paused;b.progress=w.progress;b.state=w.paused?'暂停':'施工'
  }
  if(b.built){
   if(!shortcut&&b.kind==='aid')for(const u of s.u)if(active(u)&&u.t===b.team&&gap(b,u.x,u.z)<13){
    u.sup=Math.max(0,(u.sup||0)-dt*12);if(u.engage<0)u.hp=Math.min(u.maxHp*u.people/u.cap,u.hp+dt*2)
   }
   continue
  }
  if(!shortcut){
   const u=s.u[b.worker];
   b.paused=true;
   if(!active(u)||u.jobSite!==b.id||u.routeFailed){if(u?.jobSite===b.id)delete u.jobSite;b.state='需接替';continue}
   if(!near(P,s,b,u)){b.state=u.path.length||u.pending?'赶赴现场':'需接替';if(b.state==='需接替')delete u.jobSite;continue}
   if(u.pending||u.path.length){base(s,u.t,{mode:'hold',ids:[u.i]});u.jobSite=b.id}
   if(u.engage>=0){b.state='交战暂停';continue}
   const hands=s.battle?u.builders?.filter(m=>m.hp&&m.work&&gap(b,m.x,m.z)<=3.1&&!P.hit(m.x,P.height(m.x,m.z)+1,m.z,b.x,b.y+1,b.z,s.damage)).length||0:3;
   if(!hands){b.state='施工员就位中';continue}
   b.state='施工';b.paused=false;b.progress=Math.min(seconds,Math.round((b.progress+dt*(hasRole(u,s.rules,2)?1.5:1)*(.4+hands*.2))*1000)/1000)
  }
  if(b.progress<seconds)continue;
  if(s.u.some(u=>!u.dead&&!u.out&&(gap(b,u.x,u.z)<(u.k===2?.6:3.8)||u.men?.some(m=>m.hp&&gap(b,m.x,m.z)<.35)))){
   b.paused=true;b.state='等待净空';if(shortcut)s.zones[b.anchor].work.built=false;continue
  }
  b.state='完工';b.built=true;b.paused=false;s.terrainEpoch++;
  if(shortcut)s.zones[b.anchor].work.built=true;
  else{delete s.u[b.worker].jobSite;log(s,a.name+'完工 · 已加入碰撞',b.team)}
  P.use(s)
 }
 P.use(s)
}
