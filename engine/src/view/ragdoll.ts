// SPDX-License-Identifier: MIT
import R from '@dimforge/rapier3d-compat'
import {Bone,Euler,Group,Matrix4,Mesh,Plane,Quaternion,SkinnedMesh,Vector3} from 'three'
import type {Vec} from '../content/schema'
import {clamp,xyz} from '../kernel/math'
import {DT,G,type TravelState} from '../kernel/protocol'
import type {World} from '../kernel/world'
import type {BodyRig} from './avatar/identity'
import {elapsed,getUpTicks,impactVelocity,standTick,type Impact} from '../systems/community/impact'
import {CONTACT_TICKS} from '../systems/strike'
import {bracePalm,reactPose,risePose} from './avatar/reaction'
import {FallShadows} from './avatar/fallShadows'
import {refreshFit,originalBind} from './atelier/frameRig'
import {parts,type Side} from './avatar/model'

export type RigTarget={
  root:Group
  rig:BodyRig
  digits?:readonly {bone:Bone;parent:Bone}[]
}

const GROUND_GROUP=(1<<16)|2
const BODY_GROUP=(2<<16)|3

type PartName='pelvis'|'chest'|'head'|'armL'|'armR'|'sleeveL'|'sleeveR'|'thighL'|'thighR'|'shinL'|'shinR'

const _v0=new Vector3(),_v1=new Vector3(),_v2=new Vector3(),_v3=new Vector3()
const _q0=new Quaternion(),_q1=new Quaternion(),_q2=new Quaternion()
const _mInv=new Matrix4()
const _up=new Vector3(0,1,0)
const _e0=new Euler()

const ease=(t:number)=>{const x=clamp(t);return x*x*(3-2*x)}

function withDigits(t:RigTarget){
  const mesh=t.rig.hip.parent
  if(t.digits||!(mesh instanceof SkinnedMesh))return t
  const {bones}=mesh.skeleton,bind=originalBind(mesh)
  // fitHands shares each finger's inverse bind matrix with its parent.
  // Extra skin joints must follow light reactions as well as full falls.
  const digits=bones.slice(parts.length).map((bone,i)=>{
    const parent=bind.findIndex((m,j)=>j<parts.length&&m.equals(bind[parts.length+i]))
    return {bone,parent:parent>=0&&parent<parts.length?bones[parent]:bone.name.endsWith('L')?t.rig.handL:t.rig.handR}
  })
  return {...t,digits}
}

/** Lightweight isolated 11-bone Rapier ragdoll attached to a flat BodyRig.
 * Runs in its own mini Rapier World with sampled ground/wall planes so it
 * never perturbs deterministic kernel physics or save snapshots. */
class RagdollInstance{
  private world:R.World
  private bodies={} as Record<PartName,R.RigidBody>
  private samples={} as Record<PartName,{p:Vector3;q:Quaternion;prev:Vector3;rot:Quaternion}>
  private parts:PartName[]=[]
  private floorBody:R.RigidBody
  private frames=0
  private landed=false
  private floorY=0
  private readonly flexors:{joint:R.RevoluteImpulseJoint;arm:boolean}[]=[]
  private readonly sockets:{a:R.RigidBody;b:R.RigidBody;limit:number;inertia:number}[]=[]
  private readonly lengths:{pelvis:number;chest:number;head:number;arm:number;sleeve:number;thigh:number;shin:number}
  private readonly culled:Array<{mesh:Mesh;prev:boolean}>=[]
  private readonly savedBoneScale=new Map<Bone,Vector3>()
  private readonly extraDigits:Array<{bone:Bone;parent:Bone}>=[]
  private readonly arcs=new Map<Bone,Quaternion>()
  private readonly bends=new Map<Bone,Vector3>()
  private shown=0
  private readonly boot={L:new Quaternion(),R:new Quaternion()}
  private readonly backward:number
  private readonly shadows?:FallShadows
  private disposed=false

