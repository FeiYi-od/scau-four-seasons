// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Vector3,type Bone} from 'three'
import {createAvatar} from '../src/view/avatar'
import {socialGestures,gestureLength,type Gesture} from '../src/view/avatar/socialGestures'
import {anatomy} from '../src/view/avatar/identity'

const file=Uint8Array.from(gunzipSync(readFileSync('public/models/player.bin.gz'))).buffer
const reach=(link:Bone)=>new Vector3(0,-1,0).applyQuaternion(link.quaternion)
const heading=(link:Bone)=>{
  const d=new Vector3(0,0,-1).applyQuaternion(link.quaternion)
  return Math.atan2(-d.x,-d.z)
}
function actor(){
  const avatar=createAvatar(file),r=avatar.rig,apply=socialGestures(r)
  let tick=0
  function pose(cue?:Gesture,t=0,yaw?:number){
    avatar.update({time:5+tick++/60,dt:1/60,speed:0,strafe:0,grounded:true,vertical:0,action:'free',
      pitch:0,charge:0,steer:0,release:0,held:null,carry:null,ride:null,ground:{height:()=>0,rise:0}})
    const foot=r.footL.position.clone()
    const inChest=()=>r.armR.position.clone().sub(r.thorax.position).applyQuaternion(r.thorax.quaternion.clone().invert())
    const socket=inChest()
    apply(cue,t,yaw)
    assert(foot.equals(r.footL.position))
    // Clavicle elevation is deliberate. There is no unintended fore/aft
    // or lateral shear as the chest rotates underneath the shoulder.
    const shift=inChest().sub(socket).applyQuaternion(r.thorax.quaternion)
    assert(Math.hypot(shift.x,shift.z)<1e-6&&shift.y>=-1e-5&&shift.y<.023,'shoulder slipped off chest')
  }
  for(let i=0;i<30;i++)pose()
  return {pose,r,dispose:avatar.dispose}
}
test('gestures / bent elbow, palm facing the audience, wrist crosses both sides and settles',()=>{
  const {r,pose,dispose}=actor()
  const sweep=[]
  try{
    for(let i=0;i<192;i++){
      const t=i/60
      pose('invite',t)
      if(t<.94||t>2.04)continue
      const bend=reach(r.armR).angleTo(reach(r.sleeveR))
      assert(bend>1.46&&bend<2.17)
      assert(reach(r.sleeveR).angleTo(reach(r.handR))<.65)
      const normal=new Vector3(-Math.cos(.32),0,-Math.sin(.32)).applyQuaternion(r.handR.quaternion)
      assert(normal.z<-.87)
      assert(r.handR.position.y>1.43&&r.handL.position.y<.96)
      assert(r.fingersR.userData.wave>.95)
      sweep.push(r.tipsR.position.x)
    }
    assert(Math.max(...sweep)-Math.min(...sweep)>.117)
    assert.equal(r.fingersR.userData.wave,0)
    assert(r.handR.position.y<.97)
  }finally{dispose()}
})
test('gestures / gaze leads either arm, points along the actual route, returns to the listener before release',()=>{
  const {r,pose,dispose}=actor()
  try{
    for(const yaw of [-2.14,-1.02,-.35,.35,1.02,2.14]){
      const k=yaw<0?'R':'L'
      pose('guide',.27,yaw)
      assert(Math.sign(yaw)*heading(r.head)>.06)
      assert.equal(r[`fingers${k}`].userData.point,0)
      const expected=new Vector3(-Math.sin(yaw),0,-Math.cos(yaw))
      pose('guide',1.51,yaw)
      assert(reach(r[`hand${k}`]).angleTo(expected)<.07)
      assert.equal(r[`fingers${k}`].userData.point,1)
      const before=Math.abs(heading(r.head))
      pose('guide',2.36,yaw)
      assert(Math.abs(heading(r.head))<before*.18)
      assert(r[`fingers${k}`].userData.point>.75)
      pose()
      assert(!r.fingersL.userData.point&&!r.fingersR.userData.point)
    }
  }finally{dispose()}
})
test('gestures / two speech accents, a quiet gap and full release on interruption',()=>{
  const {r,pose,dispose}=actor()
  try{
    pose('speak',1.12)
    assert(r.handR.position.y-r.handL.position.y>.17)
    assert(r.head.userData.expression.w>.79)
    pose('speak',1.991)
    assert(r.head.userData.expression.w<.035)
    pose('speak',2.67)
    assert(r.head.userData.expression.w>.78)
    assert(r.handL.position.y>1.09)
    pose()
    assert.deepEqual(r.head.userData.expression.toArray(),[0,0,0,0])
  }finally{dispose()}
})
test('gestures / no detached wrists, shortened limbs or abrupt frame jumps at 60 Hz',()=>{
  const {r,pose,dispose}=actor()
  try{
    for(const cue of ['invite','guide','speak'] as const){
      const keys=['head','handR','handL','sleeveR','sleeveL','armL','armR'] as const
      const before=keys.map(k=>r[k].quaternion.clone())
      for(let i=0;i<=Math.ceil(60*gestureLength[cue]);i++){
        pose(cue,i/60)
        for(const [j,k] of keys.entries()){
          assert(before[j].angleTo(r[k].quaternion)<.137,cue+' '+k+' '+i)
          before[j].copy(r[k].quaternion)
        }
        for(const k of ['L','R'] as const){
          const arm=r[`arm${k}`],sleeve=r[`sleeve${k}`],hand=r[`hand${k}`]
          assert(Math.abs(arm.position.distanceTo(sleeve.position)-anatomy.arm*arm.scale.y)<1e-5)
          assert(Math.abs(sleeve.position.distanceTo(hand.position)-anatomy.sleeve*sleeve.scale.y)<1e-5)
          assert(hand.position.distanceTo(r[`wrist${k}`].position)<1e-6)
        }
      }
    }
  }finally{dispose()}
})
