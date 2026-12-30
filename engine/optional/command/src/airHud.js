import {airNames,airStatus} from './aviation.js';
import {mapPoint,where,zoneAt} from './airSupport.js';
import {aaRange,gunRange} from './airCombat.js';
import {objective} from './initiative.js';
import {$} from './dom.js';
import './airHud.css';
const stroke=(c,x,y,X,Y,col,width=1)=>{c.strokeStyle=col;c.lineWidth=width;c.beginPath();c.moveTo(x,y);c.lineTo(X,Y);c.stroke()};
const dot=(c,x,y,r,col,fill)=>{
 c.beginPath();c.arc(x,y,r,0,2*Math.PI);c.lineWidth=1.6;c.strokeStyle=col;
 if(fill){c.fillStyle=fill;c.fill()}c.stroke()
};
function caption(c,x,y,txt,col='#ffda88',fill='#0b1923ee'){
 c.font='bold 11px "Microsoft YaHei",sans-serif';c.textAlign='center';c.textBaseline='middle';
 const w=Math.ceil(c.measureText(txt).width)+12;
 c.fillStyle=fill;c.fillRect(x-w*.5,y-9,w,18);c.fillStyle=col;c.fillText(txt,x,y+.5)
}
const aiming=g=>g.mode==='drop'||g.mode==='hunt';
const operation=g=>objective(g.s.rules,g.s.time);
export function coverage(c,g,pt,sc){
 if(g.lab||!g.big)return;
 c.save();
 if(g.coverage||aiming(g))for(const u of g.s.u){
  if(u.dead||u.hidden||!aaRange(u,g.s)||u.out)continue;
  const enemy=u.t!==g.team;
  if(!enemy&&!g.coverage||enemy&&g.air<0||!enemy&&(u.safe||u.stance==='scout'))continue;
  c.setLineDash(enemy?[5,5]:u.aa?[]:[3,4]);
  dot(c,...pt(u.x,u.z),aaRange(u,g.s)*sc,enemy?'#ff9171a0':u.aa?'#97f8e9dc':'#76dbed80',enemy?'#ff81410d':'#73cfee0b')
 }
 const w=operation(g);
 if(w){
  const z=g.s.zones[w.zone];c.setLineDash([5,3]);
  dot(c,...pt(z.x,z.z),Math.max(20,sc*(g.s.rules.radius+5)),w.live?'#fedd7d':'#fae4b590',w.live?'#ffce3420':null)
 }
 c.restore()
}
export function mapAir(c,g,pt,sc,canvas,lens,w,h){
 if(g.lab||!g.s.air?.length)return;
 const {s,big}=g;
 c.save();
 for(const a of [...s.air,...s.sky]){
  if(a.mode==='down')continue;
  const [x,y]=pt(a.x,a.z),foe=a.t!==g.team,sel=!foe&&g.air===a.k,col=sel?'#ffe999':foe?'#ff846b':'#88e2f7';
  if(big&&sel&&a.mode!=='ready'){
   const end=pt(...a.goal);
   c.setLineDash([5,4]);stroke(c,x,y,...end,'#ffda85',1.5);c.setLineDash([]);
   dot(c,...end,a.mode==='run'?s.rules.radius*sc:7,'#ffda85');
   dot(c,x,y,a.scan*sc,'#f5d69299','#f8ca6d0d');
   if(a.k!==2&&!a.quiet)dot(c,x,y,gunRange[a.k]*sc,'#ffd78470')
  }
  if(x<0||x>w||y<0||y>h)continue;
  if(sel||foe)dot(c,x,y,big?13:5,col,'#0d1f2bda');
  c.save();c.translate(x,y);c.rotate(-a.yaw);c.scale(big?.88:.48,big?.88:.48);
  c.beginPath();
  if(a.k===2){
   for(const [i,p] of [[0,12],[-2,4],[-11,-3],[-11,-5],[-2,-3],[-1.6,-7],[-5,-10],[0,-9],[5,-10],[1.6,-7],[2,-3],[11,-5],[11,-3],[2,4]].entries())i?c.lineTo(...p):c.moveTo(...p)
  }else{
   c.ellipse(0,3,4,7,0,0,Math.PI*2);stroke(c,-10,2,10,2,col,2);
   stroke(c,0,4,0,-11,col,2);stroke(c,-4,-9,4,-9,col,2);c.beginPath();c.ellipse(0,3,4,7,0,0,Math.PI*2)
  }
  c.closePath();c.lineWidth=1.6;c.strokeStyle='#14222a';c.stroke();c.fillStyle=col;c.fill();c.restore();
  if(big&&(a.hp<100||foe)){
   stroke(c,x-12,y+16,x+12,y+16,'#081522',5);stroke(c,x-11,y+16,x-11+22*a.hp/100,y+16,a.hp<33?'#ff8564':col,3)
  }
 }
 for(const b of s.bursts){
  const [x,y,z]=b.high;
  c.globalAlpha=Math.max(0,1-(s.time-b.at)/.65);
  stroke(c,...pt(x,z),...pt(...b.low),b.aa?'#82fff1':'#ffaf5c',2.1)
 }
 c.globalAlpha=1;
 for(const z of s.zones)if(z.closed>s.time){
  const [x,y]=pt(z.x,z.z),k=Math.max(big?14:5,s.rules.radius*sc);
  dot(c,x,y,k,'#e0a095');if(big)caption(c,x,y-k-11,Math.ceil(z.closed-s.time)+'s','#fff','#813327')
 }
 for(const a of s.raids)if(!a.done){
  const [x,y]=pt(a.end[0],a.end[2]),k=Math.max(big?6:4,s.rules.radius*sc);
  dot(c,x,y,k,'#ff896f','#ff4c3938');dot(c,x,y,k+3+2*Math.sin(s.time*9),'#ff896fba');
  if(big)caption(c,x,y-k-16,(a.until-s.time).toFixed(1)+'s','#fff','#a12d1d')
 }
 if(aiming(g)&&g.pointer?.map&&!g.drag){
  const rect=canvas.getBoundingClientRect(),x=g.pointer.x-rect.left,y=g.pointer.y-rect.top;
  const X=lens.x+(x-w/2)/sc,Z=lens.z+(y-h/2)/sc;
  const inside=mapPoint(s.rules,X,Z),jet=g.mode==='drop',zone=zoneAt(s,X,Z),k=(jet?s.rules.radius:gunRange[g.air])*sc;
  const col=inside?jet?'#ffbc68':'#9ef1dd':'#f78a6f';
  if(inside){
   dot(c,x,y,k,col,jet?'#ffaf392b':'#9dffe717');
   for(let i of [-1,1]){
    stroke(c,x+i*(k+3),y,x+i*(k+11),y,col,2);stroke(c,x,y+i*(k+3),x,y+i*(k+11),col,2)
   }
   dot(c,x,y,2,col,col)
  }
  if(big)caption(c,Math.max(76,Math.min(w-76,x)),y<54?y+28:y-26,!inside?'战场范围外':jet?where(s,zone):'直升机支援区',col)
 }
 c.restore()
}
export function skyLabels(c,g,f,P){
 if(g.lab||g.big||!g.s.air?.length)return;
 c.save();
 const follow=g.s.air[f.rig.flight],target=g.s.u[follow?.mark];
 if(target&&!target.hidden&&!target.dead&&f.rig.tracking){
  const p=f.project(target.x,P.height(target.x,target.z)+1.2,target.z);
  if(p){
   const [x,y]=p;
   for(const dx of [-1,1])for(const dy of [-1,1]){
    stroke(c,x+15*dx,y+15*dy,x+15*dx,y+7*dy,'#ffce8b',2.1);
    stroke(c,x+15*dx,y+15*dy,x+7*dx,y+15*dy,'#ffce8b',2.1)
   }
   caption(c,x,y+31,'对地 · '+['侦察车','装甲','步兵','支援车'][target.k],'#ffd598')
  }
 }
 for(const a of [...g.s.sky,...g.s.air]){
  if(a.mode==='down'||a.k===f.rig.flight&&a.t===g.team)continue;
  const p=f.project(a.x,a.y+3,a.z);if(!p)continue;
  const [x,y]=p;if(x<0||x>innerWidth||y<60||y>innerHeight-10)continue;
  const enemy=a.t!==g.team,color=enemy?'#ff987e':'#93e6ff';
  if(f.rig.d>450&&!enemy)continue;
  const name=airNames[a.k];
  caption(c,x,y-10,(enemy?'敌 ':'')+name+' '+Math.ceil(a.hp)+'%',color);
  stroke(c,x-10,y+2,x+10,y+2,color,1.5)
 }
 if(aiming(g)&&g.pointer&&!g.pointer.map&&!g.drag){
  const {x,y}=g.pointer,p=f.pick(x,y,g.s.damage);
  if(p&&mapPoint(g.s.rules,p.x,p.z)){
   const r=g.mode==='drop'?g.s.rules.radius:gunRange[g.air];
   let last;
   for(let i=0;i<=48;i++){
    const a=i/24*Math.PI,X=p.x+Math.cos(a)*r,Z=p.z+Math.sin(a)*r;
    const q=f.project(X,P.height(X,Z)+.4,Z);
    if(last&&q)stroke(c,...last,...q,'#ffc467',2);last=q
   }
   caption(c,x,y-28,g.mode==='drop'?where(g.s,zoneAt(g.s,p.x,p.z)):'直升机支援区')
  }
 }
 c.restore()
}
export function infoAir(g,P,txt,plane,campus,picked){
 const {s,team,lab}=g;
 const alert=s.raids?.find(h=>!h.done&&h.t!==team)||s.raids?.find(h=>!h.done)||s.raids?.find(h=>s.time<h.until+2.6);
 const threat=plane?.hp&&s.time-plane.hurt<2.3?plane:s.air?.find(a=>a.hp&&s.time-a.hurt<2.3);
 $('raidNotice').hidden=(!alert&&!threat)||lab;$('raidNotice').disabled=!alert;
 $('hud').classList.toggle('aimDrop',aiming(g));
 if(alert){
  const left=Math.max(0,alert.until-s.time);
  txt('raidNotice',where(s,alert.zone)+'　'+(alert.done?(alert.blocked?'地形或建筑遮挡':alert.zone<0||s.rules.mode==='eliminate'?'演习弹落地':'暂停计分 12 秒'):(alert.t===team?'已投放':'投弹预警 · 点此定位')+'　'+left.toFixed(1)+' s'));
  $('raidNotice').classList.toggle('danger',alert.t!==team)
 }else if(threat){
  txt('raidNotice',airNames[threat.k]+' 遭遇防空 · '+threat.hp+'%'+(threat.evac?' · 自动返航':''));
  $('raidNotice').classList.add('danger')
 }
 const support=picked.filter(u=>u.k===3);
 const dedicated=support.length&&support.every(u=>u.aa);
 $('defense').hidden=!campus||lab;
 $('defense').disabled=!support.length;
 $('defense').classList.toggle('active',!!dedicated);
 $('defense').setAttribute('aria-pressed',String(!!dedicated));
 $('defense').title=dedicated?'专职防空中 · 点击恢复自动防空和对地射击':'支援车切换专职防空 · 暂停对地射击 · Y';
 $('coverage').hidden=!campus||lab;$('coverage').classList.toggle('active',!!g.coverage);
 $('airToggle').hidden=!campus||lab;
 $('airToggle').classList.toggle('active',!!plane);
 $('hud').classList.toggle('airCommand',!!plane);
 $('flightDeck').hidden=!plane;
 if(!plane)return;
 const jet=plane.k===2,cd=jet?Math.max(0,Math.ceil(plane.available-s.time)):0,arming=aiming(g);
 const flying=jet&&s.raids.some(h=>h.t===team&&!h.done);
 const down=plane.mode==='down',off=down||plane.evac,repair=Math.max(0,Math.ceil(plane.recover-s.time));
 $('airDrop').disabled=!!cd||off||plane.mode==='run';
 $('airDrop').classList.toggle('active',arming);
 txt('airDrop',down?'整备 '+repair+'s':plane.evac?'返航':cd?'补给 '+cd+'s':arming?'取消':plane.mode==='run'?'飞抵中':jet?'投弹 B':'对地 B');
 $('silent').hidden=jet;$('silent').disabled=off;
 $('silent').classList.toggle('active',plane.quiet);txt('silent',plane.quiet?'只侦察':'自动开火');
 $('airHome').disabled=off;$('airFollow').disabled=down;
 const mode=arming?jet?'选投放点':'选支援区':down?'整备 '+repair+'s':flying?'已投放':plane.mode==='run'?where(s,plane.zone):plane.evac?'返航整备':s.time-plane.fired<1.2?'对地交战':airStatus[plane.mode];
 txt('airTitle',airNames[plane.k]+'　'+mode);
 txt('airStats','机体 '+plane.hp+'%　'+(jet?'':('弹药 '+plane.ammo+'/'+plane.capacity+'　'))+'目视 '+plane.contacts+' 队');
 $('airStats').title='高度 '+Math.round(plane.y-P.height(plane.x,plane.z))+' m · '+Math.round(plane.v*3.6)+' km/h';
 $('airStats').classList.toggle('hurt',plane.hp<=35);
 for(let i=0;i<3;i++){
  $('flight'+i).classList.toggle('active',plane.k===i);
  $('flight'+i).classList.toggle('off',s.air[i].mode==='down');
  $('flight'+i).style.setProperty('--hp',s.air[i].hp+'%')
 }
 $('airRoute').classList.toggle('active',g.big)
}