  constructor(
    private readonly w:World,
    readonly target:RigTarget,
    impulse:Vec,
    private readonly origin:Vec,
    private readonly side:number
  ){
    this.world=new R.World({x:0,y:-G,z:0})
    this.world.timestep=DT
    this.world.numSolverIterations=10
    this.world.numInternalPgsIterations=2

    const {root,rig}=target
    root.updateMatrixWorld(true)

    // Measure actual live bone lengths (accounts for resident height/build scaling).
    const motion=new Vector3(...origin).sub(root.getWorldPosition(new Vector3()))
    const worldPos=(b:Bone,out:Vector3)=>out.copy(b.position).applyMatrix4(root.matrixWorld).add(motion)
    const sy=Math.max(.75,Math.abs(root.scale.y))
    const pHip=worldPos(rig.hip,new Vector3())
    const pThorax=worldPos(rig.thorax,new Vector3())
    const pNeck=worldPos(rig.neck,new Vector3())
    const pArmL=worldPos(rig.armL,new Vector3()),pElbL=worldPos(rig.elbowL,new Vector3()),pHandL=worldPos(rig.handL,new Vector3())
    const pThighL=worldPos(rig.thighL,new Vector3()),pKneeL=worldPos(rig.kneeL,new Vector3()),pFootL=worldPos(rig.footL,new Vector3())

    this.lengths={
      pelvis:clamp(pHip.distanceTo(pThorax),.18,.34),
      chest:clamp(pThorax.distanceTo(pNeck),.22,.38),
      head:.18*sy,
      arm:clamp(pArmL.distanceTo(pElbL),.20,.34),
      sleeve:clamp(pElbL.distanceTo(pHandL),.19,.32),
      thigh:clamp(pThighL.distanceTo(pKneeL),.32,.50),
      shin:clamp(pKneeL.distanceTo(pFootL),.30,.48)
    }

    // Prevent tight root bounding spheres from culling a ragdoll that tumbles away.
    root.traverse(o=>{
      if(o instanceof Mesh){
        this.culled.push({mesh:o,prev:o.frustumCulled})
        o.frustumCulled=false
      }
    })

    // Save initial bone scales so stretch from IK doesn't distort ragdoll capsules.
    for(const b of Object.values(rig))this.savedBoneScale.set(b,b.scale.clone())

    // Resolve any extra articulated finger bones so fingertips stay glued during ragdoll.
    this.extraDigits.push(...(withDigits(target).digits??[]))

    // Build ground plane collider at sampled campus support.
    const floor=this.sampleFloor(origin)
    this.floorY=floor.p[1]
    this.floorBody=this.world.createRigidBody(
      R.RigidBodyDesc.kinematicPositionBased().setTranslation(floor.p[0],floor.p[1]-.25,floor.p[2]).setRotation(floor.q)
    )
    this.world.createCollider(
      R.ColliderDesc.cuboid(14,.25,14).setFriction(.84).setRestitution(.035).setCollisionGroups(GROUND_GROUP),
      this.floorBody
    )

    // Copy nearby solid architecture at its actual angle and extent. A
    // curb is not an infinite wall. Avoid the actor and trigger volumes.
    // The sampled support plane covers the streamed terrain mesh.
    const obstacles:R.ColliderDesc[]=[]
    w.physics.world.collidersWithAabbIntersectingAabb(xyz(origin),{x:4.8,y:2.6,z:4.8},c=>{
      if(!c.isEnabled()||c.isSensor()||c.parent()&&!c.parent()!.isFixed()||
        c.shapeType()===R.ShapeType.TriMesh||c.shapeType()===R.ShapeType.HeightField)return true
      const pos=c.translation()
      obstacles.push(new R.ColliderDesc(c.shape).setTranslation(pos.x,pos.y,pos.z).setRotation(c.rotation())
        .setFriction(.72).setRestitution(.05).setCollisionGroups(GROUND_GROUP))
      return obstacles.length<96
    })
    for(const desc of obstacles)this.world.createCollider(desc)

    const rootWorldQ=new Quaternion()
    root.getWorldQuaternion(rootWorldQ)

    const spawnPart=(name:PartName,bone:Bone,offsetY:number,halfH:number,radius:number,mass:number,velScale=1)=>{
      const pos=worldPos(bone,new Vector3())
      const rot=rootWorldQ.clone().multiply(bone.quaternion)
      pos.add(new Vector3(0,offsetY,0).applyQuaternion(rot))
      const desc=R.RigidBodyDesc.dynamic()
        .setTranslation(pos.x,Math.max(floor.p[1]+radius+.03,pos.y),pos.z)
        .setRotation({x:rot.x,y:rot.y,z:rot.z,w:rot.w})
        .setLinearDamping(1.48)
        .setAngularDamping(1.72)
        .setCcdEnabled(true)
      const body=this.world.createRigidBody(desc)
      this.world.createCollider(
        R.ColliderDesc.capsule(Math.max(.02,halfH),radius)
          .setMass(mass)
          .setFriction(.72)
          .setRestitution(.045)
          .setCollisionGroups(BODY_GROUP),
        body
      )
      body.setLinvel({x:impulse[0]*velScale*.7,y:impulse[1]*velScale*.76,z:impulse[2]*velScale*.7},true)
      this.bodies[name]=body
      this.parts.push(name)
      this.samples[name]={p:new Vector3(),q:new Quaternion(),prev:new Vector3(),rot:new Quaternion()}
      return body
    }

    const L=this.lengths
    // Torso/head bones point +Y UP from bone origin -> capsule center at +L/2.
    const pelvis=spawnPart('pelvis',rig.hip,L.pelvis*.45,L.pelvis*.32,.135*sy,14,1.0)
    const chest=spawnPart('chest',rig.thorax,L.chest*.50,L.chest*.34,.139*sy,18,1.18)
    const head=spawnPart('head',rig.head,L.head*.50,L.head*.18,.117*sy,4.5,1.20)

    // Limb bones point -Y DOWN from proximal joint -> capsule center at -L/2.
    const armL=spawnPart('armL',rig.armL,-L.arm*.50,L.arm*.34,.046*sy,2.2,1.15)
    const armR=spawnPart('armR',rig.armR,-L.arm*.50,L.arm*.34,.046*sy,2.2,1.15)
    const sleeveL=spawnPart('sleeveL',rig.sleeveL,-L.sleeve*.50,L.sleeve*.34,.039*sy,1.6,1.22)
    const sleeveR=spawnPart('sleeveR',rig.sleeveR,-L.sleeve*.50,L.sleeve*.34,.039*sy,1.6,1.22)
    const thighL=spawnPart('thighL',rig.thighL,-L.thigh*.50,L.thigh*.34,.068*sy,6.8,.88)
    const thighR=spawnPart('thighR',rig.thighR,-L.thigh*.50,L.thigh*.34,.068*sy,6.8,.88)
    const shinL=spawnPart('shinL',rig.shinL,-L.shin*.50,L.shin*.34,.052*sy,4.2,.75)
    const shinR=spawnPart('shinR',rig.shinR,-L.shin*.50,L.shin*.34,.052*sy,4.2,.75)

    // Add realistic tumble torque perpendicular to impact direction.
    const hSpeed=Math.hypot(impulse[0],impulse[2])
    const facing=new Vector3(0,0,1).applyQuaternion(rootWorldQ)
    this.backward=ease((facing.x*impulse[0]+facing.z*impulse[2])/Math.max(.2,hSpeed*.72))
    if(hSpeed>.2){
      const rightX=impulse[2]/hSpeed,rightZ=-impulse[0]/hSpeed
      const tumble=clamp(hSpeed*.76,2.4,5.2)
      chest.setAngvel({x:rightX*tumble,y:side*.88,z:rightZ*tumble},true)
      pelvis.setAngvel({x:rightX*tumble*.75,y:side*.51,z:rightZ*tumble*.75},true)
      head.setAngvel({x:rightX*tumble*1.1,y:0,z:rightZ*tumble*1.1},true)
    }

    // Wire 10 anatomical joints (spherical for ball sockets, limited revolute for elbows & knees).
    const spherical=(a:R.RigidBody,b:R.RigidBody,ax:number,ay:number,az:number,bx:number,by:number,bz:number)=>{
      const j=R.JointData.spherical({x:ax,y:ay,z:az},{x:bx,y:by,z:bz})
      this.world.createImpulseJoint(j,a,b,true).setContactsEnabled(false)
      const neck=b===head,waist=b===chest,leg=b===thighL||b===thighR
      this.sockets.push({a,b,limit:waist?.65:neck?.49:leg?1.42:2.18,inertia:waist?.34:neck?.039:leg?.124:.026})
    }
    const hinge=(a:R.RigidBody,b:R.RigidBody,ax:number,ay:number,az:number,bx:number,by:number,bz:number,lo:number,hi:number)=>{
      const j=R.JointData.revolute({x:ax,y:ay,z:az},{x:bx,y:by,z:bz},{x:1,y:0,z:0})
      // Rapier JS 0.19 only honours these settings on the live joint.
      const joint=this.world.createImpulseJoint(j,a,b,true) as R.RevoluteImpulseJoint
      joint.setContactsEnabled(false)
      joint.setLimits(lo,hi)
      joint.configureMotorModel(R.MotorModel.AccelerationBased)
      this.flexors.push({joint,arm:lo===0})
    }

    // Waist & Neck
    spherical(pelvis,chest,0,L.pelvis*.55,0,0,-L.chest*.50,0)
    spherical(chest,head,0,L.chest*.50+.076*sy,0,0,-L.head*.50,0)

    // Shoulders & Elbows (elbows flex forward around +X: [0, 2.35])
    const shoulderX=clamp(pArmL.distanceTo(pThorax)*.665,.14,.238)
    spherical(chest,armL,-shoulderX,L.chest*.30,0,0,L.arm*.50,0)
    spherical(chest,armR,shoulderX,L.chest*.30,0,0,L.arm*.50,0)
    hinge(armL,sleeveL,0,-L.arm*.50,0,0,L.sleeve*.50,0,0,2.35)
    hinge(armR,sleeveR,0,-L.arm*.50,0,0,L.sleeve*.50,0,0,2.35)

    // Hips & Knees (knees bend backward around +X: [-2.25, 0])
    const hipX=.092*Math.abs(root.scale.x)
    spherical(pelvis,thighL,-hipX,-L.pelvis*.42,0,0,L.thigh*.50,0)
    spherical(pelvis,thighR,hipX,-L.pelvis*.42,0,0,L.thigh*.50,0)
    hinge(thighL,shinL,0,-L.thigh*.50,0,0,L.shin*.50,0,-2.25,0)
    hinge(thighR,shinR,0,-L.thigh*.50,0,0,L.shin*.50,0,-2.25,0)
    // Include the distal masses in the collision envelope. A capsule
    // ending at the wrist or ankle would bury the palm or toe in a fall.
    for(const k of ['L','R'] as const){
      this.world.createCollider(R.ColliderDesc.ball(.072*sy).setTranslation(0,-L.thigh*.50,0)
        .setMass(.44).setFriction(.76).setCollisionGroups(BODY_GROUP),this.bodies[`thigh${k}`])
      this.world.createCollider(R.ColliderDesc.ball(.065*sy).setTranslation(0,-L.sleeve*.5-.063*sy,0)
        .setMass(.42).setFriction(.79).setCollisionGroups(BODY_GROUP),this.bodies[`sleeve${k}`])
      // A bracing leg can be bent while its sole is still flat. Retain the
      // ankle angle on the collider and skin together so spawning a fall
      // cannot drive both toes under the floor and kick the feet upward.
      const shin=this.bodies[`shin${k}`].rotation()
      const boot=this.boot[k].set(shin.x,shin.y,shin.z,shin.w).invert()
        .multiply(rootWorldQ).multiply(rig[`foot${k}`].quaternion).normalize()
      const sole=new Vector3(0,-.05*sy,-.084*sy).applyQuaternion(boot)
      this.world.createCollider(R.ColliderDesc.cuboid(.052*sy,.048*sy,.144*sy)
        .setTranslation(sole.x,sole.y-L.shin*.5,sole.z).setRotation(boot)
        .setMass(.86).setFriction(.86).setCollisionGroups(BODY_GROUP),this.bodies[`shin${k}`])
    }
    if(typeof document!=='undefined')this.shadows=new FallShadows(root)
    this.sampleBodies()
  }

