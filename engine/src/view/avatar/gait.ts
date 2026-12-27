// SPDX-License-Identifier: MIT
import {Vector3} from 'three'
import {computeRunLean} from '../../vendor/kinema/runLean'
import type {AvatarFrame} from '../avatar'
import {cadence as stepCadence} from '../../systems/stride'
import {LegCycle} from './legCycle'
import {BrakingSteps} from './brake'
import {rollSole,soleHeight} from './ground'
import {TurnSteps,stance} from './pivot'
import type {CapturedFoot} from './recordedMotion'
import type {StrideTarget} from './measuredStride'

const clamp=(n:number,a=0,b=1)=>Math.min(b,Math.max(a,n))
const smooth=(x:number)=>clamp(x)**2*(3-2*clamp(x))
const tau=2*Math.PI

/** The gait clock belongs to the avatar. Velocity is the displacement the
 * controller actually achieved, including braking, sliding and backpedalling.
 * No key events, wall clock or random numbers enter the pose. */
export class Gait {
  readonly steps=new TurnSteps()
  readonly legs=[new LegCycle(),new LegCycle()]
  private readonly brake=new BrakingSteps()
  private lowTurn=false
  get stepping(){return this.steps.active||this.brake.settling||this.lowTurn}
  private legX=0
  private legZ=0
  private across=0
  private reverse=0
  private crossing=0
  private passing=0
  private shuffle=0
  private shortStep=0
  private low=0
  private split=false
  private advancing=0
  private walking=0
  private retreating=0
  private diagonal=1
  private redirect=0
  private catchStep=0
  private controlled=false
  private cut=0
  private guard=0
  private shortening=0
  private bracing=[false,false]
  private receive=[0,0]
  get crossover(){return this.crossing}
  get trackFacing(){return this.diagonal}
  get speed(){return Math.hypot(this.right,this.forward)}
  hipX=0
  hipYaw=0
  hipRoll=0
  private initialized=false
  private sampledAt=NaN
  private repeat=false
  private readonly tracks=[-1,1].map(()=>({ankle:new Vector3(),foot:new Vector3(),pitch:0,unload:0}))
  private forward=0
  private right=0
  private yaw?:number
  private yawRate=0
  private yawStep=0
  private drive=0
  private pace=0
  private landing=1
  private impact=0
  private stride=0
  private support=.5
  private dt=0
  private limiting=false
  private tracked=false
  private travel=0
  get approach(){return this.travel}
  // Excursion around the moving pelvis height, once per loaded shoe.
  get compression(){return this.bounce-(.039+.012*this.across+.012*this.run)*this.walk}
  private dx=0
  private dz=0
  private plant=[false,false]
  private grounded=true
  private takeoff=false
  private tuck=0
  private leave=0
  private recentTurn=false
  private exit=[-1,1].map(()=>({x:0,z:0,height:0,bearing:0,pitch:0,heading:0}))
  private dry=1
  private relaxed=1
  phase=.22
  walk=0
  run=0
  vx=0
  vz=0
  turn=0
  bank=0
  pivot=0
  lead=-1
  lift=0
  air=0
  rising=.5
  cushion=0
  push=0
  rest=0
  look=0
  glanceDown=0
  glanceX=0
  glanceY=0
  rain=0
  shift=0
  bounce=0
  breath=0

