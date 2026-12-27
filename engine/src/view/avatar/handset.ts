// SPDX-License-Identifier: MIT
import {Bone,Euler,Matrix4,Quaternion,Vector3} from 'three'
import type {AvatarFrame} from '../avatar'
import {phoneShell} from './phoneShell'

const clamp=(x:number)=>Math.max(0,Math.min(1,x))
function phase(u:number,a:number,b:number){
  const t=clamp((u-a)/(b-a))
  return t*t*(3-2*t)
}
const v=(x=0,y=0,z=0)=>new Vector3(x,y,z)
const turn=(x=0,y=0,z=0)=>new Quaternion().setFromEuler(new Euler(x,y,z,'YXZ'))
// In bind space the left palm faces +X, fingers point down and the thumb
// is on -Z. Turn that basis into the plane of the display before fitting
// the thumb, four finger pads and heel to the 73.6 x 152 mm body.
const across=new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(v(0,0,1),v(-1,0,0),v(0,-1,0)))
const grip=turn(-.17636,.16346,.65168).multiply(across)
const left=v(-1,0,0)
const centre=v(.09657,.06659,.00746)
export {grip as handsetGrip,centre as handsetCentre}
// At a standing hip the fingertips enter the welt downwards. The
// alternative, forward-facing opening clears a raised or seated thigh.
const walkingPocket=across.clone().invert().multiply(turn(0,0,-.5))
const pocket=across.clone().invert().multiply(turn(0,0,.79))

/** Left-arm overlay driven by one reversible, linear phase. The source
 * stance and the other arm remain owned by locomotion, seat, bars or load.
 * No clock is advanced when sampling an explicit phase at a paused tick. */
