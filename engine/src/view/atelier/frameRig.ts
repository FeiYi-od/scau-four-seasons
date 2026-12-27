// SPDX-License-Identifier: MIT
import {Matrix4,Mesh,Quaternion,Vector3,type Object3D,type SkinnedMesh} from 'three'
import type {Portrait} from '../../content/portrait'
import {frameMorph,frameOffset,frameWeight} from './figure'

// A fitted shirt and the arm beneath it share adjusted matrices. An
// external pose pass runs after the normal portrait pass. Refit from the
// final bone channels without advancing expression or animation clocks.
const fitted=new WeakMap<SkinnedMesh,{sample:()=>void;bind:Matrix4[]}>()
export function refreshFit(skin:SkinnedMesh){fitted.get(skin)?.sample()}
export function originalBind(skin:SkinnedMesh){return fitted.get(skin)?.bind??skin.skeleton.boneInverses}

// Rigid details live on the thorax. They may be mounted before the first
// fitting, cached under a different kit, or added during an outfit change.
// Transform their local sockets only. Resident clones can share geometry.
function yoke(bone:Object3D,playable:boolean){
  let rise=0,frame=0,front=0,back=0,active=false
  function dress(mesh:Object3D){
    const name=mesh.name
    const hood=name==='fleece-hood'
    const high=name==='relay-collar'||name==='sprig-collar'
    const shirt=name==='oxford-collar'||name==='camp-collar'||name==='knit-collar'
    const sling=name==='canvas-sling'
    if(!hood&&!high&&!shirt&&!sling&&name!=='field-scarf')return
    if(!active){
      mesh.position.set(0,0,0);mesh.scale.set(1,1,1)
      return
    }
    const width=1-.085*frame
    mesh.position.y=rise*(sling?.23:.92)
    if(hood){
      // The hood and its front drawstrings share one mesh. Fit its two
      // faces independently about the clavicle, not about the world origin.
      mesh.scale.set(width,1,.939+.38*(front+back))
      mesh.position.z=-.005+.029*(back-front)
    }else if(sling){
      mesh.scale.set(width,1,.835+.52*front)
      mesh.position.z=.008
    }else{
      mesh.scale.set(width,1,high?.868-.054*frame:1+.29*front)
      mesh.position.z=high?-.006:shirt?.009:0
    }
  }
  function added({child}:{child:Object3D}){dress(child)}
  return (p?:Portrait,lift=0)=>{
    if(!active&&!p)return
    if(!active)bone.addEventListener('childadded',added)
    if(!p)bone.removeEventListener('childadded',added)
    active=!!p
    if(p){
      frame=frameWeight(p.bodyFrame)
      const build=playable?p.build:1
      rise=lift
      front=(build-1)+.057*frame+.117*p.strength+.10*p.posture+.146*p.chestDepth
      back=(build-1)-.152*frame+.118*p.scapula+.11*p.strength-.08*p.posture
    }
    bone.children.forEach(dress)
  }
}

type Axis={bone:Object3D;i:number}
type Band={mesh:Mesh;arm:Axis;wrist:Axis;bind:Matrix4;pivot:Vector3;centre:Vector3}

