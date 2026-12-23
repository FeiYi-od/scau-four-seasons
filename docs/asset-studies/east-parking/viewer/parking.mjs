/* SPDX-License-Identifier: GPL-3.0-only */
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';

// The axle path matches models/wushan_gates/east_lot_test.py. The door,
// body, wheel and glass meshes stay separate in the vehicle library GLB.
export async function parkingReplay(data,scene) {
 const stream=new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'));
 const raw=await new Response(stream).arrayBuffer();
 const {scene:car}=await new GLTFLoader().parseAsync(raw,'');
 const wheels=[],brakes=[];
 car.traverse(o=>{
   if(!o.isMesh)return;
   o.castShadow=false;o.receiveShadow=true;
   if(o.name.startsWith('wheel'))wheels.push(o);
   if(o.name==='brake'){o.material=o.material.clone();brakes.push(o.material)}
 });
 if(wheels.length!==4)throw Error('车轮分组不完整');
 const box=new T.Box3().setFromObject(car,true);
 const L=2.785, rear=L/2, offset=rear-(box.max.z+box.min.z)/2;
 const parts=[[31-23.55,0],[Math.PI*2.6,-1/5.2],[17.6,0],[Math.PI*2.6,1/5.2],[13.15-7.35-offset,0]];
 const total=parts.reduce((a,p)=>a+p[0],0);
 const root=new T.Group();root.add(car);car.position.z=-rear;scene.add(root);
 root.visible=false;
 // Radial contact shadow follows the moving chassis without rebaking the campus.
 const canvas=document.createElement('canvas');canvas.width=canvas.height=96;
 const ctx=canvas.getContext('2d'),g=ctx.createRadialGradient(48,48,2,48,48,48);
 g.addColorStop(0,'rgba(0,0,0,.73)');g.addColorStop(.68,'rgba(0,0,0,.55)');g.addColorStop(1,'rgba(0,0,0,0)');
 ctx.fillStyle=g;ctx.fillRect(0,0,96,96);
 const shadow=new T.Mesh(new T.PlaneGeometry(3.15,6.25),new T.MeshBasicMaterial({
   transparent:true,map:new T.CanvasTexture(canvas),depthWrite:false}));
 shadow.rotation.x=-Math.PI/2;shadow.position.set(0,.012,-offset);root.add(shadow);
 function at(distance) {
  let x=-2.15,y=31,a=-Math.PI/2,k=0;
  const roll=wheels.map(()=>0);
  for(const [length,turn] of parts) {
   const step=Math.min(length,distance);
   k=turn;
   if(k) {
    x+=(Math.sin(a+k*step)-Math.sin(a))/k;
    y+=(Math.cos(a)-Math.cos(a+k*step))/k;
    a+=k*step;
   } else {x+=step*Math.cos(a);y+=step*Math.sin(a)}
   wheels.forEach((w,i)=>{roll[i]+=step*Math.hypot(1+k*w.position.x,w.name.startsWith('wheelF')?k*L:0)});
   distance-=step;
   if(distance<=0)break;
  }
  root.position.set(x,.005*T.MathUtils.clamp((-4.5-x)/5.1,0,1)-box.min.y,-y);
  root.rotation.y=a-Math.PI/2;
  wheels.forEach((w,i)=>w.rotation.set(-roll[i]/.326,w.name.startsWith('wheelF')?
    Math.atan2(k*L,1+k*w.position.x):0,0,'YXZ'));
 }
 return {root,update(t) {
   // Cruise at about 11 km/h with a two-second run-up and a longer stop.
   const length=17,accel=2,stop=3,v=total/(length-(accel+stop)/2);
   const d=t<accel?v*t*t/(2*accel):t<length-stop?v*(t-accel/2):
     total-v*Math.max(0,length-t)**2/(2*stop);
   at(d);brakes.forEach(m=>m.emissive.set(t>length-stop?0xbe1012:0x000000));
   return t>=length;
 }};
}
