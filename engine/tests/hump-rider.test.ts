// SPDX-License-Identifier: MIT
import {strict as assert} from 'node:assert'
import {test} from 'node:test'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {SkinnedMesh,Vector3} from 'three'
import {createAvatar,type AvatarFrame} from '../src/view/avatar'
import {spillPose} from '../src/view/avatar/departure'

const data=Uint8Array.from(gunzipSync(readFileSync('public/models/player.bin.gz'))).buffer
const neutral:AvatarFrame={dt:1/90,time:0,speed:0,strafe:0,grounded:true,vertical:0,action:'free',pitch:0,
  steer:0,charge:0,release:0,ride:null,carry:null,held:null,ground:{height:()=>0,rise:0}}

test('hump rider / only a forced moving release opens the hands and takes a brace',()=>{
  const frame:AvatarFrame={...neutral,action:'ride',side:1,speed:7,contact:.19,
    ride:{seat:[0,.74,0],leftGrip:[-.266,1,-.48],rightGrip:[.266,1,-.48],
      leftRest:[-.11,.29,-.12],rightRest:[.11,.29,-.12]},
    transfer:{via:[.16,0,0],dock:[-.64,0,0],rolling:7,stage:.19}}
  assert.equal(spillPose(frame),undefined)
  const a=createAvatar(data)
  try{
    a.update(frame)
    const original=a.rig.hip.position.y
    frame.transfer!.tip=true
    assert.equal(spillPose(frame)?.arm,1)
    a.update(frame)
    assert(a.rig.hip.position.y<original-.06)
    assert(a.rig.helmet.visible)
    assert(a.rig.helmet.position.distanceTo(a.rig.head.position)<.001)
    assert.equal(spillPose({...neutral,stumble:{side:1,age:.3},action:'ride'}),undefined)
  }finally{a.dispose()}
})

test('hump rider / weight goes onto either hand and soles on flat, uphill and downhill surfaces',()=>{
  for(const slope of [-.11,0,.11])for(const side of [-1,1]){
    const a=createAvatar(data),r=a.rig
    try{
      const skin=a.root.getObjectByName('player-skin') as SkinnedMesh
      const {position:p,sleeve}=skin.geometry.attributes
      const point=new Vector3(),ground={height:(_:number,z:number)=>slope*z,rise:0}
      for(let i=0;i<=90;i++){
        const age=i/90
        a.update({...neutral,time:age,ground,speed:Math.max(0,6-15*age),stumble:i<90?{side,age}:undefined})
        if(i===90){
          assert(r.hip.position.y>.84&&r.head.position.y>1.46)
          continue
        }
        if(i%4)continue
        a.root.updateMatrixWorld(true)
        let hand=Infinity,shoe=Infinity,low=Infinity
        for(let k=0;k<p.count;k++){
          const v=skin.applyBoneTransform(k,point.fromBufferAttribute(p,k))
          const gap=v.y-ground.height(v.x,v.z)
          low=Math.min(low,gap)
          if(p.getY(k)<.88&&sleeve.getX(k)>.95&&p.getX(k)*side>0)hand=Math.min(hand,gap)
          if(p.getY(k)<.135)shoe=Math.min(shoe,gap)
        }
        assert(low>-.001,`skin below slope at ${slope}, ${side}, ${i}: ${low}`)
        if(i===24){
          assert(hand<.024&&shoe<.01)
          assert(r.hip.position.y<.4&&r.head.position.y>.46)
          assert((side>0?r.kneeL:r.kneeR).position.y<.18)
        }
      }
    }finally{a.dispose()}
  }
})
