// SPDX-License-Identifier: GPL-3.0-only
// Plant a hand on a real support in vehicle space while crossing the sill.
// Pose the flat Wushan rig after foot placement and before the belt reach.
import {MathUtils,Quaternion,Vector3} from 'three';
const ease=MathUtils.smoothstep;
const vec=(...p)=>new Vector3(...p);
const down=vec(0,-1,0),across=vec(1,0,0),up=vec(0,1,0);
const handBones=/^(wrist|hand|fingers|tips|pull|hook|thumb|thumbBase|thumbPad|middle|middleTip|little|littleTip|indexPad)[LR]$/;
const handCache=new WeakMap(),upperCache=new WeakMap();

function palmBones(palm,side){
  if(!handCache.has(palm)){
    handCache.set(palm,palm.parent.children.filter(b=>b.isBone&&b.name.endsWith(side)&&handBones.test(b.name)));
  }
  return handCache.get(palm);
}

function bendAbove(bones,pivot,q){
  for(const bone of bones){
    bone.position.sub(pivot).applyQuaternion(q).add(pivot);
    bone.quaternion.premultiply(q);
  }
}

function stepPose(rig,front,out,t,side){
  // Hinge at the waist as the lead foot loads, then relax before sitting.
  if(!upperCache.has(rig)){
    upperCache.set(rig,rig.hip.parent.children.filter(b=>b.isBone&&!/^(hip|thigh|knee|shin|foot)/.test(b.name)));
  }
  const lean=ease(t,0,.15)*(1-ease(t,.137,.262));
  bendAbove(upperCache.get(rig),rig.spine.position.clone(),new Quaternion()
    .setFromAxisAngle(across,-lean*(front?.034:out?.008:.12)));
  // Keep the free hand close to the waist rather than lifting both arms
  // to face level. The bracing hand follows once it releases its support.
  for(const k of ['L','R']){
    const begin=out?.353:.31;
    const strength=ease(t,begin,.495)*(1-ease(t,.626,.757));
    const lower=rig['sleeve'+k],palm=rig['hand'+k],sign=k==='L'?-1:1;
    const tuck=ease(t,k===side?.36:.05,k===side?.515:.224)*(1-ease(t,.385,.47));
    if(tuck){
      const q=new Quaternion().setFromAxisAngle(across,-.52*tuck)
        .premultiply(new Quaternion().setFromAxisAngle(up,sign*.45*tuck));
      lower.quaternion.premultiply(q);
      rig['elbow'+k].quaternion.slerpQuaternions(rig['arm'+k].quaternion,lower.quaternion,.5);
      bendAbove(palmBones(palm,k),lower.position,q);
    }
    if(!strength)continue;
    const arm=rig['arm'+k],elbow=lower.position;
    const a=arm.position;
    const point=vec(sign*.04,-.266,-.018).normalize().multiplyScalar(a.distanceTo(elbow)).add(a);
    const next=elbow.clone().lerp(point,strength).sub(a).setLength(a.distanceTo(elbow)).add(a);
    const delta=next.clone().sub(elbow);
    aim(arm,a,next);
    elbow.copy(next);rig['elbow'+k].position.copy(next);
    const group=palmBones(palm,k);
    for(const b of group)b.position.add(delta);
    const towards=vec(-sign*.079,k===side?.114:.082,-.215).normalize();
    const fold=new Quaternion().setFromUnitVectors(palm.position.clone().sub(elbow).normalize(),towards);
    fold.slerp(new Quaternion(),1-strength);
    lower.quaternion.premultiply(fold);
    rig['elbow'+k].quaternion.slerpQuaternions(arm.quaternion,lower.quaternion,.5);
    bendAbove(group,elbow,fold);
  }
}

function aim(bone,from,to){
  const turn=new Quaternion().setFromUnitVectors(down.clone().applyQuaternion(bone.quaternion),
    vec().subVectors(to,from).normalize());
  bone.quaternion.premultiply(turn);
  return turn;
}

