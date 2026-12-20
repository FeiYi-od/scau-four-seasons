// SPDX-License-Identifier: MIT
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Mesh,Quaternion,SkinnedMesh,Vector3} from 'three'
import {createAvatar,type AvatarFrame} from '../src/view/avatar'

const data=Uint8Array.from(gunzipSync(readFileSync('public/models/player.bin.gz'))).buffer
const standing:AvatarFrame={dt:1/60,time:4,action:'free',grounded:true,vertical:0,speed:0,strafe:0,
  pitch:0,charge:0,release:0,steer:0,carry:null,held:null,ride:null}
const cases:Record<string,Partial<AvatarFrame>>={
  stand:{},walk:{speed:1.85},seat:{action:'sit',sitting:{height:.45,depth:.55,yaw:.26}},
  saddle:{action:'ride',speed:4,ride:{seat:[0,.76,0],leftGrip:[-.292,1.068,-.45],rightGrip:[.292,1.068,-.45],
    leftRest:[-.108,.269,-.417],rightRest:[.108,.269,-.417]}},
  ball:{action:'carry',carry:[.235,1.07,-.46],held:{round:true,halfWidth:.122,mass:.61}},
  crate:{action:'carry',carry:[0,1.005,-.59],held:{round:false,halfWidth:.305,halfHeight:.243,halfDepth:.22,mass:4}},
  parcel:{action:'carry',carry:[0,1.005,-.657],held:{round:false,halfWidth:.6,halfHeight:.27,halfDepth:.287,mass:6}}
}

test('handset / actual deforming fingers hold one shell throughout withdrawal and stowing',()=>{
  const actor=createAvatar(data),rig=actor.rig
  try{
    const mesh=actor.root.getObjectByName('player-skin') as SkinnedMesh
    const {position,sleeve}=mesh.geometry.attributes
    const samples:[number,number][]=[]
    for(let i=0;i<position.count;i++){
      const x=position.getX(i),y=position.getY(i),z=position.getZ(i)
      if(sleeve.getX(i)<.95||y>.88||x>-.22)continue
      const pad=y>.815?5:y>.783&&Math.abs(x)<.276&&z<-.006?0:z<.006?1:z<.034?2:z<.056?3:4
      samples.push([i,pad])
    }
    const phone=rig.phone.children[0]
    assert.ok(phone instanceof Mesh)
    assert.equal(rig.phone.children.length,1)
    const point=new Vector3(),q=new Quaternion(),prior=new Vector3()
    for(const [key,pose] of Object.entries(cases)){
      let seen=false
      for(let tick=-60;tick<=66;tick++){
        const handset=Math.max(0,1-Math.abs(tick-33)/33)
        const f={...standing,...pose,handset,time:4+tick/60}
        actor.update(f)
        actor.firstPerson(tick%2===0)
        actor.root.updateMatrixWorld(true)
        if(handset===0){assert.equal(rig.phone.visible,false);continue}
        if(!rig.phone.visible)continue
        assert.ok(phone.visible,key)
        if(seen)assert.ok(prior.distanceTo(rig.phone.position)<.083,key+' jumps')
        seen=true
        prior.copy(rig.phone.position)
        q.copy(rig.phone.quaternion).invert()
        const gaps=Array<number>(6).fill(1)
        for(const [i,k] of samples){
          mesh.applyBoneTransform(i,point.fromBufferAttribute(position,i))
          point.sub(rig.phone.position).applyQuaternion(q)
          gaps[k]=Math.min(gaps[k],Math.max(Math.abs(point.x)-.0368,Math.abs(point.y)-.076,Math.abs(point.z)-.0051))
        }
        for(const [k,d] of gaps.entries())assert.ok(d>-.002&&d<.003,key+' pad '+k+' gap '+d)
        if(f.held&&f.carry){
          const {round,halfWidth:w,halfHeight:h=w,halfDepth:d=w}=f.held
          point.fromArray(f.carry).sub(rig.phone.position)
          if(round)assert.ok(point.length()>w+.086)
          else assert.ok(Math.max(Math.abs(point.x)-w,Math.abs(point.y)-h,Math.abs(point.z)-d)>.085,key+' cargo')
        }
        if(handset===1){
          point.set(0,.079,-.097).applyQuaternion(rig.head.quaternion).add(rig.head.position)
          point.sub(rig.phone.position).applyQuaternion(q).normalize()
          // A large load limits wrist turn. Keep the display within 20° of the gaze.
          assert.ok(point.z>Math.cos(Math.PI/9),key+' screen normal')
        }
      }
      assert.ok(seen,key)
    }
  }finally{actor.dispose()}
})

test('handset / anticipates reading height smoothly on foot, seated, riding, crouched and around cargo',()=>{
  const actor=createAvatar(data),r=actor.rig
  const samples:Record<string,Partial<AvatarFrame>>={...cases,low:{crouch:1},
    lowbox:{...cases.crate,crouch:1,carry:[0,.61,-.47]},
    lowball:{...cases.ball,crouch:1,carry:[.19,.63,-.43]}}
  try{
    const prior=new Quaternion()
    for(const [key,pose] of Object.entries(samples)){
      for(let tick=-70;tick<=66;tick++){
        const handset=Math.max(0,1-Math.abs(tick-33)/33)
        actor.update({...standing,...pose,handset,time:4+tick/60})
        if(tick>=1)assert(prior.angleTo(r.head.quaternion)<.1,key+' head jumps')
        prior.copy(r.head.quaternion)
        if(handset!==1)continue
        const eye=new Vector3(0,.079,-.097).applyQuaternion(prior).add(r.head.position)
        const aim=r.phone.position.clone().sub(eye).applyQuaternion(prior.clone().invert())
        // Residual turn must fit within the actual iris travel after
        // the arm solver has resolved the final wrist and screen.
        assert(Math.abs(Math.atan2(-aim.x,-aim.z))<.26,key+' eye yaw')
        assert(Math.abs(Math.atan2(aim.y,Math.hypot(aim.x,aim.z)))<.208,key+' eye pitch')
      }
    }
  }finally{actor.dispose()}
})

test('handset / identical progress at a paused tick survives reversal, camera changes and legacy input',()=>{
  const a=createAvatar(data),r=a.rig
  try{
    for(let i=0;i<15;i++)a.update(standing)
    function sample(handset:number){
      a.update({...standing,dt:0,handset})
      const bones=[r.handL,r.fingersL,r.elbowL,r.head]
      if(r.phone.visible)bones.push(r.phone)
      return bones.flatMap(b=>[...b.position.toArray(),...b.quaternion.toArray()])
    }
    const original=sample(0),mid=sample(.57)
    sample(.74);sample(.3);a.firstPerson(true)
    assert.deepEqual(sample(.57),mid)
    assert.deepEqual(sample(0),original)
    for(let i=0;i<34;i++)a.update({...standing,action:'phone'})
    assert.ok(r.phone.visible)
    a.update({...standing,action:'phone',handset:0})
    assert.equal(r.phone.visible,false)
  }finally{a.dispose()}
})