  private sampleBodies(){
    for(const name of this.parts){
      const b=this.bodies[name],s=this.samples[name],p=b.translation(),q=b.rotation()
      s.prev.copy(s.p);s.rot.copy(s.q)
      s.p.set(p.x,p.y,p.z);s.q.set(q.x,q.y,q.z,q.w)
    }
  }

  private sampleFloor(at:Vec){
    const probed=this.w.physics.probe([at[0],at[1]+.095,at[2]]).support
    const hit=probed??this.w.physics.support(at,.04,5.5,['player'])
    const y=hit?.y??(this.w.physics.stream?.data.height(at[0],at[2])??0)
    const q=new Quaternion()
    if(probed?.normal){
      const n=new Vector3(...probed.normal).normalize()
      if(n.y>.4)q.setFromUnitVectors(_up,n)
    }
    return {p:[at[0],y,at[2]] as Vec,q:{x:q.x,y:q.y,z:q.z,w:q.w}}
  }

  // A planted shoe, a hand bracing, or contact between two of our own
  // capsules should not cause the sound of a torso striking the ground.
  private landing(){
    for(const body of [this.bodies.pelvis,this.bodies.chest]){
      const collider=body.collider(0)
      let impulse=0
      this.world.contactPairsWith(collider,other=>{
        if(other.parent()?.isDynamic())return
        this.world.contactPair(collider,other,m=>{
          if(Math.abs(m.normal().y)<.48)return
          for(let i=0;i<m.numContacts();i++)impulse+=m.contactImpulse(i)
        })
      })
      if(impulse<8)continue
      this.landed=true
      const {x,y,z}=body.translation()
      return {at:[x,y,z] as Vec,age:this.frames,impulse}
    }
  }

