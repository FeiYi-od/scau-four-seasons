import {requestLink,restoreLink} from './formationLink.js';
import {shareLane,bypassFile} from './makeRoom.js';
import {initSpacing,nextPlace,restPlace,privateFlags,succession} from './spacing.js';
import {rejoin,routeOne} from './actorRoute.js';
import {advance,sampleSpace} from './actorMotion.js';
import {fits,changePose,muzzle,torso,coordinate,assignment,progress} from './squadMotion.js';
import {cell,neighbours as offsets,claim,findPlace,maintain,checkEdge,notice} from './shelter.js';
import {attend,footReach} from './contact.js';
import {assignedHands,continueMove} from './exposure.js';
import {hasRole,specialists} from './specialty.js';
// The squad cursor owns the long route. Each member owns its movement,
// line of sight, reload, hit points and decisions, including while off camera.
import {smokeBlocks,reloadScale} from './tactics.js';
const sq=(x,z)=>x*x+z*z;
const delta=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));
const clamp=(v,k)=>Math.max(-k,Math.min(v,k));
const active=u=>u.k===2&&u.people>0&&!u.dead&&!u.out;
const layout=Array.from({length:15},(_,j)=>j?[(j%2?1:-1)*(1.32+((j>>1)%2)*1.16),1.4-Math.floor((j-1)/2)*1.32]:[0,0]);
export function enlist(P,u,s){
 if(!active(u))return;
 const crowd=[];
 if(s?.battle)for(const a of s.u){
  if(a===u||a.dead||a.out||!a.men)continue;
  for(const p of a.men)if(p.hp&&sq(p.x-u.x,p.z-u.z)<20**2)crowd.push(p)
 }
 const cs=Math.cos(u.yaw),sn=Math.sin(u.yaw),hp=u.maxHp/u.cap;
 u.leader=-1;u.changeAt=0;u.inFile=false;u.stagingAt=null;u.widthAt=u.releaseFile=u.fileCount=u.rankAt=0;
 u.detours=0;u.men=[];u.bound=null;u.contactAt=0;u.trail=[];u.brakeUntil=0;u.waitLine=0;u.lineAt=0;u.passUntil=0;u.queueStart=0;u.reroutedAt=-100;u.bypasses=0;u.spreadBound=0;u.delayed=false;u.bindAfter=u.lostLinkAt=0;u.checkAt=0;u.heading=u.yaw;u.personnelHp=u.hp;
 for(let j=0;j<u.cap;j++){
  let [side,depth]=layout[j],x=u.x,z=u.z;
  if(s?.battle){
   // Distribute new arrivals on connected ground before their first tick.
   // A later pass relaxes spacing if the entrance is genuinely narrow.
   let best=-1;
   for(let k=0;k<100;k++){
    const a=k*2.39996+j+u.i,d=2+(k%25)*.47;
    const X=k?u.x+Math.cos(a)*d:u.x+side*3*cs+depth*1.85*sn;
    const Z=k?u.z+Math.sin(a)*d:u.z-side*3*sn+depth*1.85*cs;
    if(!P.segment(u.x,u.z,X,Z,.32))continue;
    let clearance=21;
    for(const p of crowd){clearance=Math.min(clearance,sq(X-p.x,Z-p.z));if(clearance<=best)break}
    if(clearance>best){x=X;z=Z;best=clearance;if(best>=16)break}
   }
   crowd.push({x,z})
  }else for(let k=0;k<65;k++){
   const a=k*2.4+j,d=1+.1*k;
   const X=k?u.x+Math.cos(a)*d:u.x+side*cs+depth*sn;
   const Z=k?u.z+Math.sin(a)*d:u.z-side*sn+depth*cs;
   if(P.segment(u.x,u.z,X,Z,.32)&&!u.men.some(p=>sq(X-p.x,Z-p.z)<1.02)){x=X;z=Z;break}
  }
  const id=u.i*16+j;
  u.men.push({id,j,x,z,side,depth,team:u.t,tight:false,requestAt:0,glance:0,vx:0,vz:0,yaw:u.yaw,speed:0,hp:j<u.people?hp:0,
   next:(id%7)*.05,ready:(id%17)*.09,shots:0,flash:-1,target:-1,cover:null,rest:0,stuck:0,tx:x,tz:z,
   work:false,runner:false,help:false,aiming:false,relocating:false,track:false,
   avoid:null,post:null,reposition:null,exposure:null,returnPath:null,nextInBin:null,shiftTo:null,step:null,
   ax:x,az:z,look:u.yaw,lookUntil:0,faceX:0,faceZ:0,shiftUntil:0,focusUntil:0,
   foe:-1,victim:-1,life:0,blocked:-1,blockedUntil:0,searchAfter:0,retry:0,skipUntil:0,
   trySide:0,steadyAt:0,warn:undefined,settled:0,pose:0,poseReady:0,nextLow:0,role:0,boundStart:-1,crawling:false,crawlUntil:0})
  if(s?.battle)initSpacing(u,u.men[j]);
 }
 if(s?.battle)succession(u)
}
function total(u){
 let sum=0,n=0;
 for(const p of u.men)if(p.hp>1e-6){sum+=p.hp;n++}else p.hp=0;
 u.people=n;if(u.orderCount!=null&&u.orderCount!==n)succession(u);
 u.hp=u.personnelHp=Math.min(u.maxHp,Math.round(sum*1e6)/1e6)
}
export function wound(u,n,j){
 if(!u.men)return false;
 if(Number.isInteger(j)){
  const m=u.men[j];if(m?.hp)m.hp=Math.max(0,m.hp-n)
 }else{
  // Explosive effects without a specified victim allocate damage to
  // individual survivors. Damage from a bullet never transfers.
  for(const m of u.men){if(n<=0)break;if(!m.hp)continue;
   const k=Math.min(m.hp,n);m.hp-=k;n-=k
  }
 }
 total(u);return true
}
function heal(u){
 let n=u.hp-u.personnelHp;
 if(Math.abs(n)<.00001)return;
 if(n<0)return wound(u,-n);
 for(const m of u.men)if(m.hp&&n>0){const k=Math.min(n,Math.max(0,u.maxHp/u.cap-m.hp));m.hp+=k;n-=k}
 total(u)
}
// Canonicalize signed zero so an offline view and a JSON round trip have
// the same quantized positions and headings.
const hundredths=x=>Math.round(100*x)+0;
export function packFoot(u,now,own=true){
 if(!u.men||u.dead)return;
 const a=[];
 for(const p of u.men)if(p.hp){
  let flags=(p.flash>now?1:0)|(p.cover?2:0)|(p.work?4:0)|(p.runner?8:0)|
   (p.avoid?16:0)|(p.help?32:0)|(p.relocating?128:p.aiming?64:0)|
   (p.cover?.arrived?256:0)|(p.pose===2?1024:p.pose===1?512:0)|
   (p.crawling?8192:0)|(p.cover?.peek?16384:0);
  if(own)flags|=privateFlags(u,p)|(p.role===1?2048:p.role===2?4096:0);
  a.push(p.j,hundredths(p.x),hundredths(p.z),hundredths(p.yaw),
   Math.round(10*p.speed),Math.ceil(100*p.hp*u.cap/u.maxHp),flags)
 }
 return a
}
export function soldierLine(P,s,p,q,fromHeight=muzzle(p)){
 const h=P.height(p.x,p.z)+fromHeight,y=P.height(q.x,q.z)+torso(q);
 return !smokeBlocks(s,p.x,h,p.z,q.x,y,q.z)&&!P.hit(p.x,h,p.z,q.x,y,q.z,s.damage)
}
// Search a short fan of reachable locations. Persist the chosen location
// through the next reaction cycle, so a noisy contact can't flip the squad.
function refuge(P,s,m,e,now){
 let best=null,cost=1e6;
 for(let i=0;i<9;i++){
  const a=(m.id+i)*2.4,d=1.7+(i%4)*1.35,x=m.x+Math.cos(a)*d,z=m.z+Math.sin(a)*d;
  if(!P.segment(m.x,m.z,x,z,.32))continue;
  if(!P.hit(e.x,P.height(e.x,e.z)+1.3,e.z,x,P.height(x,z)+1.0,z,s.damage))continue;
  const c=d+(i%2)*.3;if(c<cost){best={x,z,until:now+2.4+(m.id%5)*.26};cost=c}
 }
 return best
}
function fire(P,s,u,m,v,w,checked=false){
 const now=s.time,d=Math.sqrt(sq(m.x-w.x,m.z-w.z));
 const gun=Math.atan2(w.x-m.x,w.z-m.z);
 m.look=gun;m.lookUntil=now+.6;
 if(d>(s.battle?footReach:41)||Math.abs(delta(gun,m.yaw))>.53||m.ready>now)return;
 if(!checked&&!soldierLine(P,s,m,w)){
  m.blocked=v.i;m.blockedUntil=now+1.25;return
 }
 const a=[m.x,P.height(m.x,m.z)+muzzle(m),m.z],b=[w.x,P.height(w.x,w.z)+torso(w),w.z];
 const duration=Math.max(.08,d/76);
 m.ready=now+(2.85+(m.id*7+m.shots*3)%13*.115)*reloadScale(u)*(s.rules.pace==='realism'?1.46:1);
 m.shots++;m.flash=now+.13;m.target=v.i;
 u.flash=.14;u.shots++;s.stats[u.t].shots++;
 s.fx.push({n:++s.serial,audience:s.sight[1-u.t][u.i]?3:1<<u.t,from:u.i,man:m.j,to:v.i,toMan:w.j,
  nLife:v.cycles||0,t:now,duration,arc:0,a,b,blocked:false,done:false})
}
function think(P,s,u,m,enemies,danger,now,budget){
 const wasAiming=m.aiming,wasAdvancing=m.role===2&&m.crawling;
 m.rejoining=false;
 if(s.battle)m.tight=!(P.walkRoom?.(m.x,m.z)??P.clear?.(m.x,m.z,2.4));
 m.role=0;m.work=m.runner=m.help=m.aiming=m.relocating=false;
 m.next=now+.36+(m.id%5)*.035;
 const permitted=!u.safe&&!u.aa&&u.stance!=='scout'&&u.mode!=='move'&&u.mode!=='return';
 let best=null,near=Infinity;
 if(permitted)for(const e of enemies){
  const d=sq(m.x-e.x,m.z-e.z);
  const score=d-(s.battle&&e.i===m.foe&&now<m.focusUntil?380:0)+((e.i*37+m.id*13)%43)*7+(m.blocked===e.i&&m.blockedUntil>now?2500:0);
  if(score<near&&d<(s.battle?(footReach+12)**2:56*56)&&(u.lock<0||u.lock===e.i)){best=e;near=score}
 }
 const onTask=s.battle?assignedHands(u,m):u.jobSite||u.infil;
 if(m.cover&&(!permitted||onTask))m.cover=null;
 if(s.battle&&m.cover)maintain(P,s,u,m,enemies.find(e=>e.i===m.cover.enemy)||best,now);
 else if(m.cover&&(m.cover.until<now||sq(m.x-u.x,m.z-u.z)>14*14))m.cover=null;
 if(danger&&!onTask&&sq(danger.x-m.x,danger.z-m.z)<danger.radius**2){
  m.cover=null;const a=Math.atan2(m.z-danger.z,m.x-danger.x)+((m.j%3)-1)*.28;
  for(const k of [0,.8,-.8]){
   const x=m.x+6*Math.cos(a+k),z=m.z+6*Math.sin(a+k);
   if(P.segment(m.x,m.z,x,z,.32)){m.avoid={x,z,until:danger.impactAt+1.4};break}
  }
 }
 if(m.avoid&&m.avoid.until<now)m.avoid=null;
 if(!permitted||m.avoid)m.shiftUntil=0;
 const role=assignment(u,m,now);
 m.threat=!!best;
 if(best)m.alertUntil=now+1.55;
 if(m.reposition&&continueMove(P,s,u,m,now,permitted))return;
 if(best&&role===2&&progress(P,u,m,best,now)){m.post=null;return}
 if(s.battle&&best&&!m.avoid&&!m.cover&&!onTask&&now>=m.rest&&near<72**2&&
    (u.engage>=0||wasAiming||m.focusUntil>now||u.sup>3||!u.path.length)&&budget.places>0){
  budget.places--;
  m.rest=now+1.65+(m.id%9)*.19;
  m.cover=findPlace(P,s,u,m,best,now,budget);
  if(m.cover){
   m.shiftUntil=0;m.post=m.stepAside=m.exposure=null;
   if(sq(m.cover.x-m.x,m.cover.z-m.z)<.85**2)maintain(P,s,u,m,best,now)
  }
 }
 if(s.battle&&best&&m.cover?.arrived)checkEdge(P,s,u,m,best,now,budget);
 // Lower the body behind a real low wall while reloading. Rise early
 // enough to settle again, without shortening the shot cooldown.
 const readyBehindCover=m.cover?.arrived&&m.cover.upper&&m.ready<=now+1.15;
 if(best&&!m.avoid&&(!m.cover||readyBehindCover||m.cover.peek?.ready)){
  if(!s.battle&&now>=m.rest&&(u.sup>4||m.hp<u.maxHp/u.cap||u.stance==='guard'||m.id%4===0)&&!u.jobSite){
   m.rest=now+5+(m.id%7)*.32;
   m.cover=refuge(P,s,m,best,now)
  }
  if(s.battle){
   if(attend(P,s,u,m,best,now,soldierLine,fire,budget,role)){
    // Finishing a crawl should not lock the entire supporting group
    // prone. Restore the kneeling preference from firingPose once at
    // handoff, only if the new height also has a clear line of sight.
    if(wasAdvancing&&role===1&&!m.cover&&!m.relocating&&m.pose===2&&now>=m.poseReady&&
       u.sup<40&&(m.id*7)%5>=3){
     const q=best.men?best.men[m.victim]:best;
     if(q&&soldierLine(P,s,m,q,1.01))changePose(m,1,now)
    }
    notice(P,s,u,m,best,now);
    m.post=null;
    if(m.relocating)m.cover=null;
    else if(role===1)m.role=1;
    return
   }
  }else if(!m.cover){
   const foe=best.men;
   if(foe){
    let q=null,d=41**2;
    for(let k=0;k<foe.length;k++){
     const w=foe[(k+m.j*3+Math.floor(now))%foe.length];if(!w.hp)continue;
     const D=sq(w.x-m.x,w.z-m.z);
     if(D<d){q=w;d=D;if(D<30**2)break}
    }
    if(q)fire(P,s,u,m,best,q)
   }else fire(P,s,u,m,best,best)
  }
 }
 m.track=false;
 const stop=m.avoid||m.cover?.peek||m.cover;
 if(stop){m.post=null;m.tx=stop.arrived?m.x:stop.x;m.tz=stop.arrived?m.z:stop.z;return}
 if(role===1&&best&&m.focusUntil>now&&sq(u.x-m.x,u.z-m.z)<15**2){
  m.tx=m.x;m.tz=m.z;m.look=Math.atan2(best.x-m.x,best.z-m.z);m.lookUntil=now+.72;
  return
 }
 if(s.battle&&rejoin(P,u,m,now,budget))return;
 const towards=(target,x,z,flag)=>{
  if(!P.segment(m.x,m.z,x,z,.32))return false;
  m.tx=x;m.tz=z;m.look=Math.atan2(target.x-m.x,target.z-m.z);m.lookUntil=now+.7;m[flag]=true;return true
 };
 const b=u.workHere;
 if(b&&u.builders.includes(m)&&!best){
  const angle=Math.atan2(u.z-b.z,u.x-b.x);
  for(const turn of [0,.9,-.9,1.8,-1.8]){
   const a=angle+(u.builders.indexOf(m)-1)*.65+turn;
   if(towards(b,b.x+(b.dx+1.6)*Math.cos(a),b.z+(b.dz+1.6)*Math.sin(a),'work'))return
  }
 }
 if(u.runners?.includes(m)){
  const v=s.zones[s.battle.ops[u.t]?.zone];
  if(v&&sq(v.x-u.x,v.z-u.z)<18**2&&towards(v,v.x+Math.sin(m.id)*3,v.z+Math.cos(m.id)*3,'runner'))return
 }
 const patient=u.patient;
 
 if(patient&&m===u.medic&&!best&&towards(patient,patient.x+Math.sin(m.id),patient.z+Math.cos(m.id),'help'))return;
 // Individual reachable lookout positions persist while the squad is halted.
 if(s.battle&&(!u.path.length||u.engage>=0&&Math.abs(u.v)<.1)&&!u.jobSite&&!u.infil){
  if(m.post&&sq(m.post.ax-u.x,m.post.az-u.z)>16)m.post=null;
  if(!m.post||now>m.post.until&&(!P.segment(m.x,m.z,m.post.x,m.post.z,.32)||!!best&&m.blockedUntil>now)){
   m.post=restPlace(P,u,m,now,budget,best)
  }
  if(m.post){m.tx=m.post.x;m.tz=m.post.z;return}
  if(sq(m.x-u.x,m.z-u.z)<16**2&&P.segment(m.x,m.z,u.x,u.z,.32)){
   m.tx=m.x;m.tz=m.z;return
  }
 }else m.post=null;
 const cs=Math.cos(u.heading),sn=Math.sin(u.heading),w=m.side*(best?1.34:1);
 const depth=m.depth;
 const [x,z]=s.battle?nextPlace(P,u,m,now,cs,sn,best):[u.x+cs*w+sn*depth,u.z-sn*w+cs*depth];
 if(P.segment(m.x,m.z,x,z,.32)&&P.segment(u.x,u.z,x,z,.32)){m.tx=x;m.tz=z;m.track=true;m.ax=u.x;m.az=u.z;return}
 if(s.battle){
  if(u.inFile){
   const along=(x-u.x)*sn+(z-u.z)*cs;
   const X=u.x+sn*along,Z=u.z+cs*along;
   if(P.segment(m.x,m.z,X,Z,.32)&&P.segment(u.x,u.z,X,Z,.32)){
    m.tx=X;m.tz=Z;m.track=true;m.ax=u.x;m.az=u.z;return
   }
  }
  for(const n of [.62,.32]){
   const tx=u.x+(x-u.x)*n,tz=u.z+(z-u.z)*n;
   if(P.segment(m.x,m.z,tx,tz,.32)&&P.segment(u.x,u.z,tx,tz,.32)){m.tx=tx;m.tz=tz;return}
  }
 }
 if(P.segment(m.x,m.z,u.x,u.z,.32)){m.tx=u.x;m.tz=u.z;return}
 for(let j=u.trail.length-1;j>=0;j--){
  const p=u.trail[j];
  if(P.segment(m.x,m.z,p.x,p.z,.32)){m.tx=p.x;m.tz=p.z;return}
 }
 // Local bypass around a newly finished object, limited to one turn.
 let d=Infinity;
 for(let j=0;j<10;j++){
  const X=m.x+Math.cos(j*.628)*3.5,Z=m.z+Math.sin(j*.628)*3.5,D=sq(X-u.x,Z-u.z);
  if(D<d&&P.segment(m.x,m.z,X,Z,.32)){d=D;m.tx=X;m.tz=Z}
 }
}

