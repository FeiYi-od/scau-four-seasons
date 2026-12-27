// SPDX-License-Identifier: MIT
// Only this conversion script is MIT. The adapted motion files retain
// the attribution and licence of their respective recordings.
import {mkdirSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {Euler,Quaternion,Vector3} from 'three'
import {anatomy as size} from '../../../src/view/avatar/identity'
import {joints,quantization,readClip,type MotionClip} from '../../../src/systems/clips'
import {bakeClip} from './bake'
import {loadTake} from './load'
import {alignCycle} from './cycle'

const sources={
  Neutral_ID:'71aead2e3246bdb47a5b839cb3e60e0574e9a1a046c071cc147e2922a35f259f',
  Neutral_SW:'07225ded6df11c4eb97a7b42e6121a9e985ae7e8d0f56f9ca971429f9c507ad9',
  Neutral_FR:'f46ca526027a3654c8939a0123413f6008906fb32125d5e885eafcaa830831cb',
  Male2_B3_Walk:'6cf2fcba98c7dc5c827896edccc16a8a9444350a8833a24e8ac7f6267c81cab3',
  Male2_B5_WalkBackwards:'736e9c33d4928ef3ecb246c0f379375821c7cf2cf110e590131fcd8b7f8f1987',
  Male2_C3_Run:'ef33bc8c0c3472f35cb01f494265bdf383dcff006efbe88d0762ab1572f0021c',
  Male2_B1_StandToWalk:'deb6cf43aa2faaaccd734853dff8567736a49126e1263aee532478d49beea7c6',
  Male2_B2_WalkToStand:'793c7f48418c9eee4dea95077e2a2685a786f66a74dc0046b55510ed00075347',
  Male2_C1_StandToRun:'d026465c5db9008975563e5adf69a96c50480edffa91ac5817bb5af69acdf11f',
  Male2_C2_RunToStand:'a5ce87def5ebb74267329b75c1221975efb1834e84bde257534d377d2655d63f',
  Male2_C4_RunToWalk:'aeed23dc64b38ba5e935c75bb67340cca6bae75801ebc03debb36ea9cd929589',
  Male2_C5_WalkToRun:'329b6dadf6d8e4a10394371a95f349dbd879844da7bbde8c2529e6ef7e487326',
  Male2_E1_JabLeft:'4decf021c38de4ba56120ffe4013964a12e34db1fbcd64c33a4cd5861370e91c',
  Male2_E4_CrossRight:'d218e221170a04b06cfda704470a62100c1bbe751807f28026c0f3ece5aa6cd7',
  Male2_G2_FrontKick:'2a811aed679dca3df98bf4dc1cdd39ae1353aa49dd64210ab7df32ec02dd8592',
  Male2_G18_PushKickRight:'dd9681292f5a0af6427f3361f607b562f57bf75dcf96ccffcc3d911f3ac5865e',
  Male2_E16_BodyJabLeft:'68c84db089c4c215cdae8ad2e060121de2dcc9f4ea7e14de972f7e38edb1cc0f',
  Male2_E14_BodyCrossRight:'75da859d238dbbb357cb36515a8edec1695aa77cabf21a69c559d9213d792fa1',
  Male2_D1_StandToReady:'1aeebbc888da69fb55128aabff7138e351d0677b3d1ebefb20aa5383aab61e93',
  Male2_D4_ReadyToRelax:'9a2324c7ce58a6d83c457e96d381bac432171c4ff195a467112e6038baec7dd6'
}

// Source indices are zero based and inclusive. Loops have a second
// footfall between the two matching contacts. Cuts never wrap.
const cycles:[keyof typeof sources,string,number,number,number][]=[
  ['Neutral_ID','rest',744,834,924],
  ['Neutral_SW','side',1511,1550,1582],
  ['Neutral_FR','jog',500,523,547],
  ['Male2_B3_Walk','walk',49,63,79],
  ['Male2_B5_WalkBackwards','backstep',72,88,103],
  ['Male2_C3_Run','run',30,42,54],
  ['Male2_D1_StandToReady','guard',53,69,85]
]
const transitions:[keyof typeof sources,string,number,number][]=[
  ['Male2_B1_StandToWalk','walk-start',20,60],
  ['Male2_B2_WalkToStand','walk-stop',61,102],
  ['Male2_C1_StandToRun','run-start',43,90],
  ['Male2_C2_RunToStand','run-stop',12,56],
  ['Male2_C4_RunToWalk','slow',7,52],
  ['Male2_C5_WalkToRun','accelerate',25,68],
  ['Male2_D1_StandToReady','guard-up',14,55],
  ['Male2_D4_ReadyToRelax','guard-down',34,106]
]
// Strike facing is measured on the extending limb. The performer
// starts in a staggered stance, so its hip yaw is not the attack axis.
const attacks:[keyof typeof sources,string,number,number,number][]=[
  ['Male2_E1_JabLeft','jab',24,54,35],
  ['Male2_E4_CrossRight','cross',8,48,21],
  ['Male2_G2_FrontKick','front',8,44,22],
  ['Male2_G18_PushKickRight','push',3,45,28],
  ['Male2_E16_BodyJabLeft','jab-body',10,43,21],
  ['Male2_E14_BodyCrossRight','cross-body',19,58,31]
]
const [accad,style,output]=process.argv.slice(2)
if(!output)throw Error('performances.ts <Male2_bvh folder> <100STYLE folder> <new output folder>')
mkdirSync(output)
async function bake(file:keyof typeof sources,name:string,a:number,b:number){
  const lab=file.startsWith('Male2_')
  const dt=lab?.0333333:.016667
  const take=await loadTake(join(lab?accad:style,file+'.bvh'))
  if(take.sha256!==sources[file])throw Error('Unrecognised take '+file)
  const credit=lab?'Open Motion Project, ACCAD/The Ohio State University':
    'The 100STYLE Dataset - Ian Mason (Mason, Starke, Komura 2022)'
  return bakeClip(take,{name,start:a*dt,end:b*dt,fps:60,metres:.01,head:'first',
    license:lab?'CC BY 3.0':'CC BY 4.0',
    credit:credit+'. '+file+'.bvh '+a+'–'+b+'. Trimmed and retargeted for Wushan.',
    url:lab?'https://accad.osu.edu/research/motion-lab/mocap-system-and-data':'https://zenodo.org/records/8127870'}).clip
}
type Sweep={apex:number;path:number[][]}
function store(clip:MotionClip,sweep?:Sweep){
  // BVH head bind axes differ even across files from one lab. Aim the
  // average gaze along the travel line, preserving the performer's lead.
  const gaze=joints.indexOf('head')*4,neck=joints.indexOf('neck')*4
  const head=clip.frames.map(f=>new Quaternion().fromArray(f.q,gaze).normalize())
  const ref=head[0],sum=new Quaternion(0,0,0,0)
  for(const r of head){
    const s=r.dot(ref)<0?-1:1
    sum.set(sum.x+s*r.x,sum.y+s*r.y,sum.z+s*r.z,sum.w+s*r.w)
  }
  sum.normalize().invert()
  for(const [i,f] of clip.frames.entries()){
    const aligned=head[i].multiply(sum)
    const lower=new Quaternion().fromArray(f.q,4*joints.indexOf('thorax')).normalize().slerp(aligned,.46)
    aligned.toArray().forEach((x,k)=>f.q[gaze+k]=Math.round(quantization*x))
    lower.toArray().forEach((x,k)=>f.q[neck+k]=Math.round(quantization*x))
  }
  const {source,frames}=readClip(clip)
  console.log(source.name,frames.length,frames[0].contact,frames[Math.floor(frames.length/2)].contact,frames.at(-1)!.contact)
  writeFileSync(join(output,source.name+'.json'),JSON.stringify(sweep?{...clip,sweep}:clip)+'\n',{flag:'wx'})
}
const round=(x:number)=>Math.round(x*1e5)/1e5
function orient(clip:MotionClip,yaw:number){
  const inverse=new Quaternion().setFromAxisAngle(new Vector3(0,1,0),-yaw)
  for(const f of clip.frames){
    f.hip=new Vector3(...f.hip).applyQuaternion(inverse).toArray().map(round) as typeof f.hip
    for(let j=0;j<f.q.length;j+=4){
      const q=new Quaternion().fromArray(f.q,j).normalize().premultiply(inverse)
      q.toArray().forEach((x,i)=>f.q[j+i]=Math.round(x*quantization))
    }
  }
}
for(const [file,key,start,other,end] of cycles){
  const clip=await bake(file,key,start,end)
  const mid=(other-start)*(file.startsWith('Male2_')?2:1)
  store(alignCycle(clip,mid,true))
}
for(const [file,key,start,end] of transitions){
  const clip=await bake(file,key,start,end)
  const [x,z]=clip.frames.at(-1)!.travel
  if(!key.startsWith('guard'))orient(clip,Math.atan2(-x,-z))
  else{
    // Remove the dojo's step around the opponent. View heading remains
    // authoritative when the guard is entered while moving.
    for(const f of clip.frames)orient({...clip,frames:[f]},f.yaw)
  }
  store(clip)
}
for(const [file,key,start,end,impact] of attacks){
  const clip=await bake(file,key,start,end)
  const kick=key==='front'||key==='push'
  const l=key.startsWith('jab')
  const apex=(impact-start)*2
  const limb=(index:number)=>{
    const q=(k:typeof joints[number])=>new Quaternion().fromArray(clip.frames[index].q,joints.indexOf(k)*4).normalize()
    const bend=kick?new Vector3(.089,0,0).applyQuaternion(q('hip'))
        .add(new Vector3(0,-size.thigh,0).applyQuaternion(q('thighR'))):
      new Vector3(0,size.thorax,0).applyQuaternion(q('spine'))
        .add(new Vector3(l?-size.shoulder:size.shoulder,size.spine-size.thorax,size.shoulderZ).applyQuaternion(q('thorax')))
        .add(new Vector3(0,-size.arm,0).applyQuaternion(q(l?'armL':'armR')))
    const end=bend.clone().add(new Vector3(0,kick?-size.shin:-size.sleeve-.069,0)
      .applyQuaternion(q(kick?'shinR':l?'sleeveL':'sleeveR')))
    const pitch=kick?new Euler().setFromQuaternion(q('footR'),'YXZ').x:0
    return {end,bend,pitch}
  }
  const axis=limb(apex).end
  orient(clip,Math.atan2(-axis.x,-axis.z))
  // Store the measured limb and pole next to the exact rotation samples.
  // The fixed-step sweep does not need a Three.js scene or a second mixer.
  const path=clip.frames.map((_,i)=>{
    const {end,bend,pitch}=limb(i)
    if(kick)end.add(new Vector3(0,-.079,-.151).applyAxisAngle(new Vector3(1,0,0),Math.min(.31,Math.max(-.92,pitch))))
    return [...end.toArray(),...bend.toArray(),pitch].map(round)
  })
  store(clip,{apex,path})
}