export class Handset{
  private readonly shell=phoneShell()
  readonly display=this.shell.display
  private readonly angles=new Euler()
  private readonly q=new Quaternion()
  private readonly adjust=new Quaternion()
  private readonly edge=v()
  private readonly at=v()
  private readonly offset=v()
  private readonly target=v()
  private readonly pole=v()
  private phase=0
  private progress=0
  private reach=0
  private leave=0
  private seated=0
  private onFoot=false
  private cut=0
  private around=0
  glance=0
  constructor(private readonly mount:Bone){
    mount.add(this.shell.mesh)
    mount.visible=false
  }
  sample(f:AvatarFrame){
    const dt=Math.max(0,Math.min(.08,f.dt))
    this.phase=clamp(f.handset??(this.phase+(f.action==='phone'?1:-1)*dt/.55))
    // Give a hand travelling from a handlebar or raised load a longer
    // approach; preserve the same overall duration and reverse path.
    const dock=f.held?.438:f.ride?.355:f.sitting?.318:.27
    const u=this.progress=this.phase<dock?.27*this.phase/dock:.27+.73*(this.phase-dock)/(1-dock)
    this.reach=phase(u,0,.266)
    this.onFoot=!f.held&&!f.ride&&!f.sitting
    this.leave=phase(u,.274,this.onFoot?.668:.611)
    this.glance=phase(u,.138,.78)
    this.seated=f.ride||f.sitting?f.contact??1:0
    this.mount.visible=u>.269
    return u>0
  }
  get opening(){return phase(this.progress,.118,.26)*(1-phase(this.progress,.38,.515))}
  get free(){return 1-this.reach}
  get reading(){return this.phase}
  // The gaze anticipates the reading position. A long arm approach around
  // a parcel should not compress a whole head turn into its final frames.
  get attention(){return phase(this.phase,.125,.94)}
  path(f:AvatarFrame,hip:Vector3,hips:Quaternion,chest:Quaternion,head:Bone){
    const u=this.progress,sit=this.seated
    const up=phase(u,.397,.959),twist=phase(u,this.onFoot?.335:.394,.904)
    const arc=Math.sin(Math.PI*up),t=this.mount.position
    t.set(-.193-.015*sit,-.096+.094*sit,-.024-.081*sit).applyQuaternion(hips).add(hip)
    // Clear the outer thigh before rotating the device face-up. On the
    // saddle the pocket tilts forward, with its opening above the thigh.
    this.at.set(-.258-.012*sit,.174+.047*sit,-.157-.057*sit).applyQuaternion(chest).add(hip)
    t.lerp(this.at,this.leave)
    // Lift out of the welt before bringing the elbow forward. Let the
    // short end slide past the lip while the palm is still at the hip.
    t.addScaledVector(this.at.set(0,0,1).applyQuaternion(hips),.019*Math.sin(Math.PI*this.leave))
    const rest=.0027*Math.sin(f.time*2.04)
    this.target.set(-.077,.46+rest,-.414).applyQuaternion(chest).add(hip)
    if(f.framing){
      // Use a real arm's reach. The lens is read from the fitted casing
      // after the elbow solve, so a shorter forearm still owns the shot.
      const {yaw,pitch,mix}=f.framing
      const high=.023+.263*Math.sin(pitch)
      this.at.set(-.092-.42*Math.sin(yaw),high,-.548+.35*(1-Math.cos(yaw))).add(head.position)
      this.target.lerp(this.at,mix)
    }
    this.around=0
    if(f.held&&f.carry){
      // A ball normally leaves the centre clear. Read on the near side
      // of a wide object rather than reaching an arm through its face.
      const {halfWidth:w,halfHeight:h=w,halfDepth:d=w,turn=0}=f.held
      const [x,y,z]=f.carry
      const c=Math.abs(Math.cos(turn)),s=Math.abs(Math.sin(turn))
      const width=w*c+d*s,depth=d*c+w*s
      if(!f.held.round&&x-width<this.target.x+.09&&y+h>hip.y+.025){
        const near=z+depth
        this.around=phase(near,hip.z-.609,hip.z-.336)*phase(y+h,hip.y+.015,hip.y+.18)
        this.target.x+=this.around*(hip.x-.355-this.target.x)
        this.target.z+=this.around*Math.max(0,near+.103-this.target.z)
      }else if(f.held.round&&x-w<this.target.x+.098&&y+h>this.target.y-.12){
        this.target.x=Math.min(this.target.x,Math.max(hip.x-.309,x-w-.093))
      }
    }
    t.lerp(this.target,up)
    t.x-=.019*arc;t.z-=.046*arc
    if(this.around){
      t.z+=(this.target.z-Math.min(t.z,this.target.z))*this.around
      t.x+=this.around*this.leave*(hip.x-.355-t.x)
    }
    t.y+=.014*phase(u,.775,.907)*(1-phase(u,.907,1))
    this.edge.set(0,1,0).applyQuaternion(hips)
    this.cut=-.034+.114*sit
    // Read normal from the actual eyes, including saddle lean or a seat.
    const eye=this.at.set(0,.079,-.097).applyQuaternion(head.quaternion).add(head.position).sub(this.target)
    this.q.setFromEuler(this.angles.set(-Math.atan2(eye.y,Math.hypot(eye.x,eye.z)),
      Math.atan2(eye.x,Math.max(.12,eye.z)),.041+rest*2,'YXZ'))
    this.mount.quaternion.multiplyQuaternions(hips,this.onFoot?walkingPocket:pocket).slerp(this.q,twist)
    this.offset.copy(centre).applyQuaternion(this.mount.quaternion)
    this.shell.power.value=1.14*phase(u,.46,.76)
    return this.target
  }
  arm(f:AvatarFrame,shoulder:Vector3,wrist:Vector3,pole:Vector3,hand:Quaternion){
    const p=this.reach,arc=Math.sin(Math.PI*p)
    const load=f.held||f.ride?1:this.seated
    const target=this.at.copy(this.mount.position).sub(this.offset)
    const startY=wrist.y
    wrist.lerp(target,p)
    wrist.x-=(.019+.101*load+.129*phase(wrist.y-shoulder.y,-.123,.23))*arc
    wrist.y+=(.012+.046*load)*arc
    if(f.held&&!f.held.round&&Math.max(f.held.halfWidth,f.held.halfDepth??0)>.315){
      // The initial grasp is on the upper face. Pull the fingers clear
      // of its lip before lowering the wrist towards the pocket.
      wrist.z+=.075*arc
      wrist.y=startY+(target.y-startY)*p*phase(p,0,.481)+.104*arc
    }
    hand.slerp(this.q.multiplyQuaternions(this.mount.quaternion,grip),p)
    shoulder.x-=.016*p*(1-this.glance)
    shoulder.z+=.018*p-.045*this.glance
    shoulder.y+=.013*this.glance
    const outward=this.pole.set(-.61,-.17-.84*this.leave,.9-.49*this.leave)
    outward.lerp(this.at.set(-.34,-.131,1.05),this.around)
    pole.lerp(outward,p)
    if(f.held&&!f.held.round){
      // Transport the bend through a high reach. Direct interpolation of
      // two poles can align with the arm and flip the elbow through the ribs.
      const axis=this.at.subVectors(wrist,shoulder).normalize()
      this.q.setFromUnitVectors(left,axis)
      pole.lerp(this.pole.set(0,-.65+.98*p,.88).applyQuaternion(this.q),arc)
    }else pole.x-=arc*.72*load
  }
  curl(relaxed:number){
    const open=phase(this.progress,.01,.178)
    const close=phase(this.progress,.136,.266)
    return relaxed*(1-open)-.179*open+.242*close
  }
  // During the turn out of the pocket, transport the entire fitted
  // grip about the solved wrist. Release the correction before reading
  // so a pointing finger still reaches the exact displayed pixel.
  private align(elbow:Vector3,wrist:Vector3,hand:Quaternion){
    if(!this.onFoot||this.progress>=.855)return
    const axis=this.at.subVectors(wrist,elbow).normalize()
    const palm=this.pole.set(0,-1,0).applyQuaternion(hand)
    const bend=palm.angleTo(axis)
    if(bend<=.38)return
    const soft=.38+.21*Math.tanh((bend-.38)/.21)
    const weight=this.reach*(1-phase(this.progress,.725,.855))
    this.q.setFromUnitVectors(palm,axis)
    this.adjust.identity().slerp(this.q,weight*(1-soft/bend))
    hand.premultiply(this.adjust)
    this.mount.quaternion.premultiply(this.adjust)
    this.offset.applyQuaternion(this.adjust)
  }
  attach(wrist:Vector3,hip:Vector3,elbow:Vector3,hand:Quaternion){
    this.align(elbow,wrist,hand)
    if(!this.mount.visible)return
    // The chain may shorten the reach. Bind the device to the solved
    // wrist rather than allowing the hand to detach on a moving host.
    this.mount.position.copy(wrist).add(this.offset)
    // The sewn edge follows the hand briefly before the lining lets go.
    // This also prevents a short reach on a crouch from revealing a
    // detached strip of casing as soon as the fingers close.
    const lip=-.085+.185*phase(this.progress,.269,.454)
    const distance=Math.min(lip,this.at.subVectors(this.mount.position,hip).dot(this.edge)-this.cut)
    this.edge.applyQuaternion(this.q.copy(this.mount.quaternion).invert())
    this.shell.reveal.set(this.edge.x,this.edge.y,this.edge.z,distance)
    this.shell.mesh.castShadow=distance>.089
  }
  dispose(){this.shell.dispose()}
}
