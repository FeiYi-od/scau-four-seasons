// SPDX-License-Identifier: MIT
import {Euler,Matrix4,Quaternion,Vector3,Vector4,type Bone} from 'three'
import {clipSample,readClip,sampleClip,type Joint,type MotionClip} from '../../systems/clips'
import greeting from '../../../art/takes/welcome.json'
import directions from '../../systems/clips/samples/guide.json'
import conversation from '../../systems/clips/samples/conversation.json'
import {anatomy as size,type BodyRig} from './identity'
import {clamp} from '../../kernel/math'

export type Gesture='invite'|'guide'|'speak'
export const gestureLength={invite:3.16,guide:3.54,speak:4.46} as const
const welcome=readClip(greeting),indicate=readClip(directions),chat=readClip(conversation)
const up=new Vector3(0,1,0),down=new Vector3(0,-1,0),curlAxis=new Vector3(0,0,1)
const sides=['L','R'] as const
const sign=(side:'L'|'R')=>side==='L'?-1:1
const ramp=(a:number,b:number,t:number)=>{const u=clamp((t-a)/(b-a));return u*u*(3-2*u)}
const hold=(a:number,b:number,c:number,d:number,t:number)=>ramp(a,b,t)*(1-ramp(c,d,t))
const accent=(t:number,at:number,width:number)=>Math.exp(-(((t-at)/width)**2))
// Two phrases with a silent response gap. These are articulation accents,
// not phonemes: the same gesture can accompany different lines of text.
const syllables=[[.32,.106,.34],[.54,.11,.66],[.89,.14,.46],[1.12,.118,.87],[1.39,.095,.38],
  [1.694,.116,.62],[2.21,.113,.34],[2.443,.099,.65],[2.69,.108,.87],[2.98,.13,.47],
  [3.33,.104,.75],[3.57,.118,.33]] as const
function articulation(t:number){
  let open=0
  for(const [when,width,value] of syllables)if(Math.abs(t-when)<width*3)open+=value*accent(t,when,width)
  return open
}

/** Pose one actor after locomotion. A gesture owns neither a foot contact
 * nor a world transform. Sample the original motion in seconds, preserve
 * its small variations, and constrain its important directions in space. */
