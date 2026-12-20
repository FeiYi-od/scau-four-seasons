// SPDX-License-Identifier: MIT
import {Vector3} from 'three'
import type {AvatarFrame} from '../avatar'
import {Spring} from './spring'
import {swimCycles} from '../../systems/swimming'

const clamp=(x:number,lo=0,hi=1)=>Math.max(lo,Math.min(hi,x))
const smooth=(x:number)=>clamp(x)**2*(3-2*clamp(x))
const mix=(x:number,y:number,w:number)=>x+(y-x)*w
const tau=2*Math.PI

/**
 * Surface-relative targets only. The controller resolves depth, collision,
 * movement and the change between bottom support and flotation. The actor
 * can swim, tread with occupied hands or wade on a shallow step.
 */
export class WaterMotion {
  private readonly buoyancy=new Spring()
  private readonly forward=new Spring()
  private readonly sideways=new Spring()
  private readonly reach=new Spring()
  private readonly shallows=new Spring()
  private readonly surface=new Spring()
  private readonly immersion=new Spring()
  private readonly ascent=new Spring()
  private readonly power=new Spring()
  private readonly guide=new Spring()
  private readonly raised=new Spring()
  private readonly clearance=new Spring()
  private readonly target=new Vector3()
  private readonly deep=new Vector3()
  private phase=0
  private draw=0
  private spread=0
  private kick=0
  private recover=0
  private stroke=0
  private dip=0
  private propulsion=0
  // Height of retained moisture on the fabric, measured from the soles.
  wetHeight=-.15
  get swim(){return this.buoyancy.x}
  get arms(){return this.reach.x}
  get wade(){return this.shallows.x*(1-this.swim)}
  get diving(){return this.immersion.x*this.swim}
  get freeArm(){return this.guide.x*this.diving}
  private get diveAngle(){
    // Follow actual vertical travel. A stopped swimmer at the bottom
    // levels out even when the descent control is still held.
    const free=-1.315+.737*this.ascent.x-.124*this.power.x+.092*this.draw
    const loaded=-1.156+.544*this.ascent.x-.087*this.power.x+.044*this.draw+.24*this.raised.x
    return mix(loaded,free,this.arms)
  }
  get lean(){return mix(-.189-.967*this.stroke+.197*this.draw*this.stroke,this.diveAngle,this.diving)}
  gaze(pitch:number){
    if(!this.diving)return pitch
    const lean=this.diveAngle,aim=lean+clamp(pitch-lean,-.76,1.105)
    return mix(pitch,aim,this.diving)
  }
  get roll(){return this.swim*(-.15*this.sideways.x+.028*Math.sin(this.phase*tau)*(1-this.stroke))}
  get yaw(){return this.swim*(-.14*this.sideways.x+.064*Math.cos(this.phase*tau)*(1-this.stroke))}

