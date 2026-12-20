// SPDX-License-Identifier: GPL-3.0-only
// Use the upstream campus avatar and its cabin solver. The source student
// mesh is Mint's CC0 base asset documented in engine/docs/avatar.md.
import {Matrix4,Quaternion,Vector3} from 'three';
import {createAvatar} from 'wushan-avatar';

// The upstream rig's bones share the skin's local space. Keep its curled
// digits as a single grip while solving the arm to the raised microphone.
function radioReach({rig}){
  const {armR:arm,sleeveR:lower,elbowR:elbow,handR:palm,wristR:wrist,shoulderR:shoulder}=rig;
  const digits=palm.parent.children.filter(b=>b.isBone&&
    /^(hand|fingers|tips|pull|hook|thumb|thumbBase|thumbPad|middle|middleTip|little|littleTip|indexPad)R$/.test(b.name));
  const grip=palm.parent.getObjectByName('thumbBaseR');
  const down=new Vector3(0,-1,0),axis=new Vector3(),pole=new Vector3(),hinge=new Vector3();
  const original=new Vector3(),target=new Vector3(),direction=new Vector3(),across=new Vector3();
  const matrix=new Matrix4(),rotate=new Quaternion(),pose=new Quaternion(),twist=new Quaternion(),prior=new Quaternion();
  function orient(bone,a,b){
    direction.subVectors(b,a).normalize();
    across.copy(down).applyQuaternion(bone.quaternion);
    bone.quaternion.premultiply(rotate.setFromUnitVectors(across,direction));
  }
  return (mic,blend)=>{
    original.copy(palm.position);
    // Knuckles face out. Bring the thumb around the key edge of the case.
    direction.set(.17,-.54,.825).normalize();
    across.set(1,.24,0).projectOnPlane(direction).normalize();
    pole.crossVectors(across,direction);
    pose.setFromRotationMatrix(matrix.makeBasis(across,direction,pole));
    pose.slerp(palm.quaternion,1-blend);
    twist.copy(palm.quaternion).invert().premultiply(pose);
    target.subVectors(original,grip.position).applyQuaternion(twist).add(mic);
    target.lerp(original,1-blend);
    const a=arm.position.distanceTo(lower.position),b=lower.position.distanceTo(original);
    axis.subVectors(target,arm.position);
    const distance=Math.min(axis.length(),a+b-.001);
    axis.normalize();
    target.copy(arm.position).addScaledVector(axis,distance);
    const along=(a*a-b*b+distance*distance)/(2*distance);
    pole.set(.45,-1,.16).projectOnPlane(axis).normalize();
    hinge.copy(arm.position).addScaledVector(axis,along).addScaledVector(pole,Math.sqrt(Math.max(0,a*a-along*along)));
    hinge.lerp(lower.position,1-blend);
    prior.copy(arm.quaternion).invert();
    orient(arm,arm.position,hinge);
    orient(lower,hinge,target);
    shoulder.quaternion.premultiply(prior.premultiply(arm.quaternion).slerp(rotate.identity(),.5));
    elbow.position.copy(hinge);lower.position.copy(hinge);
    elbow.quaternion.slerpQuaternions(arm.quaternion,lower.quaternion,.5);
    wrist.position.copy(target);
    wrist.quaternion.slerpQuaternions(lower.quaternion,pose,.48);
    for(const bone of digits){
      bone.position.sub(original).applyQuaternion(twist).add(target);
      bone.quaternion.premultiply(twist);
    }
  };
}