  // A short brace, release on impact and weak passive resistance at rest.
  // Rapier exposes no angular motor on a spherical joint here. Apply equal
  // and opposite bounded torques to keep the neck, waist and hips in range.
  private brace(){
    const active=1-ease((this.frames-14)/28)
    const reach=this.backward*(1-ease((this.frames-44)/30))
    if(this.frames%4===0&&this.frames<=44)for(const {joint,arm} of this.flexors){
      const bend=arm?.31+.69*active:-.17-.52*active
      joint.configureMotorPosition(bend,6+56*active,2.5+8*active)
    }
    for(const {a,b,limit,inertia} of this.sockets){
      const qr=a.rotation(),qs=b.rotation()
      const q=_q0.set(qs.x,qs.y,qs.z,qs.w).multiply(_q1.set(-qr.x,-qr.y,-qr.z,qr.w))
      const angle=2*Math.acos(clamp(Math.abs(q.w),0,1))
      const va=a.angvel(),vb=b.angvel()
      const turn=_v0.set(q.x,q.y,q.z).normalize().multiplyScalar(q.w<0?-1:1)
      const spring=angle*(2+active*14)+Math.max(0,angle-limit)*248
      const torque=_v1.set(va.x-vb.x,va.y-vb.y,va.z-vb.z)
        .multiplyScalar(3.6+active*4+(angle>limit?10:0)).addScaledVector(turn,-spring)
        .clampLength(0,195).multiplyScalar(inertia*DT)
      // Keep one elbow out to catch the fall and the other arm forward.
      // Drive the direction only, letting the shoulder twist on contact.
      if(reach>0&&(b===this.bodies.armL||b===this.bodies.armR)){
        const sign=b===this.bodies.armL?-1:1,bracing=sign===this.side
        const arm=_v2.set(0,-1,0).applyQuaternion(_q2.set(qs.x,qs.y,qs.z,qs.w))
        const aim=_v3.set(sign*(bracing?.78:.55),-1,bracing?-.32:-.77).normalize()
          .applyQuaternion(_q2.set(qr.x,qr.y,qr.z,qr.w))
        const correction=turn.set(va.x-vb.x,va.y-vb.y,va.z-vb.z).multiplyScalar(10)
          .addScaledVector(arm.cross(aim),155).clampLength(0,167)
        torque.addScaledVector(correction,reach*.118*DT)
      }
      b.applyTorqueImpulse(torque,true)
      a.applyTorqueImpulse(torque.negate(),true)
    }
  }

  advance(age:number){
    if(this.disposed)return
    // Clocked by simulation ticks. A skipped render cannot shorten a fall.
    let contact
    const end=Math.ceil(age)
    while(this.frames<end){
      if(this.frames%3===0){
        const p=this.bodies.pelvis.translation()
        const floor=this.sampleFloor([p.x,this.floorY,p.z])
        // Limit movement of the supporting plane to avoid launching limbs
        // when passing a stair edge. Static geometry handles actual risers.
        this.floorY+=clamp(floor.p[1]-this.floorY,-.07,.038)
        const {x,y,z,w}=floor.q
        const n=_v2.set(0,1,0).applyQuaternion(_q2.set(x,y,z,w))
        const dy=((p.x-this.origin[0])*n.x+(p.z-this.origin[2])*n.z-.25)/Math.max(.4,n.y)
        this.floorBody.setNextKinematicTranslation({x:this.origin[0],y:this.floorY+dy,z:this.origin[2]})
        this.floorBody.setNextKinematicRotation(floor.q)
      }
      this.brace()
      this.world.step()
      this.frames++
      // Keep the two endpoints around the display time, including when the
      // renderer skipped several simulation steps. Never resimulate a frame.
      if(this.frames>=end-1)this.sampleBodies()
      if(!this.landed&&!contact)contact=this.landing()
    }
    return contact
  }

