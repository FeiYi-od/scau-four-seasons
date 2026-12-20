// SPDX-License-Identifier: MIT
import {Vector3,Quaternion} from 'three'
import {anatomy} from './identity'
import {Spring} from './spring'
import {Bounce} from './bounce'
import type {AvatarFrame} from '../avatar'
import {strokePhase} from '../../systems/racket'

const clamp=(x:number,lo=0,hi=1)=>Math.max(lo,Math.min(hi,x))
const smooth=(x:number)=>clamp(x)**2*(3-2*clamp(x))

/** A physical grip can move before the fingers meet it. Reach to the
 * measured centre, absorb the load and retain the last supported position
 * through the release. This layer never controls the prop or player. */
export class Handling {
  readonly bounce=new Bounce()
  private readonly pad=new Vector3()
  private readonly sleeve=new Vector3()
  private readonly axis=new Vector3()
  private readonly turn=new Quaternion()
  private readonly elbowRoom=new Spring()
  private previous?:string
  private active=false
  private round=false
  private age=0
  private previousRelease=0
  private duration=0
  private pickup=0
  private below=0
  private taking=0
  private readonly pitch=new Spring()
  private readonly twist=new Spring()
  private readonly squat=new Spring()
  private readonly weight=new Spring()
  private readonly raise=new Spring()
  private readonly bow=new Spring()
  private readonly extend=new Spring()
  private readonly scoop=new Spring()
  private readonly cradle=new Spring()
  private fromAbove=false
  changed=false
  load=0
  reach=1
  yielding=0
  attention=0
  open=0
  push=0
  recovery=1
  overhead=0
  width=.15
  toss=false
  broad=false

  // Sit back into the heels under a low grip. A matched lean keeps
  // the shoulder girdle close to its original line above the ball.
  get counter(){return this.elbowRoom.x*this.squat.x*.18}
  get lean(){return this.pitch.x-this.counter/anatomy.spine}
  get yaw(){return this.twist.x}
  get crouch(){return this.squat.x}
  get carrying(){return this.weight.x}
  get lift(){return this.raise.x}
  get fold(){return this.bow.x}
  get extension(){return this.extend.x}
  get cup(){return this.scoop.x}
  get supporting(){return this.cradle.x}
  get overhand(){return this.fromAbove}

  /** At a low two-handed carry, reaching straight from the shoulders can
   * lock both elbows. Roll the complete contact frame around the sphere.
   * Turning the wrist and both tangent axes together retains all pads. */
  restPalm(f:AvatarFrame,shoulder:Vector3,wrist:Vector3,aim:Vector3,right:Vector3){
    if(!f.carry||this.elbowRoom.x<.001||this.bounce.weight>=1)return
    const [x,y,z]=f.carry
    const free=(1-this.bounce.weight)*this.elbowRoom.x
    const slide=this.axis.subVectors(wrist,shoulder)
    const span=slide.length()
    if(span>.472)shoulder.addScaledVector(slide,.052*free*smooth((span-.472)/.116)/span)
    const radial=this.pad.set(wrist.x-x,wrist.y-y,wrist.z-z)
    const toward=this.sleeve.set(shoulder.x-x,shoulder.y-y,shoulder.z-z)
    // First take up the lateral reach of the crossing hand.
    const offset=smooth((Math.abs(toward.x)-.10)/.34)
    const steer=clamp(Math.atan2(toward.x,toward.z),-.86,.86)
    this.turn.setFromAxisAngle(this.axis.set(0,1,0),.79*offset*free*steer)
    radial.applyQuaternion(this.turn)
    aim.applyQuaternion(this.turn)
    right.applyQuaternion(this.turn)
    wrist.set(x+radial.x,y+radial.y,z+radial.z)
    // Two triangles share the shoulder-to-wrist side. Compute its length
    // from elbow flexion, then solve the angle at the centre of the ball.
    const a=radial.length(),b=toward.length()
    if(a*b<1e-5)return
    const axis=this.axis.crossVectors(radial,toward)
    const dot=radial.dot(toward),across=axis.length()
    if(across<1e-6)return
    const bend=.62+.34*smooth((y-.62)/.45)-.19*offset
    const desired=anatomy.arm**2+anatomy.sleeve**2+2*anatomy.arm*anatomy.sleeve*Math.cos(bend)
    const angle=Math.atan2(across,dot)-Math.acos(clamp((a*a+b*b-desired)/(2*a*b),-1,1))
    const roll=Math.min(1.03,Math.max(0,angle))*free
    this.turn.setFromAxisAngle(axis.divideScalar(across),roll)
    radial.applyQuaternion(this.turn)
    wrist.set(x+radial.x,y+radial.y,z+radial.z)
    aim.applyQuaternion(this.turn)
    right.applyQuaternion(this.turn)
    // The wrist-centre radius is a second free axis. Swivel on it so
    // the fingers point along the reaching arm, especially across the body.
    radial.divideScalar(a)
    toward.subVectors(wrist,shoulder).projectOnPlane(radial)
    const turn=radial.dot(axis.crossVectors(aim,toward))/Math.max(.07,toward.length())
    this.turn.setFromAxisAngle(radial,.72*turn*free)
    aim.applyQuaternion(this.turn)
    right.applyQuaternion(this.turn)
  }

