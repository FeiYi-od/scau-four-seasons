// SPDX-License-Identifier: MIT
import {Euler,Quaternion,Vector3,type Bone} from 'three'
import {clamp} from '../kernel/math'
import {anatomy as size,type BodyRig} from './avatar/identity'

/** Seconds on the simulation clock, independent of render rate. Head yaw
 * and pitch come from the resident's sight of the actual ball or player. */
export type CourtCue=Readonly<{kind:'idle'|'greet'|'demo'|'watch'|'made'|'retry';age:number}>
type Arc=[pitch:number,across:number,roll:number]
const duration={idle:0,greet:1.52,demo:2.46,watch:Infinity,made:1.29,retry:1.53}
const ramp=(a:number,b:number,t:number)=>{const u=clamp((t-a)/(b-a));return u*u*(3-2*u)}
const pulse=(a:number,b:number,c:number,d:number,t:number)=>ramp(a,b,t)*(1-ramp(c,d,t))
const dip=(kind:CourtCue['kind'],t:number)=>kind==='demo'?.116*pulse(.34,.81,.91,1.235,t):
  kind==='watch'?.026*ramp(0,.29,t):kind==='made'?.022*pulse(.22,.39,.45,.77,t):0

/** The coach uses the player skeleton, including its independent mesh-local
 * wrists. Preserve foot contacts from the turn, load the hips before leg IK,
 * and rebuild each moved arm from its real socket before final finger skinning. */
