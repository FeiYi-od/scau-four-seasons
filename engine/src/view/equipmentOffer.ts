// SPDX-License-Identifier: MIT
import {Quaternion,Vector3,type Object3D} from 'three'
import type {Entity,Vec} from '../content/schema'
import {clamp,euler,look,plane,wave,yawQ} from '../kernel/math'
import type {TravelState} from '../kernel/protocol'
import {offerTicks,recoverTicks,settleTicks} from '../systems/community/handoff'
import {composeQ,placeHandPose,type HandPose} from '../systems/handPose'
import {palmSockets} from '../systems/palmSockets'
import type {AvatarFrame} from './avatar'
import {anatomy as size} from './avatar/identity'
import {palmOffset} from './avatar/palms'
import {Spring} from './avatar/spring'
import type {Equipment} from './equipmentDraw'

const ease=(x:number)=>{const t=clamp(x);return t*t*(3-2*t)}

/** Reserve the ordinary carrying frame before the receiver's hands rise.
 * Never aim the camera at the donor. Player movement or a deliberate turn
 * cancels the anticipation and the normal look direction stays in charge. */
export class OfferEye{
  private weight=new Spring()
  private yaw?:number
  private pitch=0
  frame(s:TravelState,dt:number,enabled:boolean){
    const h=s.social?.intro?.handoff,a=s.actor,host=h&&s.social?.people[h.host]
    const turn=this.yaw===undefined?0:Math.hypot(wave(a.yaw-this.yaw),a.pitch-this.pitch)
    this.yaw=a.yaw;this.pitch=a.pitch
    let target=0
    if(enabled&&h&&host&&h.back===undefined&&(!a.held||a.held===h.item)){
      const facing=ease((.48-Math.abs(wave(look(a.p,host.p)-a.yaw)))/.25)
      const still=ease((.54-Math.hypot(a.v[0],a.v[2]))/.43)
      const steady=ease((.51-turn/Math.max(.007,dt))/.48)
      target=steady*still*facing*ease((2.29-plane(a.p,host.p))/.93)*ease((.52-Math.abs(a.pitch))/.21)
    }
    this.weight.move(target,target>this.weight.x?10:16,dt,!enabled)
    return this.weight.x
  }
}

export type Offer=HandPose&{
  host:string;e:Entity;front:number;rear:number;reach:number;received:boolean
  release?:HandPose
}

/** One mesh and one clock across both skeletons. Follow the displayed
 * pose, including interpolation, until the donor lets go. After that the
 * empty hand folds away from the last contact, never chasing the player. */
export function equipmentOffer(s:TravelState,bindings:ReadonlyMap<string,Equipment>):Offer|undefined{
  const h=s.social?.intro?.handoff??s.social?.loan
  if(!h)return
  const binding=bindings.get(h.item),owner=s.social?.people[h.host]
  if(!binding||!owner||binding.e.grip?.tool!=='blaster')return
  const {e,mesh}=binding,t=s.tick
  const received=h.taken!==undefined,source=received?h.source:undefined
  const front=received?1-ease((t-h.taken!)/settleTicks):1
  if(!front)return
  const age=h.at===undefined?0:(h.back===undefined?t:h.back-1)-h.at
  const giving=h.back===undefined?1:1-ease((t-h.back)/recoverTicks)
  const reach=received?1:ease((age-14)/(offerTicks-14))*giving
  // Draw once at the beginning of the approach. A withdrawn loan stays
  // on the chest, even if a second invitation starts immediately.
  const lift=ease((t-h.tick)/26)
  if(!received&&lift<1&&h.back===undefined){
    // The carried prop already follows the donor's authored stature.
    // Draw from just below that line, not a fixed height above the ground.
    const hip=placeHandPose({p:[.304,mesh.position.y-owner.p[1]-.039,-.13],
      q:composeQ(yawQ(-3.05),euler([-1.015,0,.04]))},owner.p,owner.yaw)
    mesh.position.lerp(new Vector3(...hip.p),1-lift)
    mesh.quaternion.slerp(new Quaternion(...hip.q),1-lift)
  }
  const rear=ease((lift-.04)/.84)*(1-ease((age-3)/18)*giving)
  return {host:h.host,e,front,rear,reach,received,release:h.back===undefined?undefined:h.source,
    p:source?.p??mesh.position.toArray(),q:source?.q??mesh.quaternion.toArray()}
}

/** Preview the same contact on the receiver without ever changing item
 * ownership, the collision body or the actor's ability to leave. */
export function receiveOffer(offer:Offer|undefined,root:Object3D,f:AvatarFrame):AvatarFrame{
  if(!offer?.reach)return f
  const {e}=offer,b=e.body
  // Lower only the animated gaze to the hands. Camera and aim stay with
  // the player, including a deliberate lift immediately after receipt.
  const pitch=f.pitch-Math.max(0,f.pitch+.29)*offer.front*offer.reach*(1-(f.tool?.progress??0))
  if(offer.received){
    return f.held?.id===e.id?{...f,pitch,acquisition:{from:'person',reach:1}}:f
  }
  if(f.action!=='free'||f.line||f.righting||f.badminton||b?.shape!=='box')return f
  const inverse=root.quaternion.clone().invert()
  // On refusal unwind from the final offered pose. Following the donor's
  // departing grip here would drag the empty arms forward a second time.
  const target=offer.release??offer
  const p=new Vector3(...target.p).sub(root.position).applyQuaternion(inverse)
  const reach=offer.reach*ease((.94-Math.hypot(p.x,p.z))/.31)*ease(-p.z/.23)
  if(!reach)return f
  const q=inverse.multiply(new Quaternion(...target.q)).toArray()
  const [x,y,z]=b.size,carry=p.toArray()
  return {...f,action:'carry',carry,pitch,acquisition:{from:'person',reach},
    held:{id:e.id,mass:b.mass,round:false,halfWidth:x/2,halfHeight:y/2,halfDepth:z/2},
    tool:{p:carry,q,kind:'blaster',...palmSockets('blaster',b.size,e.grip?.sockets)}}
}

