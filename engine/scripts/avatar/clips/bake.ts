// SPDX-License-Identifier: MIT
import {AnimationMixer,LoopOnce,Matrix4,Quaternion,Vector3} from 'three'
import {anatomy as size} from '../../../src/view/avatar/identity'
import {joints,maxFrames,quantization,readClip,type Joint,type MotionFrame,type Point} from '../../../src/systems/clips'
import {mapSkeleton,sides,type Mapping,type Pivot,type Side} from './names'
import type {Take} from './load'
import {plantBoth} from './plant'

export interface Options {
  name?:string
  animation?:number|string
  start?:number
  end?:number
  fps?:number
  smooth?:number
  ground?:'measured'|'planted'
  head?:'bind'|'first'
  metres?:number
  up?:'y'|'z'|'-y'|'-z'
  map?:Mapping
  license?:string
  credit?:string
  url?:string
}
interface SourcePose {
  p:Record<Pivot,Vector3>
  head:Quaternion
  ankle:Record<Side,Quaternion>
}
const X=new Vector3(1,0,0),Y=new Vector3(0,1,0),Z=new Vector3(0,0,1)
const quant=(x:number)=>Math.round(x*1e5)/1e5
const clip=(x:number,lo=0,hi=1)=>Math.min(hi,Math.max(lo,x))
const mean=(a:Vector3,b:Vector3)=>a.clone().lerp(b,.5)
const delta=(a:Vector3,b:Vector3)=>a.clone().sub(b)
const tuple=(p:Vector3):Point=>[quant(p.x),quant(p.y),quant(p.z)]
const along=(rotation:Quaternion,length:number)=>new Vector3(0,-length,0).applyQuaternion(rotation)
function percentile(values:number[],p:number){
  values.sort((a,b)=>a-b)
  return values[Math.floor((values.length-1)*p)]
}
function basis(across:Vector3,up:Vector3){
  const y=up.clone().normalize()
  if(y.lengthSq()<1e-6)throw Error('重合的骨骼端点')
  const z=new Vector3().crossVectors(across,y)
  if(z.lengthSq()<1e-10)z.crossVectors(Math.abs(y.x)<.8?X:Z,y)
  z.normalize()
  const x=new Vector3().crossVectors(y,z)
  return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x,y,z)).normalize()
}
function facing(p:SourcePose['p']){
  const right=delta(p.hipR,p.hipL)
  if(Math.hypot(right.x,right.z)<1e-6)right.copy(p.shoulderR).sub(p.shoulderL)
  return Math.atan2(-right.z,right.x)
}

