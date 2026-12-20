// SPDX-License-Identifier: MIT
import {rackEntities} from './fixtures/rack'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {test} from 'node:test'
import {gunzipSync} from 'node:zlib'
import {Scene,SkinnedMesh,Vector3} from 'three'
import {DT,HZ} from '../src/kernel/protocol'
import {laceAt,laceDuration} from '../src/systems/story/lace'
import {createAvatar} from '../src/view/avatar'
import {ParticipantView,type Participant} from '../src/view/participants'

const data=Uint8Array.from(gunzipSync(readFileSync('public/models/player.bin.gz'))).buffer
const yang:Participant={id:'town.yang',face:'yang',outfit:'court',team:'none',p:[0,0,0],velocity:[0,0,0],
  yaw:0,pitch:0,observing:true}
function setup(){
  const player=createAvatar(data),scene=new Scene(),view=new ParticipantView(scene,player,false,undefined,undefined,rackEntities)
  function step(tick:number,row:Partial<Participant>={}){
    view.update([0,0,-2],tick,DT,[{...yang,lace:laceAt(tick/HZ),...row}])
    scene.updateMatrixWorld(true)
  }
  step(0)
  const skin=scene.getObjectByName('participant-skin') as SkinnedMesh
  const bone=(key:string)=>skin.skeleton.getBoneByName(key)!
  return {step,skin,bone,dispose(){view.dispose();player.dispose()}}
}

test('lace / one shared clock descends, holds and releases exactly once',()=>{
  assert.equal(laceDuration,2.8)
  for(const t of [-1,0,NaN,laceDuration,5])assert.equal(laceAt(t),undefined)
  assert.equal(laceAt(.42)?.depth,.5)
  assert.equal(laceAt(1.4)?.depth,1)
  assert.equal(laceAt(2)?.depth,1)
  assert.ok(Math.abs(laceAt(2.4)!.depth-.5)<1e-6)
})

test('lace / the court mesh plants a shoe, gathers both hands over its instep and pulls twice without stretching',()=>{
  const {step,skin,bone,dispose}=setup()
  try{
    const {position,skinIndex,sleeve}=skin.geometry.attributes
    const left:number[]=[],right:number[]=[],knees:number[]=[],thigh:number[]=[],hands:number[][]=[[],[]]
    for(let i=0;i<position.count;i++){
      const joint=skin.skeleton.bones[skinIndex.getX(i)].name,y=position.getY(i),x=position.getX(i)
      if(joint==='footL')left.push(i)
      if(joint==='footR')right.push(i)
      if(/shin|knee|thigh/.test(joint)&&y>.375&&y<.63)knees.push(i)
      if(x>.023&&y<.83&&y>.223&&sleeve.getX(i)<.7)thigh.push(i)
      if(y<.88&&sleeve.getX(i)>.94&&Math.abs(x)>.22)hands[+(x>0)].push(i)
    }
    const p=new Vector3()
    const point=(i:number)=>skin.applyBoneTransform(i,p.fromBufferAttribute(position,i))
    function bottom(indices:number[]){
      let low=Infinity
      for(const i of indices)low=Math.min(low,point(i).y)
      return low
    }
    const peak=[0,0],l=bone('handL'),r=bone('handR'),shoe=bone('footL')
    for(let tick=1;tick<=Math.ceil(HZ*laceDuration);tick++){
      step(tick)
      const a=bottom(left),b=bottom(right)
      assert.ok(Math.abs(Math.min(a,b))<.003&&bottom(knees)>0,'ground at '+tick)
      peak[0]=Math.max(peak[0],a);peak[1]=Math.max(peak[1],b)
      for(const k of ['armL','armR','thighL','thighR'])assert.ok(bone(k).scale.y<1.01,k+' at '+tick)
      if(tick>=16&&tick<=25){
        const edge=Math.max(...thigh.map(i=>point(i).x))
        assert.ok(hands[1].every(i=>point(i).x>edge+.01),'brushed the right thigh at '+tick)
      }
      if(tick===76||tick===126){
        assert.ok(bone('hip').position.y<.46&&bone('head').position.y<.73)
        assert.ok(shoe.position.z<-.2&&bone('kneeR').position.y<.13)
        assert.ok(l.position.distanceTo(r.position)<.25)
        // Compare deformed fingertip vertices against the actual shoe,
        // excluding the ankle and the underside of the shoe.
        const inv=shoe.quaternion.clone().invert()
        const local=(i:number)=>point(i).sub(shoe.position).applyQuaternion(inv).clone()
        const lace=left.map(local).filter(v=>v.y>-.045&&v.y<.015&&v.z<-.08&&v.z>-.17&&Math.abs(v.x-.01)<.044)
        const fingers=hands.map(indices=>indices.map(local))
        for(const vertices of fingers)assert.ok(vertices.some(v=>lace.some(t=>v.distanceTo(t)<.013)),'instep at '+tick)
        assert.ok(Math.max(...fingers[0].map(v=>v.x))<Math.min(...fingers[1].map(v=>v.x)),'hands crossed')
      }
      if(tick===102||tick===169)assert.ok(l.position.distanceTo(r.position)>.326,'pull at '+tick)
    }
    assert.ok(peak.every(y=>y>.03))
    assert.ok(bone('hip').position.y>.9)
  }finally{dispose()}
})

test('lace / a sentence can continue without throwing a wrist off the shoe, and a held kit takes priority',()=>{
  const {step,bone,dispose}=setup()
  try{
    const watched=['handL','handR','wristL','wristR','elbowL','elbowR','head'].map(bone)
    const previous=watched.map(b=>({p:b.position.clone(),q:b.quaternion.clone()}))
    let speaking=false
    for(let tick=1;tick<=324;tick++){
      step(tick,{gesture:'speak',wave:tick/HZ,lace:laceAt((tick-66)/HZ)})
      for(const [i,b] of watched.entries()){
        const {p,q}=previous[i]
        assert.ok(p.distanceTo(b.position)<.043&&q.angleTo(b.quaternion)<.2,b.name+' at '+tick)
        p.copy(b.position);q.copy(b.quaternion)
      }
      if(tick>144&&tick<246){
        assert.ok(bone('handR').position.y<.3&&bone('handL').position.y<.3)
        speaking||=bone('head').userData.expression.w>.3
      }
    }
    assert.ok(speaking)
    step(325,{lace:{depth:1}})
    assert.ok(bone('hip').position.y<.46)
    step(326,{lace:{depth:1},toy:'kit.wave',team:'jade'})
    assert.ok(bone('hip').position.y>.87)
  }finally{dispose()}
})

test('lace / a banked pavement supports the planted shoe without sinking the back knee',()=>{
  const {step,skin,dispose}=setup()
  try{
    const {position,skinIndex}=skin.geometry.attributes,p=new Vector3()
    const floor:NonNullable<Participant['floor']>=([x,,z])=>.08*x-.02*z
    const points:number[]=[]
    for(let i=0;i<position.count;i++){
      const joint=skin.skeleton.bones[skinIndex.getX(i)].name
      if(joint==='footL'||/^(shin|knee|thigh)R$/.test(joint))points.push(i)
    }
    for(let tick=1;tick<180;tick++){
      step(tick,{floor})
      if(tick<72)continue
      let low=Infinity
      for(const i of points){
        skin.applyBoneTransform(i,p.fromBufferAttribute(position,i)).applyMatrix4(skin.matrixWorld)
        low=Math.min(low,p.y-floor([p.x,0,p.z])!)
      }
      assert.ok(low>-.001&&low<.006,'clearance at '+tick)
    }
  }finally{dispose()}
})