  advance(f:AvatarFrame,dt:number,free:boolean,heading:number,recovery=0){
    const t=f.time,initial=!this.initialized
    // A second view may request the very same instant. Zero displacement
    // over zero elapsed time is not a brake command. Preserve the accepted
    // step and its velocity limits until physics advances again.
    this.repeat=free&&dt===0&&t===this.sampledAt&&heading===this.yaw
      &&(f.stridePhase===undefined||this.phase===f.stridePhase)&&!f.ground?.motion?.reset
    if(this.repeat)return
    this.sampledAt=free?t:NaN
    const blend=initial?1:1-Math.exp(-dt*19)
    this.initialized=true
    this.breath=Math.sin(2.38*t+.21*Math.sin(.94*t))
    // Ignore teleports and the change of reference frame on a seat.
    const diff=heading-(this.yaw??heading)
    const yaw=Math.atan2(Math.sin(diff),Math.cos(diff))
    this.yawStep=free&&dt>0&&Math.abs(yaw)<.72?yaw:0
    this.yaw=heading
    const actual=f.ground?.motion
    this.dx=free?(actual&&!actual.reset?actual.x:f.strafe*dt):0
    this.dz=free?(actual&&!actual.reset?actual.z:-f.speed*dt):0
    if(dt>0)this.yawRate+=(clamp(this.yawStep/dt,-4,4)-this.yawRate)*blend
    this.turn=free?clamp(f.turnRate===undefined?this.yawRate/2.18:f.turnRate/4.15,-1,1):0
    this.dry+=(1-clamp(f.rain??0)-this.dry)*(initial?1:1-Math.exp(-dt*3))
    // Picking up or dropping mid-idle must not instantly erase or restore
    // an off-centre hip, especially when the shoulders are already leaning.
    const loose=(f.action==='free'||f.action==='phone')?1-clamp(f.release*4):0
    this.relaxed+=((free?loose:0)-this.relaxed)*(initial||!free?1:1-Math.exp(-dt*13))
    this.rain=free?(1-this.dry)*(.28+.72*this.relaxed):0
    if(!free){
      this.forward=this.right=this.drive=this.pace=this.impact=this.yawRate=0
      this.plant.fill(false)
    }
    // The velocity history lives in the previous pelvis frame. Re-express
    // it before smoothing or a fast U-turn looks like a lateral skid.
    if(this.yawStep){
      const c=Math.cos(this.yawStep),sn=Math.sin(this.yawStep),x=this.right
      this.right=c*x+sn*this.forward
      this.forward=c*this.forward-sn*x
    }
    const prev=this.forward,prevRight=this.right
    this.forward+=((free?f.speed:0)-this.forward)*blend
    this.right+=((free?f.strafe:0)-this.right)*blend
    if(dt>0){
      const accel=initial?0:clamp((this.forward-prev)/(dt*16),-1,1)
      this.drive+=(accel-this.drive)*(1-Math.exp(-dt*11))
    }
    // Project the actual change of velocity onto the actor's right axis.
    // Looking sideways while moving in a straight line needs no cornering
    // load. The feet already supply most of the lean at walking speed.
    if(initial||!free||Math.abs(yaw)>=.72||f.ground?.motion?.reset)this.bank=0
    else if(dt>0){
      const pace=clamp((Math.hypot(f.speed,f.strafe)+this.speed)/6)
      const speed=Math.hypot(this.forward,this.right)
      // The rig faces -Z. Measure the turn of actual velocity, not a mouse
      // orbit. At walking speed the planted hips carry part of the load.
      const rate=(prevRight-this.right)/(dt*Math.max(1,speed))
      const lean=f.grounded?-computeRunLean(speed,rate):0
      this.bank+=((.18+.72*pace*pace)*lean-this.bank)*(1-Math.exp(-dt*9))
    }
    const swimming=!!f.water?.swimming
    const lower=free&&!swimming?clamp(f.crouch??0):0
    // A free descent in the open starts with a short rear step. Decide
    // once, so reaching for an object or a change in overhead clearance
    // cannot drag the shoe out from under an already loaded knee.
    if(!this.low&&lower){
      const floor=f.ground?.height(.12,.19)
      this.split=!f.locomotion&&!initial&&f.grounded&&f.action==='free'&&!f.held&&!f.badminton&&
        floor!==undefined&&Math.abs(floor)<.05&&(f.crouchRoom??1)>.8&&Math.hypot(f.speed,f.strafe)<.1
    }
    if(!lower)this.split=false
    this.low=lower
    const supported=f.grounded||swimming
    if(this.grounded&&!supported&&free){
      this.takeoff=f.vertical>1
      // Continue whichever foot was already leading into the leap.
      this.lead=(Math.cos(this.phase*tau)*this.vz>0&&this.walk>.35)?1:-1
    }
    this.grounded=supported||!free
    if(swimming){
      // Reaching flotation mid-fall isn't a foot strike. Let the water take
      // the load before the underlying airborne reference unwinds, otherwise
      // the last dry stride flashes back for a frame at shoulder depth.
      this.impact=0
      this.landing=1
    }else if(!this.grounded){
      this.impact=clamp(-f.vertical/4.3)
      this.landing=0
    }else this.landing=clamp(this.landing+dt*4.2)
    this.cushion=Math.sin(this.landing*Math.PI)*this.impact
    this.air=free?this.air+((this.grounded?0:1)-this.air)*blend*(swimming?recovery:1):0
    // Extend the landing leg on the descent, before the collision flag flips.
    // Stepping off a curb should not trigger a full jumping knee tuck.
    const target=this.grounded?0:(this.takeoff?smooth((f.vertical+3.68)/2.5):.16)
    this.tuck=free?this.tuck+(target-this.tuck)*(1-Math.exp(-dt*(target>this.tuck?13:24))):0
    this.rising+=(clamp(.5+f.vertical*.123)-this.rising)*blend
    const speed=Math.hypot(this.forward,this.right)
    this.pace+=(smooth((speed-.024)/.84)-this.pace)*blend
    // During the first step off a moving surface the departure sampler
    // owns both ankles. Don't feed a temporary brake impulse or a partial
    // step back as the next stride's plant.
    this.walk=this.pace*(1-this.air)*(1-recovery)
    if(recovery>.01)this.plant.fill(false)
    this.run=.4*smooth((speed-1.49)/1.43)+.6*smooth((speed-2.92)/2.62)
    this.vx=this.right/Math.max(speed,.41)
    this.vz=-this.forward/Math.max(speed,.41)
    this.push=this.drive*(1-this.air)*(1-recovery)
    const turning=this.steps.active
    const planting=free&&f.grounded&&Math.abs(yaw)<.72&&Math.hypot(f.speed,f.strafe)<.18
    const splitStance=!!f.locomotion&&lower>.46&&(f.crouchRoom??1)>.3&&!f.held&&f.action==='free'
    this.steps.advance(f.turnPhase,f.turnRate??0,clamp(f.pivotWeight??1),this.yawStep,dt,planting,splitStance)
    // A command can interrupt a turn on any tick. Start from the actual
    // planted pose, including the shoe bearing, and step into locomotion.
    this.recentTurn=free&&!planting&&turning&&!this.steps.active
    this.leave=this.steps.active||!free?0:clamp((this.recentTurn?1:this.leave)-dt*7.4)
    this.pivot=f.turnPhase===undefined?smooth(Math.abs(this.turn)*1.15)*(1-this.walk)*(1-this.air):this.steps.lift
    // Near zero, reversing a control can swap the normalized velocity in a
    // couple of ticks. A leg already in flight still has angular momentum.
    const slew=initial||!free||this.walk<.1?2:dt*10.7
    const lastX=this.legX,lastZ=this.legZ
    this.legX+=clamp(this.vx-this.legX,-slew,slew)
    this.legZ+=clamp(this.vz-this.legZ,-slew,slew)
    // A locked camera can leave body yaw unchanged through a tight
    // circle. Shorten that step before the free toe meets the other foot.
    const turnSpeed=dt>0&&!initial&&this.walk>.5
      ?Math.min(4,Math.abs(lastX*this.legZ-lastZ*this.legX)/dt):0
    this.redirect+=(turnSpeed-this.redirect)*blend
    const side=Math.abs(this.legX)
    const travelling=Math.hypot(f.speed,f.strafe)>.074
    const footed=free&&f.grounded&&!swimming&&recovery<.01&&!this.steps.active&&!this.leave
    this.dt=dt
    const starting=this.travel<.075
    this.travel=Math.max(Math.hypot(f.speed,f.strafe),speed)
    this.limiting=this.tracked&&(footed||this.leave>0)&&dt>0&&!actual?.reset
    // A reversal passes through zero ground speed for one sample. The
    // leg still bears weight while the pelvis is turning above it.
    const redirecting=this.limiting&&footed&&(travelling||Math.abs(this.yawStep)>=.003)
    // The low gait already rolls from ball to toe and has a shorter
    // support interval. Never give it a second, standing cut trajectory.
    this.controlled=!!f.locomotion&&lower<.46&&footed&&f.action==='free'&&!f.held&&!f.strike&&!f.handset&&!f.kickoff
    this.guard=this.controlled?clamp(f.guard??0):0
    // Use the change of the actual pelvis frame. Input can turn faster
    // than velocity, especially on the first step out of a lateral cut.
    const rateOfTurn=Math.abs(this.yawStep)/Math.max(.001,dt)
    this.cut=!this.controlled||actual?.reset?0:Math.max(0,this.cut-dt*5.2,smooth((rateOfTurn-.68)/3.3))
    this.catchStep=!redirecting?0:Math.max(0,this.catchStep-dt*3.9,
      smooth(Math.abs(this.turn)/.82),smooth((Math.abs(f.speed-prev)-.236)/.38),starting?1:0)
    this.shortening=!this.limiting||!footed?0:Math.max(0,this.shortening-8.5*dt,
      smooth((prev-.17)/.47)*smooth((prev-f.speed-.10)/.48))
    if(!redirecting)this.bracing.fill(false)
    // Both feet need the OTHER leg's previous anchor. Read them together
    // before either ankle is updated. A stretched stance during a walking
    // cut brings the receiving foot down earlier and frees the rear toe.
    const cutting=this.catchStep*smooth((Math.abs(this.turn)-.15)/.6)*(1-smooth((this.travel-1.62)/.46))
    for(let i=0;i<2;i++){
      const from=this.tracks[1-i].ankle
      const reach=Math.hypot(from.x+(i?.089:-.089),from.z)
      this.receive[i]=!redirecting?0:Math.max(this.receive[i]-dt*6,cutting*smooth((reach-.29)/.13))
    }
    this.tracked=footed||this.leave>0
    // A wall can stop the capsule before its turn is finished. Let the
    // last pivot settle on two feet before placing the rear knee.
    const finishLow=this.lowTurn&&lower>.85&&(f.crouchRoom??1)>.85
    this.lowTurn=footed&&!!f.locomotion&&lower>.46&&!travelling&&Math.abs(this.yawStep)>=.003
    this.brake.advance(footed&&!travelling&&Math.abs(this.yawStep)<.003,
      this.lowTurn||footed&&travelling&&this.walk>.065,dt,speed,finishLow,this.controlled)
    this.across=smooth(side)
    this.reverse=smooth(this.legZ)
    // At 45° the lateral catch needs the whole flat contact interval.
    this.advancing=smooth((Math.SQRT1_2-side)/.45)*Math.max(0,-this.legZ)*(1-this.low)
    const cadence=stepCadence(speed,side,this.low)
    const rate=cadence*this.pace+(this.steps.active?0:1.38*this.pivot)
    this.phase=f.stridePhase!==undefined&&free&&!swimming?f.stridePhase:(this.phase+dt*rate*(1-.81*this.air))%1
    // For a lateral walk, turn the hips and let the feet pass on separate
    // tracks. Slow travel gets a short overlap of contacts. At jogging
    // speed or while turning, shorten contact and use a push/catch shuffle.
    const stroll=1-smooth((speed-1.57)/.97)
    const rhythm=cadence*Math.max(.625,this.pace)
    const steady=stroll*(1-smooth((Math.max(Math.abs(this.turn),this.redirect/2.49)-.26)/.72))
    const follow=steady*smooth((side-.218)/.42)
    const longitudinal=.756+.035*this.run-(.315-.059*this.run)*this.reverse
    // Leave room for a little lateral travel at either end of the
    // contact instead of reaching to a stop at maximum extension.
    const quick=smooth((speed-1.53)/1.24)
    this.shuffle=quick*this.across
    this.shortStep=quick*Math.max(this.across,this.reverse)
    const reach=1/Math.max(1,Math.hypot(this.legX/(.228+.049*this.run-.014*this.shuffle),this.legZ/longitudinal))
    // A walking retreat has a toe-first catch behind the hip and a
    // heel release ahead. It can use more of the leg than a shuffle.
    this.retreating=this.reverse*(1-this.across)*steady*(1-this.low)
    const held=(.794-.326*side)*steady
    const full=Math.max(reach,Math.min(held,speed*.510/rhythm))
    // Limit the loaded span before computing support time. Shortening a
    // shoe track afterwards would move the supporting foot on the floor.
    const angleReach=full+this.low*(Math.min(full,.532,.231/Math.max(.01,side))-full)
    const duration=clamp(rhythm*angleReach/Math.max(speed,.01),.076,.59-this.run*.205)
    // During a low cut the new support span must not advance almost
    // as quickly as the clock, trapping a toe at the start of swing.
    const lengthen=1.86-this.low*Math.max(0,1.86-.4*cadence)
    this.support+=initial?duration-this.support:clamp(duration-this.support,-1.86*dt,lengthen*dt)
    // A tiny eased turn can outlive the actual cut by many strides.
    // Fade its extra double support out before a low shuffle runs
    // beyond the short footprint and drags the trailing shoe along.
    if(this.catchStep){
      const brace=1-this.low*(1-smooth(this.catchStep/.11))
      this.support=Math.max(this.support,.511*brace*(1-smooth((speed-1.62)/.46)))
    }
    this.stride=Math.min(angleReach,speed*this.support/rhythm)
    // The leg passing behind on a side step passes in front on a
    // retreating diagonal. Finish uncrossing before changing tracks.
    // Leave the sideways track before the returning heel can meet the
    // leading toe. Hysteresis keeps a small input wobble from recrossing.
    const sense=this.legZ>(this.passing<0?.105:.194)?-1:1
    // A low lateral step crosses less and turns the pelvis less. Keep
    // the full loaded span so the planted shoe can stay on its patch.
    const through=smooth((this.stride*side-.208)/.173)*follow*sense*(1-this.low)*(this.controlled?0:1)
    this.passing+=clamp(through-this.passing,-slew*.57,slew*.57)
    this.crossing=Math.abs(this.passing)
    const facing=this.crossing>.05?Math.sign(this.passing):sense<0?1-2*steady:1
    this.diagonal+=clamp(facing-this.diagonal,-slew*1.5,slew*1.5)
    this.stride/=Math.max(.73,this.pace)
    // Until the following shoe has passed behind the leading heel we
    // can't use the full support span of an open walking step.
    this.stride=Math.min(this.stride,(.238+.051*this.run+.287*this.crossing+.095*this.low)/Math.max(.01,side))
    this.shift=this.steps.active?this.steps.sway:Math.sin(tau*this.phase)*(this.walk+.65*this.pivot)
    // With phase zero at the left contact, load peaks over that leg, not
    // the swinging one. The pelvic crest opposite the support drops a bit.
    const sideLoad=-Math.cos(tau*(this.phase-.51*this.support))*this.walk
    const weight=this.steps.active?this.steps.sway:this.brake.active?this.brake.load:sideLoad
    const bound=initial||!free?1:dt
    this.hipX+=clamp(weight*(.02+.009*this.across)-this.hipX,-.55*bound,.55*bound)
    this.hipRoll+=clamp(.026*weight-this.hipRoll,-.48*bound,.48*bound)
    const hipYaw=.09*Math.cos(tau*this.phase)*this.legZ*this.walk
      -(.266+(.517-.205*this.low)*this.crossing)*this.legX*this.walk*this.diagonal
    this.hipYaw+=clamp(hipYaw-this.hipYaw,-4*bound,4*bound)
    const cut=Math.max(this.reverse,this.across)
    const double=tau*2*this.phase
    let forward=.038+.015*this.run+.020*Math.cos(double)*(1-this.run)
      +.038*this.run*Math.cos(double-tau*this.support+.42)
    // In a run the lowest hip follows the touch, the high point precedes
    // the next one. Keep this cycle timed to the same two footfall events.
    const jog=clamp(this.run/.4),fast=clamp((this.run-.4)/.6)
    this.walking=this.advancing*(1-jog)*smooth((this.stride-.32)/.405)
    forward+=this.walking*(.048+.02*Math.cos(double-.38)-forward)
    forward+=this.advancing*jog*(.035+.011*fast+.033*Math.sin(double+.12*fast)-forward)
    const absorb=weight*this.legX
    const spring=Math.cos(double-tau*this.support)
    const low=.039+.012*this.across+.012*this.run+.006*absorb+(.01+.009*this.run)*spring
      -this.shuffle*(.026-.013*spring)
    const bounce=this.walk*(forward+(low-forward)*cut)
    const rateY=(.87+.65*this.run)*bound
    this.bounce+=clamp(bounce-this.bounce,-rateY,rateY)
    this.lift=this.air*(.58+.42*this.rising)
    // Offset the glance and the shift of weight. Gentle repeatable pauses
    // keep the idle performance readable from behind as well as in profile.
    const idle=this.relaxed*(1-this.walk)*(1-this.air)*(1-this.pivot)*(1-recovery)
    const a=(t+.12)%10.6,b=t%13.7
    this.rest=idle*(smooth((a-.4)/1.17)-2*smooth((a-3.96)/1.54)+smooth((a-8.48)/1.11))
    this.look=idle*(.344*(smooth((b-2.52)/.53)-smooth((b-3.62)/.87))
      -.276*(smooth((b-8.67)/.79)-smooth((b-10.04)/.86)))
    this.glanceDown=idle*(smooth((b-6.64)/.82)-smooth((b-7.6)/.88))
    // Brief fixations precede the slower idle head turns and settle as
    // the face catches up. A directed gaze overrides the idle motion.
    const glance=(at:number,hold:number)=>smooth((b-at)/.093)-smooth((b-at-hold)/.33)
    this.glanceX=idle*(.109*glance(2.387,.245)-.052*glance(3.552,.091)
      -.084*glance(8.488,.348)+.032*glance(9.913,.214)+.027*glance(11.505,.696))
    this.glanceY=idle*(-.082*glance(6.412,.472)+.042*glance(7.527,.238))
  }