function capture(take:Take,opt:Options){
  const {root,clips}=take
  if(!clips.length)throw Error('文件只有骨架，未找到动画')
  const choice=opt.animation??0
  const anim=typeof choice==='number'?clips[choice]:clips.find(c=>c.name===choice)
  if(!anim?.tracks.length||!(anim.duration>0)||!Number.isFinite(anim.duration))throw Error('未找到可采样的动作')
  const start=opt.start??0,end=opt.end??anim.duration,duration=end-start
  const fps=opt.fps??30
  if(!(fps>=1&&fps<=120&&start>=0&&end<=anim.duration+.0001&&duration>=1/240&&duration<=300))throw Error('动作时间或采样频率超出范围')
  // The decoded end time is float32 on the Three.js tracks. Keep exact
  // half-ticks (for example 7.35 s at 30 Hz) from rounding one frame
  // earlier in one export format than in another.
  const tolerance=opt.end===undefined?Math.min(.001,anim.duration*fps*2**-23):0
  const steps=Math.max(1,Math.round(duration*fps+tolerance))
  if(steps>=maxFrames)throw Error('动作过长，请先截取需要的区间')
  const rig=mapSkeleton(root,opt.map)
  const keys=Object.keys(rig) as Pivot[]
  // Preserve the original gaze even when a take starts with the actor
  // already looking sideways. The head's local axes need not coincide
  // with the anatomical forward and up directions in the rest skeleton.
  root.updateMatrixWorld(true)
  const world=(k:Pivot)=>new Vector3().setFromMatrixPosition(rig[k]!.matrixWorld)
  const l=world('shoulderL'),r=world('shoulderR')
  const rise=(rig.neck?world('neck'):mean(l,r)).sub(world('pelvis'))
  const rest=opt.head==='first'?null:
    rig.head!.getWorldQuaternion(new Quaternion()).invert().multiply(basis(delta(r,l),rise))
  const mixer=new AnimationMixer(root)
  const action=mixer.clipAction(anim)
  action.setLoop(LoopOnce,1)
  action.clampWhenFinished=true
  action.play()
  const poses:SourcePose[]=[]
  try{
    for(let i=0;i<=steps;i++){
      mixer.setTime(Math.min(anim.duration,start+i*duration/steps))
      root.updateMatrixWorld(true)
      const p={} as SourcePose['p']
      for(const k of keys)p[k]=new Vector3().setFromMatrixPosition(rig[k]!.matrixWorld)
      poses.push({p,head:rig.head!.getWorldQuaternion(new Quaternion()),ankle:{
        L:rig.ankleL!.getWorldQuaternion(new Quaternion()),R:rig.ankleR!.getWorldQuaternion(new Quaternion())
      }})
    }
  }finally{
    mixer.stopAllAction()
    mixer.uncacheRoot(root)
  }
  const first=poses[0].p
  const raw=.5*sides.reduce((n,k)=>n+first[`hip${k}`].distanceTo(first[`knee${k}`])+first[`knee${k}`].distanceTo(first[`ankle${k}`]),0)
  if(!(raw>1e-5&&Number.isFinite(raw)))throw Error('无效腿长')
  const target=size.thigh+size.shin
  const score=(n:number)=>Math.abs(Math.log(raw*n/target))
  const metres=opt.metres??[1,.1,.01,.001,.0254,.0254/.45].sort((a,b)=>score(a)-score(b))[0]
  if(!(raw*metres>.18&&raw*metres<3))throw Error('无法识别动作单位，请指定 --metres')
  const up=opt.up??'y'
  const from=up==='z'?Z:up==='-z'?Z.clone().negate():up==='-y'?Y.clone().negate():Y
  const axis=new Quaternion().setFromUnitVectors(from,Y)
  const span=delta(first.hipR,first.hipL).applyQuaternion(axis)
  if(Math.hypot(span.x,span.z)<1e-6)span.copy(first.shoulderR).sub(first.shoulderL).applyQuaternion(axis)
  axis.premultiply(new Quaternion().setFromAxisAngle(Y,Math.atan2(span.z,span.x)))
  for(const pose of poses){
    for(const k of keys)pose.p[k].applyQuaternion(axis).multiplyScalar(metres)
    pose.head.premultiply(axis)
    for(const side of sides)pose.ankle[side].premultiply(axis)
  }
  const mapping=Object.fromEntries(keys.map(k=>[k,rig[k]!.name]))
  return {poses,start,duration,anim,metres,resize:target/(raw*metres),mapping,rest}
}

