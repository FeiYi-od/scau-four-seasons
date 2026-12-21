// SPDX-License-Identifier: MIT
import type {Fact,Origin} from '../kernel/events'
import type {World} from '../kernel/world'

const automatic=(origin?:Origin)=>origin==='agent'||origin==='debug'

/** Extra evidence for physical effects that have a different causal parent
 * from the human input. Local to one album and timeline. Never rewrite a fact,
 * a checkpoint, the shared rule engine or a recording. */
export class MilestoneInput {
  private readonly excluded=new Set<number>()
  private passenger?:string
  private strike?:boolean
  private runUp?:boolean

  private source(world:World,e:Fact){
    const {type,subject,origin}=e
    if(automatic(origin))return true
    // A stop is parented to the scheduled driver. Witness actual boarding,
    // or a fresh passenger destination after an unverified restore.
    if(type==='shuttle.arrived'&&e.target==='player'&&world.actor.seated?.host===subject)
      return subject!==this.passenger
    // A player's kick points to the organiser of the match, even when
    // somebody else took over and actually kicked the ball.
    if(type==='football.goal'&&e.data?.scorer==='player'||
       type==='football.finished'&&world.state.football?.scorer==='player')return this.strike
    if(!e.cause&&(subject==='player'||subject===world.actor.riding)&&
      (type==='zone.entered'||type==='zone.exited'||type==='water.entered'||type==='water.exited'||
       type==='actor.landed'||type==='actor.apex')){
      if(subject==='player'&&world.actor.seated)return this.passenger!==world.actor.seated.host
      return automatic(world.movementOrigin)||world.events.epoch>0&&world.movementOrigin===undefined
    }
  }

  /** Process all committed events, including those without a direct listener.
   * A rule may turn a crossing into a signal long after the controls changed. */
  blocked(world:World,e:Fact,watched:boolean){
    const {type,subject,origin,cause}=e
    const seat=type==='seat.occupied'&&subject==='player'
    const blocked=this.source(world,e)??((cause!==undefined&&this.excluded.has(cause))||
      ((watched||seat)&&world.events.automated(e)))
    if(blocked)this.excluded.add(e.id)
    if(seat)this.passenger=blocked?undefined:world.actor.seated?.host
    else if(type==='shuttle.destination'&&!blocked&&origin==='player')this.passenger=subject
    else if(type==='seat.vacated'&&subject==='player')this.passenger=undefined
    else if(type==='football.invited'||type==='football.restart'||type==='football.ended'){
      this.strike=this.runUp=undefined
    }else if(type==='command.accepted'&&e.data?.cmd==='football'&&world.state.football?.set?.run?.at===e.tick){
      this.runUp=automatic(origin)
    }else if(subject==='player'&&(type==='football.kick'||type==='football.deflected')){
      this.strike=origin==='physics'?this.runUp??automatic(world.movementOrigin):automatic(origin)
      this.runUp=undefined
    }
    return blocked
  }

  trim(world:World,cursor:number){
    const capacity=world.events.capacity
    if(this.excluded.size<=capacity*2)return
    const pending=new Set(world.state.timers.map(job=>job.cause))
    for(const id of this.excluded)if(id<=cursor-capacity&&!pending.has(id))this.excluded.delete(id)
  }
}
