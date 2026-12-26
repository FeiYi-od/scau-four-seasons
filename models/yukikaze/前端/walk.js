// SPDX-License-Identifier: MIT
import floors from './floors.json';
import * as T from 'three';
const clamp=T.MathUtils.clamp;
const vec=(x,y,z)=>new T.Vector3(x,y,z);
const port=s=>s===1?'P':'S';
const {hypot,sin,cos,abs,PI}=Math;
// The clearance field comes from both decks of this exact .blend. Hinged and
// sliding doors are separate obstructions, recomputed in their current pose.
function surface(f){
  const {left,w,h,rows}=f,field=new Uint8Array(w*h);
  rows.forEach((r,j)=>r.forEach(([start,c],i)=>field.fill(c,j*w+start,j*w+(r[i+1]?.[0]??w))));
  return (x,z)=>field[Math.round((x-left)*25)+Math.round((z+6)*25)*w]||0;
}
const clearance=floors.map(surface);
function ground(x,z,up){
  if(up)return 10.05;
  if(x>-25.6&&x<-17.67&&abs(z)<2.65)return 5.205;
  if(x>=-15.3&&x<=-12.605&&abs(abs(z)-3.57)<.48)return 5.11-(x+15.3)*.857;
  return x<-15.3?5.11+1.65*(Math.max(0,-x-30)/29.25)**2:2.83+.37*(Math.max(0,x-46)/13.25)**2;
}
function distSeg(x,z,ax,az,bx,bz){
  let u=bx-ax,v=bz-az;
  let t=clamp(((x-ax)*u+(z-az)*v)/(u*u+v*v||1),0,1);
  return hypot(x-ax-u*t,z-az-v*t);
}
export function makeDeck(model,play){
 const get=name=>model.getObjectByName(name);
 const parts=[],doors=[],chairs=[];
 const p={x:-19.46,z:1.76,up:true,seat:null,yaw:0,pitch:-.21};
 const anchor=vec(0,0,0);
 let travel=null,walkPhase=0,step=0;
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
  for(const up of [false,true])parts.push({up,s,ladder:true,title:up?'下至甲板':'登上舰桥',
    center:()=>up?vec(-17.09,10.31,2.985*s):vec(-17.59,6.416,3.018*s)});
 }
 for(const o of model.children)if(o.name.startsWith('Shell_Slide_'))door(o,o.userData.zoneName,Math.sign(o.position.z));
 if(doors.length!==12)throw Error('舱门数据不完整');
 const byName=new Map(parts.filter(a=>a.node).map(a=>[a.node.name,a]));
 function fits(x,z,up=p.up,margin=16){
  if(abs(z)>5.38||(up?(x< -25.81||x> -16.11):abs(x)>58.8))return false;
  if(clearance[+up](x,z)<margin)return false;
  for(const d of doors)if(d.up===up&&abs(d.x-x)<2.53&&d.distance(x,z)<.225)return false;
  return true;
 }
 function nearest(x,z,up){
  if(fits(x,z,up))return [x,z];
  for(let i=1;i<23;i++)for(let j=0;j<24;j++){
    const u=x+.04*i*cos(j*PI/12),v=z+.04*i*sin(j*PI/12);
    if(fits(u,v,up))return [u,v];
  }
  return [p.x,p.z];
 }
 function locate(x,z,up,yaw=0,pitch=-.21){
  travel=null;p.seat=null;p.up=up;
  [p.x,p.z]=nearest(x,z,up);p.yaw=yaw;p.pitch=pitch;
 }
 function sit(s){
  travel=null;
  const z=s.helm&&p.z<0?-s.exit[1]:s.exit[1];
  [p.x,p.z]=nearest(s.exit[0],z,s.up);
  p.up=s.up;p.seat=s;p.yaw=s.yaw;p.pitch=s.helm?-.16:-.19;
  play('sit');
 }
 function rise(){
  const seated=p.seat;
  if(!seated)return;
  locate(p.x,p.z,p.up,seated.helm?(p.z>0?1.62:-1.62):0,-.29);
  play('sit');
 }
 function action(item){
  if(travel||!item)return;
  if(p.seat){rise();return}
  if(item.chair){sit(item);return}
  if(item.ladder){
    travel={progress:0,down:p.up,from:vec(p.x,ground(p.x,p.z,p.up)+1.63,p.z),s:item.s};
    play('step');return;
  }
  const next=1-item.goal;
  for(let i=0;i<=12;i++)if(item.distance(p.x,p.z,T.MathUtils.lerp(item.t,next,i/12))<.245)return '请退后一步，留出开门空间';
  item.goal=next;play('door');
 }
 function options(){
  if(travel||p.seat)return [];
  const a=[];
  for(const item of parts){
    if(p.up!==item.up)continue;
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
  if(travel)return '舷梯';
  if(p.up)return p.x< -20.913?'操舵室':'舰桥侧翼';
  const a=abs(p.z);
  if(p.x< -17.67&&p.x> -25.58&&a<2.64)return '海图室';
  if(p.x> -14.03&&p.x< -6.33&&a<2.21)return '前部机务间';
  if(p.x>3.74&&p.x<12.26&&a<2.071)return '配电间';
  if(p.x>19.23&&p.x<24.63&&a<1.77)return '备品间';
  if(p.x>26.26&&p.x<37&&a<2.84)return '后部值班室';
  return p.x< -15.3?'艏楼甲板':p.x>37?'舰艉甲板':'露天甲板';
 }
 function move(dx,dz,dt){
  if(p.seat||travel)return;
  const n=Math.max(1,Math.ceil(hypot(dx,dz)/.025));
  for(let i=0;i<n;i++){
    if(fits(p.x+dx/n,p.z))p.x+=dx/n;
    if(fits(p.x,p.z+dz/n))p.z+=dz/n;
  }
  const dist=hypot(dx,dz);
  step=T.MathUtils.damp(step,dist>0?1:0,12,dt);
  if(dist>0){
    const phase=walkPhase;walkPhase+=dist*5.36;
    if(Math.floor(phase/PI)!==Math.floor(walkPhase/PI))play('step');
  }
 }
 function tick(dt){
  let changed=false;
  for(const d of doors){
    if(d.t===d.goal)continue;
    const t=clamp(d.t+dt*1.34*(d.goal?1:-1),0,1);
    if(!p.seat&&p.up===d.up&&d.distance(p.x,p.z,t)<.207){d.goal=1-d.goal;continue}
    d.t=t;
    if(d.slide)d.node.position.x=d.x+.51+d.slide*t;
    else d.node.rotation.y=d.angle*t;
    changed=true;
  }
  if(travel){
    const t=travel;
    const u=t.progress=Math.min(1,t.progress+dt/2.65),a=t.down?1-u:u,s=t.s;
    const base=vec(-18.25,6.75,3.12*s),top=vec(-17.56,11.68,3.00*s);
    const path=[t.down?base:t.from,vec(-17.66,6.7,3.018*s),vec(-16.21,11.34,3.018*s),vec(-16.22,11.68,3.018*s),t.down?t.from:top];
    const i=a<.16?0:a<.74?1:a<.84?2:3;
    const ts=[0,.16,.74,.84,1];
    anchor.lerpVectors(path[i],path[i+1],(a-ts[i])/(ts[i+1]-ts[i]));
    anchor.y+=.019*sin(PI*30*a);
    p.yaw=PI;p.pitch=t.down?-.79:.45;
    if(u>=1){
      const dest=t.down?base:top;
      locate(dest.x,dest.z,!t.down,t.down?-s*.32: -s*.43,-.18);
    }
  }
  return changed;
 }
 function eye(){
  if(travel)return anchor;
  if(p.seat)return p.seat.eye;
  return anchor.set(p.x,ground(p.x,p.z,p.up)+1.635+.018*step*sin(walkPhase*2),p.z);
 }
 function label(a){
  if(p.seat)return '起身';
  if(!a)return '';
  return a.title??((a.goal?'关闭':'打开')+' · '+a.zone);
 }
 return {p,doors,chairs,parts,byName,room,options,action,label,sit,rise,move,tick,eye,locate,fits,nearest,get moving(){return !!travel}};
}
