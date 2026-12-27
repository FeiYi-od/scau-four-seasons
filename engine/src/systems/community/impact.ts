// SPDX-License-Identifier: MIT
import type {Vec} from '../../content/schema'
import {delta,norm,vadd,zero} from '../../kernel/math'
import type {World} from '../../kernel/world'
import {CONTACT_TICKS,smooth,type StrikeKind} from '../strike'
import {stature} from './stature'
import type {Person} from './state'

export type Response='flinch'|'stagger'|'fall'
export type Impact={
  at:number;cause:number;response:Response;side:-1|1
  dir:Vec;from:Vec;to:Vec
}
export const responseTicks={flinch:50,stagger:81,fall:257}
export const getUpTicks=82,standTick=195
export const elapsed=(r:Impact,t:number)=>Math.max(0,t-r.at-CONTACT_TICKS)
export const spent=(r:Impact,t:number)=>elapsed(r,t)>=responseTicks[r.response]
export function impactVelocity(r:Impact):Vec{
  const length=Math.min(1,norm(delta(r.to,r.from))/.78)
  return [r.dir[0]*(.45+length*1.62),.32+.36*length,r.dir[2]*(.45+length*1.62)]
}

// Separate a short displacement from the saved route/home. The collider,
// renderer, sightline and restored position all sample the same clock.
export function offset(r:Impact,t:number):Vec{
  const age=elapsed(r,t),fall=r.response==='fall',light=r.response==='flinch'
  const u=smooth(age/(fall?46:light?8:19))
  const back=smooth((age-(fall?standTick-4:light?12:33))/(fall?66:light?38:48))
  return vadd(vadd(r.from,delta(r.to,r.from),u),r.to,-back)
}
export function drop(r:Impact|undefined,t:number){
  if(!r||r.response!=='fall')return 0
  const age=elapsed(r,t)
  return .99*smooth((age-11)/37)*smooth((standTick-age)/getUpTicks)
}
export function canReact(w:World,id:string,m:Person){
  const s=w.state.social
  return !!s&&!w.society.kits.has(id)&&!s.match&&!s.intro&&!s.transit&&s.reply?.id!==id&&
    !m.lace&&!m.jump&&!m.handling&&!m.homeward&&!m.approach&&
    w.society.errands.exchange?.person!==id&&m.impact?.response!=='fall'
}
export function response(m:Person,kind:StrikeKind,t:number,running:boolean):Response{
  // Combo count alone cannot knock somebody down. Require real contacts
  // with this same person during the balance recovery window.
  const prev=m.impact
  if(prev&&!spent(prev,t)){
    if(prev.response==='stagger'||kind==='kick')return 'fall'
    return 'stagger'
  }
  return kind==='kick'?(running?'fall':'stagger'):'flinch'
}
export function react(w:World,id:string,m:Person,response:Response,dir:Vec,side:1|-1,cause:number){
  const t=w.state.tick,p=w.physics,from=m.impact?offset(m.impact,t):zero()
  const reach=response==='fall'?.86:response==='stagger'?.24:.056
  const ignore=[id,'player'],height=stature(w,id,m)
  let to=from
  // Check the complete return corridor too. Never move through a wall
  // or away from the edge of a stair into empty space.
  const base=vadd(m.p,from)
  for(let d=.04;d<reach+.04;d+=.04){
    const at=vadd(base,dir,Math.min(d,reach))
    if(norm(delta(at,m.p))>1.16)break
    const ground=p.support(at,.14,.22,ignore)
    if(!ground||Math.abs(ground.y-m.p[1])>.12)break
    at[1]=ground.y
    if(p.standBlocker(at,ignore,.06,0,height)||p.traceWalk(m.p,at,ignore,height))break
    to=delta(at,m.p)
  }
  m.v=zero()
  m.impact={response,dir,side,at:t,cause,from,to}
  return m.impact
}
