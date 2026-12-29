import * as T from 'three';
import {makeTrooper,kitScale} from './trooper.js';
import {strideMeters,crawlMeters,ease} from './trooperIK.js';
import {footShadows} from './footShadows.js';
import {diff} from './sim.js';
import {PROJECTS,buildTime} from './fieldworks.js';
import {partHeight} from './terrainStock.js';
import {workGeometry,streetKinds,buildPose} from './workModels.js';

// Bake material colours and part transforms once, keeping the entire middle
// distance battalion down to two draws (torso and swinging legs).
function bake(parts){
 const p=[],c=[],v=new T.Vector3(),box=new T.BoxGeometry().toNonIndexed(),a=box.attributes.position;
 for(const [x,y,z,w,h,d,color] of parts){
  const col=new T.Color(color);
  for(let i=0;i<a.count;i++){
   v.fromBufferAttribute(a,i);p.push(x+v.x*w,y+v.y*h,z+v.z*d);c.push(col.r,col.g,col.b)
  }
 }
 box.dispose();
 const b=new T.BufferGeometry();
 b.setAttribute('position',new T.Float32BufferAttribute(p,3));
 b.setAttribute('color',new T.Float32BufferAttribute(c,3));b.computeVertexNormals();return b
}
const green=0x64755a,vest=0x485143,black=0x272c27,sand=0x827c60,tag=0x3caff6;
const body=[[0,1.12,0,.43,.61,.29,green],[0,1.19,.13,.41,.43,.12,vest],[0,1.21,-.2,.36,.45,.22,sand],
 [0,1.54,.04,.205,.24,.22,black],[0,1.68,.02,.296,.163,.306,green],[0,1.57,.147,.21,.065,.04,black],
 [0,1.405,-.279,.27,.111,.104,tag],[0,1.766,-.012,.13,.013,.103,tag],
 [.214,1.21,.125,.148,.29,.42,green],[-.216,1.22,.171,.131,.22,.51,green],[.082,1.32,.421,.082,.106,.775,black],[.082,1.21,.345,.071,.154,.123,black]];
const leg=[[0,-.38,0,.175,.77,.211,green],[0,-.755,.041,.187,.186,.31,black]];
const distant=[[0,.67,0,.39,1.34,.36,green],[0,1.24,0,.55,.46,.5,vest],
 [0,1.58,.05,.29,.31,.32,green],[0,1.449,-.226,.34,.097,.14,tag],
 [.082,1.29,.461,.088,.099,.704,black]];
const proneBody=[[0,.145,-.446,.382,.241,.896,green],[0,.29,.114,.514,.432,.53,vest],
 [0,.427,.524,.284,.285,.326,green],[0,.52,.128,.266,.061,.14,tag],
 [.097,.351,.927,.08,.086,.842,black]];
