import {terrain} from './terrainRevision.js';
const bytes=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0)).buffer;
let roots,buckets,patch;
const cell=(x,z)=>Math.floor(x/12)*4096+Math.floor(z/12);
export function armourGrid(data){
 if(!terrain.lanes||data.version!==2||data.nt!==terrain.triangles||data.bounds.join(',')!==terrain.bounds.join(','))return data.track;
 const track=data.track.slice();patch??=new Uint32Array(bytes(terrain.lanes));
 for(let i=0;i<patch.length;i+=2)track[patch[i]]=patch[i+1];
 return track
}
export function treeSurvey(){
 if(!roots){
  roots=new Int16Array(bytes(terrain.timber||""));buckets=new Map();
  for(let k=0;k<roots.length;k+=5){
   const id=cell(roots[k]*.1,roots[k+1]*.1);
   if(!buckets.has(id))buckets.set(id,[]);
   buckets.get(id).push(k)
  }
 }
 return roots
}
const index=new WeakMap();
export function strikeTrees(P,s,u,m,oldX,oldZ){
 if(!P.armour||!(u.k===1||u.k===3)||u.dead||s.rules.field!=='campus'||(u.x-oldX)**2+(u.z-oldZ)**2<.000001)return;
 const a=treeSurvey(),key=cell(u.x,u.z),sn=Math.sin(u.yaw),cs=Math.cos(u.yaw);
 const events=s.felled??=[];
 let ids=index.get(s);if(!ids){ids=new Set(events.map(e=>e.id));index.set(s,ids)}
 for(const dx of [-4096,0,4096])for(let j=-1;j<=1;j++){
  const list=buckets.get(key+dx+j);if(!list)continue;
  for(const k of list){
   const x=a[k]/10,z=a[k+1]/10,X=x-u.x,Z=z-u.z;
   if(Math.abs(X)>5||Math.abs(Z)>5||ids.has(k))continue;
   const radius=Math.min(.32,Math.max(.067,a[k+3]*.00045));
   if(Math.abs(X*cs-Z*sn)>m.r+radius||Math.abs(X*sn+Z*cs)>m.length*.49+radius)continue;
   const diff=a[k+2]*.01-P.height(u.x,u.z);
   if(diff>1.74||diff+a[k+4]*.0069<.24)continue;
   ids.add(k);events.push({id:k,x,z,angle:Math.atan2(u.x-oldX,u.z-oldZ),at:s.time,seen:s.sight?.[1-u.t]?.[u.i]?3:1<<u.t});
   u.v*=.76
  }
 }
}
export function revealTrees(s){
 if(!s.felled?.length||s.treeCheck>s.time)return;
 s.treeCheck=s.time+1;
 for(const p of s.felled)if(p.seen!==3&&s.u.some(u=>!u.dead&&!(p.seen&(1<<u.t))&&(u.x-p.x)**2+(u.z-p.z)**2<26**2))p.seen=3
}
