import {isCampus,centerPoint,nearPoint,LETTERS} from './battlefield.js';
import {$} from './dom.js';
import './showcase.css';
// Every order in this walk-through goes through the same dispatcher as a click.
// The camera reads the filtered perspective. Taking over never rewinds the game.
export function showcase(g,{issue,action,choose,pickArmy,listen}){
 const card=document.createElement('section');
 card.id='showcase';card.hidden=true;
 card.innerHTML='<div><b></b><span></span></div><button id="takeCommand">接管指挥</button><i></i>';
 $('hud').append(card);
 const label=card.querySelector('b'),body=card.querySelector('span'),bar=card.querySelector('i');
 let scene=-1;
 function end(){
  if(scene<0)return;
  scene=-1;card.hidden=true;g.showcase=false;
 }
 $('takeCommand').onclick=()=>{end();action('wide')};
 listen($('game'),'pointerdown',e=>{if(!card.contains(e.target))end()},{capture:true});
 listen($('game'),'wheel',end,{capture:true,passive:true});
 function run(){
  const {armies,mode}=g.s.rules;
  g.showcase=true;scene=0;
  const goal=(zone,stance)=>({kind:mode==='eliminate'?'rally':mode==='rotate'&&zone===1?'focus':'zone',zone,stance});
  for(let a=0;a<armies;a++){
   pickArmy(a);
   const all=isCampus(g.s.rules),begin=nearPoint(g.s.rules,a,g.team),mid=centerPoint(g.s.rules,a);
   const first=all?(a===2?{kind:'reserve',stance:'guard'}:goal(begin,a===0?'scout':'assault')):a===0?goal(0,'scout'):a===1?goal(1,'assault'):{kind:'reserve',stance:'guard'};
   const second=all?goal(mid,a===1?'guard':'assault'):a===0?goal(1,'assault'):a===1?goal(1,'guard'):goal(mode==='rotate'?1:2,'assault');
   issue('plan',{first,trigger:{kind:'time',at:[14,29,20][a]},second})
  }
  pickArmy(0);$('toast').hidden=true;
  g.big=innerWidth<=740;
  action('pause');card.hidden=false;
  label.textContent='01　战前部署';
  body.textContent=armies===3?'一军负责侦察，二军先行，三连留作预备。':armies===2?'一军负责侦察，二军先行。':'全军前出侦察，14 秒后转入第二阶段。'
 }
 function frame(){
  if(scene<0)return;
  const {s,team}=g,t=s.time;
  if(s.win>=0||t>=34||g.lab||g.auto||g.tutorial){end();return}
  const {armies,mode}=s.rules;
  if(scene===0&&t>=4){
   const candidates=s.u.filter(u=>u.t===team&&!u.dead&&u.k!==2);
   const v=candidates.find(u=>u.v>2&&u.k===1)||candidates.find(u=>u.v>.5)||candidates[0];
   if(v){choose([v.i]);action('follow')}
   scene=1;label.textContent='02　近景跟随';body.textContent='行军速度随编队调整。按 F 可以跟随选中的分队。'
  }
  if(scene===1&&t>=11){
   pickArmy(0);if(!g.big)action('map');scene=2;label.textContent='03　侦察上报';
   body.textContent=isCampus(s.rules)?'全校分三线，点军标可放大部署区，点击地面进入三维。':'前出侦察遇敌即停。明亮区域是己方当前视野。'
  }
  if(scene===2&&t>=14){
   scene=3;label.textContent='04　切换阶段';body.textContent=isCampus(s.rules)?'第一集团军转向 '+LETTERS[centerPoint(s.rules,0)]+' 区。按 K 定位，按 V 返回全校。':mode==='rotate'?'一军已转入强攻，跟随当前计分点。':'一军按预案结束侦察，转向 B 区。'
  }
  if(scene===3&&t>=19.5){
   if(armies===3)pickArmy(2);
   action(isCampus(s.rules)?'orient':'wide');if(g.big&&isCampus(s.rules)){action('map');action('orient')}scene=4;label.textContent=armies===3?'05　投入预备队':'05　全局态势';
   body.textContent=armies===3?'三连在第 20 秒接令出发。按 N 可以查看各排任务。':'按 N 查看各排的任务和侦察记录。'
  }
  if(scene===4&&t>=26){
   scene=5;label.textContent='06　移交指挥';body.textContent='可以接手整连，也可以分排改令。按 L 编排下一份计划。'
  }
  bar.style.transform='scaleX('+Math.min(1,t/34)+')'
 }
 return {frame,run,end}
}