  bearing(side:number){return this.exit[side<0?0:1].heading}

  recordPivot(feet:Vector3[],height:number,pitch:number[],heading:number[]){
    if(!this.lowTurn)return
    // The turn may have replanted a foot after sampling the stride.
    // Start a brake from the accepted footprints, not the old clip.
    for(let i=0;i<2;i++)this.brake.record(i?1:-1,feet[i],height,pitch[i],heading[i])
  }

  /** Previous ankle coordinates are also the contact anchors. Reproject
   * through the measured turn and translation while a sole carries weight.
   * Release before toe-off so an abrupt reversal cannot overextend a limb. */
  foot(s:number,ankle:Vector3,height:number,captured?:CapturedFoot,target?:StrideTarget){
    const track=this.tracks[s<0?0:1]
    if(this.repeat){
      ankle.copy(track.foot)
      return track.pitch
    }
    const leg=this.legs[s<0?0:1]
    leg.reset()
    if(this.steps.active||this.brake.active||!this.limiting)track.unload=0
    track.pitch=this.place(s,track.ankle,height,captured)
    ankle.copy(track.ankle)
    if(!this.brake.active&&!this.steps.active){
      const heading=this.bearing(s)
      // Retain the target shoe's rocker until the toe leaves the
      // surface. The airborne ankle already has a recorded roll.
      const lift=ankle.y-soleHeight(height,track.pitch)
      rollSole(ankle,height,heading,track.pitch,1-this.low*(captured?.weight??0)*smooth(lift/.023))
      leg.follow(ankle)
      // A full forward take owns all three target coordinates. During
      // the hand-off blend clearance, not the height of a tilted shoe.
      if(target?.weight&&this.controlled){
        const w=target.weight
        const facing=this.exit[s<0?0:1]
        const gap=ankle.y-soleHeight(height,track.pitch)
        const raised=target.at.y-soleHeight(height,target.pitch)
        facing.heading+=(target.yaw-facing.heading)*w
        track.pitch+=(target.pitch-track.pitch)*w
        ankle.lerp(target.at,w)
        ankle.y=soleHeight(height,track.pitch)+gap+(raised-gap)*w
      }
      // The contact anchor is under the shoe. The ankle can travel much
      // further in a quick turn as the heel drops and the toes rotate.
      if(this.limiting){
        const previous=track.foot,x=previous.x
        const c=Math.cos(this.yawStep),sn=Math.sin(this.yawStep)
        previous.x=x*c-previous.z*sn-this.dx
        previous.z=previous.z*c+x*sn-this.dz
        const stride=ankle.distanceTo(previous),reach=(3.68+1.56*this.travel)*this.dt
        if(stride>reach){
          // A long shoe rolls much further than the source toe marker.
          // Preserve vertical progress through toe-off. Limiting all
          // three axes together can pull an unloaded toe through the floor.
          if(captured?.weight&&this.low>.46){
            const dy=clamp(ankle.y-previous.y,-.73*reach,.73*reach)
            const radius=Math.sqrt(reach*reach-dy*dy)
            const dist=Math.hypot(ankle.x-previous.x,ankle.z-previous.z)
            ankle.lerp(previous,1-Math.min(1,radius/Math.max(dist,1e-8)))
            ankle.y=previous.y+dy
          }else ankle.lerp(previous,1-reach/stride)
          ankle.y=Math.max(ankle.y,soleHeight(height,track.pitch))
        }
      }
      this.brake.record(s,ankle,height,track.pitch,heading)
    }
    leg.floor(ankle.y-soleHeight(height,track.pitch))
    track.foot.copy(ankle)
    return track.pitch
  }