export function brace({root,rig},seat,t,out){
  if(t<=0||t>=.77||seat.userData.rear_facing)return;
  const row=seat.userData.row,front=row===1,pillar=row<=2;
  // Watch the step before leaning in. When alighting, look out towards
  // the pavement before turning the hips, then watch the outside foot.
  const duck=ease(t,0,.109)*(1-ease(t,.29,.52));
  const turn=ease(t,.2,.4)*(1-ease(t,.44,.72));
  const look=new Quaternion().setFromAxisAngle(up,-turn*(out?.33:.24))
    .multiply(new Quaternion().setFromAxisAngle(across,-duck*(out?.36:.25)));
  const neckTurn=new Quaternion().slerp(look,.5);
  rig.head.position.sub(rig.neck.position).applyQuaternion(neckTurn).add(rig.neck.position);
  rig.neck.quaternion.premultiply(neckTurn);
  rig.head.quaternion.premultiply(look);

  const sign=(front?-1:1)*(out?-1:1),side=sign<0?'L':'R';
  stepPose(rig,front,out,t,side);
  const enter=out?(pillar?.22:.295):front?.145:pillar?.134:.163;
  const release=front?.205:out?.291:.246;
  const second=front?0:ease(t,.412,.531)*(1-ease(t,.615,.754));
  const weight=Math.max(second,ease(t,out&&!pillar?.104:0,enter)*(1-ease(t,release,front?.36:out?.425:.414)));
  if(weight<=0)return;
  // Left/right swap when stepping back down facing the platform.
  const joint=name=>rig[name+side];
  const arm=joint('arm'),lower=joint('sleeve'),palm=joint('hand');
  const a=arm.position,b=lower.position,c=palm.position;
  const upper=a.distanceTo(b),forearm=b.distanceTo(c);
  const local=root.quaternion.clone().invert();
  // Front two openings share a ladder pillar. Further back the passenger
  // braces a palm on the padded top seam of the preceding bench.
  const wrist=pillar?vec(out?-.875:-.836,front?1.199:1.233,front?1.675:out?1.286:1.31):
    vec(-.685,1.31,seat.position.z+(row===5?.467:.525));
  if(second){
    // Walk the palm along the seam while taking the short lateral steps.
    const shoulder=a.clone().multiply(root.scale).applyQuaternion(root.quaternion).add(root.position);
    wrist.set(MathUtils.clamp(shoulder.x,-.53,.53),1.296,seat.position.z+(row===5?.45:.512));
  }
  const dest=wrist.sub(root.position).applyQuaternion(local).divide(root.scale);
  const rise=weight*(1-weight);
  dest.lerpVectors(c,dest,weight);
  dest.y+=rise*(second?.19:pillar?.26:out?.30:.52);
    // Pass above the free wrist as weight leaves the support.
  if(!front){
    dest.y+=.128*ease(t,.214,.303)*(1-ease(t,.30,.432));
    dest.z-=(pillar?-.047:.038)*ease(t,.203,.305)*(1-ease(t,.308,.444));
  }
  const drift=vec(row===5?-.39:row===4?-.43:-.18,0,-.17).applyQuaternion(local);
  if(!pillar&&!second)dest.addScaledVector(drift,rise);
  // Keep the palm outside the chest while returning to a relaxed stance.
  if(!pillar&&t>.19){
    const lift=ease(t,.235,.284)*(1-ease(t,.385,.443));
    const clearance=.222*Math.sqrt(Math.max(0,1-((dest.x-rig.thorax.position.x)/.235)**2));
    dest.z+=Math.min(0,rig.thorax.position.z-clearance-dest.z)*lift;
  }
  const axis=dest.clone().sub(a);
  const d=MathUtils.clamp(axis.length(),.073,upper+forearm-.002);
  axis.normalize();
  dest.copy(a).addScaledVector(axis,d);
  const along=(upper*upper-forearm*forearm+d*d)/(2*d);
  // Transport the elbow bend with the original shoulder-to-wrist axis.
  // Projecting the old elbow onto the new axis can reverse the joint as
  // the hand passes the shoulder. Keep a component of the original bend.
  const rest=c.clone().sub(a).normalize();
  const pole=b.clone().sub(a).projectOnPlane(rest).normalize()
    .applyQuaternion(new Quaternion().setFromUnitVectors(rest,axis));
  const guide=vec(-.88,-.35,front?.12:-.44).applyQuaternion(local);
  pole.lerp(guide.projectOnPlane(axis).normalize(),.32*weight).normalize();
  const hinge=a.clone().addScaledVector(axis,along)
    .addScaledVector(pole,Math.sqrt(Math.max(0,upper*upper-along*along)));
  const twist=aim(arm,a,hinge);
  joint('shoulder').quaternion.premultiply(twist.slerp(new Quaternion(),.45));
  aim(lower,hinge,dest);
  b.copy(hinge);
  joint('elbow').position.copy(hinge);
  joint('elbow').quaternion.slerpQuaternions(arm.quaternion,lower.quaternion,.5);

  const original=c.clone();
  const fingers=(second?vec(0,-.092,1):vec(.91,pillar?-.1:-.21,pillar?(front?-.45:.45):.26))
    .normalize().applyQuaternion(local);
  const curl=new Quaternion().setFromUnitVectors(down.clone().applyQuaternion(palm.quaternion),fingers);
  curl.slerp(new Quaternion(),1-weight);
  for(const j of palmBones(palm,side)){
    j.position.sub(original).applyQuaternion(curl).add(dest);
    j.quaternion.premultiply(curl);
  }
  joint('wrist').quaternion.slerp(lower.quaternion,.42*weight);
}