export function socialGestures(rig:BodyRig,speech:'full'|'arms'='full'){
  const sample=clipSample(),angles=new Euler(),basis=new Matrix4()
  const v:Vector3[]=[],q:Quaternion[]=[]
  let vi=0,qi=0,weight=1,speaking=false
  const vec=(x=0,y=0,z=0)=>(v[vi++]??=new Vector3()).set(x,y,z)
  const rot=()=>(q[qi++]??=new Quaternion()).identity()
  const rotation=(yaw:number,pitch:number,roll:number)=>rot().setFromEuler(angles.set(pitch,yaw,roll,'YXZ'))
  const forward=(yaw:number,pitch:number)=>vec(-Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),-Math.cos(yaw)*Math.cos(pitch))
  const axis=(dir:Vector3,right:Vector3)=>{
    const y=vec().copy(dir).normalize().negate(),z=vec().crossVectors(right,y)
    if(z.lengthSq()<1e-6)z.crossVectors(up,y)
    if(z.lengthSq()<1e-6)z.set(0,0,1)
    z.normalize()
    return rot().setFromRotationMatrix(basis.makeBasis(vec().crossVectors(y,z),y,z))
  }
  const at=(b:Bone,o:Bone,x:number,y:number,z:number)=>b.position.set(x,y,z).applyQuaternion(o.quaternion).add(o.position)
  const joint=(dst:Bone,a:Bone,b:Bone)=>{
    dst.position.copy(b.position)
    dst.quaternion.slerpQuaternions(a.quaternion,b.quaternion,.5)
    dst.scale.set(1,1,1)
  }
  const {spine,thorax,neck,head}=rig
  // Smile, gaze right/up, jaw. The fitted head reads these after locomotion.
  const expression=new Vector4(0,0,0,0)
  // Arm and wrist bases are kept in actor space. Blending a hand in
  // global space independently of the rotating forearm breaks the wrist.
  function arm(k:'L'|'R',u:Vector3,l:Vector3,d:Vector3,palm:Vector3,
    a:number,b:number,h:number,reach:number,twist:number,curl:number){
    a*=weight;b*=weight;h*=weight
    if(!a&&!b&&!h)return
    const side=sign(k),upper=rig[`arm${k}`],lower=rig[`sleeve${k}`]
    const hand=rig[`hand${k}`],fingers=rig[`fingers${k}`],tips=rig[`tips${k}`]
    const previous=rot().copy(lower.quaternion).invert().multiply(hand.quaternion)
    const base=rot().copy(hand.quaternion).invert().multiply(fingers.quaternion)
    const tip=rot().copy(fingers.quaternion).invert().multiply(tips.quaternion)
    const roll=rot().setFromAxisAngle(up,side*.32)
    const palmFrame=axis(d,palm.multiplyScalar(-side)).multiply(roll)
    const upperGoal=axis(u,vec(Math.cos(twist),0,-Math.sin(twist)))
    const lowerGoal=axis(l,vec(Math.cos(twist),0,-Math.sin(twist)))
    const radial=vec(1,0,0).applyQuaternion(palmFrame)
    lowerGoal.slerp(axis(l,radial),.46)
    const local=rot().copy(lowerGoal).invert().multiply(palmFrame)
    upper.quaternion.slerp(upperGoal,a)
    lower.quaternion.slerp(lowerGoal,b)
    upper.position.y+=reach*a
    upper.scale.y+=(1-upper.scale.y)*a;lower.scale.y+=(1-lower.scale.y)*b
    at(lower,upper,0,-size.arm*upper.scale.y,0)
    at(hand,lower,0,-size.sleeve*lower.scale.y,0)
    hand.quaternion.multiplyQuaternions(lower.quaternion,previous.slerp(local,h))
    // The shoulder on the listener's side turns back across the thigh.
    // Clear the sleeve and bent fingers with a small shoulder abduction.
    // Preserve the forearm direction, palm rotation and both link lengths.
    const thigh=rig[`thigh${k}`].position
    if(speaking&&hand.position.y<thigh.y+.16){
      const leg=vec().subVectors(rig[`knee${k}`].position,thigh)
      const length2=Math.max(.001,leg.lengthSq())
      const cuff=vec().subVectors(hand.position,thigh)
      const pad=vec(0,-.098,0).applyQuaternion(hand.quaternion).add(cuff)
      cuff.addScaledVector(leg,-clamp(cuff.dot(leg)/length2))
      pad.addScaledVector(leg,-clamp(pad.dot(leg)/length2))
      // Combined radii in metres on the unscaled campus skin.
      const gap=Math.max(.138-cuff.length(),.154-pad.length())
      if(gap>0){
        const turn=Math.min(.14,gap/size.arm)*ramp(0,.16,a+b+h)
        upper.quaternion.premultiply(rot().setFromAxisAngle(curlAxis,side*turn))
        at(lower,upper,0,-size.arm*upper.scale.y,0)
        at(hand,lower,0,-size.sleeve*lower.scale.y,0)
      }
    }
    joint(rig[`shoulder${k}`],thorax,upper)
    joint(rig[`elbow${k}`],upper,lower)
    const wrist=rig[`wrist${k}`],contact=weight<1?rot().copy(wrist.quaternion):undefined
    joint(wrist,lower,hand)
    if(contact)wrist.quaternion.slerp(contact,1-weight)
    at(fingers,hand,0,-.081,0)
    fingers.quaternion.multiplyQuaternions(hand.quaternion,base.slerp(rot().setFromAxisAngle(curlAxis,-side*curl*.951),h))
    at(tips,fingers,0,-.033,0)
    tips.quaternion.multiplyQuaternions(fingers.quaternion,tip.slerp(rot().setFromAxisAngle(curlAxis,-side*curl*1.176),h))
  }

  // Move the pivots as a chain even when only the eyes or chest lead.
  // Idle arms follow their socket without inheriting all the chest twist.
  function trunk(yaw:number,lean:number,tilt:number,look:number,nod:number,roll:number,turn:number){
    if(!weight)return
    yaw*=weight;lean*=weight;tilt*=weight;turn*=weight
    const old=rot().copy(thorax.quaternion).invert(),root=vec().copy(thorax.position)
    spine.quaternion.premultiply(rotation(yaw*.58,lean*.65,tilt*.55))
    thorax.quaternion.premultiply(rotation(yaw,lean,tilt))
    head.quaternion.slerp(rotation(look,nod,roll),turn)
    neck.quaternion.slerpQuaternions(thorax.quaternion,head.quaternion,.46)
    at(thorax,spine,0,size.thorax,0)
    at(neck,thorax,0,size.neck-size.thorax,.001)
    at(head,neck,0,size.head-size.neck,-.013)
    const delta=rot().copy(thorax.quaternion).multiply(old)
    for(const side of sides){
      const shoulder=rig[`arm${side}`].position
      const shift=vec().copy(shoulder).sub(root).applyQuaternion(delta).add(thorax.position).sub(shoulder)
      for(const link of ['shoulder','arm','sleeve','elbow','hand','wrist','fingers','tips'] as const)
        rig[`${link}${side}`].position.add(shift)
    }
  }
  const take=(clip:MotionClip,t:number)=>sampleClip(clip,t,false,sample)
  const measured=(name:Joint)=>vec().copy(down).applyQuaternion(rot().fromArray(sample.q[name]))
  // Use the slow arc of the recorded forearm. Tiny rotations of the
  // source wrist amplify into large fingertip jumps after retargeting.
  function wave(t:number,gain=1){
    const a=gain*hold(.19,.82,2.13,2.99,t),b=gain*hold(.23,.84,2.14,2.94,t)
    const h=gain*hold(.31,.86,2.09,2.86,t),attention=gain*hold(.01,.52,2.4,3.14,t)
    if(a+b+attention===0)return
    take(welcome,.32+1.06*t)
    const source=measured('sleeveR')
    const beat=hold(.63,.93,1.87,2.25,t)
    const sweep=Math.sin((t-.774)*8.8)
    const elbow=.69+.055*a+.037*beat*Math.sin(5.3*t)
    const side=.08+beat*(.19*sweep+.34*(source.x+.25))
    const nod=-.096*accent(t,.61,.14)+.019*accent(t,.86,.21)-.04*accent(t,2.27,.17)
    if(speech==='full')trunk(.115*a,-.046*a,.032*a,.021*beat,nod,-.055*a,attention)
    const u=vec(elbow,-.53+.084*beat,-.42).lerp(measured('armR'),.085)
    const l=vec(side,.968,-.294+.068*beat).lerp(source,.105)
    const hand=vec(.048+beat*.335*Math.sin((t-.831)*8.8),1,-.083)
    arm('R',u,l,hand,vec(-.14+.087*sweep,.015,-1),a,b,h,.022,-.09,.028)
    rig.fingersR.userData.wave=h*weight
    expression.set(attention*.5,-.03*attention,.035*attention,0)
  }

  function guide(t:number,heading:number){
    const k=heading>0?'L':'R',s=sign(k)
    const dir=-s*clamp(Math.abs(heading),.08,2.24)
    const chest=hold(.19,.89,2.06,3.28,t),look=hold(.032,.68,1.68,2.45,t)
    const a=hold(.34,1.08,2.28,3.32,t),b=hold(.426,1.13,2.18,3.20,t)
    const h=hold(.52,1.08,2.08,3.14,t)
    if(!a&&!look&&!chest)return
    take(indicate,.53+t*.46)
    const lift=measured('armL').y
    const sight=clamp(dir*.92,-1.56,1.56)*look
    const nod=-.063*accent(t,2.48,.146)
    trunk(dir*.34*chest,-.034*chest,-s*.043*chest,sight,.035*look+nod,-s*.028*look,hold(.015,.41,2.83,3.49,t))
    // Hold the target while the head returns to the listener.
    const settle=accent(t,1.29,.25)
    const tilt=.014+.029*settle+.013*lift
    const u=forward(dir-s*.11,-.315+.036*lift)
    const l=forward(dir+s*.104,.236+.035*settle)
    const d=forward(dir,tilt)
    const palm=vec(-s*Math.cos(dir)*.53,-.85,s*Math.sin(dir)*.53)
    arm(k,u,l,d,palm,a,b,h,.018,dir*.94,.06)
    rig[`fingers${k}`].userData.point=h*weight
    expression.set(.18*chest,-Math.sign(dir)*.79*(hold(.003,.192,1.59,2.07,t)-.75*look),.055*look,0)
  }

  function speak(t:number){
    const first=hold(.22,.937,1.24,2.18,t),next=hold(1.65,2.42,2.77,3.59,t)
    const reply=hold(2.26,2.84,3.15,4.13,t)
    const w=hold(.03,.53,3.84,4.43,t)
    take(chat,.055+Math.min(2.175,t*.72))
    const sampleArm=measured('armR'),fore=measured('sleeveR')
    const nod=-.092*accent(t,.48,.15)+.024*accent(t,.72,.18)-.061*accent(t,1.81,.17)-.105*accent(t,3.46,.153)
    if(speech==='full')trunk(.114*first-.12*next,-.064*first-.021*next,.021*(next-first),
      .055*first-.113*next+.025*reply,nod,-.034*first+.06*next,w*.87)
    const beat=accent(t,1.04,.23)-.48*accent(t,1.33,.13)+.55*accent(t,1.58,.23)
    const answer=accent(t,2.62,.26)-.22*accent(t,2.99,.18)
    const a=first+.67*reply,b=hold(.28,.98,1.41,2.28,t)+.74*hold(2.27,2.924,3.25,4.17,t)
    const h=hold(.39,1.05,1.47,2.32,t)+.68*hold(2.39,2.91,3.17,4.08,t)
    const u=vec(.223+.092*beat,-1,-.306-.155*beat).lerp(sampleArm,.14)
    const l=vec(-.35+.259*beat,.195+.173*beat,-1).lerp(fore,.215)
    arm('R',u,l,vec(-.332+.31*beat,.075+.25*beat,-1),vec(-.62,.82-.33*reply,.105),
      a,b,h,.005,-.054,.126-.045*beat)
    const left=hold(1.729,2.542,2.98,3.674,t)
    arm('L',vec(-.248,-1,-.225-.1*answer),vec(.372-.194*answer,.145+.118*answer,-1),
      vec(.41-.214*answer,.076+.12*answer,-1),vec(.81,.47+.32*answer,.135),
      next,left,hold(1.756,2.57,2.97,3.691,t),.004,.061,.17-.062*answer)
    expression.set(.18*w+.13*reply,-.104*first+.19*next,.033*w-.13*accent(t,1.91,.16),w*articulation(t))
  }

  // Hands in contact with an object yield progressively less to the
  // talking take. Keep its mouth motion on the original speech clock.
  return (event?:Gesture,age=0,heading=1.018,fromWave?:number,gain=1)=>{
    vi=0;qi=0;weight=gain;speaking=event==='speak'
    rig.fingersL.userData.point=rig.fingersR.userData.point=rig.fingersR.userData.wave=0
    head.userData.expression=expression.set(0,0,0,0)
    if(event==='guide'&&fromWave!==undefined&&age>=0&&age<1.02)
      wave(fromWave+age*.31,1-ramp(0,1.02,age))
    if(!event||!(age>0&&age<gestureLength[event]))return
    if(event==='guide')guide(age,Number.isFinite(heading)?heading:1.018)
    else if(event==='speak')speak(age)
    else wave(age)
  }
}

/** Keep the invitation alive while its host answers an early acceptance.
 * A turn moves the ray towards centre, but does not swap the pointing hand
 * in mid-air. Camera scrubs and independently pooled actors share no state. */
export function liveGestures(rig:BodyRig){
  const pose=socialGestures(rig)
  let previous:Gesture|undefined,last=0,side=1,fromWave:number|undefined
  return (cue:Gesture|undefined,seconds:number,heading=1.018,reset=false,gain=1)=>{
    if(reset||cue!==previous||seconds<last){
      fromWave=!reset&&previous==='invite'&&cue==='guide'&&last<gestureLength.invite?last:undefined
      side=heading<0?-1:1
    }
    // The host starts walking at 80 ticks. The arm leads the walk, then
    // falls as the hips catch up with the indicated direction.
    if(cue==='guide')pose(cue,seconds*1.92,side*Math.max(.08,side*heading),fromWave,gain)
    else pose(cue,seconds,undefined,undefined,gain)
    previous=cue;last=seconds
  }
}
