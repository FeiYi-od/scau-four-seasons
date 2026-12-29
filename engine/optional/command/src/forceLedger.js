import {headcount} from './organization.js';

// Establishment is the number of assigned slots. Replacements are people,
// tickets are the attacker's loss budget. Only actual entry spends a place.
export function forceLimit(s,t){
 const b=s.battle;
 return (t===1&&b.defence)?b.defence.at(-1):headcount(s.rules)*(1+s.rules.cycles)
}
export function mayReplace(s,u){
 if(!s.battle)return true;
 const b=s.battle,t=u.t;
 return (u.cycles||0)<s.rules.cycles&&b.reserves[t]>=u.cap&&b.arrived[t]+u.cap<=forceLimit(s,t)
}
export function ledger(s,t){
 const b=s.battle,establishment=headcount(s.rules),limit=forceLimit(s,t),arrived=b.arrived[t];
 let field=0,due=0;
 for(const u of s.u)if(u.t===t&&!u.out){
  if(!u.dead)field+=u.people;
  else due+=u.cap
 }
 // A timed defence can have more formations on standby than later stages
 // will admit. Do not present those mutually exclusive slots as extra people.
 due=Math.min(due,Math.max(0,limit-arrived));
 const reserve=Math.max(0,limit-arrived-due);
 const admission=Math.max(0,(t&&b.defence?b.defence[b.phase]:limit)-arrived);
 return {establishment,limit,field,losses:Math.max(0,arrived-field),due,reserve,arrived,admission}
}
