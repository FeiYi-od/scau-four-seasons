import {spec,specialties} from './specialty.js';
// Personnel are tracked per manoeuvre element. The platoon HQ is attached
// to squad one for orders; its five members are counted and drawn only once.
// Source for the foot platoon: US Army 2025 IN Branch Brief, IBCT chart.
// The four vehicle attachments are a fictional training group, not a TO&E.
export const expanded=r=>r?.roster==='battalion';
export const attached=(slot,r)=>r?.operation==='siege'?slot%(4*r.brigades)>=4*(r.brigades-1):slot%16>=12;
const crews=[3,4,4,4],types=[0,1,1,3];
export const typeAt=(slot,r)=>expanded(r)?(attached(slot,r)?types[slot%4]:2):slot%4;
export const complement=(slot,r)=>attached(slot,r)?crews[slot%4]:r?.pace==='realism'?15:slot%4===0?14:9;
export const headcount=(r)=>expanded(r)?r.armies*(r.operation==='siege'?r.pace==='realism'?735:(r.brigades-1)*41+15:138):r.size;
export const count=u=>u.dead||u.out||u.hidden?0:u.people??1;
export const ratio=u=>u.people==null?1:u.people/(u.cap??complement(u.slot));
export const detailUnit=(slot)=>({company:1+Math.floor(slot%52/12),platoon:1+Math.floor(slot%52%12/3),squad:1+slot%52%3});
export const role=(slot,r)=>attached(slot,r)?['侦察车组','装甲一车','装甲二车','支援车组'][slot%4]:r?.operation==='siege'?((r.pace==='realism'?detailUnit(slot).squad:slot%4+1)+specialties[spec(slot,r)]+'班'):r?.pace==='realism'?detailUnit(slot).squad+'班':['一班及排部','二班','三班','火力班'][slot%4];
export const post=(u,r)=>r?.pace==='realism'?(u.army+1)+'营 · '+(u.k===2?detailUnit(u.slot).company+'连 · '+detailUnit(u.slot).platoon+'排 · ':'')+role(u.slot,r):(u.army+1)+'连 · '+(attached(u.slot,r)?'配属分队':(1+Math.floor(u.slot%(r?.operation==='siege'?4*r.brigades:16)/4))+'排')+' · '+role(u.slot,r);
export function measure(units){
 let men=0,crew=0,foot=0,vehicles=0,groups=0;
 for(const u of units){
  const n=count(u);if(!n)continue;
  men+=n;groups++;
  if(u.k===2)foot+=n;
  else{crew+=n;vehicles++}
 }
 return {men,crew,foot,vehicles,groups}
}
export function attrition(v){
 if(v.people!=null)v.people=v.hp<=0?0:v.k===2?Math.min(v.people,Math.ceil(v.hp/v.maxHp*(v.cap??complement(v.slot)))):v.people
}
export function recoverCap(u){
 return u.people!=null&&u.k===2?u.maxHp*ratio(u):u.maxHp
}
export const chapters=[
 {name:'静默时刻',part:'序章',goal:'稳控 A 点 12 秒',size:16,seconds:12,limit:300,difficulty:'easy',
  dispatch:'暴雨过后，演习通信网断开。一连是唯一接入指挥台的单位。先恢复 A 点的中继信号，把后续部队接进来。',tip:'点击「展开开战」让一连按计划出发。也可以自行选中一连，右键点 A，再开始演习。',
  result:'中继台重新亮起，二连发来了第一份位置报告。东区的信号仍断断续续。'},
 {name:'风雨驿站',part:'第二章',goal:'建成一处工事，稳控两点 15 秒',size:32,seconds:15,limit:420,difficulty:'normal',
  dispatch:'二连接入演习网。风雨里，两个赛区的裁判组都在等待一处能持续运转的保障站。工事落成后，同时守住两处信号点。',tip:'打开「工事」，选择掩体，在空地上点击派步兵施工。也可以在夺点后选择信标快速施工。',
  result:'保障网已接通。三连回到通信频道，最后的全校联合考核将在清晨开始。'},
 {name:'晨光合练',part:'终章',goal:'同时稳控四点 25 秒',size:48,seconds:25,limit:600,difficulty:'normal',
  dispatch:'全营到齐，九座信标已上线。导演部即将记录全营最后一次连通测试。确保至少四座信标持续在线，并保留足够的在场人员。',tip:'把机动分队调往告急方向。对手也会修筑工事。争夺和封锁都会打断稳控。',
  result:'四座信标完成同步，清晨的广播重新响起。联合考核结束，全营归建。'}
];
export const chapterRules=i=>({size:chapters[i].size,mode:'control',field:'campus',roster:'battalion',exercise:'real',difficulty:chapters[i].difficulty,chapter:i});
export function chapterTick(s,dt,finish,alive,zones){
 const i=s.rules.chapter,c=chapters[i];if(!c)return false;
 const safe=p=>p.team===0&&!p.contest&&!(p.closed>s.time);
 const built=s.sites?.some(p=>p.built&&p.team===0&&p.anchor==null)||s.zones.some(p=>p.work?.built&&p.work.team===0&&safe(p));
 const ready=i===0?safe(s.zones[0]):i===1?built&&zones[0]>=2:zones[0]>=4;
 const wg=s.wg;wg.holdClock[0]=ready?wg.holdClock[0]+dt:0;
 if(wg.holdClock[0]>=c.seconds-1e-6)finish(s,0,c.name+' · '+c.goal);
 else if(s.time>=s.rules.limit-1e-6)finish(s,1,'演习窗口关闭 · 未完成「'+c.name+'」');
 return true
}
