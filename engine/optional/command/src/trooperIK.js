import * as T from 'three';
const {sin,cos,sqrt,abs,min,max,hypot,PI}=Math;
const clamp=(n,a,b)=>min(b,max(a,n));
export const ease=n=>(n=clamp(n,0,1),n*n*(3-2*n));
export const legLength=.443,bootHeight=.091;

// One full left/right cycle, measured along the path. The return curve has
// unit negative velocity at both ends so the toe meets the ground at rest.
export const strideMeters=v=>min(2.2,.46+.53*abs(v));
export const crawlMeters=.76;
export const stroke=(f,stance)=>stance*.5-f+ease((f-stance)/(1-stance));

// Solve in the pelvis frame. The second basis vector points out of the knee.
// It turns laterally when kneeling or drawing a knee alongside the chest.
// The calf and boot have separate orientations, so a bent leg need not roll
// the planted sole off the ground. No per-frame matrices are allocated.
export function legSolver(parts,skin,root){
 const L=legLength,D=new T.Vector3(),F=new T.Vector3(),B=new T.Vector3(),
   X=new T.Vector3(),Y=new T.Vector3(),Z=new T.Vector3(),basis=new T.Matrix4(),
   parent=new T.Quaternion(),boot=new T.Euler(0,0,0,'YXZ');
 const hip=parts[0],feet=[{},{}],origin=root.position;
 return function legs(delta,phase,speed,move,run,knee,prone,crouch,pull,snap,ground){
  const scale=skin.scale.x;
  const upright=1-knee-prone,walk=move*upright,stance=.565-.225*run;
  const span=strideMeters(speed)/scale,worldYaw=root.rotation.y+hip.rotation.y;
  const sn=sin(worldYaw),cs=cos(worldYaw),sp=sin(hip.rotation.y),cp=cos(hip.rotation.y);
  const level=origin.y;
  let grade=0,cross=0;
  if(ground){
   // A short baseline avoids looking across the road to the opposite kerb.
   const x=origin.x,z=origin.z;
   grade=clamp(ground(x+sn*.5,z+cs*.5)-ground(x-sn*.5,z-cs*.5),-.27,.27);
   cross=clamp((ground(x+cs*.3,z-sn*.3)-ground(x-cs*.3,z+sn*.3))/.6,-.25,.25);
   root.rotation.set(-Math.atan(grade)*prone,root.rotation.y,Math.atan(cross)*prone,'YXZ')
  }
  for(let leg=0;leg<2;leg++){
   const id=4+3*leg,thigh=parts[id],shin=parts[id+1],shoe=parts[id+2],state=feet[leg];
   const sign=leg?1:-1,f=(phase+.5*leg)%1;
   const t=clamp((f-stance)/(1-stance),0,1),air=sin(PI*t)**2;
   const step=stroke(f,stance)*span,heel=sin(2*PI*t);
   const cf=clamp((f-.29)/.71,0,1),draw=stroke(f,.29)*crawlMeters;
   // Standing, moving and low targets blend continuously, including the
   // leading boot that has to pass the hips on the way down to prone.
   let x=sign*(.14-.032*walk+.026*crouch+.036*knee+.128*prone+(.085+.29*draw)*pull);
   let z=step*walk-sign*(.091+.118*crouch)*(upright-walk)
    +(leg?-.412:.402)*knee-.837*prone+(.151+draw)*pull;
   let toe=walk*(.42*heel+.43*air)*(.58+.42*run)+.96*prone+(leg?.32:0)*knee;
   let lift=walk*air*(.053+.114*run+.034*heel)+.045*pull*sin(PI*cf)**2;
   // Retain the exact support point through acceleration, camera updates
   // and small heading changes. Release on toe-off, sharp turns or reuse.
   const support=walk>.78&&f<stance;
   if(support&&!snap&&state.planted){
    const dx=(state.wx-origin.x)/scale,dz=(state.wz-origin.z)/scale;
    const px=dx*cs-dz*sn,pz=dx*sn+dz*cs;
    const e=hypot(px-x,pz-z),w=min(1,.105/max(e,.001))*(1-ease((f/stance-.82)/.18));
    x+=(px-x)*w;z+=(pz-z)*w
   }
   if(!snap&&state.x!==undefined){
    // Completing a step or pausing mid-swing must not pull the boot to
    // neutral in a single frame. Limit only the transition, not the stride.
    const travel=hypot(x-state.x,z-state.z),allowed=delta*(2.75+speed*2.6);
    if(travel>allowed){
     const w=allowed/travel;
     x=state.x+(x-state.x)*w;z=state.z+(z-state.z)*w
    }
   }
   state.x=x;state.z=z;state.planted=support;
   state.wx=origin.x+(x*cs+z*sn)*scale;state.wz=origin.z+(z*cs-x*sn)*scale;
   const plane=grade*z+cross*x;
   const surface=ground?clamp((ground(state.wx,state.wz)-level)/scale-plane*prone,-.14,.14):0;
   const pitch=-Math.atan(grade)*(1-prone),roll=Math.atan(cross)*(1-prone);
   const y=surface+bootHeight*cos(toe)+(toe>=0?.181:-.087)*sin(toe)+lift+.004*prone;
   const dx=x-thigh.position.x-hip.position.x*cp+hip.position.z*sp;
   const dz=z-hip.position.z*cp-hip.position.x*sp;
   D.set(dx,y-hip.position.y,dz);
   const length=max(.0001,D.length());
   D.multiplyScalar(1/length);
   const c=min(.999999,length/(2*L)),s=sqrt(1-c*c);
   F.set(0,D.z,-D.y).normalize();
   B.crossVectors(F,D);
   const angle=.105+.108*crouch+.18*knee+1.32*prone+.058*pull;
   let forward=cos(angle);
   // When reaching back, turn the knee out before the pad touches the
   // ground. Moving the knee preserves the ankle instead of teleporting it.
   if(F.y<-.01){
    const margin=((y+hip.position.y)*.5-.136)/max(.0001,L*s);
    forward=min(forward,clamp((margin+min(0,B.y*sign))/-F.y,0,1))
   }
   B.multiplyScalar(sign*sqrt(max(0,1-forward*forward))).addScaledVector(F,forward);
   X.crossVectors(B,D);Y.copy(D).multiplyScalar(-c).addScaledVector(B,-s);
   Z.copy(B).multiplyScalar(c).addScaledVector(D,-s);
   thigh.quaternion.setFromRotationMatrix(basis.makeBasis(X,Y,Z));
   shin.rotation.x=2*Math.acos(c);
   parent.copy(thigh.quaternion).multiply(shin.quaternion).invert();
   boot.set(toe+pitch,sign*(.08*(1-walk)+.22*prone),roll,'YXZ');
   shoe.quaternion.setFromEuler(boot).premultiply(parent);
   state.y=level+scale*(surface+plane*prone);
   state.weight=clamp(1-lift*7,0,1)
  }
  return feet
 }
}
