import {breakthroughScenery,conquestScenery} from './terrainSurvey.js';
import {obstacle,portable,partHeight} from './terrainStock.js';
// Match-only scenery never edits the host's campus.
export function initTerrain(s,P){
 if(s.rules.field!=='campus'||!P?.clear||!P.height||!P.segment)return;
 const data=s.battle?breakthroughScenery:conquestScenery;
 s.terrainEpoch??=0;s.obstacles=[];
 for(let k=0;k<data.length;k++){
  const [zone,kind,x,z,turn,road]=data[k];
  const b=obstacle(P,kind,x,z,turn,-k-1,zone,!!road);
  if(!P.clear(x,z,.72)||s.u.some(v=>Math.abs(v.x-x)<b.dx+6&&Math.abs(v.z-z)<b.dz+6))continue;
  s.obstacles.push(b)
 }
}
// A distant prop's HP must not disclose events through the fog.
export function sceneryDamage(s,b,n){
 if(!b||!(n>0))return;
 const marks=s.terrainChanges??={};
 const m=marks[b.id]??={x:b.x,z:b.z,h:b.h,known:[{...b},{...b}],pending:0};
 b.hp=Math.max(0,b.hp-n);m.pending=3;
 if(!b.hp){
  s.obstacles=s.obstacles.filter(v=>v!==b);
  s.terrainEpoch=(s.terrainEpoch||0)+1
 }else if(!b.damaged&&partHeight[b.kind]&&b.hp<=portable[b.kind].hp*.55){
  b.h=m.h=partHeight[b.kind];b.damaged=true;
  s.terrainEpoch=(s.terrainEpoch||0)+1
 }
 s.observeAt=s.time
}
export function observeTerrain(s,P,log){
 if(!s.terrainChanges||s.observeAt>s.time)return;
 s.observeAt=s.time+.5;
 for(const [id,m] of Object.entries(s.terrainChanges)){
  for(const u of s.u){
   if(!(m.pending&(1<<u.t))||u.dead||u.out)continue;
   const d=(u.x-m.x)**2+(u.z-m.z)**2;
   if(d>(u.vision||65)**2)continue;
   if(d>14**2&&P.hit(u.x,P.height(u.x,u.z)+1.65,u.z,m.x,P.height(m.x,m.z)+m.h+.1,m.z,s.damage,+id))continue;
   const b=s.obstacles.find(p=>p.id===+id);
   if(!b&&m.known[u.t])log?.(s,portable[m.known[u.t].kind].name+'已损毁',u.t);
   m.known[u.t]=b?{...b}:null;
   m.pending&=~(1<<u.t);
   if(!m.pending)break
  }
  if(!m.pending)delete s.terrainChanges[id]
 }
 if(!Object.keys(s.terrainChanges).length)delete s.terrainChanges
}
export function terrainView(s,t){
 if(!s.obstacles)return;
 const v=s.obstacles.map(b=>({...b}));
 if(!s.terrainChanges||s.win>=0)return v;
 for(const m of Object.values(s.terrainChanges)){
  if(!(m.pending&(1<<t)))continue;
  const old=m.known[t];if(!old)continue;
  const k=v.findIndex(b=>b.id===old.id);
  if(k>=0)v[k]={...old};else v.push({...old})
 }
 return v.sort((a,b)=>b.id-a.id)
}