  /** Blend the solved ragdoll world transforms into the character's flat BodyRig.
   * blend=1 is full ragdoll; blending 1->0 smoothly stands the character back up. */
  apply(blend:number,age:number){
    if(this.shadows)this.shadows.group.visible=blend>.001
    if(this.disposed||blend<=.001)return
    const {root,rig}=this.target
    root.updateMatrixWorld(true)
    _mInv.copy(root.matrixWorld).invert()
    const rootWorldQ=new Quaternion()
    root.getWorldQuaternion(rootWorldQ)
    const invRootQ=rootWorldQ.clone().invert()
    const w=clamp(blend)
    const L=this.lengths
    const alpha=clamp(age+1-this.frames)

    const readBody=(name:PartName,offsetY:number,posOut:Vector3,quatOut:Quaternion)=>{
      const s=this.samples[name]
      quatOut.slerpQuaternions(s.rot,s.q,alpha)
      posOut.lerpVectors(s.prev,s.p,alpha).add(_v3.set(0,offsetY,0).applyQuaternion(quatOut))
      posOut.applyMatrix4(_mInv)
      quatOut.premultiply(invRootQ)
    }

    // The skin uses a flat palette. During get-up interpolate each joint
    // in its parent's frame, then rebuild the chain. Interpolating world
    // positions independently can halve a forearm as it turns past 120°.
    const joints=new Map<Bone,{a:Vector3;b:Vector3;qa:Quaternion;qb:Quaternion}>()
    const blendBone=(bone:Bone,p:Vector3,q:Quaternion,parent?:Bone)=>{
      if(w>=.999){
        bone.position.copy(p)
        bone.quaternion.copy(q)
        bone.scale.set(1,1,1)
      }else{
        const a=bone.position.clone(),qa=bone.quaternion.clone().invert()
        joints.set(bone,{a,b:p.clone(),qa,qb:q.clone().invert()})
        const frame=parent&&joints.get(parent)
        if(parent&&frame){
          const local=p.clone().sub(frame.b).applyQuaternion(frame.qb)
          bone.position.sub(frame.a).applyQuaternion(frame.qa).lerp(local,w)
            .applyQuaternion(parent.quaternion).add(parent.position)
        }else bone.position.lerp(p,w)
        // An animated endpoint can turn through 180° relative to a resting
        // body. Preserve the chosen arc across draws while either moves.
        const delta=qa.clone().multiply(q)
        let prior=this.arcs.get(bone)
        if((prior?delta.dot(prior):delta.w)<0)delta.set(-delta.x,-delta.y,-delta.z,-delta.w)
        if(prior)prior.copy(delta)
        else this.arcs.set(bone,delta.clone())
        const half=Math.acos(clamp(delta.w,-1,1))
        if(half>1e-6&&half<Math.PI-1e-6){
          const scale=Math.sin(w*half)/Math.sin(half)
          bone.quaternion.multiply(delta.set(delta.x*scale,delta.y*scale,delta.z*scale,Math.cos(w*half)))
        }else bone.quaternion.slerp(q,w)
        const saved=this.savedBoneScale.get(bone)
        if(saved)bone.scale.lerpVectors(saved,_v3.set(1,1,1),w)
      }
    }

    // 1. Torso & head chain
    const hipP=new Vector3(),hipQ=new Quaternion()
    readBody('pelvis',-L.pelvis*.45,hipP,hipQ)
    blendBone(rig.hip,hipP,hipQ)
    // Sit up over the planted hand before driving the pelvis upward.
    rig.hip.position.y+=(hipP.y-rig.hip.position.y)*.66*w
    blendBone(rig.spine,hipP,hipQ,rig.hip)

    const thoraxP=new Vector3(),thoraxQ=new Quaternion()
    readBody('chest',-L.chest*.50,thoraxP,thoraxQ)
    blendBone(rig.thorax,thoraxP,thoraxQ,rig.hip)

    const headP=new Vector3(),headQ=new Quaternion()
    readBody('head',-L.head*.50,headP,headQ)

    const neckP=thoraxP.clone().lerp(headP,.78)
    const neckQ=thoraxQ.clone().slerp(headQ,.45)
    blendBone(rig.neck,neckP,neckQ,rig.thorax)
    blendBone(rig.head,headP,headQ,rig.thorax)

    // The gravity solver owns both endpoints of the transition. Its
    // interpolated arc can still dip a knee or the toe under the floor.
    // Rotate a segment about its proximal joint, preserving its length.
    const bed=this.floorBody.translation(),rotation=this.floorBody.rotation()
    const normal=_up.clone().applyQuaternion(new Quaternion(rotation.x,rotation.y,rotation.z,rotation.w))
    const floor=new Plane().setFromNormalAndCoplanarPoint(normal,new Vector3(bed.x,bed.y,bed.z).addScaledVector(normal,.25))
      .applyMatrix4(_mInv)
    // Follow the same bend around the limb axis. Near a straight leg or
    // vertical forearm, the projected pose alone can reverse in a tick.
    const ticks=Math.max(0,age-this.shown)
    this.shown=age
    const guide=(bone:Bone,v:Vector3,axis:Vector3,rad:number,up?:Vector3,min=-1)=>{
      let prior=this.bends.get(bone)
      if(!prior){prior=new Vector3();this.bends.set(bone,prior)}
      const ready=w<.999&&prior.projectOnPlane(axis).lengthSq()>1e-8
      if(ready)prior.normalize()
      const ref=up??(ready?prior:v)
      const tangent=axis.clone().cross(ref)
      const angle=(d:Vector3)=>Math.atan2(tangent.dot(d),ref.dot(d))
      // Knee clearance leaves only an arc of the circle above ground.
      const cap=Math.acos(min)
      const from=ready?clamp(angle(prior),-cap,cap):0
      const want=angle(v)
      let dest=clamp(want,-cap,cap)
      if(ready){
        if(min<=-1)dest=from+Math.atan2(Math.sin(want-from),Math.cos(want-from))
        else if(Math.abs(want)>cap&&Math.abs(from-want)>Math.PI)dest=Math.sign(from)*cap
        const max=ticks*.035/Math.max(.09,rad)
        dest=from+clamp(dest-from,-max,max)
      }
      v.copy(ref).multiplyScalar(Math.cos(dest)).addScaledVector(tangent,Math.sin(dest))
      prior.copy(v)
    }
    const lift=(base:Bone,end:Bone,clearance:number)=>{
      const gap=clearance-floor.distanceToPoint(end.position)
      // Soften the first and last centimetre of floor contact.
      const soft=.055*ease((1-w)/.09)
      const pad=soft>0?soft*.25*Math.max(0,1-Math.abs(gap)/soft)**2:0
      const need=(Math.max(0,gap)+pad)*ease(w/.075)
      if(need<=0&&w>=.999)return
      const dir=end.position.clone().sub(base.position),length=dir.length()
      const n=floor.normal,y=n.dot(dir),height=Math.min(y+need,length-.000001)
      const raised=dir.clone().addScaledVector(n,-y)
      if(raised.lengthSq()<1e-7)raised.set(0,0,-1).projectOnPlane(n)
      const radius=Math.sqrt(Math.max(0,length*length-height*height))
      if(w<.999)guide(base,raised.normalize(),n,radius)
      raised.setLength(radius).addScaledVector(n,height)
      const turn=new Quaternion().setFromUnitVectors(dir.clone().normalize(),raised.clone().normalize())
      base.quaternion.premultiply(turn)
      const move=raised.sub(dir)
      end.position.add(move)
      return move
    }
    // The calf can pass through vertical during a rise. Projecting its
    // endpoint onto a circle about the knee flips an ankle across the
    // body there. Move the sole first and solve the two links together.
    const supportLeg=(thigh:Bone,knee:Bone,shin:Bone,ankle:Bone,plant:Vector3,foot:Vector3,clearance:number,s:number)=>{
      const n=floor.normal,hip=thigh.position
      const top=shin.position.clone().sub(hip),bottom=ankle.position.clone().sub(shin.position)
      const a=top.length(),b=bottom.length()
      if(a<.05||b<.05)return
      // Leave space for a folded knee until the pelvis is above the foot.
      const target=plant.lerp(foot,w+.67*w*(1-w))
      const rise=1-w
      // Recover along the ground, with a small alternating heel release.
      const lift=s===this.side?.023*Math.sin(Math.PI*rise)**2:0
      const shift=clearance+lift-floor.distanceToPoint(target)
      const need=shift*(shift<0?ease((rise-.04)/.29):1)*ease(w/.093)
      if(!need&&w>=.999){this.bends.delete(thigh);return}
      target.addScaledVector(n,need)
      const axis=target.sub(hip)
      const span=clamp(axis.length(),Math.abs(a-b)+.0001,a+b-.0001)
      if(axis.lengthSq()<1e-8)return
      axis.normalize()
      const along=(a*a-b*b+span*span)/(2*span)
      const radius=Math.sqrt(Math.max(0,a*a-along*along))
      const pole=top.clone().projectOnPlane(axis)
      // The animated bend disambiguates a straight leg. Keep it in the
      // character's local frame, even when the torso faces away from view.
      const ahead=new Vector3(.24*s,0,-1).projectOnPlane(axis).normalize()
      const ready=Math.sin(Math.PI*rise)
      pole.addScaledVector(ahead,.03*(1-ease(pole.length()/.06))+.31*ready*ready)
      if(pole.lengthSq()<1e-9)pole.copy(ahead)
      pole.normalize()
      const axisPoint=hip.clone().addScaledVector(axis,along)
      const up=n.clone().projectOnPlane(axis),reach=up.length()*radius
      const min=reach>1e-6?clamp((.081-floor.distanceToPoint(axisPoint))/reach,-1,1):-1
      guide(thigh,pole,axis,radius,reach>1e-6?up.normalize():undefined,min)
      shin.position.copy(axisPoint).addScaledVector(pole,radius)
      ankle.position.copy(hip).addScaledVector(axis,span)
      thigh.quaternion.premultiply(new Quaternion().setFromUnitVectors(top.normalize(),shin.position.clone().sub(hip).normalize()))
      shin.quaternion.premultiply(new Quaternion().setFromUnitVectors(bottom.normalize(),ankle.position.clone().sub(shin.position).normalize()))
      knee.position.copy(shin.position)
      knee.quaternion.slerpQuaternions(thigh.quaternion,shin.quaternion,.5)
    }
    // 2. Arms & legs (both sides)
    for(const k of ['L','R'] as Side[]){
      const s=k==='L'?-1:1

      // Upper arm + shoulder
      const armP=new Vector3(),armQ=new Quaternion()
      readBody(`arm${k}` as PartName,L.arm*.50,armP,armQ)
      blendBone(rig[`arm${k}`],armP,armQ,rig.thorax)
      blendBone(rig[`shoulder${k}`],armP,_q0.slerpQuaternions(thoraxQ,armQ,.5),rig.thorax)

      // Forearm + elbow + wrist + hand + relaxed curled fingers
      const slvP=new Vector3(),slvQ=new Quaternion()
      readBody(`sleeve${k}` as PartName,L.sleeve*.50,slvP,slvQ)
      blendBone(rig[`sleeve${k}`],slvP,slvQ,rig[`arm${k}`])
      blendBone(rig[`elbow${k}`],slvP,_q0.slerpQuaternions(armQ,slvQ,.5),rig[`arm${k}`])

      const wristP=new Vector3(),wristQ=new Quaternion()
      readBody(`sleeve${k}` as PartName,-L.sleeve*.50,wristP,wristQ)
      blendBone(rig[`wrist${k}`],wristP,wristQ,rig[`sleeve${k}`])
      blendBone(rig[`hand${k}`],wristP,wristQ,rig[`sleeve${k}`])

      const fingerP=_v0.set(0,-.081,0).applyQuaternion(wristQ).add(wristP)
      const fingerQ=_q0.copy(wristQ).multiply(_q1.setFromEuler(_e0.set(0,0,-s*.38)))
      blendBone(rig[`fingers${k}`],fingerP,fingerQ,rig[`hand${k}`])
      const tipP=_v1.set(0,-.033,0).applyQuaternion(fingerQ).add(fingerP)
      const tipQ=_q2.copy(fingerQ).multiply(_q1.setFromEuler(_e0.set(0,0,-s*.45)))
      blendBone(rig[`tips${k}`],tipP,tipQ,rig[`fingers${k}`])
      const upper=rig[`arm${k}`],lower=rig[`sleeve${k}`],elbow=rig[`elbow${k}`]
      const palm=rig[`hand${k}`],fingers=rig[`fingers${k}`],tips=rig[`tips${k}`]
      if(s===this.side&&w<.999)bracePalm(rig,k,wristP,floor,1-w)
      const elbowLift=lift(upper,lower,.053)
      const translateHand=(d:Vector3)=>{
        palm.position.add(d);fingers.position.add(d);tips.position.add(d)
      }
      if(elbowLift){
        elbow.position.copy(lower.position)
        rig[`wrist${k}`].position.add(elbowLift)
        translateHand(elbowLift)
      }
      const depth=floor.distanceToPoint(palm.position)
      const support=Math.max(.046,depth-floor.distanceToPoint(fingers.position)+.043,
        depth-floor.distanceToPoint(tips.position)+.062)
      const palmLift=lift(lower,rig[`wrist${k}`],support)
      if(palmLift)translateHand(palmLift)
      if(elbowLift||palmLift)elbow.quaternion.slerpQuaternions(upper.quaternion,lower.quaternion,.5)

      // Thigh + knee + shin + foot
      const thighP=new Vector3(),thighQ=new Quaternion()
      readBody(`thigh${k}` as PartName,L.thigh*.50,thighP,thighQ)
      blendBone(rig[`thigh${k}`],thighP,thighQ,rig.hip)

      const shinP=new Vector3(),shinQ=new Quaternion()
      readBody(`shin${k}` as PartName,L.shin*.50,shinP,shinQ)
      blendBone(rig[`shin${k}`],shinP,shinQ,rig[`thigh${k}`])
      blendBone(rig[`knee${k}`],shinP,_q0.slerpQuaternions(thighQ,shinQ,.5),rig[`thigh${k}`])

      const footP=new Vector3(),footQ=new Quaternion()
      readBody(`shin${k}` as PartName,-L.shin*.50,footP,footQ)
      footQ.multiply(this.boot[k])
      const plant=rig[`foot${k}`].position.clone()
      blendBone(rig[`foot${k}`],footP,footQ,rig[`shin${k}`])
      const thigh=rig[`thigh${k}`],shin=rig[`shin${k}`],ankle=rig[`foot${k}`]
      const knee=rig[`knee${k}`]
      const sole=floor.normal.clone().applyQuaternion(ankle.quaternion.clone().invert())
      const heel=.099*sole.y-.038*sole.z,front=.082*sole.y+.232*sole.z
      supportLeg(thigh,knee,shin,ankle,plant,footP,Math.max(.049,heel,front)+.051*Math.abs(sole.x)+.009,s)
    }

    this.shadows?.update(rig,floor,w)
    if(this.extraDigits.length){
      for(const {bone,parent} of this.extraDigits){
        bone.position.copy(parent.position)
        bone.quaternion.copy(parent.quaternion)
      }
    }
  }