const caches=new WeakMap();
export function individuals(P,s,dt){
 if(s.rules.roster!=='battalion')return;
 let bins=caches.get(s);if(!bins){bins=new Map();caches.set(s,bins)}
 bins.clear();
 const budget={route:null,places:7,edges:3,shifts:4,bins,claims:[new Map(),new Map()]};
 const now=s.time,foes=[[],[]],vehicles=[],alerts=[[],[]],infantry=[];
 for(const b of s.wg?.barrages||[])if(!b.done&&b.kind==='he')for(let i=0;i<2;i++)if(b.t!==i)alerts[i].push(b);
 for(const u of s.u)if(!u.dead&&!u.out){
  if(s.sight[1-u.t]?.[u.i])foes[1-u.t].push(u);
  if(u.k!==2){vehicles.push(u);continue}
  if(!u.men)enlist(P,u,s);
  if(!u.men)continue;
  infantry.push(u);
  heal(u);if(s.battle&&u.orderCount!==u.people)succession(u);
  let radius=0,near=Infinity,front=null;
  for(const m of u.men)if(m.hp){
   const offset=sq(m.x-u.x,m.z-u.z);
   radius=Math.max(radius,offset);
   if(offset<near){near=offset;front=m}
   m.team=u.t;
   if(s.battle&&m.interval==null)initSpacing(u,m);
   if(m.reposition)claim(budget.claims[u.t],m,m.reposition);
   if(s.battle&&m.post&&!m.cover)claim(budget.claims[u.t],m,m.post);
   if(s.battle&&m.cover){claim(budget.claims[u.t],m,m.cover);if(m.cover.peek)claim(budget.claims[u.t],m,m.cover.peek)}
   const key=cell(m.x,m.z);m.nextInBin=bins.get(key);bins.set(key,m);
  }
  u.spreadBound=Math.sqrt(radius);
  // A fixed hold or player-placed rally is a real rendezvous. A
  // detached route cursor is recoverable without abandoning that order.
  if(s.battle){
   if(u.path.length||s.tasks?.[u.i]?.sector!=null)requestLink(u,front,near,now,budget);
   else u.lostLinkAt=0
  }
 }
 for(const u of infantry)if(active(u)){
  if(Math.abs(u.v)>.1)u.heading+=clamp(delta(u.yaw,u.heading),dt*1.25);
  const tail=u.trail.at(-1);
  if(!tail||sq(u.x-tail.x,u.z-tail.z)>1.4){u.trail.push({x:u.x,z:u.z});if(u.trail.length>(s.battle?68:30))u.trail.shift()}
  u.workHere=u.jobSite&&s.sites.find(b=>b.id===u.jobSite&&!b.built&&sq(u.x-b.x,u.z-b.z)<100);
  if(u.workHere)u.builders=specialists(u,s.rules,2,3);
  u.runners=u.infil?specialists(u,s.rules,1,3):null;
  if(hasRole(u,s.rules,3)&&u.engage<0&&!u.path.length){
   if(now>=(u.aidAt||0)){
    u.aidAt=now+1;u.patient=null;u.medic=specialists(u,s.rules,3,1)[0];
    const a=s.u.find(v=>v.t===u.t&&active(v)&&v.engage<0&&v.hp<v.maxHp*v.people/v.cap-.01&&sq(v.x-u.x,v.z-u.z)<12**2&&P.segment(u.x,u.z,v.x,v.z,.32));
    const p=a?.men?.find(m=>m.hp>0&&m.hp<a.maxHp/a.cap-.01);
    if(p&&u.medic){
     u.patient={x:p.x,z:p.z};
     if(sq(p.x-u.medic.x,p.z-u.medic.z)<9){p.hp=Math.min(a.maxHp/a.cap,p.hp+1.25);total(a)}
    }
   }
  }else u.patient=null;
  const near=vehicles.filter(v=>sq(v.x-u.x,v.z-u.z)<400);
  const threats=foes[u.t].filter(e=>sq(e.x-u.x,e.z-u.z)<(s.battle?84**2:72**2));
  const danger=alerts[u.t].find(b=>sq(u.x-b.x,u.z-b.z)<44**2);
  const works=s.sites?.filter(b=>!b.built&&sq(u.x-b.x,u.z-b.z)<400);
  const march=s.rules.pace==='realism'?2.2:3.65;
  coordinate(s,u,now);
  const cs=Math.cos(u.heading),sn=Math.sin(u.heading);
  // A file occupies genuine length along a narrow link. Measure its lag
  // against that length, then contract the allowance as the group emerges.
  const allowance=s.battle&&u.path.length&&(u.inFile||u.flowing)?
   Math.min(33,17+u.people*1.05):s.battle?17:18;
  let sheltered=0,lag=0;
  for(const m of u.men)if(m.hp){
   if(now>=m.next||(danger&&m.warn!==danger.id)||(s.battle&&m.cover&&m.cover.epoch!==s.terrainEpoch)){
    m.warn=danger?.id;think(P,s,u,m,threats,danger,now,budget);
    if(s.battle){
     if(m.post?.arrived)shareLane(P,u,m,now,budget);
     if(m.rejoining||m.stepAside)bypassFile(P,u,m,now,budget);
     sampleSpace(P,u,m,bins);
     const was=m.crawling;m.crawling=false;
     if(!m.aiming||m.relocating){
      const d=sq(m.tx-m.x,m.tz-m.z);
      const active=!m.avoid&&!m.work&&!m.runner&&!m.help&&!m.track&&!m.cover?.arrived&&!m.cover?.peek;
      // Crawling has no lateral footwork. If another person blocks a
      // prolonged crawl, stand and let the walking controller sidestep.
      if(was&&m.stuck>1.15&&(m.relocating||m.cover&&!m.cover.arrived)){
       m.strideUntil=now+1.9;
       if(m.reposition)m.reposition.low=false
      }
      const crawl=active&&!(m.strideUntil>now)&&d>.34**2&&d<13**2&&
       (m.alertUntil>now||u.sup>5)&&
       (m.reposition?m.reposition.low:m.cover?m.cover.low:m.pose===2||m.relocating||m.role===2||u.sup>12)&&
       (was||!(m.nextLow>now)||m.pose===2)&&fits(P,m,{x:m.tx,z:m.tz});
      const low=active&&!m.rejoining&&!m.cover&&!m.relocating&&m.speed<.5&&d<1&&(m.threat||u.engage>=0||u.sup>5);
      m.crawling=!!crawl;
      changePose(m,crawl?2:m.cover?.arrived?(m.cover.hidePose||1):low?1:0,now)
     }
    }
   }
   const d2=sq(u.x-m.x,u.z-m.z);
   if(d2>allowance*allowance)lag++;
   if(s.battle){
    if(m.cover?.arrived)sheltered++;
    advance(P,u,m,now,dt,bins,near,works,march,cs,sn,d2);
    continue
   }
   let dx=m.tx-m.x,dz=m.tz-m.z;
   if(m.track&&d2<225){
    dx+=u.x-m.ax;dz+=u.z-m.az;
    // Keep moving between staggered high-level decisions.
    dx+=Math.sin(u.heading)*u.v*.5;dz+=Math.cos(u.heading)*u.v*.5
   }
   const d=Math.sqrt(dx*dx+dz*dz);
   if(m.cover&&d<.55)sheltered++;
   const speed=Math.min(march,Math.max(0,(d-.16)*2.1));
   let vx=d?dx*speed/d:0,vz=d?dz*speed/d:0;
   const key=cell(m.x,m.z);
   for(const k of offsets)for(let q=bins.get(key+k);q;q=q.nextInBin){
    if(q===m)continue;
    let a=m.x-q.x,b=m.z-q.z;const len=a*a+b*b;
    if(len>1.1**2)continue;
    if(len<.0001){a=m.id<q.id?-.12:.12;b=0}
    const D=Math.sqrt(a*a+b*b),f=(1.1-D)*(D<.84?7.5:4.4)/D;
    vx+=a*f;vz+=b*f
   }
   for(const v of near){
    const a=m.x-v.x,b=m.z-v.z,L=Math.sqrt(a*a+b*b)||.01;
    if(L<3.3){vx+=a*(3.3-L)*4/L;vz+=b*(3.3-L)*4/L}
   }
   for(const b of works||[]){
    const a=m.x-b.x,c=m.z-b.z;
    if(Math.abs(a)<b.dx+.84&&Math.abs(c)<b.dz+.84){
     if(b.dx-Math.abs(a)<b.dz-Math.abs(c))vx=(a<0?-1:1)*2;
     else vz=(c<0?-1:1)*2
    }
   }
   const cap=march;
   const len=Math.sqrt(vx*vx+vz*vz),k=len>cap?cap/len:1,ease=Math.min(1,dt*7.8);
   m.vx+=(vx*k-m.vx)*ease;m.vz+=(vz*k-m.vz)*ease;
   let x=m.x+m.vx*dt,z=m.z+m.vz*dt;
   if(m.vx*m.vx+m.vz*m.vz<.003){x=m.x;z=m.z;m.vx=m.vz=0}
   else if(!P.segment(m.x,m.z,x,z,.32)){
    if(P.segment(m.x,m.z,x,m.z,.32)){z=m.z;m.vz=0}
    else if(P.segment(m.x,m.z,m.x,z,.32)){x=m.x;m.vx=0}
    else{x=m.x;z=m.z;m.vx=m.vz=0}
   }
   m.x=x;m.z=z;m.speed=Math.sqrt(m.vx*m.vx+m.vz*m.vz);
   if(m.speed>.76){m.faceX=(m.faceX||0)*.73+m.vx*.27;m.faceZ=(m.faceZ||0)*.73+m.vz*.27}
   const angle=now<m.lookUntil?m.look:m.speed>.76&&sq(m.faceX,m.faceZ)>.24?Math.atan2(m.faceX,m.faceZ):m.yaw;
   m.yaw+=clamp(delta(angle,m.yaw),dt*3.9);

  }
  u.shelter=sheltered>0;u.delayed=lag>u.people*(s.battle?.29:.45)
 }
 if(!restoreLink(P,s,budget))routeOne(P,budget.route,now);
 // Avoid retaining neighbouring members across matches and snapshots.
 for(const u of infantry)for(const p of u.men)p.nextInBin=null
}
