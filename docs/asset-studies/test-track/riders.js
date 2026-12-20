// SPDX-License-Identifier: GPL-3.0-only
import {Quaternion,Vector3} from 'three';
import {createAvatar} from 'wushan-avatar';
import {motion} from './drive.js';
import {makeBoarder} from './boarding.js';
import {entrances} from './entrances.js';
import {brace} from './support.js';
import {makeBelt} from './belt-motion.js';

// At most eight simultaneous riders on this four-stop service. The same
// avatars and the engine's wardrobe are reused across successive trips.
const clothes=['kapok','court','mist','pine','sprig','varsity','home','relay'];
const up=new Vector3(0,1,0),tilt=new Vector3(0,0,1);
// Seated passengers move their gaze independently. Delay a glance towards
// the window and let the head yield a little to a turn without moving the belt.
function lookAround({rig},r,time,car){
  const phase=.86*time+r.id*2.39;
  const side=r.seat.position.x>0?-1:1;
  const turn=side*(.04+.27*Math.max(0,Math.sin(phase*.68))**3)+.026*Math.sin(phase*1.6);
  const lean=.012*Math.sin(phase)+.052*Math.tanh(car.steer*car.v);
  const look=new Quaternion().setFromAxisAngle(up,turn).multiply(new Quaternion().setFromAxisAngle(tilt,lean));
  look.slerp(new Quaternion(),Math.max(0,(1-r.strap)/.12));
  const neck=new Quaternion().slerp(look,.45);
  rig.neck.quaternion.premultiply(neck);
  rig.head.position.sub(rig.neck.position).applyQuaternion(neck).add(rig.neck.position);
  rig.head.quaternion.premultiply(look);
}

export async function makeRiders(bus,node,run,belts){
  const data=Uint8Array.from(atob(__PLAYER__),ch=>ch.charCodeAt(0)).buffer;
  const board=makeBoarder(bus,node),openStep=entrances(bus,node);
  const poseBelts=belts.map(({anchor},i)=>makeBelt(bus,node,anchor,i));
  const pool=clothes.map((outfit,i)=>{
    const avatar=createAvatar(data);
    avatar.setOutfit(outfit);
    // Stow the shoulder bag before boarding so it cannot cover the latch.
    const sling=avatar.root.getObjectByName('canvas-sling');
    if(sling)sling.visible=false;
    avatar.root.name='ShuttleRider'+i;
    avatar.root.visible=false;bus.add(avatar.root);
    return {avatar,rider:null,near:false};
  });
  await Promise.all(pool.map(p=>p.avatar.ready));
  // The path has a 115 mm kerb outside the lane. Project from the actual
  // stopping pose, including a slightly angled manual arrival.
  function heightAt(x,z){
    const car=run.car;
    return Math.abs(car.x+x*Math.cos(car.a)+z*Math.sin(car.a))>28.2?.115:0;
  }
  function draw(dt,time,view,driver){
    // Staggered groups wait at their own entrances. Walk clear of the
    // vehicle after the last step instead of disappearing at the sill.
    openStep(run.riders);
    const busy=run.busy,actors=new Set(run.riders);
    if(busy)for(const a of busy.actions){
      if(!a.out&&busy.t>=busy.dwell&&!a.started)actors.add(a.r);
      if(a.out&&a.done&&busy.t-a.cleared<motion.clearance)actors.add(a.r);
    }
    for(const p of pool){
      if(p.rider&&!actors.has(p.rider)){
        p.avatar.root.visible=false;p.rider=null;
      }
    }
    for(const r of actors){
      if(pool.some(p=>p.rider===r))continue;
      const free=pool.find(p=>!p.rider);
      if(!free)throw Error('乘客数超过本班次上限');
      free.rider=r;
    }
    for(const p of pool){
      const r=p.rider;
      if(!r||run.riders.includes(r))continue;
      const a=busy.actions.find(a=>a.r===r),actor=p.avatar;
      if(p.near)actor.firstPerson(p.near=false);
      actor.root.visible=true;
      if(!a.out){
        board(actor,r.seat,-.5,dt,time,false,heightAt);
      }else{
        const gate=node(r.seat.userData.entry).position;
        // Follow the corrected footpath, including the offset at the windscreen.
        if(a.sidewalkZ===undefined){
          board(actor,r.seat,-.5,dt,time,true,heightAt);
          a.sidewalkZ=actor.root.position.z;
        }
        const t=busy.t-a.cleared,side=gate.z<0?-1:1;
        const theta=Math.min(1,t/.53)*side*.62;
        const x=gate.x-1.31-1.62*(t-.11*(1-Math.exp(-t/.11)));
        const z=a.sidewalkZ+Math.sin(theta)*t*1.18;
        const yaw=Math.PI/2+theta;
        actor.root.position.set(x,heightAt(x,z),z);actor.root.rotation.y=yaw;
        actor.update({dt,time,yaw,action:'free',speed:1.7*Math.min(t/.26,1),strafe:0,
          grounded:true,vertical:0,charge:0,release:0,steer:0,pitch:0,carry:null,held:null,ride:null});
      }
    }
    for(const [i,unit] of belts.entries()){
      const slot=i&&pool.find(p=>p.rider?.seat===unit.anchor&&run.riders.includes(p.rider));
      const actor=i?slot?.avatar:driver;
      const state=i?slot?.rider:run.driver;
      if(slot){
        const near=(view===3&&(run.personal?state===run.personal:i===6)||view===4&&i===1)&&state.board===1;
        if(slot.near!==near)actor.firstPerson(slot.near=near);
        actor.root.visible=true;
        board(actor,unit.anchor,state.board,dt,time,state.leaving,heightAt);
        brace(actor,unit.anchor,state.board,state.leaving);
        if(state.board===1&&state.strap>.88)lookAround(actor,state,time,run.car);
      }
      const seated=state?.board===1;
      const release=state?.leaving||(run.adjust&&run.adjust.r===state&&!run.adjust.closing);
      unit.actor=actor;
      unit.stats=poseBelts[i](seated?actor:null,state?.strap||0,seated,!!release);
    }
  }
  return draw;
}
