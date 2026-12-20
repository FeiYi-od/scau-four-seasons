// SPDX-License-Identifier: GPL-3.0-only
// Passenger transfers in vehicle-local metres. The Wushan passenger solver
// plants its shoes on two relative supports, then turns to the seat's yaw.
import {Vector3,Quaternion} from 'three';
import {motion} from './drive.js';

const clamp=x=>Math.max(0,Math.min(1,x));
function ramp(t,a,b){
  const x=clamp((t-a)/(b-a));
  return x*x*(3-2*x);
}
const mix=(a,b,x)=>a+(b-a)*x;

// Approach the entry from the pavement. On departure the unloaded
// passenger is already turned towards the platform at ground contact.
function approach(root,frame,start,q,leaving,heightAt){
  const yaw=leaving?Math.PI/2:-Math.PI/2,c=Math.cos(yaw),s=Math.sin(yaw);
  const u=q;
  // A trapezoidal velocity profile with 16% of travel time for each end.
  const a=.16,k=1/(1-a);
  const d=(u<a?u*u/(2*a):u>1-a?1-a-(1-u)**2/(2*a):u-a/2)*k;
  const distance=1.31;
  const x=start.x-distance*d,z=start.z;
  // Centre of mass crosses the kerb gradually. The heel and toe sample
  // their own tread so that neither shoe interpolates through a stair.
  // Locate the kerb in this row (manual stops need not be parallel).
  let left=start.x-distance-.3,right=start.x+.3;
  const pavement=heightAt(left,z),road=heightAt(right,z);
  if(pavement!==road)for(let n=0;n<12;n++){
    const middle=(left+right)/2;
    if(heightAt(middle,z)===pavement)left=middle;
    else right=middle;
  }
  const edge=(left+right)/2;
  const level=(px,r)=>mix(pavement,road,ramp(px,edge-r,edge+r));
  const y=level(x,.206);
  const c1=Math.min(1,u/a,(1-u)/a);
  const vx=(leaving?-1:1)*c1*k*distance/(motion.boarding*.5);
  frame.ground={
    rise:Math.max(-.115,Math.min(.115,y-root.position.y)),
    height:(u,v)=>(level(x+SCALE*(c*u+s*v),.145)-y)/SCALE
  };
  frame.speed=-s*vx/SCALE;frame.strafe=c*vx/SCALE;frame.yaw=yaw;
  frame.action='free';
  frame.pitch=-.08-.09*(1-q);
  root.position.set(x,y,z);
  root.rotation.set(0,yaw,0);
}

// A 1.64 m rider. Bone coordinates below are in the unscaled avatar space.
const SCALE=.93;
const halfPi=Math.PI/2;
const UP=new Vector3(0,1,0);
const across=new Vector3(1,0,0);
const upper=.415,lower=.394,ankle=.105;
// Solve on the knee hinge circle, retaining the original cloth twist.
// The avatar uses sibling bones, so the shin and knee need the same pivot.
function solveLeg(){
  const axis=new Vector3(),pole=new Vector3(),nextKnee=new Vector3(),target=new Vector3();
  const oldDir=new Vector3(),newDir=new Vector3(),delta=new Quaternion(),twist=new Quaternion();
  function turn(bone,oldA,oldB,newA,newB){
    oldDir.subVectors(oldB,oldA).normalize();
    newDir.subVectors(newB,newA).normalize();
    bone.quaternion.premultiply(delta.setFromUnitVectors(oldDir,newDir));
  }
  return (rig,key,foot,root,yaw,blend=1)=>{
    const leg=rig['thigh'+key],knee=rig['knee'+key],shin=rig['shin'+key],shoe=rig['foot'+key];
    const a=leg.position,b=knee.position,c=shoe.position;
    target.set(foot.x,foot.y,foot.z).sub(root.position).applyAxisAngle(UP,-yaw).divideScalar(SCALE);
    if(blend<1)target.lerp(c,1-blend);
    axis.subVectors(target,a);
    const d=axis.length();
    if(d<.01)return;
    axis.divideScalar(d);
    const along=(d*d+upper*upper-lower*lower)/(2*d);
    pole.set(foot.kx,0,foot.kz).applyAxisAngle(UP,-yaw).projectOnPlane(axis).normalize();
    nextKnee.copy(a).addScaledVector(axis,along).addScaledVector(pole,Math.sqrt(Math.max(0,upper*upper-along*along)));
    turn(leg,a,b,a,nextKnee);
    turn(shin,b,c,nextKnee,target);
    knee.quaternion.slerpQuaternions(leg.quaternion,shin.quaternion,.5);
    b.copy(nextKnee);shin.position.copy(nextKnee);c.copy(target);
    delta.setFromAxisAngle(across,foot.pitch);
    delta.premultiply(twist.setFromAxisAngle(UP,foot.yaw-yaw));
    shoe.quaternion.slerp(delta,blend);
  };
}
// Lift and tuck both forearms between the posts. The shared engine rig
// keeps finger joints alongside the wrist, not parented to its transform.
function clearRail(){
  const hands=new WeakMap(),bend=new Quaternion(),twist=new Quaternion();
  return (rig,side,strength)=>{
    if(strength<=0)return;
    const key=side<0?'L':'R',palm=rig['hand'+key];
    if(!hands.has(palm)){
      const joints=/^(wrist|hand|fingers|tips|pull|hook|thumb|thumbBase|thumbPad|middle|middleTip|little|littleTip|indexPad)[LR]$/;
      hands.set(palm,palm.parent.children.filter(b=>b.isBone&&b.name.endsWith(key)&&joints.test(b.name)));
    }
    const lower=rig['sleeve'+key],elbow=rig['elbow'+key];
    bend.setFromAxisAngle(across,1.98*strength);
    bend.premultiply(twist.setFromAxisAngle(UP,side*.18*strength));
    lower.quaternion.premultiply(bend);
    elbow.quaternion.slerpQuaternions(rig['arm'+key].quaternion,lower.quaternion,.5);
    for(const bone of hands.get(palm)){
      bone.position.sub(lower.position).applyQuaternion(bend).add(lower.position);
      bone.quaternion.premultiply(bend);
    }
  };
}