const rawPitch=(p:SourcePose['p'],s:Side)=>{
  const ankle=p[`ankle${s}`],toe=p[`toe${s}`]
  if(!toe)return 0
  const d=delta(toe,ankle)
  return Math.atan2(d.y,Math.hypot(d.x,d.z))
}
interface Shoe {q:Quaternion,heel:Vector3,toe:Vector3,sole:number}
function shoes(poses:SourcePose[],s:Side){
  const low=percentile(poses.map(({p})=>p[`ankle${s}`].y),.19)
  const flat=percentile(poses.filter(({p})=>p[`ankle${s}`].y<=low+.012).map(({p})=>rawPitch(p,s)),.5)
  const base=percentile(poses.map(({p})=>p[`ankle${s}`].y),.045)
  const tip=percentile(poses.map(({p})=>p[`toe${s}`]?.y??base),.045)
  // A toe crossing the vertical loses its projected heading. Calibrate
  // from a near-flat sample, then carry the ankle's full world rotation
  // through the lift instead of flipping the shoe by 180 degrees.
  const direction=({p}:SourcePose)=>{
    const toe=p[`toe${s}`]
    return toe?delta(toe,p[`ankle${s}`]).normalize():null
  }
  const yawOf=(pose:SourcePose)=>{
    const d=direction(pose)
    return d?Math.atan2(-d.x,-d.z):facing(pose.p)
  }
  const rolls=poses.some((pose,i)=>{
    const d=direction(pose)
    return !d||Math.abs(d.y)>.96||i>0&&Math.cos(yawOf(pose)-yawOf(poses[i-1]))<.72
  })
  const cost=({p}:SourcePose)=>Math.abs(p[`ankle${s}`].y-low)*6+Math.abs(rawPitch(p,s)-flat)
  const rest=poses.reduce((best,f)=>cost(f)<cost(best)?f:best)
  const bind=rest.ankle[s].clone().invert().multiply(new Quaternion().setFromAxisAngle(Y,yawOf(rest)))
  return poses.map((pose):Shoe=>{
    const {p}=pose
    const ankle=p[`ankle${s}`],toe=p[`toe${s}`]
    const pitch=clip(rawPitch(p,s)-flat,-1.42,1.23)
    const q=rolls?pose.ankle[s].clone().multiply(bind).normalize():
      new Quaternion().setFromAxisAngle(Y,yawOf(pose)).multiply(new Quaternion().setFromAxisAngle(X,pitch))
    const patch=(z:number)=>new Vector3(0,-size.ankle,z).applyQuaternion(q).add(ankle)
    // Detect support on the source performer. The destination's sole is
    // longer than many source toe markers, especially in a heel lift.
    const sole=Math.min(patch(.054).y,patch(-.216).y)-ankle.y
    const heel=ankle.clone()
    heel.y-=base
    const tipPoint=(toe??ankle).clone()
    tipPoint.y-=tip
    return {q,heel,toe:tipPoint,sole}
  })
}

/** Measure heel and toe independently so a pivot does not become an
 * airborne frame. Symmetric velocities avoid shifting contact by one tick. */
function support(feet:Shoe[][],dt:number){
  const n=feet[0].length
  const heights=feet[0].map((_,i)=>Math.min(...feet.map(f=>Math.min(f[i].heel.y,f[i].toe.y))))
  const ground=percentile(heights.slice(),.03)
  const masks=new Array<number>(n).fill(0)
  for(const [side,foot] of feet.entries())for(const part of ['heel','toe'] as const){
    let planted=false
    const bit=1<<(side*2+Number(part==='toe'))
    for(let i=0;i<n;i++){
      const lo=Math.max(0,i-1),hi=Math.min(n-1,i+1)
      const v=delta(foot[hi][part],foot[lo][part]).multiplyScalar(1/(dt*(hi-lo)))
      const height=foot[i][part].y-ground
      planted=height<(planted?.057:.037)&&Math.abs(v.y)<(planted?.78:.56)&&Math.hypot(v.x,v.z)<(planted?1.28:.86)
      if(planted)masks[i]|=bit
    }
    for(let i=1;i+1<n;i++){
      if((masks[i-1]&bit)===(masks[i+1]&bit))masks[i]=(masks[i]&~bit)|(masks[i-1]&bit)
    }
  }
  return {masks,air:heights.map((y,i)=>masks[i]?0:Math.max(0,y-ground-.008))}
}

