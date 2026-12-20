// SPDX-License-Identifier: MIT
import R from '@dimforge/rapier3d-compat'
import type {Entity,Vec} from '../content/schema'
import {delta,plane,vadd,yawQ} from '../kernel/math'
import type {World} from '../kernel/world'
import {residentAxis,residentHalf,residentHeight,residentRadius} from '../systems/community/stature'
import {EditError,ensure} from './contract'

/** Check an authored change in a private Rapier world. A face edit alone
 * must not require an existing story actor to be free at their home post. */
export function residentSpace(w:World,e:Entity,previous?:Entity){
  const p=w.physics,{id,p:home}=e,height=residentHeight(e)
  const moved=!previous?.resident||previous.p.some((n,i)=>n!==home[i])
  const grew=residentHalf(height)>residentHalf(residentHeight(previous))
  if(!moved&&grew){
    const blockedBy=p.residentOverhead(id,home,height,residentHalf(residentHeight(previous)))
    ensure(!blockedBy,'portrait-blocked',{id,blockedBy,source:blockedBy?w.def.index[blockedBy]:undefined})
  }
  const walk=e.resident!.walk
  if(!moved&&JSON.stringify(walk)===JSON.stringify(previous?.resident?.walk))return {id}
  const floor=p.support(home,.24,.31,[id])
  // Origin is at the soles. Motion follows a surface with 14 mm clearance.
  ensure(floor&&Math.abs(home[1]-floor.y-.014)<=.035,'unsupported',{id,foot:home,floor})
  if(moved){
    const half=residentHalf(height)
    const blockedBy=p.blocked(vadd(home,[0,half+residentAxis,0]),new R.Capsule(half,residentRadius),[id],yawQ(0),false,true)
    ensure(!blockedBy,'space-conflict',{id,point:home,blockedBy,source:blockedBy?w.def.index[blockedBy]:undefined})
  }
  if(!walk)return {id,floor}
  return {id,floor,...checkWalk(w,e,walk)}
}

export function walkIssue(w:World,e:Entity,walk:Vec[]){
  try{checkWalk(w,e,walk)}catch(error){
    if(error instanceof EditError)return error
    throw error
  }
}

function checkWalk(w:World,e:Entity,walk:Vec[]){
  const p=w.physics,{id,p:home}=e,height=residentHeight(e)
  // Test the final return as well as the outbound legs. Walking clearances
  // follow community/motion. Transient traffic is not a permanent wall.
  const ignore=['player',...w.def.entities.filter(x=>x.resident||x.body&&x.body.mode!=='fixed').map(x=>x.id)]
  let last=home,samples=0
  for(const [segment,to] of [...walk,home].entries()){
    const from=last,steps=Math.max(1,Math.ceil(plane(from,to)/.16)),diff=delta(to,from)
    for(let i=1;i<=steps;i++){
      const point:Vec=vadd(from,diff,i/steps)
      point[1]=last[1]
      p.ensure(point)
      const edge=p.outside(point)
      ensure(!edge,'outside',{id,segment,point,edge})
      const step=p.support(point,.24,.31,[id])
      ensure(step&&(i!==steps||Math.abs(to[1]-step.y-.014)<=.035),'unsupported',{id,segment,point,to,floor:step})
      point[1]=step.y+.014
      const blockedBy=p.traceWalk(last,point,ignore,height)?.id??p.standBlocker(point,ignore,.094,0,height)
      ensure(!blockedBy,'resident-path-blocked',{id,segment,point,blockedBy,source:blockedBy?w.def.index[blockedBy]:undefined})
      last=point
      samples++
    }
  }
  return {segments:walk.length+1,samples}
}
