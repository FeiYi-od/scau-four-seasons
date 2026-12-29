import {limits,gateBox,stepName,frontIds} from './breakthrough.js';
import {flagState} from './frontStatus13.js';

const blue='#6fc8f0',red='#ff8976',gold='#f2cf85',paper='#f6f5e9',ink='#0b1b21',dim='#a8bcbc';
function distance(a,b){return Math.hypot(a.x-b.x,a.z-b.z)}
function length(u,path){
 let x=u.x,z=u.z,len=0;
 for(const [a,b] of path){len+=Math.hypot(a-x,b-z);x=a;z=b}
 return Math.round(len)
}
// A preview requests routes from the client-side terrain only when opening
// this page. It does not modify a squad, the path scheduler or the clock.
export function sectorRows(s,t,P){
 const units=s.u.filter(u=>u.t===t&&!u.dead&&!u.out&&!u.hidden);
 const foot=units.filter(u=>u.k===2&&!u.jobSite&&!u.infil);
 const preview=s.time===0&&t===0&&!units.some(u=>u.path?.length||s.tasks?.[u.i]);
 if(preview)P?.use?.(s);
 const rows=frontIds(s.battle.phase).map(i=>{
  const z=s.zones[i],flag=flagState(s,z,t),close=foot.slice().sort((a,b)=>distance(a,z)-distance(b,z)||a.i-b.i);
  const distanceText=close.length?Math.round(distance(close[0],z))+' 米':'尚未到场';
  const crew=foot.filter(u=>s.tasks?.[u.i]?.zone===z.i);
  let route=null;
  if(!z.secured&&preview&&P?.route){
   const paths=close.map(u=>{
    const p=P.route(u.x,u.z,z.x,z.z,.4);
    return p?.length?{points:[[u.x,u.z],...p],length:length(u,p)}:null
   }).filter(Boolean).sort((a,b)=>a.length-b.length);
   route=paths[paths.length>>1]
  }else if(!z.secured){
   const v=close.find(u=>s.tasks?.[u.i]?.zone===i&&u.path?.length&&!u.pending);
   if(v)route={points:[[v.x,v.z],...v.path],length:length(v,v.path)}
  }
  return {z,flag,route,distanceText,assigned:crew.length}
 });
 return {preview,rows,units}
}
export function sectorAtlas(c,map,s,team,P){
 const ctx=c.getContext('2d'),W=c.width=1920,H=c.height=1440;
 const {preview,rows,units}=sectorRows(s,team,P),side=team?red:blue;
 const phase=s.battle.phase,[l,n,r,b]=limits(team,phase);
 const L=40,T=158,mapW=1334,mapH=1090,panel=L+mapW+30,w=476;
 const scale=Math.min((mapW-132)/(r-l),(mapH-110)/(b-n));
 const X=x=>L+mapW/2+(x-(l+r)/2)*scale,Y=y=>T+mapH/2+(y-(n+b)/2)*scale;
 function rect(x,y,width,height,col){ctx.fillStyle=col;ctx.fillRect(x,y,width,height)}
 function label(text,x,y,size,color=paper,bold=600,align='left'){
  ctx.fillStyle=color;ctx.textAlign=align;ctx.textBaseline='middle';ctx.font=bold+' '+size+'px "Microsoft YaHei UI","Microsoft YaHei",sans-serif';ctx.fillText(text,x,y)
 }
 function dot(x,y,r,fill,stroke,width=2){
  ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fillStyle=fill;ctx.fill();
  if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke()}
 }
 rect(0,0,W,H,ink);
 rect(42,46,6,68,gold);
 label('第 0'+(phase+1)+' 区    '+stepName[phase],74,79,52);
 label('连续攻防    /    目标详图',560,82,31,dim);
 label(team?'红方防守':'蓝方向东推进',panel,81,32,side);
 label('北 ↑',1878,81,28,paper,500,'right');
 ctx.save();ctx.beginPath();ctx.rect(L,T,mapW,mapH);ctx.clip();
 rect(L,T,mapW,mapH,'#273b40');
 ctx.drawImage(map,X(-1600),Y(-1152),3200*scale,1984*scale);
 rect(L,T,mapW,mapH,'#0a232643');
 if(!phase){
  const [x0,z0,x1,z1]=gateBox(0);
  rect(X(x0),Y(z0),(x1-x0)*scale,(z1-z0)*scale,'#4ba3d343');
  ctx.strokeStyle=blue;ctx.lineWidth=3;ctx.strokeRect(X(x0),Y(z0),(x1-x0)*scale,(z1-z0)*scale);
  const x=(X(x0)+X(x1))/2,y=Y(z0)-30;
  rect(x-105,y-22,210,44,'#081c24f2');label('蓝方出发区',x,y,25,blue,700,'center')
 }
 for(const {z,route} of rows)if(route){
  for(let pass=0;pass<2;pass++){
   ctx.strokeStyle=pass?gold:'#081d24d9';ctx.lineWidth=pass?5:11;ctx.setLineDash(pass?[15,9]:[]);
   ctx.beginPath();for(const [x,y] of route.points)ctx.lineTo(X(x),Y(y));ctx.stroke()
  }
  ctx.setLineDash([])
 }
 for(const a of (s.obstacles||[]).concat((s.sites||[]).filter(q=>q.built&&q.team===team))){
  if(a.x<l||a.x>r||a.z<n||a.z>b)continue;
  const d=Math.max(4,a.dx*scale*1.2),e=Math.max(4,a.dz*scale*1.2);
  rect(X(a.x)-d-2,Y(a.z)-e-2,d*2+4,e*2+4,ink);
  rect(X(a.x)-d,Y(a.z)-e,d*2,e*2,a.team===team?side:a.damaged?'#b49372':'#ecd5a8')
 }
 for(const u of units){
  const x=X(u.x),y=Y(u.z);
  if(u.k===2)dot(x,y,7,side,ink,3);
  else{rect(x-8,y-7,16,14,ink);rect(x-6,y-5,12,10,side)}
 }
 for(const {z,flag} of rows){
  const x=X(z.x),y=Y(z.z),r=scale*s.rules.radius,color=z.team===1?red:z.team===0?blue:gold;
  dot(x,y,r,color+'1c',color,3);
  ctx.save();ctx.translate(x,y);ctx.rotate(Math.PI*.25);rect(-26,-26,52,52,ink);rect(-22,-22,44,44,color);ctx.restore();
  label(flag.key,x,y,32,ink,800,'center');
  const above=!(z.i%2)&&y-r>T+70,dy=y+(above?-1:1)*(r+34);
  rect(x-111,dy-23,222,46,'#0b1b21f5');label(z.name,x,dy,27,paper,700,'center')
 }
 ctx.restore();
 let y=T;const put=(a,b)=>{label(a,panel+27,y,24,dim,500);label(b,panel+w-28,y,26,paper,600,'right')};
 for(const {z,flag,route,distanceText,assigned} of rows){
  const col=z.team===1?red:z.team===0?blue:gold;
  rect(panel,y,w,291,'#152c32');rect(panel,y,5,291,col);
  label(flag.key,panel+28,y+54,41,col,800);label(z.name,panel+92,y+55,32);
  y+=116;put('当前状态',flag.line);
  y+=58;put('最近步兵直距',distanceText);
  y+=58;put(preview?'预计步行路线':route?'前队剩余路线':'已派步兵',route?route.length+' 米':preview?'暂无通路':assigned+' 班');
  y+=80
 }
 y+=28;label(preview?'开局距离':'图例与读数',panel+22,y,31,gold);
 y+=62;label(preview?'虚线取首批各班到旗标的步行':'虚线显示已派步兵中距目标最近',panel+22,y,23,paper,400);
 y+=39;label(preview?'路线中位数，未计算交战等待。':'且正在行军的班所剩余的路线。',panel+22,y,23,paper,400);
 y+=74;dot(panel+32,y,8,side,ink);label('己方步兵班',panel+55,y,23);rect(panel+243,y-7,16,14,side);label('己方车辆',panel+276,y,23);
 y+=56;rect(panel+24,y-6,18,12,'#ecd5a8');label('场景障碍',panel+55,y,23);dot(panel+251,y,14,'#0000',gold,2);label('占领范围',panel+276,y,23);
 y+=77;rect(panel+26,y,100*scale,4,dim);for(const q of [0,50,100])rect(panel+25+q*scale,y-7,3,18,dim);
 label('100 米',panel+44+100*scale,y,22,dim);
 rect(40,1289,1840,2,'#38535b');
 label('本区目标',42,1353,27,gold);label(team?'守到本区时限结束或耗尽蓝方兵力票。':'稳固本区全部目标后进入下一防区。',206,1353,27);
 label('本图用于查看，返回战场可下令',1876,1353,24,dim,400,'right')
}
