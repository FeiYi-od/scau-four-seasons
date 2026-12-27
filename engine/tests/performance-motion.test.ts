// SPDX-License-Identifier: MIT
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Quaternion,Vector3} from 'three'
import {DT,HZ} from '../src/kernel/protocol'
import {joints,readClip,sampleClip} from '../src/systems/clips'
import reactions from '../src/systems/clips/performance/reactions.json'
import {responseTicks,type Impact} from '../src/systems/community/impact'
import {COMBO_WINDOW,CONTACT_TICKS,meleeDuration,peakTick,strikePose,type StrikeFrame} from '../src/systems/strike'
import {strikeTakes} from '../src/systems/strikeTrack'
import {createAvatar,type AvatarFrame} from '../src/view/avatar'
import {Locomotion} from '../src/view/avatar/locomotion'
import {RecoilSample} from '../src/view/avatar/recoilSample'
import {standingClips} from '../src/view/avatar/standingMotion'

const still:AvatarFrame={dt:DT,time:0,speed:0,strafe:0,grounded:true,vertical:0,locomotion:true,
  ride:null,steer:0,pitch:0,held:null,charge:0,release:0,carry:null,action:'free',ground:{height:()=>0,rise:0}}
const changes=['walk-start','accelerate','slow','walk-stop','run-start','run-stop','guard-up','guard-down']

