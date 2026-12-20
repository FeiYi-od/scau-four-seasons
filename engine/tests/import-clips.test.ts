// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync,mkdtempSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {AnimationClip,Bone,Group,Quaternion,QuaternionKeyframeTrack,Vector3} from 'three'
import {loadTake} from '../scripts/avatar/clips/load'
import {bakeClip} from '../scripts/avatar/clips/bake'
import {compareClips} from '../scripts/avatar/clips/compare'
import {mapSkeleton} from '../scripts/avatar/clips/names'
import {gunzipSync} from 'node:zlib'
import {createAvatar,type AvatarFrame} from '../src/view/avatar'
import {anatomy} from '../src/view/avatar/identity'
import {readClip,sampleClip,joints,quantization} from '../src/systems/clips'
import {createClipPlayer} from '../src/systems/clips/drive'

const load=(name:string)=>readClip(JSON.parse(readFileSync('src/systems/clips/samples/'+name+'.json','utf8')))
const skin=Uint8Array.from(gunzipSync(readFileSync('public/models/player.bin.gz'))).buffer
const walk:AvatarFrame={dt:1/90,time:0,speed:1.62,strafe:0,grounded:true,vertical:0,action:'free',
  pitch:-.09,charge:0,steer:0,release:0,held:null,carry:null,ride:null,ground:{height:()=>0,rise:0}}

test('a captured greeting overlays one real arm without moving the actor, grip on the other side or either foot',()=>{
  const a=createAvatar(skin),r=a.rig
  const wave=createClipPlayer(load('welcome'),r,anatomy)
  const protectedBones=[a.root,r.hip,r.kneeL,r.kneeR,r.footL,r.footR,r.armL,r.handL,r.tipsL]
  const values=()=>protectedBones.flatMap(b=>[...b.position.toArray(),...b.quaternion.toArray(),...b.scale.toArray()])
  let high=0,low=Infinity,minTip=Infinity,maxTip=-Infinity
  try{
    for(let i=0;i<=195;i++){
      const t=i/90
      a.update({...walk,time:t})
      const before=values()
      wave.apply(t,{right:1,torso:.18,head:.42})
      assert.deepEqual(values(),before)
      assert(Math.abs(r.armR.position.distanceTo(r.elbowR.position)-anatomy.arm)<1e-6)
      assert(Math.abs(r.elbowR.position.distanceTo(r.handR.position)-anatomy.sleeve)<1e-6)
      if(i>32&&i<112){
        minTip=Math.min(minTip,r.tipsR.position.x)
        maxTip=Math.max(maxTip,r.tipsR.position.x)
      }
      high=Math.max(high,r.handR.position.y)
      low=Math.min(low,r.handR.position.y)
    }
    assert(high>1.48&&low<1.01&&maxTip-minTip>.09)
  }finally{a.dispose()}
})

test('the three one-shot gestures and the idle drive the skinned body at arbitrary times without retaining clock state',()=>{
  const a=createAvatar(skin),r=a.rig
  try{
    for(const name of ['welcome','guide','conversation','relaxed']){
      const clip=load(name),player=createClipPlayer(clip,r,anatomy)
      assert.notEqual(clip.source.license,'UNVERIFIED')
      a.update({...walk,speed:0})
      const zero=sampleClip(clip,0)
      assert.deepEqual(sampleClip(clip,-1),zero)
      assert.deepEqual(sampleClip(clip,clip.duration*2),sampleClip(clip,clip.duration))
      const at=clip.duration*.51
      const sample=structuredClone(player.apply(at))
      player.apply(.045)
      assert.deepEqual(player.apply(at),sample)
      if(name==='guide'){
        a.update({...walk,speed:0})
        player.apply(at,{left:.83,torso:.33,head:.45})
        assert(r.handL.position.x<-.5&&r.handL.position.y>1.47)
      }
      for(const bone of Object.values(r)){
        assert(bone.position.toArray().every(Number.isFinite))
        assert(Math.abs(bone.quaternion.length()-1)<1e-6)
      }
      const pad=r.hip.parent!.getObjectByName('pullR')!
      assert(pad.position.distanceTo(r.fingersR.position)<1e-6)
    }
  }finally{a.dispose()}
})

