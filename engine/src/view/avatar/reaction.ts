// SPDX-License-Identifier: MIT
import {Bone,Euler,Quaternion,Vector3,type Plane} from 'three'
import {RecoilSample} from './recoilSample'
import {solveElbow} from '../../vendor/kinema/ik'
import {getUpTicks,standTick,type Impact} from '../../systems/community/impact'
import {smooth} from '../../systems/strike'
import {clamp} from '../../kernel/math'
import type {RigTarget} from '../ragdoll'
import type {Part,Side} from './model'

const recoil=new RecoilSample()
const sides=['L','R'] as const
const up:Part[]=['spine','thorax','neck','head','helmet']
const elbow:Part[][]=sides.map(k=>[`elbow${k}`,`sleeve${k}`,`wrist${k}`,`hand${k}`,`fingers${k}`,`tips${k}`])
for(const [i,k] of sides.entries())up.push(`shoulder${k}`,`arm${k}`,...elbow[i])
const v=(x=0,y=0,z=0)=>new Vector3(x,y,z)
const q=(x:number,y:number,z:number)=>new Quaternion().setFromEuler(new Euler(x,y,z,'YXZ'))
function pivot(b:Bone,p:Vector3,rotation:Quaternion){
  b.position.sub(p).applyQuaternion(rotation).add(p)
  b.quaternion.premultiply(rotation)
}
function turn(target:RigTarget,parts:Part[],at:Vector3,spin:Quaternion){
  for(const k of parts)pivot(target.rig[k],at,spin)
}
function fingers(target:RigTarget){
  for(const {bone,parent} of target.digits??[]){
    bone.position.copy(parent.position);bone.quaternion.copy(parent.quaternion)
  }
}

/** Three points on a two-link chain with a fixed ankle. Both the knee
 * and the deformed skin follow the same joint, even on a tall portrait. */
function leg(t:RigTarget,k:Side,hipDrop:number,move:Vector3,plant:Vector3){
  const r=t.rig,thigh=r[`thigh${k}`],knee=r[`knee${k}`],shin=r[`shin${k}`],foot=r[`foot${k}`]
  const first=shin.position.clone().sub(thigh.position),second=foot.position.clone().sub(shin.position)
  const la=first.length(),lb=second.length()
  if(la<.08||lb<.08)return
  thigh.position.add(move);thigh.position.y-=hipDrop
  foot.position.add(plant)
  const pole=v(k==='L'?-.18:.18,0,-1)
  solveElbow(thigh.position,foot.position,la,lb,pole,shin.position)
  knee.position.copy(shin.position)
  const align=(b:Bone,prev:Vector3,end:Bone)=>{
    const next=end.position.clone().sub(b.position).normalize()
    b.quaternion.premultiply(new Quaternion().setFromUnitVectors(prev.normalize(),next))
  }
  align(thigh,first,shin);align(shin,second,foot)
  knee.quaternion.slerpQuaternions(thigh.quaternion,shin.quaternion,.5)
}

function shift(t:RigTarget,depth:number,move:Vector3,tilt:Quaternion,feet:(k:Side)=>Vector3){
  const hip=t.rig.hip
  for(const k of sides)leg(t,k,depth,move,feet(k))
  for(const part of up)t.rig[part].position.add(move).y-=depth
  hip.position.add(move);hip.position.y-=depth
  turn(t,up,hip.position,tilt)
  hip.quaternion.premultiply(new Quaternion().slerp(tilt,.31))
}

/** Reorient the captured chest rebound to the incoming world direction.
 * Recovery takes alternating weight-bearing steps back to the saved route. */
export function reactPose(t:RigTarget,r:Impact,age:number,gain=1,contact=1){
  if(gain<.001||age===0&&contact<=0)return
  const back=r.response==='fall',light=r.response==='flinch',side=r.side
  const basis=t.root.quaternion.clone().invert()
  const local=v(...r.dir).applyQuaternion(basis).normalize()
  const sample=recoil.sample(r,local,age,gain,contact)
  const phase=clamp((age-(back?standTick:33))/(back?62:48))
  const torque=sample.rotation('chest',light?.91:1.02,light?.24:.46)
  const force=sample.force
  // The measured load precedes the step. A glancing hit can twist the
  // torso before the hips move. No limb reacts until the sweep connects.
  const impulse=q(local.z*.054*force,side*.092*force,-local.x*.054*force)
  torque.premultiply(impulse)
  const depth=back?.044*Math.sin(Math.PI*phase):
    clamp(sample.drop,-.008,.042)+sample.weight*(light?.024:.048)*Math.sin(Math.PI*clamp(age/(light?24:29)))
  const move=local.clone().multiplyScalar(Math.min(.032,sample.travel*.048)+.013*force)
  const retreat=v(...r.to).applyQuaternion(basis)
  const delta=v(...r.to).sub(v(...r.from)).applyQuaternion(basis)
  const reach=Math.min(1,delta.length()/.21)
  const rootMotion=smooth(age/(light?8:19))
  shift(t,depth,move,torque,k=>{
    const leading=(k==='L'?-1:1)===side
    // The first two landings come from the lab's ankles. The controller
    // owns the displacement and wall clearance. Cancel it under each sole
    // until that foot actually lifts, then advance it on its own curve.
    const travel=(u:number)=>back?smooth((4+62*u)/66):smooth(u)
    const count=back?4:2
    let progress=travel(0),heel=0
    for(let i=leading?0:1;i<count;i+=2){
      const u=clamp(phase*count-i)
      const next=i>=count-2?1:travel((i+1.48)/count)
      progress+=(next-progress)*smooth(u)
      heel+=Math.sin(Math.PI*u)**2
    }
    const plant=retreat.clone().multiplyScalar((travel(phase)-progress)*gain)
    plant.y=(back?.069:.049)*heel*gain
    if(!back&&!light&&age<34){
      const shift=clamp(sample.step(k)-rootMotion,-.58,.48)*gain*(1-smooth((age-28)/6))
      plant.addScaledVector(delta,shift)
      const lift=clamp(sample.lift(k)*1.24,0,.082)*gain*reach
      plant.y+=lift
      const foot=t.rig[`foot${k}`]
      foot.quaternion.premultiply(q(clamp(sample.roll(k),-.37,.35)*smooth(lift/.041),0,0))
    }
    return plant
  })
  if(sample.weight){
    t.rig.hip.quaternion.premultiply(sample.rotation('waist',.58,.25))
    for(const [i,k] of sides.entries()){
      const arm=t.rig[`arm${k}`],joint=t.rig[`elbow${k}`]
      const upper=sample.rotation('arm',.96,.79,k)
      arm.quaternion.premultiply(upper)
      turn(t,elbow[i],arm.position,upper)
      const lower=sample.rotation('fore',.9,.72,k)
      turn(t,elbow[i],joint.position.clone(),lower)
    }
    const neck=t.rig.neck.position.clone()
    turn(t,['head','helmet'],neck,sample.rotation('head',.89,.41))
  }
  fingers(t)
}

