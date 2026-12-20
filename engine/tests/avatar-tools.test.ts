// SPDX-License-Identifier: MIT
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Quaternion,SkinnedMesh,Vector3} from 'three'
import type {HandTool,Vec} from '../src/content/schema'
import {euler} from '../src/kernel/math'
import {palmSockets,type PalmTool} from '../src/systems/palmSockets'
import {createAvatar} from '../src/view/avatar'
import {palmOffset} from '../src/view/avatar/palms'
import {racketPose} from '../src/systems/racket'
import {handheldPose} from '../src/systems/toolPose'

const model=Uint8Array.from(gunzipSync(readFileSync('public/models/player.bin.gz'))).buffer
const sizes:Record<HandTool,Vec>={prop:[.04,.15,.04],camera:[.186,.116,.194],blaster:[.108,.238,.414],racket:[.22,.699,.032]}
const make=()=>createAvatar(model)
type Avatar=ReturnType<typeof make>

function present(a:Avatar,tool:PalmTool,tick:number,pickup?:number,pitch=0,crouch=0,looking=0){
  const [x,y,z]=sizes[tool.kind]
  a.update({dt:1/90,time:tick/90,action:'carry',tool,pickup,speed:0,strafe:0,grounded:true,vertical:0,
    pitch,crouch,looking,charge:0,release:0,steer:0,carry:tool.p,ride:null,
    held:{id:'test.'+tool.kind,mass:.19,round:false,halfWidth:x/2,halfHeight:y/2,halfDepth:z/2}})
  a.root.updateMatrixWorld(true)
}
function centre(tool:PalmTool,at:Vec){
  return new Vector3(...at).applyQuaternion(new Quaternion(...tool.q)).add(new Vector3(...tool.p))
}
function gap(a:Avatar,tool:PalmTool,s:number){
  const right=s===1,socket=(right?tool.right:tool.left)!,hand=right?a.rig.handR:a.rig.handL
  const contact=centre(tool,socket.p)
  const actual=palmOffset(socket.radius??.019,s,socket.shape,new Vector3())
    .applyQuaternion(hand.quaternion).add(hand.position)
  return actual.distanceTo(contact)
}

function surface(a:Avatar){
  const skin=a.root.getObjectByName('player-skin') as SkinnedMesh
  const {position:p,sleeve}=skin.geometry.attributes
  const hand:[number,number][]=[]
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i),ray=z+.069*(y-.752)
    if(x<.215||y>.88||sleeve.getX(i)<.95)continue
    const pad=y>.825?5:y>.79&&x<.276&&z<-.004?0:ray<.0055?1:ray<.03317?2:ray<.0563?3:4
    hand.push([i,pad])
  }
  const v=new Vector3()
  return (tool:PalmTool)=>{
    const grip=centre(tool,tool.right.p)
    const button=tool.right.button&&centre(tool,tool.right.button)
    const q=new Quaternion(...tool.q).invert()
    let floor=Infinity,touch=Infinity
    const contacts=new Float32Array(6).fill(Infinity)
    for(const [i,pad] of hand){
      skin.applyBoneTransform(i,v.fromBufferAttribute(p,i))
      floor=Math.min(floor,v.y)
      if(button&&pad===1)touch=Math.min(touch,v.distanceTo(button))
      v.sub(grip).applyQuaternion(q)
      const distance=Math.hypot(Math.hypot(v.x,v.z)-tool.right.radius!,Math.max(0,Math.abs(v.y)-.081))
      contacts[pad]=Math.min(contacts[pad],distance)
    }
    return {floor,touch,contacts}
  }
}

