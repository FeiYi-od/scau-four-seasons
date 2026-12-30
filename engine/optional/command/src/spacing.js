import {mix} from './sectorSpace.js';
import {claim,postGap} from './shelter.js';

// The seven-word foot row stays compatible with earlier snapshots. Only the
// owning seat gets the relief leader, returning status and fatigue bits.
export const footStamina=flags=>Math.round(100*(1-((flags>>>17)&15)/15));
export const privateFlags=(u,m)=>(u.leader===m.j?32768:0)|(m.rejoining?65536:0)|
 (Math.round(15*(1-(m.stamina??1)))<<17);

// Personal walking speed varies slightly. Exertion follows actual motion,
// so standing in a queue or taking a breather in cover restores stamina.
export function exert(m,dt,pace){
 const effort=m.crawling?m.speed/.63:m.speed/pace;
 const remaining=m.stamina??1;
 // A steady march finds a sustainable level. A burst, crawl or evasive
 // run draws on the reserve, which refills fastest at a full halt.
 const rate=effort<.14?.052:effort<.55?.021:
  effort>.95||m.avoid||m.crawling||m.role===2?-.016*effort:
  (.85-(effort-.55)*1.28-remaining)*.031;
 m.stamina=Math.max(0,Math.min(1,remaining+rate*dt))
}

export function initSpacing(u,m){
 const i=m.id+421,group=Math.floor(m.j/4),seed=u.i*47+group*391+7;
 const angle=group*2.399+mix(seed)*.82-.48;
 const radius=group===0?2.6:8+mix(seed+2)*4.9;
 const t=m.j%4,offset=t?2.3+mix(i)*3.4:0;
 const a=t*2.08+mix(i+18)*1.5;
 m.cluster=group;
 m.lateral=Math.sin(angle)*radius+Math.sin(a)*offset;
 m.behind=Math.cos(angle)*radius+Math.cos(a)*offset-1.3;
 m.interval=2.1+mix(i+2)*1.85;
 m.energy=.89+mix(i+71)*.18;
 m.stamina=1;m.fileRank=m.j
}

// A casualty changes who is followed, never a slot id, condition or position.
// Keep the most senior surviving slot of each group in charge. Indices
// survive saves and network quantization and avoid object cycles.
export function succession(u){
 const leads=[-1,-1,-1,-1];
 u.leader=-1;
 for(const p of u.men)if(p.hp){
  if(u.leader<0)u.leader=p.j;
  if(leads[p.j>>2]<0)leads[p.j>>2]=p.j
 }
 for(const p of u.men)if(p.hp)p.guide=leads[p.j>>2];
 u.orderCount=u.people
}

function updateWidth(P,u,now,cs,sn){
 u.widthAt=now+.56;
 // While waiting outside a bottleneck, occupy the approach, leaving the
 // exit available for people already crossing in the opposite direction.
 if(u.flowing&&u.engage<0&&Math.abs(u.v)<.35){
  u.stagingAt??=now;
 }else u.stagingAt=null;
 const x=u.x+sn*2.4,z=u.z+cs*2.4;
 const open=side=>P.segment(u.x,u.z,x+side*cs*6,z-side*sn*6,.32)?1:
  P.segment(u.x,u.z,x+side*cs*3,z-side*sn*3,.32)?.50:
  P.segment(u.x,u.z,u.x+side*cs*1.45,u.z-side*sn*1.45,.32)?.23:.035;
 u.leftWidth=open(-1);u.rightWidth=open(1);
 const narrow=u.leftWidth+u.rightWidth<.75;
 if(narrow){
  // Preserve the order in which people reached the bottleneck. Forcing the
  // front two people to swap at each corner used to jam single-file links.
  const single=u.leftWidth+u.rightWidth<.20;
  if(!u.inFile||u.fileCount!==u.people||single&&now>=(u.rankAt||0)){
   const group=u.men.filter(p=>p.hp);
   if(u.inFile&&!single)group.sort((a,b)=>a.fileRank-b.fileRank||a.id-b.id);
   else group.sort((a,b)=>(b.x-a.x)*sn+(b.z-a.z)*cs||a.id-b.id);
   for(let j=0;j<group.length;j++)group[j].fileRank=j;
   u.fileCount=group.length;u.rankAt=now+2.4
  }
  u.releaseFile=now+1.45;
 }
 u.inFile=narrow||u.releaseFile>now
}

