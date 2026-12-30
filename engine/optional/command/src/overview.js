import {sectorAtlas} from './sectorAtlas13.js';
import {$} from './dom.js';
import {assetURL} from './assets.js';
import {advanceMap} from './advanceMap13.js';
import {gateBox,stages,stepName} from './breakthrough.js';
// Radar and main scene share the same world coordinates. Only public objectives
// and the initial deployment area are drawn, never units or future spawn slots.
export function drawOverview(c,map,s){
 const ctx=c.getContext('2d'),W=c.width=1920,H=c.height=1440;
 const cream='#f1f3e8',dim='#b7c9c6',gold='#ffda81',red='#ee7057',blue='#57c6ff',ink='#152319';
 const phase=s.battle.phase,left=-1600,right=1600;
 const scale=W/(right-left),X=x=>(x-left)*scale,Y=z=>118+(z+1152)*scale;
 function box(x,y,w,h,col){ctx.fillStyle=col;ctx.fillRect(x,y,w,h)}
 function label(v,x,y,size=22,col=cream,align='left',weight=600){
  ctx.textAlign=align;ctx.textBaseline='middle';ctx.font=weight+' '+size+'px "Microsoft YaHei UI", "Microsoft YaHei",sans-serif';ctx.fillStyle=col;ctx.fillText(v,x,y)
 }
 function line(x,y,a,b,col,width=2,dash=[]){
  ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(a,b);ctx.strokeStyle=col;ctx.lineWidth=width;ctx.setLineDash(dash);ctx.stroke();ctx.setLineDash([])
 }
 function terrain(x,y,w,h,l,n,r,b){
  ctx.drawImage(map,(l+1600)*map.naturalWidth/3200,(n+1152)*map.naturalHeight/1984,(r-l)*map.naturalWidth/3200,(b-n)*map.naturalHeight/1984,x,y,w,h)
 }
 box(0,0,W,H,ink);
 terrain(0,118,W,1984*scale,left,-1152,right,832);
 box(0,118,W,1191,'#09212147');
 label('向东突破',45,56,44);
 line(263,32,263,82,'#47615e');
 label('五山校区   /   攻防全线图',300,56,28,dim);
 label('蓝方从西侧出发',855,57,25,blue);label('→',1050,56,30,gold);
 label('逐区推进',1110,57,25);label('→',1254,56,30,gold);label('夺取 I 启林南操场',1312,57,25,red);
 label(s.rules.pace==='realism'?'拟真模式':'快速模式',1868,57,24,gold,'right');
 const gate=i=>{const [l,,r]=gateBox(0,i);return X((l+r)/2)};
 const cuts=[0,gate(1),gate(2),gate(3),gate(4),W];
 for(let i=0;i<5;i++){
  const x=cuts[i],w=cuts[i+1]-x,mid=x+w/2;
  box(x,118,w-2,57,i===phase?'#f3d68b':'#1d3023ed');
  const col=i===phase?ink:cream;
  label('0'+(i+1)+'   '+stepName[i]+'    /    '+stages[i].map(k=>'ABCDEFGHI'[k]).join(' + '),mid,147,24,col,'center');
 }
 const [a,b,d,e]=gateBox(0),x1=X(a),x2=X(d);
 box(x1,Y(b),x2-x1,Y(e)-Y(b),'#1474b98a');ctx.strokeStyle=blue;ctx.lineWidth=3;ctx.strokeRect(x1,Y(b),x2-x1,Y(e)-Y(b));
 const badge=(v,x,y,col=cream,width=154)=>{box(x-width/2,y-21,width,42,'#101d17f4');label(v,x,y,23,col,'center')};
 badge('西门方向',Math.max(82,(x1+x2)/2),Y(b)-153,blue,151);
 line((x1+x2)/2,Y(b)-132,(x1+x2)/2,Y(b),blue,3);
 const [west,north,east,south]=gateBox(1,4);
 const rx=X(west),ry=Y(north);
 box(rx,ry,X(east)-rx,Y(south)-ry,'#d754493d');ctx.strokeStyle=red;ctx.lineWidth=3;ctx.strokeRect(rx,ry,X(east)-rx,Y(south)-ry);
 badge('红方出发',rx+68,Y(south)+40,red,144);
 const points=s.zones.map(p=>[X(p.x),Y(p.z)]);
 advanceMap(ctx,(x,y)=>[X(x),Y(y)],phase,2.25);
 points.forEach(([x,y],i)=>{
  const z=s.zones[i],on=stages[phase].includes(i)&&!z.secured;
  const col=z.secured||z.team===0?blue:on?red:dim;
  if(on){ctx.beginPath();ctx.arc(x,y,46,0,2*Math.PI);ctx.lineWidth=4;ctx.strokeStyle=gold;ctx.stroke()}
  ctx.save();ctx.translate(x,y);ctx.rotate(Math.PI/4);box(-29,-29,58,58,ink);box(-25,-25,50,50,col);ctx.restore();
  label('ABCDEFGHI'[i],x,y+1,31,ink,'center',800);
  badge(z.name+(z.secured?' ✓':''),x,y+(i%2?71:-71),cream,i===8?184:146);
 });
 box(0,1238,W,70,'#17271dde');
 label('西',50,1274,23,dim);line(110,1277,110+scale*200,1277,cream,5);
 for(const v of [0,100,200])line(110+scale*v,1269,110+scale*v,1284,cream,3);
 label('200 米',128+scale*200,1275,20,dim);
 label('全校可机动，金圈为当前目标，箭头仅表示推进方向',960,1274,23,cream,'center',400);
 label('↑ 北      东 →',1870,1274,23,cream,'right');
 label('稳固据点',48,1350,24,gold);label('同区两点先后不限，各守 '+s.rules.holdTime+' 秒后锁定',48,1397,23);
 line(641,1336,641,1413,'#3e5558');
 label('阶段时限',687,1350,24,gold);label('每区 '+s.rules.sectorTime/60+' 分钟，节余最多带入 '+(s.rules.pace==='realism'?4:3)+' 分钟，超时红胜',687,1397,23);
 line(1242,1336,1242,1413,'#3e5558');
 label('蓝方兵力票',1288,1350,24,gold);
 label('初始 '+s.battle.capacity+' 票，每区补 '+s.battle.bonus+' 票，耗尽即败',1288,1397,23)
}

