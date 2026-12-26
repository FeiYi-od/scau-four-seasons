// SPDX-License-Identifier: MIT
import floors from './floors.json';
import {turretCollision} from './turretCollision.js';
import * as T from 'three';
import {access,getRoutes,climb,ladderMatch,levelName,rooms,gunLevel} from './climb.js';
const clamp=T.MathUtils.clamp;
const vec=(x,y,z)=>new T.Vector3(x,y,z);
const port=s=>s===1?'P':'S';
const {hypot,sin,cos,abs,PI}=Math;
// The clearance field comes from both decks of this exact .blend. Hinged and
// sliding doors are separate obstructions, recomputed in their current pose.
function surface(f){
  const {left,w,h,rows}=f,field=new Uint8Array(w*h);
  rows.forEach((r,j)=>r.forEach(([start,c],i)=>field.fill(c,j*w+start,j*w+(r[i+1]?.[0]??w))));
  return (x,z)=>{
    const col=Math.round((x-left)*25),row=Math.round((z+6)*25);
    return col<0||col>=w||row<0||row>=h?0:field[row*w+col];
  };
}
const clearance=Object.fromEntries(floors.map((f,i)=>[f.name||(i?'bridge':'deck'),surface(f)]));
const heights=Object.fromEntries(floors.map(f=>[f.name,f.height]));
function mainGround(x,z){
  if(x< -15.125&&x>=-15.3&&abs(z)<2.535)return 5.112;
  if(x>-25.6&&x<-17.67&&abs(z)<2.65)return 5.205;
  if(x>=-15.3&&x<=-12.605&&abs(abs(z)-3.57)<.48)return 5.11-(x+15.3)*.857;
  return x<-15.3?5.11+1.65*(Math.max(0,-x-30)/29.25)**2:2.83+.37*(Math.max(0,x-46)/13.25)**2;
}
// The exported footprint includes only broad, load-bearing lids. A low
// fixture never grants access outside the clearance field.
const stepsByX=Array.from({length:121},()=>[]);
for(const lid of floors[0].steps||[]){
  const [x,,r]=lid;
  for(let i=Math.floor(x-r-.12);i<=Math.floor(x+r+.12);i++)stepsByX[i+60].push(lid);
}
function deckLift(x,z){
  let top=0;
  for(const [u,v,rx,rz,h] of stepsByX[Math.floor(x)+60]||[]){
    if(abs(x-u)<rx+.078&&abs(z-v)<rz+.078)top=Math.max(top,h+.028);
  }
  return top?Math.max(0,top-mainGround(x,z)):0;
}
function distSeg(x,z,ax,az,bx,bz){
  let u=bx-ax,v=bz-az;
  let t=clamp(((x-ax)*u+(z-az)*v)/(u*u+v*v||1),0,1);
  return hypot(x-ax-u*t,z-az-v*t);
}
export function makeDeck(model,play){
 const get=name=>model.getObjectByName(name);
 const parts=[],doors=[],chairs=[],levels=access(get),blockedByTurret=turretCollision(model);
 function ground(x,z,level){
  if(level==='bridge')return 10.05;
  if(level==='deck')return mainGround(x,z)+deckLift(x,z);
  return heights[level]??levels.height(level);
 }
 const p={x:-19.46,z:1.76,up:true,level:'bridge',seat:null,yaw:0,pitch:-.21};
 const anchor=vec(0,0,0);
 let travel=null,walkPhase=0,step=0,release=null,landing=null,eyeLift=0;
 function door(node,zone,s,up=false,side=true){
  const pos=node.position;
  const data={node,zone,up,side,s,t:0,goal:0,angle:T.MathUtils.degToRad(node.userData.openAngle),slide:node.userData.travelX||0,
    x:pos.x,z:pos.z,y:pos.y,sx:side?-0.96:0,sz:side?0:-s*.973};
  if(data.slide){data.x-=.51;data.sx=1.02}
  data.edge=(t=data.t)=>{
    const a=data.angle*t||0,x=data.x+data.slide*t;
    return [x,data.z,x+data.sx*cos(a)+data.sz*sin(a),data.z-data.sx*sin(a)+data.sz*cos(a)];
  };
  data.center=()=>{const [a,b,c,d]=data.edge();return vec((a+c)/2,data.y+.91,(b+d)/2)};
  data.distance=(x,z,t)=>distSeg(x,z,...data.edge(t));
  node.matrixAutoUpdate=true;
  parts.push(data);doors.push(data);
 }
 function seat(name,title,up,yaw,exit){
  const node=get('Seat_'+name);
  const v=vec(...node.userData.eyeXYZ);
  if(name==="Helm")v.y+=.104;
  const obj={node,title,up,yaw,eye:v,exit,helm:name==='Helm',chair:true,center:()=>v.clone().add(vec(.09,-.62,0))};
  parts.push(obj);chairs.push(obj);
 }
 seat('Helm','掌舵',true,0,[-22.96,1.07]);
 for(const s of [-1,1]){
  const k=port(s);
  door(get('Door_Bridge_'+k),'操舵室',s,true,false);
  door(get('Door_Cabin_'+k),'海图室',s);
  seat('Wing_'+k,(s===1?'左':'右')+'舷观察座',true,s*.5,[-23.41,s*1.47]);
  seat('Cabin_'+k,'海图桌座椅',false,0,[-21.91,s*.83]);
 }
 for(const o of model.children)if(o.name.startsWith('Shell_Slide_'))door(o,o.userData.zoneName,Math.sign(o.position.z));
 if(doors.length!==12)throw Error('舱门数据不完整');
 const byName=new Map(parts.filter(a=>a.node).map(a=>[a.node.name,a]));
 function fits(x,z,up=p.level,margin=16){
  const level=levelName(up);
  if(!clearance[level])return levels.free(x,z,level);
  if(clearance[level](x,z)<margin)return false;
  if(level==='deck'){
   const floor=ground(x,z,level);
   if(blockedByTurret(x,z,floor,floor+1.75,margin*.01))return false;
  }
  if(level==='bridge'||level==='deck')
   for(const d of doors)if(d.up===(level==='bridge')&&abs(d.x-x)<2.53&&d.distance(x,z)<.225)return false;
  return true;
 }
 function nearest(x,z,up,max=.88,allow=()=>true){
  if(allow(x,z)&&fits(x,z,up))return [x,z];
  for(let i=1;i<=max/.04;i++)for(let j=0;j<32;j++){
    const u=x+.04*i*cos(j*PI/16),v=z+.04*i*sin(j*PI/16);
    if(allow(u,v)&&fits(u,v,up))return [u,v];
  }
  return [x,z];
 }
 function locate(x,z,up,yaw=0,pitch=-.21){
  release=landing=travel=null;p.seat=null;p.level=levelName(up);p.up=p.level==='bridge';
  [p.x,p.z]=nearest(x,z,up);p.yaw=yaw;p.pitch=pitch;
  eyeLift=p.level==='deck'?deckLift(p.x,p.z):0;
 }
 const ladders=getRoutes(levels,ground,nearest);
 const headings=()=>Object.values(levels.upper).map(({frame})=>frame.rotation.y);
 let previous=headings();
 function refreshTops(){
   // A turret carries its own ladder rungs. Reproject access points only on
   // traverse, not on every walking frame.
   const angles=headings();
   if(angles.some((a,i)=>a!==previous[i])){
     previous=angles;ladders.splice(0,ladders.length,...getRoutes(levels,ground,nearest));
   }
 }
 // Follow local access markers after a turret has turned. The destination
 // is a standing place, never the seat itself.
 const gunCache=new Map();
 function gunLanding(id){
  const gate=get('Rig_'+id+'_Access'),base=get('Rig_'+id);
  if(!gate||!base)return null;
  const a=gate.getWorldPosition(vec()),b=base.getWorldPosition(vec()),level=gunLevel(id);
  const saved=gunCache.get(id);
  if(saved&&saved.a.equals(a)&&fits(saved.point.x,saved.point.z,level))return saved.point;
  const [x,z]=nearest(a.x,a.z,level,1.58,(x,z)=>{
    if(level!=='deck')return true;
    const w=abs(z);
    // Inboard walkable pixels can belong to cabins or a stairwell.
    if(x>=26.08&&x<=37.15)return w>3.02;
    if(x>=3.54&&x<=12.44)return w>2.28;
    if(x>=-25.63&&x<=-15.3)return w>2.76;
    return true;
  });
  const point={x,z,level,yaw:Math.atan2(b.z-z,x-b.x),pitch:id.startsWith('M')?-.13:-.37};
  gunCache.set(id,{a,point});
  return point;
 }
 function gunHere(id){return !travel&&!p.seat&&p.level===gunLevel(id)}
 function sit(s){
  travel=null;
  const z=s.helm&&p.z<0?-s.exit[1]:s.exit[1];
  [p.x,p.z]=nearest(s.exit[0],z,s.up);
  p.up=s.up;p.level=levelName(s.up);p.seat=s;p.yaw=s.yaw;p.pitch=s.helm?-.16:-.19;
  play('sit');
 }
 function rise(){
  const seated=p.seat;
  if(!seated)return;
  locate(p.x,p.z,p.up,seated.helm?(p.z>0?1.62:-1.62):0,-.29);
  play('sit');
 }
 // Keep E bound to the ladder just climbed, even if the player emerges
 // facing away from it and into range of a gun or a door.
 function returnLadder(){
  if(travel||p.seat)return null;
  if(landing){
   if(landing.level!==p.level||hypot(p.x-landing.x,p.z-landing.z)>.63)landing=null;
   else if(landing.down||abs(cos(p.yaw))>.48)return landing;
  }
  // Two single gun seats stand beside the foot of these stairs. Looking
  // down the lane selects the stairs, turning outboard selects the seat.
  if(p.level==='deck'&&p.x>=-19.23&&p.x< -17.8&&cos(p.yaw)<-.48)
    return ladderMatch(ladders,p).find(q=>q.item.wing)?.item??null;
  return null;
 }
 function action(item){
  if(travel||!item)return;
  if(p.seat){rise();return}
  if(item.chair){sit(item);return}
  if(item.ladder){
    if(item===returnLadder()||ladderMatch(ladders,p).some(a=>a.item===item))
      travel=climb(item,eye(),p,true,play);
    return;
  }
  const next=1-item.goal;
  for(let i=0;i<=12;i++)if(item.distance(p.x,p.z,T.MathUtils.lerp(item.t,next,i/12))<.245)return '请退后一步，留出开门空间';
  item.goal=next;play('door');
 }
 function options(){
  if(travel||p.seat)return [];
  refreshTops();
  const a=ladderMatch(ladders,p),back=returnLadder();
  if(back){
   const existing=a.find(q=>q.item===back);
   if(existing)existing.score=-3;else a.push({item:back,score:-3});
  }
  for(const item of parts){
    if(p.level!==levelName(item.up))continue;
    const q=item.center(),dx=q.x-p.x,dz=q.z-p.z;
    const d=hypot(dx,dz);
    if(d>(item.chair?1.69:item.ladder?1.56:2.04))continue;
    if(item.chair&&(p.up?p.x> -21.11:abs(p.z)>2.51))continue;
    const facing=(-dx*cos(p.yaw)+dz*sin(p.yaw))/(d||1);
    a.push({item,score:d-.92*facing});
  }
  return a.sort((a,b)=>a.score-b.score).map(t=>t.item);
 }
 function room(){
  if(travel)return travel.jumping?'跃下 · '+travel.name:'攀登 · '+travel.name;
  if(rooms[p.level])return rooms[p.level];
  if(p.up)return p.x< -20.913?'操舵室':'舰桥侧翼';
  const a=abs(p.z);
  if(p.x< -17.67&&p.x> -25.58&&a<2.64)return '海图室';
  if(p.x> -14.03&&p.x< -6.33&&a<2.21)return '前部机务间';
  if(p.x>3.74&&p.x<12.26&&a<2.071)return '配电间';
  if(p.x>19.23&&p.x<24.63&&a<1.77)return '备品间';
  if(p.x>26.26&&p.x<37&&a<2.84)return '后部值班室';
  return p.x< -15.3?'艏楼甲板':p.x>37?'舰艉甲板':'露天甲板';
 }
 // An opening can only connect two platforms if it also has a real
 // access route. Side rails elsewhere still protect the edge of each roof.
 function dropTarget(from){
   if(p.level!=='deck'){
     for(const a of ladders){
       if(!a.down||a.level!==p.level||from-a.other.y>=1.75)continue;
       const dx=p.x-a.x,dz=p.z-a.z;
       if(hypot(dx,dz)>.31||abs(dx*sin(a.yaw)+dz*cos(a.yaw))>.17)continue;
       if(cos(a.yaw-p.yaw)<.65&&returnLadder()!==a)continue;
       if(fits(a.other.x,a.other.z,a.other.level))return {...a.other,run:0};
     }
     return null;
   }
   if(deckLift(p.x,p.z)<.10)return null;
   // Check every 2 cm, including the run-up. Never skip an obstructed
   // cell to reach a free one behind a rail, cabinet or bulkhead.
   let edge=0,target=null;
   for(let i=1;i<=94;i++){
     const r=.02*i,x=p.x-r*cos(p.yaw),z=p.z+r*sin(p.yaw);
     if(!fits(x,z,'deck'))break;
     const y=ground(x,z,'deck'),drop=from-y;
     if(drop<-.05||drop>=1.75)break;
     if(drop<.10){if(edge)break;continue}
     if(!edge)edge=r;
     if(r-edge<.26)continue;
     target={x,y,z,level:'deck',name:'甲板',run:Math.max(0,edge-.11)};
     if(r-edge>=.56)break;
   }
   return target;
 }
 function jumpDown(){
   if(travel||p.seat||!fits(p.x,p.z))return false;
   const from=ground(p.x,p.z,p.level),to=dropTarget(from);
   if(!to)return false;
   const drop=from-to.y;
   if(drop<=0||drop>=1.75)return false;
   const x0=p.x,z0=p.z,dx=to.x-x0,dz=to.z-z0;
   const run=to.run/hypot(dx,dz),lead=to.run/1.82;
   const g=9.81,vy=1.31,flight=(vy+Math.sqrt(vy*vy+2*g*drop))/g;
   const first=eye().clone(),anchor=first.clone();
   // A low step-off with flexed knees. Keep the head under the tested
   // ceiling at lift-off, and check the barrel sweep along the whole arc.
   const point=(t,q)=>{
     const sec=clamp(t-lead,0,flight);
     const u=t<lead?run*t/lead:run+(1-run)*sec/flight;
     const foot=from+vy*sec-.5*g*sec*sec;
     const y=Math.min(from,foot)+1.635+(first.y-from-1.635)*Math.max(0,1-t/.16);
     q.set(x0+u*dx,y,z0+u*dz);
     return foot;
   };
   for(let t=0;t<lead+flight;t+=.012){
     const foot=point(t,anchor);
     if(p.level==='deck'&&(foot+.04<ground(anchor.x,anchor.z,'deck')||
       blockedByTurret(anchor.x,anchor.z,foot,anchor.y+.115,.16)))return false;
   }
   anchor.copy(first);
   let elapsed=0;
   step=0;
   travel={anchor,dir:1,jumping:true,name:to.name,advance(dt){
     elapsed+=dt;
     point(elapsed,anchor);
     if(elapsed>=lead+flight)return {x:to.x,z:to.z,level:to.level,yaw:p.yaw,pitch:p.pitch};
   }};
   play('step');
   return true;
 }
 function move(dx,dz,dt){
  if(p.seat)return;
  const forward=-dx*cos(p.yaw)+dz*sin(p.yaw),dist=hypot(dx,dz);
  if(travel){
   if(!travel.jumping)travel.dir=dist<1e-6||abs(forward)<.3*dist?0:Math.sign(forward)*(travel.backing?-1:1);
   return;
  }
  // Block only the held key that brought us here. A turn, release or
  // reversing W/S makes the opposite run immediately available.
  const input=abs(forward)>.6*dist?Math.sign(forward):0;
  if(release&&(input!==release.sign||cos(p.yaw-release.yaw)<.52))release=null;
  if(!release&&input){
   refreshTops();
   const route=ladderMatch(ladders,p,true,input<0)[0]?.item;
   if(route){travel=climb(route,eye(),p,false,play,input<0);return}
  }
  if(release&&release.hold>0)return;
  const startX=p.x,startZ=p.z;
  const advance=(x,z)=>{
    if(!fits(x,z))return false;
    if(p.level!=='deck')return true;
    return abs(ground(x,z,p.level)-ground(p.x,p.z,p.level))<=.80;
  };
  const n=Math.max(1,Math.ceil(hypot(dx,dz)/.025));
  for(let i=0;i<n;i++){
    if(advance(p.x+dx/n,p.z))p.x+=dx/n;
    if(advance(p.x,p.z+dz/n))p.z+=dz/n;
  }
  const moved=hypot(p.x-startX,p.z-startZ);
  if(landing)returnLadder();
  step=T.MathUtils.damp(step,moved>0?1:0,12,dt);
  if(moved>0){
    const phase=walkPhase;walkPhase+=moved*5.36;
    if(Math.floor(phase/PI)!==Math.floor(walkPhase/PI))play('step');
  }
 }
 function tick(dt){
  let changed=false;
  if(release)release.hold-=dt;
  if(!travel&&!p.seat&&p.level==='deck'){
    const lift=deckLift(p.x,p.z);
    // Feet snap to support, the eyes follow over part of a stride. Cap the
    // rise and drop speed independently of graphics frame rate.
    const target=T.MathUtils.damp(eyeLift,lift,15,dt);
    eyeLift+=clamp(target-eyeLift,-dt*3.88,dt*3.53);
  }
  for(const d of doors){
    if(d.t===d.goal)continue;
    const t=clamp(d.t+dt*1.34*(d.goal?1:-1),0,1);
    if(!p.seat&&p.level===levelName(d.up)&&d.distance(p.x,p.z,t)<.207){d.goal=1-d.goal;continue}
    d.t=t;
    if(d.slide)d.node.position.x=d.x+.51+d.slide*t;
    else d.node.rotation.y=d.angle*t;
    changed=true;
  }
  if(travel){
    const end=travel.advance(dt);
    if(end){
      const sign=(travel.backing?-1:1)*Math.sign(travel.dir);
      locate(end.x,end.z,end.level,end.yaw,end.pitch);
      landing=end.arrival?.down||end.arrival?.wing?end.arrival:null;
      release={sign,yaw:p.yaw,hold:.12};play('step');
    }
  }
  return changed;
 }
 function eye(){
  if(travel)return travel.anchor;
  if(p.seat)return p.seat.eye;
  let duck=0;
  if(p.level==='deck'&&abs(p.z)>4.36){
   for(const x of [-17.92,30.818])duck=Math.max(duck,.68*clamp(1.35-abs(p.x-x)*1.95,0,1));
  }
  const support=p.level==='deck'?mainGround(p.x,p.z)+eyeLift:ground(p.x,p.z,p.level);
  return anchor.set(p.x,support+1.635-duck+.018*step*sin(walkPhase*2),p.z);
 }
 function label(a){
  if(p.seat)return '起身';
  if(!a)return '';
  return a.title??((a.goal?'关闭':'打开')+' · '+a.zone);
 }
 return {p,doors,chairs,parts,byName,ladders,gunLanding,gunHere,room,options,action,label,sit,rise,move,tick,eye,locate,fits,nearest,returnLadder,jumpDown,get jumping(){return !!travel?.jumping},get backingDown(){return !!travel?.backing},
   get moving(){return !!travel}};
}
