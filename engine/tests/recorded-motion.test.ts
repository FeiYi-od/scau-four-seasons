// SPDX-License-Identifier: MIT
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Quaternion,Vector3,type SkinnedMesh} from 'three'
import {readClip,sampleClip} from '../src/systems/clips'
import {createAvatar,type AvatarFrame} from '../src/view/avatar'
import {RecordedMotion} from '../src/view/avatar/recordedMotion'
import {lowHeight} from '../src/systems/stance'
import {crouchLift,strideLift} from '../src/view/avatar/crouch'

const bytes=Uint8Array.from(gunzipSync(readFileSync('public/models/player.bin.gz'))).buffer
const read=(name:string)=>readClip(JSON.parse(readFileSync('src/systems/clips/100style/'+name+'.json','utf8')))
const frame:AvatarFrame={dt:1/90,time:0,speed:0,strafe:0,locomotion:true,action:'free',held:null,ride:null,
  carry:null,charge:0,release:0,steer:0,grounded:true,vertical:0,pitch:-.105,crouchRoom:1,strideRoom:1}
const ground=(yaw:number,z=0,reset=false)=>({rise:0,height:()=>0,motion:{x:0,z,yaw,reset}})

test('100STYLE / raw take credits, closed seams and distinct angular ranges survive conversion',()=>{
  for(const name of ['low-rest','low-walk','low-stride','low-fast','low-side','low-back','pivot','cut','reverse','low-pivot','low-cut','low-reverse']){
    const {frames,source}=read(name)
    assert.equal(source.name,name)
    assert.equal(source.format,'bvh')
    assert.equal(source.license,'CC BY 4.0')
    assert.match(source.credit??'',/100STYLE.*\.bvh/)
    assert.match(source.sha256,/^[a-f\d]{64}$/)
    const start=frames[0],end=frames.at(-1)!
    if(/pivot|cut|reverse/.test(name)){
      const angle=Math.abs(end.yaw-start.yaw)
      assert(angle>(name.endsWith('reverse')?2.9:1.05)&&angle<(name.endsWith('reverse')?3.46:1.91),name)
    }else{
      assert.deepEqual(end.q,start.q)
      assert.deepEqual(end.hip,start.hip)
      assert.equal(end.contact,start.contact)
      if(!name.endsWith('rest')){
        assert(start.contact&3)
        assert(frames[(frames.length-1)/2].contact&12)
      }
    }
  }
})

test('100STYLE / sampled joints are driven by the source clips at the live step phase',()=>{
  const phase=.691
  for(const [name,speed,strafe] of [['low-walk',.71,0],['low-fast',2.6,0],['low-back',-.74,0],['low-side',0,.82]] as const){
    const clip=read(name),pose=sampleClip(clip,phase*clip.duration)
    const motion=new RecordedMotion()
    motion.update({...frame,speed,strafe},phase,frame.dt,1,1,1,true)
    for(const joint of ['armL','thighR','shinL','thorax','footL'] as const){
      assert(motion.q[joint].angleTo(new Quaternion().fromArray(pose.q[joint]))<.001,name+' '+joint)
    }
    assert(motion.hip.distanceTo(new Vector3(...pose.hip))<.00001)
    assert(motion.feet.every(f=>f.weight===1))
    motion.update({...frame,grounded:false},phase,frame.dt,1,1,1,false)
    assert.equal(motion.weight,0)
    assert(motion.feet.every(f=>!f.weight&&!f.pivot))
  }
})

test('100STYLE / turns mirror left and right, sample a planted pivot and finish a moving U-turn',()=>{
  for(const low of [0,1])for(const pivot of [false,true]){
    const left=new RecordedMotion(),right=new RecordedMotion()
    const speed=pivot?0:1.45
    for(let i=0;i<=51;i++){
      for(const [j,m] of [left,right].entries()){
        const delta=(j?1:-1)*(pivot?.035:.064)
        m.update({...frame,speed,turnPhase:pivot?Math.PI*i/52:0,pivotWeight:pivot?1:0,
          ground:ground(delta,-speed*frame.dt,i===0)},.21,frame.dt,low,pivot?0:1,1,i===0)
      }
      if(i<14)continue
      const name=(low?'low-':'')+(pivot?'pivot':i*.064<=1.49?'cut':'reverse')
      assert.equal(left.turnName,name)
      assert.equal(right.turnName,name)
      const q=left.q.shinL
      assert(new Quaternion(q.x,-q.y,-q.z,q.w).angleTo(right.q.shinR)<.001)
      assert(Math.abs(left.feet[0].x+right.feet[1].x)<.00001)
      if(pivot){
        assert.equal(right.feet[0].pivot,1)
        if(i===26){
          const clip=read(name),pose=sampleClip(clip,.5*clip.duration)
          const raw=clip.frames.at(-1)!.yaw>0?right:left
          assert(raw.q.armR.angleTo(new Quaternion().fromArray(pose.q.armR))<.001)
        }
      }
    }
  }
})