export function overview(g,P){
 const root=document.createElement('dialog');root.id='sectorMap';
 root.innerHTML='<section><canvas aria-label="五山攻防全线图，从西向东推进至大本营"></canvas><footer><span></span><button type="button" id="atlasReturn">返回战场　Esc</button><button type="button" id="atlasDetail">本区详图</button></footer></section>';
 $('hud').append(root);
 const canvas=root.querySelector('canvas'),close=()=>root.close(),map=new Image();
 root.querySelector('button').onclick=close;
 root.onclick=e=>{if(e.target===root)close()};
 root.onkeydown=e=>{e.stopPropagation();if(e.key.toLowerCase()==='o'||e.key==='Escape'){e.preventDefault();close()}};
 root.onclose=()=>{g.overview=false};
 const detail=root.querySelector('#atlasDetail'),status=root.querySelector('span');
 let detailed=false,snap;
 function show(){
  if(!root.open||!snap)return;
  if(detailed)sectorAtlas(canvas,map,snap,g.team,P);else drawOverview(canvas,map,snap);
  detail.textContent=detailed?'全校路线':'本区详图';
  canvas.setAttribute('aria-label',detailed?'当前防区、地面障碍和己方路线':'五山攻防全线图，从西向东推进至大本营');
  status.textContent='第 '+(snap.battle.phase+1)+' 区　·　'+(g.room?'联机不暂停，图示为打开时的状态':'看图期间暂停计时')
 }
 detail.onclick=()=>{detailed=!detailed;show()};
 root.addEventListener('close',()=>{snap=null});
 return async(initial)=>{
  if(!g.s.battle||root.open)return;
  detailed=initial===true;snap=g.s;detail.disabled=true;
  if(!map.src)map.src=assetURL('radar.webp');
  g.overview=true;root.showModal();
  status.textContent='正在载入全线图…';
  try{
   await map.decode();
   if(!root.open||!g.s.battle)return;
   detail.disabled=false;show()
  }catch{status.textContent='地图未能载入，请关闭后重试'}
 }
}
