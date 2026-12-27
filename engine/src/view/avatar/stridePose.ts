// SPDX-License-Identifier: MIT
import {clips} from './capture'
import type {Gait} from './gait'
import type {Vector3} from 'three'
import {clamp} from '../../kernel/math'

const ease=(t:number)=>clamp(t)**2*(3-2*clamp(t))

class Harmonics {
  c=1;s=0;c2=1;s2=0;c3=1;s3=0
  at(x:number){
    const c=this.c=Math.cos(x),s=this.s=Math.sin(x)
    this.c2=c*c-s*s;this.s2=2*s*c
    this.c3=c*this.c2-s*this.s2;this.s3=s*this.c2+c*this.s2
    return this
  }
}

/** A compact cyclic reference, sampled at the simulation's contact phase.
 * Only directions and torso angles cross the rig boundary. The source's
 * root motion, body dimensions and hand positions never enter the game. */
export class StridePose {
  private readonly drive=new Float64Array(clips.length)
  private readonly target=new Float64Array(clips.length)
  private readonly left=new Float64Array(clips[0].length/7)
  private readonly right=new Float64Array(13)
  private readonly footfall=new Harmonics()
  private readonly counter=new Harmonics()
  private low=0
  private backward=0
  private up=0
  private jogEntry=0
  private forwardRun=0
  private side=0
  private neutralPitch=0
  weight=0
  support=0
  lead=0
  lowWalk=0

  get lean(){return this.left[4]}
  get yaw(){return this.left[5]}
  get roll(){return this.left[6]}
  get hips(){return this.left[7]}
  get headYaw(){return this.left[8]}
  get headPitch(){return this.left[9]}
  get headRoll(){return this.left[10]}
  get hipRoll(){return this.left[13]}
  get lumbarYaw(){return this.left[14]}
  get lumbarRoll(){return this.left[15]}
  get lumbarPitch(){return this.left[16]}
  get cervicalYaw(){return this.left[17]}
  get cervicalRoll(){return this.left[18]}
  get cervicalPitch(){return this.left[19]}
  get pitchCycle(){return this.lean-this.neutralPitch}
  get ribMotion(){return clamp(1.9*this.pitchCycle,-.014,.014)}
  get crossing(){return this.drive[8]}
  shoulder(s:number){
    const angles=s<0?this.left:this.right
    return Math.sin(angles[0]-.623*this.low)
  }

