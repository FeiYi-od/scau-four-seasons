// SPDX-License-Identifier: MIT
import type {Vector3} from 'three'
import type {Vec} from '../content/schema'
import {axes,localPoint} from '../content/pitch'
import {swingLeg,type Kick,type Match,type RunUp} from '../systems/football/state'
import {clamp,delta,look,wave,zero} from '../kernel/math'
import type {World} from '../kernel/world'
import {HZ,type TravelState} from '../kernel/protocol'

const ease=(t:number)=>{const a=clamp(t);return a*a*(3-2*a)}
export type FootMotion=NonNullable<ReturnType<typeof strikePose>>

/** Predict the final foot using the same local ball and approach used by
 * physics. This is a draw-time sample, not another scheduled game event. */
export function windUp(run:RunUp,spot:Vec,position:Vec,pitchYaw:number):Kick{
  const v=run.hit.v
  return {at:run.at+run.ticks,kind:run.hit.kind,force:clamp(Math.hypot(v[0],v[2])/25,.17,1),
    yaw:wave(look(zero(),v)+pitchYaw),right:run.right,
    offset:axes(delta(spot,position),pitchYaw)}
}

// Wait over the planted foot, before the screen fades up. Release the
// stance over the actual run-up so the final boot contact stays literal.
export function kickoffLoad(m:Pick<Match,'phase'|'server'|'restart'|'set'>|undefined,tick:number){
  if(m?.restart!=='kickoff'||m.server!=='player'||!(m.phase==='ready'||m.set))return 0
  const run=m.set?.run
  return run?1-ease((tick-run.at)/(run.ticks-1)):1
}

export function playerStrike(w:World,s:TravelState,angle:number,wind:number,kickoff=0){
  const m=s.football,run=(m?.server==='player'?m.set?.run:undefined)??s.footRun
  if(!run&&!wind)return strikePose(s.footwork,s.tick,angle)
  const f=(w.football.current??w.football.fields.find(g=>g.field.id===s.training))?.field
  if(!f)return
  const k=run?windUp(run,s.footRun?.spot??m!.spot,localPoint(f,s.actor.p),f.yaw??0):undefined
  const entry=run&&kickoff?ease((1-kickoff)*3):1
  return strikePose(k,s.tick,angle,run?0:wind,delta(w.position(f.pitch.ball),s.actor.p),entry)
}

/** One time axis for preparation, impact and follow-through. The final
 * frame BEFORE the impulse already places the instep against the sphere.
 * Resolve the contact point in rig space even on a rotated pitch. */
export function strikePose(k:Kick|undefined,tick:number,yaw:number,wind=0,ball?:Vec,entry=1){
  if(!k&&!wind)return
  const drive=k?.kind==='shot'||k?.kind==='clear'||wind>0
  const tap=!wind&&(k?.kind==='touch'||k?.kind==='stop')
  const age=wind?0:(tick-k!.at)/HZ
  const span=drive?.48:tap?.184:.321
  if(age<-.35||age>span||k?.kind==='save'&&!wind)return
  const right=(wind?(!ball||swingLeg(ball,yaw)):k!.right)?1:-1
  const power=wind||k!.force
  const offset=wind?ball:k?.offset
  const contact=offset?axes(offset,-yaw):[right*.13,.11,-.53] as Vec
  const t=Math.max(age,0)/span
  const preparing=age<0,charge=wind>0
  const far=charge&&Math.hypot(contact[0],contact[2])>.91
  // Plant first. Sweep through the final 100 ms, slow near the top,
  // then relax the arms and allow the next step to take over.
  const plant=charge?ease(wind*2.9):entry*ease((age+.247)/.155)
  const back=preparing?(1-ease((age+.123)/.111))*plant:charge?wind*(far?.18:1):0
  const sweep=charge?0:ease(t/.328)*(.62+.38*power)
  const swing=sweep-back
  const weight=plant*(1-ease((t-.32)/.68))
  const angle=clamp(wave((charge?yaw:k!.yaw)-yaw),-1.1,1.1)
  const energy=(tap?.26:drive?.98:.7)*weight
  return {right,tap,weight,swing,drive,energy,angle,contact,far,
    twist:-right*energy*(.072+.26*swing),lean:(-.13+.077*swing)*energy,roll:right*.097*energy}
}

export function shiftWeight(b:FootMotion,hip:Vector3){
  // Carry the body over the plant. Two extended legs in front of an
  // upright pelvis otherwise make the shooter look seated at impact.
  const weight=b.energy*(b.far?.17:1)
  hip.x-=b.right*.05*weight
  // The plant knee takes weight on approach, then extends as the instep
  // accelerates. Keep some flexion instead of squatting on both feet.
  hip.y+=weight*(b.drive?.024-.047*Math.max(0,-b.swing):-.014)
  hip.z-=weight*(.068+.047*b.swing)
}

export function stepBall(b:FootMotion,side:number,p:Vector3,sole:number,pitch:number,heading:number){
  const w=b.weight
  if(side!==b.right){
    // The plant is on the opposite side of the ball. Advance the heel
    // into the stance once, keep it down until the striking foot clears.
    const stay=w*(b.tap?.23:b.far?.24:1)
    const heel=clamp(b.contact[2]+(b.drive?.321:.374),-.33,.055)
    p.x+=(side*.147-p.x)*stay
    p.z+=(heel-p.z)*stay
    p.y+=(sole-p.y)*stay
    return {pitch:pitch*(1-stay),heading:heading+(.24*b.angle-heading)*stay}
  }
  const back=Math.max(0,-b.swing),through=Math.max(0,b.swing)
  const heel=b.tap?.25:.286
  // The boot meets the near hemisphere, not the centre of the ball.
  // Keep the toe on the kicking side even when playing across the body.
  const x=side*clamp(side*b.contact[0],.085,.43)
  const z=clamp(b.contact[2]+heel,-.43,.17)
  const raise=clamp(b.contact[1]-.1,0,.43)
  const lead=b.tap?.09:b.drive?.378:.178
  const retreat=back*(b.far?.14:b.drive?.66:.51)
  const y=sole+(b.tap?.02:.032)+raise+(b.drive?.318:.24)*through+(b.drive?.331:.17)*back
  const strength=w*(b.tap?.65:b.far?.36:1)
  const foreZ=b.far?.03:z*(1-back)+retreat-Math.cos(b.angle)*lead*through
  p.x+=(x-Math.sin(b.angle)*lead*through-p.x)*strength
  p.z+=(clamp(foreZ,-.68,.45)-p.z)*strength
  p.y+=(y-p.y)*strength
  const tip=-.65*back+(b.drive?.46*through-.055:.063)
  return {pitch:pitch+(tip-pitch)*strength,
    heading:heading+(.56*b.angle+(b.drive?.046:.38)*side-heading)*strength}
}
export function counterArm(b:FootMotion,side:number,hand:Vector3){
  const back=side===b.right?.23:-.27
  hand.x+=side*(side===b.right?.29:.356)*b.energy
  hand.z+=back*b.energy*(.32+.68*b.swing)
  hand.y+=(side===b.right?.095:.196)*b.energy
}