// Alternate the two shoes twice, first across the sill, then into the
// footwell. On exit the passenger looks and points the toes outwards.
function footfall(path,side,stage,direction,ground){
  const {step,start,x,sign,front,second,fifth,aisle,ankleX,ankleZ,spacing}=path;
  const lead=side*sign*(front?direction:1)<0;
  const endYaw=sign===1?-Math.PI:0;
  const walking=endYaw+halfPi*sign*direction;
  const a=lead?.004:.204,b=lead?.201:front?.397:.33;
  const c=front?(lead?.475:.685):lead?.313:.445,d=front?(lead?.694:.904):lead?.456:.603;
  const sweep=ramp(stage,a,b),turn=ramp(stage,c,d);
  const groundX=start.x-.023*side*direction;
  const groundZ=start.z+.096*side*direction;
  const footX=ankleX-sign*side*spacing;
  const footZ=ankleZ;
  const treadX=front?(lead?-.692:direction<0?-.17:-.251):lead?-.401:-.719;
  const treadZ=front?(lead?(direction<0?2.057:2.041):2.014):second?lead?1.086:1.138:fifth?lead?-1.233:-1.177:aisle+sign*(lead?-.035:.043);
  // Leave enough clearance for the toe before the ankle crosses the step.
  const pivot=front||second||fifth?0:.12;
  const elevation=ramp(stage,a,a+(lead||front?.10:.074));
  const swing=Math.sin(sweep*Math.PI),arc=Math.sin(turn*Math.PI);
  const move=ramp(stage,a+(lead||front?.041:.031),b);
  const pitch=-.18*turn+.1*swing;
  const lift=.094*swing+((second||fifth)&&!lead&&x<0?(second?.135:.107):.05)*arc+(front?(lead?.093*arc:.065*swing):0);
  const next=!front&&x>0?.032*Math.sin(Math.PI*ramp(stage,lead?.508:.591,lead?.613:.708)):0;
  const y=mix(ground,step,elevation)+lift+next+(front?(direction<0?lead?.067*arc:.032*swing:lead?.021*arc:.019*swing):0)+SCALE*(ankle*Math.cos(pitch)-.212*Math.min(0,Math.sin(pitch)))+.002;
  let tx=mix(mix(groundX,treadX,move),footX,turn)+(front&&lead&&direction<0?.022*arc:0);
  if(!front&&x>0){
    const mid=lead?.132:-.119;
    tx=mix(mix(mix(groundX,treadX,move),mid,ramp(stage,lead?.313:.445,lead?.456:.553)),footX,ramp(stage,lead?.508:.591,lead?.613:.708));
  }
  // Cross the narrow opening between a wheel arch and a bench before
  // rotating the ankle. The front foot also clears the extinguisher.
  const line=front?(lead?2.055:2.126):second?1.111:fifth?-1.211:treadZ;
  const narrow=front||second||fifth;
  const over=mix(groundZ,line,ramp(sweep,0,narrow?.32:1));
  const slide=front&&!lead?ramp(move,.784,.987):move;
  const swingTurn=front&&lead?ramp(turn,direction<0?.685:.607,.947):
    fifth&&!lead?ramp(turn,.362,.893):turn;
  const stepAside=front&&!lead?ramp(stage,.003,.060)*(1-ramp(stage,.196,.291)):0;
  const cross=front?ramp(stage,.228,.30)*(1-ramp(stage,.345,.4)):0;
  const sweepOut=front&&lead&&direction>0?ramp(stage,.448,.6)*(1-ramp(stage,.635,.672)):0;
  const tz=mix(mix(over,treadZ,slide),footZ,swingTurn)+stepAside*0.113+cross*(lead?0:0.005)+sweepOut*0.062;
  let spin=front?(lead?ramp(turn,direction<0?.655:.781,1):ramp(move,.784,.996)):
    mix(pivot*sweep,1,direction<0&&fifth?ramp(turn,.365,.956):second&&direction<0?ramp(turn,lead?.788:.01,lead?1:.592):turn);
  if(!front&&(second||fifth)&&!lead){
    spin=second?ramp(turn,direction<0?.712:.65,1):ramp(turn,.656,.861);
  }
  if((second||fifth)&&!lead&&x<0){
    tx+=(second?0:.063)*arc;
  }
  const outer=direction<0&&x<-.4&&lead&&!second;
  const legTurn=front?ramp(stage,lead?.57:.502,lead?.774:.678):outer?ramp(stage,.483,.664):
    ramp(stage,lead?(fifth?.354:second?.411:.367):(fifth?.449:second?.444:.468),lead?(fifth?.65:second?.617:.584):(fifth?.646:second?.646:.692));
  const toe=front?.44:second?-x*.99:fifth?-x*.61:0;
  const facing=front?1:second&&x<0?mix(direction,1,ramp(stage,.004,.054)):direction;
  const kx=mix(facing,toe-side*sign*.035,legTurn);
  const aim=front?lead?(direction<0?0.512:.565):.240:second?lead?.169:.041:fifth?lead?.277:.2:lead?.156:-.21;
  const knee=front?lead?aim+(direction<0?-.043:.296)*ramp(stage,.322,.482):aim+(direction<0?-.047:.032):fifth&&direction<0?aim+.155*ramp(stage,.145,.309):second&&direction<0&&lead&&x>=0?aim-.115*ramp(stage,.205,.38):aim;
  const bendAway=front&&direction>0?ramp(stage,.29,.342)*(1-ramp(stage,.35,.397)):0;
  // Turn the outside shin off the preceding backrest before stepping down.
  const clear=fifth&&direction<0&&x<0&&!lead?ramp(stage,.488,.536)*(1-ramp(stage,.57,.633)):0;
  const kz=-.095*clear+bendAway*(lead?-.026:0.112)+cross*(lead?(direction>0?-.036:.016):(direction>0?.018:0))+stepAside*0.41+sign*legTurn+(1-legTurn)*knee-(second&&x<0&&direction<0&&lead?.22*ramp(stage,0,.068)*(1-ramp(stage,.115,.22)):0);
  const heading=direction<0&&(second||fifth)&&x<-.4?
      mix(walking,endYaw+halfPi,lead?ramp(stage,.025,.094):ramp(stage,.162,.276)):walking;
  return {x:tx,y,z:tz,yaw:mix(heading,endYaw,spin),pitch,kx,kz};
}