  advance(g:Gait,low:number,enabled:boolean,dt:number,initial:boolean){
    const contact=enabled?1-g.air:0
    this.weight+=(contact-this.weight)*(initial?1:1-Math.exp(-18*dt))
    this.support+=(contact-this.support)*(initial?1:1-Math.exp(-8*dt))
    this.side=Math.abs(g.vx)
    this.up=g.run
    const mixing=initial?1:1-Math.exp(-11.8*dt)
    // Plant through the zero-velocity tick of a reversal. Transfer
    // weight at the same rate as the captured forearm and chest.
    this.lowWalk+=(g.walk-this.lowWalk)*mixing
    const weight=this.target,load=g.walk*(1-low)
    // The two passes in 141_33 both raise the leading shoulder. The
    // symmetric stride fit drops that bias when the hands trade places.
    this.lead+=(g.vx*(1-g.crossover)*load-this.lead)*mixing
    const scale=load/Math.max(1,Math.abs(g.vz)+this.side)
    const forward=scale*Math.max(-g.vz,0)
    // On a forward acceleration the elbow has to fold as the hand
    // passes the hip. Ease into the jog separately from the stride
    // phase. Braking still releases immediately. A sidestep uses the
    // measured velocity to select its own guard below.
    const target=ease((g.approach-1.49)/1.43)
    this.jogEntry+=(target-this.jogEntry)*mixing
    const jog=target+forward*Math.min(0,this.jogEntry-target)
    const sprint=jog*ease((g.speed-2.92)/2.62)
    const run=ease((g.approach-2.92)/2.62)
    this.forwardRun+=(forward*jog-this.forwardRun)*mixing
    weight[1]=forward*(1-jog)
    weight[2]=forward*(jog-sprint)
    weight[3]=forward*sprint
    // Fast backpedalling leans over the feet. A slow retreat is much more
    // upright. Match the upper body's cross-step to the *actual* footprint,
    // since a short lateral shuffle never sends one leg behind the other.
    const back=scale*Math.max(g.vz,0),side=scale*this.side
    weight[4]=back*ease((g.speed-.47)/1.72)
    weight[9]=back-weight[4]
    weight[5]=side*(1-g.crossover)
    // The side take covers 1.16 m/s, the backpedal 2.28 m/s. For faster
    // shuffles and retreats borrow the more active guard of a jog or run.
    const catchUp=weight[5]*jog*(.54+.12*run)
    const retreat=weight[4]*(.18*ease((g.approach-2.28)/.64)+.28*run)
    weight[5]-=catchUp
    weight[4]-=retreat
    weight[2]+=(catchUp+retreat)*(1-run)
    weight[3]+=(catchUp+retreat)*run
    weight[7]=low*g.walk*Math.max(g.vz,0)
    weight[6]=low-weight[7]
    weight[8]=side*g.crossover
    weight[0]=Math.max(0,1-forward-back-side-low)
    // The backpedal and forward jog send the same wrist in opposite
    // directions at left contact. Rotate the borrowed cycle into the
    // retreat before mixing or both swings cancel on a rear diagonal.
    // Limit the phase change so an abrupt reversal cannot whip a wrist.
    const slew=initial?1:dt*2.6
    this.backward+=clamp((ease(g.vz/.69)-this.backward)*mixing,-slew,slew)
    const x=g.phase*Math.PI*2
    const step=this.footfall.at(x)
    const pump=this.backward>.0001?this.counter.at(x+Math.PI*this.backward):step
    const a=this.left,b=this.right
    a.fill(0);b.fill(0)
    this.neutralPitch=0
    for(let k=0;k<clips.length;k++){
      const gain=this.drive[k]+=(weight[k]-this.drive[k])*mixing
      if(gain<.0001)continue
      const table=clips[k]
      this.neutralPitch+=table[4*7]*gain*.001
      const arm=k===2||k===3?pump:step
      // The recorded crossover travels slightly forward. For a retreat
      // the other foot passes in front, swapping the leading shoulder.
      const parity=k===8?g.trackFacing:1
      for(let j=0;j<a.length;j++){
        // Backpedalling changes which arm passes forward. It does not
        // exchange the loaded foot. Keep the vertical and lateral spine
        // channels at the actual support phase, including during a cut.
        const limb=j<4||j===11||j===12
        const yaw=j===5||j===7||j===8||j===14||j===17
        const {c,s,c2,s2,c3,s3}=limb||yaw?arm:step
        const i=7*j
        const even=table[i]+table[i+3]*c2+table[i+4]*s2
        const odd=parity*(table[i+1]*c+table[i+2]*s+table[i+5]*c3+table[i+6]*s3)
        a[j]+=(even+odd)*gain*.001
        // The other limb is half a stride ahead. Odd harmonics flip sign.
        if(limb)b[j]+=(even-odd)*gain*.001
      }
    }
    this.low=this.drive[6]+this.drive[7]
  }

  /** Keep motion relative to the forearm. Bound the measured wrist angle
   * before transferring from the performer's marker frame to the palm. */
  palm(s:number,forearm:Vector3,direction:Vector3){
    const a=s<0?this.left:this.right
    const pitch=Math.atan2(forearm.z,-forearm.y)+.135*Math.tanh(a[11]/.16)
    const spread=Math.asin(s*forearm.x)+clamp(a[12],-.066,.066)
    const c=Math.cos(spread)
    return direction.set(s*Math.sin(spread),-c*Math.cos(pitch),c*Math.sin(pitch))
  }