function arm(p:SourcePose['p'],s:Side,chest:Quaternion){
  const sign=s==='L'?-1:1
  const shoulder=p[`shoulder${s}`],elbow=p[`elbow${s}`],wrist=p[`wrist${s}`]
  const upper=delta(shoulder,elbow).normalize(),fore=delta(elbow,wrist).normalize()
  const sideways=X.clone().applyQuaternion(chest)
  // Swing the upper arm in its parent's frame. Parallel transport avoids
  // the pole singularity when the arm points exactly sideways.
  const up=Y.clone().applyQuaternion(chest)
  const q=new Quaternion().setFromUnitVectors(up,upper).multiply(chest)
  const transported=X.clone().applyQuaternion(q).applyQuaternion(new Quaternion().setFromUnitVectors(upper,fore))
  const middle=p[`middle${s}`],index=p[`index${s}`],pinky=p[`pinky${s}`],digit=p[`digit${s}`]
  const axis=middle??index
  const alongPalm=axis?delta(wrist,axis).normalize():fore.clone()
  if(alongPalm.lengthSq()<1e-6)alongPalm.copy(fore)
  // Older BVHs may expose only an editing index joint and no finger
  // markers. Keep the recorded wrist gesture inside a relaxed bend.
  const flex=alongPalm.angleTo(fore),limit=middle?1.12:.48
  if(flex>limit)alongPalm.copy(fore.clone().applyQuaternion(new Quaternion().slerp(
    new Quaternion().setFromUnitVectors(fore,alongPalm),limit/flex)))
  const across=index&&pinky?new Vector3().crossVectors(alongPalm,delta(pinky,index)).normalize():
    sideways.lerp(Z.clone().applyQuaternion(chest).multiplyScalar(sign),clip((wrist.y-shoulder.y+.24)/.33))
  const palm=basis(across,alongPalm)
  const roll=transported.lerp(X.clone().applyQuaternion(palm),.35)
  const curl=middle&&digit?clip(alongPalm.angleTo(delta(middle,digit))*.44,.02,.71):.087
  return {upper:q,lower:basis(roll,fore),palm,curl}
}
function torso(p:SourcePose['p']){
  const rise=delta(p.neck??mean(p.shoulderL,p.shoulderR),p.pelvis).normalize()
  // Upright gestures need a stable waist. In a forward roll, holding
  // the pelvis upright makes spine slerp reverse at a 180-degree bend.
  // Carry the pelvis with the trunk before it goes below the horizon.
  const pitchWeight=.32+.54*clip((.42-rise.y)/.42)
  const hip=basis(delta(p.hipR,p.hipL),Y.clone().lerp(rise,pitchWeight))
  const chest=basis(delta(p.shoulderR,p.shoulderL),rise)
  const spine=hip.clone().slerp(chest,.72)
  return {hip,spine,thorax:chest}
}
function travel(poses:SourcePose[],resize:number,dt:number){
  const origin=poses[0].p.pelvis
  const roots=poses.map(({p})=>delta(p.pelvis,origin))
  const span=Math.max(...roots.map(r=>Math.hypot(r.x,r.z)))
  // Preserve sway during a stationary gesture. For moving sequences use a
  // centred triangle filter with affine extrapolation at both boundaries.
  const n=roots.length-1,w=Math.min(n,Math.ceil(.29/dt))
  return roots.map((root,i)=>{
    const path=new Vector3()
    if(span>.28){
      for(let j=-w;j<=w;j++){
        const a=i+j,k=clip(a,0,n),weight=(w+1-Math.abs(j))/((w+1)*(w+1))
        if(a===k)path.addScaledVector(roots[k],weight)
        else path.addScaledVector(roots[k],2*weight).addScaledVector(roots[2*k-a],-weight)
      }
    }
    path.y=0
    path.multiplyScalar(resize)
    return {root,path,hip:root.clone().multiplyScalar(resize).sub(path)}
  })
}
/** Optional centred low-pass on gestures. Keep lower body, plant times
 * and trajectory untouched. Align the signs before averaging rotations. */
