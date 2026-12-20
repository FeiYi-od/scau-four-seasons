// SPDX-License-Identifier: MIT
import {strict as assert} from 'node:assert'
import {test} from 'node:test'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {SkinnedMesh,Vector3} from 'three'
import {createAvatar,type AvatarFrame} from '../src/view/avatar'
import {compile} from '../src/content/compiler'
import {World} from '../src/kernel/world'
import {ready} from '../src/kernel/physics'
import type {Cmd} from '../src/kernel/protocol'
import {actorSample} from '../src/systems/actor'
import {dribblePose} from '../src/systems/dribble'
import {crouchDepth} from '../src/systems/stance'
import {handheldPose} from '../src/systems/toolPose'
import {palmSockets} from '../src/systems/palmSockets'

const data=Uint8Array.from(gunzipSync(readFileSync('public/models/player.bin.gz'))).buffer
const neutral:AvatarFrame={dt:1/90,time:0,speed:0,strafe:0,grounded:true,vertical:0,action:'free',pitch:0,
  steer:0,charge:0,release:0,ride:null,carry:null,held:null,ground:{height:()=>0,rise:0}}
const ball={round:true,halfWidth:.122,mass:.61}
const box={round:false,halfWidth:.305,halfHeight:.243,halfDepth:.22,mass:4}
function probe(){
  const a=createAvatar(data),r=a.rig
  const mesh=a.root.getObjectByName('player-skin') as SkinnedMesh
  const {position,sleeve}=mesh.geometry.attributes
  const ids=Array.from({length:position.count},(_,i)=>i)
  const palms=[-1,1].map(s=>ids.filter(i=>sleeve.getX(i)>.95&&position.getY(i)<.887&&Math.sign(position.getX(i))===s))
  const trunk=ids.filter(i=>i%7===0&&sleeve.getX(i)<.42&&position.getY(i)>.68)
  const legs=ids.filter(i=>i%4===0&&sleeve.getX(i)<.2&&position.getY(i)>.2&&position.getY(i)<.68)
  const v=new Vector3(),c=new Vector3()
  let tick=0
  function frame(params:Partial<AvatarFrame>){
    const f={...neutral,...params,time:tick++/90}
    a.update(f);a.root.updateMatrixWorld(true)
    return f
  }
  function gap(part:number[],f:AvatarFrame){
    c.fromArray(f.carry!)
    const b=f.held!
    let gap=Infinity
    for(const i of part){
      mesh.applyBoneTransform(i,v.fromBufferAttribute(position,i)).sub(c)
      const d=b.round?v.length()-b.halfWidth:Math.max(Math.abs(v.x)-b.halfWidth,Math.abs(v.y)-b.halfHeight!,Math.abs(v.z)-b.halfDepth!)
      gap=Math.min(gap,d)
    }
    return gap
  }
  return {a,r,frame,gap,palms,trunk,legs}
}

test('duck / compression is continuous and reverses without resetting or skating the feet',()=>{
  const {a,r,frame}=probe()
  try{
    frame({})
    const soles=[r.footL,r.footR].map(b=>b.position.clone())
    let last=r.head.position.y
    for(let i=0;i<=136;i++){
      const crouch=.5-.5*Math.cos(i*Math.PI/34)
      frame({crouch,crouchRoom:0})
      const eye=r.head.position.y+.082
      if(crouch===1){
        assert(Math.abs(eye-1.04)<.018)
        assert(r.hip.position.z>.16)
        assert(r.thorax.position.z<r.hip.position.z-.08)
      }
      assert(Math.abs(r.head.position.y-last)<.035)
      last=r.head.position.y
      for(const [j,b] of [r.footL,r.footR].entries()){
        assert(b.position.distanceTo(soles[j])<.002)
      }
    }
  }finally{a.dispose()}
})

test('duck / moving in six directions leaves both hands on the physical ball or box, clear of the abdomen',()=>{
  const {a,r,frame,gap,palms,trunk}=probe()
  try{
    a.setModel('kite');a.setOutfit('trail')
    for(const [held,y,z] of [[ball,.63,-.43],[box,.64,-.59],[ball,1.26,-.38]] as const){
      const high=y>1
      for(const theta of [0,Math.PI/2,-Math.PI/2,2.35,-2.35,Math.PI]){
        let left=false,right=false
        for(let i=0;i<130;i++){
          const f=frame({action:'carry',crouch:1,held,speed:1.38*Math.cos(theta),strafe:1.38*Math.sin(theta),
            carry:[high?.184:held.round?.21:0,y,z],charge:high?1:0})
          if(i<40)continue
          for(const s of ['L','R'] as const){
            const knee=r[`knee${s}`].position
            assert(knee.y>.115)
            assert(knee.distanceTo(r[`elbow${s}`].position)>.106)
          }
          if(a.soles[0].clearance<.006)left=true
          if(a.soles[1].clearance<.006)right=true
          if(i%7===0){
            for(const hand of palms)assert(Math.abs(gap(hand,f))<.016)
            assert(gap(trunk,f)>.04)
          }
        }
        assert(left&&right)
      }
    }
  }finally{a.dispose()}
})

test('dribble / one hand cushions the ball, then releases it and recovers above the floor',()=>{
  const {a,r,frame,gap,palms}=probe()
  try{
    a.setOutfit('court')
    for(const crouch of [0,1])for(const side of [-1,1] as const){
      const apex=.91-.39*crouch
      const hand=side<0?0:1
      for(let i=0;i<90;i++){
        const phase=(i%45)/45
        const y=phase<=.43?.122+(apex-.122)*(1-(phase/.43)**1.4):
          phase<.81?.122+(apex-.122)*(1-((.81-phase)/.38)**1.4):apex
        const f=frame({action:'carry',crouch,held:ball,carry:[side*(.36+.03*crouch),y,-.36],dribble:{side,phase}})
        if(i<45)continue
        if(phase>.81||phase===0){
          assert(Math.abs(gap(palms[hand],f))<.01)
          assert(gap(palms[1-hand],f)>.25)
        }
        if(Math.abs(phase-.43)<.025){
          assert(gap(palms[hand],f)>(crouch?.085:.43))
          assert((side<0?r.handL:r.handR).position.y>y+.23)
        }
      }
    }
  }finally{a.dispose()}
})