  advance(f:AvatarFrame,dt:number,initial:boolean){
    this.bounce.advance(f,dt,initial)
    const item=f.action==='carry'?f.held:null,centre=item?f.carry:null
    const broad=!!item&&!item.round&&Math.max(item.halfWidth,item.halfDepth??0)>.315
    const entering=!!centre&&(!this.active||this.previous!==item?.id||this.round!==item?.round||this.broad!==broad)
    const lettingGo=this.active&&!centre&&f.action==='free'
    this.changed=entering||lettingGo
    this.age=this.changed?dt:this.age+dt
    if(entering&&centre&&item){
      const [x,y,z]=centre
      this.round=item.round
      this.fromAbove=this.round&&y-item.halfWidth>.09
      this.broad=broad
      this.load=clamp(Math.sqrt(item.mass??(this.round?.61:3))/3.5)
      this.width=clamp(item.halfWidth,.144,.263)
      this.below=initial||f.dribble?0:clamp((.95-y-.43*clamp(f.crouch??0))/.68)
      const distance=clamp((Math.hypot(x,z)-.7)/1.13)
      this.taking=.171+.041*this.load+.054*distance
      this.pickup=initial?0:.012+.026*this.load+.017*distance
    }
    if(lettingGo){
      this.toss=f.release>0&&f.release>this.previousRelease
      this.duration=this.toss?.42:.287+.079*this.load
    }else if(f.action!=='free'){
      this.toss=false
      this.duration=0
    }
    this.active=!!centre
    this.previous=item?.id
    this.previousRelease=f.release
    const snap=initial||f.action==='ride'||f.action==='sit'
    if(initial)this.taking=0
    const age=this.age
    const u=this.duration>0?clamp(age/this.duration):1
    const gathering=!!centre&&f.pickup!==undefined
    const tool=f.tool??f.badminton?.tool
    this.reach=centre&&this.taking>0?smooth(age/this.taking):1
    if(gathering&&this.taking>0)this.reach=smooth(f.pickup!/(this.fromAbove?.945:.77))
    // A timed transfer owns the whole approach, including the tick when
    // the physical holder changes. Do not restart an ordinary pickup.
    if(centre&&f.acquisition){this.taking=0;this.reach=f.acquisition.reach}
    this.recovery=smooth((u-.075)/.925)
    this.open=Math.sin(Math.PI*smooth(u))
    this.push=this.toss?Math.sin(Math.PI*smooth(u/.56)):0
    let pitch=0,yaw=0,crouch=0,lift=0,fold=0,extension=0,cup=0,cradle=0
    if(centre){
      const [x,height,z]=centre
      // Compare a grip with the actor's current shoulder height. A ball
      // at chest level should not trigger a second crouch while ducking.
      const y=height+clamp(f.crouch??0)*(this.round?.44+.13*clamp(f.charge*2.45):.365)
      const depth=clamp((-z-.41)*.27,0,.198)
      lift=this.round?smooth((y-1.20)/.59):0
      this.overhead=lift
      pitch=-(.088+depth+(this.round?0:.072))+.062*lift
      yaw=clamp(-x*.74,-.43,.43)
      crouch=clamp(.983-y-(this.round?0:.075),0,.382)
      if(gathering){
        // Fold before the object rises. A long load is touched on top,
        // a sphere and a small box are cradled closer to mid-height.
        const start=1-(1-clamp(f.pickup!/.916))**1.19
        const bend=clamp((.739-y-(this.broad?.161:0))/.605)*(this.round?1:.747+.253*clamp((-z-.68)/.32))
        fold=clamp((.653-height-(this.broad?.105:0))/.46)*start
        pitch=(pitch-.337*bend)*start
        crouch=(crouch+.47*bend)*start
        yaw*=start
      }
      if(tool){
        // A hand on a 28 mm handle goes nearly to the floor. Let the
        // knees contribute before pickup, then unload the torso as soon
        // as the featherweight head clears the floor. Once upright, turn
        // through the stroke instead of cradling the whole bounding box.
        const {active,strike,through}=strokePhase(f.badminton?.stroke,f.badminton?.tick??0)
        const floor=gathering?smooth((.544-height)/.36)*smooth(f.pickup!/.91):0
        pitch=-.042-.109*active-.502*floor
        crouch=.048*active+.942*floor
        yaw=(-.13+.32*strike+.12*through)*active-.23*floor
      }
      if(this.round&&!f.dribble){
        // A prop can stay off centre after the initial reach. Keep the
        // shoulders supported while it remains there, including a handoff
        // approached in the other direction. A shot owns its own wrist.
        const elevated=smooth((height-.336)/.241)*(1-smooth(f.charge*5))
        const start=gathering?smooth(f.pickup!/.77):smooth(this.reach)
        extension=smooth((-z+.23*Math.abs(x)-.554)/.422)*elevated*start
        cradle=elevated*smooth((Math.hypot(x,z)-.525)/.079)*start
        if(gathering&&this.fromAbove)cup=elevated*smooth((-z-.449)/.148)
      }
      if(f.dribble&&this.round){
        // Reach through the rebound with the arm, not by bobbing the
        // entire torso down to the floor on every bounce.
        lift=this.overhead=0
        pitch=-.126-.058*this.bounce.stroke-.086*this.bounce.dip
        crouch=.049+.055*this.bounce.stroke+.128*this.bounce.dip
        yaw=-x*.42
      }
    }
    let elbowRoom=0
    if(centre&&this.round&&!tool&&!f.water?.swimming&&!f.dribble){
      const [x,y,z]=centre
      elbowRoom=(1-smooth((Math.hypot(x,z)-.53)/.094))*(1-smooth((y-1.19)/.30))
        *(1-smooth((f.crouch??0)/.45))*(1-smooth(f.charge*6))*smooth((y-.42)/.2)*this.reach
    }
    this.elbowRoom.move(elbowRoom,24,dt,snap)
    const prevPitch=this.pitch.x,prevSquat=this.squat.x
    this.bow.move(fold,gathering?51:17,dt,snap)
    this.extend.move(extension,gathering?49:22,dt,snap)
    this.scoop.move(cup,37,dt,snap)
    this.cradle.move(cradle,48,dt,snap)
    this.pitch.move(pitch,gathering?59:centre?20:16,dt,snap)
    this.twist.move(yaw,centre?21:18,dt,snap)
    this.squat.move(crouch,gathering?59:centre?19:15.5,dt,snap)
    if(!snap&&(gathering||prevSquat>.38)){
      // The hands lead the weight. Changing the spring target midway
      // must not accelerate the whole head to match the object.
      const limit=tool?1.096:this.round?1:this.broad?.659:.69+.11*clamp((-(centre?.[2]??0)-.72)/.33)
      this.squat.x=clamp(this.squat.x,prevSquat-2.75*dt*limit,prevSquat+3.25*dt*limit)
      this.pitch.x=clamp(this.pitch.x,prevPitch-2.32*dt*limit,prevPitch+1.93*dt*limit)
    }
    this.raise.move(lift,38,dt,snap)
    this.weight.move(centre?1:0,centre?20:16,dt,snap)
    // A low pickup uses the hips. An arriving object at chest level is
    // received with the elbows and knees before it settles into the grip.
    const cycle=centre?Math.sin(Math.PI*smooth(age/(.31+.095*this.load))):0
    const soft=snap?1:1-Math.exp(-dt*31)
    this.yielding+=(cycle*this.pickup-this.yielding)*soft
    this.attention+=(cycle*this.below-this.attention)*soft
  }
}