/** The donor cups the underside at either end. Neither hand crosses
 * the trigger or the receiving palm. Solve in the actual root scale,
 * since participants can have different stature and shoulder width. */
export function offerPalm(){
  const up=new Vector3(0,1,0),turn=new Quaternion(),inverse=new Quaternion()
  const forward=new Vector3(),across=new Vector3(),offset=new Vector3(),elbow=new Vector3()
  const centre=new Vector3(),base=new Vector3(),shoulder=new Vector3(),reach=new Vector3()
  const hands=[-1,1].map(side=>({side,weight:0,goal:new Vector3(),hand:new Quaternion()}))
  // Comfortable joint excursions in radians and metres. The feet stay
  // planted while the weight moves in the direction of the lower grip.
  const hinge=.52,rotation=.50,drop=.23,advance=.078,lateral=.145
  const response={bend:0,twist:0,shift:new Vector3()}
  function plan(offer:Offer,at:Readonly<Vec>,yaw:number,width:number,height:number,palmWidth:number,
    hip:Vector3,spine:Quaternion,chest:Quaternion,orient:(aim:Vector3,right:Vector3)=>Quaternion){
    inverse.setFromAxisAngle(up,-yaw)
    turn.fromArray(offer.q).premultiply(inverse)
    centre.fromArray(offer.p).sub(offset.fromArray(at)).applyQuaternion(inverse)
    base.set(0,size.thorax,0).applyQuaternion(spine)
    const long=offer.e.grip?.handling?.stance==='long'
    let step=0,bend=0,yawing=0,balance=0
    for(const h of hands){
      const {side,goal,hand}=h,lead=side>0
      h.weight=lead?offer.front:offer.rear
      if(!h.weight)continue
      goal.set(0,lead?-.039:-.027,(lead?-.241:.20)*(long?1:.61)).applyQuaternion(turn).add(centre)
      goal.x/=width;goal.z/=width;goal.y/=height
      // The stock-side palm cups inward so its elbow can open as the
      // butt swings away. Contact stretches palm length, not its width.
      forward.set(lead?.79:-.64,.02,lead?.76:-.76).applyQuaternion(turn)
      across.set(.13,-1,lead?-.09:.09).applyQuaternion(turn).multiplyScalar(side)
      hand.copy(orient(forward,across))
      palmOffset(.019,side,'support',offset).x*=palmWidth
      goal.sub(offset.applyQuaternion(hand))

      // Predict reach in unscaled rig space before bending the knees or
      // pinning the wrists. Leave the final 30 mm for the shoulder girdle.
      shoulder.set(side*size.shoulder,size.spine-size.thorax,size.shoulderZ).applyQuaternion(chest).add(base)
      reach.subVectors(goal,hip).sub(shoulder)
      const excess=reach.length()-(size.arm+size.sleeve+.03)
      const gap=.5*(excess+Math.hypot(excess,.014))
      // Lead with the body and let the wrist clear before standing up.
      const need=h.weight*(1+.28*(1-h.weight))*gap
      reach.normalize()
      // Project each movement on the reach axis. The turn is evaluated
      // halfway through the forward shift. A damped least-squares step
      // shares the load and stays finite even directly below a shoulder.
      const pitch=Math.max(0,reach.y*shoulder.z-reach.z*shoulder.y)*hinge
      const twist=(reach.x*(shoulder.z-.55*gap)-reach.z*shoulder.x)*rotation
      const sink=Math.max(0,-reach.y*drop-reach.z*advance)
      const shift=reach.x*lateral
      const effort=need/(pitch*pitch+twist*twist+sink*sink+shift*shift+.001)
      balance+=shift*effort
      yawing+=twist*effort
      bend=Math.max(bend,pitch*effort)
      step=Math.max(step,clamp(sink*effort))
    }
    response.bend=hinge*clamp(bend)
    response.twist=rotation*clamp(yawing,-1,1)
    response.shift.set(lateral*clamp(balance,-1,1),-drop*step,-advance*step)
    return response
  }
  function place(side:number,shoulder:Vector3,wrist:Vector3,pose:Quaternion,pole:Vector3){
    const {goal,hand,weight}=hands[side<0?0:1]
    if(!weight)return 0
    wrist.lerp(goal,weight)
    if(weight<1){
      // Swing the withdrawing wrist around the shoulder, without
      // lengthening the arm halfway through the arc.
      const distance=wrist.distanceTo(shoulder),arc=4*weight*(1-weight)
      wrist.x+=side*.071*arc
      wrist.y-=.068*arc
      wrist.sub(shoulder).setLength(distance).add(shoulder)
    }
    pose.slerp(hand,weight)
    // A wrist already outside the shoulder line needs less elbow flare.
    const wide=ease((side*(wrist.x-shoulder.x)-.033)/.125)
    pole.lerp(elbow.set(side*(.83-.94*wide),-.96,.48),weight)
    return weight
  }
  return {plan,place}
}