  advance(f:AvatarFrame,dt:number,first:boolean){
    const support=f.action==='ride'||f.action==='sit'
    const wet=!support?f.water:null
    const depth=wet?.depth??0
    const floating=!!wet?.swimming
    const open=f.action==='free'&&f.release<.18
    const reset=first||support
    const contact=f.water?f.water.depth+(floating?.189:.038):-.15
    this.wetHeight=Math.max(this.wetHeight-.04*dt,contact)
    if(!wet&&!this.swim&&!this.shallows.x&&!this.arms)return
    this.buoyancy.move(floating?1:0,floating?16:11,dt,reset)
    this.shallows.move(smooth((depth-.13)/.585),15,dt,reset)
    this.surface.move(clamp(depth,.56,1.55),22,dt,reset)
    this.immersion.move(floating?smooth((depth-1.286)/.644):0,20,dt,reset)
    this.ascent.move(floating?clamp(f.vertical/(f.vertical<0?1.58:2.4),-1,1):0,12.8,dt,reset)
    this.power.move(floating?smooth(Math.hypot(f.speed,f.strafe,f.vertical)/1.73):0,11,dt,reset)
    // One palm can steady a light round load while the other sculls.
    // Return the guide hand before charging; wide loads always need both.
    const single=f.held?.round&&f.held.halfWidth<.156&&(f.held.mass??1)<2.2
    this.guide.move(single&&floating?1-smooth(f.charge/.138):0,f.charge>0?26:14,dt,reset)
    this.raised.move(floating&&f.carry?smooth((f.carry[1]-1.36)/.367):0,19,dt,reset)
    // The grip is measured in the body frame. A short grasp or a
    // rotating corner can come closer than the nominal prop depth.
    let space=0
    if(floating&&f.held&&f.carry){
      const item=f.held,angle=item.turn??0
      const half=item.round?item.halfWidth:Math.abs(Math.sin(angle))*item.halfWidth
        +Math.abs(Math.cos(angle))*(item.halfDepth??item.halfWidth)
      space=clamp(.42+half+f.carry[2],0,.146)
    }
    this.clearance.move(space,23,dt,reset)
    // On reaching the bottom lower the legs first. If the stroke and
    // flotation both disappear together a trailing foot whips forward.
    this.forward.move(floating||this.swim>.29?smooth((f.speed-.19)/1.34):0,8.7,dt,reset)
    this.sideways.move(floating?clamp(f.strafe/1.29,-1,1):0,12,dt,reset)
    this.reach.move(open?(floating?1:.57*smooth((depth-.618)/.486)):0,14,dt,reset)
    if(!wet&&this.swim<.0001&&this.shallows.x<.0001&&this.arms<.0001){
      this.buoyancy.move(0,1,0,true)
      this.shallows.move(0,1,0,true)
      this.reach.move(0,1,0,true)
      return
    }
    // The stroke is sampled from simulation time, not accumulated display
    // frames. Pull before kicking, then glide with arms and legs extended.
    const p=this.phase=swimCycles(f.time)%1
    this.stroke=this.forward.x*this.arms
    this.propulsion=this.forward.x*(.362+.638*this.arms)
    this.draw=smooth((p-.244)/.34)-smooth((p-.629)/.307)
    this.spread=smooth((p-.121)/.285)-smooth((p-.425)/.198)
    this.kick=smooth((p-.484)/.194)-smooth((p-.728)/.219)
    this.recover=smooth((p-.318)/.291)-smooth((p-.659)/.228)
    this.dip=Math.cos(tau*(p-.533))
  }

  pelvis(hip:Vector3){
    const water=clamp(this.surface.x-1.27,-.114,.198)
    const bob=.019*this.dip-.026*this.stroke*this.draw
    // Keep the collar near the surface as the spine leans into a stroke.
    this.target.set(.037*this.sideways.x,.828+water+.316*this.stroke+bob,.041+.086*this.stroke)
    if(this.diving){
      const y=mix(.942+.124*this.raised.x,1.031,this.arms)+.022*this.dip
      const back=mix(.431-.078*this.ascent.x-.049*this.raised.x+this.clearance.x,.211,this.arms)
      this.deep.set(.046*this.sideways.x,y,back)
      this.target.lerp(this.deep,this.diving)
      // The skull follows a circular arc about the pelvis. Ease the
      // hips back first to clear the load throughout that arc.
      this.target.z+=.052*Math.sin(this.diving*Math.PI)*(1-this.arms)
    }
    hip.lerp(this.target,this.swim)
  }