  dispose(){
    if(this.disposed)return
    this.disposed=true
    for(const {mesh,prev} of this.culled)mesh.frustumCulled=prev
    for(const [bone,scale] of this.savedBoneScale)bone.scale.copy(scale)
    this.shadows?.dispose()
    this.world.free()
  }
}

type Entry={start:number;until?:number;rig:RagdollInstance;cancel?:number}
type Backup={bone:Bone;position:Vector3;quaternion:Quaternion;scale:Vector3}

/** Only gameplay state can begin or extend a reaction. Do not replay old
 * events on load. The bones feed no pose data back into the kernel. */
export class RagdollManager{
  onLanding?:(tick:number,at:Vec,impulse:number)=>void
  private player?:Entry
  private npcs=new Map<string,Entry>()
  private reactions=new Map<string,{current:Impact;previous?:Impact}>()
  private before:Backup[]=[]
  private skins=new Set<SkinnedMesh>()
  private count=0
  private last=-1
  private state?:TravelState
  private epoch=-1
  private pivot?:Vec
  constructor(private readonly w:World){}

  playerPivot():Vec|undefined{return this.pivot}

  // An idle resident may skip a render. Restore the unmodified animation
  // pose before sampling it again so repeated renders cannot accumulate IK.
  restorePose(){
    for(let i=0;i<this.count;i++){
      const {bone,position,quaternion,scale}=this.before[i]
      bone.position.copy(position);bone.quaternion.copy(quaternion);bone.scale.copy(scale)
    }
    for(const skin of this.skins)refreshFit(skin)
    this.skins.clear();this.count=0
  }
  private remember(t:RigTarget){
    if(t.rig.hip.parent instanceof SkinnedMesh)this.skins.add(t.rig.hip.parent)
    const save=(bone:Bone)=>{
      const entry=this.before[this.count]??(this.before[this.count]={bone,position:new Vector3(),quaternion:new Quaternion(),scale:new Vector3()})
      this.count++;entry.bone=bone
      entry.position.copy(bone.position);entry.quaternion.copy(bone.quaternion);entry.scale.copy(bone.scale)
    }
    for(const bone of Object.values(t.rig))save(bone)
    for(const {bone} of t.digits??[])save(bone)
  }

