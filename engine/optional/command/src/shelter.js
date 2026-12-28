import {fits} from './squadMotion.js';
// Each match rebuilds a local list of claimed places from its surviving members.
// Neither claims nor unobserved members are sent over the wire.
const key=(x,z)=>Math.floor(x/4.65)*4096+Math.floor(z/4.65);
const neighbours=[0,1,-1,4096,4095,4097,-4096,-4095,-4097];
export {key as cell,neighbours};
export function claim(book,m,p){
 const k=key(p.x,p.z);
 const rows=book.get(k)||[];
 rows.push({id:m.id,x:p.x,z:p.z});book.set(k,rows)
}
// Score rest destinations against both occupied places and friendly claims.
// Keep the two distances separate so a person can settle where they stand.
export function postGap(book,bins,m,x,z){
 const id=key(x,z);
 let gap=20;
 for(const offset of neighbours){
  const row=book.get(id+offset);
  if(row)for(const v of row)if(v.id!==m.id){
   gap=Math.min(gap,(v.x-x)**2+(v.z-z)**2);
   if(gap<1.35**2)return gap
  }
  for(let q=bins.get(id+offset);q;q=q.nextInBin)if(q!==m&&q.team===m.team){
   gap=Math.min(gap,(q.x-x)**2+(q.z-z)**2);
   if(gap<1.35**2)return gap
  }
 }
 return gap
}
function free(book,bins,m,x,z){
 const id=key(x,z);
 for(const offset of neighbours){
  const row=book.get(id+offset);
  if(row)for(const v of row)if(v.id!==m.id&&(v.x-x)**2+(v.z-z)**2<4.84)return false;
  for(let q=bins.get(id+offset);q;q=q.nextInBin)if(q!==m&&(q.x-x)**2+(q.z-z)**2<2.56)return false
 }
 return true
}
// Local adjustments must leave the objective occupied. A new squad
// movement order can still cross the boundary normally.
export function heldZone(s,u,m){
 const r=s.rules?.radius;
 if(!r||!s.zones)return;
 const z=s.zones[s.tasks?.[u.i]?.zone];
 if(z&&!z.secured&&(m.x-z.x)**2+(m.z-z.z)**2<=r*r)return z;
 return s.zones.find(p=>!p.secured&&(m.x-p.x)**2+(m.z-p.z)**2<=r*r)
}
export const stays=(s,zone,x,z)=>!zone||(x-zone.x)**2+(z-zone.z)**2<=(s.rules.radius-.65)**2;
const usable=(b,t)=>b.built&&!(b.hp<=0)&&(b.team==null||b.team===-1||b.team===t);
// The public squad marker can be well behind the person in view, or on
// the other side of a corner. Only remember a point the actor actually saw.
// Never track that person's live coordinates while out of sight.
function threat(m,e,now){
 const p=m.sighting;
 return e&&p&&p.i===e.i&&p.life===(e.cycles||0)&&p.until>now?p:e
}
export function notice(P,s,u,m,e,now){
 const q=e.men?.[m.victim];
 if(!q?.hp||m.foe!==e.i||!m.aiming||m.relocating)return;
 const p=m.sighting??={};
 p.i=e.i;p.life=e.cycles||0;p.x=q.x;p.z=q.z;p.until=now+7.3;
 if(m.cover?.arrived){
  const pose=screen(P,s,m.x,m.z,p,u.t,true);
  if(!pose){m.cover=null;m.rest=now;return}
  m.cover.enemy=e.i;m.cover.hidePose=pose
 }
}
function protectedAt(P,s,x,z,e,t,height){
 // Check the first obstruction from the candidate's side. A distant wall
 // behind the same corner must not mask the closer wall.
 const d=Math.hypot(e.x-x,e.z-z)||1,k=Math.min(1,7/d);
 const h=P.height(x,z)+height,ey=P.height(e.x,e.z)+1.33;
 const hit=P.hit(x,h,z,x+(e.x-x)*k,h+(ey-h)*k,z+(e.z-z)*k,s.damage);
 if(!hit?.solid)return false;
 if(hit.fort==null)return true;
 const objects=hit.fort<0?s.obstacles:s.sites;
 return objects?.some(b=>b.id===hit.fort&&usable(b,t))||false
}
// Match the physical torso heights used by projectile checks. A short
// obstacle only helps when there is room for the actor to lie behind it.
function screen(P,s,x,z,e,t,low){
 if(protectedAt(P,s,x,z,e,t,.81))return 1;
 if(low&&protectedAt(P,s,x,z,e,t,.31)&&fits(P,{x,z},e))return 2;
 return 0
}
export function findPlace(P,s,u,m,e,now,ctx){
 e=threat(m,e,now);
 const task=s.tasks?.[u.i],point=task?.autoSector&&task.duty==='入点'&&s.zones?.[task.zone];
 const {bins,claims}=ctx,book=claims[u.t],zone=heldZone(s,u,m);
 let best=null,cost=Infinity;
 // The navmesh suggests a nearby edge. Also sample on the walkable side of
 // hard geometry; a mesh marker by itself does not count as protection.
 function consider(x,z,object=false){
  const d=Math.hypot(x-m.x,z-m.z);
  const forward=object&&point&&(point.x-x)**2+(point.z-z)**2<(point.x-m.x)**2+(point.z-m.z)**2;
  const limit=forward?22:18;
  if(d>(object?18:16)||d>=cost||(u.x-x)**2+(u.z-z)**2>limit**2||d>.1&&!stays(s,zone,x,z)||
    !P.segment(m.x,m.z,x,z,.32)||!free(book,bins,m,x,z))return;
  const hidePose=screen(P,s,x,z,e,u.t,object||d<.1);
  if(!hidePose)return;
  const upper=!P.hit(e.x,P.height(e.x,e.z)+1.3,e.z,x,P.height(x,z)+1.33,z,s.damage);
  const score=d+(upper?0:5);
  if(score>=cost)return;
  cost=score;
  best={x,z,upper,hidePose,limit,low:d<(u.sup>20?6.4:4.5),until:now+d/.68+4.2,
   epoch:s.terrainEpoch,enemy:e.i,arrived:false,lastSeen:now}
 }
 consider(m.x,m.z);
 for(const list of [s.sites,s.obstacles])if(list)for(const b of list){
  if(!usable(b,u.t)||Math.abs(b.x-m.x)>18+b.dx||Math.abs(b.z-m.z)>18+b.dz)continue;
  // Prone space includes the forward end of the body. On a very low
  // wall this needs more setback than a crouching position.
  const gap=b.h<1.04?1.5:.82;
  for(const k of [-.72,0,.72]){
   consider(b.x+Math.sign(b.x-e.x)*(b.dx+gap),b.z+b.dz*k,true);
   consider(b.x+b.dx*k,b.z+Math.sign(b.z-e.z)*(b.dz+gap),true)
  }
 }
 if(!best&&P.footCover){
  const near=P.footCover(m.x,m.z,13,{from:[e.x,e.z],damage:s.damage});
  if(near)consider(near[0],near[1])
 }
 const phase=m.id*2.39996+Math.floor(now/4)*.63;
 for(let i=0;i<21&&cost>1.25;i++){
  const a=phase+i*2.39996,r=1.7+(i%5)*2.65;
  const x=m.x+Math.cos(a)*r,z=m.z+Math.sin(a)*r;
  consider(x,z)
 }
 if(best)claim(book,m,best);
 return best
}
export function maintain(P,s,u,m,e,now){
 const c=m.cover;
 if(!c)return;
 e=threat(m,e,now);
 const d=(c.x-m.x)**2+(c.z-m.z)**2;
 if(!e&&now<c.until&&now<(c.lastSeen||0)+1.6&&c.epoch===s.terrainEpoch)return;
 if(e)c.lastSeen=now;
 const hold=c.arrived&&c.upper&&(!u.path?.length||Math.abs(u.v)<.1);
 if(!e||now>c.until&&!hold||(c.x-u.x)**2+(c.z-u.z)**2>((c.limit||18)+1)**2||
    !P.segment(m.x,m.z,c.x,c.z,.32)||!screen(P,s,c.x,c.z,e,u.t,true)){
  m.cover=null;m.rest=now+1.25+(m.id%5)*.29;return
 }
 c.epoch=s.terrainEpoch;
 if(hold&&now>c.until)c.until=now+5;
 if(c.peek){
  if(c.peek.until>now&&m.shots===c.peek.shots&&P.segment(m.x,m.z,c.peek.x,c.peek.z,.32)){
   const at=(m.x-c.peek.x)**2+(m.z-c.peek.z)**2<.53**2;
   c.peek.ready=at;
   return
  }
  c.peek=null;c.nextCheck=now+3;c.arrived=false;c.until=now+5
 }
 const pose=d<=1.25**2&&screen(P,s,m.x,m.z,e,u.t,true);
 if(d<.85**2&&!c.arrived&&pose){
  c.arrived=true;c.until=now+(c.upper?10:4.2)+(m.id%6)*.26;
  m.settled=(m.settled||0)+1
 }
 if(c.arrived&&!pose){m.cover=null;m.rest=now+.95;return}
 if(c.arrived){
  c.hidePose=pose;
  c.upper=!P.hit(m.x,P.height(m.x,m.z)+1.33,m.z,e.x,P.height(e.x,e.z)+1.3,e.z,s.damage)
 }
 m.look=Math.atan2(e.x-m.x,e.z-m.z);m.lookUntil=now+.7;
}
export function checkEdge(P,s,u,m,e,now,ctx){
 const c=m.cover;
 if(!c?.arrived||!e||c.upper||c.peek||c.nextCheck>now||m.ready>now+1.8||u.sup>=55||ctx.edges<=0)return;
 e=threat(m,e,now);
 c.nextCheck=now+2.5;ctx.edges--;
 const a=Math.atan2(e.x-c.x,e.z-c.z),sn=Math.sin(a),cs=Math.cos(a),zone=heldZone(s,u,m);
 for(const dir of [1,-1]){
  for(const step of [1.05,2.05,3.1]){
   const x=c.x+cs*dir*step,z=c.z-sn*dir*step;
   if(!stays(s,zone,x,z)||!P.segment(m.x,m.z,x,z,.32)||!free(ctx.claims[u.t],ctx.bins,m,x,z))continue;
   if(P.hit(x,P.height(x,z)+1.33,z,e.x,P.height(e.x,e.z)+1.09,e.z,s.damage))continue;
   c.peek={x,z,shots:m.shots,until:now+step/1.35+2.7,ready:false};
   c.arrived=false;c.until=c.peek.until+4;claim(ctx.claims[u.t],m,c.peek);
   return
  }
 }
}