test('100STYLE / the open stride carries the hips above the compressed walk without piercing the roof',()=>{
  const heights:number[]=[]
  for(const room of [0,1]){
    const a=createAvatar(bytes),r=a.rig
    const mesh=a.root.getObjectByName('player-skin') as SkinnedMesh
    const pos=mesh.geometry.attributes.position,v=new Vector3()
    const crown=Array.from({length:pos.count},(_,i)=>i).filter(i=>pos.getY(i)>1.58&&i%5===0)
    assert(crown.length>0)
    let y=0,min=1,max=0
    try{
      for(let i=0;i<160;i++){
        a.update({...frame,dt:1/60,time:i/60,crouch:1,strideRoom:room,speed:.76,stridePhase:(i%52)/52,
          ground:ground(0,-.76/60,i===0)})
        if(i<56)continue
        a.root.updateMatrixWorld(true)
        const h=r.hip.position.y
        min=Math.min(min,h);max=Math.max(max,h);y+=h
        for(const j of crown){
          const top=mesh.applyBoneTransform(j,v.fromBufferAttribute(pos,j)).y
          assert(top<lowHeight+crouchLift+room*strideLift+.004,'crown '+[i,room,top])
        }
        assert(r.kneeL.position.distanceTo(r.kneeR.position)>.15)
        assert(r.footR.position.x-r.footL.position.x>.1)
        for(const leg of [r.thighL,r.thighR,r.shinL,r.shinR])assert(Math.abs(leg.scale.y-1)<.00001)
      }
      if(room)assert(max-min>.013&&max-min<.075,'pelvic excursion '+[min,max])
      heights.push(y/104)
    }finally{a.dispose()}
  }
  assert(heights[1]-heights[0]>.113,heights.join(' '))
})

test('100STYLE / repeated pivots keep one planted foot and never rewind on the final frame',()=>{
  for(const crouch of [0,1])for(const group of [1,3]){
    const a=createAvatar(bytes),r=a.rig
    const dt=group/90
    const bones=[r.head,r.handL,r.handR,r.footL,r.footR]
    const previous=bones.map(()=>new Vector3())
    const up=new Vector3(0,1,0),current=new Vector3()
    let time=0,yaw=0,step=0,high=0,head=0,wrist=0,shoe=0
    try{
      for(const angle of [0,1.08,1.08,-.89,-1.12,.92,0]){
        const start=yaw
        for(let tick=group;tick<=30;tick+=group){
          const u=tick/30,heading=start+angle*u*u*(3-2*u),delta=heading-yaw
          const t=angle?u:0
          a.update({...frame,time,dt,crouch,yaw:heading,turnRate:delta/dt,
            turnPhase:Math.PI*(step+t),pivotWeight:t>0&&t<1?1:0,
            ground:ground(delta,0,time===0)})
          if(time>.34){
            high=Math.max(high,Math.min(...a.soles.map(s=>s.clearance)))
            assert(r.kneeL.position.distanceTo(r.kneeR.position)>.124)
          }
          for(const [i,bone] of bones.entries()){
            current.copy(bone.position).applyAxisAngle(up,heading)
            if(time>.34){
              const speed=current.distanceTo(previous[i])/dt
              if(i===0)head=Math.max(head,speed)
              else if(i<=2)wrist=Math.max(wrist,speed)
              else shoe=Math.max(shoe,speed)
            }
            previous[i].copy(current)
          }
          time+=dt;yaw=heading
        }
        if(angle)step++
      }
      const info=JSON.stringify({crouch,group,high,head,wrist,shoe})
      assert(high<.01&&head<3&&wrist<5.5&&shoe<4.7,info)
    }finally{a.dispose()}
  }
})
