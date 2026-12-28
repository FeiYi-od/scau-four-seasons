// SPDX-License-Identifier: MIT
import {BufferAttribute,Matrix3,Matrix4,Quaternion,Vector3,type SkinnedMesh} from 'three'
import {parts,type Side} from './model'
import type {Rim} from './rim'

function ramp(a:number,b:number,x:number){
  const t=Math.min(1,Math.max(0,(x-a)/(b-a)))
  return t*t*(3-2*t)
}

// Bake a single relative shape for each leg. In a deep bend, a broad
// thigh/shin blend keeps the inside of the knee ordered but pulls the
// back of the calf into the leg. Work in the bisector frame so the
// correction restores depth without widening the entire trouser leg.
function fold(mesh:SkinnedMesh,side:Side,depth:number){
  const {position:p,skinIndex:j,skinWeight:w}=mesh.geometry.attributes
  const bind=mesh.skeleton.boneInverses
  const top=parts.indexOf(`thigh${side}`),mid=parts.indexOf(`knee${side}`),low=parts.indexOf(`shin${side}`)
  const attribute=new BufferAttribute(new Float32Array(p.count*3),3)
  attribute.name='kneeFold'+side
  const rest=bind[mid].clone().invert()
  const pivot=new Vector3().setFromMatrixPosition(rest)
  const frame=new Matrix3().setFromMatrix4(new Matrix4().extractRotation(rest)).transpose()
  // A 142-degree reference also covers recovery from a very low crouch.
  const phase=71*Math.PI/180,s=Math.sin(phase),c=Math.cos(phase)
  const upper=new Matrix3().setFromMatrix4(new Matrix4().makeRotationX(phase).multiply(bind[top]))
  const centre=new Matrix3().setFromMatrix4(bind[mid])
  const lower=new Matrix3().setFromMatrix4(new Matrix4().makeRotationX(-phase).multiply(bind[low]))
  const blend=new Matrix3(),local=new Vector3(),bent=new Vector3(),offset=new Vector3()
  for(let i=0;i<p.count;i++){
    if(Math.abs(p.getY(i)-pivot.y)>.26||(p.getX(i)<0)!==(side==='L'))continue
    bent.fromBufferAttribute(p,i).sub(pivot)
    local.copy(bent).applyMatrix3(frame)
    const {y,z}=local,d=Math.abs(y)
    if(d>=.217||Math.abs(local.x)>.115)continue
    let a=0,b=0
    for(let k=0;k<4;k++){
      const id=j.getComponent(i,k)
      if(id===top)a+=w.getComponent(i,k)
      if(id===low)b+=w.getComponent(i,k)
    }
    for(let k=0;k<9;k++)blend.elements[k]=a*upper.elements[k]+b*lower.elements[k]+(1-a-b)*centre.elements[k]
    bent.applyMatrix3(blend)
    const span=1-ramp(.103,.217,d),rear=span*ramp(-.024,.042,z)
    const front=depth*ramp(-.003,-.046,z)*ramp(.004,.053,d)*(1-ramp(.079,.216,d))*(1-.52*ramp(-.045,.048,y))
    // The front moves along each segment's normal. At the back retain
    // space for the fold itself while filling in the two adjacent arcs.
    offset.set(bent.x*.024*span,
      s*front*Math.sign(y)-rear*.64*bent.y,
      rear*(.014+.047*ramp(0,.096,d))-c*front)
    // Three evaluates morphs before skinning. Invert just the linear
    // part once at fitting time, never per vertex during animation.
    offset.applyMatrix3(blend.invert()).multiplyScalar(1.29)
    attribute.setXYZ(i,offset.x,offset.y,offset.z)
  }
  return attribute
}

// The thigh crosses the waist at a different angle on each stride.
// Bake in the hip frame, using the same field on both sides of a garment
// seam. Share the centre panel continuously between the two legs.
function thighRoot(mesh:SkinnedMesh,side:Side){
  const {position:p,sleeve}=mesh.geometry.attributes
  const centre=new Vector3().setFromMatrixPosition(mesh.skeleton.boneInverses[parts.indexOf('hip')].clone().invert())
  const delta=new BufferAttribute(new Float32Array(p.count*3),3)
  delta.name='hipFold'+side
  for(let i=0;i<p.count;i++){
    const d=centre.y-p.getY(i),x=p.getX(i)-centre.x,z=p.getZ(i)-centre.z
    if(d<=.018||d>=.225||Math.abs(x)>=.23||sleeve?.getX(i)>.5)continue
    const right=ramp(-.073,.073,x),share=side==='R'?right:1-right
    const band=share*ramp(.018,.097,d)*(1-ramp(.108,.225,d))*(1-ramp(.20,.23,Math.abs(x)))
    const front=ramp(.008,-.081,z),back=ramp(.032,.111,z)
    // Open the pinched front crease and carry the side seam out with
    // the raised thigh. The belt and the middle of the thigh stay fixed.
    delta.setXYZ(i,band*.014*Math.sign(x)*ramp(.10,.176,Math.abs(x)),
      band*(.019*front-.008*back),band*(.005*back-.030*front))
  }
  return delta
}

