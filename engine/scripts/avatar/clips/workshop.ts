// SPDX-License-Identifier: MIT
import {createHash} from 'node:crypto'
import {readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {AnimationMixer,Euler,LoopOnce,Quaternion,Vector3} from 'three'
import {anatomy as size} from '../../../src/view/avatar/identity'
import {contacts,joints,quantization,readClip,sampleClip,type Joint,type MotionClip,type MotionFrame} from '../../../src/systems/clips'
import {bakeClip} from './bake'
import {loadTake,type Take} from './load'

const input=process.argv[2]
if(!input)throw Error('用法：npx tsx scripts/avatar/clips/workshop.ts <UAL 源文件目录>')
const prefix='https://github.com/tilakpatell/tilakverse-assets/tree/85064399bbdacc0e8cc50807179490314bc4ff1c/quaternius/universal-animation-library'
const licenseHash='d77329b05c4c206e76c83285ecdd1e5f2b3df2350ec80657ebdb5a706a0fc0de'
async function source(id:string,hash:string){
  const license=readFileSync(join(input,id+'-License.txt'))
  if(createHash('sha256').update(license).digest('hex')!==licenseHash)throw Error(id+' · 许可文件不匹配')
  const take=await loadTake(join(input,id+'_RM.glb'))
  if(take.sha256!==hash)throw Error(id+' · 动作文件不匹配')
  return take
}
const first=await source('UAL1','9caacb49bc1bf22457d9152288f2e5c37ff52e6546706bdf7755102108c55a53')
const second=await source('UAL2','a295ddb1fe171ed225517e88aa1baeaa3939cd00c775b39c75745c3e6a57060d')
const round=(x:number)=>Math.round(x*1e5)/1e5
const rotation=(f:MotionFrame,key:Joint)=>new Quaternion().fromArray(f.q,4*joints.indexOf(key)).normalize()

// bakeClip faces the initial hip line forward. A hip can already be
// twisted mid-stride. Align the full pose to the path (or the initial
// gaze for turns), retaining yaw as a delta from the start of the take.
const heading=(r:Quaternion)=>new Euler().setFromQuaternion(r,'YXZ').y
function align({frames}:MotionClip,idleReference?:MotionClip){
  const [x,z]=frames.at(-1)!.travel
  const gaze=idleReference?heading(rotation(idleReference.frames[0],'head')):0
  const yaw=Math.hypot(x,z)>.01?Math.atan2(x,-z):gaze-heading(rotation(frames[0],'head'))
  const basis=new Quaternion().setFromAxisAngle(new Vector3(0,1,0),yaw)
  const initialPitch=new Euler().setFromQuaternion(rotation(frames[0],'head'),'YXZ').x
  for(const f of frames){
    for(const p of [f.root,f.hip]){
      const v=new Vector3().fromArray(p).applyQuaternion(basis)
      p[0]=round(v.x)
      p[2]=round(v.z)
    }
    const v=new Vector3(f.travel[0],0,f.travel[1]).applyQuaternion(basis)
    f.travel=[round(v.x),round(v.z)]
    for(const key of joints)put(f,key,rotation(f,key).premultiply(basis))
    // Leave head turns, tilt and small nods intact. A crouched character
    // should still look towards the court, independently of back flexion.
    const look=new Euler().setFromQuaternion(rotation(f,'head'),'YXZ')
    look.x=-.096+.043*Math.tanh((look.x-initialPitch)/.07)
    const head=new Quaternion().setFromEuler(look)
    put(f,'head',head)
    put(f,'neck',rotation(f,'thorax').slerp(head,.46))
  }
}
const sides=['L','R'] as const
type Side=typeof sides[number]
function ankle(f:MotionFrame,k:Side){
  return new Vector3(k==='L'?-.089:.089,0,0).applyQuaternion(rotation(f,'hip'))
    .add(new Vector3(0,-size.thigh,0).applyQuaternion(rotation(f,`thigh${k}`)))
    .add(new Vector3(0,-size.shin,0).applyQuaternion(rotation(f,`shin${k}`)))
}
function put(f:MotionFrame,key:Joint,q:Quaternion){
  const index=4*joints.indexOf(key)
  q.normalize().toArray().forEach((x,j)=>f.q[index+j]=Math.round(x*quantization))
}
// Correct the vertical reach while preserving the sampled knee plane.
// Apply no horizontal lock here. The controller owns the world anchors.
function reach(f:MotionFrame,k:Side,deltaY:number){
  if(Math.abs(deltaY)<.0001)return
  const thigh=`thigh${k}` as const,shin=`shin${k}` as const
  const a=rotation(f,thigh),b=rotation(f,shin)
  const upper=new Vector3(0,-1,0).applyQuaternion(a),lower=new Vector3(0,-1,0).applyQuaternion(b)
  const target=upper.clone().multiplyScalar(size.thigh).addScaledVector(lower,size.shin)
  target.y+=deltaY
  const length=target.length()
  if(length>=size.thigh+size.shin||length<=Math.abs(size.thigh-size.shin))throw Error('超出膝盖可达范围')
  const axis=target.clone().normalize()
  const offset=(length**2+size.thigh**2-size.shin**2)/(2*length)
  const bend=upper.clone().projectOnPlane(axis).normalize()
  const knee=axis.multiplyScalar(offset).addScaledVector(bend,Math.sqrt(size.thigh**2-offset**2))
  const calf=target.sub(knee).normalize()
  put(f,thigh,a.premultiply(new Quaternion().setFromUnitVectors(upper,knee.normalize())))
  put(f,shin,b.premultiply(new Quaternion().setFromUnitVectors(lower,calf)))
}
// UAL bends the toes at the metatarsals. Wushan's shoes are rigid and
// longer. Match the height of the lifted heel, not the source angle.
function shoes(take:Take,clip:MotionClip,resize:number){
  const root=take.root
  root.updateMatrixWorld(true)
  const centre=root.getObjectByName('pelvis')!
  const run=clip.source.name==='Jog_Fwd_Loop',crouch=clip.source.name.startsWith('Crouch_')
  const markers=sides.map(side=>{
    const k=side.toLowerCase(),foot=root.getObjectByName('foot_'+k)!,ball=root.getObjectByName('ball_'+k)!
    const y0=foot.matrixWorld.elements[13],y1=ball.matrixWorld.elements[13]
    const bind=foot.getWorldQuaternion(new Quaternion()).invert()
    return ()=>{
      const heel=foot.matrixWorld.elements[13]-y0,toe=ball.matrixWorld.elements[13]-y1
      const aim=new Vector3(0,0,1).applyQuaternion(foot.getWorldQuaternion(new Quaternion()).multiply(bind))
      const pitch=Math.atan2(aim.y,Math.hypot(aim.x,aim.z))
      return {pitch,heel:heel*resize,toe:toe*resize}
    }
  })
  const mixer=new AnimationMixer(root),action=mixer.clipAction(take.clips.find(a=>a.name===clip.source.name)!)
  action.setLoop(LoopOnce,1)
  action.clampWhenFinished=true
  action.play()
  const tip=.216,r=Math.hypot(size.ankle,tip),alpha=Math.atan2(tip,size.ankle)
  try{
    for(const [i,f] of clip.frames.entries()){
      mixer.setTime(i/30)
      root.updateMatrixWorld(true)
      const samples=markers.map(m=>m())
      const gap=Math.max(0,Math.min(...samples.flatMap(m=>[m.heel,m.toe])))
      const floor=sides.map((side,j)=>{
        const {pitch,heel,toe}=samples[j]
        const key=`foot${side}` as const
        const angles=new Euler().setFromQuaternion(rotation(f,key),'YXZ')
        const lift=Math.max(0,heel-toe)
        const flat=Math.acos(Math.min(1,(size.ankle+lift)/r))-alpha
        const blend=Math.min(1,Math.max(0,toe/(run ? .23 : .13)))
        const p=pitch<0?flat+(pitch-flat)*blend:pitch
        put(f,key,new Quaternion().setFromEuler(new Euler(p,angles.y,0,'YXZ')))
        return size.ankle*Math.cos(p)+Math.sin(p)*(p>0 ? .054 : -tip)-ankle(f,side).y
      })
      const pelvis=centre.matrixWorld.elements[13]
      if(run||crouch){
        // Retain the measured timing, with a smaller vertical excursion for the jog.
        f.hip[1]=round(run ? .75+(pelvis-.7)*.48 : pelvis*resize+.018)
        for(const [j,k] of sides.entries()){
          const m=samples[j],clearance=Math.max(0,Math.min(m.heel,m.toe))
          const effect=run?Math.min(1,Math.max(0,(.06-clearance)/.04)):1
          // The rotating links reach lower between keys, particularly just
          // before toe-off. Clearance in millimetres by support frame.
          const step=i-j*14
          const reserve=run?([0,4,5,6,10,10][step]??0)*.001:0
          reach(f,k,(.003+reserve+clearance*(run ? .52 : 1)+floor[j]-f.hip[1])*effect)
        }
      }else f.hip[1]=round(.003+Math.max(...floor)+gap)
    }
  }finally{
    mixer.stopAllAction()
    mixer.uncacheRoot(root)
  }
}
// The left turn ends with a 6 cm toe mismatch against the following
// rotated start pose. Distribute the leg correction before landing.
function landTurn({frames}:MotionClip,k:Side){
  const last=frames.at(-1)!,yaw=new Quaternion().setFromAxisAngle(new Vector3(0,1,0),last.yaw)
  const from=k==='L'?20:13,to=k==='L'?31:30
  for(const part of ['thigh','shin','foot'] as const){
    const key=`${part}${k}` as const
    const delta=rotation(frames[0],key).premultiply(yaw).multiply(rotation(last,key).invert())
    for(let i=from;i<frames.length;i++){
      const u=Math.min(1,(i-from)/(to-from))
      const correction=new Quaternion().slerp(delta,u*u*(3-2*u))
      put(frames[i],key,rotation(frames[i],key).premultiply(correction))
    }
  }
}

// Curated support windows on these exact 30 Hz takes, inclusive.
// A pivot may rest on only the toes. Swinging feet must never anchor
// just because their sole stays close to the ground.
const {heelL,toeL,heelR,toeR}=contacts
const left=heelL|toeL,right=heelR|toeR
const support:Record<string,[number,number,number][]>={
  Walk_Fwd_Loop:[[0,10,heelL],[40,40,heelL],[5,24,toeL],[20,25,heelR],[0,4,toeR],[25,40,toeR]],
  Jog_Fwd_Loop:[[1,5,toeL],[15,19,toeR]],
  Crouch_Fwd_Loop:[[0,23,heelL],[59,60,heelL],[0,38,toeL],[60,60,toeL],
    [30,49,heelR],[0,4,toeR],[34,60,toeR]],
  Crouch_Idle_Loop:[[0,88,left|toeR]],
  Turn90_L:[[0,12,heelL],[0,10,toeL],[13,13,toeL],[14,34,right],[31,34,left]],
  Turn90_R:[[0,12,left],[13,30,toeR],[16,30,heelR],[30,30,left]],
}
function compile(take:Take,animation:string,endFrame?:number,idleReference?:MotionClip){
  const {clip,report}=bakeClip(take,{animation,fps:30,end:endFrame===undefined?undefined:endFrame/30,
    license:'CC0-1.0',credit:'Quaternius',url:prefix+(take===second?'-2':'')})
  align(clip,idleReference)
  shoes(take,clip,report.resize)
  if(animation==='Turn90_L'||animation==='Turn90_R')landTurn(clip,animation==='Turn90_L'?'L':'R')
  const windows=support[animation]
  for(const [i,f] of clip.frames.entries()){
    f.contact=0
    for(const [start,end,bit] of windows)if(i>=start&&i<=end)f.contact|=bit
  }
  if(animation.endsWith('_Loop')){
    // Remove sub-degree source seam errors. Keep per-lap displacement.
    const a=clip.frames[0],b=clip.frames.at(-1)!
    b.q=a.q.slice()
    b.curl=[...a.curl]
    b.hip=[...a.hip]
  }
  return readClip(clip)
}
const crouch=compile(first,'Crouch_Fwd_Loop')
const clips={
  walk:compile(second,'Walk_Fwd_Loop'),
  run:compile(first,'Jog_Fwd_Loop'),
  crouch,
  crouchIdle:compile(first,'Crouch_Idle_Loop',undefined,crouch),
  turnL:compile(first,'Turn90_L',34),
  turnR:compile(first,'Turn90_R',30),
}
// Check interpolated poses as well as keys. Use the same ankle offsets
// and sole endpoints as the avatar player and bakeClip.
function verify(clip:MotionClip){
  const end=clip.frames.at(-1)!,name=clip.source.name
  const expectedYaw=name==='Turn90_L'?Math.PI/2:name==='Turn90_R'?-Math.PI/2:0
  const moving=name.endsWith('Fwd_Loop')
  if(Math.abs(end.yaw-expectedYaw)>.0001||end.travel[0]!==0||
    (moving?end.travel[1]>=0:end.travel[1]!==0))throw Error(name+' · 方向异常')
  const steps=16*(clip.frames.length-1)
  let lowest=Infinity
  for(let i=0;i<=steps;i++){
    const pose=sampleClip(clip,i/steps*clip.duration)
    const q=(key:Joint)=>new Quaternion().fromArray(pose.q[key])
    for(const k of sides){
      const ankleY=pose.hip[1]+new Vector3(k==='L'?-.089:.089,0,0).applyQuaternion(q('hip')).y
        +new Vector3(0,-size.thigh,0).applyQuaternion(q(`thigh${k}`)).y
        +new Vector3(0,-size.shin,0).applyQuaternion(q(`shin${k}`)).y
      for(const z of [.054,-.216]){
        const y=ankleY+new Vector3(0,-size.ankle,z).applyQuaternion(q(`foot${k}`)).y
        lowest=Math.min(lowest,y)
        const bit=z>0?contacts[`heel${k}`]:contacts[`toe${k}`]
        if(i%16===0&&(pose.contact&bit)&&y>.021)throw Error(name+' · 支撑脚离地 '+i/16)
      }
    }
  }
  if(!(lowest>=0))throw Error(name+' · 鞋底穿地')
  console.log(name,clip.frames.length,clip.duration,end.travel,end.yaw,'min Y',round(lowest))
}
for(const clip of Object.values(clips))verify(clip)
writeFileSync(new URL('../../../src/systems/clips/ual.generated.json',import.meta.url),JSON.stringify(clips)+'\n')