export function courtPose(rig:BodyRig){
  const aim=new Quaternion(),axis=new Euler(),point=new Vector3(),z=new Vector3(0,0,1)
  const base=new Quaternion(),end=new Quaternion(),hinge=new Quaternion(),target=new Quaternion()
  const {neck,head}=rig
  let kind:CourtCue['kind']='idle',t=0,last:CourtCue['kind']='idle',at=0,fade=1
  function begin(cue:CourtCue,dt:number,reset:boolean){
    if(reset){last='idle';fade=1}
    else if(kind!==cue.kind||cue.age<t){
      if(t>=duration[kind]){last='idle';fade=1}
      else{last=kind;at=t;fade=0}
    }
    kind=cue.kind;t=Math.max(0,cue.age)
    fade=Math.min(1,fade+dt/(last==='demo'?.504:.245))
    const old=fade<1?dip(last,at):0
    return old+(dip(kind,t)-old)*ramp(0,1,fade)
  }

  function join(bone:Bone,from:Bone,to:Bone){
    bone.position.copy(to.position)
    bone.quaternion.slerpQuaternions(from.quaternion,to.quaternion,.5)
    bone.scale.setScalar(1)
  }
  function link(next:Bone,base:Bone,length:number){
    next.position.set(0,-length,0).applyQuaternion(base.quaternion).add(base.position)
  }
  // Pitch is measured up from the basket, roll around the long axis.
  // The elbows travel through the set point as the forearms pass vertical.
  const orient=([pitch,across,roll]:Arc)=>aim.setFromEuler(axis.set(Math.PI*.5+pitch,roll,across,'XZY'))
  function arm(k:'L'|'R',u:number,a:Arc,b:Arc,h:Arc,curl:number,lift=0,reach=0){
    if(!u)return
    const upper=rig[`arm${k}`],lower=rig[`sleeve${k}`],hand=rig[`hand${k}`]
    const fingers=rig[`fingers${k}`],tips=rig[`tips${k}`]
    const fold=k==='R'?-curl:curl
    base.copy(hand.quaternion).invert().multiply(fingers.quaternion)
    end.copy(fingers.quaternion).invert().multiply(tips.quaternion)
    upper.position.addScaledVector(point.set(0,lift,-reach),u)
    // A live shot can interrupt the set point. Blend the wrist against
    // its forearm, never across the two independent world rotations.
    hinge.copy(lower.quaternion).invert().multiply(hand.quaternion)
    upper.scale.y+=(1-upper.scale.y)*u;lower.scale.y+=(1-lower.scale.y)*u
    upper.quaternion.slerp(orient(a),u)
    lower.quaternion.slerp(orient(b),u)
    target.copy(aim).invert()
    target.multiply(orient(h))
    hand.quaternion.multiplyQuaternions(lower.quaternion,hinge.slerp(target,u))
    link(lower,upper,size.arm*upper.scale.y)
    link(hand,lower,size.sleeve*lower.scale.y)
    join(rig[`shoulder${k}`],rig.thorax,upper)
    join(rig[`elbow${k}`],upper,lower)
    // The lower cuff binds along the forearm. Only axial roll belongs
    // here: bending it halfway towards the palm dislocates the last 7 cm.
    const wrist=rig[`wrist${k}`]
    wrist.position.copy(hand.position);wrist.scale.copy(lower.scale)
    aim.copy(lower.quaternion).invert().multiply(hand.quaternion)
    wrist.quaternion.multiplyQuaternions(lower.quaternion,aim.set(0,aim.y,0,aim.w).normalize())
    link(fingers,hand,.081)
    fingers.quaternion.multiplyQuaternions(hand.quaternion,base.slerp(aim.setFromAxisAngle(z,.95*fold),u))
    link(tips,fingers,.033)
    tips.quaternion.multiplyQuaternions(fingers.quaternion,end.slerp(aim.setFromAxisAngle(z,1.17*fold),u))
  }
  function nod(pitch:number,tilt:number,smile:number){
    head.quaternion.multiply(aim.setFromEuler(axis.set(pitch,0,tilt,'XYZ')))
    neck.quaternion.slerpQuaternions(rig.thorax.quaternion,head.quaternion,.414)
    head.position.set(0,size.head-size.neck,-.013).applyQuaternion(neck.quaternion).add(neck.position)
    head.userData.expression.x+=smile
  }
  function demonstrate(t:number,gain:number){
    const raise=ramp(0,.78,gain)*pulse(.19,.64,2.04,2.46,t)
    if(!raise)return
    // Hands gather at the chest. The right elbow comes under the ball
    // as the knees finish bending. The leg drive precedes elbow extension.
    const residual=ramp(.15,1,gain)
    const set=residual*pulse(.62,.99,1.77,2.19,t)
    const push=residual*pulse(.999,1.265,1.81,2.16,t)
    const snap=residual*pulse(1.165,1.358,1.83,2.095,t)
    const reach=.025+.032*set+.027*push
    arm('R',raise,
      [-1.14+1.055*set+1.02*push,.16-.26*set+.018*push,.041+.116*set],
      [.35+1.33*set-.61*push,-.438+.265*set+.062*push,.09+.779*set],
      [.93+1.194*set-.39*push-1.918*snap,-.303+.185*set,.52+1.055*set],
      .16-.136*set+.115*snap,.021*set+.038*push,reach)
    // The guide hand separates before the snap and folds to the chest
    // while the shooting hand keeps its relaxed, downward follow-through.
    const guide=pulse(.59,.982,1.334,1.791,t),open=pulse(1.04,1.285,1.415,1.83,t)
    arm('L',gain*pulse(.238,.643,1.537,2.164,t),
      [-1.14+.866*guide+.319*open,-.18-.209*guide-.068*open,-.094],
      [.35+1.038*guide-.253*open,.438+.269*guide-.367*open,-.142],
      [.857+.574*guide-.411*open,.295-.147*guide,-.168-.142*open],
      .16-.092*guide,.025*guide,.022+.036*guide)
  }
  function play(k:CourtCue['kind'],s:number,gain:number){
    if(!gain||k==='idle')return
    if(k==='demo')return demonstrate(s,gain)
    if(k==='watch'){
      const u=gain*ramp(0,.3,s)
      arm('R',.65*u,[-1.27,.17,0],[-.42,-.32,.05],[-.46,-.27,.14],.26)
      arm('L',.58*u,[-1.33,-.14,0],[-.49,.31,-.07],[-.48,.32,-.09],.29)
    }else if(k==='greet'){
      const u=gain*pulse(.055,.52,.956,1.513,s)
      const beat=pulse(.33,.609,.65,.94,s)-.48*pulse(.64,.822,.86,1.18,s)
      arm('R',u,[-.592,.718,.075],[1.195,.012+.147*beat,.784],[1.557,.038+.372*beat,1.421],.037,.023,.025)
      rig.fingersR.userData.wave=u
      nod(-.119*gain*pulse(.14,.334,.37,.601,s),-.034*u,.37*u)
    }else if(k==='made'){
      const u=gain*pulse(.057,.367,.769,1.283,s)
      const yes=pulse(.302,.466,.56,.921,s)
      arm('R',u,[-.619-.451*yes,.367,.063],[1.113+.241*yes,-.334,.031],[1.091+.174*yes,-.394,-.078],1.026,.014-.023*yes,.037-.042*yes)
      nod(-.176*gain*pulse(.211,.422,.439,.735,s),.035*u,.62*u)
    }else{
      const u=gain*pulse(.107,.556,.899,1.523,s)
      const again=pulse(.438,.749,.773,1.156,s)
      arm('R',u,[-1.118+.289*again,.189,.014],[.15+.209*again,-.256,-.681],
        [.091+.456*again,-.215,-1.231],.142+.082*again,.014,.032)
      nod(-.118*gain*pulse(.596,.807,.847,1.155,s),-.065*u,.24*u)
    }
  }
  function finish(){
    // A shot can interrupt a demonstration. Ease the previous shape off
    // without slowing the world clock or moving a live ball.
    const u=ramp(0,1,fade)
    if(u<1)play(last,at,last==='demo'?1-fade:1-u)
    play(kind,t,last==='demo'?ramp(.34,1,fade):u)
  }
  return {begin,finish}
}