for(const low of [false,true])test('dribble / live '+(low?'squat':'run')+' keeps a palm at every handoff and the ball clear of the knees',async()=>{
  await ready()
  const id='room.ball'
  const lab=compile([{file:'room',data:{schema:1,id:'room',map:'room',spawn:'room.entry',title:'Passing',entities:[
    {id:'room.floor',name:'floor',p:[0,-.1,0],body:{mode:'fixed',shape:'box',size:[100,.2,100]}},
    {id:'room.entry',name:'spawn',p:[0,0,0],anchor:{target:[0,1.6,-3]}},
    {id,name:'Ball',tags:['basketball'],p:[0,.136,-.55],grip:{reach:.46},
      body:{mode:'dynamic',shape:'ball',radius:.122,mass:.61,restitution:.79}}
  ]}}],'room')
  const w=new World(lab),{a,r,frame,gap,palms,legs}=probe()
  const centre=new Vector3(),origin=new Vector3(),axis=new Vector3(0,1,0)
  const inputs:Record<number,Cmd>={
    8:{type:'grab',id},61:{type:'move',forward:1,right:0},64:{type:'dribble',mode:'auto',side:1},
    178:{type:'dribble',mode:'auto',side:-1},356:{type:'dribble',mode:'auto',side:1},
    498:{type:'dribble',mode:'auto',side:-1},641:{type:'move',forward:1,right:0,sprint:true},
    678:{type:'dribble',mode:'auto',side:1},819:{type:'dribble',mode:'hold'},
    920:{type:'charge',value:.81},1000:{type:'throw',charge:.81}
  }
  if(low)inputs[24]={type:'crouch',low:true}
  let previous=0,switches=0,catches=0
  try{
    for(let i=0;i<1020;i++){
      if(inputs[i])w.request(inputs[i],'agent')
      const events=w.step(),sample=actorSample(w.state),actor=w.actor,d=dribblePose(actor)
      if(i>20&&i<1000)assert.equal(actor.held,id)
      centre.fromArray(w.position(id)).sub(origin.fromArray(actor.p)).applyAxisAngle(axis,-sample.bodyYaw)
      const f=frame({...sample,crouch:crouchDepth(actor),stridePhase:actor.stride,yaw:sample.bodyYaw,held:actor.held?{...ball,id}:null,
        carry:actor.held?centre.toArray():null,dribble:d})
      if(d&&low){
        assert.equal(f.crouch,1)
        if(centre.y<.62){
          const space=gap(legs,f)
          assert(space>.004,'knee sweep '+i+' '+space)
        }
      }
      if(d&&d.side!==previous){if(previous)switches++;previous=d.side}
      if(d&&(d.phase<.06||d.phase>=.81)){
        const gaps=palms.map(hand=>gap(hand,f))
        const contact=Math.min(...gaps)
        assert(Math.abs(contact)<.012,'handoff '+i+' '+gaps)
        if(events.some(e=>e.type==='dribble.caught'))catches++
      }
      if(i>955&&i<1000)for(const hand of palms)assert(Math.abs(gap(hand,f))<.016)
      if(i===990)assert(r.handR.position.y>r.head.position.y)
    }
    assert.equal(w.actor.held,null)
    assert.equal(switches,4)
    assert(catches>=8)
  }finally{a.dispose();w.dispose()}
})

test('crouch / room under the crown raises the belt, keeps both soles and eases back under a lintel',()=>{
  const {a,r,frame}=probe()
  const pose=handheldPose('blaster',-.1,1,1,1)
  const tool={kind:'blaster' as const,...pose,...palmSockets('blaster',[.108,.238,.414])}
  const poses:Partial<AvatarFrame>[]=[{},
    {held:ball,carry:[.21,.63,-.43],action:'carry'},
    {held:box,carry:[0,.64,-.59],action:'carry'},
    {held:{round:false,halfWidth:.054,mass:.39},tool,carry:pose.p,action:'carry'}]
  try{
    for(const pose of poses){
      for(let i=0;i<100;i++)frame({...pose,crouch:1})
      const open=r.hip.position.y
      assert(open>.51&&open<.57,'full crouch should stay above the knees')
      const feet=[r.footL,r.footR].map(f=>f.position.clone())
      for(const side of ['L','R'] as const){
        const thigh=r[`thigh${side}`].position,knee=r[`knee${side}`].position,foot=r[`foot${side}`].position
        const bend=knee.clone().sub(thigh).angleTo(foot.clone().sub(knee))*180/Math.PI
        assert(bend>100&&bend<122&&open-knee.y>.10,'hip folded onto calf')
      }
      for(let k=0;k<=72;k++){
        const crouchRoom=(1+Math.cos(k*Math.PI/36))*.5,prev=r.hip.position.y
        frame({...pose,crouch:1,crouchRoom})
        assert(Math.abs(r.hip.position.y-prev)<.009)
        assert(Math.abs(r.head.position.y+.082-(1.04+.13*crouchRoom))<.032)
        if(k===36)assert(open-r.hip.position.y>.115)
        for(const [i,f] of [r.footL,r.footR].entries())assert(f.position.distanceTo(feet[i])<.002)
      }
    }
  }finally{a.dispose()}
})
