import {assetURL,hasAsset} from './assets.js';
// The grid fallback and BVH worker sample the same angles and heights. Both
// only provide a background tint. Enemy contacts always come from perspective().
const directions=Array.from({length:80},(_,j)=>[Math.cos(j*Math.PI/40),Math.sin(j*Math.PI/40)]);
export function traceFans(P,points,cuts,count){
 const coords=new Float32Array(points.length*count*2);
 let k=0;
 for(const {x,z,eye,radius} of points){
  const y=P.height(x,z)+eye;
  for(let j=0;j<count;j++){
   const dir=directions[j*(80/count)];
   const tx=x+dir[0]*radius,tz=z+dir[1]*radius;
   const q=P.hit(x,y,z,tx,P.height(tx,tz)+1.55,tz,cuts);
   coords[k++]=q?q.x:tx;coords[k++]=q?q.z:tz
  }
 }
 return coords
}

export function createFog(P,eq,bytes,{query=globalThis.location?.search||'',WorkerCtor=hasAsset('fog.worker.js')?globalThis.Worker:null}={}){
 const params=new URLSearchParams(query);
 const stats={mode:'grid',buildMs:0,queryMs:0,roundTripMs:0,rays:0,batches:0,
  discarded:0,cache:0,worker:false,reason:'',lastRays:0,pending:false};
 const fans=new Map();
 let context='',generation=0,epoch=-1,id=0,job=null,worker=null,timer,latest,head=0;
 function reset(){
  generation++;context='';epoch=-1;fans.clear();latest=null;stats.cache=0;head=0
 }
 function fallback(reason){
  clearTimeout(timer);
  worker?.terminate();worker=null;job=null;stats.worker=false;stats.pending=false;
  stats.mode='fallback';stats.reason=reason;
 }
 function timeout(ms){clearTimeout(timer);timer=setTimeout(()=>fallback('timeout'),ms)}
 function commit(req,coords,duration){
  if(req.generation!==generation||!latest){stats.discarded++;return}
  const {count,points}=req;
  if(!(coords instanceof Float32Array)||coords.length!==points.length*count*2){fallback('invalid fan data');return}
  for(let k=0;k<points.length;k++){
   const p=points[k],u=latest.u[p.i];
   if(!u||u.hidden||u.dead||u.out||u.t!==req.team||Math.hypot(p.x-u.x,p.z-u.z)>8)continue;
   fans.set(p.i,{...p,fan:coords.subarray(k*count*2,(k+1)*count*2)})
  }
  stats.cache=fans.size;
  stats.queryMs=duration;stats.roundTripMs=performance.now()-req.sent;
  stats.batches++;stats.lastRays=points.length*count;stats.rays+=stats.lastRays
 }
 if(params.get('bvh')==='0'||params.get('worker')==='0'){
  stats.reason='disabled'
 }else if(typeof WorkerCtor!=='function'||!(bytes instanceof Uint8Array)){
  fallback('unavailable')
 }else try{
  worker=new WorkerCtor(assetURL('fog.worker.js'),{name:'wushan-visibility'});
  stats.mode='building';stats.worker=true;
  worker.onerror=e=>{e.preventDefault?.();fallback(e.message||'worker error')};
  worker.onmessageerror=()=>fallback('message error');
  worker.onmessage=({data})=>{
   if(!worker)return;
   if(data?.type==='ready'){
    clearTimeout(timer);stats.mode='bvh';stats.buildMs=data.buildMs;return
   }
   if(data?.type==='error'){fallback(data.message);return}
   if(data?.type!=='fans'||!job||data.id!==job.id){stats.discarded++;return}
   clearTimeout(timer);
   const finished=job;job=null;stats.pending=false;
   commit(finished,data.coords,data.queryMs)
  };
  // Never detach the simulation's bytes.
  const copy=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength);
  timeout(15000);worker.postMessage({type:'init',bytes:copy},[copy])
 }catch(err){fallback(err.message||'worker blocked')}
 function update(g,party){
  const {s,team}=g,count=g.quality==='low'?40:80;
  // Only fully broken, visible patches can change the silhouette. Include
  // positions as well as IDs since the next match may reuse those IDs.
  const cuts=(s.damage||[]).filter(d=>!d.hp).map(({x,y,z,r})=>({x,y,z,r,hp:0}));
  const token=[team,g.room?.code||'',s.u.length,g.group||0,count,
   ...cuts.map(d=>[d.x,d.y,d.z,d.r].join(','))].join('/');
  if(token!==context||s.time<epoch){reset();context=token}
  epoch=s.time;latest=s;
  for(const [i,old] of fans){
   const u=s.u[i];
   if(!u||u.t!==team||u.hidden||u.dead||u.out||Math.hypot(old.x-u.x,old.z-u.z)>8||
      old.radius!==(u.vision||eq[u.k].vision||80))fans.delete(i)
  }
  stats.cache=fans.size;
  if(stats.mode==='building'||job||!party.length)return fans;
  const points=[],limit=worker?party.length:party.length>6?3:1;
  for(let j=0;j<party.length&&points.length<limit;j++){
   const u=party[(head+j)%party.length],old=fans.get(u.i);
   if(old&&Math.hypot(old.x-u.x,old.z-u.z)<.9)continue;
   points.push({i:u.i,x:u.x,z:u.z,eye:eq[u.k].barrel,radius:u.vision||eq[u.k].vision||80})
  }
  if(!points.length)return fans;
  if(!worker)head=(head+limit)%party.length;
  const req={id:++id,generation,team,count,points,sent:performance.now()};
  if(worker){
   // At most one request in flight. Draw the last completed fans between updates.
   job=req;stats.pending=true;
   try{timeout(5000);worker.postMessage({type:'scan',id:req.id,points,cuts,count})}
   catch(err){fallback(err.message||'post failed')}
  }else{
   const coords=traceFans(P,points,cuts,count);
   commit(req,coords,performance.now()-req.sent)
  }
  return fans
 }
 function dispose(){clearTimeout(timer);worker?.terminate();worker=null;job=null;reset();stats.worker=false;stats.pending=false}
 return {update,reset,dispose,stats}
}