function otherTeam(parts){
 const colours={[green]:0x968366,[vest]:0x685637,[tag]:0xff6943,[sand]:0x98835c};
 return parts.map(a=>[...a.slice(0,6),colours[a[6]]??a[6]])
}
export function createCrowd(sc,P){
 const material=new T.MeshLambertMaterial({vertexColors:true});
 const shadows=footShadows(sc,P);
 const layers=[],temp=new T.Object3D(),pool=[[],[]],cache=new Map();let frame=0,focused=null,priority=null;
 function batch(parts,capacity){
  const m=new T.InstancedMesh(parts.isBufferGeometry?parts:bake(parts),material,capacity);
  m.count=0;m.frustumCulled=false;m.receiveShadow=true;
  m.instanceMatrix.setUsage(T.DynamicDrawUsage);layers.push(m);sc.add(m);return m
 }
 // Blend adjacent baked positions and normals per instance. An entire
 // moving formation uses one draw per team, even with independent phases.
 const posed=[];
 function patrol(k,kind,style=0){
  const index=(k*4+style)*3+kind;
  if(posed[index])return posed[index];
  const model=makeTrooper(k,true,style),skin=model.root.children[0],v=new T.Vector3();
  const crawl=kind===2,n=kind?8:4,weights=new Float32Array(n);
  function sample(i){
   const phase=(i-1)*2*Math.PI/n;
   model.update(0,kind&&i?crawl?.76:2.3:0,0,0,1,48,i?phase:0,crawl?4:kind?0:i,true,crawl);
   model.root.updateMatrixWorld(true);
   const source=skin.geometry,geo=new T.BufferGeometry(),p=source.attributes.position.clone();
   for(let j=0;j<p.count;j++){v.fromBufferAttribute(p,j);skin.applyBoneTransform(j,v);p.setXYZ(j,v.x,v.y,v.z)}
   geo.setAttribute('position',p);geo.setIndex(source.index);geo.computeVertexNormals();return geo
  }
  const geo=sample(0);
  geo.setAttribute('color',skin.geometry.attributes.color);geo.setAttribute('uv',skin.geometry.attributes.uv);
  geo.morphAttributes.position=[];geo.morphAttributes.normal=[];
  for(let j=1;j<=n;j++){
   const pose=sample(j).attributes;
   geo.morphAttributes.position.push(pose.position);geo.morphAttributes.normal.push(pose.normal)
  }
  skin.skeleton.dispose();
  const m=new T.InstancedMesh(geo,skin.material,2304);
  m.name='Field / infantry '+k+' / '+kind+' / '+style;
  // Three sizes the weight texture from count on first use.
  m.sample={morphTargetInfluences:weights};m.setMorphAt(0,m.sample);
  m.count=0;m.frustumCulled=false;m.receiveShadow=true;m.instanceMatrix.setUsage(T.DynamicDrawUsage);
  layers.push(m);sc.add(m);posed[index]=m;return m
 }
 function animate(p,time){
  const blend=ease((time-p.poseAt)/(p.pose===4?.54:.36));
  const lowering=blend<1&&(p.pose>=3||p.before>=3);
  const kind=lowering?0:p.crawl&&p.speed>.08?2:p.pose>=3||p.speed<.12?0:1;
  const m=patrol(p.u.t,kind,p.style),w=m.sample.morphTargetInfluences;
  w.fill(0);
  if(kind){
   const q=p.stride*w.length/(2*Math.PI),j=Math.floor(q),t=q-j;
   const amount=ease(p.speed/(kind===2?.49:1.35));
   w[j%w.length]=amount*(1-t);w[(j+1)%w.length]=amount*t
  }else{
   if(p.before)w[p.before-1]=1-blend;
   if(p.pose)w[p.pose-1]+=blend
  }
  m.setMorphAt(m.count,m.sample);return m
 }
 const teams=(parts,n=2304)=>[batch(parts,n),batch(otherTeam(parts),n)];
 const bodies=teams(body),legs=teams(leg,4608),far=teams(distant),prone=teams(proneBody);
 const jobs=Object.create(null),damaged=Object.create(null);
 function models(kind,reduced){
  const name='Field / infantry works '+kind+(reduced?' damaged':'');
  const near=batch(workGeometry(kind,true,reduced),128);
  const far=batch(workGeometry(kind,false,reduced),128);
  near.name=name;far.name=name+' distant';
  return {near,far}
 }
 for(const k of [...Object.keys(PROJECTS),...streetKinds]){
  // Both seats and the neutral scenery share intact models. Only the
  // observed obstacle state selects an alternative, lower silhouette.
  jobs[k]=models(k,false);
  if(Object.hasOwn(partHeight,k))damaged[k]=models(k,true)
 }
 function place(m,x,y,z,yaw,pitch=0,h=1,w=1){
  temp.position.set(x,y,z);temp.rotation.set(pitch,yaw,0,'YXZ');temp.scale.set(w,h,w);
  temp.updateMatrix();m.setMatrixAt(m.count++,temp.matrix)
 }
 const stats={foot:0,rigs:0,instanced:0,works:0,obstacles:0,damaged:0};
 // The slot id is permanent for this life. Sorting is used for LOD only.
 function getRows(u,time){
  const a=u.foot,prev=u.priorFoot,rows=[],t=u.footTime;
  if(!a)return rows;
  let j=0;
  for(let i=0;i<a.length;i+=7){
   const id=u.i*16+a[i],x=a[i+1]/100,z=a[i+2]/100;
   let p=cache.get(id);
   if(!p){
    // Stable across camera cuts, sorting, pauses and returning from the map.
    const style=Math.imul(id^(u.t*31337),0x9e3779b1)>>>30;
    p={id,style,j:a[i],stride:(id*.618%1)*6.283,speed:0,x,z,yaw:a[i+3]/100,last:-50};cache.set(id,p)
   }
   const dt=time-p.last;
   if(prev)while(j<prev.length&&prev[j]<a[i])j+=7;
   const blend=prev&&j<prev.length&&prev[j]===a[i]&&Math.abs(prev[j+1]-a[i+1])+Math.abs(prev[j+2]-a[i+2])<500;
   const X=blend?(prev[j+1]*(1-t)+a[i+1]*t)/100:x,Z=blend?(prev[j+2]*(1-t)+a[i+2]*t)/100:z;
   const target=blend?prev[j+3]/100+diff(a[i+3]/100,prev[j+3]/100)*t:a[i+3]/100;
   const snap=dt>.48||dt<0||Math.abs(p.x-X)+Math.abs(p.z-Z)>3;
   const k=snap?1:1-Math.exp(-dt*22);
   p.yaw+=diff(target,p.yaw)*k;
   const step=Math.hypot(X-p.x,Z-p.z)*k;
   p.x+=(X-p.x)*k;p.z+=(Z-p.z)*k;
   const v=a[i+4]/10;
   if(snap)p.speed=v;
   else if(dt>0)p.speed+=(Math.min(4.5,.33*v+.67*step/dt)-p.speed)*(1-Math.exp(-dt*16));
   p.crawl=!!(a[i+6]&8192);
   if(!snap&&dt>0)p.stride+=Math.min(step,dt*4.5)*2*Math.PI/(p.crawl?crawlMeters:strideMeters(p.speed));
   p.last=time;p.y=P.height(p.x,p.z);p.flash=a[i+6]&1;
   p.snap=snap;
   const low=a[i+6]&1024?4:a[i+6]&512?3:(a[i+6]&65)?1:(a[i+6]&258)?2:0;
   if(low||p.pose>=3||p.speed>.5||snap||time>p.lastPose+.52){
    if(p.pose!==low||snap){p.before=snap?low:p.pose;p.poseAt=snap?time-1:time}
    p.pose=low;if(low)p.lastPose=time
   }
   // A soldier inspecting a flank turns his shoulders before moving his
   // feet. Preserve the observed weapon heading throughout the turn.
   if(snap)p.heading=p.yaw;
   else if(dt>0){
    const arc=diff(p.yaw,p.heading),idle=1-ease(p.speed/.82);
    const slack=idle*(p.pose===4?.073:p.pose===3?.17:.265);
    const excess=Math.max(0,Math.abs(arc)-slack);
    p.heading+=Math.sign(arc)*Math.max(excess*(1-Math.exp(-dt*(18-10*idle))),Math.abs(arc)-slack-.19)
   }
   p.u=u;rows.push(p)
  }
  return rows
 }
 function focus(s,reset,u,j){
  if(reset)cache.clear();
  focused=null;priority=null;
  if(!u?.people||!Number.isInteger(j))return null;
  focused={u,rows:getRows(u,s.time)};
  const p=priority=focused.rows.find(p=>p.j===j);
  return p?{i:u.i,j,x:p.x,y:p.y,z:p.z,yaw:p.yaw,pose:p.pose}:null
 }
 function draw(s,eye,dt,reset,low,shown,aim,lens){
  if(reset&&!focused)cache.clear();
  frame++;
  for(const m of layers)m.count=0;
  const near=[],used=[0,0],forward=aim.clone().sub(eye).normalize();
  const vertical=lens?Math.tan(lens.fov*Math.PI/360):0,horizontal=vertical*(lens?.aspect||1);
  const span=Math.hypot(forward.x,forward.z)||1,rx=-forward.z/span,rz=forward.x/span;
  for(const u of s.u){
   if(!u.people||u.k!==2||!shown(u,false))continue;
   const d2=(u.x-eye.x)**2+(u.z-eye.z)**2;
   if(d2>1000000&&u!==focused?.u)continue;
   for(const p of u===focused?.u?focused.rows:getRows(u,s.time)){
    const {x,y,z}=p;
    const dx=x-eye.x,dz=z-eye.z,dy=y+(p.pose===4?.36:.9)-eye.y;
    const along=dx*forward.x+dz*forward.z,dot=along+dy*forward.y;
    if(dot< -2)continue;
    if(lens){
     // A fixed cone excludes the sides of an ultra-wide lens and spends
     // precious rig slots above the top of a portrait frame.
     if(dot>lens.far+3||Math.abs(dx*rx+dz*rz)>dot*horizontal+3||
       Math.abs(dy*span-forward.y*along/span)>dot*vertical+3)continue
    }
    p.d=Math.hypot(dx,dz,y-eye.y);
    if(!lens&&dot<p.d*.46-2)continue;
    if((p.pose>=3&&p.d>(low?32:70))||p.d>(low?84:155)){
     if(p.pose===4)place(prone[u.t],x,y,z,p.yaw);
     else place(far[u.t],x,y,z,p.yaw,0,p.pose===3?.77:p.pose===2?.85:1)
    }
    else{p.u=u;near.push(p)}
   }
  }
  focused=null;
  near.sort((a,b)=>a===priority?-1:b===priority?1:(a.d-(a.actor?2:0))-(b.d-(b.actor?2:0)));
  for(const p of near){
   const k=p.u.t;
   if(p.d<(low?14:32)+(p.actor?2:0)&&used[k]<(low?9:32)){
    used[k]++;p.rig=frame;
    if(p.actor?.owner===p)p.actor.stamp=frame
   }
  }
  for(const p of near){
   const {x,y,z,u,j,d}=p,k=u.t,a=p.yaw;
   if(p.rig===frame){
    let actor=p.actor;
    if(!actor||actor.owner!==p){
     actor=pool[k].find(q=>q.stamp!==frame);
     if(!actor){actor=makeTrooper(k,true,p.style);pool[k].push(actor);sc.add(actor.root)}
     else actor.setStyle(p.style);
     if(actor.owner)actor.owner.actor=null;
     actor.owner=p;p.actor=actor;actor.stamp=frame;p.snap=true
    }
    actor.root.visible=true;actor.root.position.set(x,y,z);actor.root.rotation.y=p.heading;
    actor.update(dt,p.speed,diff(a,p.heading),p.flash,s.time,d,p.stride,p.pose||0,p.snap||actor.lastDraw!==frame-1,p.crawl,P.height);
    actor.lastDraw=frame;
    shadows.add(p,actor)
   }else if(d<(low?32:70)){
    const scale=kitScale(p.style);
    place(animate(p,s.time),x,y,z,a,0,scale,scale);shadows.add(p)
   }else{
    const stride=Math.cos(p.stride+.16)*.452*Math.min(1,p.speed*.86);
    const scale=kitScale(p.style)*(p.pose===2?.85:p.pose===1?.94:1);
    place(bodies[k],x,y,z,a,0,scale);
    for(const l of [-1,1])place(legs[k],x+l*Math.cos(a)*.105,y+.84*scale,z-l*Math.sin(a)*.105,a,stride*l,scale)
   }
  }
  shadows.finish();
  for(const actors of pool)for(const actor of actors)if(actor.stamp!==frame)actor.root.visible=false;
  stats.rigs=used[0]+used[1];stats.instanced=bodies[0].count+bodies[1].count+far[0].count+far[1].count
   +prone[0].count+prone[1].count+posed.reduce((n,m)=>n+m.count,0);stats.foot=stats.rigs+stats.instanced;
  function drawWork(b,terrain){
   if(!b||!jobs[b.kind]||b.hidden||b.hp===0||!terrain&&!b.built&&b.team===undefined)return;
   const dx=b.x-eye.x,dz=b.z-eye.z,dy=b.y-eye.y;
   const along=dx*forward.x+dz*forward.z,dot=along+dy*forward.y;
   if(lens&&(dot< -8||dot>lens.far+8||Math.abs(dx*rx+dz*rz)>dot*horizontal+9||
      Math.abs(dy*span-forward.y*along/span)>dot*vertical+9))return;
   const broken=terrain&&b.damaged===true&&damaged[b.kind];
   const model=broken||jobs[b.kind],near=dx*dx+dy*dy+dz*dz<(low?42:87)**2;
   const m=near?model.near:model.far;
   if(near)m.castShadow=!low;
   const completion=terrain||b.built?1:.08+.9*Math.min(1,(b.progress||0)/buildTime(b.kind,s.rules));
   const h=completion<1?buildPose(b,completion):1;
   const y=h===completion?b.y:b.y+b.h*(completion-h);
   const turn=(b.turn?Math.PI/2:0)+(b.kind==='nest'&&b.team===1?Math.PI:0);
   place(m,b.x,y,b.z,turn,0,h);
   if(broken)stats.damaged++;
   if(terrain)stats.obstacles++;else stats.works++
  }
  stats.works=stats.obstacles=stats.damaged=0;
  for(const b of s.sites||[])drawWork(b,false);
  for(const b of s.obstacles||[])drawWork(b,true);
  for(const m of layers){m.visible=m.count>0;if(m.visible){
   m.instanceMatrix.clearUpdateRanges();m.instanceMatrix.addUpdateRange(0,16*m.count);m.instanceMatrix.needsUpdate=true;
   if(m.morphTexture)m.morphTexture.needsUpdate=true
  }}
 }
 function dispose(){
  if(preparing)cancelAnimationFrame(preparing);
  for(const m of layers){m.removeFromParent();m.dispose();m.geometry.dispose()}
  material.dispose();shadows.dispose();
  for(const {root} of pool.flat()){root.removeFromParent();root.traverse(o=>o.skeleton?.dispose())}
  cache.clear()
 }
 // Two pose layouts (four standing transitions and eight stride samples).
 // Build them while the command map loads so that warm() can link both GPU
 // programs asynchronously. Walking and crawling use the same program.
 // Finish the remaining kits in small slices while the native shaders
 // compile. A view that closes during warmup must leave no scheduled work.
 let preparing=0,started=false;
 function prepare(){
  if(started)return;
  started=true;patrol(0,0);patrol(0,1);
  if(typeof requestAnimationFrame!=='function')return;
  let index=0;
  function more(){
   const until=performance.now()+5;
   do{
    const i=index++,kit=Math.floor(i/3);
    patrol(kit>>2,i%3,kit%4)
   }while(index<24&&performance.now()<until);
   preparing=index<24?requestAnimationFrame(more):0
  }
  preparing=requestAnimationFrame(more)
 }
 return {draw,dispose,stats,focus,prepare}
}
