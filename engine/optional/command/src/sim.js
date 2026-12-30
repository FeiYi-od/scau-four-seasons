import {torso} from './squadMotion.js';
import {gameReach,waitForSpace} from './contact.js';
import {service} from './sentries.js';
import {individuals,enlist,wound} from './members.js';
import {initTerrain,observeTerrain} from './matchTerrain.js';
import {layered,buildOrder,buildTick,dent} from './earthworks.js';
import {hasRole} from './specialty.js';
import {frontIds,gateHeading} from './breakthrough.js';
import {strikeTrees,revealTrees} from './timber.js';
import {canEnter,relieve} from './sectorSpace.js';
import {applyCampaign} from './campaign13State.js';
import {initSiege,arrive,battleAI,infiltrate,sectorOrders,tickRelay} from './siege.js';
import {react} from './dispersion.js';
import {expanded,complement,typeAt,attrition,recoverCap} from './organization.js';
import {workEnabled,construct,tickWorks,protect} from './fieldworks.js';
import {expedite,staff} from './resupply.js';
import {airBattle,setDefense} from './airCombat.js';
import {airEffects} from './airSupport.js';
import {initAir,airOrder,fly} from './aviation.js';
import {isCampus,pointsFor,lakePoints,nearPoint,campusSpawns,boundsFor,mapPoint} from './battlefield.js';
import {rules,startMatch,loseUnit,settleMatch,record} from './rules.js';
import {callArtillery,tickWargame,hqIntact,isJammed} from './wargame.js';
import {deployment} from './deployment.js';
import {commandAI} from './ai.js';
import {dispatch,directives} from './directives.js';
export {rules};
import {tactical,perspective,seenBy,sightStats} from './logic.js';
import {localDecisions,stance} from './operations.js';
import {combatDamage,suppressAmount,applySuppression,decaySuppression,speedScale,deploySmoke,tickSmokes,validDoctrine,doctrineOf,unitMaxHp,unitSpeed,unitVision,awardKill} from './tactics.js';
export {perspective};
// Simplified, fictional game rules. All coordinates are in the Wushan world.
export const equipment=[
 {name:'侦察车',vision:127,name2:'轻型轮式',hp:140,r:1.15,length:4.4,v:9.6,range:55,damage:7,reload:.68,barrel:2.21,aim:1.36},
 {name:'主战坦克',vision:100,name2:'履带装甲',hp:320,r:1.65,length:6.3,v:7.4,range:95,damage:48,reload:3.8,barrel:1.95,aim:1.52},
 {name:'步兵班',vision:70,name2:'徒步小组',hp:116,r:.4,length:.6,v:3.6,range:41,damage:5,reload:.52,barrel:1.35,aim:1.08},
 {name:'支援车',vision:87,name2:'轮式装甲',hp:185,r:1.4,length:5.86,v:6.3,range:76,damage:23,reload:2.1,barrel:2.41,aim:1.45}
]
export const bases=[[-655,-131],[-669,-131],[-677,-128],[-688,-131],[-534,-193],[-520,-197],[-513,-200],[-498,-202]];
export const points=lakePoints;
export const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)), dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z), diff=(x,y)=>Math.atan2(Math.sin(x-y),Math.cos(x-y));
export const names=['侦察','装甲','步兵','支援'];
export const call=u=>(u.t?'红':'蓝')+String((u.slot??u.k)+1).padStart(2,'0');
const rotate=(a,b,by)=>a+clamp(diff(b,a),-by,by);
export function exercise(terrain){
 const P=layered(terrain);
 const {sight,trace,visible,fire,breachPath,breachTick,strike}=tactical(P,equipment,log,call);
 const {spawns,move,enqueue,cancel,pump,stats,pass,divert,clearLane,routeState,restoreRoutes}=deployment(P,equipment);
 const pendingCount=(s,t)=>stats(s,t).queued;
 const decide=localDecisions(P,equipment,seenBy,visible,hull,log,call,baseOrder);
 function company(i,r,[x,z],doctrines=['balanced','balanced']){
  const size=r.size;
  const t=+(i>=size),slot=i%size,k=typeAt(slot,r);
  const doc=doctrineOf({doctrines},t);
  let yaw=gateHeading(t);
  if(isCampus(r)&&!r.operation){
   const [tx,tz]=pointsFor(r)[nearPoint(r,Math.floor(slot/(4*r.brigades)),t)];
   yaw=Math.atan2(tx-x,tz-z)
  }
  const maxHp=unitMaxHp(k,equipment,doc);
  return {i,t,slot,...(expanded(r)?{people:complement(slot,r),cap:complement(slot,r)}:{}),group:r.pace==='realism'?Math.floor(slot/52)*17+Math.min(16,Math.floor(slot%52/3)):slot>>2,army:Math.floor(slot/(4*r.brigades)),k,
    pending:false,regroup:false,contact:-1,stance:'assault',watchAt:0,covered:false,lastReport:-100,
    home:[x,z],x,z,vision:unitVision(k,equipment,doc,0)*(hasRole({slot,k},r,1)?1.2:1),sup:0,smokeCd:0,kills:0,vet:0,maxHp,
    breach:null,wait:0,safe:false,hp:maxHp,cd:0,dead:0,out:false,
    path:[],yaw,gun:yaw,v:0,mode:'hold',lock:-1,engage:-1,flash:0,shots:0};
 }
 function init(config){
  P.use(null);const r=rules(config);
  const team=config?.team===1?1:0;
  const doctrines=Array.isArray(config?.doctrines)?[validDoctrine(config.doctrines[0]),validDoctrine(config.doctrines[1])]:
   team===1?[validDoctrine(config?.enemyDoctrine),validDoctrine(config?.doctrine)]:[validDoctrine(config?.doctrine),validDoctrine(config?.enemyDoctrine)];
  const u=(isCampus(r)?campusSpawns(r):spawns(r.size)).map((pos,i)=>company(i,r,pos,doctrines));
  const s={...startMatch(r,pointsFor(r)),doctrines,setup:config!==undefined,u,air:initAir(r,P),sight:[null,null],damage:[],smokes:[],events:[],fx:[],serial:0,
    brain:[0,0],tasks:Array(2*r.size).fill(null)};
  if(workEnabled(r))s.engineers=[0,1].map(()=>({supply:75,next:60,review:12}));
  if(s.engineers)Object.assign(s,{sites:[],terrainEpoch:0,siteSequence:0});
  applyCampaign(s,config,equipment);initSiege(s,terrain);initTerrain(s,terrain);P.use(s);for(const v of s.u)enlist(P,v,s);sight(s);return s;
 }
 function log(s,text,t=-1){
  s.events.unshift({at:s.time,text,t});s.events.length=Math.min(s.events.length,18);
 }
 // All seats share this gate. Standing orders call baseOrder themselves so their
 // periodic progress does not cancel the assignment or count as another click.
 function order(s,t,o){
  P.use(s);
  if(!o||s.win>=0||(t!==0&&t!==1)||!Array.isArray(o.ids)||!o.ids.length||
     o.ids.length>s.rules.size||!['move','push','hold','return','target','safe','breach','assign','cancel','deploy','plan','advance','unplan','stance','air','front','defense','op','line','rush','smoke','artillery','work','build','infil'].includes(o.mode))return 0;
  const ids=[...new Set(o.ids.filter(i=>Number.isInteger(i)&&s.u[i]?.t===t))];
  if(!ids.length||o.mode==='deploy'&&s.time!==0||o.mode==='target'&&s.setup&&s.time===0)return 0;
  if(s.battle){
   if(['plan','op','work'].includes(o.mode))return 0;
   if(o.mode==='line'&&(!mapPoint(s.rules,o.x,o.z)||!mapPoint(s.rules,o.x2,o.z2)))return 0;
   if(['assign','infil'].includes(o.mode)&&!(o.mode==='infil'&&o.action==='cancel')&&!(o.mode==='assign'&&o.kind==='reserve')&&(!frontIds(s.battle.phase).includes(o.zone)||s.zones[o.zone]?.secured))return 0;
   if(['move','push','build','air','artillery','breach'].includes(o.mode)&&o.x!=null&&!mapPoint(s.rules,o.x,o.z))return 0
  }
  if(o.mode==='build'||o.mode==='infil'){
   const ok=o.mode==='build'?buildOrder(P,s,t,{...o,ids},baseOrder,cancel,log):infiltrate(s,t,{...o,ids},baseOrder,log);
   s.stats[t].orders+=ok;return ok
  }
  if(s.battle&&o.mode==='assign'&&o.kind==='zone'){
   o={...o,mode:'front',front:frontIds(s.battle.phase).indexOf(o.zone)}
  }
  if(s.battle&&o.mode==='front'){
   const n=sectorOrders(s,t,{...o,ids},job=>dispatch(s,t,job,baseOrder,P,hull,equipment,cancel,log),log);
   if(n)s.stats[t].orders++;return n
  }
  if(o.mode==='work'){const ok=construct(s,t,o,log);s.stats[t].orders+=ok;return ok}
  if(o.mode==='rush')return expedite(s,t,o,log);
  if(o.mode==='air')return airOrder(s,t,o,log);
  if(o.mode==='artillery'){const n=callArtillery(s,t,o,P,log,record);if(n>0)s.stats[t].orders++;return n}
  if(o.mode==='smoke'){const n=deploySmoke(s,t,ids,P,log,call);if(n>0){s.stats[t].orders++;sight(s,true)}return n}
  if(o.mode==='defense')return setDefense(s,t,ids,o.action==='guard'?true:o.action==='auto'?false:null,log);
  const n=dispatch(s,t,{...o,ids},baseOrder,P,hull,equipment,cancel,log);
  if(n>0&&['move','push','return','assign','cancel','hold','stance','target','plan','line'].includes(o.mode)){
   for(const i of ids){const u=s.u[i];delete u.retryOrder;u.recoveries=0;if(u.infil)u.safe=false;delete u.infil;delete u.jobSite;delete u.seeking;delete u.shelter}
  }
  if(n>0&&o.mode==='deploy'&&s.sight){for(const i of ids)enlist(P,s.u[i],s);sight(s)}
  if(n>0)s.stats[t].orders++;
  return n;
 }
 function baseOrder(s,t,o,accepted=[]){
  const mode=o.mode,queue=o.queue===true;
  const units=s.u.filter(a=>a.t===t&&!a.dead&&o.ids.includes(a.i));
  const foe=Number.isInteger(o.enemy)&&s.u[o.enemy];
  if(mode==='target'&&(!foe||foe.t===t||foe.dead||foe.hidden||!seenBy(s,t,foe.i)))return 0;
  const isTravel=mode==='push'||mode==='move';
  if(isTravel||mode==='return'){
   const limits=boundsFor(s.rules);
   if(isTravel&&(!Number.isFinite(o.x)||!Number.isFinite(o.z)||o.x<limits[0]||o.z<limits[1]||
      o.x>limits[2]||o.z>limits[3]))return 0;
   const ids=enqueue(s,units,o.x,o.z,o.formation,queue,mode);
   accepted.push(...ids);return ids.length
  }
  let count=0;
  for(const u of units){
   if(mode==='target'&&u.aa)continue;
   if(mode==='safe'){
    u.safe=!u.safe;
   }else if(mode==='breach'){
    if(u.aa||u.k!==1&&u.k!==3)continue;
    const shot=breachPath(s,u,o);
    if(!shot){
     if(Number.isFinite(o.x)&&Number.isFinite(o.z)&&s.damage.some(d=>!d.hp&&Math.hypot(o.x-d.x,o.z-d.z)<d.r))log(s,'该处已破开',t);
     else if(s.damage.length>=12)log(s,'本局破坏点已达上限',t);
     else log(s,'请选择射程内可见的路障或外墙',t);
     continue;
    }
    cancel(s,u);
    const [x,y,z]=o.fort!=null?[o.x,o.y??shot.end[1],o.z]:shot.end;
    Object.assign(u,{mode,breach:{x,y,z,...(shot.hit.fort?{fort:shot.hit.fort}:{})},lock:-1,engage:-1,v:0,path:[],safe:false,wait:0});
    log(s,call(u)+' 已指定破障点',t);
   }else if(mode==='hold'||mode==='target'){
    cancel(s,u);Object.assign(u,{path:[],breach:null,mode,lock:mode==='target'?foe.i:-1,engage:-1,v:0,wait:0});
    if(u.lock>=0)log(s,call(u)+' 锁定 '+call(foe)+(trace(u,foe,s).hit?' · 遮挡，暂缓射击':''),t);
   }else continue;
   accepted.push(u.i);count++;
  }
  if(!count&&units.length&&mode!=='breach')log(s,call(units[0])+' 无法通行，保留原令',t);
  return count;
 }
 // Check the chassis at bumper and shoulder height against the original
 // solid triangle surfaces as well as the route clearance mask.
 function hull(x,z,yaw,m,damage){
  if(m.r<.6)return true;
  const sn=Math.sin(yaw),cs=Math.cos(yaw),len=m.length*.46;
  const y=P.height(x,z)+.9;
  for(let off of [-m.r*.82,0,m.r*.82]){
   const a=x+off*cs,b=z-off*sn;
   if(P.hit(a-len*sn,y,b-len*cs,a+len*sn,y,b+len*cs,damage))return false;
  }
  return true
 }
 function recover(s,u,dt){
  if(u.out)return;
  u.dead-=dt;
  if(u.dead>1e-7)return;
  if(!canEnter(s,u)){u.heldBack=true;u.dead=3+u.slot%5*.7;return}
  delete u.heldBack;
  const entry=s.battle?arrive(s,u,P,equipment,hull):u.home;
  if(!entry){u.dead=1;return}
  const fresh=company(u.i,s.rules,entry,s.doctrines);
  delete u.retryOrder;u.recoveries=0;delete u.patient;delete u.medic;delete u.builders;delete u.workHere;delete u.runners;
  if(s.battle){fresh.entryAt=s.time;fresh.home=u.home;s.battle.arrived[u.t]+=fresh.people;delete u.entry;delete u.seeking;delete u.jobSite;delete u.infil;delete u.shelter}
  if(!s.battle&&s.u.some(v=>v!==u&&!v.dead&&dist(v,fresh)<7)){u.dead=1;return}
  const style=u.stance,defense=u.aa;
  cancel(s,u);Object.assign(u,fresh,{aa:defense,flak:undefined,rushed:false});stance(u,style);enlist(P,u,s);
  if(s.tasks[u.i])s.tasks[u.i].next=s.time;
  if(!s.battle||u.second)s.stats[u.t].reinforced++;
  if(!s.battle||u.slot%4===0)log(s,call(u)+(s.battle?' 所在梯队进场':' 已重新编入'),u.t);
 }
 function applyDamage(s,v,attacker,amount,attackerUnit=null,j,blast){
    if(blast&&v.men){
     const victims=blast.victims;
     if(!victims?.length)return;
     const dose=amount/Math.max(1,v.cap)*1.7;
     for(const id of victims)wound(v,dose,id);
     amount=0
    }
    const n=amount?protect(s,v,amount,log):0;
    if(!wound(v,n,j)){v.hp=Math.max(0,v.hp-n);attrition(v)}
    if(!v.hp){
     if(attackerUnit)awardKill(s,attackerUnit,v,equipment,log,call);
     if(v.k!==2)s.wrecks.push({id:++s.wreckId,t:v.t,k:v.k,x:v.x,y:P.height(v.x,v.z),z:v.z,yaw:v.yaw,
       at:s.time,seen:seenBy(s,attacker,v.i)?3:2**v.t});
     cancel(s,v);loseUnit(s,v,attacker,log,call);
     if(v.out)s.plans[v.i]=s.tasks[v.i]=null;
     return true
    }
 }
 function step(s,dt,bot){
  P.use(s);
  if(s.win!==-1||!Number.isFinite(dt)||dt<=0)return;
  dt=Math.min(s.rules.limit-s.time,dt);
  s.time=Math.min(s.rules.limit,Math.round((s.time+dt)*1e6)/1e6);
  if(s.battle)for(const u of s.u)if(u.changeLine){cancel(s,u);delete u.changeLine}
  if(s.battle){relieve(s,0,cancel,P);relieve(s,1,cancel,P)}
  directives(s,0,baseOrder,log,P);directives(s,1,baseOrder,log,P);
  if(bot===true||bot===1||bot===2)(s.battle?battleAI:commandAI)(s,1,order,P,dt);
  if(bot===3||bot===2)(s.battle?battleAI:commandAI)(s,0,order,P,dt);
  if(!s.battle&&s.rules.difficulty!=='easy'){
   if(bot===true||bot===1||bot===2)staff(s,1,log);
   if(bot===3||bot===2)staff(s,0,log)
  }
  pump(s);
  tickSmokes(s);
  // Keep roster order for equal distances and right of way. Include anyone
  // due to arrive mid-tick. Collision tests still read the live positions.
  const present=[],observed=[[],[]];
  for(const v of s.u){
   if(v.dead&&(v.out||v.dead-dt>1e-7))continue;
   present.push(v);
   if(!s.sight||s.sight[1-v.t]?.[v.i]===1)observed[1-v.t].push(v)
  }
  for(const u of s.u){
   if(u.dead){recover(s,u,dt);continue}
   if(u.retryOrder&&s.time>=u.retryOrder.at){
    const {goal:[x,z],command}=u.retryOrder;delete u.retryOrder;
    u.recoveries=(u.recoveries||0)+1;
    if(!u.pending&&!u.path.length&&!s.tasks[u.i])baseOrder(s,u.t,{mode:command,x,z,ids:[u.i]})
   }
   let m=equipment[u.k],rangeLimit=gameReach(s,u,equipment),doc=doctrineOf(s,u.t),maxHp=u.maxHp||m.hp;u.cd=Math.max(0,u.cd-dt);u.flash=Math.max(0,u.flash-dt);
   const c2=hqIntact(s,u.t,u.army)&&!isJammed(s,u.t,u.army)?1.3:0.85;
   decaySuppression(u,dt*c2*(hasRole(u,s.rules,4)?1.5:1));
   if(Math.hypot(u.x-u.home[0],u.z-u.home[1])<4)u.hp=Math.min(recoverCap(u)??maxHp,u.hp+dt*maxHp*.035);
   if(u.mode==='breach'&&u.breach){breachTick(s,u,dt,rotate,diff);continue}
   const observing=decide(s,u);
   let e=s.u[u.lock];
   if(e&&(e.dead||!seenBy(s,u.t,e.i))){u.lock=-1;u.mode='hold';e=null}
   let active=false;
   if(!u.safe&&!u.aa&&u.stance!=='scout'){
    if(e)active=dist(u,e)<=rangeLimit&&visible(u,e,s)&&!trace(u,e,s).hit;
    else if(u.mode!=='move'&&u.mode!=='return'){
     const recent=s.u[u.engage];
     if(u.men&&s.time<(u.checkAt||0)&&(!recent||recent.dead||!seenBy(s,u.t,recent.i))){
      e=null;
     }else{
      u.checkAt=s.time+.15+(u.i%4)*.05;
      let range=rangeLimit*rangeLimit;
      for(const v of observed[u.t]){
       if(v.t===u.t||v.dead)continue;
       const d=(v.x-u.x)**2+(v.z-u.z)**2;
       if(d>range||!seenBy(s,u.t,v.i)||!visible(u,v,s)||(!u.men&&trace(u,v,s).hit))continue;
       e=v;range=d
      }
      active=!!e
     }
    }
   }
   if(u.engage<0&&active)log(s,call(u)+' 接触 '+call(e),u.t);
   u.engage=active?e.i:-1;
   if(!u.men&&react(s,u,active?e:null,P,dt))continue;
   const pressing=!!(s.battle&&u.men&&active&&u.mode==='push'&&u.path.length&&u.stance==='assault'&&u.sup<46&&s.tasks[u.i]?.duty==='入点'&&u.bound?.go&&dist(u,e)>22);
   const brake=!pressing&&s.battle&&u.men&&u.mode==='push'&&u.brakeUntil>s.time;
   const closing=active&&u.men&&s.battle&&u.mode==='push'&&e&&(dist(u,e)>46||u.contactAt<s.time&&dist(u,e)>22)&&u.stance==='assault'&&u.sup<55;
   if(s.battle&&u.men&&!active&&!observing)divert(s,u);
   const rolling=active&&!u.men&&clearLane(s,u,e);
   if((!active||closing||pressing||rolling)&&!brake&&!observing&&!u.lostLinkAt&&u.path.length&&!waitForSpace(s,u,pass)){
    const oldX=u.x,oldZ=u.z,goal=u.path.at(-1),command=u.mode;
    if(move(u,s.u,dt,unitSpeed(u.k,equipment,doc,s)*speedScale(u)*(rolling?.38:pressing?.30:closing?.67:1)*(u.delayed?.24:1),s.damage,hull,present)===false){
     const a=s.tasks[u.i];
     if(a){delete a.post;a.next=s.time+.2;a.retries=(a.retries||0)+1}
     else if(goal&&['move','push'].includes(command)&&!u.infil&&!u.jobSite&&(u.recoveries||0)<3){
      u.retryOrder={goal,command,at:s.time+.45+u.i%5*.15}
     }
     if(!u.reportAt||u.reportAt<s.time){
      log(s,call(u)+(a||u.retryOrder?' 前路不通，正在另选路线':' 无可用路径，请改派'),u.t);u.reportAt=s.time+12
     }
    }
    if(!u.men)strikeTrees(P,s,u,m,oldX,oldZ);
   }else u.v=0;
   const face=e||s.u[u.contact];
   let a=face?Math.atan2(face.x-u.x,face.z-u.z):u.yaw;
   u.gun=rotate(u.gun,a,dt*2.2);
   if(!u.men&&active&&Math.abs(diff(u.gun,a))<.04&&!u.cd)fire(s,u,e)
  }
  individuals(P,s,dt);service(P,s);
  for(let h of s.fx)if(!h.done&&s.time-h.t>=h.duration){
    h.done=true;let u=s.u[h.from],v=s.u[h.to];
    if(h.blocked){strike(s,h,u);continue}
    if(!v||v.dead||h.nLife!=null&&h.nLife!==(v.cycles||0))continue;
    const person=h.toMan!=null?v.men?.[h.toMan]:v.men?.filter(m=>m.hp).sort((a,b)=>(a.x-h.b[0])**2+(a.z-h.b[2])**2-(b.x-h.b[0])**2-(b.z-h.b[2])**2)[0];
    if(h.toMan!=null&&!person?.hp)continue;
    const goal=person||v;
    const ground=P.height(goal.x,goal.z);
    if(h.toMan!=null&&person?.pose&&h.b[1]-ground>(person.pose===2?.61:1.28))continue;
    const obstruction=P.hit(...h.a,goal.x,ground+(person?torso(person):equipment[v.k].aim),goal.z,s.damage,h.station);
    if(obstruction){
     if(obstruction.fort){dent(s,obstruction.fort,equipment[u.k].damage,log);P.use(s)}
     continue
    }
    if(Math.hypot(h.b[0]-goal.x,h.b[2]-goal.z)>equipment[v.k].r+1.55)continue;
    const hit=combatDamage(u,person?{...v,x:person.x,z:person.z,shelter:s.battle?!!person.cover?.arrived:!!person.cover}:v,equipment[u.k].damage,P,s);
    if(h.station!=null)hit.amount=3;
    else if(h.man!=null)hit.amount=Math.max(1,Math.round(hit.amount*(s.rules.pace==='realism'?.35:.55)));
    const suppressed=applySuppression(v,suppressAmount(u.k,v.k,hit.amount));
    h.dmg=hit.amount;
    if(hit.tag)h.tag=hit.tag;
    else if(suppressed)h.tag='suppress';
    if(applyDamage(s,v,u.t,hit.amount,u,person?.j))h.blast=true;
  }
  s.fx=s.fx.filter(h=>s.time-h.t<h.duration+(h.blast?1.45:.56));
  fly(s,dt,bot,log,P);
  airBattle(P,s,log,(v,t,n,j)=>applyDamage(s,v,t,n,null,j));
  airEffects(P,s,log,(v,t,n,b)=>applyDamage(s,v,t,n,null,undefined,b));
  tickWargame(s,dt,P,log,record,(v,t,n,u,b)=>applyDamage(s,v,t,n,u,undefined,b),bot);
  tickWorks(s,dt,bot,log);buildTick(P,s,dt,baseOrder,log);tickRelay(s,dt,seenBy,log);
  settleMatch(s,dt,P,log);
  sight(s,false);revealTrees(s);observeTerrain(s,P,log);
 }
 const metrics=s=>({navigation:stats(s),vision:sightStats(s),infantry:P.infantryStats});
 return {init,step,order,routeState,restoreRoutes,fire:(s,...a)=>{P.use(s);return fire(s,...a)},trace:(u,v,s)=>{P.use(s);return trace(u,v,s)},log,hull,perspective,sight:(s,...a)=>{P.use(s);return sight(s,...a)},rules,pump:(s,...a)=>{P.use(s);return pump(s,...a)},pendingCount,metrics,seenBy};
}
