// SPDX-License-Identifier: MIT
import type {Vec} from '../../../src/content/schema'
import type {World} from '../../../src/kernel/world'
import {clamp,dist,look,plane} from '../../../src/kernel/math'

type Phase='approach'|'up'|'down'|'complete'
const copy=(p:Vec):Vec=>[...p]

/** Spawn once outside the bottom step. Keep the same actor and contact
 * stream through the entire climb, stop and return. Store the first point
 * of contact for each obstruction, even when the motor can get past it.
 * Optional intermediate points guide steering only, without resetting
 * position or pausing the motor at every station of a curved ramp. */
export function traverse(world:World,from:Vec,to:Vec,trace=false,via:readonly Vec[]=[]){
  if(![...from,...via.flat(),...to].every(Number.isFinite)||plane(from,to)<.3)throw Error('Invalid stair traverse')
  const actor=world.actor,obstacles=new Map<string,Vec>(),supports=new Set<string>()
  const frames:{p:Vec;grounded:boolean;support?:string}[]=[]
  let stage:Phase='approach',ticks=0,air=0,peak=0,rise=0
  const sample=()=>{
    const p=copy(actor.p),support=world.physics.support(p,.38,.43,['player'])?.id
    return {p,grounded:actor.grounded,support}
  }
  let landing:ReturnType<typeof sample>|undefined
  const result=(error?:string)=>({from,to,stage,error,landing,end:sample(),ticks,air,peak,rise,
    supports:[...supports],blockedBy:[...obstacles].map(([id,p])=>({id,p})),frames:trace?frames:undefined})
  function advance(count:number){
    for(let t=0;t<count;t++){
      const previous=copy(actor.p)
      for(const ev of world.step()){
        if(['actor.travelled','actor.recovered','command.rejected'].includes(ev.type))return ev.type
        if(ev.type==='actor.blocked'&&ev.target&&!obstacles.has(ev.target))
          obstacles.set(ev.target,copy(actor.p))
      }
      if(!actor.p.every(Number.isFinite))return 'nonfinite'
      if(stage==='approach')continue
      ticks++
      const frame=sample()
      if(frame.support)supports.add(frame.support)
      if(trace)frames.push(frame)
      if(!frame.grounded)air++
      rise=Math.max(rise,Math.abs(frame.p[1]-previous[1]))
      peak=Math.max(peak,dist(previous,frame.p))
      if(peak>.36)return 'discontinuous'
    }
  }
  function follow(goal:Vec,through=false){
    let best=Infinity,stall=0
    const budget=Math.ceil(plane(actor.p,goal)*18)+60
    for(let i=0;i<budget;i++){
      const d=plane(actor.p,goal)
      if(through&&d<.27)return
      if(d<.07)break
      if(d<best-.01){best=d;stall=0}
      if(++stall>18)return 'blocked'
      world.request({type:'look',yaw:look(actor.p,goal),pitch:-.12})
      world.request({type:'move',forward:through?1:clamp(2*d,.16,1),right:0})
      const error=advance(3)
      if(error)return error
    }
    if(through)return 'missed-turn'
    world.request({type:'move',forward:0,right:0})
    const error=advance(22)
    if(error)return error
    if(plane(actor.p,goal)>.18)return 'incomplete'
    if(!actor.grounded)return 'ungrounded'
    if(Math.abs(actor.p[1]-goal[1])>.12)return 'bad-height'
  }
  world.request({type:'debug.pose',p:[from[0],from[1]+.18,from[2]],yaw:look(from,to),pitch:0},'debug')
  world.request({type:'move',forward:0,right:0})
  const start=advance(41)
  if(start)return result(start)
  if(!actor.grounded||plane(actor.p,from)>.19||Math.abs(actor.p[1]-from[1])>.15)
    return result('bad-start')
  obstacles.clear()
  stage='up'
  for(const p of via){
    const error=follow(p,true)
    if(error)return result(error)
  }
  const ascent=follow(to)
  if(ascent)return result(ascent)
  landing=sample()
  stage='down'
  for(let i=via.length-1;i>=0;i--){
    const error=follow(via[i],true)
    if(error)return result(error)
  }
  const descent=follow(from)
  if(descent)return result(descent)
  stage='complete'
  return result()
}