// The wrist section of the fitted mesh is an ellipse centred 7 mm
// outboard. The wrist twists inside the forearm while waving or aiming.
// Carry the small cuff with that same twist instead of scaling the whole
// sleeve bone, which also owns calibrated tools and their line sockets.
function sleeveFit(skin:SkinnedMesh,arms:{lower:Axis;wrist:Axis}[]){
  const mounts=arms.map(a=>a.lower.bone)
  if(skin.parent)mounts.push(skin.parent)
  const cloth=new Map<Mesh,ReturnType<typeof cut>>(),bands:Band[]=[]
  const map=new Matrix4(),turn=new Quaternion(),point=new Vector3()
  let weight=0

  function position({mesh,arm,wrist,bind,pivot,centre}:Band){
    // Take the centre through the same bind -> wrist -> forearm transform
    // as the skin. Preserve the band's cross-section under a long reach.
    map.copy(arm.bone.matrix).invert().multiply(wrist.bone.matrix).multiply(bind)
    point.copy(centre).applyMatrix4(map)
    turn.setFromRotationMatrix(map.extractRotation(map)).normalize()
    mesh.quaternion.identity().slerp(turn,weight)
    mesh.position.copy(pivot).lerp(point,weight)
    mesh.position.sub(point.copy(pivot).applyQuaternion(mesh.quaternion))
  }
  // Shirt cuffs span multiple joints. Shape their private cloth buffers
  // once per size edit, preserving skin weights, normals and draw count.
  function cut(mesh:Mesh){
    const shape=frameMorph(mesh.geometry)
    // The base pattern now follows the measured wrist on both frames.
    // Keep just the residual shift from the narrower forearm.
    if(mesh.name!=='rolled-sleeves'){
      const p=mesh.geometry.getAttribute('position')
      const d=shape[0]
      for(let i=0;i<p.count;i++)d.setXYZ(i,d.getX(i)+Math.sign(p.getX(i))*.0015,d.getY(i)-.002,d.getZ(i))
    }
    return ['position','normal'].map((key,i)=>{
      const attr=mesh.geometry.getAttribute(key)
      return {attr,rest:attr.array.slice(),offset:shape[i].array}
    })
  }
  function size(mesh:Object3D){
    if(!(mesh instanceof Mesh))return
    const name=mesh.name
    const knit=name==='knit-left'||name==='knit-right'
    const clasp=name==='tension-left'||name==='tension-right'
    if(knit||clasp||name==='court-wrap'||name==='court-right'){
      if(!weight){
        mesh.position.set(0,0,0);mesh.quaternion.identity();mesh.scale.set(1,1,1)
        return
      }
      const left=mesh.parent===mounts[0],{lower:arm,wrist}=arms[left?0:1]
      const inv=skin.skeleton.boneInverses
      const bind=inv[arm.i].clone().invert().premultiply(inv[wrist.i])
      // Leave room for jacket (+16 mm) and shell (+3 mm) drape.
      const taper=weight*(knit ? .36 : clasp ? .76 : 1)
      mesh.scale.set(1-.28*taper,1,1-.17*taper)
      const pivot=new Vector3(0,clasp ? -.176 : -.19,0)
      const centre=pivot.clone().setX((left?-1:1)*(knit ? .005 : .007))
      if(knit)centre.y-=.029
      const band={mesh,arm,wrist,bind,pivot,centre}
      bands.push(band)
      position(band)
    }else if(name==='rolled-sleeves'||name==='oxford-cuffs'||name==='fleece-cuffs'){
      const layers=cloth.get(mesh)??cut(mesh)
      cloth.set(mesh,layers)
      for(const {attr,rest,offset} of layers){
        for(let i=0;i<rest.length;i++)attr.array[i]=rest[i]+weight*offset[i]
        attr.needsUpdate=true
      }
    }
  }
  // A cached slot can be created before or after the body was fitted.
  function added({child}:{child:Object3D}){size(child)}
  return {
    fit(next:number){
      for(const mount of mounts){
        if(!weight&&next)mount.addEventListener('childadded',added)
        if(weight&&!next)mount.removeEventListener('childadded',added)
      }
      weight=next
      bands.length=0
      for(const mount of mounts)mount.children.forEach(size)
      if(!weight)cloth.clear()
    },
    pose(){for(const band of bands)if(band.mesh.visible)position(band)}
  }
}

const contact=(n:number)=>n>=1?1:n>0?n:0

/** The Mint rig is flat: all arm joints are siblings in the skin's frame.
 * The animation and its IK solve an unmodified motion, including palm roll
 * and every finger contact. Output the adjusted local matrices last so the
 * next animation sample never reads a second, already narrowed shoulder.
 *
 * One owner per skeleton. Call fit on body changes, pose after animation,
 * and dispose before returning the skeleton to its unmodified owner. */