function smoothGestures(rows:MotionFrame[],dt:number,sigma:number){
  if(!(sigma>=0&&sigma<=.15))throw Error('平滑时长超出范围')
  if(!sigma)return
  const source=rows.map(row=>row.q.slice())
  const radius=Math.min(rows.length-1,Math.ceil(sigma*2.5/dt))
  for(const [joint,name] of joints.entries()){
    if(!/^(?:arm|sleeve|hand|thorax|spine|head|neck)/.test(name))continue
    const j=joint*4
    for(const [i,row] of rows.entries()){
      const total=[0,0,0,0],r=source[i]
      for(let k=Math.max(0,i-radius);k<=Math.min(i+radius,rows.length-1);k++){
        const q=source[k]
        const sign=r[j]*q[j]+r[j+1]*q[j+1]+r[j+2]*q[j+2]+r[j+3]*q[j+3]<0?-1:1
        const weight=sign*Math.exp(-.5*((k-i)*dt/sigma)**2)
        for(let z=0;z<4;z++)total[z]+=q[j+z]*weight
      }
      const d=quantization/Math.hypot(...total)
      for(let z=0;z<4;z++)row.q[j+z]=Math.round(total[z]*d)
    }
  }
}
export function bakeClip(take:Take,opt:Options={}){
  const {poses,start,duration,anim,metres,resize,mapping,rest}=capture(take,opt)
  const dt=duration/(poses.length-1)
  const feet=sides.map(s=>shoes(poses,s))
  const {masks,air}=support(feet,dt)
  const path=travel(poses,resize,dt)
  const headMode=opt.head??'bind'
  const gazeBasis=rest??poses[0].head.clone().invert().multiply(torso(poses[0].p).thorax)
  const frames:MotionFrame[]=[]
  let yaw=0,motion=0,rotationRadians=0
  for(const [i,{p,head}] of poses.entries()){
    const trunk=torso(p)
    const gaze=head.clone().multiply(gazeBasis)
    const neck=trunk.thorax.clone().slerp(gaze,.46)
    const q={...trunk,head:gaze,neck} as Record<Joint,Quaternion>
    const curl:[number,number]=[0,0]
    const {root,hip,path:track}=path[i]
    let bottom=Infinity
    for(const [j,k] of sides.entries()){
      const {upper,lower,palm,curl:amount}=arm(p,k,trunk.thorax)
      const across=X.clone().applyQuaternion(trunk.hip)
      const thigh=basis(across,delta(p[`hip${k}`],p[`knee${k}`]))
      const shin=basis(across,delta(p[`knee${k}`],p[`ankle${k}`]))
      const shoe=feet[j][i]
      const heel=shoe.sole
      const offset=.089*(j===0?-1:1)*across.y
      bottom=Math.min(bottom,offset+along(thigh,size.thigh).y+along(shin,size.shin).y+heel)
      q[`thigh${k}`]=thigh
      q[`shin${k}`]=shin
      q[`foot${k}`]=shoe.q
      q[`arm${k}`]=upper
      q[`sleeve${k}`]=lower
      q[`hand${k}`]=palm
      curl[j]=quant(amount)
    }
    hip.y=.003-bottom+(opt.ground==='planted'?0:air[i]*resize)
    const heading=facing(p)
    yaw+=Math.atan2(Math.sin(heading-yaw),Math.cos(heading-yaw))
    const rotations=joints.flatMap(key=>q[key].normalize().toArray().map(x=>Math.round(x*quantization)))
    const row:MotionFrame={root:tuple(root),yaw:quant(yaw),travel:[quant(track.x),quant(track.z)],
      hip:tuple(hip),contact:masks[i],curl,q:rotations}
    frames.push(row)
    if(i>0){
      // Neck turns can be the only movement on rigs without facial
      // markers. Their joint centres stay fixed throughout the take.
      rotationRadians=Math.max(rotationRadians,head.angleTo(poses[0].head),
        ...sides.map(k=>poses[i].ankle[k].angleTo(poses[0].ankle[k])))
      motion=Math.max(motion,root.length())
      for(const key of Object.keys(p) as Pivot[])motion=Math.max(motion,p[key].distanceTo(poses[0].p[key]))
    }
  }
  if(!(motion>.0001||rotationRadians>.001))throw Error('没有检测到实际关节运动')
  if(opt.ground==='planted')plantBoth(frames)
  smoothGestures(frames,dt,opt.smooth??0)
  const source={format:take.format,sha256:take.sha256,name:opt.name??anim.name??'motion',license:opt.license??'UNVERIFIED',
    credit:opt.credit??'',url:opt.url??'',start}
  const result=readClip({schema:'wushan.motion.v1',source,duration:quant(duration),frames})
  return {clip:result,report:{mapping,metres,resize,headMode,frames:frames.length,seconds:result.duration,motion,rotationRadians,displacement:frames.at(-1)!.root,measuredContacts:masks}}
}
