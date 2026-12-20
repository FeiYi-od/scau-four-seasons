// SPDX-License-Identifier: MIT
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Group,Quaternion,SkinnedMesh,Vector3} from 'three'
import {createAvatar,type AvatarFrame} from '../src/view/avatar'
import {HandsetTouch,tapLift} from '../src/view/handsetTouch'

const data=Uint8Array.from(gunzipSync(readFileSync('public/models/player.bin.gz'))).buffer
const standing:AvatarFrame={dt:1/60,time:4,action:'free',grounded:true,vertical:0,speed:0,strafe:0,
  pitch:0,charge:0,release:0,steer:0,carry:null,held:null,ride:null}
const poses:Record<string,Partial<AvatarFrame>>={
  stand:{},walk:{speed:1.85},seat:{action:'sit',sitting:{height:.45,depth:.55,yaw:.26}},low:{crouch:1}
}
function read(actor:ReturnType<typeof createAvatar>,pose:Partial<AvatarFrame>){
  const f={...standing,...pose}
  for(let i=0;i<=80;i++)actor.update({...f,time:4+i/60,handset:Math.min(i/33,1)})
  return {...f,time:4+80/60,dt:0,handset:1}
}

test('phone taps / the skinned index lands on the chosen pixel while the other fingers clear the case',()=>{
  const actor=createAvatar(data),r=actor.rig
  try{
    const mesh=actor.root.getObjectByName('player-skin') as SkinnedMesh
    const {position:p,sleeve}=mesh.geometry.attributes
    const hand:number[]=[]
    for(let i=0;i<p.count;i++)if(p.getX(i)>.22&&p.getY(i)<.88&&sleeve.getX(i)>.95)hand.push(i)
    assert.ok(hand.length>700)
    const v=new Vector3(),goal=new Vector3(),inv=new Quaternion()
    for(const [name,pose] of Object.entries(poses)){
      actor.setModel(name==='low'?'kite':'human')
      const f=read(actor,pose)
      actor.update(f)
      const left=r.handL.position.clone(),head=r.head.quaternion.clone(),phone=r.phone.position.clone()
      for(const [x,y] of [[.5,.5],[.09,.08],[.91,.08],[.09,.92],[.91,.92],[0,.27],[1,0]]){
        goal.set((x-.5)*.0678,(.5-y)*.1451,.0051)
        // The left thumb spans x < −31 mm here. The top corner ends
        // at the 45-degree point of the 7.8 mm radius of the glass.
        if(x===0)goal.x=-.0307
        if(x===1)goal.set(.03162,.07027,.0051)
        for(let j=0;j<=40;j++){
          const phase=j===19?.47:j/40
          const key=name+' at '+[x,y,phase]
          actor.update({...f,handsetTap:{phase,x,y}})
          actor.firstPerson(j%2===0)
          actor.root.updateMatrixWorld(true)
          assert.ok(left.distanceTo(r.handL.position)<1e-6&&phone.distanceTo(r.phone.position)<1e-6,key+' grip')
          assert.ok(head.angleTo(r.head.quaternion)<1e-6,key+' gaze')
          inv.copy(r.phone.quaternion).invert()
          let tip=Infinity,clearance=Infinity,other=Infinity
          for(const i of hand){
            mesh.applyBoneTransform(i,v.fromBufferAttribute(p,i))
            v.sub(r.phone.position).applyQuaternion(inv)
            const gap=Math.max(Math.abs(v.x)-.0368,Math.abs(v.y)-.076,Math.abs(v.z)-.0051)
            clearance=Math.min(clearance,gap)
            if(p.getZ(i)>.018)other=Math.min(other,gap)
            if(p.getY(i)<.757&&p.getZ(i)<.017)tip=Math.min(tip,v.distanceTo(goal))
          }
          assert.ok(clearance>=0,key+' case '+clearance)
          if(phase>=.47&&phase<=.55){
            assert.ok(tip<.001,key+' index '+tip)
            assert.ok(other>.006,key+' second contact '+other)
          }
        }
      }
    }
  }finally{actor.dispose()}
})