test('performance / recorded cycles, transitions and strikes retain provenance and non-static poses',()=>{
  const transitions=changes.map(k=>readClip(JSON.parse(readFileSync('src/systems/clips/performance/'+k+'.json','utf8'))))
  for(const {source,frames,duration} of [...standingClips,...transitions,...strikeTakes.map(t=>t.clip)]){
    const style=['rest','jog','side','side-left'].includes(source.name)
    assert.equal(source.format,'bvh')
    assert.equal(source.license,style?'CC BY 4.0':'CC BY 3.0')
    assert.match(source.credit,style?/100STYLE.*Neutral_.*\.bvh/:/ACCAD.*Male2_.*\.bvh/)
    assert.match(source.url,style?/zenodo.org\/records\/8127870/:/accad.osu.edu\//)
    assert(Math.abs((frames.length-1)/duration-60)<2,source.name)
    assert(frames.some(f=>f.q.some((x,i)=>Math.abs(x-frames[0].q[i])>100)),source.name)
  }
  for(const {frames,source} of standingClips){
    const end=frames.at(-1)!
    assert.deepEqual(end.q,frames[0].q,source.name)
    assert.deepEqual(end.hip,frames[0].hip,source.name)
    assert.equal(end.contact,frames[0].contact)
    assert(frames[0].contact&3)
    assert(frames[(frames.length-1)/2].contact&12)
  }
})

test('performance / the live mixer follows full-body samples at the support phase in all travel directions',t=>{
  const motion=new Locomotion()
  t.after(()=>motion.dispose())
  let time=0
  for(const [name,speed,strafe] of [['walk',1.25,0],['jog',2.53,0],['run',5.7,0],
    ['backstep',-1,0],['side',0,1],['side-left',0,-1]] as const){
    const clip=standingClips.find(c=>c.source.name===name)!
    for(let i=0;i<=2*HZ;i++){
      const phase=(i/HZ+.31)%1
      motion.update({...still,time,speed,strafe},phase,DT,0,1,1,1,false)
      time+=DT
      if(i<1.5*HZ||i%9)continue
      const pose=sampleClip(clip,phase*clip.duration)
      for(const k of joints){
        const delta=motion.standing.q[k].angleTo(new Quaternion().fromArray(pose.q[k]))
        assert(delta<.01,name+' '+k+' at '+phase+' moved '+delta)
      }
      assert(motion.standing.feet.every(f=>f.weight>0))
    }
  }
})

test('performance / pace and guard changes blend in and out, including an interrupted start',t=>{
  for(const fps of [30,60,90]){
    const motion=new Locomotion(),s=motion.standing,dt=1/fps
    t.after(()=>motion.dispose())
    let time=0
    function tick(speed:number,guard=0){
      motion.update({...still,dt,time,speed,guard},time%1,dt,0,1,speed?1:0,1,false)
      time+=dt
    }
    tick(0)
    for(const [i,speed] of [1.25,5.7,1.25,0,5.7,0,0,0].entries()){
      let peak=0
      for(let j=0;j<fps*.6;j++){
        tick(speed,changes[i]==='guard-up'?1:0)
        if(j===0)assert.equal(s.transition,0)
        if(s.transition>peak){
          assert.equal(s.name,changes[i])
          peak=s.transition
        }
      }
      assert(peak>.4,changes[i]+' at '+fps)
      assert.equal(s.transition,0)
    }
    for(let i=0;i<fps*.16;i++)tick(1.25)
    assert(s.transition>.4)
    const previous=joints.map(k=>s.q[k].clone())
    tick(0)
    assert.equal(s.name,'walk-stop')
    for(const [i,k] of joints.entries())assert(s.q[k].angleTo(previous[i])<.01,k+' at '+fps)
  }
})

test('performance / every strike uses its recorded apex and holds a fractional contact before retracting',()=>{
  for(const [kind,side,y,chained,name] of [
    ['punch',-1,1.3,false,'jab'],['punch',1,1.3,false,'cross'],
    ['punch',-1,.95,false,'jab-body'],['punch',1,.95,false,'cross-body'],
    ['kick',1,.94,false,'front'],['kick',-1,.94,true,'push']
  ] as const){
    const peak=peakTick(kind),duration=meleeDuration(kind),early=peak-2.5
    const pose=(tick:number,stop?:number)=>strikePose({kind,side,phase:tick/duration,aim:{x:0,y,yaw:0,step:0},chained,stop})
    const take=strikeTakes.find(t=>t.clip.source.name===name)!
    const hit=pose(peak)
    assert.equal(hit.clip.source.name,name)
    assert(Math.abs(hit.path.time-take.apex*take.seconds)<1e-6)
    assert(Math.abs(hit.point[1]-y)<1e-6)
    const first=pose(early,early)
    assert(first.point[2]>hit.point[2])
    for(let i=0;i<CONTACT_TICKS;i++){
      const held=pose(Math.ceil(early)+i,early)
      assert.deepEqual(held.point,first.point,name)
      assert.equal(held.path.time,first.path.time)
    }
    assert(pose(duration,early).point[2]>first.point[2])
    assert.equal(pose(duration,early).env,0)
  }
})

test('performance / measured reactions follow the incoming direction, recover, and yield to physics on falls',()=>{
  assert.equal(reactions.license,'CC BY 4.0')
  assert.match(reactions.credit,/Chatagnon.*DeCIMo/)
  assert.equal(reactions.rate,50)
  for(const trial of Object.values(reactions.trials)){
    for(const hash of [trial.body,trial.force])assert.match(hash,/^[a-f\d]{64}$/)
    assert(trial.frames.length>reactions.rate)
  }
  for(const response of ['flinch','stagger'] as const){
    const r:Impact={response,at:0,cause:1,side:1,dir:[0,0,1],from:[0,0,0],to:[0,0,.1]}
    const take=(x:number,z:number,age=9,contact=1)=>new RecoilSample().sample(r,new Vector3(x,0,z),age,1,contact)
    const tilt=(sample:RecoilSample)=>new Vector3(0,1,0).applyQuaternion(sample.rotation('chest',1,.7))
    assert.equal(take(0,1,0,0).weight,0)
    assert.equal(take(0,1,responseTicks[response]).weight,0)
    assert.equal(take(0,1).name,response==='flinch'?'touch':'stagger')
    assert.equal(take(1,0).name,response==='flinch'?'side-touch':'lateral')
    if(response==='stagger')assert.equal(take(.6,.8).name,'glance')
    assert(tilt(take(0,1)).z>.05&&tilt(take(0,-1)).z<-.05)
    assert(tilt(take(1,0)).x>.05&&tilt(take(-1,0)).x<-.05)
    assert.equal(new RecoilSample().sample({...r,response:'fall'},new Vector3(0,0,1),9,1,1).weight,0)
  }
})

test('performance / a late second input inside the combo window raises hands from their actual resting pose',t=>{
  const bytes=Uint8Array.from(gunzipSync(readFileSync('public/models/player.bin.gz'))).buffer
  const avatar=createAvatar(bytes)
  t.after(()=>avatar.dispose())
  const duration=meleeDuration('punch'),gap=COMBO_WINDOW-6
  assert(gap>duration)
  for(const kind of ['punch','kick'] as const){
    for(let i=-30;i<=gap;i++){
      const before=[avatar.rig.handL.position.clone(),avatar.rig.handR.position.clone()]
      const melee:StrikeFrame|null=i===gap?{kind,side:-1,combo:2,chained:true,phase:1/meleeDuration(kind)}
        :i>=0&&i<duration?{kind:'punch',side:1,combo:1,phase:i/duration}:null
      avatar.update({...still,time:(i+30)*DT,melee})
      if(i===gap)for(const [j,bone] of [avatar.rig.handL,avatar.rig.handR].entries()){
        const jump=bone.position.distanceTo(before[j])
        assert(jump<.08,kind+' '+bone.name+' moved '+jump+' m on the first tick')
      }
    }
  }
})
