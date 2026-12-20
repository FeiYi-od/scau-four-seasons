// SPDX-License-Identifier: GPL-3.0-only
// GLB v2 two-point restraint. The fixed reel and receiver, and the loose
// hardware on an empty cushion, are the original meshes from restraints.py.
import {BufferAttribute,BufferGeometry,CubicBezierCurve3,MathUtils,Matrix4,Quaternion,Vector3} from 'three';

const v=(...xyz)=>new Vector3(...xyz),ease=MathUtils.smoothstep;
const down=v(0,-1,0),spin=v(0,0,1);
const feed=v(-.175,.026,-.099),socket=v(.167,.096,.026);
const insert=v(.008,-.102,-.144).normalize();
const width=v(insert.z,0,-insert.x).normalize(),top=v().crossVectors(insert,width);
const eye=socket.clone().addScaledVector(insert,-.034).addScaledVector(top,.007);
const samples=36;
// Fold back through the slot and under the moving tongue, in millimetres.
const fold=[[0,0],[3,0],[5,-1],[6,-3],[6,-11],[5,-13],[3,-14],[-8,-14]];

// Reuse one buffer per part throughout the animation. Four corners make
// a 45 x 2.8 mm ribbon. Four more vertices describe the two top stitches.
function ribbon(part,seams){
  const g=part.geometry=new BufferGeometry(),index=[];
  const rows=samples+(seams?1:fold.length);
  const xyz=new BufferAttribute(new Float32Array(rows*12),3);
  g.setAttribute('position',xyz);
  for(let i=0;i<rows-1;i++)for(let j=0;j<4;j+=seams?2:1){
    const a=i*4+j,b=i*4+(j+1)%4;
    if(seams)index.push(a,a+4,b,b,a+4,b+4);
    else index.push(a,b,a+4,b,b+4,a+4);
  }
  g.setIndex(index);
  return {xyz,finish(){
    xyz.needsUpdate=true;g.computeVertexNormals();g.computeBoundingSphere();g.computeBoundingBox();
  }};
}

