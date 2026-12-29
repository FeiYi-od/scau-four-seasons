import {limits} from './breakthrough.js';
import {openObjective} from './openField.js';
import {terrainView} from './matchTerrain.js';
import {postRoom} from './footTraffic.js';
import {delegated,distance} from './sectorCommand.js';

// The frontage remains fixed. This is the number of its positions worth
// filling right now, using the public bar and our own observation only.
export const fieldOrder=(s,u,a,z)=>a?.autoSector===true&&openObjective(s,z)&&delegated(s,u);
export function fieldDemand(s,t,z){
 const plans=(s.battle.fieldPlans??=[[],[]])[t],old=plans[z.i],now=s.time;
 if(old&&now>=old.at&&now<old.at+3)return old.count;
 const bar=(z.bar||0)*(t?-1:1);
 let seen=0,holding=0;
 for(const v of s.u){
  if(v.t!==t){
   if(s.sight?.[t]?.[v.i]===1&&!v.dead&&!v.out&&distance(v,z)<s.rules.radius+12)seen++;
   continue
  }
  if(!v.dead&&!v.out&&!v.infil&&v.claimZone===z.i&&v.occupying)
   holding+=v.k===2?v.occupying/Math.max(1,v.cap??1):1
 }
 const falling=old&&bar<old.bar-.055;
 const gaining=old&&bar>old.bar+.04&&holding>=.45;
 const ahead=z.team===t&&bar>.82||gaining;
 let count=z.contest||falling||seen&&!ahead?3:!seen&&ahead?1:2;
 // A brief sight interruption must not send the same group back and forth.
 let until=old?.until??0;
 if(count>1&&count>=(old?.count??1))until=now+12;
 else if(old&&count<old.count&&now<until)count=old.count;
 plans[z.i]={at:now,bar,count,until};
 return count
}

// A team can plan around its own completed structures and public props.
// Unknown opponent construction is never a candidate or a change signal.
export function fieldCover(s,t,z){
 const list=[],props=s.terrainChanges?terrainView(s,t):s.obstacles;
 for(const a of [s.sites,props])for(const b of a||[]){
  if(b.team!==t&&b.team!==-1)continue;
  if(b.built&&b.hp>0&&distance(b,z)<200)list.push(b)
 }
 return {list,key:list.map(b=>b.damaged?b.id+'d':b.id).join(',')}
}

const edges=new WeakMap();
function perimeter(P,s,t,z){
 let set=edges.get(z);
 if(!set||set.P!==P||set.epoch!==s.terrainEpoch){
  set={P,epoch:s.terrainEpoch};edges.set(z,set)
 }
 if(set[t])return set[t];
 const list=set[t]=[];
 // Sample each side once per terrain revision. The pedestrian layer and a
 // solid, near-vertical surface must agree. A road boundary alone is no wall.
 for(let i=0;i<25;i++){
  const a=(i-12)*.13,dx=Math.cos(a)*(t?1:-1),dy=Math.sin(a);
  for(const [start,end] of [[36,170],[165,42]]){
   const x=z.x+dx*start,y=z.z+dy*start,X=z.x+dx*end,Y=z.z+dy*end;
   if(!P.clear(x,y,.4))continue;
   const hit=P.hit(x,P.height(x,y)+1.1,y,X,P.height(X,Y)+1.1,Y);
   if(!hit?.solid||hit.fort!=null||Math.abs(hit.ny)>.65)continue;
   const px=Math.round(hit.x+4*hit.nx),py=Math.round(hit.z+4*hit.nz);
   if(!Number.isFinite(px+py)||!P.clear(px,py,.4))continue;
   if(list.some(([a,b])=>(a-px)**2+(b-py)**2<36))continue;
   list.push([px,py])
  }
 }
 return list
}

// Reserve an approach to cover, never a point inside the structure. Inside
// the circle even a covered post must have a clear line to the objective.
export function fieldPost(P,s,u,a,z,r,cover=fieldCover(s,u.t,z)){
 const [left,top,right,bottom]=limits(u.t,s.battle.phase);
 const entry=a.duty==='入点',wing=a.duty==='侧翼',reserve=a.duty==='接替';
 const radius=s.rules.radius,side=u.t?1:-1;
 const preferred=entry?radius-9:wing?72:reserve?139:98;
 const occupied=[];
 for(const v of s.u){
  if(v.t!==u.t||v===u||v.dead||v.out)continue;
  const p=s.tasks[v.i]?.post;
  occupied.push(p?[p.x,p.z]:v.path.at(-1)||[v.x,v.z])
 }
 let best=-Infinity,result=null;
 function consider(x,y,kind,id){
  const dx=x-z.x,dy=y-z.z,d=Math.hypot(dx,dy);
  const screen=kind==='space'?radius+(wing?28:reserve?76:47):radius+9;
  if(entry?d>radius-3||d<radius*.48:d<screen||d>181||dx*side< -18)return;
  if(x<left||x>right||y<top||y>bottom||!P.clear(x,y,r))return;
  let gap=27**2;
  for(const p of occupied)gap=Math.min(gap,(x-p[0])**2+(y-p[1])**2);
  if(gap<(entry?15:kind==='space'?23:17)**2)return;
  const bonus=kind==='cover'?47:kind==='edge'?36:0;
  const score=bonus+Math.sqrt(gap)-.32*Math.abs(d-preferred)
    -.075*Math.hypot(x-u.x,y-u.z)+(wing&&dy*(a.seat%2?1:-1)>0?6:0);
  if(score<=best||P.connected&&!P.connected(u.x,u.z,x,y,r))return;
  if(entry){
   if(P.hit(x,P.height(x,y)+1.7,y,z.x,P.height(z.x,z.z)+1.7,z.z,s.damage))return
  }else if(P.segment&&postRoom(P,x,y)<6)return;
  best=score;result={point:[x,y],kind,id,key:cover.key}
 }
 for(const b of cover.list){
  const dx=b.dx+3,dy=b.dz+3;
  for(const [x,y] of [[side*dx,0],[0,dy],[0,-dy],[-side*dx,0]])
   consider(b.x+x,b.z+y,'cover',b.id)
 }
 if(!entry)for(const [x,y] of perimeter(P,s,u.t,z))consider(x,y,'edge');
 const seed=u.i*1.71+(a.alternate||0)*.83+(a.retries||0)*.64;
 for(let i=0;i<22;i++){
  const angle=Math.sin(seed+i*2.4)*1.49;
  const d=preferred+Math.cos(seed+i*1.4)*(entry?4:reserve?48:wing?15:27);
  consider(Math.round(z.x+side*Math.cos(angle)*d),Math.round(z.z+Math.sin(angle)*d),'space')
 }
 return result
}
export function noteFieldPost(a,p){
 a.openPost=p.kind;a.fieldKey=p.key;a.fieldSite=p.id;
 if(p.kind==='cover')a.reason='靠近掩体';
 else if(p.kind==='edge')a.reason='沿建筑分散';
 else if(a.duty==='入点')a.reason='分散入点';
 else if(a.reason==='靠近掩体'||a.reason==='沿建筑分散')a.reason='外围分散'
}