export function makeDriver(bus,node){
  const bytes=Uint8Array.from(atob(__PLAYER__),c=>c.charCodeAt(0));
  const avatar=createAvatar(bytes.buffer);
  const {root}=avatar;
  const seat=node('Driver').position,wheel=node('SteeringWheel');
  const radio=node('Radio.Handset');
  const pedal=node('Pedal.Accelerator').position,brake=node('Pedal.Brake').position;
  const radius=node('Grip.R').position.length();
  const inverseRest=wheel.quaternion.clone().invert();
  const turnQ=new Quaternion();
  // The engine faces -Z. Its cabin solver stands on the projection of the
  // seat onto the vehicle origin plane, not on top of the cushion.
  root.name='CampusDriver';
  root.position.set(seat.x,0,seat.z);
  root.rotation.y=Math.PI;
  bus.add(root);
  const local=(p,out)=>out.set(seat.x-p.x,p.y,seat.z-p.z);
  const normal=new Vector3(0,1,0).applyQuaternion(wheel.quaternion);
  normal.set(-normal.x,normal.y,-normal.z).normalize();
  const rim={normal,centre:local(wheel.position,new Vector3()),radius,tube:.015,turn:0};
  const cabin={steps:[],rim};
  const sole=new Vector3(),offset=new Vector3(0,-.035,.085);
  const acceleratorRest=local(pedal,new Vector3()).add(offset);
  const brakeRest=local(brake,new Vector3()).add(offset);
  let nearView=false;
  const ride={
    seat:[0,seat.y,0],cabin,leftGrip:[],rightGrip:[],
    leftRest:[-.14,.35,-.375],
    // The accelerator pivot is under the ball of the foot, not the heel.
    rightRest:acceleratorRest.toArray()
  };
  const frame={action:'ride',dt:0,time:0,speed:0,strafe:0,grounded:true,vertical:0,
    charge:0,release:0,steer:0,pitch:0,contact:1,still:0,carry:null,held:null,ride};
  const hand=new Vector3(),mic=new Vector3();
  const lifted=radio.userData.raised_gltf[1],stowed=radio.position.y;
  const holdRadio=radioReach(avatar);
  function updateDriver(dt,visible,talking,firstPerson,brakeMix){
    root.visible=visible;
    if(!visible)return;
    if(nearView!==firstPerson)avatar.firstPerson(nearView=firstPerson);
    // Lift the foot slightly while crossing between the two pedals.
    sole.lerpVectors(acceleratorRest,brakeRest,brakeMix);
    sole.y+=.038*Math.sin(brakeMix*Math.PI);
    sole.toArray(ride.rightRest);
    frame.dt=dt;
    frame.time+=dt;
    turnQ.multiplyQuaternions(inverseRest,wheel.quaternion);
    const shaft=2*Math.atan2(turnQ.y,turnQ.w);
    frame.steer=shaft/bus.userData.steering_ratio;
    // The real shaft may rotate over 300 degrees. Grip the moving material
    // at small angles, then let the rim slide through the fingers at lock.
    rim.turn=Math.max(-.7,Math.min(.7,shaft));
    for(const side of [-1,1]){
      hand.set(side*radius,0,0).applyAxisAngle(normal,rim.turn+side*27*Math.PI/180).add(rim.centre);
      hand.toArray(side<0?ride.leftGrip:ride.rightGrip);
    }
    avatar.update(frame);
    const lift=Math.max(0,Math.min(1,(radio.position.y-stowed)/(lifted-stowed)));
    if(talking&&lift>0){
      const reach=Math.min(1,lift*1.55);
      // Grip below the display. The local cable direction is the handset's
      // long axis from the speaker to the jack in the authored GLB.
      mic.set(.6,0,-.8).applyQuaternion(radio.quaternion).multiplyScalar(.028).add(radio.position);
      holdRadio(local(mic,mic),reach*reach*(3-2*reach));
    }
  }
  updateDriver.ready=avatar.ready;
  updateDriver.inspect=()=>({
    visible:root.visible,nearView,
    hands:[avatar.rig.handL,avatar.rig.handR].map(b=>b.position.toArray()),
    foot:avatar.rig.footR.position.toArray()
  });
  updateDriver.dispose=()=>{root.removeFromParent();avatar.dispose()};
  return updateDriver;
}
