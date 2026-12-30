import {portable} from './terrainStock.js';
import {PROJECTS} from './fieldworks.js';
import {equipment} from './sim.js';

// Select from the local seat's snapshot only. A remembered marker is an
// aiming aid, never an authority to hit what's behind it.
export const canClear=(u,t)=>u&&u.t===t&&!u.dead&&!u.out&&!u.hidden&&!u.aa&&(u.k===1||u.k===3);
export const worksIn=s=>(s.obstacles||[]).concat((s.sites||[]).filter(b=>b.built));
export function nearbyWork(s,x,z,sc){
 const max=9/Math.max(.12,sc);
 let d=Infinity,best;
 for(const b of worksIn(s)){
  const a=Math.abs(x-b.x),c=Math.abs(z-b.z);
  const dist=Math.hypot(Math.max(0,a-b.dx),Math.max(0,c-b.dz));
  const score=dist+.01*(a+c);
  if(dist<max&&score<d){d=score;best=b}
 }
 return best
}
export function reach(g,b){
 const d=u=>Math.hypot(u.x-b.x,u.z-b.z);
 const units=g.selected.map(i=>g.s.u[i]).filter(v=>canClear(v,g.team));
 return units.some(v=>d(v)<=equipment[v.k].range)
}
export function workLabel(b){
 return (b.damaged?'破损 · ':'')+((b.team<0?portable:PROJECTS)[b.kind]?.name||'地面障碍')
}
export function drawObstacles(c,g,pt,sc,w,h,hover){
 const arm=g.mode==='breach',s=g.s;
 if(!arm&&sc<.68)return;
 const [ox,oy]=pt(0,0),hot=hover&&(!g.mode||arm)&&nearbyWork(s,(hover[0]-ox)/sc,(hover[1]-oy)/sc,sc);
 c.save();
 if(arm){
  c.lineWidth=1.2;c.setLineDash([5,4]);
  for(const i of g.selected){
   const u=s.u[i];if(!canClear(u,g.team))continue;
   const [x,y]=pt(u.x,u.z);
   c.strokeStyle='#f1d79480';c.beginPath();c.arc(x,y,equipment[u.k].range*sc,0,2*Math.PI);c.stroke()
  }
  c.setLineDash([])
 }
 for(const b of s.obstacles||[]){
  const [x,y]=pt(b.x,b.z);
  if(x<-20||x>w+20||y<-20||y>h+20)continue;
  const focus=b===hot;
  const scale=Math.max(arm?1.8:1.1,sc);
  const a=Math.max(1.3,b.dx*scale),r=Math.max(1.3,b.dz*scale);
  c.lineWidth=1.35;c.fillStyle=focus?'#fff9d7':arm&&!reach(g,b)?'#a9a894':b.damaged?'#cba393':b.road?'#edb17e':'#e0c493';c.strokeStyle='#101c19';
  c.fillRect(x-a,y-r,a*2,r*2);c.strokeRect(x-a,y-r,a*2,r*2);
  if(arm||focus){
   c.beginPath();c.arc(x,y,Math.max(7,a+2,r+2),0,Math.PI*2);
   c.strokeStyle=focus?'#fff6c9':'#ffc677a8';c.stroke()
  }
 }
 if(hot){
  const b=hot,[x,y]=pt(b.x,b.z);
  const desc=b.team===g.team?'我的工事 · 在工事面板管理':arm?(reach(g,b)?'点击指定 · 需弹道畅通':'超出射程，先调动车辆'):'坦克或支援车 · G 破障';
  const line=workLabel(b)+'   耐久 '+Math.ceil(b.hp);
  c.font='bold 12px "Microsoft YaHei",sans-serif';
  const tw=Math.ceil(Math.max(c.measureText(desc).width,c.measureText(line).width))+22;
  const tx=Math.max(5,Math.min(w-tw-6,x+16)),ty=Math.max(6,Math.min(h-52,y-53));
  c.fillStyle='#111e1af5';c.fillRect(tx,ty,tw,46);c.fillStyle='#e5c292';c.fillRect(tx,ty,3,46);
  c.textAlign='left';c.textBaseline='middle';c.fillText(line,tx+10,ty+13);
  c.fillStyle='#ecf5eb';c.font='12px "Microsoft YaHei",sans-serif';c.fillText(desc,tx+10,ty+32)
 }
 c.restore();return !!hot
}