  leg(s:number,ankle:Vector3,hip:Vector3,pitch:number,heading:number,height:number){
    if(this.wade>0){
      // Raise the passing foot against the water. A loaded sole keeps its
      // fixed anchor and therefore cannot skate across the submerged floor.
      const sole=height*Math.cos(pitch)+Math.max(.057*Math.sin(pitch),-.216*Math.sin(pitch))
      ankle.y+=this.wade*.051*smooth((ankle.y-sole-.003)/.062)
    }
    const move=this.propulsion
    // Opposed eggbeater kicks support a stationary swimmer, or both hands
    // gripping a prop. Forward swimming has a paired heel recovery.
    const circle=tau*(this.phase+(s===1?.5:0))
    const flutter=Math.sin(circle),turn=Math.cos(circle)
    const wide=mix(.197+.068*turn,.103+.241*this.kick,move)
    const drop=mix(.516+.079*flutter,.242+.105*this.recover,move)
    const behind=mix(.208+.139*turn,.747-.462*this.recover,move)
    this.target.set(hip.x+s*wide,Math.max(.26,hip.y-drop),hip.z+behind)
    let point=mix(-1.172+.18*flutter,-2.16+.79*this.recover,move)
    if(this.diving){
      // The leg frame follows the spine. During the draw the heels fold
      // up, then spread and press back. A loaded swimmer uses independent
      // flutter kicks, keeping the shoulders steady for the grip.
      const a=this.diveAngle,down=Math.cos(a),tail=-Math.sin(a)
      const paired=(.18+.82*this.power.x)*this.arms
      const flick=s*Math.sin(tau*(2*this.phase-.037))
      const reach=.746+.05*this.power.x-.322*this.recover*paired
      const lift=(.128-.097*paired)*flick+.158*this.recover*paired
      const side=.111+.181*this.kick*paired+.023*turn
      this.deep.set(hip.x+s*side,Math.max(.253,hip.y-down*reach+tail*lift),
        hip.z+tail*reach+down*lift)
      this.target.lerp(this.deep,this.diving)
      point=mix(point,a-1.27+.36*this.recover*paired-.135*flick,this.diving)
    }
    ankle.lerp(this.target,this.swim)
    const roll=mix(pitch,point,this.swim)
    // A pointed toe sweeps lower than a linearly interpolated ankle when
    // the swimmer steps out. Support the full shoe through that arc.
    const sole=height*Math.cos(roll)+Math.max(.057*Math.sin(roll),-.216*Math.sin(roll))
    ankle.y=Math.max(ankle.y,sole+.009*smooth(this.swim/.15))
    return {
      pitch:roll,
      heading:mix(heading,-s*(.123+.37*this.kick),this.swim)
    }
  }

  knee(s:number,pole:Vector3){
    this.target.set(s*(.45+.34*this.kick),-.27-.495*this.propulsion,-1+.52*this.propulsion)
    if(this.diving){
      const a=this.diveAngle
      this.target.lerp(this.deep.set(s*(.286+.421*this.kick),Math.sin(a),-Math.cos(a)),this.diving)
    }
    pole.lerp(this.target,this.swim)
  }

  hand(s:number,shoulder:Vector3,wrist:Vector3,aim:Vector3,right:Vector3,pole:Vector3,reach=this.arms){
    const phase=this.phase*tau,stroke=this.stroke
    const outward=Math.sin(phase)
    const fan=this.spread,pull=this.draw
    const x=mix(.504+.071*outward,.092+.373*fan+.047*pull,stroke)
    const ahead=mix(.245+.122*Math.cos(phase),.501-.337*pull-.064*fan,stroke)
    // Fingers skim the surface in front of the face before the catch.
    // The power phase stays underwater; the wrists lead the recovery.
    const glide=(1-pull)*(1-fan)
    const height=this.surface.x-mix(.092-.049*outward,.038+.073*fan+.093*pull-.082*glide,stroke)
    this.target.set(s*x,clamp(height,shoulder.y-.389,shoulder.y+.081),shoulder.z-ahead)
    const a=this.diving?this.diveAngle:0,nose=Math.sin(a),rise=Math.cos(a)
    if(this.diving){
      // Below the surface the catch is relative to the chest, not to
      // the waterline. The free arm passes outside a carried object.
      const span=mix(.185+.161*fan,.086+.353*fan+.067*pull,this.power.x)
      const length=.425+.052*this.power.x-.27*pull-.109*fan
      this.deep.set(s*(span+.159*this.freeArm),
        shoulder.y+rise*length-.117-.097*fan-.055*pull,
        shoulder.z+nose*length-.062+.052*pull)
      this.target.lerp(this.deep,this.diving)
    }
    wrist.lerp(this.target,reach)
    this.target.set(s*mix(.48*outward,.466*fan-.355*pull,stroke),
      mix(-.252,-.091-.747*fan+.126*glide,stroke),-1+.43*stroke*fan)
    if(this.diving)this.target.lerp(this.deep.set(s*(.387*fan-.311*pull),
      .74*rise-.196-.64*fan+.185*pull,-.607+.373*nose+.214*fan),this.diving)
    aim.lerp(this.target.normalize(),reach).normalize()
    right.lerp(this.target.set(.156,s,.088*fan),reach)
    pole.lerp(this.target.set(s*(.795+.66*pull),-.094-.42*fan,.658),reach)
  }
}
