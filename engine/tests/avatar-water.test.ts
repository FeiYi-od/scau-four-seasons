// SPDX-License-Identifier: MIT
import test from 'node:test'
import {strict as assert} from 'node:assert'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Vector3,SkinnedMesh} from 'three'
import {DT} from '../src/kernel/protocol'
import {createAvatar,type AvatarFrame} from '../src/view/avatar'

const data=Uint8Array.from(gunzipSync(readFileSync('public/models/player.bin.gz'))).buffer
const base:AvatarFrame={dt:DT,time:0,speed:0,strafe:0,vertical:0,grounded:false,action:'free',
  charge:0,release:0,steer:0,pitch:-.082,carry:null,held:null,ride:null,
  water:{id:'test',level:1.27,depth:1.27,swimming:true}}

function actor(){
  const a=createAvatar(data),mesh=a.root.getObjectByName('player-skin') as SkinnedMesh
  const {position:p,sleeve}=mesh.geometry.attributes
  const points=Array.from({length:p.count},(_,i)=>i)
  const feet=points.filter(i=>p.getY(i)<.16)
  const hands=[-1,1].map(s=>points.filter(i=>p.getX(i)*s>0&&p.getY(i)<.871&&sleeve.getX(i)>.8))
  const v=new Vector3()
  const at=(i:number)=>mesh.applyBoneTransform(i,v.fromBufferAttribute(p,i))
  return {
    a,rig:a.rig,
    shoe:()=>Math.min(...feet.map(i=>at(i).y)),
    contact:(centre:Vector3,radius:number)=>Math.max(...hands.map(hand=>
      Math.abs(Math.min(...hand.map(i=>at(i).distanceTo(centre)))-radius))),
    nose:()=>v.set(0,.012,-.094).applyQuaternion(a.rig.head.quaternion).add(a.rig.head.position).y
  }
}

test('swimming extends, catches, draws the heels then kicks without submerging the face',()=>{
  for(const [speed,strafe,looking,pitch] of [[1.7,0,0,-.082],[1.7,0,1.26,-1.25],[0,1.4,0,.08],[-1.2,0,0,0]]){
    const {a,rig,nose}=actor()
    try{
      let highest=0,lowest=Infinity,spread=0,slim=Infinity,heel=0,extension=0
      for(let i=0;i<226;i++){
        a.update({...base,time:i*DT,speed,strafe,looking,pitch})
        const gap=nose()-1.27
        lowest=Math.min(lowest,gap)
        highest=Math.max(highest,gap)
        const span=rig.handR.position.x-rig.handL.position.x
        spread=Math.max(spread,span);slim=Math.min(slim,span)
        heel=Math.max(heel,rig.footR.position.x-rig.footL.position.x)
        extension=Math.max(extension,rig.footR.position.z-rig.handR.position.z)
      }
      const report=JSON.stringify({speed,strafe,looking,pitch,highest,lowest,spread,slim,heel,extension})
      assert(lowest>.066&&highest<.375,report)
      assert(slim>.112&&spread>.882,report)
      if(speed>0)assert(slim<.253&&heel>.60&&extension>1.43,report)
    }finally{a.dispose()}
  }
})

test('water entry, leaving the bottom and returning to shore maintain sole and limb continuity',()=>{
  const {a,rig,shoe}=actor()
  try{
    const bones=[rig.head,rig.handL,rig.handR,rig.kneeL,rig.kneeR,rig.footL,rig.footR]
    const last=bones.map(()=>new Vector3())
    const peaks=bones.map(()=>0)
    let floor=Infinity
    for(let i=0;i<408;i++){
      const depth=Math.max(0,Math.min(1.27,(i-30)*1.27/80,(290-i)*1.27/80))
      const swimming=depth>1.14
      a.update({...base,time:i*DT,speed:1.7,grounded:!swimming,
        water:depth?{id:'shore',depth,level:depth,swimming}:undefined})
      a.root.updateMatrixWorld(true)
      floor=Math.min(floor,shoe())
      for(const [k,b] of bones.entries()){
        if(i)peaks[k]=Math.max(peaks[k],last[k].distanceTo(b.position))
        last[k].copy(b.position)
      }
    }
    const report=JSON.stringify({floor,peaks})
    assert(floor>-.008,report)
    assert(peaks[0]<.034&&Math.max(...peaks.slice(1,3))<.066&&Math.max(...peaks.slice(3))<.086,report)
    assert(a.swimming<.001)
  }finally{a.dispose()}
})

test('treading keeps the hands on the real grip during a pickup and releases them into the next stroke',()=>{
  const {a,rig,contact,nose}=actor()
  try{
    const centre=new Vector3(.235,1.406,-.46)
    const grip={id:'light',round:true,halfWidth:.122,mass:.61}
    let stroke=0,worst=0,kick=0
    const last=[new Vector3(),new Vector3()]
    for(let i=0;i<335;i++){
      const taken=i>=66&&i<191
      a.update({...base,time:i*DT,speed:1.67,action:taken?'carry':'free',
        held:taken?grip:null,carry:taken?centre.toArray():null,
        release:i>=191?Math.max(0,1-(i-191)/37):0})
      a.root.updateMatrixWorld(true)
      assert(nose()>1.34)
      for(const [k,b] of [rig.handL,rig.handR].entries()){
        if(i)worst=Math.max(worst,b.position.distanceTo(last[k]))
        last[k].copy(b.position)
      }
      if(i>=96&&taken){
        assert(contact(centre,.122)<.022)
        kick=Math.max(kick,Math.abs(rig.footR.position.z-rig.footL.position.z))
      }
      if(i>252)stroke=Math.max(stroke,rig.handR.position.x-rig.handL.position.x)
    }
    assert(kick>.117&&stroke>.86&&worst<.067,JSON.stringify({kick,stroke,worst}))
  }finally{a.dispose()}
})
