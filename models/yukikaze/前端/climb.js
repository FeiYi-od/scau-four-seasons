// SPDX-License-Identifier: MIT
// All coordinates in the ship's Y-up frame. Landing anchors are feet, never
// elevated camera targets. A level is only changed after the last rung.
import {Vector3} from 'three';
const {PI,hypot,cos,sin,abs,atan2}=Math;
const v=(x=0,y=0,z=0)=>new Vector3(x,y,z);
export const levelName=l=>typeof l==='boolean'?(l?'bridge':'deck'):l;
export const rooms={
  engine:'前部机务间顶',power:'配电间顶',aft:'后部值班室顶',stores:'备品间顶',
  roof:'操舵室顶',foreLow:'前桅下平台',foreHigh:'前桅瞭望台',
  aftLow:'后桅围台',aftHigh:'后桅信号台',aaP:'左舷防空炮台',aaS:'右舷防空炮台',
  tailP:'左后防空炮台',tailS:'右后防空炮台',M1:'舰艏主炮顶',M2:'舰艉主炮顶'
};
const circles={
  aaP:[7.23,3.511,6.34,.95,1.39],aaS:[7.23,-3.511,6.34,.95,1.39],
  tailP:[33.11,1.642,5.81,.95,1.39],tailS:[33.11,-1.642,5.81,.95,1.39],
  aftLow:[24.18,0,13.105,.346,.759],aftHigh:[24.286,0,19.477,.147,.394]
};
const gunLevels={A02:'aaP',A03:'aaS',A04:'tailP',A05:'tailS'};
export const gunLevel=id=>gunLevels[id]||'deck';
const face=(x,z)=>atan2(z,-x);
const angle=(a,b,t)=>a+t*atan2(sin(b-a),cos(b-a));
const smooth=t=>t*t*(3-2*t);
export function access(get){
 const upper={};
 for(const id of ['M1','M2']){
   const frame=get('Rig_'+id+'_Yaw');
   upper[id]={frame,h:frame.getWorldPosition(v()).y+2.396};
 }
 function height(level){
   return upper[level]?.h??circles[level]?.[2];
 }
 function free(x,z,level){
   if(upper[level]){
     const p=upper[level].frame.worldToLocal(v(x,height(level),z));
     return p.x>=-.78&&p.x<=2.01&&abs(p.z)<1.36;
   }
   const [a,b,,min,max]=circles[level],r=hypot(x-a,z-b);
   if(level==='aftHigh')return r>min&&abs(x-a)<.30&&abs(z)<.34;
   return r>=min&&r<=max;
 }
 return {free,height,upper};
}
export function getRoutes(access,ground,nearest){
 const ports=[];
 function link(name,low,high,start,end,bearing,path=[],s=0,stair=false){
   const pair=[];
   for(const down of [false,true]){
     const level=down?high:low;
     const [x,z]=down?end:start;
     const [px,pz]=nearest(x,z,level,.74);
     const entry={level,x:px,z:pz,y:ground(px,pz,level),down,s,ladder:true,stair,
       yaw:down?bearing+PI:bearing,name,title:(down?'下':'上')+(stair?'楼梯':'梯')+' · '+name,
       center:()=>v(px,entry.y+1.3,pz)};
     ports.push(entry);pair.push(entry);
   }
   const [a,b]=pair;
   if(low==='deck'&&high==='bridge'&&s){
     // The wing flights reverse at the upper landing. The length of the
     // timber handrail forms the approach, not a point behind the player.
     a.wing=b.wing=true;b.yaw=PI;
   }else{
     // Face the first downward segment, including the turns around mast
     // baskets where the upper and lower mouths face the same direction.
     const [x,,z]=path.at(-1);
     if(hypot(x-b.x,z-b.z)>.24)b.yaw=face(x-b.x,z-b.z);
   }
   a.other=b;b.other=a;
   a.path=path;b.path=[...path].reverse();
 }
 for(const s of [-1,1]){
   const tag=s>0?'左':'右',side=s>0?'P':'S',inward=-s*PI/2;
   link(tag+'舷舰桥','deck','bridge',[-18.25,3.12*s],[-17.32,3.075*s],PI,
     [[-17.76,5.12,3.018*s],[-16.188,10.05,3.018*s],[-16.74,10.05,3.075*s]],s);
   link(tag+'舷后楼梯','deck','aft',[39.08,s*2.726],[36.72,s*2.55],0,
     [[38.795,2.85,s*2.726],[37.055,4.994,s*2.726]],s,true);
   for(const [x,y,level,name] of [[-13.2,2.386,'engine','机务间'],[5,2.386,'power','配电间'],[27.41,3.031,'aft','值班室']]){
     const z=s*(y+.41),edge=x===5?x-.278:x;
     link(tag+'舷'+name,'deck',level,[x,z],[x,s*(y-.53)],inward,
       [[x,2.95,z],[edge,ground(x,z,level)-.784,z],[edge,ground(x,z,level),z]],s);
   }
   link(tag+'舷中部炮台','deck','aa'+side,[9.276,3.511*s],[8.451,3.511*s],0,
     [[9.268,2.95,3.511*s],[9.262,6.34,3.511*s]],s);
   link(tag+'舷后部炮台','deck','tail'+side,[33.1,s*3.557],[33.1,s*2.868],inward,
     [[33.1,2.95,3.487*s],[33.1,5.81,3.487*s]],s);
   link(tag+'舷后部炮台短梯','aft','tail'+side,[35.377,1.646*s],[34.338,1.646*s],0,
     [[35.112,5.134,1.646*s],[34.596,5.741,1.646*s]],s,true);
   link(tag+'舷备品间','deck','stores',[25.388,s*.738],[24.243,s*.738],0,
     [[25.297,2.955,.738*s],[25.294,4.8,.738*s]],s);
 }
 link('舰桥后壁','deck','bridge',[-15.373,0],[-16.391,.471],0,
   [[-15.411,5.23,0],[-15.411,9.998,0],[-15.87,10.05,.27]]);
 link('操舵室顶','bridge','roof',[-20.098,-.741],[-21.16,-1.348],0,
   [[-20.168,10.167,-.741],[-20.168,12.275,-.741],[-20.662,12.275,-1.045]]);
 link('前桅下平台','bridge','foreLow',[-16.843,-.664],[-17.061,-.344],2.52,
   [[-16.336,10.062,-.411],[-15.844,10.137,0],[-15.83,13.48,0],[-16.275,13.48,-.38]]);
 link('前桅瞭望台','foreLow','foreHigh',[-16.976,.387],[-16.987,.483],2.81,
   [[-16.21,13.48,.461],[-15.823,13.545,0],[-15.821,15.861,0],[-16.24,15.859,.429]]);
 link('后桅围台','stores','aftLow',[23.004,0],[23.626,0],PI,
   [[23.106,4.932,0],[23.095,13.105,0]]);
 link('后桅信号台','aftLow','aftHigh',[24.764,0],[24.545,0],PI,
   [[25.125,13.312,0],[25.088,19.474,.138]]);
 // The turret hoods have a pair of side grabs and a rear run of steps.
 for(const [id,{frame,h}] of Object.entries(access.upper)){
   const title=id==='M1'?'舰艏主炮':'舰艉主炮';
   const at=(x,z)=>frame.localToWorld(v(x,0,z));
   const xz=p=>[p.x,p.z];
   for(const s of [-1,1,0]){
     const a=s?at(-.439,s*2.36):at(3.13,0);
     const b=s?at(-.439,s*1.015):at(1.86,0);
     const c=s?at(-.439,s*2.249):at(3.016,0);
     link(title+(s?'侧梯':'后梯'),'deck',id,xz(a),xz(b),face(b.x-a.x,b.z-a.z),
       [[c.x,ground(a.x,a.z,'deck')+.21,c.z],[c.x,h,c.z]]);
   }
 }
 return ports;
}
export function ladderMatch(ports,p,automatic=false,backing=false){
 const items=[];
 const heading=p.yaw+(backing?PI:0);
 for(const a of ports){
   if(a.level!==p.level||backing&&!a.down)continue;
   const dx=a.x-p.x,dz=a.z-p.z,d=hypot(dx,dz);
   const facing=cos(a.yaw-heading);
   if(a.wing){
     // The opening is at x=-17.041. Even a player as far aft as the
     // clearance mask allows (-17.18) is still in front of the steps.
     const z=p.z*a.s;
     const inLane=a.down
       ? z>=2.77&&z<3.21&&p.x>=(automatic?-18.015:-19.23)&&p.x< -17.02
       : z>=2.81&&z<3.49&&p.x>=(automatic?-18.56:-19.23)&&p.x< -17.80;
     if(!inLane||facing<(automatic?.48:.15)&&(automatic||d>.57))continue;
   }else{
     if(d>(automatic?(a.down?.60:.51):1.05))continue;
     if(facing<(automatic?.64:.06)&&(automatic||d>(a.down?.57:.28)))continue;
     // At the upper lip the anchor can be a little behind one's feet.
     // Aim at the actual rungs as well as the centre of the landing.
     const toward=-dx*cos(heading)+dz*sin(heading);
     const [x,,z]=a.path[0];
     const reachesLip=a.down&&-(x-p.x)*cos(heading)+(z-p.z)*sin(heading)>0;
     if(d>.291&&!reachesLip&&toward<d*(automatic?.18:-.2))continue;
   }
   items.push({item:a,score:d-.86*facing});
 }
 return items.sort((a,b)=>a.score-b.score);
}
export function climb(entry,eye,p,auto,play,backing=false){
 const endpoint=a=>v(a.x,a.y+1.635,a.z);
 const points=[eye.clone()];
 // Guide long approaches down the middle of the wing passage before
 // transferring weight to the rungs. Don't snap backwards at the lip.
 if(entry.wing&&p.x<entry.x-.05)points.push(endpoint(entry));
 points.push(...entry.path.map(([x,y,z])=>v(x,y+1.635,z)),endpoint(entry.other));
 const arc=[0];
 for(let i=1;i<points.length;i++)arc.push(arc[i-1]+points[i-1].distanceTo(points[i]));
 const length=arc.at(-1),yaw=p.yaw,pitch=p.pitch;
 const speed=entry.stair?1.61:auto?2.72:1.27;
 const axis=entry.yaw+(backing?PI:0);
 const exitYaw=entry.other.yaw+(backing?0:PI);
 const view=entry.down?-.934:entry.stair?-.29:.506;
 const anchor=points[0].clone();
 let t=0;
 play('step');
 return {name:entry.name,anchor,auto,backing,dir:1,
   advance(dt){
     const before=t;
     t=Math.max(0,Math.min(length,t+dt*speed*(auto?1:this.dir)));
     if(Math.floor(t/.437)!==Math.floor(before/.437))play('step');
     const i=arc.findIndex((x,j)=>j>0&&x>=t);
     const u=(t-arc[i-1])/(arc[i]-arc[i-1]||1);
     anchor.lerpVectors(points[i-1],points[i],u);
     const f=smooth(Math.min(1,t/.46)),last=smooth(Math.min(1,(length-t)/.44));
     anchor.y+=.022*sin(t*14.79)*f*last;
     p.yaw=angle(angle(yaw,axis,f),exitYaw,1-last);
     p.pitch=(pitch+(view-pitch)*f)*last-.173*(1-last);
     if(t===0&&this.dir<0)return {x:points[0].x,z:points[0].z,level:entry.level,yaw,pitch};
     if(t>=length)return {x:entry.other.x,z:entry.other.z,level:entry.other.level,
       yaw:exitYaw,pitch:-.173,arrival:entry.other};
   }
 };
}
