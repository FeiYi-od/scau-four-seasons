import {boundsFor} from './battlefield.js';
// The client previews the same small search as the host. Only the host assigns
// slots, then the ordinary movement queue does reachability and collision checks.
const width=[1.15,1.65,.4,1.4];
export function lineSlots(s,units,o,P){
 const [l,b,r,f]=boundsFor(s.rules);
 const ok=(x,z)=>Number.isFinite(x)&&Number.isFinite(z)&&x>=l&&x<=r&&z>=b&&z<=f;
 const {x,z,x2,z2}=o;
 if(!ok(x,z)||!ok(x2,z2))return [];
 const dx=x2-x,dz=z2-z,length=Math.hypot(dx,dz);
 if(length<4)return [];
 const project=u=>(u.x-x)*dx+(u.z-z)*dz;
 const ordered=units.filter(u=>!u.dead&&!u.out).sort((a,b)=>project(a)-project(b)||a.i-b.i);
 const points=[];
 for(const [index,u] of ordered.entries()){
  const q=ordered.length>1?index/(ordered.length-1):.5;
  const a=x+q*dx,c=z+q*dz;
  let slot;
  for(let j=0;j<49;j++){
   const offset=j?Math.ceil(j/12)*4:0,angle=j*(Math.PI/6)+Math.atan2(dz,dx);
   const X=Math.round((a+Math.sin(angle)*offset)*10)/10,Z=Math.round((c-Math.cos(angle)*offset)*10)/10;
   if(!ok(X,Z)||!P.clear(X,Z,width[u.k])||points.some(p=>p.ok&&(X-p.x)**2+(Z-p.z)**2<54))continue;
   slot={u,x:X,z:Z,ok:true};break
  }
  points.push(slot||{u,x:a,z:c,ok:false})
 }
 return points
}
export function lineOrder(s,t,o,units,P,order,note,log){
 if(!['move','push'].includes(o.action))return 0;
 const targets=lineSlots(s,units,o,P),done=[];
 for(const {u,x,z,ok} of targets){
  if(!ok||!order(s,t,{mode:o.action,ids:[u.i],x,z,queue:o.queue===true,formation:'auto'}))continue;
  s.tasks[u.i]=null;s.plans[u.i]=null;u.evading=false;u.covered=false;
  done.push(u)
 }
 if(done.length)note(s,t,'划线'+(o.action==='push'?'推进':'机动')+' · '+done.length+' / '+targets.length+' 队 · 按地形分配位置',log,done);
 return done.length
}
export function drawFront(c,P,g,pt,d){
 const loc=d.preview;
 if(!loc)return;
 const items=lineSlots(g.s,g.selected.map(i=>g.s.u[i]).filter(Boolean),loc,P);
 const [x,y]=pt(loc.x,loc.z),[a,b]=pt(loc.x2,loc.z2);
 c.save();c.beginPath();c.moveTo(x,y);c.lineTo(a,b);
 c.strokeStyle='#06121c';c.lineWidth=5;c.stroke();
 c.strokeStyle='#afeae9';c.lineWidth=1.6;c.stroke();
 c.textAlign='center';c.textBaseline='middle';c.font='bold 11px "Microsoft YaHei"';
 for(const p of items){
  const [X,Y]=pt(p.x,p.z);
  c.fillStyle=p.ok?'#79e4d2':'#f89072';c.beginPath();c.arc(X,Y,4.5,0,Math.PI*2);c.fill();c.lineWidth=1.5;c.strokeStyle='#051628';c.stroke()
 }
 const xm=(x+a)/2,ym=(y+b)/2-26,n=items.filter(p=>p.ok).length;
 c.fillStyle='#051728ef';c.fillRect(xm-82,ym-12,164,24);
 c.fillStyle=n?'#a0eae6':'#ffab8a';c.fillText(items.length?(loc.action==='push'?'划线推进':'划线机动')+' · '+n+' / '+items.length+' 处可部署':'请在地图内拉长阵线',xm,ym);
 c.restore()
}