test('palm / index presses a real button with three fingers on the handle, including in first person',()=>{
  const a=make(),scan=surface(a)
  try{
    for(const first of [false,true])for(const kind of ['camera','blaster'] as const){
      a.firstPerson(first)
      const tool:PalmTool={kind,...palmSockets(kind,sizes[kind]),
        p:kind==='blaster'?[.294,1.337,-.648]:[.06,1.467,-.445],q:euler([.065,.078,-.042]),phase:10}
      for(let i=0;i<55;i++)present(a,tool,i)
      assert(gap(a,tool,1)<.002)
      if(tool.left)assert(gap(a,tool,-1)<.002)
      const idle=scan(tool)
      assert(idle.touch>.002)
      tool.phase=0
      present(a,tool,56)
      const down=scan(tool)
      assert(down.touch<.001,'index to button '+down.touch)
      for(const pad of [0,2,3,4,5]){
        assert(down.contacts[pad]<.005)
        assert(Math.abs(down.contacts[pad]-idle.contacts[pad])<.0006,'only the index activates')
      }
      tool.phase=.25
      present(a,tool,57)
      assert(scan(tool).touch>.002)
    }
  }finally{a.dispose()}
})

test('palm / bare skin stays off the optical glass and below the squeeze-pad housing',()=>{
  const a=make()
  try{
    const skin=a.root.getObjectByName('player-skin') as SkinnedMesh
    const {position:p,sleeve}=skin.geometry.attributes
    const left:number[]=[],index:number[]=[]
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
      if(sleeve.getX(i)<.95||y>.88)continue
      if(x<-.215)left.push(i)
      if(x>.215&&y<=.825&&z+.069*(y-.752)<.0055&&!(y>.79&&x<.276&&z<-.004))index.push(i)
    }
    assert(left.length>100&&index.length>50)
    const v=new Vector3()
    let j=0
    for(const kind of ['camera','blaster'] as const)for(const pitch of [-1.25,0,1.12]){
      const tool={kind,progress:1,phase:10,...handheldPose(kind,pitch,10,1),...palmSockets(kind,sizes[kind])}
      for(let i=0;i<48;i++)present(a,tool,j++,undefined,pitch)
      for(const phase of [0,.052,.106,.168,.22]){
        Object.assign(tool,handheldPose(kind,pitch,phase,1),{phase})
        present(a,tool,j++,undefined,pitch)
        const q=new Quaternion(...tool.q).invert(),origin=new Vector3(...tool.p)
        let rim=Infinity
        for(const i of kind==='camera'?left:index){
          skin.applyBoneTransform(i,v.fromBufferAttribute(p,i)).sub(origin).applyQuaternion(q)
          if(kind==='camera'&&v.z<-.076)rim=Math.min(rim,Math.hypot(v.x+.018,v.y-.004))
          if(kind==='blaster')assert(v.y<-.012,'index intersects the housing at '+v.y)
        }
        if(kind==='camera')assert(rim>.035&&rim<.044,'skin distance from lens axis '+rim)
      }
    }
  }finally{a.dispose()}
})

test('palm / swiveled 28 mm handle runs across the fingers throughout the stroke, not through the wrist',()=>{
  const a=make(),scan=surface(a)
  try{
    const socket=palmSockets('racket',sizes.racket)
    const stroke={start:70,at:86,shot:'clear' as const,aim:0,serve:true,done:false}
    for(let i=0;i<145;i++){
      const action=i>=70&&i<123?stroke:undefined
      const tool:PalmTool={kind:'racket',...socket,...racketPose(.699,i,action,!!action&&i<86,0,0,true)}
      present(a,tool,i)
      if(i<30)continue
      assert(gap(a,tool,1)<.003,'handle lost at '+i)
      const axis=new Vector3(0,1,0).applyQuaternion(new Quaternion(...tool.q))
      const across=new Vector3(0,0,-1).applyQuaternion(a.rig.handR.quaternion)
      assert(axis.dot(across)>.998)
      if(i%5===0||i===86)for(const d of scan(tool).contacts)assert(d<.005,'pad to rubber '+d)
    }
  }finally{a.dispose()}
})