export function frameRig(skin:SkinnedMesh,fitGrip=false){
  const skeleton=skin.skeleton,original=skeleton.boneInverses
  const inverse=original.slice()
  function joint(name:string){
    const i=skeleton.bones.findIndex(b=>b.name===name)
    if(i<0)throw Error('缺少人体关节 '+name)
    const bone=skeleton.bones[i]
    if(bone.parent!==skin)throw Error('需要平级人体骨架 '+name)
    const bind={position:new Vector3(),quaternion:new Quaternion(),scale:new Vector3()}
    original[i].clone().invert().decompose(bind.position,bind.quaternion,bind.scale)
    return {bone,bind,i,auto:bone.matrixAutoUpdate,centre:new Vector3()}
  }
  type Joint=ReturnType<typeof joint>
  const chest=joint('thorax')
  // Sample the same rest-space field as the clothing and the export.
  function sample(j:Joint){
    const {x,y,z}=j.bind.position
    return frameOffset(x,y,z,new Vector3())
  }
  const sides=(['L','R'] as const).map(side=>{
    const upper=joint('arm'+side),lower=joint('sleeve'+side),hand=joint('hand'+side)
    const finger=joint('fingers'+side),tip=joint('tips'+side)
    const keys=[hand,finger,tip]
    // fitHands uses copies of the palm/knuckle/tip binds for its private
    // digits. Residents clone the matrices, so identity alone is insufficient.
    const extra=skeleton.bones.flatMap((bone,i)=>
      keys.some(k=>k.i!==i&&original[k.i].equals(original[i]))?[joint(bone.name)]:[])
    const wrist=joint('wrist'+side)
    const palm=[wrist,...keys,...extra].map(j=>({
      j,step:sample(j),pad:j.bone.name==='indexPad'+side
    }))
    const wristStep=sample(hand)
    const axis=finger.bind.position.clone().sub(hand.bind.position),length=axis.length()
    const shrink=1-axis.add(sample(finger)).sub(wristStep).length()/length
    return {
      side,clavicle:joint('shoulder'+side),upper,hinge:joint('elbow'+side),lower,wrist,hand,
      shoulderStep:sample(upper),elbowStep:sample(lower),wristStep,shrink,palm
    }
  })
  const sleeves=sleeveFit(skin,sides),collars=yoke(chest.bone,fitGrip)
  const adjusted=sides.flatMap(s=>[s.clavicle,s.upper,s.hinge,s.lower,...s.palm.map(e=>e.j)])
  const copies=new Map<Matrix4,Matrix4>()
  for(const {i} of adjusted){
    const key=original[i],target=copies.get(key)??new Matrix4()
    copies.set(key,target)
    inverse[i]=target
  }
  const shoulderDelta=new Vector3(),elbowDelta=new Vector3(),wristDelta=new Vector3(),shift=new Vector3()
  const a=new Vector3(),b=new Vector3(),p=new Vector3(),scale=new Vector3()
  const q=new Quaternion(),upperTurn=new Quaternion(),lowerTurn=new Quaternion(),mid=new Quaternion()
  const identity=new Quaternion()
  let weight=0

  // Rotate along the shortest arc between the old and new segment axes,
  // keeping the solved twist. Match the segment length to the unchanged
  // end point, including small stretch already applied by a long reach.
  function turn(start:Vector3,end:Vector3,from:Vector3,to:Vector3,rotation:Quaternion){
    a.subVectors(end,start)
    const length=a.length()
    if(length<.05){rotation.identity();return 1}
    b.copy(a).add(to).sub(from)
    const next=b.length()
    rotation.setFromUnitVectors(a.divideScalar(length),b.divideScalar(next))
    return next/length
  }
  function write(j:Joint,bind:boolean,delta:Quaternion,shift:Vector3,ratio=1,radial=1){
    const src=bind?j.bind:j.bone
    p.copy(src.position).add(shift)
    q.multiplyQuaternions(delta,src.quaternion)
    scale.set(src.scale.x*radial,src.scale.y*ratio,src.scale.z*radial)
    if(bind){
      j.centre.copy(p)
      inverse[j.i].compose(p,q,scale).invert()
    }else{
      j.bone.matrix.compose(p,q,scale)
      j.bone.matrixWorldNeedsUpdate=true
    }
  }
  function apply(bind:boolean,left=0,right=left,sharedLoad=false){
    const torso=bind?chest.bind:chest.bone
    for(const {side,clavicle,upper,hinge,lower,hand,palm,shrink,shoulderStep,elbowStep,wristStep} of sides){
      shoulderDelta.copy(shoulderStep).multiplyScalar(weight).applyQuaternion(torso.quaternion)
      elbowDelta.copy(elbowStep).multiplyScalar(weight).applyQuaternion(torso.quaternion)
      const root=(bind?upper.bind:upper.bone).position
      const elbow=(bind?lower.bind:lower.bone).position
      const wrist=(bind?hand.bind:hand.bone).position
      const grip=side==='L'?left:right
      if(bind)wristDelta.copy(wristStep).multiplyScalar(weight)
      else wristDelta.subVectors(elbow,wrist).setLength(wristStep.length()*weight*(1-grip))
      // Free fingers scale about the moving wrist. Under load pin each
      // solved knuckle, preserving the narrower palm. Only its reach to
      // the first crease and the index button pad need the full contact
      // length. Rackets and props continue to use the original IK sockets.
      const small=weight*shrink,reach=1+grip*small/(1-small)
      for(const {j,step,pad} of palm){
        if(bind)shift.copy(step).multiplyScalar(weight)
        else shift.subVectors(wrist,j.bone.position).multiplyScalar(small*(1-grip)).add(wristDelta)
        // The player uses a fixed-size phone, steering rim and levers.
        // Restore the full contact patch there, not just the button pad.
        write(j,bind,identity,shift,fitGrip||j===hand||pad?reach:1,fitGrip||pad?reach:1)
      }
      // An item shared with another actor can pull a fitted arm outwards
      // beyond its own reach. Let the clavicle follow the upper arm by the
      // excess distance. Keep the IK elbow, palm and finger pads fixed.
      if(sharedLoad&&grip){
        a.subVectors(elbow,root)
        const limit=a.length()*1.02
        const span=a.add(elbowDelta).sub(shoulderDelta).length()
        if(span>limit)shoulderDelta.addScaledVector(a,grip*(span-limit)/span)
      }
      const first=turn(root,elbow,shoulderDelta,elbowDelta,upperTurn)
      const last=turn(elbow,wrist,elbowDelta,wristDelta,lowerTurn)
      write(upper,bind,upperTurn,shoulderDelta,first)
      write(lower,bind,lowerTurn,elbowDelta,last)
      // The two intermediate joints spread the rotation where sleeve
      // and torso weights overlap. Preserve any authored shrug or reach.
      write(clavicle,bind,mid.identity().slerp(upperTurn,.5),shoulderDelta)
      write(hinge,bind,mid.slerpQuaternions(upperTurn,lowerTurn,.5),elbowDelta)
    }
  }
  // Three's Skeleton.pose() writes the current inverse bind back into the
  // animated channels. Recognise that explicit reset before the next sample
  // or preset change so the inset is never applied twice.
  const check=new Matrix4()
  function unpose(){
    if(!weight)return
    for(const {bone,centre,i} of adjusted){
      if(bone.position.distanceToSquared(centre)>1e-18)return
      check.compose(bone.position,bone.quaternion,bone.scale).multiply(inverse[i])
      for(let k=0;k<16;k++)if(Math.abs(check.elements[k]-(k%5===0?1:0))>1e-9)return
    }
    for(const {bone,bind} of adjusted){
      bone.position.copy(bind.position);bone.quaternion.copy(bind.quaternion);bone.scale.copy(bind.scale)
    }
  }
  function fit(bodyFrame=1,rise=0,portrait?:Portrait){
    collars(portrait,rise)
    const next=frameWeight(bodyFrame)
    if(weight===next)return
    unpose()
    weight=next
    // The skeleton may have inherited its inverse matrices from a pool.
    // Only replace the affected entries in this actor's own array.
    if(weight){
      apply(true)
      skeleton.boneInverses=inverse
      for(const j of adjusted)j.bone.matrixAutoUpdate=false
      fitted.set(skin,{bind:original,sample:()=>{apply(false);sleeves.pose()}})
      apply(false)
    }else{
      fitted.delete(skin)
      skeleton.boneInverses=original
      for(const j of adjusted){
        j.bone.matrixAutoUpdate=j.auto
        j.bone.updateMatrix()
      }
    }
    sleeves.fit(weight)
  }
  return {
    fit,
    /** Per-hand contact weights from the current take. No extra clock:
     * a paused replay, seek or skipped animation step gives the same pose. */
    pose(left=0,right=left,sharedLoad=false){
      if(!weight)return
      unpose()
      apply(false,contact(left),contact(right),sharedLoad)
      sleeves.pose()
    },
    dispose(){fit()}
  }
}