/** Support the torso on one hand during the roll to sitting. Follow the
 * actual resting palm, so a raised or obstructed arm never snaps to earth. */
export function bracePalm(r:RigTarget['rig'],k:Side,rest:Vector3,floor:Plane,rise:number){
  // A distant landing cannot brace against a hand left behind the body.
  const reach=1-smooth((Math.hypot(rest.x,rest.z)-.81)/.6)
  const press=reach*(1-smooth((rise-.245)/.47))*(1-smooth((floor.distanceToPoint(rest)-.09)/.16))
  if(press<=0||rise<=.001)return
  const upper=r[`arm${k}`],lower=r[`sleeve${k}`],elbow=r[`elbow${k}`],wrist=r[`wrist${k}`]
  const tuck=smooth(rise/.24)
  const goal=rest.clone().addScaledVector(v(k==='L'?.065:-.065,0,.14),tuck)
  goal.addScaledVector(floor.normal,(.07-floor.distanceToPoint(goal))*tuck)
  const push=goal.sub(upper.position),top=lower.position.clone().sub(upper.position)
  const bottom=wrist.position.clone().sub(lower.position)
  const a=top.length(),b=bottom.length()
  if(a<.05||b<.05||push.lengthSq()<1e-8)return

  // Ease the final centimetres of extension. Clamping abruptly to a straight
  // arm puts an angular spike at the exact moment the hand leaves the floor.
  const limit=a+b-.001,soft=.039
  const desired=Math.max(push.length(),Math.abs(a-b)+.0001)
  const span=desired<limit-soft?desired:limit-soft*Math.exp((limit-soft-desired)/soft)
  push.normalize()
  const along=(a*a-b*b+span*span)/(2*span)
  const guide=v(0,0,1).applyQuaternion(upper.quaternion)
  const axis=wrist.position.clone().sub(upper.position).normalize()
  const pole=top.clone().addScaledVector(guide,.018).projectOnPlane(axis)
    .applyQuaternion(new Quaternion().setFromUnitVectors(axis,push))
  if(pole.lengthSq()<1e-9)return
  const bend=push.clone().multiplyScalar(along)
    .addScaledVector(pole.normalize(),Math.sqrt(Math.max(0,a*a-along*along)))
  const swing=(bone:Bone,current:Vector3,to:Vector3)=>{
    const spin=new Quaternion().setFromUnitVectors(current.clone().normalize(),to.normalize())
    const rot=new Quaternion().slerp(spin,press)
    bone.quaternion.premultiply(rot)
    return current.applyQuaternion(rot)
  }
  const forearm=push.multiplyScalar(span).sub(bend)
  lower.position.copy(upper.position).add(swing(upper,top,bend))
  elbow.position.copy(lower.position)
  const move=lower.position.clone().add(swing(lower,bottom,forearm)).sub(wrist.position)
  elbow.quaternion.slerpQuaternions(upper.quaternion,lower.quaternion,.5)
  wrist.position.add(move)
  r[`hand${k}`].position.add(move)
  r[`fingers${k}`].position.add(move)
  r[`tips${k}`].position.add(move)
}

/** End the floor push with the near leg under the pelvis, the far foot
 * forward for balance. Only straighten once the weight has shifted. */
export function risePose(t:RigTarget,remaining:number,side:number){
  const load=smooth(remaining/(getUpTicks*.74))
  if(load<=0)return
  const brace=smooth((remaining-8)/31),r=t.rig
  const move=v(side*.042*load,0,.103*load)
  shift(t,.416*load,move,q(-.83*load,-.15*side*load,.15*side*load),k=>{
    const back=(k==='L'?-1:1)===side
    return v((k==='L'?-1:1)*.033*load,back?.027*load:0,(back?.093:-.21)*load)
  })
  for(const [i,k] of sides.entries()){
    const shoulder=r[`arm${k}`],axis=v(0,-1,0).applyQuaternion(shoulder.quaternion)
    const bracing=(i?1:-1)===side
    const to=v((i?1:-1)*.2,-.98,bracing?.083:-.68).normalize()
    const spin=new Quaternion().slerp(new Quaternion().setFromUnitVectors(axis,to),brace)
    shoulder.quaternion.premultiply(spin)
    turn(t,elbow[i],shoulder.position,spin)
  }
  turn(t,['head','helmet'],r.neck.position.clone(),q(.35*load,0,0))
  fingers(t)
}