test('partial wrist turns follow the forearm across a world-space half-turn and hands fade without a finger pop',()=>{
  const a=createAvatar(skin),r=a.rig
  try{
    a.update(walk)
    const base=r.fingersR.quaternion.clone()
    createClipPlayer(load('relaxed'),r,anatomy).apply(0,{right:.001})
    assert(base.angleTo(r.fingersR.quaternion)<.01)

    const clip=load('welcome')
    clip.frames.length=2
    clip.duration=1
    for(const [i,frame] of clip.frames.entries()){
      for(const [key,degrees] of [['sleeveR',90],['handR',179+i*2]] as const){
        const a=degrees*Math.PI/360
        frame.q.splice(4*joints.indexOf(key),4,0,Math.round(Math.sin(a)*quantization),0,Math.round(Math.cos(a)*quantization))
      }
    }
    const driver=createClipPlayer(clip,r,anatomy)
    const apply=(t:number)=>{
      for(const b of [r.sleeveR,r.handR,r.fingersR,r.tipsR])b.quaternion.identity()
      driver.apply(t,{right:.5})
      return r.handR.quaternion.clone()
    }
    assert(apply(0).angleTo(apply(1))<.025)
  }finally{a.dispose()}
})

// A locally authored 18-node calibration rig. The exact same translation is
// encoded independently in all three formats, with no external sample files.
const skeleton:[string,number,number,number,number][]=[
  ['Pelvis',0,0,90,0],['Spine1',1,0,24,0],['Neck',2,0,30,0],['Head',3,0,11,0]
]
for(const side of ['L','R']){
  const n=skeleton.length,dir=side==='L'?-1:1
  skeleton.push([`${side}_Hip`,1,dir*9,0,0],[`${side}_Knee`,n+1,0,-41,-2],[`${side}_Ankle`,n+2,0,-39,2],
    [`${side}_Foot`,n+3,0,-7,-15],[`${side}_Shoulder`,2,dir*18,22,0],[`${side}_Elbow`,n+5,0,-27,0],[`${side}_Wrist`,n+6,0,-25,-1])
}
function fbx(){
 const lines=['; FBX 7.4.0 project file','FBXHeaderExtension:  {','\tFBXVersion: 7400','}','Objects:  {']
 const links=[]
 for(const [i,[name,parent,x,y,z]] of skeleton.entries()){
  lines.push(`\tModel: ${i+1}, "Model::${name}", "LimbNode" {`,'\t\tProperties70:  {',
    `\t\t\tP: "Lcl Translation", "Lcl Translation", "", "A",${x},${y},${z}`,'\t\t}','\t}')
  links.push(`\tC: "OO",${i+1},${parent}`)
 }
 lines.push('\tAnimationStack: 100, "AnimStack::Trial", "" {','\t}','\tAnimationLayer: 101, "AnimLayer::Layer", "" {','\t}',
   '\tAnimationCurveNode: 102, "AnimCurveNode::T", "" {','\t}','\tAnimationCurve: 103, "AnimCurve::Z", "" {',
   '\t\tKeyTime: *3 {','\t\t\ta: 0,23093079000,46186158000','\t\t}','\t\tKeyValueFloat: *3 {','\t\t\ta: 0,-25,-50','\t\t}','\t}',
   '}','Connections:  {',...links,'\tC: "OO",101,100','\tC: "OO",102,101','\tC: "OP",102,1,"Lcl Translation"','\tC: "OP",103,102,"d|Z"','}')
 return lines.join('\n')+'\n'
}
function bvh(){
  const lines=['HIERARCHY']
  const add=(i:number)=>{
    const [name,parent,x,y,z]=skeleton[i]
    lines.push((parent?'JOINT ':'ROOT ')+name,'{',`OFFSET ${x} ${y} ${z}`,
      parent?'CHANNELS 3 Zrotation Yrotation Xrotation':'CHANNELS 6 Xposition Yposition Zposition Zrotation Yrotation Xrotation')
    skeleton.forEach((child,j)=>{if(child[1]===i+1)add(j)})
    lines.push('}')
  }
  add(0)
  lines.push('MOTION','Frames: 3','Frame Time: 0.5')
  for(const z of [0,-25,-50])lines.push(`0 0 ${z}`+' 0 0 0'.repeat(skeleton.length))
  return lines.join('\n')+'\n'
}
function glb(external=false,duration=1){
  const data=Buffer.from(new Float32Array([0,duration*.5,duration, 0,90,0, 0,90,-25, 0,90,-50]).buffer)
  const doc={
    asset:{version:'2.0'},scenes:[{nodes:[0]}],scene:0,
    nodes:skeleton.map(([name,,x,y,z],i)=>({name,translation:[x,y,z],
      children:skeleton.flatMap((row,j)=>row[1]===i+1?[j]:[])})),
    buffers:[{byteLength:data.length,...(external?{uri:'external.bin'}:{})}],
    bufferViews:[{buffer:0,byteOffset:0,byteLength:12},{buffer:0,byteOffset:12,byteLength:36}],
    accessors:[{bufferView:0,componentType:5126,count:3,type:'SCALAR',min:[0],max:[duration]},
      {bufferView:1,componentType:5126,count:3,type:'VEC3'}],
    animations:[{name:'Trial',samplers:[{input:0,output:1}],channels:[{sampler:0,target:{node:0,path:'translation'}}]}]
  }
  const body=Buffer.from(JSON.stringify(doc)),size=(body.length+3)&~3
  const result=Buffer.alloc(28+size+data.length,32)
  for(const [i,k] of [0x46546c67,2,result.length,size,0x4e4f534a].entries())result.writeUInt32LE(k,4*i)
  body.copy(result,20)
  result.writeUInt32LE(data.length,20+size)
  result.writeUInt32LE(0x004e4942,24+size)
  data.copy(result,28+size)
  return result
}

