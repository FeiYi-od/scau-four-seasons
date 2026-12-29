// Purely visual springs. The simulation and the swept hull stay in the
// navigation frame. Integrate in simulation time so a paused replay is still.
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const step=(q,k,v,goal,rate,damping,h)=>{
 q[v]+=(rate*rate*(goal-q[k])-2*damping*rate*q[v])*h;
 q[k]+=q[v]*h
};
export function suspension(obj,u,time,basePitch,baseRoll,enabled=true){
 let q=obj.suspension;
 const t=time-(q?.time??time);
 if(!enabled||!q||t<0||t>.36||Math.hypot(u.x-q.x,u.z-q.z)>4){
  return obj.suspension={pitch:basePitch,roll:baseRoll,dp:0,dr:0,heave:0,dh:0,
   x:u.x,z:u.z,time,flash:u.flash||0,v:u.v,yaw:u.yaw,shots:u.shots,acc:0,turn:0}
 }
 if(t<1e-5)return q;
 const fast=1-Math.exp(-t*8),yaw=u.yaw-q.yaw;
 q.acc+=(clamp((u.v-q.v)/t,-16,12)-q.acc)*fast;
 q.turn+=(clamp(Math.atan2(Math.sin(yaw),Math.cos(yaw))*u.v/t,-7,7)-q.turn)*fast;
 if(u.shots>q.shots||u.flash>.04&&u.flash>q.flash+.025){
  const d=u.gun-u.yaw,k=u.k===1?.5:u.k===3?.22:.09;
  q.dp-=k*Math.cos(d);q.dr+=k*Math.sin(d);q.dh-=k*.48
 }
 const n=Math.ceil(t*105),dt=t/n,p=basePitch-q.acc*.0024,r=baseRoll+q.turn*.004;
 for(let i=0;i<n;i++){
  step(q,'pitch','dp',p,14,.68,dt);step(q,'roll','dr',r,16,.72,dt);
  step(q,'heave','dh',0,19,.63,dt)
 }
 q.time=time;q.v=u.v;q.yaw=u.yaw;q.shots=u.shots;q.flash=u.flash||0;q.x=u.x;q.z=u.z;
 return q
}