test('palm / the fingers reach floor level before lifting a flat racket, without sinking into its support',()=>{
  const a=make(),scan=surface(a)
  try{
    const tool:PalmTool={kind:'racket',...palmSockets('racket',sizes.racket),
      p:[0,.004,-.644],q:euler([-Math.PI/2,0,0])}
    for(let i=0;i<44;i++)a.update({dt:1/90,time:i/90,action:'free',speed:0,strafe:0,grounded:true,vertical:0,
      pitch:-.52,charge:0,release:0,steer:0,carry:null,ride:null,held:null})
    for(let i=1;i<=29;i++)present(a,tool,i+44,i/29)
    const at=scan(tool)
    assert(at.floor>-.016&&at.floor<.034,'lowest pad '+at.floor)
    assert(Math.min(...at.contacts)<.015,'missed the handle')
  }finally{a.dispose()}
})

test('palm / both hands remain anatomically reachable over the actual raise and pitch range',()=>{
  const a=make()
  try{
    let tick=0
    for(const kind of ['camera','blaster'] as const)for(const progress of [0,.5,1]){
      for(const pitch of [-1.25,-.61,0,.68,1.12]){
        const tool={kind,progress,...handheldPose(kind,pitch,10,progress),...palmSockets(kind,sizes[kind])}
        for(let i=0;i<46;i++)present(a,tool,tick++,undefined,pitch)
        for(const s of kind==='camera'?[1,-1]:[1]){
          assert(gap(a,tool,s)<.003)
          const hand=s>0?a.rig.handR:a.rig.handL,elbow=s>0?a.rig.elbowR:a.rig.elbowL
          const line=hand.position.clone().sub(elbow.position)
          const direction=new Vector3(0,-1,0).applyQuaternion(hand.quaternion)
          assert(line.angleTo(direction)<1.15,kind+' wrist '+s+' at '+pitch+' / '+progress)
          assert((s>0?a.rig.armR:a.rig.armL).scale.y<1.025)
        }
        if(kind==='camera'&&progress===1){
          const aim=new Vector3(0,0,-1).applyQuaternion(new Quaternion(...tool.q))
          assert(Math.abs(Math.asin(aim.y)-pitch)<1e-6)
        }
      }
    }
  }finally{a.dispose()}
})

test('palm / aiming through a partial crouch keeps the actual face clear of the camera',()=>{
  const a=make()
  try{
    const skin=a.root.getObjectByName('player-skin') as SkinnedMesh
    const p=skin.geometry.attributes.position,head:number[]=[]
    for(let i=0;i<p.count;i++)if(p.getY(i)>1.51)head.push(i)
    assert(head.length>100)
    let tick=0
    const v=new Vector3()
    for(const looking of [-.58,0,.58])for(const crouch of [0,.25,.5,.75,1]){
      for(const pitch of [-1.25,-.7,0,1.12]){
        const pose=handheldPose('camera',pitch,10,1,crouch)
        const yaw=new Quaternion().setFromAxisAngle(new Vector3(0,1,0),looking)
        const at=new Vector3(...pose.p).applyQuaternion(yaw)
        const q=yaw.multiply(new Quaternion(...pose.q))
        const tool:PalmTool={kind:'camera',progress:1,p:at.toArray(),q:q.toArray(),...palmSockets('camera',sizes.camera)}
        for(let n=0;n<24;n++)present(a,tool,tick++,undefined,pitch,crouch,looking)
        assert(gap(a,tool,1)<.003&&gap(a,tool,-1)<.003)
        const axis=new Vector3(0,0,-1).applyQuaternion(q)
        assert(Math.abs(Math.asin(axis.y)-pitch)<1e-6)
        q.invert()
        let margin=Infinity
        for(const i of head){
          skin.applyBoneTransform(i,v.fromBufferAttribute(p,i)).sub(at).applyQuaternion(q)
          const outside=Math.max(Math.abs(v.x)-.093,Math.abs(v.y)-.058,Math.abs(v.z)-.097)
          margin=Math.min(margin,outside)
        }
        assert(margin>.007,'crouch '+crouch+' pitch '+pitch+' clearance '+margin)
      }
    }
  }finally{a.dispose()}
})
