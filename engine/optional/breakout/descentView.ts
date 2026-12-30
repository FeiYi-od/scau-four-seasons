// SPDX-License-Identifier: MIT
import type {Bone,Group,Vector3} from 'three'
import type {Vec} from '../../src/content/schema'
import {clamp,wave} from '../../src/kernel/math'
import type {ExtraHost} from './types'
import type {Round} from './match'
import type {FieldArt} from './air'

const ease=(x:number)=>{const u=clamp(x);return u*u*(3-2*u)}
const mix=(a:number,b:number,t:number)=>a+(b-a)*t

/** All coordinates are metres, +X to the pilot's right, -Z along the flight
 * path. The rig, the load-bearing straps and the brake toggles share one
 * pose sample. Do not integrate motion a second time at display frequency. */
export function descentView(h:ExtraHost,m:Round,art:FieldArt,canopy:Group){
  const {gfx:T,view:v}=h,{root,rig}=v.player,cam=v.camera
  const harness=new T.Group(),pack=h.chest([0,.934,.188],'pack',0,true)
  pack.root.scale.set(.69,.83,.66);harness.add(pack.root)
  art.harness(harness)
  harness.position.set(0,-1.154,-.023)
  rig.thorax.add(harness)

  const sides=(['L','R'] as const).map(k=>{
    const s=k==='L'?-1:1,thigh=rig[`thigh${k}`],knee=rig[`knee${k}`],shin=rig[`shin${k}`],foot=rig[`foot${k}`]
    const band=new T.Group()
    const belt=new T.Mesh(art.keep(new T.CylinderGeometry(.113,.109,.052,18,1,true)),art.tint(0x253331))
    belt.scale.z=1.13;band.add(belt)
    art.block(band,0xeb9b41,[s*.11,.002,.02],[.019,.048,.066])
    band.position.y=-.127;thigh.add(band)
    return {s,band,thigh,knee,shin,foot,hand:rig[`hand${k}`],
      palm:new T.Vector3(),riser:new T.Vector3()}
  })
  const sockets={left:sides[0].palm,right:sides[1].palm,leftShoulder:sides[0].riser,rightShoulder:sides[1].riser}

  // Drive the avatar's existing two handed IK. Pulling the inside brake
  // lowers that hand. The flare brings both toggles down past the shoulders.
  v.activityPose=()=>{
    if(!m.airborne)return
    const d=m.descent,elapsed=m.clock-m.stageAt
    const flight={bank:.54*d.bank,brace:d.flare,seconds:m.clock-m.flightAge}
    if(d.inflation<=.025)return {flight}
    const target=(s:number)=>{
      const brake=clamp(d.flare+.73*Math.max(0,s*d.bank))
      const aim:Vec=v.first
        ?[s*(clamp(.092+.178*cam.aspect,.171,.424)+.05*brake),
          1.475-.04*ease(cam.aspect-.68)+.23*d.snatch-.31*brake,-.716+.112*brake]
        :[s*(.348+.084*brake),2.13+.29*d.snatch-.91*brake,-.39-.17*brake]
      return {aim,elapsed,tension:17+8*d.inflation+5*d.snatch+6*brake}
    }
    return {flight,line:{hand:'right',...target(1),other:{hand:'left',...target(-1)}}}
  }

  const xAxis=new T.Vector3(1,0,0),zAxis=new T.Vector3(0,0,1)
  const pivot=new T.Vector3(),shift=new T.Vector3(),turn=root.quaternion.clone(),bend=turn.clone()
  // The avatar's skinned joints are siblings in mesh space. Rotate complete
  // downstream segments as a unit to preserve the original measured lengths.
  function rotate(j:Bone,anchor:Vector3){
    j.position.sub(anchor).applyQuaternion(turn).add(anchor)
    j.quaternion.premultiply(turn)
  }
  function pilot(){
    const d=m.descent,clock=m.clock,open=ease(d.inflation/.78)
    const dive=ease(d.exit)*(1-open),swing=Math.sin(Math.PI*d.exit)
    const loose=1-ease(d.flare),hang=open*loose
    const pitch=-.63*dive-.26*swing+.25*d.snatch+hang*(.054-.11*d.surge+.017*Math.sin(clock*2.96))
    const roll=-.29*swing-(.18-.09*open)*d.bank*loose+.033*dive*Math.sin(clock*4.7)
    // Rotate about the suspension point, not the feet. Step clear of the
    // starboard hatch, then converge to the actual simulated centre of mass.
    pivot.set(0,.97,0)
    const door=1-ease(d.exit),yaw=m.line.yaw
    root.rotation.set(pitch,d.heading+.28*swing,roll,'YXZ')
    root.position.add(pivot).sub(shift.copy(pivot).applyQuaternion(root.quaternion))
    root.position.x+=door*(1.03*Math.cos(yaw)+1.51*Math.sin(yaw))
    root.position.z+=door*(-1.03*Math.sin(yaw)+1.51*Math.cos(yaw))
    root.position.y-=door*.66
    for(const {s,thigh,knee,shin,foot} of sides){
      const flutter=Math.sin(clock*3.4+s*1.51)*.048
      const stride=s*(.12+.083*d.bank)+flutter
      const forward=(.61+stride)*hang+(.22-.21*s)*swing-.07*dive
      const spread=s*(.28*dive+.09*hang+.102*swing)
      turn.setFromAxisAngle(xAxis,forward).multiply(bend.setFromAxisAngle(zAxis,spread))
      thigh.quaternion.premultiply(turn)
      rotate(knee,thigh.position);rotate(shin,thigh.position);rotate(foot,thigh.position)
      const flex=(.61+stride)*dive+(.51+.62*stride)*hang+.34*swing
      turn.setFromAxisAngle(xAxis,-flex)
      shin.quaternion.premultiply(turn);rotate(foot,knee.position)
      knee.quaternion.premultiply(bend.setFromAxisAngle(xAxis,-flex*.5))
    }
  }
  const thighAxis=new T.Vector3(),shinAxis=new T.Vector3(),hinge=new T.Vector3(),hingePole=new T.Vector3()
  const newAnkle=new T.Vector3(),newKnee=new T.Vector3(),span=new T.Vector3()
  const legTurn=turn.clone(),legFold=turn.clone()
  // Let the knees absorb the last metre per second. Lower the centre of
  // mass, then solve both two-link chains against their already planted
  // feet. Nothing is written to the player's capsule or movement input.
  function absorb(){
    const t=m.clock-m.landedAt,a=m.w.actor
    if(!a.grounded||a.held||a.riding||t<=0||t>=.4)return
    const load=ease(t/.13)*(1-ease((t-.13)/.27))
    turn.setFromAxisAngle(xAxis,-.166*load)
    bend.copy(turn).invert()
    shift.set(0,-.109*load,.101*load)
    for(const {s,thigh,knee,shin,foot} of sides){
      const base=thigh.position
      newAnkle.copy(foot.position).sub(shift).applyQuaternion(bend)
      const a=thighAxis.subVectors(knee.position,base).length()
      const b=shinAxis.subVectors(foot.position,knee.position).length()
      const d=span.subVectors(newAnkle,base).length()
      if(d<.01||a<.01||b<.01)continue
      span.normalize()
      const along=(a*a-b*b+d*d)/(2*d)
      // Blend out the native knee direction only under load. Otherwise
      // even a nearly straight, slightly turned leg can pop on frame one.
      hinge.copy(thighAxis).addScaledVector(span,-thighAxis.dot(span))
      hingePole.set(.14*s,0,-1);hingePole.addScaledVector(span,-hingePole.dot(span))
      hinge.normalize().lerp(hingePole.normalize(),ease(load*4)).normalize()
      newKnee.copy(base).addScaledVector(span,along).addScaledVector(hinge,Math.sqrt(Math.max(0,a*a-along*along)))
      legTurn.setFromUnitVectors(thighAxis.normalize(),hinge.subVectors(newKnee,base).normalize())
      legFold.setFromUnitVectors(shinAxis.normalize(),hinge.subVectors(newAnkle,newKnee).normalize())
      thigh.quaternion.premultiply(legTurn);shin.quaternion.premultiply(legFold)
      knee.quaternion.premultiply(legTurn.slerp(legFold,.5))
      knee.position.copy(newKnee);shin.position.copy(newKnee)
      foot.position.copy(newAnkle);foot.quaternion.premultiply(bend)
    }
    root.position.add(shift.applyQuaternion(root.quaternion))
    root.quaternion.multiply(turn)
  }
  function suspension(){
    canopy.position.fromArray(m.w.actor.p)
    canopy.rotation.set(0,m.descent.heading,0)
    canopy.updateWorldMatrix(true,false)
    harness.updateWorldMatrix(true,false)
    for(const {s,hand,palm,riser} of sides){
      hand.updateWorldMatrix(true,false)
      palm.set(-s*.012,-.062,-.006).applyMatrix4(hand.matrixWorld)
      riser.set(s*.18,1.376,.07).applyMatrix4(harness.matrixWorld)
      canopy.worldToLocal(palm);canopy.worldToLocal(riser)
    }
    art.inflate(canopy,m.descent,m.clock,sockets)
  }

  const nativePosition=new T.Vector3(),nativeRotation=cam.quaternion.clone(),aim=new T.Vector3()
  let heading=0,boom=1,last=-1
  function lens(alt:number){
    const a=m.w.actor,d=m.descent,still=v.reducedMotion,waiting=m.waiting
    const elapsed=waiting?0:Math.max(0,m.clock-m.flightAge)
    const exit=ease(elapsed/1.18),open=ease(d.inflation/.58)
    const tow=ease(d.inflation/.16)*(1-ease((d.inflation-.16)/.37))
    const low=ease(1-alt/25),land=m.airborne||waiting?0:ease(d.touch/.86)
    const handoff=mix(.38*low,1,land)
    // Look out past the pilot's brow. Follow the animated head during the
    // dive and line stretch, but leave the player's yaw and pitch in control.
    // The normal avatar renderer handles face and helmet cutaways.
    if(v.first&&!waiting){
      nativePosition.copy(cam.position);nativeRotation.copy(cam.quaternion)
      rig.head.getWorldPosition(aim)
      const dive=1-open,bank=still?0:d.bank
      cam.position.set(aim.x-.058*Math.sin(a.yaw),aim.y+.092-.065*dive,aim.z-.058*Math.cos(a.yaw))
      cam.rotation.set(clamp(a.pitch-.27*dive,-1.48,1.34),a.yaw,-.074*bank,'YXZ')
      cam.position.lerp(nativePosition,land)
      cam.quaternion.slerp(nativeRotation,land)
      const skyFov=mix(94,73,ease((cam.aspect-.54)/1.11))
      cam.fov=mix(skyFov+(still?0:4*dive-2.75*d.snatch),cam.fov,land)
      cam.updateProjectionMatrix();cam.updateMatrixWorld()
      return
    }
    const progress=clamp(m.flightAge/Math.max(.001,m.flightTime))
    const orbit=still?.57:.82-.27*ease(progress)
    // During inflation track beside the pilot so that the landing line
    // stays clear of the canopy. Ease back before passing into the trees.
    const wide=ease((cam.aspect-.57)/.9)
    const track=open*(1-low)
    const glide=still?0:(.15+.043*Math.sin(elapsed*.57)-.078*d.bank+.13*wide*open)*(1-low)
    heading+=wave(a.yaw+glide-orbit-m.line.yaw-heading)
    const angle=m.line.yaw+orbit+exit*heading
    const speed=clamp(d.sink/42)
    const flyingFov=still?56:57+speed*8-3*open-1.9*d.snatch
    const fov=mix(52,flyingFov,exit)
    // Keep the top of the fabric and the ankles inside the vertical safe
    // area. A narrow viewport needs extra room for the full wingspan.
    const narrow=clamp(.99/cam.aspect,1,2.55)
    const range=mix((18.6-1.9*ease(progress))*narrow,
      mix(5.6+.8*speed+1.25*tow,mix((12.85+.5*wide+.38*d.snatch)*narrow,5.65,low),open),exit)
    const tilt=mix(.63-.14*ease(progress),clamp(-a.pitch+.073-.044*open,.11,1.05),exit)
    const target=mix(.02,mix(1.03+.36*tow,3.11+.26*d.snatch,open)-1.69*low,exit)
    const lateral=glide*.82+(still?0:1.38*wide*track)
    const {x,y,z}=root.position
    const nativeFov=cam.fov
    nativePosition.copy(cam.position);nativeRotation.copy(cam.quaternion)
    const distance=range*Math.cos(tilt),sn=Math.sin(angle),cs=Math.cos(angle)
    // Early in the jump, stay on the same side of the aircraft and converge
    // to the pilot's back along an arc, never through the departing plane.
    aim.fromArray(a.p).lerp(shift.set(x,y,z),exit)
    aim.x+=cs*lateral;aim.y+=target;aim.z-=sn*lateral
    cam.position.set(aim.x+distance*sn,aim.y+range*Math.sin(tilt),aim.z+distance*cs)
    cam.lookAt(aim)
    if(!still)cam.rotateZ((-.026*d.bank+.014*Math.sin(2.7*elapsed)*d.snatch)*exit*(1-low))
    if(handoff){
      cam.position.lerp(nativePosition,handoff)
      cam.quaternion.slerp(nativeRotation,handoff)
    }
    if(!waiting&&alt<28&&handoff<1){
      const start:Vec=[x,y+1.4,z],end=cam.position.toArray()
      const eye=aim.fromArray(start),dist=Math.max(.001,cam.position.distanceTo(eye))
      // Look a fraction of a second down the incoming path. Start bringing
      // the boom in before touching a bough and ease out across short gaps.
      let limit=1
      for(let i=0;i<4;i++){
        const ahead=i*.098
        const from:Vec=[start[0]+a.v[0]*ahead,start[1]+a.v[1]*ahead,start[2]+a.v[2]*ahead]
        const to:Vec=[end[0]+a.v[0]*ahead,end[1]+a.v[1]*ahead,end[2]+a.v[2]*ahead]
        const hit=m.w.physics.castCamera(from,to,.17,['player'])
        if(hit)limit=Math.min(limit,clamp((hit.distance-.035)/dist+ahead*1.93))
        if(land>0)break
      }
      boom=Math.min(limit,boom+Math.max(0,m.clock-last)*.88)
      last=m.clock
      cam.position.lerp(eye,(1-boom)*(1-land))
      // The campus foliage shader restores opacity near the end of its
      // ray. A parachutist can be inside the crown, unlike a pedestrian.
      // Extend the sightline beyond their back until they clear the leaves.
      const reach=.38*ease((alt-1)/4)*(1-land)
      const point=cam.position
      v.landscape?.focus([x+reach*(x-point.x),y+1.19+reach*(y+1.19-point.y),z+reach*(z-point.z)],1.34-.75*land)
    }
    cam.fov=mix(fov,nativeFov,handoff)
    cam.updateProjectionMatrix();cam.updateMatrixWorld()
  }
  function frame(alt:number){
    const d=m.descent,landing=m.phase==='play'&&d.touch<1
    root.visible=!m.waiting
    harness.visible=(m.airborne||landing)&&!v.first
    for(const side of sides)side.band.visible=harness.visible
    canopy.visible=m.phase==='glide'||landing
    if(!m.waiting&&!m.airborne&&!landing)return
    if(m.airborne)pilot()
    lens(alt)
    if(landing){
      // A player can look across the flight path when touching down. Let
      // the shoulders unwind towards that gaze before drawing the launcher.
      root.rotation.y=d.heading+wave(root.rotation.y-d.heading)*ease(d.touch/.74)
      absorb()
    }
    if(canopy.visible)suspension()
  }
  function dispose(){
    v.activityPose=undefined;harness.removeFromParent()
    for(const side of sides)side.band.removeFromParent()
    root.visible=true
  }
  return {frame,dispose}
}