// Avatar bones share skin-local coordinates in the upstream controller.
// Keep full limb lengths and rotate the shoulder, elbow and wrist helpers
// with their neighbours to distribute bends across the skinned sleeve.
function armIK(avatar,sign,point,load,across,driving,pulling=false){
  const side=sign<0?'L':'R',bone=k=>avatar.rig[k+side];
  const arm=bone('arm'),lower=bone('sleeve'),palm=bone('hand');
  const shoulder=bone('shoulder'),elbow=bone('elbow'),wrist=bone('wrist');
  const length=arm.position.distanceTo(lower.position),reach=lower.position.distanceTo(palm.position);
  const y=v(sign*(-.34+1.21*across),.9-.51*across,-.51+.524*across).normalize();
  const x=v(.72*(1-across),.18*sign,-sign*(.18+.55*across)).projectOnPlane(y).normalize();
  const pose=new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x,y,v().crossVectors(x,y)));
  const contact=v(-sign*(.033+(pulling?.003:.034)*(1-across)),-.095-(pulling?.014*(1-across):0),0);
  const grab=contact.clone().applyQuaternion(pose);
  const target=point.clone().sub(grab);
  // Bring the wrist away from the thighs as the hand opens or withdraws.
  const uncurl=driving?ease(load,0,.101)*(1-ease(load,.28,.61)):0;
  if(driving)load=ease(load,.07,1);
  const reachHand=driving?ease(load,.14,1):load;
  const path=target.lerp(palm.position,1-reachHand);
  const arc=Math.sin(load*Math.PI);
  if(driving){
    path.x+=sign*(.082*arc*arc+.032*uncurl);
    path.y+=.026*uncurl;
    path.z+=.01*uncurl;
  }
  path.z-=(driving?.029:.025)*arc;
  path.y+=(driving?.121:.129)*arc;
  const axis=v().subVectors(path,arm.position);
  const d=MathUtils.clamp(axis.length(),Math.abs(length-reach)+.001,length+reach-.001);
  axis.normalize();
  target.copy(arm.position).addScaledVector(axis,d);
  const forward=(length*length-reach*reach+d*d)/(2*d);
  // Use the elbow circle's intersection with a plane beside the ribs.
  // Choosing the downward arc avoids pitching the forearm through the coat.
  const radius=Math.sqrt(Math.max(0,length*length-forward*forward));
  const centre=arm.position.clone().addScaledVector(axis,forward);
  const lateral=v(sign,0,0).projectOnPlane(axis).normalize();
  const rear=v().crossVectors(axis,lateral).multiplyScalar(sign);
  const clearance=driving?.205+.047*ease(across,.25,.9)+.048*arc*(1-ease(load,.54,.7)):.248;
  const f=MathUtils.clamp((clearance-sign*centre.x)/Math.max(1e-8,sign*lateral.x*radius),-.995,.995);
  const pole=rear.multiplyScalar(Math.sqrt(1-f*f)).addScaledVector(lateral,f);
  const bend=v().subVectors(lower.position,arm.position).projectOnPlane(axis).normalize().lerp(pole,load).normalize();
  const hinge=centre.addScaledVector(bend,radius);
  function aim(bone,from,to){
    const pivot=new Quaternion().setFromUnitVectors(down.clone().applyQuaternion(bone.quaternion),v().subVectors(to,from).normalize());
    bone.quaternion.premultiply(pivot);
    return pivot;
  }
  const rotation=aim(arm,arm.position,hinge);
  shoulder.quaternion.premultiply(rotation.slerp(new Quaternion(),.48));
  aim(lower,hinge,target);
  elbow.position.copy(hinge);lower.position.copy(hinge);
  elbow.quaternion.slerpQuaternions(arm.quaternion,lower.quaternion,.5);
  wrist.position.copy(target);
  wrist.quaternion.slerp(lower.quaternion.clone().slerp(pose,.48),load);
  const original=palm.position.clone();
  const twist=palm.quaternion.clone().invert();
  pose.slerp(palm.quaternion,1-reachHand);
  twist.premultiply(pose);
  const fingers=pose.clone().multiply(new Quaternion().setFromAxisAngle(spin,-sign*.96));
  const tips=pose.clone().multiply(new Quaternion().setFromAxisAngle(spin,-sign*2));
  const thumb=pose.clone().multiply(new Quaternion().setFromAxisAngle(spin,-sign*.69));
  const knuckle=v(0,-.081,0).applyQuaternion(pose).add(target);
  const tip=v(0,-.033,0).applyQuaternion(fingers).add(knuckle);
  const thumbAt=v(0,-.04,0).applyQuaternion(pose).add(target);
  // The stock grip wraps under the wheel. Hinge each digit around the
  // rim tangent before the wrist leaves (and in reverse on its return).
  const wheelAxis=v(.506,.263*sign,-.825*sign).normalize();
  const uncurlFingers=new Quaternion().setFromAxisAngle(wheelAxis,-1.48*uncurl);
  const extendThumb=new Quaternion().setFromAxisAngle(wheelAxis,.34*uncurl);
  const thumbJoint=uncurl&&palm.parent.getObjectByName('thumb'+side).position.clone();
  const fingerJoint=uncurl&&palm.parent.getObjectByName('fingers'+side).position.clone();
  for(const b of palm.parent.children){
    if(!b.isBone||!b.name.endsWith(side))continue;
    const name=b.name.slice(0,-1);
    let p,q;
    if(name==='hand'){p=target;q=pose}
    else if(['fingers','pull','middle','little'].includes(name)){p=knuckle;q=fingers}
    else if(['tips','hook','indexPad','middleTip','littleTip'].includes(name)){p=tip;q=tips}
    else if(name.startsWith('thumb')){
      const offset=name==='thumb'?0:name==='thumbBase'?.081:.114;
      p=v(0,.04-offset,0).applyQuaternion(thumb).add(thumbAt);q=thumb;
    }else continue;
    if(uncurl&&name!=='hand'){
      const isThumb=name.startsWith('thumb');
      const pin=isThumb?thumbJoint:fingerJoint,unwrap=isThumb?extendThumb:uncurlFingers;
      b.position.sub(pin).applyQuaternion(unwrap).add(pin);
      b.quaternion.premultiply(unwrap);
    }
    b.position.sub(original).applyQuaternion(twist).add(target).lerp(p,reachHand);
    b.quaternion.premultiply(twist).slerp(q,reachHand);
  }
  return contact.applyQuaternion(palm.quaternion).add(palm.position).distanceTo(point);
}