  private show(entry:Entry,age:number,left:number,side:number){
    const instance=entry.rig
    const hit=instance.advance(age)
    // Restoring a checkpoint may reconstruct the fall in a single draw.
    // Keep past impacts silent and preserve the original tick for playback.
    if(hit&&age-hit.age<12&&left>=getUpTicks)
      this.onLanding?.(this.last-age+hit.age,hit.at,hit.impulse)
    if(left<getUpTicks)risePose(instance.target,left,side)
    instance.apply(ease((left-16)/(getUpTicks-16)),age)
  }
  private begin(s:TravelState){
    // Presentation.at creates a fresh shallow copy on every fractional
    // frame. Only the authoritative world or a load can replace the timeline.
    if(this.state!==this.w.state||this.epoch!==this.w.events.epoch||this.last>s.tick+1)this.dispose()
    this.state=this.w.state;this.epoch=this.w.events.epoch;this.last=s.tick;this.pivot=undefined
  }
  update(s:TravelState,_dt:number,playerTarget:RigTarget,resolveNpc?:(id:string)=>RigTarget|undefined){
    if(resolveNpc)this.residents(s,resolveNpc)
    else this.begin(s)
    const pr=s.ragdoll
    if(pr&&(!this.player||this.player.start!==pr.start||this.player.rig.target.rig!==playerTarget.rig)){
      this.player?.rig.dispose()
      this.player={start:pr.start,until:pr.until,rig:new RagdollInstance(this.w,playerTarget,pr.impulse,pr.origin??s.actor.p,1)}
    }
    if(this.player){
      const entry=this.player
      // Capture and low frame rates can skip an entire get-up between
      // draws. Use the actual cancel tick and never rewind a partial rise.
      if(!pr&&entry.cancel===undefined){
        const ended=this.w.events.since(0,{type:'ragdoll.recovered',subject:'player'}).events.at(-1)
        entry.cancel=ended&&ended.tick>=entry.start?ended.tick:s.tick
      }
      const left=pr?pr.until-s.tick:Math.min(entry.until!-s.tick,
        Math.min(getUpTicks,entry.until!-entry.cancel!)-(s.tick-entry.cancel!)*getUpTicks/25)
      if(left<=0||!pr&&(s.tick>=entry.until!||s.actor.riding||s.actor.seated||s.actor.held||s.melee||s.actor.transition)){
        entry.rig.dispose()
        this.player=undefined
      }else{
        this.remember(playerTarget)
        this.show(entry,s.tick-entry.start,left,1)
        const hip=playerTarget.rig.hip.getWorldPosition(_v0)
        this.pivot=[hip.x,hip.y,hip.z]
      }
    }
    if(playerTarget.rig.hip.parent instanceof SkinnedMesh&&this.player)refreshFit(playerTarget.rig.hip.parent)
  }