// Two hip and two knee channels on a playable campus body. Imported
// garments without knee correction only use the hip pair.
export const trouserMorphCount=4

function attach(mesh:SkinnedMesh,depth:number){
  const g=mesh.geometry,previous=mesh.morphTargetInfluences
  const positions=(g.morphAttributes.position??=[]),normals=g.morphAttributes.normal
  const index=positions.length
  g.morphTargetsRelative=true
  function append(delta:BufferAttribute){
    positions.push(delta)
    if(normals){
      const normal=new BufferAttribute(new Float32Array(delta.count*3),3)
      normal.name=delta.name
      normals.push(normal)
    }
  }
  append(thighRoot(mesh,'L'));append(thighRoot(mesh,'R'))
  if(depth){append(fold(mesh,'L',depth));append(fold(mesh,'R',depth))}
  mesh.updateMorphTargets()
  if(previous)for(let i=0;i<previous.length;i++)mesh.morphTargetInfluences![i]=previous[i]
  return index
}

/** Private playable skins only. A fitted portrait swaps geometries and
 * owns additional torso morphs. Leave the shared mannequin untouched. */
export function trouserVolume(mesh:SkinnedMesh,depth=.030){
  const left=parts.indexOf('thighL'),right=parts.indexOf('thighR')
  const shinL=parts.indexOf('shinL'),shinR=parts.indexOf('shinR')
  let rim:Rim|undefined
  const relative=new Vector3(),rotation=new Quaternion()
  function amount(upper:number,lower:number){
    const bones=mesh.skeleton.bones
    rotation.copy(bones[upper].quaternion).invert().multiply(bones[lower].quaternion)
    // Cosine of half the angle between the two leg axes. Discard twist
    // around local Y so pivoting on a straight leg cannot inflate it.
    const c=Math.hypot(rotation.w,rotation.y)
    const fold=Math.sqrt(ramp(.007,.55,1-c))*(.69+.31*ramp(.69,.32,c))
    if(!rim||!fold)return fold
    // A low steering wheel can pass very close to just one shin during
    // entry. Compress the fabric locally as that knee approaches the rim.
    relative.subVectors(bones[lower].position,rim.centre)
    const h=relative.dot(rim.normal)
    const r=Math.sqrt(Math.max(0,relative.lengthSq()-h*h))
    return fold*ramp(.14,.245,Math.hypot(r-rim.radius,h)-rim.tube)
  }
  const hip=parts.indexOf('hip')
  function lift(leg:number){
    const bones=mesh.skeleton.bones
    rotation.copy(bones[hip].quaternion).invert().multiply(bones[leg].quaternion)
    const {x,y,z,w}=rotation
    return ramp(.15,1.35,Math.atan2(2*(x*w+y*z),1-2*(x*x+z*z)))
  }
  function sample(){
    const first=mesh.morphTargetDictionary?.hipFoldL??attach(mesh,depth)
    const weights=mesh.morphTargetInfluences!
    const low=ramp(0,.72,mesh.skeleton.bones[hip].userData.crouch??0)
    weights[first]=low?low*lift(left):0
    weights[first+1]=low?low*lift(right):0
    if(depth){
      weights[first+2]=amount(left,shinL)
      weights[first+3]=amount(right,shinR)
    }
  }
  // Physics can override the feet after the normal animation pass.
  // Use that same final pose for shadows, mirrors and the main view.
  const draw=mesh.onBeforeRender,shadow=mesh.onBeforeShadow
  mesh.onBeforeRender=(...args)=>{sample();draw.apply(mesh,args)}
  mesh.onBeforeShadow=(...args)=>{sample();shadow.apply(mesh,args)}
  return (wheel?:Rim)=>{rim=wheel;sample()}
}
