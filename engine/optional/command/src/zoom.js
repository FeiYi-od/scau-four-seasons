// A wheel event only changes intent. Distance, pivot and map scale advance together.
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const ramp=(x,w)=>x<=-w?0:x>=w?x:(x+w)**2/(4*w);
export function smooth(a,b,x){
 const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)
}
export function wheelScale(e){
 const mode=e.deltaMode,dy=e.deltaY;
 if(!Number.isFinite(dy)||!dy)return 1;
 const n=mode===1?dy/3:mode===2?dy*2:dy*(e.ctrlKey?.024:.01);
 return Math.exp(Math.log(1.19)*clamp(n,-3,3))
}
// Analytic critically damped spring in log distance, independent of simulation speed.
// A delayed frame must not consume a whole gesture at once.
export function advance(state,value,target,dt){
 if(value===target||!(value>0&&target>0)){state.velocity=0;return target}
 const h=clamp(dt,0,.04),w=21;
 const error=Math.log(value/target);
 let v=state.velocity||0;
 if(error*v>0)v=0;
 const x=clamp(error,-.63,.63),k=v+w*x,decay=Math.exp(-w*h);
 // Keep the change below 6.2% even after a frame dominated by streaming.
 const step=clamp(x-(x+k*h)*decay,-.06,.06);
 if(Math.abs(error-step)<.00004||Math.abs(step)>=Math.abs(error)){
  state.velocity=0;return target
 }
 state.velocity=(v-w*k*h)*decay;
 return value*Math.exp(-step)
}
// A shortest path in the (ground position, camera distance) half-plane.
// A straight zoom changes distance exponentially. A long lateral move
// automatically rises above intervening blocks before diving to the subject.
// The live rig remains the displayed pose, including on an interruption.
export function createCameraMove(r){
 let move;
 function cancel(){
  if(!move)return;
  if(r.follow===move.follow){r.follow=-1;r.tracking=false}
  move=null
 }
 function start(x,z,d,angle,tilt,follow){
  const from={x:r.x,z:r.z,d:r.d,angle:r.angle,tilt:r.tilt};
  const turn=Math.atan2(Math.sin(angle-r.angle),Math.cos(angle-r.angle));
  const span=Math.hypot(x-r.x,z-r.z);
  const length=Math.acosh(1+(span*span+(d-r.d)**2)/(2*d*r.d));
  const duration=clamp(.21+length*.172+Math.abs(turn)*.071,.24,1.95);
  move={from,x,z,d,tilt,turn,length,duration,elapsed:0,follow};
  r.follow=follow;r.tracking=follow>=0;r.desired=r.d
 }
 function tick(dt,subject){
  if(!move)return false;
  const m=move,a=m.from;
  if(r.follow!==m.follow||r.flight>=0||m.follow>=0&&!subject){cancel();return false}
  const t=smooth(0,1,(m.elapsed+=clamp(dt,0,.04))/m.duration);
  let distance=m.d,k=t;
  if(t<1&&m.length>1e-6){
   const left=Math.sinh((1-t)*m.length)/a.d,right=Math.sinh(t*m.length)/m.d;
   distance=Math.sinh(m.length)/(left+right);
   k=right/(left+right)
  }
  const x=subject?.x??m.x,z=subject?.z??m.z;
  r.x=t===1?x:a.x+(x-a.x)*k;r.z=t===1?z:a.z+(z-a.z)*k;
  r.d=r.desired=distance;r.angle=a.angle+m.turn*t;
  r.tilt=t===1?m.tilt:a.tilt+(m.tilt-a.tilt)*t;
  if(t===1)move=null;
  return true
 }
 return {start,tick,cancel,get active(){return !!move}}
}

// Keep the subject centred without copying each change of weapon bearing.
// Limit automatic orbit only. Pointer-driven turns never pass through here.
export function followTurn(state,error,d,dt){
 const h=clamp(dt,0,.05);
 const influence=1-smooth(28,46,d);
 const demand=clamp(error*2.35,-1.26,1.26)*influence;
 state.rate+=(demand-state.rate)*(1-Math.exp(-9.5*h));
 return state.rate*h*influence
}

