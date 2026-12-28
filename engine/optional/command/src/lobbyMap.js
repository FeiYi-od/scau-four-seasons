import {advanceMap} from './advanceMap13.js';
import {stages,stepName} from './breakthrough.js';
import {boundsFor,frontFor,isCampus,LETTERS,pointsFor,provinces,sectorsFor} from './battlefield.js';
import {layout} from './campusLayout.js';
import {assetURL} from './assets.js';

const blue='#84dbff',red='#ff9e89',gold='#ffda87',ink='#101d1a';
const center=([l,n,r,b])=>[(l+r)/2,(n+b)/2];
const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
const groupsFor=r=>r.operation==='siege'?stages:isCampus(r)?layout.fronts:[[0],[1],[2]];

// A sector selection only previews the simulation's coordinates.
// It never changes the opening phase or spawn.
export function briefingMap(root){
 const get=s=>root.querySelector(s);
 const canvas=get('#planImage'),ctx=canvas.getContext('2d'),map=new Image();
 const tabs=get('.atlasTabs'),readout=get('.atlasReadout'),heading=get('#atlasTitle');
 let config,groups,selected=0,markers=[],key='',frame;
 const choose=index=>{
  selected=index;
  for(const [i,b] of [...tabs.children].entries())b.setAttribute('aria-pressed',String(i===index));
  const battle=config.operation==='siege',campus=isCampus(config),points=pointsFor(config),id=groups[index];
  const tags=id.map(i=>`<span><b>${LETTERS[i]}</b> ${points[i][2]}</span>`).join('');
  const stage=battle?index===0?'首区开放':index===groups.length-1?'最终目标':'第 '+(index+1)+' 区':
   campus?config.mode==='eliminate'?'地标':config.mode==='rotate'?'轮换据点':'同步开放':'湖区地标';
  readout.innerHTML=`<strong>${stage}</strong>${tags}`;
  redraw()
 };
 function set(r){
  config=r;
  const battle=r.operation==='siege',campus=isCampus(r),mode=battle?'siege':r.field+r.mode+r.armies;
  if(mode===key){redraw();return}
  key=mode;
  groups=groupsFor(r);
  heading.textContent=battle?'从西向东连续推进':campus?'三线部署':'湖区部署';
  const points=pointsFor(r);
  canvas.setAttribute('aria-label',(battle?'蓝方由西向东进攻，红方首批从启林出发。':campus?'蓝方北侧，红方南侧。':'蓝方西侧，红方东侧。')+
    groups.map(ids=>ids.map(i=>LETTERS[i]+' '+points[i][2]).join('、')).join('，'));
  tabs.innerHTML=groups.map((ids,i)=>{
   const name=battle?stepName[i]:campus?provinces[i]:points[i][2];
   const letters=ids.map(j=>LETTERS[j]).join(' · ');
   return `<button type="button" title="预览${name}" aria-label="预览${name}，${letters}"><b>${name}</b><span>${letters}</span></button>`
  }).join('');
  for(const [i,b] of [...tabs.children].entries())b.onclick=()=>choose(i);
  choose(!battle&&campus&&r.mode==='control'?frontFor(r,0):0)
 }
 function redraw(){
  if(!frame)frame=requestAnimationFrame(()=>{frame=null;draw()})
 }
 function draw(){
  if(!canvas.isConnected||!config)return;
  const w=canvas.clientWidth,h=canvas.clientHeight;
  if(!w||!h)return;
  const px=Math.min(2,devicePixelRatio||1);
  canvas.width=Math.round(w*px);canvas.height=Math.round(h*px);ctx.scale(px,px);
  const r=config,campus=isCampus(r),battle=r.operation==='siege';
  const compact=w<630||h<306,tiny=w<430;
  const k=campus?Math.min(w/3200,h/1570):Math.min(w/520,h/330);
  const [cx,cz]=campus?[0,-160]:[-599,-145];
  const pt=(x,z)=>[w/2+(x-cx)*k,h/2+(z-cz)*k];
  const bounds=([l,n,a,b])=>[...pt(l,n),(a-l)*k,(b-n)*k];
  const radius=tiny?8:compact?10:clamp(w/69,11,15);
  const points=pointsFor(r),xy=points.map(([x,z])=>pt(x,z)),focus=groups[selected];
  const line=(path,color,width=1,dash=[])=>{
   ctx.beginPath();ctx.moveTo(...path[0]);for(const q of path.slice(1))ctx.lineTo(...q);
   ctx.strokeStyle=color;ctx.lineWidth=width;ctx.setLineDash(dash);ctx.stroke();ctx.setLineDash([])
  };
  const shape=(path,fill,stroke,width=1)=>{
   ctx.beginPath();ctx.moveTo(...path[0]);for(const q of path.slice(1))ctx.lineTo(...q);ctx.closePath();
   ctx.fillStyle=fill;ctx.fill();
   if(stroke){ctx.lineWidth=width;ctx.strokeStyle=stroke;ctx.stroke()}
  };
  const text=(s,x,y,col,font)=>{
   ctx.font=font;ctx.fillStyle=col;ctx.textBaseline='middle';ctx.textAlign='center';ctx.fillText(s,x,y)
  };
  const tag=(s,x,y,col,bg='#101c19ef',fontSize=12)=>{
   const font='600 '+fontSize+'px "Microsoft YaHei UI",sans-serif';ctx.font=font;
   const rw=Math.ceil(ctx.measureText(s).width/2)+6,rh=Math.ceil(fontSize/2)+4;
   const X=clamp(x,rw+4,w-rw-4),Y=clamp(y,rh+4,h-rh-4);
   ctx.fillStyle=bg;ctx.fillRect(X-rw,Y-rh,rw*2,rh*2);text(s,X,Y+.5,col,font);
   return [X-rw,Y-rh,rw*2,rh*2]
  };
  const circle=(x,y,rad,fill,stroke,width=1)=>{
   ctx.beginPath();ctx.arc(x,y,rad,0,Math.PI*2);
   if(fill){ctx.fillStyle=fill;ctx.fill()}
   if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke()}
  };
  const grid=campus?200:40,delta=grid*k;
  const scale=get('.scale');scale.firstElementChild.style.width=Math.round(delta)+'px';
  scale.lastElementChild.textContent=grid+' m';
  ctx.fillStyle='#101d19';ctx.fillRect(0,0,w,h);
  if(map.naturalWidth){
   ctx.save();ctx.globalAlpha=.91;ctx.drawImage(map,...bounds(boundsFor({field:'campus'})));ctx.restore()
  }
  ctx.fillStyle='#091d1b58';ctx.fillRect(0,0,w,h);
  const fade=ctx.createLinearGradient(0,0,0,h);
  for(const [v,c] of [[0,'#071810af'],[.23,'#0717100c'],[.78,'#07171000'],[1,'#071810d6']])fade.addColorStop(v,c);
  ctx.fillStyle=fade;ctx.fillRect(0,0,w,h);
  for(let i=w*.5%delta;i<w;i+=delta)line([[i,0],[i,h]],'#e4e4b91c');
  for(let j=h*.5%delta;j<h;j+=delta)line([[0,j],[w,j]],'#e4e4b91c');
  const squad=(sector,team,index)=>{
   const [x,y]=pt(...center(sector)),[left,top,dx,dy]=bounds(sector);
   const c=team?red:blue,isOurs=team===r.team;
   ctx.save();ctx.beginPath();ctx.rect(left,top,dx,dy);ctx.clip();
   ctx.fillStyle=c+(isOurs?'54':'38');ctx.fillRect(left,top,dx,dy);
   for(let v=-dy;v<dx;v+=6)line([[left+v,top+dy],[left+v+dy,top]],c+'60');
   ctx.restore();ctx.strokeStyle=c;ctx.lineWidth=isOurs?1.8:1;
   ctx.setLineDash([4,2]);ctx.strokeRect(left,top,dx,dy);ctx.setLineDash([]);
   if(battle){
    const factor=team?1:-1,end=compact?y+factor*29:team?y+48:xy[0][1]-radius-42,pos=x+(team?compact?14:30:0);
    line([[x,y],[pos,end]],c,1.3);
    shape([[pos-4,end-4],[pos+4,end-4],[pos+4,end+4],[pos-4,end+4]],c,ink);
    tag(team?(compact?'启林':'启林 · 红方首批'):(compact?'西门':'西门 · 蓝方出发'),pos,end+factor*13,c,'#0e1919f5',compact?11:12)
   }else if(!campus){
    tag(team?'红方部署区':'蓝方部署区',x,y,c,'#0d1b19ed',compact?11:13)
   }else{
    // On narrow plates the southern sector tags share a row with the legend.
    // Place them beside their zones, and leave space for north at the far east.
    const dir=team?1:-1,sideTag=team&&(compact||h<400);
    const end=sideTag?y:y+dir*(dy/2+(compact?11:17));
    const X=sideTag?x+dx/2+(tiny?20:25):compact&&x>w*.85?x-22:x;
    line([[x,y],[X,end]],c,1.5);
    circle(x,y,compact?3:4,c,ink);
    const name=(team?'红':'蓝')+(index+1)+(tiny?'':r.roster==='battalion'?'连':'组');
    tag(name,X,end+(sideTag?0:dir*4),isOurs?ink:c,isOurs?c:'#0d181af5',compact?11:12)
   }
  };
  if(battle){
   advanceMap(ctx,pt,selected,tiny?.7:compact?.85:1.1)
  }else if(campus&&r.mode==='control'){
   for(const [i,group] of groups.entries()){
    const path=group.map(j=>xy[j]);
    line(path,'#0b161876',3);
    line(path,i===selected?'#ffdc8bbf':'#eae1ac7f',1.5,[3,4])
   }
  }
  for(const side of [0,1])sectorsFor(r,side).forEach((sector,i)=>squad(sector,side,i));
  markers=[];
  for(const [i,[x,y]] of xy.entries()){
   const here=focus.includes(i),color=here?gold:battle?'#ffaf96':'#ffebba';
   if(r.mode==='eliminate'){
    line([[x-5,y],[x+5,y]],color,2);line([[x,y-5],[x,y+5]],color,2)
   }else{
    if(here){
     circle(x,y,radius+5,'#ffda8920',gold+'80',1);
     circle(x,y,radius+2,'#081913b5')
    }
    const fill=here?gold:battle?'#442723':'#192822';
    if(battle)circle(x,y,radius,fill,color,1.6);
    else{
     const f=radius+1,d=f*.6;
     shape([[x-d,y-f],[x+d,y-f],[x+f,y-d],[x+f,y+d],[x+d,y+f],[x-d,y+f],[x-f,y+d],[x-f,y-d]],fill,color,1.35)
    }
    text(LETTERS[i],x,y+.5,here?ink:'#fff3d3','700 '+(tiny?11:compact?12:14)+'px Arial')
   }
   const marker={x,y,group:groups.findIndex(g=>g.includes(i))};
   if(!compact){
    const label=points[i][2],sz=w<790?11:12;
    const dir=[0,2,3,5,7].includes(i)?-1:1;
    // G sits beside the blue entry strip. Keep its tag above the eastern pair.
    const loc=battle?[x,y+(i%2===0?-1:1)*(radius+18)]:campus&&i===6?[x-26,y-radius-18]:campus?[x+dir*(radius+10+sz*label.length*.5),y]:[x+radius+12+sz*label.length*.5,y];
    marker.tag=tag(label,...loc,here?'#fff0bc':'#f9f3e1','#0d1815e8',sz)
   }
   markers.push(marker)
  }
 }
 const locate=e=>{
  const rect=canvas.getBoundingClientRect(),x=e.clientX-rect.left,y=e.clientY-rect.top;
  return markers.find(m=>{
   if(Math.hypot(m.x-x,m.y-y)<17)return true;
   if(!m.tag)return false;
   const [l,t,w,h]=m.tag;return x>=l&&x<=l+w&&y>=t&&y<=t+h
  })
 };
 canvas.onpointermove=e=>{canvas.style.cursor=locate(e)?'pointer':'default'};
 canvas.onclick=e=>{const marker=locate(e);if(marker)choose(marker.group)};
 map.onload=redraw;map.src=assetURL('radar.webp');
 const observer=new ResizeObserver(redraw);observer.observe(canvas);
 return {set,stop(){observer.disconnect();map.onload=null;if(frame)cancelAnimationFrame(frame)}}
}
