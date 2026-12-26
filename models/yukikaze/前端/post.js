// SPDX-License-Identifier: MIT
import * as T from 'three';

const v=(...n)=>new T.Vector3(...n);
const {clamp,smoothstep}=T.MathUtils;
const world=o=>o.getWorldPosition(v());
const unit=(a,b)=>b.clone().sub(a).normalize();
const up=v(0,1,0);

// The walking deck owns the return position. The moving carriage owns the
// seated camera. No view selector, model picker or travel target grants a seat.
export function makePost({rigs,rig,deck,play}){
 const p=deck.p;
 let gun=null,phase='ashore',t=0,third=false,origin,facing,entering=false;
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 const markers=rigs.map(r=>({gun:r,id:r.id,title:(r.main?'打开炮门':'坐上')+' · '+r.title}));
 function option(){
   if(gun||deck.moving||p.seat)return null;
   let best=null,score=-Infinity;
   for(const m of markers){
     const r=m.gun;
     if(!deck.gunHere(m.id))continue;
     const a=world(r.Access),c=world(r.yaw);
     // A landing is on the walkable side of the loading gate. On returning
     // after a traverse, the interaction point follows the carriage.
     if(Math.hypot(p.x-a.x,p.z-a.z)>2.11)continue;
     const landing=deck.gunLanding(m.id);
     const atGate=landing&&Math.hypot(p.x-landing.x,p.z-landing.z)<.52;
     const d=Math.hypot(p.x-a.x,p.z-a.z);
     const dist=Math.hypot(p.x-c.x,p.z-c.z);
     const dx=c.x-p.x,dz=c.z-p.z;
     const toward=(-Math.cos(p.yaw)*dx+Math.sin(p.yaw)*dz)/(dist||1);
     const toDoor=(-(a.x-p.x)*Math.cos(p.yaw)+(a.z-p.z)*Math.sin(p.yaw))/(d||1);
     if(!atGate&&(d>(r.main?1.36:1.28)||dist>(r.main?4.02:2.78)))continue;
     if(Math.max(toward,toDoor)<.22)continue;
     const rank=(atGate?3:0)+toward-.4*d;
     if(rank>score){score=rank;best=m}
   }
   return best;
 }
 function change(next){phase=next;t=0}
 function enter(r){
   if(!r||option()?.gun!==r)return false;
   gun=r;third=false;entering=false;
   origin=deck.eye().clone();
   facing=v(-Math.cos(p.yaw)*Math.cos(p.pitch),Math.sin(p.pitch),Math.sin(p.yaw)*Math.cos(p.pitch));
   change(r.main?'opening':'sitting');play(r.main?'door':'sit');
   rig.mount(r);
   return true;
 }
 function exit(){
   if(!gun)return;
   if(gun.Hatch)gun.Hatch.rotation.y=0;
   rig.dismount();
   if(gun.main&&!deck.fits(p.x,p.z,p.level)){
     const door=deck.gunLanding(gun.id);
     if(door)deck.locate(door.x,door.z,door.level,door.yaw,door.pitch);
   }
   gun=null;third=false;entering=false;
   change('ashore');
 }
 function action(){
   if(phase==='gate'||phase==='boarding'){if(phase==='boarding'){entering=true;return}entering=true;play('step');change('boarding')}
   else if(phase==='inside'){play('sit');change('sitting')}
   else if(phase==='seated'||phase==='opening')return 'leave';
 }
 function update(dt,ahead){
   if(!gun||phase==='seated')return;
   const speed=reduced.matches?8:1;
   if(phase==='opening'){
     t=clamp(t+dt*speed/1.07,0,1);
     gun.Hatch.rotation.y=smoothstep(t,.42,1)*Math.PI*.5;
     if(t===1)change('gate');
   }else if(phase==='gate'&&ahead>0){
     change('boarding');entering=false;play('step');
   }else if(phase==='boarding'){
     t=clamp(t+dt*speed*(entering?1:ahead)/.87,0,1);
     if(t===1)change('inside');
     else if(t===0&&!entering&&ahead<0)change('gate');
   }else if(phase==='sitting'){
     t=clamp(t+dt*speed/(gun.main?.68:.46),0,1);
     if(gun.Hatch)gun.Hatch.rotation.y=(1-smoothstep(t,0,1))*Math.PI*.5;
     if(t===1)change('seated');
   }
 }
 function view(camera,asp,zoom){
   const r=gun,eye=world(r.Eye),aim=v(-1,0,0).transformDirection(r.bars[0].tip.matrixWorld);
   const dir=aim.clone();dir.y=0;dir.normalize();
   if(phase==='seated'&&third){
     const mid=v();
     for(const b of r.bars)mid.add(world(b.pitch));
     mid.divideScalar(r.bars.length);
     const back=r.main?3.85:r.bars.length===3?(r.id==='A02'||r.id==='A03'?1.54:2.16):.98;
     camera.position.copy(mid).addScaledVector(dir,-back);
     camera.position.y=world(r.yaw).y+(r.main?3.85:r.bars.length===3?2.35:1.86);
     camera.lookAt(mid.addScaledVector(aim,r.main?15:r.bars.length>1?5.7:3.83));
     return (asp<1?81:62)/zoom;
   }
   const pos=eye.clone(),look=aim.clone(),k=smoothstep(t,0,1);
   if(phase!=='seated'){
     if(r.main){
       const landing=world(r.Access).addScaledVector(up,1.58),inside=world(r.Ingress);
       const approach=unit(landing,inside);
       if(phase==='opening'||phase==='gate'){
         const amount=phase==='gate'?1:k;
         pos.copy(origin).lerp(landing,smoothstep(amount,0,.42));
         look.copy(facing).lerp(approach,amount);
       }else if(phase==='boarding'){
         // Approach along the outside of the armour, then pass the sill.
         pos.copy(landing).lerp(inside,smoothstep(t,0,1));
         look.copy(approach).lerp(aim,smoothstep(t,.52,1));
       }else if(phase==='inside')pos.copy(inside);
       else pos.copy(inside).lerp(eye,k);
     }else{
       pos.copy(origin).lerp(eye,k);pos.y+=.17*Math.sin(Math.PI*k);
       look.copy(facing).lerp(aim,k);
     }
   }
   camera.position.copy(pos);camera.lookAt(pos.add(look));
   return (asp<1?85:69)/zoom;
 }
 function prompt(){
   return {opening:'开门中',gate:'走进炮塔',boarding:'进入炮塔',inside:'坐上炮手席',sitting:'入座中',seated:'离开炮位'}[phase];
 }
 return {enter,exit,update,view,option,action,prompt,
   select(outside){if(phase==='seated')third=outside},
   get gun(){return gun},get seated(){return phase==='seated'},get phase(){return phase},get third(){return third}};
}
