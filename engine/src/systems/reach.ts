// SPDX-License-Identifier: MIT
import type {Entity,Vec} from '../content/schema'
import type {Actor} from '../kernel/protocol'
import {clamp,delta,dot,forward,norm,right,vadd} from '../kernel/math'
import {crouchDepth} from './stance'

/** Possession starts immediately. Only the spring's loading stroke has a
 * clock. A save never needs a camera, a hand bone or a stale world target. */
export type Reach={age:number;contact:number;roll?:true}
const recovery=38
const smooth=(x:number)=>x*x*(3-2*x)

/** Select the two-handed standing reach envelope by geometry. Thrown
 * objects, deep water and distant grabs keep the ordinary free spring. */
export function beginReach(a:Pick<Actor,'grounded'|'water'|'v'|'p'|'stance'>,e:Pick<Entity,'body'>,p:Vec,velocity:Vec,yaw:number):Reach|undefined{
  const b=e.body
  if(!b||!a.grounded||(a.water?.depth??0)>.08||norm(a.v)>.48||norm(velocity)>.52)return
  const rel=delta(p,a.p),ahead=dot(rel,forward(yaw)),side=Math.abs(dot(rel,right(yaw)))
  const h=rel[1],ball=b.shape==='ball'
  const elevated=ball&&h-b.radius>.09
  const span=elevated?1.1-.106*crouchDepth(a):ball?1.32:1.205
  if(h<-.025||h>.97||ahead<.245||ahead>span||side>.112+.176*ahead)return
  // A high opening requires a longer path over its edge, especially if
  // the hands start below waist height. Time it by reach, not prop ID.
  const arc=elevated?22+4*clamp((ahead-.584)/.358)+3*crouchDepth(a):0
  const contact=Math.round(Math.max(arc,17+12*clamp((.88-h)/.64)))
  const reach:Reach={age:0,contact}
  if(ball&&Math.abs(h-b.radius)<.068&&ahead>.78)reach.roll=true
  return reach
}

export function validReach(a:Actor,e:Entity|undefined,tick:number){
  const r=a.reach
  return !!(r&&e?.grip&&Number.isInteger(r.age)&&r.age>0&&r.age<=3*tick&&
    Number.isInteger(r.contact)&&r.contact>=17&&r.contact<=29&&r.age<=r.contact+recovery&&
    (r.roll===undefined||r.roll===true&&e.body?.shape==='ball')&&!a.dribble?.cycle)
}

export function reachPhase(a:Actor){
  return a.reach?clamp(a.reach.age/a.reach.contact):undefined
}

/** Blend the target, not the body transform. A wall or shelf lip still
 * bears the load. Under the reach threshold the object stays where it is
 * until the player has folded at the hips and closed the hands. */
export function reachTarget(a:Actor,point:Vec,carry:Vec,speed:number,yaw:number){
  const r=a.reach!
  const hurry=speed>.55||!!a.charge||dot(delta(point,a.p),forward(yaw))<.13
  r.age+=hurry&&r.age<r.contact?3:1
  const age=r.age
  if(age>r.contact+recovery||!a.grounded||a.dribble?.cycle||(a.water?.depth??0)>.08){
    delete a.reach
    return carry
  }
  const weight=smooth(clamp((age-r.contact)/22))
  let hold=point
  if(r.roll&&age<=r.contact){
    // The outer part of a floor pickup can roll into arm's reach.
    // Preserve the measured height. Never pull an elevated ball down.
    const ahead=forward(yaw),rel=delta(point,a.p)
    const gap=Math.max(0,dot(rel,ahead)-.774)
    hold=vadd(point,ahead,-Math.min(gap,.249*smooth(clamp((age-5)/9))))
  }
  // Bound the spring extension during an interrupted reach. A rapid
  // charge or turn may move the aim point a metre in one tick.
  const change=delta(carry,hold)
  return vadd(hold,change,Math.min(weight,.324/(norm(change)||1)))
}