test('FBX, BVH and GLB preserve the same HY joint roles, clock and root offsets, including the last frame',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'wushan-clip-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  for(const [ext,bytes] of Object.entries({fbx:fbx(),bvh:bvh(),glb:glb()})){
    const path=join(dir,'test.'+ext)
    writeFileSync(path,bytes)
    const take=await loadTake(path)
    const {clip,report}=bakeClip(take)
    assert.equal(report.metres,.01)
    assert.equal(report.mapping.shoulderL,'L_Shoulder')
    assert.equal(report.mapping.ankleR,'R_Ankle')
    assert.equal(report.mapping.toeR,'R_Foot')
    assert.equal(clip.frames.length,31)
    assert.equal(clip.source.license,'UNVERIFIED')
    assert(Math.abs(sampleClip(clip,.73).root[2]+.365)<.00001)
    assert.equal(sampleClip(clip,1).root[2],-.5)
    assert.equal(sampleClip(clip,2.5,true).root[2],-1.25)
    const crop=bakeClip(take,{start:.25,end:.75,fps:24}).clip
    assert.equal(crop.frames.length,13)
    assert.equal(crop.frames[0].root[2],0)
    assert.equal(crop.frames.at(-1)!.root[2],-.25)
    assert.throws(()=>bakeClip(take,{start:.7,end:.6}))
    assert.throws(()=>bakeClip(take,{fps:241}))
  }
})

test('source clocks rounding to either side of a half-frame keep matching contact schedules',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'wushan-clock-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const a=join(dir,'full.glb'),b=join(dir,'full.bvh')
  writeFileSync(a,glb(false,7.35))
  writeFileSync(b,bvh().replace('Time: 0.5','Time: 3.675005'))
  const x=bakeClip(await loadTake(a)).clip,y=bakeClip(await loadTake(b)).clip
  assert.equal(x.frames.length,222)
  assert.equal(y.frames.length,222)
  const report=compareClips(x,y)
  assert.equal(report.contactDifferences,0)
  assert(report.maxRootMetres<.00002)
})

test('one motion mapper distinguishes SMPL toes and collars from CC and Mixamo foot pivots',async()=>{
  for(const style of ['CC','mixamo','smpl','HY']){
    const nodes=skeleton.map(([key])=>{
      const role=key.slice(2)
      const left=key.startsWith('L_')
      const label=({
        Hip:['Thigh','UpLeg'],Knee:['Calf','Leg'],Ankle:['Foot','Foot'],Foot:['ToeBase','ToeBase'],
        Shoulder:['Upperarm','Arm'],Elbow:['Forearm','ForeArm'],Wrist:['Hand','Hand']
      } as Record<string,string[]>)[role]
      const bone=new Bone()
      const side=left?'Left':'Right'
      if(style==='CC')bone.name='CC_Base_'+(label?key.slice(0,2)+label[0]:key)
      else if(style==='mixamo')bone.name='mixamorig:'+(label?side+label[1]:key==='Pelvis'?'Hips':key)
      else if(style==='smpl')bone.name=(label?side+'_'+role:key).toLowerCase()
      else bone.name=key
      return bone
    })
    const root=new Group()
    for(const [i,[,parent]] of skeleton.entries())(parent?nodes[parent-1]:root).add(nodes[i])
    const helper=new Bone()
    helper.name=style==='mixamo'?'mixamorig:LeftShoulder':'CC_Base_R_ThighTwist01'
    root.add(helper)
    const guide=mapSkeleton(root)
    for(const [k,node] of [['ankleL',6],['toeL',7],['shoulderL',8],['elbowR',16],['wristR',17]] as const)
      assert.equal(guide[k],nodes[node])
    nodes[8].name='custom_upper'
    assert.throws(()=>mapSkeleton(root))
    assert.equal(mapSkeleton(root,{shoulderL:'custom_upper'}).shoulderL,nodes[8])
    assert.throws(()=>mapSkeleton(root,{wristL:nodes[8].name,shoulderL:nodes[8].name}))
  }
})

