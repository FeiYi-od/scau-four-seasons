import {towerSees} from './sentries.js';
import {airSight} from './aviation.js';
import {smokeBlocks} from './tactics.js';
// Each match owns its observations. Nothing in the caches is serialized into
// a network snapshot, cloned into a new room or retained after the match dies.
const records=new WeakMap();
const blank=()=>({scans:0,checks:0,los:0,arcs:0,hits:0,cached:0,ms:0,lastMs:0});
const live=a=>a&&!a.dead&&!a.out&&!a.hidden;
const bit=t=>2**t; // Two seats only. Unit indices NEVER use bit shifts.
export function sightStats(s){return {...(records.get(s)?.stats||blank())}}

export function seenBy(s,t,i){
 if((t!==0&&t!==1)||!Number.isInteger(i)||i<0||s.setup&&s.time===0)return false;
 const b=s.u[i];
 if(!live(b)||b.t===t)return false;
 // A client predicting an order has already received a filtered snapshot.
 return s.sight ? s.sight[t]?.[i]===1 : !Array.isArray(b.path)&&Number.isFinite(b.x)&&Number.isFinite(b.z);
}

function make(P,n){
 return {P,n,stats:blank(),pairs:new Map(),next:-1,last:-1,revision:0,scanned:-1,
  alive:new Uint8Array(n),observer:new Int32Array(n).fill(-1),cuts:[],smokeSig:'',wreckCount:0};
}

// Wall damage can change between two queries inside the same simulation tick.
// Compare geometric values, not object identity. Discovery flags don't matter.
function context(P,s){
 const n=s.u.length;
 let c=records.get(s);
 if(!c||c.P!==P||c.n!==n){c=make(P,n);records.set(s,c)}
 const damage=s.damage||[],cuts=c.cuts;
 let changed=cuts.length!==damage.length||c.epoch!==(s.terrainEpoch||0);c.epoch=s.terrainEpoch||0;
 for(let i=0;i<damage.length;i++){
  const d=damage[i],prev=cuts[i];
  if(!prev||d.hp!==prev.hp||d.x!==prev.x||d.y!==prev.y||d.z!==prev.z||d.r!==prev.r){
   cuts[i]={hp:d.hp,x:d.x,y:d.y,z:d.z,r:d.r};changed=true;
  }
 }
 const smokes=s.smokes||[];
 let smokeSig='';
 for(let i=0;i<smokes.length;i++)if(smokes[i].until>s.time)smokeSig+=smokes[i].id+',';
 if(smokeSig!==c.smokeSig){c.smokeSig=smokeSig;changed=true}
 if(changed){cuts.length=damage.length;c.revision++;c.pairs.clear()}
 return c;
}

export function observation(P,eye,aim,path,log){
 // One directed pair can be queried during acquisition, tracking, firing and
 // the closing visibility pass. Either endpoint moving invalidates its entry.
 function pair(c,a,b){
  const i=a.i*c.n+b.i;
  let p=c.pairs.get(i);
  if(!p){
   p={};c.pairs.set(i,p);
  }
  if(p.ax!==a.x||p.az!==a.z||p.bx!==b.x||p.bz!==b.z||p.ak!==a.k||p.bk!==b.k){
   p.ax=a.x;p.az=a.z;p.ak=a.k;p.bx=b.x;p.bz=b.z;p.bk=b.k;
   p.clear=undefined;p.curve=null;
  }
  return p;
 }
 function line(c,a,b,s){
  const p=pair(c,a,b);
  if(p.clear!==undefined){c.stats.cached++;return p.clear}
  const from=eye(a),to=aim(b);
  if(smokeBlocks(s,...from,...to))return p.clear=false;
  c.stats.los++;c.stats.hits++;
  return p.clear=!P.hit(...from,...to,s.damage);
 }
 function visible(a,b,s){
  if(!s)return !P.hit(...eye(a),...aim(b));
  return line(context(P,s),a,b,s);
 }
 function trace(a,b,s){
  if(!s)return path(a,aim(b));
  const c=context(P,s),p=pair(c,a,b);
  if(p.curve){c.stats.cached++;return p.curve}
  c.stats.arcs++;
  return p.curve=path(a,aim(b),s,c.stats);
 }
 function canSpot(c,s,a,b){
  if(!live(a)||a.t===b.t)return false;
  if((a.x-b.x)**2+(a.z-b.z)**2>a.vision*a.vision)return false;
  return line(c,a,b,s);
 }
 function reveal(c,s,objects,wreck){
  for(const d of objects){
   // Wrecks remain known to the side that owned the unit.
   if(wreck&&(d.t===0||d.t===1))d.seen=(d.seen||0)|bit(d.t);
   if(d.seen===3)continue;
   const y=wreck?(Number.isFinite(d.y)?d.y:P.height(d.x,d.z))+.55:d.y;
   for(const a of s.u){
    if(!live(a)||d.seen&bit(a.t)||(d.x-a.x)**2+(d.z-a.z)**2>a.vision*a.vision)continue;
    const from=eye(a);
    c.stats.hits++;c.stats.los++;
    if(!P.hit(...from,d.x+(a.x-d.x)*.008,y+(from[1]-y)*.008,d.z+(a.z-d.z)*.008,s.damage)){
     d.seen=(d.seen||0)|bit(a.t);
     if(d.seen===3)break;
    }
   }
  }
 }
 function sight(s,force=true){
  const started=performance.now(),c=context(P,s),n=c.n,wrecks=s.wrecks||[];
  let full=force||s.time<c.last||s.time+1e-7>=c.next||s.time>0&&c.last===0||
    c.scanned!==c.revision||c.wreckCount!==wrecks.length;
  s.sight??=[null,null];
  for(let t=0;t<2;t++){
   if(!(s.sight[t] instanceof Uint8Array)||s.sight[t].length!==n){
    s.sight[t]=new Uint8Array(n);full=true;
   }else s.sight[t].fill(0);
  }
  for(const a of s.u){
   const alive=live(a)?1:0;
   if(c.alive[a.i]!==alive){c.alive[a.i]=alive;full=true}
  }
  // Discover new contacts at 5 Hz. Recheck the previous observer of every
  // known contact every tick; never publish an out-of-sight movement sample.
  for(const b of s.u){
   const old=c.observer[b.i];
   if(!live(b)){c.observer[b.i]=-1;continue}
   if(old<0&&!full)continue;
   let observer=-1;
   if(old>=0&&canSpot(c,s,s.u[old],b))observer=old;
   else for(const a of s.u)if(a.i!==old&&canSpot(c,s,a,b)){observer=a.i;break}
   c.observer[b.i]=observer;
   if(observer>=0)s.sight[1-b.t][b.i]=1;
  }
  if(full){
   reveal(c,s,s.damage||[],false);reveal(c,s,wrecks,true);
   c.wreckCount=wrecks.length;c.scanned=c.revision;c.stats.scans++;c.next=s.time+.2;
  }else c.stats.checks++;
  if(s.sites?.some(b=>b.kind==='tower'&&b.guard!=null))for(const b of s.u){
   if(live(b)&&!s.sight[1-b.t][b.i]&&towerSees(P,s,b))s.sight[1-b.t][b.i]=1
  }
  airSight(P,s,full,log,c.stats);
  c.last=s.time;
  c.stats.lastMs=performance.now()-started;
  c.stats.ms+=c.stats.lastMs;
 }
 return {visible,trace,sight};
}