export function makeBoarder(bus,node){
  const paths=new WeakMap(),correct=solveLeg(),tuck=clearRail();
  function plan(seat){
    const {row,entry,rear_facing}=seat.userData;
    const gate=node(entry),step=gate.userData.step_height_m;
    if(gate.userData.row!==row||!(step>0)||seat.parent!==bus)throw Error('乘客入口不匹配 '+entry);
    const sign=rear_facing?-1:1;
    const {x,z}=seat.position,start=gate.position.clone();
    const front=row===1,tail=!!rear_facing,second=row===2,fifth=row===5;
    // Align the seated pelvis with the actual upholstered surface. Limit
    // stance width where the wheel wells protrude into the footwell.
    const height=(seat.position.y-step+(tail?.022:front?.014:.009))/SCALE;
    const ankleX=front?-.218:second?x*.625:fifth?x*.866:x;
    const ankleZ=z+sign*(front?.301:second?.342:tail?.301:fifth?.340:.369);
    const spacing=front?.082:second?.076:.103;
    const aisle=z+sign*(front?.287:second?.288:tail?.307:fifth?.267:.326);
    start.z=front?2.002:second?1.103:fifth?-1.202:aisle+.024;
    return {x,z,start,step,height,front,tail,sign,ankleX,ankleZ,spacing,aisle,row,second,fifth};
  }
  return (avatar,seat,t,dt,time,leaving=false,heightAt=()=>0)=>{
    if(!paths.has(seat))paths.set(seat,plan(seat));
    const path=paths.get(seat);
    const {x,z,start,step,height,front,tail,sign,ankleX,ankleZ,aisle,fifth,second}=path;
    const {root,rig}=avatar;
    root.scale.setScalar(SCALE);
    const frame={dt,time,speed:0,strafe:0,charge:0,release:0,still:1,
      grounded:true,vertical:0,steer:0,carry:null,held:null,ride:null};
    if(t<0){
      approach(root,frame,start,clamp(-2*t),leaving,heightAt);
      avatar.update(frame);
      // Fade out the engine's free stride before the first loaded step,
      // even when the same character was walking down a different aisle.
      if(t>-.113){
        const blend=ramp(t,-.113,-.008),direction=leaving?-1:1;
        for(const side of [-1,1]){
          const foot=footfall(path,side,0,direction,heightAt(start.x,start.z));
          foot.x+=root.position.x-start.x;
          foot.y+=root.position.y-heightAt(start.x,start.z);
          correct(rig,side<0?'L':'R',foot,root,frame.yaw,blend);
        }
      }
      return;
    }
    const stage=clamp(t),direction=leaving?-1:1;
    const contact=front?ramp(stage,.425,.925):ramp(stage,.626,1);
    const turn=ramp(stage,.105,front?.484:fifth?.318:second?.245:.26);
    const endYaw=sign===1?-Math.PI:0;
    const yaw=endYaw+direction*sign*halfPi*(1-turn);
    const ground=heightAt(start.x,start.z);
    const footL=footfall(path,-1,stage,direction,ground);
    const footR=footfall(path,1,stage,direction,ground);
    const rise=ramp(stage,front?.130:fifth?.179:.205,.353);
    const px=front?start.x+.153*ramp(stage,.014,.208)+.426*ramp(stage,.188,.448)+.131*ramp(stage,.434,.734)-(leaving?.034*ramp(stage,.152,.238)*(1-ramp(stage,.262,.37)):0):
      start.x+.17*ramp(stage,.01,.224)+.364*ramp(stage,.18,.407)+(x+.556)*ramp(stage,.326,x>0?.722:.67);
    const pz=mix(start.z,aisle,ramp(stage,.095,.287));
    const sit=front?ramp(stage,.373,.769):ramp(stage,.413,.913);
    root.position.set(px,mix(ground,step,rise),mix(pz,z,sit));
    root.rotation.set(0,yaw,0);
    const c=Math.cos(yaw),s=Math.sin(yaw);
    function support(px,py,pz){
      const dx=px-root.position.x,dz=pz-root.position.z;
      return [(dx*c-dz*s)/SCALE,(py-root.position.y)/SCALE,(dx*s+dz*c)/SCALE];
    }
    avatar.update({
      ...frame,action:'sit',side:sign*direction,yaw,pitch:-.065-.19*rise*(1-contact)-(tail?.31*contact:0),contact,
      transfer:{via:support(start.x,ground,start.z),
        dock:support(ankleX,step,ankleZ-.39*sign),stage,gear:0},
      sitting:{height,depth:.415,yaw:0,passengerTurn:endYaw-yaw}
    });
    // Transfer weight after the first sole has landed. Keep shoulders,
    // wrists and the belt anchor together while adjusting pelvis height.
    const hip=rig.hip.position;
    const stand=ground+.90*SCALE-.014*ramp(stage,.035,.176);
    const top=tail?1.019:front?1.048:fifth?1.147:second?1.142-(x<-.4?.034*ramp(stage,.39,.49):0):1.119;
    const pelvisY=mix(mix(stand,top,rise),step+hip.y*SCALE,contact);
    const dy=(pelvisY-root.position.y)/SCALE-hip.y;
    const dz=-.021*contact/SCALE-hip.z;
    for(const bone of rig.hip.parent.children)if(bone.isBone){
      bone.position.y+=dy;bone.position.z+=dz;
    }
    correct(rig,'L',footL,root,yaw);
    correct(rig,'R',footR,root,yaw);
    const fold=ramp(stage,0,.162)*(1-ramp(stage,.498,.814))+.2*contact;
    tuck(rig,-1,fold);tuck(rig,1,fold);
  };
}
