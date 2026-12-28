import {role} from './organization.js';
import './training.css'
import {$} from './dom.js'

const names=['侦察','装甲','步兵','支援'];
const baseSteps=['group','stance','order','plan','pause','unit','follow','map'];
const text=(el,v)=>{if(el.textContent!==v)el.textContent=v};
export function training(g,action,choose){
 let steps=baseSteps;
 const card=document.createElement('section');
 card.id='training';card.hidden=true;card.setAttribute('aria-label','总指挥入门');
 card.innerHTML='<div><small></small><strong></strong><button id="skipLesson" aria-label="退出教程">×</button></div>'+
   '<p aria-live="polite"></p><footer><button id="prevLesson" aria-label="上一步">‹</button>'+
   '<button id="passLesson">跳过</button><button id="nextLesson"></button></footer>';
 $('hud').append(card);
 const title=card.querySelector('strong'),desc=card.querySelector('p'),step=card.querySelector('small');
 const back=$('prevLesson'),skip=$('passLesson'),next=$('nextLesson');
 let index=-1,marked=null,timer,run,watch,visit;
 function mark(el){
   if(marked===el)return;
   marked?.classList.remove('teachFocus');marked=el;
   el?.classList.add('teachFocus');
   if(el&&$('hq')?.contains(el))el.scrollIntoView({block:'nearest',inline:'nearest'})
 }
 function end(){
   clearInterval(timer);watch?.disconnect();watch=run=null;mark(null);
   index=-1;card.hidden=true;g.tutorial=false;g.lineLesson=false
 }
 function refresh(){
   if(index<0)return;
   // The editor owns its confirmation. Closing without signing leaves this step intact.
   if($('planSheet')?.hidden===false){card.hidden=true;mark(null);run=null;return}
   const {s,team,room,planning,selected,group}=g;
   const {armies,brigades,mode,target}=s.rules;
   const strip=g.big&&($('hud').clientWidth||globalThis.innerWidth)<1151;
   const holder=strip?$('tac'):$('hud');
   if(card.parentNode!==holder)holder.prepend(card);
   card.hidden=false;
   const ready=!!room?.prepared?.[team],own=s.u.filter(u=>u.t===team&&!u.out&&!u.hidden);
   const here=own.filter(u=>!u.dead),picked=here.filter(u=>selected.includes(u.i));
   const army=here[0]?.army??own[0]?.army??0;
   const armyButton=i=>globalThis.innerWidth<=740?$('groups').children[i]:$('army'+i);
   const side=team?'红方':'蓝方',key=steps[index],command=['stance','order','plan'].includes(key);
   const rotate=mode==='rotate',elim=mode==='eliminate';
   const goal=s.rules.field==='campus'&&s.rules.exercise==='real'&&mode==='control'?'稳控 7 点 20 秒或令敌方齐装低于 35%。':elim?'无补员，歼灭对方或终场领先获胜。':(rotate?'只争当前焦点，':'控制据点，')+'先得 '+target+' 分获胜。';
   let header,body,el,label,fn;
   if(!g.big&&(key==='group'||command)){
     header='打开总指挥部';body='点「态势图」或按 M 回到地图下令。';
     el=$('map');label='打开地图';fn=()=>action('map');
   }else if(key==='group'){
     header='选中加强连';
     body=side+'共 '+armies+' 个连，每连 '+brigades+' 组。'+goal+'点第 '+(army+1)+' 连。';
     el=armyButton(army);label='选第 '+(army+1)+' 连';
   }else if(command&&room&&(planning&&ready||room.phase==='paused'||room.ready===false)){
     const locked=planning&&ready;
     if(key==='stance'){
       header=locked?'已确认部署':'等待双方上线';
       body=locked?'要更改姿态，先取消准备。侦察用于上报，强攻用于交战，固守会寻找掩护。':'恢复连接后再下令。可先了解侦察、强攻和固守三种姿态。';
     }else if(key==='order'){
       header='查看任务';body=rotate?'随焦点转移的部队每 '+s.rules.rotation+' 秒变更目标。':elim?'全歼模式下，地标只用于集结。':'驻控任务让部队持续争夺据点，补员后仍会执行。';
     }else{
       header='了解阶段计划';body='可按时间或手动指令切换阶段，例如先侦察，再转入强攻。';
     }
   }else if(command&&!picked.length){
     header='选择在场部队';body=here.length?'先点第 '+(army+1)+' 连，再为它下令。':'暂时没有在场分队，可以跳过这一步。';
     if(here.length){el=armyButton(army);label='选第 '+(army+1)+' 连'}
   }else if(key==='stance'){
     header='设置姿态';body='选「前出侦察」让部队发现敌情时上报。强攻用于夺点，固守会寻找掩护。';
     el=$('stance-scout');label='前出侦察';
   }else if(key==='order'){
     header='指派任务';
     body=rotate?'点「随焦点转移」。每 '+s.rules.rotation+' 秒轮换一次，部队会跟着转移。':
       elim?'点 A 让部队到 A 区集结。全歼演习中集结点不计分。':'点 A 驻控标记区域。地图上的行军线会沿可通行路线展开。';
     el=$(rotate?'trackZone':'task0');label=rotate?'跟随焦点':elim?'集结 A':'驻控 A';
     if(picked.some(u=>s.plans?.[u.i]))body='所选部队已有计划。指派新任务会替换计划，想保留可跳过。';
   }else if(key==='plan'){
     header='分两阶段下令';
     const phases=rotate?'先侦察 A，再强攻当前焦点':elim?'先侦察 A，再向 B 集结':'先侦察 A，再强攻 B';
     body=phases+'。'+(s.time>0?'选定转入条件，':'确认 T+60 秒切换，')+'点「签发计划」。';
     if(picked.some(u=>s.plans?.[u.i]))body='已有计划。打开后核对两阶段任务和转入条件，点「签发计划」更新，或跳过保留原令。';
     el=$('makePlan');if(el?.closest('details'))el.closest('details').open=true;label='打开计划';
   }else if(key==='pause'){
     if(g.starting){
       header='正在规划路线';body='各连的命令已下达。路线准备好后，部队就会开始行动。';
     }else if(room&&planning){
       header='确认部署';body=ready?'你已准备，双方就绪后会自动开演。':'请亲自点「准备」。双方确认后开演，联机时无法单独暂停。';
       if(!ready)el=$(g.big?'ordersGo':'pause');
     }else if(!room&&(planning||g.paused)){
       header=planning?'开始军演':'继续推演';
       body=planning?'确认各连任务，点「开始军演」。单人推演中可以按空格暂停下令。':'按空格继续推演。签发的计划会在满足条件时切换阶段。';
       el=$(g.big?'ordersGo':'pause');label=header;fn=()=>action('pause');
     }else{
       header='俯瞰战场';body='点「俯瞰」或按 V 观察各连位置。'+(room?'联机时双方同步计时。':'单人模式可按空格暂停。');
       el=$('wide');label='俯瞰';fn=()=>action('wide');
     }
   }else if(key==='unit'){
     const current=Math.floor(group/brigades);
     const view=here.filter(u=>u.army===current);
     const squads=view.filter(u=>u.group===group);
     const unit=squads.find(u=>u.k===1)||squads[0];
     if(!here.length){
       header='选择分队';body='暂时没有在场分队，可等待补员或跳过这步。';
     }else if(!view.length){
       header='选择有兵力的连';body='当前连已无在场分队，先选第 '+(army+1)+' 连。';
       el=armyButton(army);label='选第 '+(army+1)+' 连';
     }else if(!unit||(visit===group&&view.some(u=>u.group!==group))){
       header='切换排';body='点底部排名或按 J，切换到下一排或配属车组。';
       el=$('brigade');label='切换连';
     }else{
       visit=null;header='选择分队';
       const where='第 '+(unit.army+1)+' 连'+(brigades>1?' '+(group%brigades+1)+' 连':'');
       body='点底部「'+(unit.people?role(unit.slot):names[unit.k])+'」选中'+where+'的分队。也可按 '+(unit.slot%4+1)+'。';
       el=$('roster').children[unit.slot%4];label='选'+(unit.people?role(unit.slot):names[unit.k]);
       if(!el)fn=()=>choose([unit.i]);
     }
   }else if(key==='follow'){
     header='近景跟随';
     if(picked.length){
       body='点「跟随」或按 F 进入三维。滚轮拉近，右键拖动观察部队沿路行进。';
       el=$('follow');label='跟随';fn=()=>action('follow');
     }else body='先选一支在场分队，再点「跟随」观察行军。';
   }else if(key==='lines'){
     header='三线战况';body='按 U 会用各连分线推进替换全军旧令。连通同线的相邻据点有积分加成。若只想增援一线，选连后点该线「增援」。';
     el=$('lineAll')
   }else if(key==='flight'){
     header='空中支援';body='5、6 选直升机，7 选战机。按 B 点击任意位置，对地支援或投弹。I 显示防空圈，选支援车按 Y 专职防空。限时目标按 O 增援。';
     el=$('airToggle')
   }else{
     header='返回指挥图';body='点「态势图」或按 M 查看全局。明亮区域是己方视野，建筑和地形会遮挡视线。';
     if(!g.big){el=$('map');label='返回地图';fn=()=>action('map')}
   }
   mark(el);
   text(step,side+' '+(index+1)+' / '+steps.length);
   text(title,header);text(desc,body);
   // Only a confirmed event advances an action step. In a room all buttons are instructions.
   run=!room&&label&&!el?.disabled&&(fn||el&&(()=>el.click()));
   const last=index===steps.length-1;
   back.hidden=index===0;skip.hidden=!run||last;
   text(next,run?label:last?'完成':'下一步');
   card.classList.toggle('redSide',!!team)
 }
 function page(i){
   if(i>=steps.length)return end();
   index=Math.max(i,0);g.tutorial=true;g.lineLesson=steps[index]==='lines';
   visit=steps[index]==='unit'&&g.s.rules.brigades>1?g.group:null;
   refresh()
 }
 $('skipLesson').onclick=end;
 back.onclick=()=>page(index-1);
 skip.onclick=()=>page(index+1);
 next.onclick=()=>{
   const caption=next.textContent;refresh();
   if(card.hidden||caption!==next.textContent)return;
   if(!run)return page(index+1);
   run();refresh()
 };
 return {
   start(){
     if(index>=0)return end();
     steps=g.s.rules.field==='campus'?baseSteps.concat(g.s.rules.mode==='control'?['lines','flight']:['flight']):baseSteps;
     const sheet=$('planSheet');
     if(sheet){watch=new MutationObserver(refresh);watch.observe(sheet,{attributes:true,attributeFilter:['hidden']})}
     g.big=true;page(0);timer=setInterval(refresh,240)
   },
   end,
   notify(key){
     if(index<0)return;
     const current=steps[index];
     if(current===key||current==='pause'&&key==='wide')page(index+1);
     if(index>=0)queueMicrotask(refresh)
   }
 }
}

