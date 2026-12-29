// Positions are shoulder-relative, in metres. The right hand holds the
// taper between the two gold ferrules. The local -Z axis runs up the grip.
const clamp=x=>Math.max(0,Math.min(1,x))
function ramp(x){x=clamp(x);return x*x*(3-2*x)}
const mix=(a,b,t)=>a+t*(b-a)
const pre=[
 // phase  R x     y     z        L x    y    z
 [0,      .059,-.249,-.298,     -.06,-.45,-.086],
 [.16,    .025,-.044,-.404,      .025,-.32,-.229],
 [.33,    .034, .018,-.468,      .213,-.115,-.252],
 [.48,    .027, .021,-.482,      .228,-.089,-.262],
 [.61,   -.114,-.109,-.402,      .147, .079,-.301],
 [.73,    .011, .072,-.435,     -.238, .047,-.243],
 [.89,    .116, .416,-.287,     -.335,-.260,-.066],
 [1,      .098, .459,-.249,     -.159,-.379,-.094]
]
function trace(a){
 let i=0;while(i<pre.length-2&&pre[i+1][0]<a)i++
 const before=pre[Math.max(i-1,0)],p=pre[i],q=pre[i+1],after=pre[Math.min(i+2,pre.length-1)]
 const dt=q[0]-p[0],u=clamp((a-p[0])/dt),k=ramp(u)
 return p.map((v,j)=>{
   const left=i===0?0:(q[j]-before[j])/(q[0]-before[0])
   const right=i===pre.length-2?0:(after[j]-v)/(after[0]-p[0])
   return mix(v,q[j],k)+dt*u*(1-u)*((1-u)*left-u*right)
 })
}
export function gesture(T,player){
 const {rig,human}=player, V=T.Vector3,Q=T.Quaternion
 const x=new V(),y=new V(),z=new V(),axis=new V(),basis=new T.Matrix4()
 const delta=new Q(),orient=new Q(),old=new Q(),joint=new Q(),roll=new Q()
 const gx=new V(1,0,0),gy=new V(0,1,0),gz=new V(0,0,1)
 const local=new Q().setFromAxisAngle(gx,-Math.PI/2).multiply(new Q().setFromAxisAngle(gy,Math.PI))
 const grip=new V(),handQ=new Q(),goal=new Q(),standQ=new Q()
 // Keep the campus avatar, its native stride clips, foot plants and two-link IK.
 // The pose clock must follow world ticks. The preview may draw a tick twice
 // (e.g. a 144 Hz screen), or cap the renderer delta on an expensive frame.
 const animate=player.update.bind(player)
 let sampledAt,previousHeld,moving=0,running=0,glance=0,inspect=0
 function student(f,eye){
   const dt=f.time-sampledAt
   sampledAt=f.time
   if(dt>0&&dt<=.101)f={...f,dt}
   const speed=Math.hypot(f.speed,f.strafe)
   const ease=1-Math.exp(-Math.min(f.dt,.08)*12)
   moving+=(ramp((speed-.12)/1.12)-moving)*ease
   running+=(ramp((speed-1.8)/2.8)-running)*ease
   inspect+=(Number(eye)-inspect)*ease
   return f
 }
 let amount=0,reach=0,close=0,carry=0,rise=0,brace=0,tilt=0
 const fingers=[
    ['pullR','hookR',.798,1.12],['middleR','middleTipR',.844,1.15],
    ['fingersR','tipsR',.883,1.19],['littleR','littleTipR',.79,1.09]]
 const extra={}
 function fit(){
   const h=rig.handR,wrist=rig.wristR
   // Follow the forearm. Bound the difference between the knuckle axis
   // and forearm rather than forcing horizontal knuckles on a raised arm.
   axis.subVectors(h.position,rig.elbowR.position).normalize()
   y.set(-.19-.21*brace,.064+.37*rise,-1).normalize()
   const swing=y.angleTo(axis)
   if(swing>.325)y.applyQuaternion(delta.setFromUnitVectors(y,axis).slerp(joint.identity(),.325/swing))
   y.negate()
   x.copy(gx).projectOnPlane(y).normalize()
   z.crossVectors(x,y).normalize()
   orient.setFromRotationMatrix(basis.makeBasis(x,y,z)).multiply(roll.setFromAxisAngle(gy,-.075-.09*brace))
   old.copy(h.quaternion)
   h.quaternion.slerp(orient,reach)
   delta.copy(h.quaternion).multiply(old.invert())
   // The forearm stays on the elbow-wrist line. Only transmit twist to it.
   const b=delta.x*axis.x+delta.y*axis.y+delta.z*axis.z
   roll.set(axis.x*b,axis.y*b,axis.z*b,delta.w).normalize()
   wrist.quaternion.premultiply(joint.identity().slerp(roll,.68))
   const f=rig.fingersR,t=rig.tipsR
   for(const bone of [f,t]){
     bone.position.sub(h.position).applyQuaternion(delta).add(h.position)
     bone.quaternion.premultiply(delta)
   }
   function bend(base,tip,a,b){
     if(!base||!tip)return
     base.quaternion.slerp(joint.setFromAxisAngle(gz,-a).premultiply(h.quaternion),close)
     tip.position.set(0,-.033,0).applyQuaternion(base.quaternion).add(base.position)
     tip.quaternion.slerp(joint.setFromAxisAngle(gz,-a-b).premultiply(h.quaternion),close)
   }
   bend(f,t,.871,1.16)
   // Refresh the separate thumb, pads and knuckles after changing orientation.
   human.grip[1](close,false,0,h.position,h.quaternion,undefined,undefined,0,undefined,.85)
   if(!extra.done){
     player.root.traverse(o=>{if(o.isBone&&o.name.endsWith('R'))extra[o.name]=o})
     extra.done=!!extra.pullR
   }
   if(extra.done){
     for(const [base,tip,a,b] of fingers)bend(rig[base]??extra[base],rig[tip]??extra[tip],a,b)
     if(extra.indexPadR){
       extra.indexPadR.position.copy(extra.hookR.position)
       extra.indexPadR.quaternion.copy(extra.hookR.quaternion)
     }
   }
   // A brief glance at the grip, then lead the lift with the eyes.
   const head=rig.head
   head.quaternion.multiply(joint.setFromAxisAngle(gx,-.18*glance-.18*brace+.57*rise))
   head.quaternion.multiply(joint.setFromAxisAngle(gy,-.132*glance+.072*brace))
 }
 function frame(f,layer,held,age,stage,eye=false){
   // Do not feed a second zero-speed pose into the same physics tick.
   // The world deliberately pauses during the transformation, when the
   // planted feet should settle and the upper-body sequence must continue.
   if(!stage&&sampledAt===f.time&&held===previousHeld&&!layer&&!f.ground?.motion?.reset)return
   previousHeld=held
   f=student(f,eye)
   if(!held||stage>1.28){animate(f,layer);return}
   amount=clamp(stage)
   reach=ramp(age/.38);carry=ramp((age-.08)/.39);close=ramp((age-.36)/.205)
   const stretch=ramp(age/.29)*(1-ramp((age-.445)/.35))
   const [,rx,ry,rz,lx,ly,lz]=trace(amount)
   rise=ramp((amount-.58)/.355)
   brace=ramp(amount/.29)*(1-ramp((amount-.48)/.222))
   tilt=rise*.035
   glance=close*Math.max(1-ramp((age-.67)/.54),ramp(amount/.11)*(1-rise))
   // Blend in the real gait's right-arm swing instead of pinning the wrist
   // at its inspection target. Keep the free arm entirely on the campus rig.
   const ready=ramp((age-.52)/.32)*(1-ramp(amount/.13))
   const travel=moving*ready,view=inspect*ready
   const R={x:mix(rx,.143,stretch)-travel*.033-view*.079,
     y:mix(ry,-.189,stretch)-travel*mix(.105,.015,running)+view*(.118+.104*moving),
     z:mix(rz,-.454,stretch)+travel*.026-view*.088,
     weight:reach*(1-travel*mix(.35,.25,running)*(1-.55*view)),curl:.063+.814*close}
   const arms={R}
   if(amount>0)arms.L={x:lx,y:ly,z:lz,weight:ramp(amount/.22),curl:.25+.159*brace}
   animate({...f,reach:arms,propGrip:{right:close}},()=>{layer?.();fit()})
 }
 function mount(lens,stand,time,held){
   const u=held?carry:0,h=rig.handR
   standQ.setFromAxisAngle(gy,.38*Math.sin(time*1.2))
   if(!held){lens.position.copy(stand);lens.quaternion.copy(standQ);return}
   // Anchor the prop at the centre of the four curled pads. The same
   // rotation is applied to the local grip offset and the actual asset.
   h.localToWorld(grip.set(-.0301,-.0728,.0005))
   h.getWorldQuaternion(handQ)
   goal.copy(handQ).multiply(local).multiply(joint.setFromAxisAngle(gx,.05+tilt))
   grip.add(axis.set(0,-.0593,0).applyQuaternion(goal))
   lens.position.lerpVectors(stand,grip,u)
   lens.position.y+=.116*Math.sin(Math.PI*u)
   lens.quaternion.slerpQuaternions(standQ,goal,u)
 }
 return {frame,mount}
}