  // Establish the actual receiving pose before the attacker's hand is
  // fitted to its clothing. A second hit can interrupt balance recovery.
  residents(s:TravelState,resolveNpc:(id:string)=>RigTarget|undefined){
    this.begin(s)
    for(const id of this.reactions.keys())if(!s.social?.people[id]?.impact)this.reactions.delete(id)
    for(const [id,entry] of this.npcs){
      const r=s.social?.people[id]?.impact
      if(!r||r.at!==entry.start||elapsed(r,s.tick)>=standTick||resolveNpc(id)?.rig!==entry.rig.target.rig){
        entry.rig.dispose();this.npcs.delete(id)
      }
    }
    if(s.social)for(const e of this.w.society.neighbours){
      const m=s.social.people[e.id],r=m?.impact
      if(!r)continue
      const live=resolveNpc(e.id)
      if(!live)continue
      const target=withDigits(live)
      this.remember(target)
      const age=elapsed(r,s.tick),since=Math.max(0,s.tick-r.at)
      let memory=this.reactions.get(e.id)
      if(memory?.current!==r){
        const previous=memory?.current
        memory={current:r,previous:previous?.response==='fall'?undefined:previous}
        this.reactions.set(e.id,memory)
      }
      const old=memory.previous
      if(old&&since<8&&!this.npcs.has(e.id))reactPose(target,old,elapsed(old,s.tick),1-ease(since/8))
      if(r.response!=='fall'||age>=standTick){
        reactPose(target,r,age,1,since/CONTACT_TICKS)
        continue
      }
      let entry=this.npcs.get(e.id)
      if(!entry){
        const origin=m.p.map((x,i)=>x+r.from[i]) as Vec
        const rig=new RagdollInstance(this.w,target,impactVelocity(r),origin,r.side)
        entry={start:r.at,rig}
        this.npcs.set(e.id,entry)
      }
      // Start yielding immediately after touch, while the attacking foot
      // is still planted. Rejoin the saved timeline well before landing.
      this.show(entry,Math.max(age,since*.6),standTick-age,r.side)
    }
    for(const skin of this.skins)refreshFit(skin)
  }

  dispose(){
    this.player?.rig.dispose()
    this.player=undefined
    for(const entry of this.npcs.values())entry.rig.dispose()
    this.npcs.clear()
    this.reactions.clear()
    this.count=this.before.length=0
    this.skins.clear()
    this.pivot=undefined
  }
}