  private place(s:number,ankle:Vector3,height:number,captured?:CapturedFoot){
    const index=s<0?0:1,out=this.exit[index]
    const open=-s*(stance.open*(1-this.walk)+.068*this.walk)
    if(this.steps.active){
      this.plant[index]=false
      let pitch=this.steps.foot(s,ankle,height)
      out.pitch=pitch;out.heading=open+this.steps.angle(s)
      if(captured?.pivot&&this.steps.sway*s<0){
        // Retarget the moving foot within the actual support frame.
        // Both endpoints belong to the sole anchors even on a mirror.
        const swing=this.steps.lift
        const w=captured.pivot*smooth(swing)
        const angle=pitch+clamp(captured.pitch-pitch,-.34,.25)*w
        ankle.x+=clamp(captured.x-ankle.x,-.05,.05)*w
        ankle.z+=clamp(captured.z-ankle.z,-.085,.085)*w
        ankle.y+=w*(soleHeight(height,angle)+swing*(.032+captured.lift)-ankle.y)
        pitch=angle
        out.pitch=pitch
        out.heading+=clamp(captured.yaw-out.heading,-.31,.31)*w
      }
      return pitch
    }
    if(this.brake.active){
      this.plant[index]=false
      const stop=this.brake.foot(s,ankle,height)
      out.heading=stop.heading
      return stop.pitch
    }
    const {phase,support,walk,run,legX:vx,legZ:vz,pivot,turn,rising,across,reverse,crossing}=this
    const cycle=(phase+(s>0?.5:0))%1
    const u=clamp(cycle/support),progress=clamp((cycle-support)/(1-support))
    const swing=clamp(progress+.211*this.receive[index]*smooth((progress-.34)/.356))
    const passOn=this.receive[1-index]*smooth((u-.82)/.156)*(1-smooth(progress/.156))
    const jog=clamp(run/.4),fast=clamp((run-.4)/.6)
    const walking=this.walking,jogging=jog*this.advancing
    const lead=s*this.lead,tuck=smooth(this.tuck)
    const leadSide=s*vx
    const slope=(1-support)/support
    const tangent=Math.min(slope,1.29)*swing*(1-swing)*(1-2*swing)
    const arc=Math.sin(swing*Math.PI)
    const step=.5-u+smooth(swing)-tangent*(1-.63*across)
    // A short contact requires a steeper swing tangent than a walk.
    // Match the root's velocity across the ground before accelerating
    // the free ankle. Taper the extra reach once the foot has lifted.
    const edge=swing<.5?-swing:1-swing
    const deficit=slope-Math.min(slope,1.29)*(1-.63*across)
    const slip=edge*deficit*this.stride
    const sweep=Math.max(this.shortStep,this.low*across)*slip*Math.exp(-slip*slip/(.083*.083))*smooth(Math.abs(.5-swing)*8)
    const reach=(step*this.stride+sweep)*walk
    // Forward rolls from heel to toe. A retreat instead reaches behind the
    // pelvis with the forefoot first. Never run the forward knee lift in reverse.
    const roll=(1-u)*.165*(1-smooth(u*4))-smooth((u-.71)/.29)*(.231+.168*run)
      +smooth((swing-.135)/.865)*(.396+.168*run)-arc*(.188+.437*run)*(1+.42*run*(1-2*swing))
    // A lateral catch settles onto a flat sole sooner than a toe-first
    // retreat. Keep that full load until the trailing ankle pushes away.
    const toe=.141-.047*across,push=.12-.034*across
    const contact=1-smooth(u/toe)+smooth((u-1+push)/push)*(1-smooth(swing/.31))+smooth((swing-.65)/.35)
    const retreat=-.092*contact-.092*arc
    const lateral=-(.044-.014*leadSide)*contact-arc*(.048-.021*leadSide+.094*this.shuffle)
    let pitch=walk*(Math.max(-vz,0)*roll+Math.max(vz,0)*retreat+Math.abs(vx)*lateral)
      -tuck*(.17-.071*lead+.124*rising)
    // Roll over the toes into recovery, then unfold the shin before
    // landing. The running heel travels on a higher arc than a walk.
    const load=.45+.084*fast
    const pivotAt=clamp((u-load)/(1-load))
    const rise=pivotAt*pivotAt*(2.35-1.35*pivotAt)
    const toeOff=.79-.30*fast
    const recover=smooth(swing/(.36+.044*fast)),unroll=smooth((swing-.35)/.47)
    const stroke=.058*(1-smooth(u/.17))-toeOff*rise
      -(1.43+.182*fast-toeOff)*recover+(1.488+.182*fast)*unroll
    // During a walk the opposite heel accepts the load before toe-off.
    // Keep the trailing knee folded as the heel sweeps under the hip.
    const stepRoll=.23*(1-smooth(u/.274))-.179*smooth((u-.81)/.19)
      -.795*smooth(swing/.34)+1.204*smooth((swing-.326)/.56)
    pitch+=walk*(jogging*(stroke-roll)+walking*(stepRoll-roll))
    const stretch=smooth((this.stride-.42)/.34)
    const catchAngle=.11+.34*stretch,heel=.067+.42*stretch
    const backRoll=-catchAngle*(1-smooth(u/.31))+heel*smooth((u-.71)/.29)
      -(heel+.36)*smooth(swing/.65)+(.36-catchAngle)*smooth((swing-.65)/.35)
    pitch+=walk*this.retreating*(backRoll-retreat)
    const guide=pitch
    const steady=smooth((walk-.45)/.54)*(1-smooth(Math.max(Math.abs(turn),this.redirect/3)))
    pitch=this.legs[index].sample(cycle,swing,u,walking,jogging,fast,this.retreating,
      reverse*(1-across),crossing,steady*(1-this.catchStep)*(1-this.leave),pitch)
    // Use the same progress to narrow the track and to allow the ankle
    // across the midline. Otherwise the catching shoe stalls against an
    // artificial centre line while its owner still moves past it.
    const pass=crossing*Math.abs(this.diagonal)*smooth((walk-.51)/.49)
    const width=Math.max(.084+.101*Math.abs(vx)-.087*crossing,
      .076+.5*Math.abs(vx)*this.stride-.219*pass)+.008*this.shuffle
    // Bring the feet under the body at speed. Move both support
    // limits with the track so planting cannot kick the shoe outward.
    const narrow=this.advancing*walk*(.008+.015*jog+.004*fast)
    let x=s*(stance.width*(1-walk)+width*walk-narrow)+reach*vx
    x-=s*walk*across*(.023+.012*leadSide)*arc*arc*(1-crossing)
    const stagger=(.059+.136*crossing+.057*Math.sin(crossing*Math.PI))*leadSide*this.diagonal
      *(1-.32*crossing*smooth(Math.abs(vz)/.59))
    let z=(stance.back+s*stance.stagger)*(1-walk)+walk*(.01+.068*reverse+stagger)+vz*reach
    z+=walk*this.retreating*stretch*.019
    if(captured&&this.controlled){
      // Fit the measured walking stride to the shorter campus shins.
      // Move the heel strike inward before loading it. Return to the
      // measured recovery arc over the ball of the trailing shoe.
      const stepIn=walking*(1-this.low)*(1-this.cut)*clamp(captured.weight/.77)
      z+=.032*stepIn*(1-smooth((u-.57)/.42))+.032*stepIn*smooth((swing-.55)/.45)
    }
    // Land closer to the mass centre. Through toe-off the ankle rolls
    // forward around the forefoot. Keep the leg behind the hip longer
    // during recovery instead of throwing a straight shin out in front.
    const late=swing-(.112*(1-jog)+.123*fast)*arc*arc
    const delay=step-(.5-u+smooth(late)-Math.min((1-support)/support,1.29)*late*(1-late)*(1-2*late))
    const hind=.19-.07*fast-(.135-.068*fast)*smooth(swing/.19)*(1-smooth((swing-.19)/.33))
    const trail=.024+.024*arc*arc+.094*smooth(swing/.217)*(1-smooth((swing-.223)/.357))
    // A sprint folds the heel under the thigh earlier in recovery.
    // The arc vanishes at both ends, preserving the support contacts.
    z+=walk*(jogging*(hind+(.074-.09*fast)*arc*arc)
      +walking*trail+(walking+jogging)*this.stride*delay)
    z-=walk*across*(.046+.018*leadSide)*arc*arc
    z+=(.043-.179*lead)*tuck-s*step*.128*pivot*turn
    let heading=open-((.213+.655*crossing)*this.diagonal+.188*leadSide)*vx*walk+.11*this.turn*pivot
    heading+=s*.122*walk*across*arc*arc
    if(this.controlled){
      // A guarded shuffle keeps its lead foot. Cross-over tracks are
      // appropriate for a long side run but twist both legs on a cut.
      const side=across*walk
      const shift=s*.155+vx*clamp(reach,-.138,.138)
      x+=side*(shift-x)
      z+=side*(s*.085*this.guard+.017-z)*.73
      heading+=side*(open-.115*vx-heading)
    }
    // In a low walk the ankle cannot pass behind the flexed hip.
    // Land a little ahead, unroll over the ball of the foot and lift
    // the heel before the thigh would have to turn out to clear it.
    // Do this before contact locking, braking and terrain sampling.
    const low=this.low*walk
    if(low){
      // The heel trails the body on a forward crouch walk. Re-centre
      // the track before the world-space plant, not on a loaded shoe.
      const trail=.058*Math.max(0,-vz)*(1-across)*(1-smooth((this.travel-.79)/.28))
      z+=low*(trail-.009-.069*reverse+.013*across)
      x+=s*low*(.019-.019*across-.067*crossing)
      // A deep shuffle lands under the hip. Shorten the swing target
      // here so the stance phase can keep the actual footprint.
      if(s*x>.20)x+=low*this.catchStep*(s*(.20+.082*Math.tanh((s*x-.20)/.082))-x)
      heading+=low*(.124*vx*crossing-s*.085)
    }
    // Use the recorded ankle track *before* the ground constraints.
    // The previous accepted sole, never the raw BVH, is the next anchor.
    // The capture supplies the swing trajectory. During a standing
    // cut the player's actual speed can be twice the recorded speed.
    // Enter and leave the authored arc through the planted footprints.
    const recorded=(captured?.weight??0)*(low+(1-low)*arc*arc)
    if(captured&&recorded){
      x+=recorded*(captured.x-x)
      z+=recorded*(captured.z-z)
      heading+=recorded*(captured.yaw-heading)
    }
    const c=Math.cos(this.yawStep),sn=Math.sin(this.yawStep)
    const px=ankle.x*c-ankle.z*sn-this.dx,pz=ankle.z*c+ankle.x*sn-this.dz
    const loaded=cycle<support&&(walk+pivot)>.27&&this.grounded
    if(loaded&&this.plant[index]){
      const lock=smooth(u/.16)*(1-smooth((u-.79)/.21))
      heading+=clamp(out.heading-this.yawStep-heading,-.33,.33)*lock
      x+=clamp(px-x,-.096,.096)*lock
      z+=clamp(pz-z,-.103,.103)*lock
    }
    this.plant[index]=loaded
    const inner=.076-narrow-(.219+.067*low)*pass-.022*this.shuffle-.022*low*across*(1-this.shuffle)
    x=s*clamp(s*x,inner,.429)
    // Shorten the arriving step under deceleration. Place it in the
    // approaching travel frame while the shoulders finish the turn.
    // Do not redirect a shoe that is already about to land. The next
    // free leg can absorb a large pace change without reversing in air.
    const braking=this.controlled?1-smooth((swing-.67)/.22)*smooth((this.travel-1.45)/.9):1
    z+=(.026-z)*this.shortening*smooth((swing-.58)/.27)*braking
    const sweepYaw=clamp(this.yawStep/Math.max(this.dt,.0001)*.133,-.93,.93)
    if(swing>.32&&this.catchStep>.001&&this.limiting){
      const next=smooth((swing-.32)/.60)*this.catchStep*smooth(Math.abs(sweepYaw)*2.7)
      const axis=Math.atan2(-this.dx,-this.dz)
      const ahead=Math.sign(axis)===Math.sign(sweepYaw)?Math.sign(axis)*Math.min(Math.abs(axis),Math.abs(sweepYaw)*2):0
      const drift=Math.min(.32,Math.hypot(this.dx,this.dz)*.232/this.dt)*(1-.54*this.receive[index])
      const stepX=s*.113*Math.cos(ahead)+drift*Math.sin(-axis)
      const stepZ=-s*.113*Math.sin(ahead)-drift*Math.cos(axis)
      x+=(s*clamp(s*stepX,.09,.346-.09*low)-x)*next
      z+=(stepZ-z)*next
      heading+=(.57*ahead+open-heading)*next
    }
    // Once loaded, keep the same world-space patch, including after
    // angular velocity drops. A planted shoe can swivel about the sole
    // centre (92 mm forward of its ankle) as the knee opens over it.
    if(this.catchStep>.6&&cycle<support&&this.limiting)this.bracing[index]=true
    else if(!this.limiting||cycle>support||this.travel<.1)this.bracing[index]=false
    if(this.bracing[index]||this.catchStep){
      const last=this.tracks[index]
      const clear=last.foot.y-soleHeight(height,last.pitch)
      const tension=this.controlled?Math.max(
        smooth((Math.abs(out.heading-this.yawStep-open)-.18)/.24),
        smooth((s*px-.237)/.095),smooth((pz-.239)/.139)*this.cut):0
      // Fade the extra pivot constraint before the heel leaves its patch.
      // Retaining all of it until the phase wraps teleports the ankle
      // back to the underlying gait on the first frame of free swing.
      const unroll=this.controlled?(1-this.cut)*smooth((u-.52)/.47):0
      const hold=(this.bracing[index]?1:this.catchStep)*(1-smooth((clear-.003)/.021))*(1-tension)*(1-unroll)
      const lock=(1-passOn)*(cycle<support||swing>.91?hold:hold*(1-smooth(swing*14)*smooth(this.walk/.128)))
      if(lock){
        const lastYaw=out.heading-this.yawStep
        heading+=clamp(lastYaw-heading,-.54,.54)*lock
        const patch=clamp((px+.092*(Math.sin(heading)-Math.sin(lastYaw)))*s,.094-.21*pass-narrow,.47)
        const depth=clamp(pz+.092*(Math.cos(heading)-Math.cos(lastYaw)),-.407,.47+.164*jog)
        x+=(s*patch-x)*lock;z+=(depth-z)*lock
      }
    }
    const shoe=this.tracks[index]
    if(!low||cycle<.05||swing>.28)shoe.unload=0
    let release=0
    if(low){
      let rear=.355
      if(this.limiting){
        const clear=shoe.foot.y-soleHeight(height,shoe.pitch)
        // In a running cut, project the loaded patch 45 ms ahead.
        // Let the trailing heel come up before the ankle runs out of
        // reach. A slow walk keeps its full double-support interval.
        const rush=smooth((this.travel-1.56)/.69)
        const cut=low*rush*Math.max(this.bracing[index]?1:this.catchStep,smooth(this.redirect/2.28))
        rear+=.055*cut
        if(cut&&cycle<support){
          const ahead=.045/this.dt
          const nextX=s*(px+(px-ankle.x)*ahead),nextZ=pz+(pz-ankle.z)*ahead
          const excess=Math.max(.094-nextX,nextX-.429,nextZ-.36,-.407-nextZ)
          // No second plant if the player changes direction again.
          shoe.unload=Math.max(shoe.unload,cut*smooth((u-.2)/.26)*smooth(excess/.067))
        }
        release=shoe.unload*(1-smooth(swing/.185))
        const hold=low*(1-smooth(Math.max(clear/.014,swing/.13)))*(1-smooth(Math.abs(turn)))
        const grip=(1-smooth((clear-.004)/.014))*(1-smooth(swing/.115))
        // The opposite heel may be down while this toe still carries
        // weight. Ease the turning foot out of contact through toe-off.
        const unroll=(1-rush)*low*smooth(Math.abs(turn))*smooth((u-.8)/.2)*(1-smooth((swing-.018)/.09))
        const lock=(hold+Math.max(cut,unroll)*(grip-hold))*(1-.56*release)
        x+=lock*(s*clamp(s*px,inner+(.042-inner)*cut,.429)-x)
        z+=lock*(clamp(pz,-.42,rear)-z)
        const swivel=.32+.36*unroll
        heading+=lock*clamp(out.heading-this.yawStep-heading,-swivel,swivel)
      }
      z-=low*Math.max(0,z-rear)
      const push=.723*smooth((z+.028)/.323)
      const land=.21*smooth((-z-.271)/.213)
      pitch+=low*(land-push-pitch)
    }
    if(captured&&recorded)pitch+=recorded*(captured.pitch-pitch)
    const stepBack=this.split&&s>0?smooth((this.low-.09)/.67)*(1-smooth(walk/.97)):0
    if(stepBack){
      z+=.094*stepBack
      pitch-=.145*Math.sin(Math.PI*stepBack)+.14*stepBack
    }
    if(this.limiting){
      const last=this.tracks[index].pitch
      const angular=(11.7+1.23*this.travel)*this.dt
      pitch=last+clamp(pitch-last,-angular,angular)
    }
    let forwardLift=(.047+.145*run)*(1+.39*run*(1-2*swing))
    forwardLift+=jogging*(.167+fast*(.065+.046*arc)-forwardLift+.127*(1-2*swing))
    const backwards=.045+.046*run
    const stepUp=.043+.018*run+.012*leadSide
    const lift=.047*passOn+arc*(1+.88*this.shortStep*(1-arc))*((forwardLift+(backwards-forwardLift)*reverse*(1-across)
      +(stepUp-forwardLift)*across)*walk+.061*pivot)
      +(.043+(.186+.073*lead)*(.4+.6*rising))*tuck
    // Rotating the free shoe consumes the existing clearance. Do not
    // stack a second heel lift on an already airborne backpedal.
    const floor=soleHeight(height,pitch)
    const used=(1-low)*this.legs[index].easeRoll*Math.max(0,floor-soleHeight(height,guide))
    let y=floor+(lift-Math.min(.87*lift,used))*(1-.36*low)+.042*Math.sin(Math.PI*stepBack)
    if(captured&&recorded){
      // The retargeted shoes extend past the toe markers. Keep the
      // clearance required by this rig through the free part of a step.
      const free=smooth(swing/.14)*smooth((1-swing)/.12)
      y+=recorded*Math.max(0,floor+captured.lift*free-y)*smooth((support-.29)/.16)
    }
    // On a long turning step the heel comes up before the knee reaches
    // full extension. The subsequent rocker still pivots around the toe.
    if(this.bracing[index]&&this.travel<1.9&&low<1){
      const tip=smooth((Math.hypot(x-.089*s,z)-.315)/.246)*smooth((u-.208)/.37)
      const last=this.tracks[index].pitch
      pitch+=(1-low)*Math.min(0,Math.max(last-this.dt*9,-.557*tip)-pitch)
      y=soleHeight(height,pitch)+lift*(1-.36*low)
    }
    if(release){
      const base=soleHeight(height,pitch)
      y=base+Math.hypot(y-base,.017*release)
    }
    if(this.leave>0){
      if(this.recentTurn){
        out.x=ankle.x;out.z=ankle.z;out.height=ankle.y
        out.bearing=out.heading
      }
      const c=Math.cos(this.yawStep),sn=Math.sin(this.yawStep),px=out.x
      out.x=px*c-out.z*sn-this.dx
      out.z=out.z*c+px*sn-this.dz
      out.bearing-=this.yawStep
      const a=smooth(this.leave)
      x+=(out.x-x)*a;z+=(out.z-z)*a
      y+=(out.height-y)*a
      if(this.grounded)y+=Math.sin(a*Math.PI)*.033*smooth(Math.abs(out.bearing-open)*1.4)
      heading+=(out.bearing-heading)*a
      pitch+=(out.pitch-pitch)*a
    }
    if(this.limiting){
      // At toe-off a turning body can be quite far from the previous
      // footprint. Limit the free foot in world space across the handoff.
      if(this.controlled){
        const previous=out.heading-this.yawStep
        // Unload the heel early and swivel about the ball. A world-space
        // yaw limiter alone can leave the toe pointing down the last path.
        const tension=smooth((Math.abs(previous-open)-.16)/.27)
        const release=this.cut*Math.max(tension,smooth((pz-.246)/.09))
        const flex=release*(1-smooth(swing/.33))
        const angle=clamp(heading-open,-.24,.24)
        heading=open+angle*(1-.67*tension)+.047*this.turn*(1-walk)
        const contact=(1-smooth((y-soleHeight(height,pitch))/.046))*flex
        x+=.166*contact*(Math.sin(heading)-Math.sin(previous))
        z+=.166*contact*(Math.cos(heading)-Math.cos(previous))
        if(flex){
          const base=soleHeight(height,pitch)
          pitch=Math.min(pitch,-.32*flex)
          y+=soleHeight(height,pitch)-base+.018*flex
        }
        x=s*clamp(s*x,.043,.287-.079*this.cut)
        // Fold a trailing leg during a fast change of direction before
        // the knee is pulled straight and the hips drop below the stride.
        const rear=smooth((z-.23)/.20)*(1-this.low)
        if(rear&&pitch>-.48*rear){
          const delta=soleHeight(height,pitch)
          pitch=Math.max(this.tracks[index].pitch-10*this.dt,-.48*rear)
          y+=soleHeight(height,pitch)-delta
        }
        const turnStep=this.cut*(1-.5*run)
        z+=turnStep*(clamp(z,-.258,.291)-z)
      }
      // On a bent knee, swivel around the ball instead of leaving
      // the shin pointing down the previous path for a full cycle.
      if(this.low&&!this.controlled){
        const room=.5-.22*(1-walk)
        heading+=this.low*(clamp(heading,open-room,open+room)-heading)
      }
      const span=Math.hypot(x-px,z-pz)
      const limit=(2.33+1.81*this.travel)*this.dt
      if(span>limit){
        x=px+(x-px)*limit/span
        z=pz+(z-pz)*limit/span
      }
      const yaw=out.heading-this.yawStep
      const limitYaw=(7.7+1.14*this.travel+4.8*this.cut)*this.dt
      heading=yaw+clamp(heading-yaw,-limitYaw,limitYaw)
    }
    if(captured&&this.controlled&&walk>0){
      // Start the heel roll on the loaded foot, before the free swing.
      // Preserve the height of the toe patch as the angle changes.
      const forward=(1-across)*(1-reverse)*(1-this.cut)*(1-this.low)
      const toe=smooth((cycle-.395)/.112)*(1-smooth((cycle-.62)/.18))
      const entry=(1-smooth((walk-.62)/.36))*smooth((cycle-.66)/.07)*(1-smooth((cycle-.89)/.11))
      const weight=forward*clamp(captured.weight/.77)*.95*Math.max(toe,entry)
      const angle=Math.max(-1.1,captured.pitch*(captured.pitch<0?.78:.68))
      const prev=soleHeight(height,pitch)
      // A start enters the cycle halfway through a free step. The
      // standing ankle cannot instantly assume its full midair height.
      const start=smooth(walk/.98)**1.5
      const clearance=Math.max(0,y-prev)
      pitch=(pitch+(angle-pitch)*weight)*(.15+.85*start)
      y=soleHeight(height,pitch)+clearance*(.21+.79*start)
    }
    out.heading=heading
    ankle.set(x,y,z)
    return pitch
  }
}
