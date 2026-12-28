import {chapters,complement,attached,count} from './organization.js';
import {doctrineOf,unitVision} from './tactics.js';

// A replay is self-contained. This part of the simulator has no DOM, storage or clock.
const whole=(v,max)=>Number.isInteger(v)&&v>=0&&v<=max;
export const chapterCapacity=i=>138*(i+1);
export const strength=row=>row.groups.reduce((n,[people])=>n+people,0);
export const veterans=row=>row.groups.filter(([people,vet])=>people&&vet>0).length;
export const phase=book=>book.rows.length===chapters.length?'complete':
 book.rows.at(-1)?.choice===null?'choice':'ready';
export const newBook=id=>({version:1,id,rows:[]});
export const choices=['bus','relay'];
export const honours=[
 {name:'齐队',goal:'至少 118 人在场',earned:r=>strength(r)>=118},
 {name:'三方通话',goal:'收官时稳控至少三点',earned:r=>r.zones>=3},
 {name:'全员应答',goal:'三个连各保留至少 69 人',earned:r=>[0,1,2].every(i=>strength({groups:r.groups.slice(i*16,i*16+16)})>=69)}
];

// Derive the new roster from the previous *actual* slot results. Rebuilt crews
// return at full strength. Withdrawn elements lose all previous experience.
export function muster(book){
 const i=book.rows.length,previous=book.rows.at(-1),bus=previous?.choice==='bus';
 const groups=Array.from({length:chapters[i].size},(_,slot)=>{
  const cap=complement(slot),last=previous?.groups[slot];
  if(!last)return [cap,0];
  const [n,vet]=last;
  return [bus||attached(slot)?cap:n+Math.ceil((cap-n)/2),n?vet:0]
 });
 const promoted=[];
 let supply=75;
 if(previous){
  const bonus=honours[i-1].earned(previous)?1:0;
  const eligible=previous.groups.map(([n,vet],slot)=>({n,vet,slot}))
   .filter(a=>a.n>0&&a.vet<2)
   .sort((a,b)=>b.vet-a.vet||b.n/complement(b.slot)-a.n/complement(a.slot)||a.slot-b.slot);
  for(const a of eligible.slice(0,(bus?2:0)+bonus)){
   groups[a.slot][1]++;
   promoted.push(a.slot)
  }
  if(!bus)supply+=25+Math.min(20,Math.floor(previous.supply/4))
 }
 return {groups,promoted,supply}
}

export function validBook(book){
 if(!book||book.version!==1||typeof book.id!=='string'||!/^[a-z0-9-]{1,48}$/.test(book.id)||
    !Array.isArray(book.rows)||book.rows.length>chapters.length)return false;
 for(let i=0;i<book.rows.length;i++){
  const r=book.rows[i],c=chapters[i];
  if(!r||!Array.isArray(r.groups)||r.groups.length!==c.size||
     !whole(r.seconds,c.limit)||r.seconds<c.seconds||!whole(r.supply,120)||
     !whole(r.zones,9)||r.zones<[1,2,4][i])return false;
  if(r.choice===null?i!==book.rows.length-1:!choices.includes(r.choice)||i===chapters.length-1)return false;
  const start=muster({...book,rows:book.rows.slice(0,i)});
  for(let j=0;j<r.groups.length;j++){
   const pair=r.groups[j];
   if(!Array.isArray(pair)||pair.length!==2||!whole(pair[0],start.groups[j][0])||
      !whole(pair[1],2)||!pair[0]&&pair[1]||attached(j)&&pair[0]&&pair[0]!==complement(j))return false
  }
  if(!strength(r)||r.seconds>15&&strength(r)<Math.ceil(chapterCapacity(i)*.35))return false
 }
 return true
}
export function choose(book,choice){
 if(!validBook(book)||phase(book)!=='choice'||!choices.includes(choice))return null;
 return {...book,rows:[...book.rows.slice(0,-1),{...book.rows.at(-1),choice}]}
}
export function linked(config,r){
 if(config?.entry!=='campaign13'||config.team!==0||!validBook(config.campaign13))return false;
 const book=config.campaign13,i=book.rows.length;
 return phase(book)==='ready'&&r?.chapter===i&&r.size===chapters[i].size&&
  r.field==='campus'&&r.mode==='control'&&r.roster==='battalion'&&r.exercise==='real'&&!r.operation
}
export function applyCampaign(s,config,equipment){
 if(!linked(config,s.rules)||s.time!==0)return false;
 const plan=muster(config.campaign13),doc=doctrineOf(s,0);
 s.engineers[0].supply=plan.supply;
 for(const u of s.u)if(u.t===0){
  const [people,vet]=plan.groups[u.slot];
  u.people=people;u.hp=u.maxHp*(people/u.cap);u.vet=vet;
  if(vet)u.vision=unitVision(u.k,equipment,doc,vet)
 }
 return true
}

export function chapterResult(s){
 const groups=s.u.filter(u=>u.t===0).sort((a,b)=>a.slot-b.slot)
  .map(u=>[count(u),count(u)?u.vet||0:0]);
 return {groups,seconds:Math.round(s.time),supply:s.engineers?.supply??s.engineers?.[0]?.supply??0,
  zones:s.zones.filter(z=>z.team===0&&!z.contest&&!(z.closed>s.time)).length,choice:null}
}
