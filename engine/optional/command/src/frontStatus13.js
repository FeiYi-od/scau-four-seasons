// Sector flags use public ownership and progress, plus *only* the player's
// actual credited presence. A flag click is a camera command, never an order.
const names='ABCDEFGHI';
const pct=x=>Math.max(0,Math.min(100,Math.floor(x*100)));
export function flagState(s,z,t){
 const key=names[z.i],hold=s.rules.holdTime;
 const secured=!!z.secured,closed=z.closed>s.time,ours=t===z.team;
 const securing=z.team===0;
 let people=0,cars=0;
 if(!secured)for(const u of s.u){
  if(!u||u.t!==t||u.dead||u.out||u.hidden||u.claimZone!==z.i||!u.occupying)continue;
  if(u.k===2)people+=u.occupying;else cars++
 }
 const credited=people+cars>0;
 const strength=credited?'计入我方 '+[people&&people+' 人',cars&&cars+' 车'].filter(Boolean).join('、'):'我方暂无有效占领单位';
 const held=Math.min(hold,Math.floor(z.held||0));
 const bar=pct(((z.bar??-1)+1)/2);
 let line,fill,tone;
 if(secured){line='已稳固';fill=100;tone='secured'}
 else if(closed){line='封锁 '+Math.ceil(z.closed-s.time)+' 秒';fill=0;tone='alert'}
 else if(securing){
  const paused=z.contest||z.present===false||t===0&&!credited;
  line=(z.contest?'争夺 ':paused?'暂停 ':'稳固 ')+held+'/'+hold;
  fill=pct(held/hold);tone=paused?'alert':'blue'
 }else{
  line=z.contest?'争夺中 '+bar+'%':bar?'蓝占 '+bar+'%':z.team===1?'红方控制':'未占领';
  fill=bar;tone=z.contest?'alert':securing||bar?'blue':'red'
 }
 const status=secured?'蓝方已稳固，不能夺回':line+' · '+strength;
 const note=closed?'封锁结束后继续计时':securing?'蓝方占领后需要稳固 '+hold+' 秒': '蓝方夺取进度从 0% 到 100%';
 return {key,name:z.name,line,fill,tone,ours,credited,title:key+' '+z.name+' · '+status+(secured?'':'。'+note)+'。点击定位到作战要图'}
}
export function sectorStrip(card,g,api){
 const root=document.createElement('div');root.id='frontFlags13';root.hidden=true;
 card.querySelector('.mGoal').after(root);
 const buttons=[0,1].map(i=>{
  const btn=document.createElement('button');btn.id='frontFlag13'+i;btn.type='button';
  btn.innerHTML='<b></b><span></span><small></small><i></i>';
  btn.onclick=()=>{
   if(!g.s.battle||root.hidden||btn.hidden)return;
   const zone=g.s.zones[Number(btn.dataset.zone)];if(!zone)return;
   api.locateFlag(zone)
  };
  root.append(btn);return btn
 });
 function write(el,v){if(el.textContent!==v)el.textContent=v}
 return function update(s,ids){
  const visible=!!s.battle;root.hidden=!visible;
  card.querySelector('.mGoal').hidden=visible;
  if(!visible)return;
  for(let i=0;i<2;i++){
   const z=s.zones[ids[i]],btn=buttons[i];btn.hidden=!z;
   if(!z)continue;
   const a=flagState(s,z,g.team),[key,name,label,bar]=btn.children;
   btn.dataset.zone=String(z.i);
   if(btn.dataset.tone!==a.tone)btn.dataset.tone=a.tone;
   if(btn.title!==a.title){btn.title=a.title;btn.setAttribute('aria-label',a.title)}
   write(key,a.key);write(name,a.name);write(label,a.line);
   key.classList.toggle('counts',a.credited);
   const fill=a.fill+'%';if(bar.style.width!==fill)bar.style.width=fill
  }
 }
}