test('phone taps / interrupting either side of contact releases the right arm before the pocket',()=>{
  const actor=createAvatar(data),r=actor.rig
  try{
    const wrist=new Vector3(),elbow=new Vector3(),q=new Quaternion()
    for(const [name,pose] of Object.entries(poses)){
      const f=read(actor,pose)
      for(const start of [.12,.36,.45,.47,.5,.53,.55,.6,.8])for(const [x,y] of [[.06,.08],[.94,.92]]){
        for(let i=0;i<=14;i++){
          const dt=i/60,handset=1-dt/.536
          const phase=start<.5?Math.max(0,start-dt/.436):Math.min(1,start+dt/.436)
          actor.update({...f,handset,handsetTap:{phase,x,y}})
          if(i){
            const key=name+' cancel '+start+' at '+i
            assert.ok(wrist.distanceTo(r.handR.position)<.1,key+' wrist')
            assert.ok(elbow.distanceTo(r.elbowR.position)<.1,key+' elbow')
            assert.ok(q.angleTo(r.handR.quaternion)<.42,key+' roll')
          }
          wrist.copy(r.handR.position);elbow.copy(r.elbowR.position);q.copy(r.handR.quaternion)
        }
        actor.update({...f,handset:1-14/60/.536})
        assert.ok(wrist.distanceTo(r.handR.position)<1e-6)
      }
    }
  }finally{actor.dispose()}
})

test('phone taps / cargo, steering, transfers and imported hands keep their existing targets',()=>{
  const actor=createAvatar(data),r=actor.rig
  const cases:Partial<AvatarFrame>[]=[
    {action:'carry',carry:[.235,1.07,-.46],held:{round:true,halfWidth:.122,mass:.61}},
    {action:'carry',carry:[0,1.005,-.59],held:{round:false,halfWidth:.305,halfHeight:.243,halfDepth:.22,mass:4}},
    {action:'ride',speed:4,ride:{seat:[0,.76,0],leftGrip:[-.292,1.068,-.45],rightGrip:[.292,1.068,-.45],
      leftRest:[-.108,.269,-.417],rightRest:[.108,.269,-.417]}},
    {...poses.seat,transfer:{stage:.75,via:[0,0,-.2],dock:[0,0,0]}},
    {grounded:false,vertical:-2},{release:.55}
  ]
  try{
    const check=(pose:Partial<AvatarFrame>)=>{
      const f=read(actor,pose)
      actor.update(f)
      const before=r.handR.position.clone(),q=r.tipsR.quaternion.clone()
      actor.update({...f,handsetTap:{phase:.5,x:.5,y:.5}})
      assert.ok(before.distanceTo(r.handR.position)<1e-6&&q.angleTo(r.tipsR.quaternion)<1e-6,JSON.stringify(pose))
    }
    for(const pose of cases)check(pose)
    actor.mountModel({kind:'skinned',title:'different proportions',root:new Group()})
    actor.setModel('custom')
    check({})
    actor.setModel('human')
    const f=read(actor,{})
    const before=r.handR.position.clone()
    actor.update({...f,handsetTap:{phase:.5,x:.5,y:.5}})
    assert.ok(before.distanceTo(r.handR.position)>.3)
  }finally{actor.dispose()}
})