// Let the eyes lead the hands. Follow with the cervical joint about
// the neck pivot; unlike a camera tilt this remains visible from the side.
function lookDown({rig},sign,t){
  const amount=ease(t,0,.16)*(1-ease(t,.83,1));
  const yaw=sign*(ease(t,.18,.68)-.5)*.76;
  const goal=new Quaternion().setFromAxisAngle(v(0,1,0),yaw)
    .multiply(new Quaternion().setFromAxisAngle(v(1,0,0),-.64));
  const neckTurn=new Quaternion().slerpQuaternions(rig.thorax.quaternion,goal,.42);
  const inverse=rig.neck.quaternion.clone().invert();
  rig.neck.quaternion.slerp(neckTurn,amount);
  rig.head.position.sub(rig.neck.position).applyQuaternion(inverse)
    .applyQuaternion(rig.neck.quaternion).add(rig.neck.position);
  rig.head.quaternion.slerp(goal,amount);
}

// The GLB batches the reel, anchor bolts and receiver by material.
// Pivot only the stalk and its hardware around the cushion mount. Cache
// the fitted geometry so the original can be restored on an empty seat.
const receivers=new WeakMap();
function fitReceiver(node,id,origin,mirror,rotation,foot){
  const patch=['alloy','iron','release','webbing'].map(name=>{
    const mesh=node('Restraint.'+id+'.Fixed.seat_'+name);
    const empty=mesh.geometry,fitted=empty.clone();
    const {position,normal}=fitted.attributes;
    const p=v();
    for(let i=0;i<position.count;i++){
      p.fromBufferAttribute(position,i).sub(origin).multiply(mirror);
      if(p.x<0||(name!=='webbing'&&p.y<.005))continue;
      p.sub(foot).applyQuaternion(rotation).add(foot).multiply(mirror).add(origin);
      position.setXYZ(i,p.x,p.y,p.z);
      p.fromBufferAttribute(normal,i).multiply(mirror).applyQuaternion(rotation).multiply(mirror);
      normal.setXYZ(i,p.x,p.y,p.z);
    }
    fitted.computeBoundingSphere();fitted.computeBoundingBox();
    return {mesh,empty,fitted};
  });
  return occupied=>{
    for(const {mesh,fitted,empty} of patch)mesh.geometry=occupied?fitted:empty;
  };
}

