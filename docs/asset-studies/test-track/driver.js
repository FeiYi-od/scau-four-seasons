// SPDX-License-Identifier: GPL-3.0-only
// Use the upstream campus avatar and its cabin solver. The source student
// mesh is Mint's CC0 base asset documented in engine/docs/avatar.md.
import {Matrix4,Quaternion,Vector3} from 'three';
import {createAvatar} from 'wushan-avatar';

function ease(t,a,b){
  const u=Math.max(0,Math.min(1,(t-a)/(b-a)));
  return u*u*(3-2*u);
}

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

// Fit the controller's generic bus climb to this particular 345 mm sill.
// Offsets are in vehicle space, relative to the driver's cushion centre.
// The left shoe takes the tread while the right hand braces the post.
// Swing the right shoe above the wheel housing, pass behind the steering
// rim and let the engine take back the pedals as the driver sits down.
function fitStep({root,rig}){
  const skin=rig.hip.parent;
  const v=(x=0,y=0,z=0)=>new Vector3(x,y,z);
  const up=v(0,1,0),down=v(0,-1,0),across=v(),at=v(),reach=v(),pole=v();
  const mid=v(),axis=v(),target=v(),base=v(),shift=v(),dir=v(),was=v();
  const orient=new Quaternion(),inv=new Quaternion(),bend=new Quaternion();
  const body=skin.children.filter(b=>b.isBone);
  const upper=body.filter(b=>!/^(hip|thigh|shin|knee|foot)/.test(b.name));
  const limbs=['L','R'].map(k=>({
    leg:[rig['thigh'+k],rig['knee'+k],rig['shin'+k],rig['foot'+k]],
    arm:[rig['arm'+k],rig['elbow'+k],rig['sleeve'+k],rig['hand'+k]],
    wrist:rig['wrist'+k],
    digits:body.filter(b=>b.name.endsWith(k)&&!/^(wrist|arm|shoulder|elbow|sleeve|thigh|knee|foot|shin)/.test(b.name))
  }));
  const local=(x,y,z)=>at.set(x,y,z).applyQuaternion(inv);
  function move(bone,a,b){
    dir.subVectors(b,a).normalize();
    across.copy(down).applyQuaternion(bone.quaternion);
    bone.quaternion.premultiply(orient.setFromUnitVectors(across,dir));
  }
  function lean(x,z,angle){
    bend.setFromAxisAngle(across.set(x,0,z),angle);
    for(const bone of upper){
      bone.position.sub(base).applyQuaternion(bend).add(base);
      bone.quaternion.premultiply(bend);
    }
  }
  function fit(t,[a,hinge,b,end],goal,guide,w,arm){
    if(w<=0)return;
    const start=a.position;
    const l=a.position.distanceTo(b.position),r=b.position.distanceTo(end.position);
    target.copy(end.position).lerp(goal,w);
    axis.subVectors(target,start);
    const d=Math.max(.0001,Math.min(l+r-.0001,axis.length()));
    axis.normalize();
    target.copy(start).addScaledVector(axis,d);
    const along=(l*l-r*r+d*d)/(2*d);
    pole.subVectors(b.position,start).projectOnPlane(axis).normalize();
    pole.lerp(guide.projectOnPlane(axis).normalize(),w).normalize();
    mid.copy(start).addScaledVector(axis,along).addScaledVector(pole,Math.sqrt(Math.max(0,l*l-along*along)));
    // Guide the elbow around the back of the door frame during release.
    if(a===rig.armR){
      const turn=ease(t,.32,.525);
      const elbow=local(.617-.938*turn,1.149+.157*turn,-.171+.197*ease(t,.338,.389)-.224*ease(t,.412,.49));
      mid.lerp(elbow,ease(t,.173,.317)*(1-ease(t,.529,.67)));
    }
    if(!arm){
      // Knees need separate paths in vehicle space. A free two-bone
      // solve would cut straight through the arch when swapping sides.
      const edge=mid.applyQuaternion(root.quaternion);
      if(a===rig.thighR){
        const approach=ease(t,.222,.309),place=ease(t,.297,.613),stow=ease(t,.692,.92);
        edge.x+=(.457-edge.x)*approach-.688*place+.10*Math.sin(Math.PI*ease(t,.288,.464))-.093*ease(t,.452,.576)*(1-ease(t,.684,.828));
        edge.z+=(.412-edge.z)*approach-.414*ease(t,.389,.494)+.346*ease(t,.541,.646);
        edge.y+=(.532-edge.y)*approach+.627*ease(t,.28,.461)-.304*ease(t,.512,.661);
        edge.applyQuaternion(inv).lerp(b.position,stow);
        target.lerp(goal,ease(t,.28,.427)*(1-ease(t,.674,.769)));
      }else{
        const step=ease(t,.156,.271),settle=ease(t,.669,.874);
        edge.x+=(.371-.059*ease(t,.746,.931)-edge.x)*step;
        edge.z+=(.531-.027*settle-edge.z)*step-.057*Math.sin(Math.PI*ease(t,.155,.281));
        edge.y+=(.893-.034*settle-edge.y)*step-.053*Math.sin(Math.PI*ease(t,.566,.832));
        edge.applyQuaternion(inv);
        target.lerp(goal,step);
      }
    }
    move(a,start,mid);move(b,mid,target);
    hinge.position.copy(mid);b.position.copy(mid);
    hinge.quaternion.slerpQuaternions(a.quaternion,b.quaternion,.5);
    if(arm){
      // Carry the fingers with the sleeve so a lifted arm does not
      // leave a bent-back wrist when it reaches the side post.
      dir.subVectors(target,mid).normalize();
      if(a===rig.armL){
        const open=ease(t,.327,.471)*(1-ease(t,.717,.864));
        dir.lerp(local(-.16,-.64,.69).normalize(),open).normalize();
      }
      across.copy(down).applyQuaternion(end.quaternion);
      orient.setFromUnitVectors(across,dir).slerp(bend.identity(),1-.82*w);
      was.copy(end.position);
      for(const digit of arm.digits){
        digit.position.sub(was).applyQuaternion(orient).add(target);
        digit.quaternion.premultiply(orient);
      }
      arm.wrist.position.copy(target);
      arm.wrist.quaternion.slerpQuaternions(b.quaternion,end.quaternion,.48);
    }else end.position.copy(target);
  }
  return t=>{
    inv.copy(root.quaternion).invert();
    const transit=ease(t,.01,.20)*(1-ease(t,.814,.951));
    const cross=ease(t,.32,.59)*(1-ease(t,.625,.93));
    const walk=ease(t,.14,.446),turn=ease(t,.36,.807);
    // Transfer weight onto the sill, duck under the header, then shift
    // inboard of the armrest before lowering onto the fixed seat anchor.
    const x=.79-.245*walk-.545*turn-.059*ease(t,.47,.69)*(1-ease(t,.715,.865));
    const y=.90-.045*walk+.370*ease(t,.258,.58)-.291*ease(t,.598,.85);
    const z=.392-.092*walk-.162*ease(t,.372,.571)-.15*ease(t,.562,.682)+.012*ease(t,.71,.815);
    base.copy(local(x,y,z)).lerp(rig.hip.position,ease(t,.84,.992));
    shift.subVectors(base,rig.hip.position);
    for(const b of body)b.position.add(shift);
    lean(1,0,-.408*cross);
    lean(0,1,-.187*ease(t,.33,.565)*(1-ease(t,.627,.792)));
    const [left,right]=limbs;
    // Keep the heel stationary until the other foot has met the tread.
    const l=ease(t,.064,.278),lup=ease(t,.033,.207);
    const r=ease(t,.326,.523),rup=ease(t,.26,.412),rrest=ease(t,.75,.923);
    const placed=ease(t,.37,.648);
    reach.copy(local(.79-.438*l-.049*placed,.105+.354*lup+.083*Math.sin(Math.PI*l)+.028*Math.sin(Math.PI*placed),.46+.071*l-.008*placed));
    fit(t,left.leg,reach,local(-.055+.533*turn,.106,.182+.487*turn),1);
    const plant=ease(t,.487,.626);
    reach.copy(local(.79-.062*ease(t,.218,.308)-.464*r-.469*plant,.105+.764*rup-.4*ease(t,.552,.662),.219+.128*ease(t,.294,.463)-.098*Math.sin(Math.PI*ease(t,.493,.579))));
    fit(t,right.leg,reach,local(-.86+.64*turn,.2,.251+.4*turn),1-rrest);
    left.leg[3].quaternion.setFromAxisAngle(up,Math.PI*.5+.021*l+.011*placed-root.rotation.y);
    right.leg[3].quaternion.slerp(bend.setFromAxisAngle(up,Math.PI*.5+.009*r+1.456*ease(t,.556,.685)-root.rotation.y),1-rrest);
    // The right fingers stay on the front face of the driver's pillar
    // while the left arm reaches toward the wheel. Hand both palms back
    // to the existing wheel solver after the body settles on the bench.
    const edge=ease(t,.025,.268),letGo=ease(t,.856,.957);
    const brace=ease(t,.17,.441);
    const steady=ease(t,.525,.742);
    reach.copy(local(.755-.204*edge-.298*brace,.86+.313*edge-.007*brace-.027*steady+.065*Math.sin(Math.PI*ease(t,.361,.752)),
      .53-.146*edge+.079*Math.sin(Math.PI*brace)+.123*Math.sin(Math.PI*ease(t,.053,.318))-.028*steady+.045*Math.sin(Math.PI*ease(t,.372,.68))));
    fit(t,left.arm,reach,local(.27+.62*turn,-1,.39-.41*turn),transit*(1-letGo),left);
    const release=ease(t,.333,.53),free=ease(t,.497,.73);
    const grip=(.0205+.0095*ease(t,.22,.305))*ease(t,.155,.237)*(1-ease(t,.34,.388));
    reach.copy(local(.755-.393*edge-.616*release,.86+.509*edge-.186*free,
      .087-.068*edge-.159*ease(t,.406,.49)+.479*free-grip));
    fit(t,right.arm,reach,local(.41-1.22*ease(t,.369,.548),-1,-.284+.58*free),ease(t,.01,.20)*(1-ease(t,.821,.98)),right);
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
  const centre=local(wheel.position,new Vector3());
  const rim={normal:normal.clone(),centre:centre.clone(),radius,tube:.017,turn:0};
  const cabin={steps:[],rim};
  const sole=new Vector3(),offset=new Vector3(0,-.035,.085);
  const acceleratorRest=local(pedal,new Vector3()).add(offset);
  const brakeRest=local(brake,new Vector3()).add(offset);
  let nearView=false;
  const ride={
    seat:[0,seat.y,0],cabin,leftGrip:[],rightGrip:[],
    leftRest:[-.19,.351,-.58],
    // The accelerator pivot is under the ball of the foot, not the heel.
    rightRest:acceleratorRest.toArray()
  };
  const frame={action:'ride',dt:0,time:0,speed:0,strafe:0,grounded:true,vertical:0,
    charge:0,release:0,steer:0,pitch:0,contact:1,still:0,carry:null,held:null,ride};
  const hand=new Vector3(),mic=new Vector3();
  const lifted=radio.userData.raised_gltf[1],stowed=radio.position.y;
  const holdRadio=radioReach(avatar),stepIn=fitStep(avatar);
  // Approach from the driver's left, mirrored from the passenger opening.
  // All cabin targets are relative to the original seat's floor projection.
  const entrance=node('Entry.01').position;
  const side=-1;
  const landing=new Vector3(entrance.x+.3,0,seat.z-entrance.z+.25);
  const sill=new Vector3(-.311,.345,seat.z-entrance.z+.045);
  const upright=new Vector3(-.32,1.39,.084);
  const door={seat:new Vector3(0,seat.y,0),rotation:new Quaternion(),rear:new Vector3()};
  const step=[],transfer={via:[],dock:[0,0,0],stage:0};
  const up=new Vector3(0,1,0),temporary=new Vector3(),right=new Vector3();
  const toActor=(p,out)=>temporary.copy(p).applyQuaternion(door.rotation).toArray(out);
  let load=0;
  function updateDriver(dt,visible,talking,firstPerson,brakeMix,boarding=1,speed=0,acceleration=0,time=0){
    root.visible=visible;
    // Belt and handset poses run after this pass, even with the driver hidden.
    if(nearView!==firstPerson)avatar.firstPerson(nearView=firstPerson);
    // Lift the foot slightly while crossing between the two pedals.
    sole.lerpVectors(acceleratorRest,brakeRest,brakeMix);
    sole.y+=.038*Math.sin(brakeMix*Math.PI);
    sole.toArray(ride.rightRest);
    frame.dt=dt;
    frame.time=time||frame.time+dt;
    const entering=boarding<1;
    frame.side=side;
    frame.speed=speed;
    load+=(Math.min(5,Math.max(-8,acceleration))-load)*(1-Math.exp(-8*dt));
    frame.acceleration=load;
    frame.contact=ease(boarding,.48,.95);
    frame.pitch=-.21*Math.sin(Math.PI*boarding);
    const yaw=Math.PI*.5*(1-ease(boarding,.315,.815));
    root.rotation.y=Math.PI-yaw;
    door.rotation.setFromAxisAngle(up,yaw);
    if(entering){
      toActor(landing,transfer.via);
      toActor(sill,step);
      door.rear.copy(upright).applyQuaternion(door.rotation);
      transfer.stage=boarding;
      frame.transfer=transfer;
      cabin.door=door;
      cabin.steps[0]=step;
      toActor(right.set(-.19,.351,-.58),ride.leftRest);
      toActor(sole,ride.rightRest);
    }else{
      frame.transfer=undefined;
      cabin.door=undefined;
      cabin.steps.length=0;
      right.set(-.19,.351,-.58).toArray(ride.leftRest);
    }
    turnQ.multiplyQuaternions(inverseRest,wheel.quaternion);
    const shaft=2*Math.atan2(turnQ.y,turnQ.w);
    frame.steer=shaft/bus.userData.steering_ratio;
    // Lead the turn with the eyes. Check the left mirror when reversing.
    frame.looking=frame.steer*(.35+.65*Math.min(1,Math.abs(speed)/4))+.52*ease(-speed,.12,1.85);
    // The real shaft may rotate over 300 degrees. Grip the moving material
    // at small angles, then let the rim slide through the fingers at lock.
    // The two spoke ends sit at 3 and 9 o'clock. Start below them to
    // leave enough finger clearance in front of the instrument cluster.
    rim.turn=Math.max(-.7,Math.min(.7,shaft));
    for(const side of [-1,1]){
      hand.set(side*radius,0,0).applyAxisAngle(normal,rim.turn+side*(-.53+.395*Math.abs(rim.turn))).add(centre);
      toActor(hand,side<0?ride.leftGrip:ride.rightGrip);
    }
    rim.normal.copy(normal).applyQuaternion(door.rotation);
    rim.centre.copy(centre).applyQuaternion(door.rotation);
    avatar.update(frame);
    stepIn(boarding);
    const lift=Math.max(0,Math.min(1,(radio.position.y-stowed)/(lifted-stowed)));
    if(talking&&lift>0){
      const reach=Math.min(1,lift*1.55);
      // Grip below the display. The local cable direction is the handset's
      // long axis from the speaker to the jack in the authored GLB.
      mic.set(.6,0,-.8).applyQuaternion(radio.quaternion).multiplyScalar(.028).add(radio.position);
      holdRadio(local(mic,mic),reach*reach*(3-2*reach));
    }
  }
  updateDriver.avatar=avatar;
  updateDriver.ready=avatar.ready;
  updateDriver.inspect=()=>({
    visible:root.visible,nearView,
    hands:[avatar.rig.handL,avatar.rig.handR].map(b=>b.position.toArray()),
    foot:avatar.rig.footR.position.toArray()
  });
  updateDriver.dispose=()=>{root.removeFromParent();avatar.dispose()};
  return updateDriver;
}