  /** Resolve the bone directions in the chest frame. A natural carrying
   * angle and minimum clearance compensate for different shoulder breadths.
   * Low passages here require a deeper squat than the captured walk. */
  arm(s:number,g:Gait,upper:Vector3,lower:Vector3,empty=true,room=1){
    const a=s<0?this.left:this.right,low=this.low
    // The jog and run already bring the forearms inward. Applying the
    // lateral take's narrowing a second time would cut through the shirt.
    const balance=Math.min(1,this.side+Math.max(0,g.vz))*g.walk*(1-this.drive[2]-this.drive[3])
    const sway=g.rest*s
    // Let the hands hang alongside the hip. The backwards and lateral
    // takes already include the balance response of the forearms.
    const rest=this.drive[0]
    let u=a[0]-.079*sway-.623*low+.057*this.drive[4]+rest*(.027-.011*g.breath)
    let l=a[1]-.057*sway-1.67*low+.07*this.drive[4]-.19*g.rain+rest*(.066+.014*g.breath)-.033*s*this.lead
    // The recovery hand rises with the knee. Leave the measured jog's
    // elbow excursion intact and taper only the deepest running folds.
    const close=Math.max(0,u-l-2.10)
    u-=.22*close;l+=.51*close
    const opening=ease(this.up/.38)
    let outside=clamp(.057+.67*a[2]-.075*balance*(1-low)+.114*this.drive[9]-.044*this.crossing
      +.083*low+.018*g.turn*s,.053,.264)
    let inward=clamp(.55*a[3]-.079*balance-.065*this.crossing-.088*low+.011*g.breath,-.25,.142)
    const transfer=g.steps.active?g.steps.sway:-Math.cos(g.phase*Math.PI*2)*g.pivot
    const drive=(.116*g.turn*g.walk+.16*transfer)*s
    u+=drive;l+=.44*drive
    // Only the forward takes need a wider swing. Keep the borrowed
    // jogging guard out of the side and retreat cycles. The trailing
    // elbow leads the hand around the hem, then opens in a sprint.
    if(empty&&low<1){
      const walk=this.drive[1]*ease((g.speed-.47)/.99)*(1-low)
      const run=this.forwardRun*(1-low),fast=clamp((this.up-.4)/.6)
      const step=this.backward>.0001?this.counter:this.footfall
      const sweep=-s*(.76*step.c-.65*step.s)
      const follow=-s*(.986*step.c-.166*step.s)
      const loop=ease((sweep+.86)/1.86)
      // At a lateral start the pelvis moves before the elbow. Leave
      // room for the inside cuff until the shuffle has taken over.
      outside+=.018*rest*this.side*(1-low)+(.151+.046*fast)*run*loop
      inward+=run*(.019+.097*sweep+.165*fast*loop)
      // Let the elbow lead the swing, with the relaxed wrist a little
      // behind it. Avoid the straight elbow at mid-stance on a slow walk.
      u+=walk*(.072-.165*s*this.footfall.c)+run*(-.235+.252*sweep)
      l+=walk*(.016-.096*s*this.footfall.c+.048*s*this.footfall.s)+run*(-.065+.114*follow+.353*fast*ease((sweep+.08)/1.08))
    }
    // A moving knee needs a little more elbow flexion. Keep the
    // resting wrists staggered with the feet instead of mirroring them.
    const counter=low*this.lowWalk*s*this.footfall.c*(2*this.drive[7]-1)
    const poised=low*(1-this.lowWalk)*s
    u+=.221*low+.086*low*this.lowWalk+.123*counter-.087*poised
    l+=.038*low+.148*low*this.lowWalk+.076*counter+.070*poised
    // Empty hands travel beside the thigh. A loaded hand needs the
    // higher, narrower guard even when the other hand is free.
    if(empty){
      const step=this.lowWalk*(1-.57*this.side)
      // Rotate into a retreat. Crossfading the two arm swings would
      // cancel on a rear diagonal. Let the wrist trail the elbow.
      const cycle=this.backward>.0001?this.counter:this.footfall
      const sweep=-(.276-.061*room)*step*s*cycle.c
      u+=low*(.541-.184*room+(.135-.011*room)*this.side*this.lowWalk+(.013+.01*room)*step+sweep)
      l+=low*(.407-.142*room+.064*step+(1.36-.18*room)*sweep-(.16-.04*room)*step*s*cycle.s-(.159-.038*room)*s*(1-step))
    }
    const lift=opening*(-.065*this.drive[2]+.007*this.drive[3])
    const x=Math.sin(outside),y=Math.sin(inward)
    upper.set(s*x,-Math.cos(u)*Math.cos(outside),Math.sin(u)*Math.cos(outside))
    lower.set(s*y,-Math.cos(l-lift)*Math.cos(inward),Math.sin(l-lift)*Math.cos(inward))
  }
}