export function makeBelt(bus,node,anchor,pos){
  const id=String(pos).padStart(2,'0');
  const open=node('Belt.'+id+'.Open'),closed=node('Belt.'+id+'.Closed');
  const part=mat=>node('Restraint.'+id+'.Closed.seat_'+mat);
  const key=node('Restraint.'+id+'.Fixed.seat_release');
  const tongue=[part('alloy'),part('iron')],band=ribbon(part('webbing'),false),stitches=ribbon(part('thread'),true);
  const reverse=anchor.userData.rear_facing?-1:1,side=anchor.position.x>0?-1:1;
  const sign=side*reverse;
  // Actual mesh coordinates are mirrored independently in X and Z. Use
  // a common reel-to-socket coordinate system, then mirror the strip.
  const mirror=v(side,1,reverse);
  closed.scale.setScalar(1);closed.visible=false;
  for(const name of ['webbing','thread'])part(name).scale.copy(mirror);
  const basis=(along,wide,above)=>new Quaternion().setFromRotationMatrix(
    new Matrix4().makeBasis(along.clone().multiply(mirror),wide.clone().multiply(mirror).multiplyScalar(sign),above.clone().multiply(mirror)));
  const inverse=basis(insert,width,top).invert();
  // Both front seats need more room around the lower edge of the jacket.
  // Use the same rotation for the receiver, insertion path and spring key.
  const foot=v(.175,-.006,-.118),turn=new Quaternion().setFromAxisAngle(v(0,1,0),pos>1?.275:.34);
  const receiver=fitReceiver(node,id,anchor.position,mirror,turn,foot);
  // Two latch cases share the seam between the left and middle cushion.
  // Yield a little toward the empty cushion while its neighbour is in use.
  const paired=pos>1&&anchor.position.x>=0;
  const neighbour=paired&&node('Restraint.'+String(pos-side).padStart(2,'0')+'.Fixed.seat_release');
  if(paired){
    const stow=fitReceiver(node,id,anchor.position,mirror,new Quaternion().setFromAxisAngle(v(0,1,0),-.124),foot);
    receivers.set(key,{closed,stow});
  }
  const fitted=p=>p.clone().sub(foot).applyQuaternion(turn).add(foot);
  const endEye=fitted(eye),direction=insert.clone().applyQuaternion(turn);
  const button=fitted(socket.clone().addScaledVector(insert,.024).addScaledVector(top,.016));
  const release=top.clone().applyQuaternion(turn).multiply(mirror);
  const tongueOffset=eye.clone().multiply(mirror);
  // Sitting and ride poses have different pelvis offsets. Allow for
  // the extra reach of the higher end benches and the rear-facing row.
  const front=pos===0?.194:[.239,.22,.22,.22,.23,.244][anchor.userData.row-1];
  const high=pos?.199:.19;
  const edge=front-.194;
  const pick=v(-.205,.193,.097),middle=v(0,high,front),lead=endEye.clone().addScaledVector(direction,-.033);
  const curves=[
    new CubicBezierCurve3(feed,v(-.21,.043,-.051),v(-.21,.160,.034),pick),
    new CubicBezierCurve3(pick,v(-.205,high+.014,front-.025),v(-.118,high,front+.004),middle),
    new CubicBezierCurve3(middle,v(pos?.163:.132,high,front+.003),lead.clone().addScaledVector(direction,-.077).add(v(-.012,.005,edge*.45)),lead)
  ];
  const centre=(t,p)=>{
    if(t<.2)return curves[0].getPoint(t/.2,p);
    if(t<.52)return curves[1].getPoint((t-.2)/.32,p);
    if(t<.91)return curves[2].getPoint((t-.52)/.39,p);
    return p.lerpVectors(lead,endEye,(t-.91)/.09);
  };
  const points=Array.from({length:samples+1},()=>v());
  const tangent=v(),wide=v(),above=v(),rigid=new Quaternion(),latch=v();
  const from=v(),to=v();
  let last=-1;
  function sweep(draw){
    if(draw===last)return;
    last=draw;
    const end=.20+.8*draw;
    const lift=(pos?.052:.09)*Math.sin(Math.PI*draw);
    function sample(t,p){
      centre(t,p);
      // Carry the strip around the outer hip, then feed it straight
      // into the tongue. Keep the last 5% and both anchor poses rigid.
      if(pos){
        const hip=ease(t,.55,.76)*(1-ease(t,.77,.95));
        p.x+=hip*(pos===1?.036:.02);p.z+=hip*.009;
      }
      const a=lift*ease(t,.03,end);
      p.y+=a;p.z+=a*(pos?.84:.86);
    }
    for(let i=0;i<=samples;i++){
      const t=i*end/samples,p=points[i];sample(t,p);
      sample(Math.max(0,t-.0002),from);sample(Math.min(1,t+.0002),to);
      tangent.subVectors(to,from).normalize();
      wide.set(tangent.z,0,-tangent.x).normalize();
      const twist=(1.35-.33*ease(t,.26,.47))*ease(t,0,.114)*(1-ease(t,.57,.91));
      wide.applyAxisAngle(tangent,twist);
      above.crossVectors(tangent,wide);
      for(let j=0;j<4;j++){
        const w=j===0||j===3?-.0225:.0225,h=j<2?-.0014:.0014;
        const thread=(j<2?-.019:.019)+(j%2?.00052:-.00052);
        const write=(array,x,y)=>array.setXYZ(4*i+j,p.x+x*wide.x+y*above.x,p.y+x*wide.y+y*above.y,p.z+x*wide.z+y*above.z);
        write(band.xyz,w,h);write(stitches.xyz,thread,.00155);
      }
    }
    for(let i=1;i<fold.length;i++){
      const [dx,dz]=fold[i],a=fold[i-1],b=fold[Math.min(i+1,fold.length-1)];
      const ux=b[0]-a[0],uz=b[1]-a[1],length=Math.hypot(ux,uz);
      for(let j=0;j<4;j++){
        const w=j===0||j===3?-.0225:.0225,h=(j<2?-.0014:.0014)/length;
        const p=points[samples].clone().addScaledVector(tangent,dx*.001-uz*h)
          .addScaledVector(above,dz*.001+ux*h).addScaledVector(wide,w);
        band.xyz.setXYZ((samples+i)*4+j,p.x,p.y,p.z);
      }
    }
    band.finish();stitches.finish();
    latch.copy(points[samples]).multiply(mirror);
    rigid.copy(basis(tangent,wide,above)).multiply(inverse);
    for(const mesh of tongue){
      mesh.quaternion.copy(rigid);
      mesh.position.copy(tongueOffset).applyQuaternion(rigid).negate().add(latch);
    }
  }

  // The trailing hand pinches the actual ribbon, even around the bend.
  function onStrap(distance){
    for(let i=samples;i>0;i--){
      const a=points[i],b=points[i-1],length=a.distanceTo(b);
      if(distance<=length)return a.clone().lerp(b,distance/length);
      distance-=length;
    }
    return points[0].clone();
  }

  // Reversible stroke. The reel-side hand pulls, then the other takes
  // the eye at the centreline, seats the blade, and releases the buckle.
  return function pose(avatar,progress,occupied,releasing=false){
    const t=occupied?MathUtils.clamp(progress,0,1):0;
    const draw=ease(t,.18,.79);
    if(closed.visible!==occupied){
      receiver(occupied);
      const peer=neighbour&&receivers.get(neighbour);
      if(peer){
        if(!peer.closed.visible)peer.stow(occupied);
        else if(!occupied)receivers.get(key).stow(true);
      }
    }
    open.visible=!occupied;closed.visible=occupied;
    const push=releasing?ease(t,.79,.827)*(1-ease(t,.827,.875)):0;
    key.position.copy(release).multiplyScalar(-.003*push);
    if(occupied)sweep(draw);
    let handGap=null;
    if(avatar&&occupied&&t>0&&t<1){
      lookDown(avatar,sign,t);
      const {root}=avatar;
      root.updateMatrix();
      const inv=root.matrix.clone().invert();
      const local=p=>p.multiply(mirror).add(closed.position).applyMatrix4(inv);
      const pull=ease(t,0,.18)*(1-ease(t,.47,.61));
      const catchGrip=ease(t,.32,.46)*(1-ease(t,.88,1));
      const pass=ease(t,.32,.48);
      const handoff=points[samples];
      if(pull){
        const point=onStrap(.012+.053*pass);
        const gap=armIK(avatar,sign,local(point),pull,ease(t,.19,.43),!pos,true);
        if(pull>.999)handGap=gap;
      }
      if(catchGrip){
        const point=handoff.clone().addScaledVector(tangent,.012);
        if(releasing)point.lerp(button,push);
        const gap=armIK(avatar,-sign,local(point),catchGrip,1-ease(t,.5,.78),!pos);
        if(catchGrip>.999)handGap=gap;
      }
    }
    const stage=t===0?'open':t===1?'closed':'moving';
    return {stage,handGap,draw,pressed:push*.003};
  };
}