export function fieldPitch(d,campus){
 // Smooth the change in pitch near ground level and at the campus overview.
 const high=Math.log(d/17),edge=Math.log(115/17);
 const a=.46*ramp(high,.15);
 return campus?a-.381*ramp(high-edge,.2)+.157*smooth(720,1710,d):a
}
export function fieldFov(d,aspect){
 return 46+3*smooth(16,55,d)+13*smooth(83,195,d)+clamp((1-aspect)*27,0,16)
}
// Horizontal offset of the cursor ray on the original picked plane. Includes
// the look-ahead used by the renderer; no additional scene raycasts per frame.
function offset(d,tilt,point){
 const pitch=clamp(tilt+fieldPitch(d,true),.115,1.545);
 const h=Math.sin(pitch)*d,r=Math.cos(pitch)*d;
 const length=r+Math.min(1.5,d*.085);
 const lens=Math.tan(fieldFov(d,point.aspect)*Math.PI/360);
 const span=Math.hypot(length,h),x=point.x*lens,z=point.y*lens;
 const down=h-length*z;
 if(down<.12*span||h<point.height+.1)return null;
 const k=(h-point.height)/down;
 return [x*k*span,(length+h*z)*k-r]
}
export function shiftPivot(r,from,point){
 if(!point||r.follow>=0||r.flight>=0||r.d===from)return;
 const a=offset(from,r.tilt,point),b=offset(r.d,r.tilt,point);
 if(!a||!b)return;
 let dx=a[0]-b[0],dz=a[1]-b[1];
 const scale=smooth(20,70,Math.sqrt(from*r.d))*Math.min(1,1.6*Math.abs(from-r.d)/(Math.hypot(dx,dz)||1));
 const sn=Math.sin(r.angle),cs=Math.cos(r.angle);
 r.x+=scale*(-cs*dx+sn*dz);r.z+=scale*(sn*dx+cs*dz)
}
export function frameCampus(g,w,h){
 const scale=Math.min((w-64)/3200,(h-58)/1984)*g.mz;
 if(!(scale>0))return;
 const dx=Math.max(0,1600-(w*.5-25)/scale),dz=Math.max(0,992-(h*.5-22)/scale);
 g.mx=dx>0?clamp(g.mx,-dx,dx):0;g.mz0=clamp(g.mz0,-160-dz,-160+dz)
}
export function createMapZoom(g,isCampus){
 let target,anchor,last,flight;
 const state={velocity:0};
 const cancel=()=>{target=last=anchor=flight=null;state.velocity=0};
 function interrupted(){
  return !g.big||last&&(g.mz!==last.m||g.mx!==last.x||g.mz0!==last.z)
 }
 function request(m,p){
  if(interrupted()||flight)cancel();
  const all=isCampus(),min=all?1:.46;
  target=clamp((target||g.mz)/m,min,all?24:4);
  anchor=all?p:null;
  last={m:g.mz,x:g.mx,z:g.mz0}
 }
 // Direct pans and flag clicks take priority over a camera move.
 function frame(x,z,m){
  cancel();
  const far=Math.abs(Math.log(g.mz/m));
  flight={x,z,m,x0:g.mx,z0:g.mz0,from:g.mz,t:0,d:Math.min(.76,.32+far*.13)};
  last={m:g.mz,x:g.mx,z:g.mz0}
 }
 function tick(dt){
  if(!target&&!flight)return false;
  if(interrupted()){cancel();return false}
  if(flight){
   const a=flight,k=smooth(0,1,(a.t+=clamp(dt,0,.04))/a.d);
   g.mz=k===1?a.m:a.from*Math.exp(Math.log(a.m/a.from)*k);
   // A landmark stays on screen while leaving an edge at high zoom.
   const f=k===1?1:Math.abs(a.m-a.from)<.001?k:(1/g.mz-1/a.from)/(1/a.m-1/a.from);
   g.mx=a.x0+(a.x-a.x0)*f;
   g.mz0=a.z0+(a.z-a.z0)*f;
   if(k===1)cancel();else last={m:g.mz,x:g.mx,z:g.mz0};
   return true
  }
  const old=g.mz;
  g.mz=advance(state,old,target,dt);
  if(target===1&&isCampus()&&old>1){
   // Leave both edges visible at minimum scale.
   const w=(1-1/g.mz)/(1-1/old);
   g.mx=g.mz===1?0:g.mx*w;g.mz0=(g.mz0+160)*w-160
  }else if(anchor){
   const k=1-old/g.mz;
   g.mx=clamp(g.mx+(anchor.x-g.mx)*k,-1598,1598);
   g.mz0=clamp(g.mz0+(anchor.z-g.mz0)*k,-1150,830)
  }
  if(g.mz===target)cancel();
  else last={m:g.mz,x:g.mx,z:g.mz0};
  return true
 }
 return {request,tick,cancel,frame,get whole(){
  return g.big&&(flight?flight.m===1:g.mz<=1.012&&Math.abs(g.mx)<10&&Math.abs(g.mz0+160)<9)
 }}
}

// Lifting a finger after pinching must never dispatch an order.
export function pinchGesture(apply){
 const fingers=new Map();
 let multi=false,gap=0;
 function begin(e){
  if(e.pointerType!=='touch')return false;
  fingers.set(e.pointerId,[e.clientX,e.clientY]);
  if(fingers.size<2)return multi;
  multi=true;
  if(fingers.size===2){
   const [a,b]=fingers.values();
   gap=Math.hypot(a[0]-b[0],a[1]-b[1])
  }
  return true
 }
 function move(e){
  if(!fingers.has(e.pointerId))return false;
  fingers.set(e.pointerId,[e.clientX,e.clientY]);
  if(!multi)return false;
  if(fingers.size===2){
   const [a,b]=fingers.values(),next=Math.hypot(a[0]-b[0],a[1]-b[1]);
   if(gap>=12&&next>=12)apply(clamp(gap/next,.35,2.8),(a[0]+b[0])/2,(a[1]+b[1])/2);
   gap=next
  }
  return true
 }
 function end(e){
  if(!fingers.delete(e.pointerId))return false;
  const used=multi;
  if(!fingers.size)multi=false;
  gap=0;
  return used
 }
 function clear(){fingers.clear();multi=false;gap=0}
 return {begin,move,end,clear}
}
