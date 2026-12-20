// SPDX-License-Identifier: GPL-3.0-only
import {Matrix4,Quaternion,Raycaster,Vector2,Vector3} from 'three';

// Focus the camera on the actual ink. Every target is in vehicle coordinates
// so it stays steady as the shuttle turns, pulls away or stops.
export function fareCard({node,el,cam,canvas,view,seatNumber}){
  const bus=node('Zijing.04'),hud=el('hud');
  const cards=['Fare.Paper.fare_white','Fare.Sticker.fare_blue'].map(node);
  const centers=Array.from({length:16},(_,i)=>{
    const g=node('Fare.QR'+String(i+1).padStart(2,'0')+'.fare_ink').geometry;
    g.computeBoundingBox();
    return g.boundingBox.getCenter(new Vector3());
  });
  let current=0,goal=0,amount=0,start;
  function toggle(id){
    if(goal)goal=0;
    else {
      goal=current=id||seatNumber()||(view()===3?6:1);
      if(![1,3,4].includes(view()))amount=1;
    }
    hud.classList.toggle('reading',!!goal);
    canvas.style.cursor=goal?'zoom-out':'';
  }
  function close(){if(goal)toggle()}
  el('fareClose').onclick=close;
  const ray=new Raycaster(),mouse=new Vector2();
  canvas.addEventListener('pointerdown',e=>{
    start=e.button===0&&e.isPrimary?[e.clientX,e.clientY,e.pointerId]:null;
  });
  canvas.addEventListener('pointercancel',()=>{start=null});
  canvas.addEventListener('pointerup',e=>{
    const tap=start;start=null;
    if(!tap||tap[2]!==e.pointerId||Math.hypot(e.clientX-tap[0],e.clientY-tap[1])>7)return;
    if(goal)return close();
    const seat=pick(e);
    if(seat)toggle(seat);
  });
  canvas.addEventListener('pointermove',e=>{
    if(!goal&&!e.buttons&&e.pointerType==='mouse')canvas.style.cursor=pick(e)?'zoom-in':'';
  });
  function pick(e){
    if(![1,3,4].includes(view()))return;
    // Include the white gaps between the dark modules and the adjacent seat badge.
    const r=canvas.getBoundingClientRect();
    mouse.set(2*(e.clientX-r.left)/r.width-1,1-2*(e.clientY-r.top)/r.height);
    ray.setFromCamera(mouse,cam);ray.near=cam.near;ray.far=1.45;
    const hit=ray.intersectObjects(cards,false)[0];
    if(!hit)return;
    const p=hit.object.worldToLocal(hit.point);
    let best=0,dist=Infinity;
    centers.forEach((c,i)=>{
      const d=c.distanceToSquared(p);
      if(d<dist){best=i+1;dist=d}
    });
    return best;
  }
  const target=new Vector3(),eye=new Vector3(),up=new Vector3();
  const end=new Quaternion(),basis=new Matrix4();
  function frame(dt){
    if(!current)return;
    amount=Math.max(0,Math.min(1,amount+(goal?1:-1)*dt/.35));
    if(!goal&&(!amount||![1,3,4].includes(view()))){current=0;amount=0;return}
    const t=amount*amount*(3-2*amount);
    const flat=current===1,sign=current>=14?1:-1;
    const space=Math.max(0,Math.min(1,(cam.aspect-.76)/.6));
    target.copy(centers[current-1]);
    // Frame the whole placard in landscape, and favour the code in portrait.
    target.x-=sign*.037*space;
    eye.copy(target);
    if(flat){eye.y+=.215;up.set(0,0,1)}
    else {eye.z+=sign*.215;up.set(0,1,0)}
    bus.localToWorld(eye);bus.localToWorld(target);
    up.transformDirection(bus.matrixWorld);
    end.setFromRotationMatrix(basis.lookAt(eye,target,up));
    cam.position.lerp(eye,t);
    cam.quaternion.slerp(end,t);
    const height=Math.max(.14,(.103+.08*space)/cam.aspect);
    cam.fov+=(2*Math.atan(height/.43)*180/Math.PI-cam.fov)*t;
    cam.near=.06;
    cam.updateProjectionMatrix();
  }
  function reset(){close();current=amount=0}
  return {frame,close,reset,toggle,get seat(){return goal}};
}
