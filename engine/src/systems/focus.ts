import type {Entity,Vec} from '../content/schema'
import {dist,look,plane,wave} from '../kernel/math'
import {HZ,type Actor,type TravelState} from '../kernel/protocol'
import type {Physics} from '../kernel/physics'

/** Navigation completes at the edge of the parking bay. For the one
 * remaining step, a player walking straight in may face the next row.
 * The camera and the body stay entirely under the player's control. */
export function arrivalActive(a:Actor,tick:number){
  const aim=a.arrivalAim
  return !!(aim&&!a.destination&&!a.held&&!a.riding&&!a.seated&&!a.transition&&tick-aim.tick<3*HZ&&
    dist(aim.p,a.p)<.93&&Math.abs(wave(a.yaw-aim.yaw))<.35&&Math.abs(a.pitch-aim.pitch)<.25)
}

export type FocusCandidate={e:Entity;at:Vec;body:Vec;seat?:Vec}

/** Rank a physical target once. Distance to the actionable surface is
 * independent of the direction to the visible vehicle (a doorstep may be
 * directly under the player). A rider may point at the frame or saddle.
 * Horizontal angle also works with a level camera, on touch or a keyboard. */
export function focusTarget(a:Actor,eye:Vec,tick:number,candidates:FocusCandidate[]){
  if(candidates.length<2)return candidates[0]?.e
  const hint=arrivalActive(a,tick)?a.arrivalAim:undefined
  const preferred=hint?.id??a.preferred
  const rows=candidates.map(({e,at,body,seat})=>{
    const offset=(p:Vec)=>Math.abs(wave(look(eye,p)-a.yaw))
    // A cabin can be approached along either flank. When the marker is
    // underfoot its bearing is undefined, so use the vehicle's centre.
    const door=e.ride?.cabin?(plane(eye,at)>.08?offset(at):a.pitch< -1?0:Infinity):Infinity
    const angle=Math.min(offset(body),door,seat?offset(seat):Infinity)
    // Inside a broad aiming cone small adjustments should keep the near
    // machine. Outside it prefer the handlebars the player has turned to.
    const score=dist(eye,at)+(e.ride?1.5*(1-Math.cos(angle))+1.5*Math.max(0,angle-Math.PI/9):0)
    return {e,score,angle}
  })
  const best=rows.sort((a,b)=>a.score-b.score||a.e.id.localeCompare(b.e.id))[0]
  const cue=preferred&&rows.find(r=>r.e.id===preferred)
  if(!cue||cue===best)return best.e
  const aimed=best.angle<.1&&cue.angle>best.angle+.25
  if(aimed&&(!best.e.ride||!hint||Math.abs(wave(a.yaw-hint.yaw))>.09))return best.e
  return cue.e
}

/** Only cache a HUD yes/no. Never cache a transition, a command or the
 * selected target. Moving doors, props, vehicles, actor pose, equipment,
 * resident contact pages and restores all invalidate this exact snapshot. */
export class BoardingHint{
  private last?:{state:TravelState;id:string;stamp:unknown[];ok:boolean}
  available(p:Physics,s:TravelState,doors:Entity[],id:string,check:()=>boolean){
    // Bound the cache work even on author maps with many moving bodies.
    if(doors.length+p.dynamic.length>96)return check()
    const a=s.actor,v=s.vehicles[id]
    const stamp:unknown[]=[...a.p,a.grounded,a.yaw,a.pitch,a.facing?.yaw,a.helmet,s.appearance?.model,
      v.yaw,v.pitch,v.roll,v.side,p.fleet.revision,p.stream?.loads,p.stream?.active.size,p.stream?.pending.size]
    for(const e of doors)stamp.push(s.gates[e.id].fraction)
    for(const key of p.dynamic){
      const obj=p.object(key),t=obj.translation(),q=obj.rotation()
      stamp.push(t.x,t.y,t.z,q.x,q.y,q.z,q.w)
    }
    const last=this.last
    if(last&&last.state===s&&last.id===id&&stamp.every((x,i)=>x===last.stamp[i]))return last.ok
    const ok=check()
    this.last={state:s,id,stamp,ok}
    return ok
  }
}