test('phone taps / rapid presses clear the glass between contacts without dropping the wrist',()=>{
  const actor=createAvatar(data),r=actor.rig
  try{
    const f=read(actor,{}),mesh=actor.root.getObjectByName('player-skin') as SkinnedMesh
    const {position:p,sleeve}=mesh.geometry.attributes
    const hand:number[]=[]
    for(let i=0;i<p.count;i++)if(p.getX(i)>.22&&p.getY(i)<.88&&sleeve.getX(i)>.95)hand.push(i)
    const v=new Vector3(),inv=new Quaternion()
    for(const hz of [9,24,30,60,90,144,240]){
      const taps=new HandsetTouch()
      taps.point(.14,.17)
      let queued=false,maxGap=0
      const hits=new Set<number>()
      for(let i=0;taps.current&&i<hz*2;i++){
        if(!queued&&i/hz>=.214){
          taps.point(.4,.25)
          taps.point(.9,.88)
          queued=true
        }
        taps.advance(1/hz)
        const t=taps.current
        if(!t)break
        actor.update({...f,handsetTap:t})
        actor.root.updateMatrixWorld(true)
        inv.copy(r.phone.quaternion).invert()
        let min=Infinity
        for(const j of hand){
          mesh.applyBoneTransform(j,v.fromBufferAttribute(p,j))
          v.sub(r.phone.position).applyQuaternion(inv)
          min=Math.min(min,Math.max(Math.abs(v.x)-.0368,Math.abs(v.y)-.076,Math.abs(v.z)-.0051))
        }
        assert.ok(min>=0,'struck the case at '+hz)
        if(t.phase>=.47&&t.phase<=.55){
          hits.add(t.x)
          assert.ok(min<.001)
        }
        if(hits.size===1){
          assert.ok(r.handR.position.distanceTo(r.phone.position)<.25,'dropped hand at '+hz)
          maxGap=Math.max(maxGap,min)
        }
      }
      assert.deepEqual([...hits],[.14,.9])
      assert.ok(maxGap>.015,'dragged skin across glass at '+hz)
      assert.equal(taps.current,undefined)
    }
  }finally{actor.dispose()}
})

test('phone taps / late reversals and stowing while moving between targets preserve the current reach',()=>{
  const actor=createAvatar(data),r=actor.rig
  try{
    const f=read(actor,poses.seat)
    const mesh=actor.root.getObjectByName('player-skin') as SkinnedMesh
    const p=mesh.geometry.attributes.position,pads:number[]=[],point=new Vector3(),inv=new Quaternion()
    for(let i=0;i<p.count;i++)if(p.getY(i)<.76&&p.getX(i)>.22&&p.getZ(i)<.017)pads.push(i)
    for(const after of [12,20,23,26,30,34]){
      for(let wait=1;wait<=26;wait++){
        const taps=new HandsetTouch()
        taps.point(.91,.91)
        for(let i=0;i<after;i++)taps.advance(1/60)
        const before=tapLift(taps.current!)
        taps.point(.08,.09)
        taps.advance(1/60)
        if(after>20)assert.ok(Math.abs(tapLift(taps.current!)-before)<1e-6)
        for(let j=1;j<wait;j++)taps.advance(1/60)
        actor.update({...f,handsetTap:taps.current})
        const prior=r.handR.position.clone(),q=r.handR.quaternion.clone()
        taps.cancel();taps.cancel()
        actor.update({...f,handsetTap:taps.current})
        assert.ok(prior.distanceTo(r.handR.position)<1e-6,'cancel moved the wrist')
        assert.ok(q.angleTo(r.handR.quaternion)<1e-6,'cancel rolled the wrist')
        for(let j=1;j<=14;j++){
          taps.advance(1/60)
          actor.update({...f,handset:1-j/60/.536,handsetTap:taps.current})
          assert.ok(prior.distanceTo(r.handR.position)<.09,'stow wrist')
          if(j<=4){
            actor.root.updateMatrixWorld(true)
            inv.copy(r.phone.quaternion).invert()
            for(const id of pads){
              mesh.applyBoneTransform(id,point.fromBufferAttribute(p,id)).sub(r.phone.position).applyQuaternion(inv)
              assert.ok(Math.max(Math.abs(point.x)-.0368,Math.abs(point.y)-.076,Math.abs(point.z)-.0051)>=0,
                'index dragged through the glass')
            }
          }
          prior.copy(r.handR.position)
        }
        assert(!taps.current)
      }
    }
  }finally{actor.dispose()}
})
