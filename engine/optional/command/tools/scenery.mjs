// SPDX-License-Identifier: MIT
// Deterministic exercise props. Re-evaluate the actual floor, width and
// approach on every build. Never add anything to the campus world itself.
import {inspect} from '../src/earthworks.js'
import {obstacle} from '../src/terrainStock.js'

export function exerciseScenery(P,{x0,z0,w,cost},{linePoints,gates,layout}){
 const paved=(x,z)=>{const n=cost[(Math.round(z)-z0)*w+Math.round(x)-x0]&63;return n>0&&n<=22};
 const len=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
 function clearRoad(b){
  // A neighbouring 5 m strip and its approaches must fit a moving chassis.
  const dx=b.turn?1:0,dz=1-dx;
  for(const side of [-1,1]){
   const a=b.x+side*dx*4.8,c=b.z+side*dz*4.8;
   if(P.segment(a-dz*8,c-dx*8,a+dz*8,c+dx*8,1.65)&&
      P.segment(a-dz*6+dx*.65,c-dx*6+dz*.65,a+dz*6+dx*.65,c+dx*6+dz*.65,1.65))return true
  }
  return false
 }
 function make(points,origins){
  const keep=origins.flat().map(([x,z])=>({x,z}));
  const zones=points.map(([x,z],i)=>({x,z,i})),s={u:[],zones,damage:[],sites:[]};
  const out=[];
  for(const target of zones){
   const i=target.i,A=target.x,B=target.z;
   const wide=points===linePoints&&i===8;
   const bridge=points===linePoints?i===7:i===5;
   const set=[];
   function safe(kind,x,z,turn,road){
    const b=obstacle(P,kind,x,z,turn,-1-out.length,i,road);
    if(!P.clear(x,z,.9)||keep.some(k=>len(k,b)<14)||s.sites.some(o=>len(o,b)<7))return;
    if((road||P.clear(x,z,1.15))&&!clearRoad(b))return;
    if(inspect(P,s,b))return;
    for(const sign of [-1,1])for(const k of [-1,0,1]){
     const u=x+(turn?sign*b.dx:k*b.dx),v=z+(turn?k*b.dz:sign*b.dz);
     if(Math.abs(P.height(u,v)-b.y)>.155)return
    }
    return b
   }
   function add(b){
    s.sites.push(b);set.push(b);out.push([i,b.kind,b.x,b.z,b.turn,+b.road])
   }
   if(wide){
    // Existing match props around the play area. Leave the centre mark,
    // the running circuit and the full height of both entrances open.
    for(const [kind,dx,dz,turn] of [['sand',-18,-12,1],['crates',-25,-17,0],['sand',13,18,1],
     ['crates',20,25,0],['barricade',6,-25,1],['debris',-7,23,1],['sand',-31,11,0],
     ['crates',30,-7,1],['sand',-47,-21,1],['debris',-45,37,0],['crates',45,11,1],['barricade',38,-36,0]]){
     const b=safe(kind,A+dx,B+dz,turn,false);if(b)add(b)
    }
    // A few distinct groups of props at the outside of the open space.
    // Keep them clear of both reinforcement pads and the approach lanes.
    for(const [kind,dx,dz,turn] of [['barricade',-35,-29,1],['debris',-39,-34,0],
     ['crates',-54,42,1],['sand',-45,46,0],['sand',21,-48,1],['crates',13,-51,0],
     ['barricade',8,63,0],['debris',19,62,0],['debris',26,11,1]]){
     const b=safe(kind,A+dx,B+dz,turn,false);if(b)add(b)
    }
   }
   function choose(kind,road,min,max,seed){
    let best=-1e6,b;
    for(let j=0;j<270;j++){
     const a=(seed*11.921+j*2.399963),r=min+((j*7.132+seed*.93)%(max-min));
     const x=Math.round(A+r*Math.cos(a)),z=Math.round(B+r*Math.sin(a));
     if(paved(x,z)!==road)continue;
     let turn=(j+seed)&1;
     if(road){
      const horizontal=Number(paved(x-6,z))+Number(paved(x+6,z));
      const vertical=Number(paved(x,z-6))+Number(paved(x,z+6));
      if(Math.max(horizontal,vertical)<2)continue;
      turn=horizontal>vertical?0:vertical>horizontal?1:turn;
      if(!P.clear(x,z,1.65))continue
     }
     const p=safe(kind,x,z,turn,road);if(!p)continue;
     const room=Math.min(24,...set.map(v=>len(p,v)));
     const rating=room*.66+(P.segment(x,z,A,B,.4)?7:0)+(road?4:0)+
       Math.max(-5,4-Math.abs(r-(min+max)/2)*.16)+(j%7)*.4;
     if(rating>best){best=rating;b=p}
    }
    if(b)add(b)
   }
   if(!wide){
    const types=['sand','crates','debris'];
    for(let k=0;k<(bridge?2:3);k++)
     choose(types[(i+k)%3],false,bridge?50:k===2?32:15,bridge?96:k===2?52:28,i*11+k)
   }
   for(let k=0;k<2;k++)choose(k?(i%4===1?'stop':'debris'):'barricade',true,bridge?64:37,bridge?152:115,i*31+5+k)
  }
  return out
 }
 return {breakthrough:make(linePoints,gates),conquest:make(layout.points,layout.spawns)}
}