test('opt-in planting corrects vertical drift without replacing measured displacement or rescheduling the clip',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'wushan-floor-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const path=join(dir,'stand.bvh')
  writeFileSync(path,bvh().replace('0 0 -25 ','0 8 0 ').replace('0 0 -50 ','0 16 0 '))
  const take=await loadTake(path)
  const {clip:raw}=bakeClip(take)
  const {clip,report}=bakeClip(take,{ground:'planted'})
  assert.deepEqual(report.measuredContacts,raw.frames.map(f=>f.contact))
  const compare=compareClips(raw,clip)
  assert.equal(compare.maxRootMetres,0)
  assert.equal(compare.contactDifferences,raw.frames.filter(f=>f.contact!==15).length)
  assert(compare.maxHipMetres>.12)
  assert.deepEqual(clip.frames.map(f=>f.root),raw.frames.map(f=>f.root))
  assert.equal(clip.frames.at(-1)!.root[1],.16)
  assert.equal(raw.frames.at(-1)!.contact,0)
  const a=createAvatar(skin)
  try{
    const p=createClipPlayer(clip,a.rig,anatomy)
    for(let i=0;i<=90;i++){
      assert.equal(p.apply(i/90).contact,15)
      for(const side of ['L','R'] as const){
        const foot=a.rig[`foot${side}`].position
        assert(Math.abs(foot.y-anatomy.ankle-.003)<.0001)
        assert(Math.abs(foot.distanceTo(a.rig[`knee${side}`].position)-anatomy.shin)<1e-6)
      }
    }
  }finally{a.dispose()}
})

test('a malformed take, external GLB and non-finite channels are rejected before driving any body',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'wushan-invalid-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  for(const [name,data] of Object.entries({'link.glb':glb(true),'bad.bvh':bvh().replace('0 0 -50','0 -50')})){
    const file=join(dir,name)
    writeFileSync(file,data)
    await assert.rejects(loadTake(file))
  }
  const clip=load('welcome')
  assert.throws(()=>sampleClip(clip,NaN))
  clip.frames[0].q.fill(0,0,4)
  assert.throws(()=>readClip(clip))
  clip.frames[0].q[3]=quantization
  clip.frames[0].hip[1]=Infinity
  assert.throws(()=>readClip(clip))
})

test('a toe rolling past vertical keeps its heading continuous and an isolated head turn counts as motion',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'wushan-axis-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const path=join(dir,'tilt.glb')
  writeFileSync(path,glb())
  const take=await loadTake(path)
  const rotate=(name:string,angle:number)=>{
    const keys=[0,.5,1]
    const values=keys.flatMap(t=>new Quaternion().setFromAxisAngle(new Vector3(1,0,0),t*angle).toArray())
    take.clips=[new AnimationClip('tilt',1,[new QuaternionKeyframeTrack(name+'.quaternion',keys,values)])]
    return bakeClip(take)
  }
  const {clip}=rotate('L_Ankle',-1.8)
  const at=(i:number)=>new Quaternion().fromArray(sampleClip(clip,i/30).q.footL)
  let peak=0
  for(let i=1;i<clip.frames.length;i++)peak=Math.max(peak,at(i-1).angleTo(at(i)))
  assert(peak<.061)
  assert(at(0).angleTo(at(30))>1.79)
  const turn=rotate('Head',.34)
  assert(turn.report.motion<.00001)
  assert(Math.abs(turn.report.rotationRadians-.34)<1e-6)
  const crop=bakeClip(take,{start:.5})
  const recentered=bakeClip(take,{start:.5,head:'first'})
  const angle=(c:typeof turn)=>new Quaternion().angleTo(new Quaternion().fromArray(sampleClip(c.clip,0).q.head))
  assert(Math.abs(angle(crop)-.17)<.0001)
  assert(angle(recentered)<.0001)
  assert.throws(()=>rotate('Head',0),/没有检测到/)
})