export function nextPlace(P,u,m,now,cs,sn,best){
 if(!u.widthAt||now>=u.widthAt)updateWidth(P,u,now,cs,sn);
 if(u.stagingAt!=null&&now-u.stagingAt>.6){
  const depth=-(1.7+(m.fileRank??m.j)*1.04),side=m.lateral*.76;
  const x=u.x+sn*depth,z=u.z+cs*depth;
  if(P.segment(u.x,u.z,x+cs*side,z-sn*side,.32))return [x+cs*side,z-sn*side];
  return [x,z]
 }
 const width=m.lateral<0?u.leftWidth:u.rightWidth;
 const across=u.inFile?Math.min(.15,width):width;
 const w=m.lateral*across;
 const rank=(m.fileRank??m.j)-(u.people-1)*.42;
 const depth=u.inFile?-2.04*rank-1+(m.behind%1)*.65:
   m.behind-(1-width)*Math.max(0,rank)*.64;
 let x=u.x+cs*w+sn*depth,z=u.z-sn*w+cs*depth;
 const lead=u.men[m.guide];
 if(lead?.hp&&lead!==m&&!best&&lead.track&&Math.abs(u.v)>.1&&!u.inFile){
  const weight=.31*width;
  // A guide returning from cover cannot pull the group across the map.
  const offset=n=>Math.max(-6,Math.min(6,n))*weight;
  x+=offset(lead.x-u.x-(cs*lead.lateral+sn*lead.behind));
  z+=offset(lead.z-u.z-(-sn*lead.lateral+cs*lead.behind))
 }
 return [x,z]
}

// Claim a place once. The search includes other friendly squads, nearby
// bodies, and an axial fallback for single-file paths.
export function restPlace(P,u,m,now,ctx,best){
 const X=Math.cos(u.heading),Z=Math.sin(u.heading);
 const ax=u.x+X*m.lateral+Z*m.behind,az=u.z-Z*m.lateral+X*m.behind;
 const book=ctx.claims[u.t];
 let high=-Infinity,post=null;
 function tryAt(x,z){
  const d=(x-u.x)**2+(z-u.z)**2;
  if(d>16.5**2||!P.segment(u.x,u.z,x,z,.32)||!P.segment(m.x,m.z,x,z,.32))return;
  const gap=postGap(book,ctx.bins,m,x,z);
  if(gap<1.35**2)return;
  const travel=(x-m.x)**2+(z-m.z)**2;
  const slot=(ax-x)**2+(az-z)**2;
  const edge=!!P.clear&&!P.clear(x,z,1.95);
  const score=Math.min(18,gap)+(edge?(best?3.3:1.5):0)-travel*.039-slot*.017;
  if(score>high){
   high=score;post={x,z,ax:u.x,az:u.z,until:now+8+mix(m.id+3)*5,arrived:false}
  }
 }
 tryAt(m.x,m.z);
 if(high<15.8)tryAt(ax,az);
 for(let j=1;j<=15&&high<15.8;j++){
  const n=m.id*17+j*911,a=mix(n+4)*6.283,r=mix(n+54);
  if(j<9)tryAt(ax+Math.cos(a)*r*8,az+Math.sin(a)*r*8);
  else tryAt(u.x+Math.cos(a)*(8+r*8),u.z+Math.sin(a)*(8+r*8))
 }
 if(high<7){
  // A real route to the unit is already known. In a narrow corridor, sample
  // along that route as well as the unit's heading instead of converging on
  // the same cursor when all the lateral positions are obstructed.
  const d=Math.hypot(m.x-u.x,m.z-u.z);
  for(let j=0;j<8&&high<12;j++){
   const r=1.45+2.07*((j+m.id)%8);
   if(d>.4)tryAt(u.x+(m.x-u.x)*r/d,u.z+(m.z-u.z)*r/d);
   tryAt(u.x+Z*r,u.z+X*r);tryAt(u.x-Z*r,u.z-X*r)
  }
 }
 if(post)claim(book,m,post);
 return post
}
