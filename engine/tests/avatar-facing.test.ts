// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import {strict as assert} from 'node:assert'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Euler,SkinnedMesh,Vector3,Quaternion} from 'three'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {DT,type Cmd} from '../src/kernel/protocol'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import {actorSample} from '../src/systems/actor'
import {createAvatar,type AvatarFrame} from '../src/view/avatar'
import {sampleAim} from '../src/view/avatar/aim'
import type {Vec} from '../src/content/schema'

const data=Uint8Array.from(gunzipSync(readFileSync('public/models/player.bin.gz'))).buffer
const lab=compile([{file:'room',data:{schema:1,id:'room',map:'room',spawn:'room.entry',title:'转身检查',entities:[
  {id:'room.floor',name:'地面',p:[0,-.1,0],body:{mode:'fixed',shape:'box',size:[34,.2,34]}},
  {id:'room.entry',name:'正面',p:[0,0,0],anchor:{target:[0,1.6,-3]}}]}}],'room')
const deg=Math.PI/180
const frame:AvatarFrame={dt:DT,time:0,speed:0,strafe:0,grounded:true,vertical:0,action:'free',
  charge:0,release:0,steer:0,pitch:0,carry:null,ride:null,held:null,yaw:0,turnRate:0,turnPhase:0,pivotWeight:0,looking:0}

await ready()
function rig(){
  const w=new World(lab),a=createAvatar(data)
  const mesh=a.root.getObjectByName('player-skin') as SkinnedMesh
  const {position,sleeve}=mesh.geometry.attributes
  const hands:number[][]=[[],[]],soles:number[][]=[[],[]]
  for(let i=0;i<position.count;i++){
    const side=position.getX(i)<0?0:1
    if(position.getY(i)<.046)soles[side].push(i)
    if(position.getY(i)<.88&&sleeve.getX(i)>.9)hands[side].push(i)
  }
  const vertex=(i:number)=>mesh.applyBoneTransform(i,new Vector3().fromBufferAttribute(position,i))
  function step(cmd?:Cmd){
    if(cmd)w.request(cmd,'agent')
    w.step()
    const s=actorSample(w.state)
    a.root.position.fromArray(w.actor.p)
    a.root.rotation.y=s.bodyYaw
    a.update({...s,yaw:s.bodyYaw,dt:DT,time:w.state.tick*DT,carry:null,held:null,ride:null})
    a.root.updateMatrixWorld(true)
    return [a.rig.footL,a.rig.footR].map(b=>({p:b.getWorldPosition(new Vector3()),q:b.getWorldQuaternion(new Quaternion())}))
  }
  return {a,w,step,vertex,hands,soles,dispose(){w.dispose();a.dispose()}}
}

test('gaze / the eye precedes the head, then neck and thorax share the turn above fixed feet',()=>{
  const ctx=rig(),{a,step}=ctx
  try{
    for(let i=0;i<12;i++)step()
    const before=step(),f={yaw:0,looking:0,pitch:0,dt:DT,time:0,support:'free'} as const
    const instant=sampleAim({...f,looking:25*deg},sampleAim(f))
    assert(instant.eyeX>instant.head&&instant.head>instant.shoulders&&instant.shoulders>0)
    assert(sampleAim({...f,time:2.41}).blink>.985)
    assert.equal(sampleAim({...f,time:2.6}).blink,0)
    for(const sign of [1,-1]){
      step({type:'look',yaw:sign*25*deg,pitch:0})
      for(let n=0;n<45;n++){
        for(const [i,foot] of step().entries()){
          assert(foot.p.distanceTo(before[i].p)<1e-5)
          assert(foot.q.angleTo(before[i].q)<1e-5)
        }
      }
      const {hip,spine,thorax,neck,head}=a.rig
      const chain=[spine,thorax,neck,head].map(b=>b.rotation.y*sign)
      assert(chain[0]<chain[1]&&chain[1]<chain[2]&&chain[2]<chain[3])
      assert(chain[3]>.31&&chain[3]<.43)
      assert(Math.abs(hip.rotation.y)<.001)
    }
  }finally{ctx.dispose()}
})

test('gaze / a standing reversal carries head and chest momentum above planted feet',()=>{
  const ctx=rig(),{a,step}=ctx
  try{
    for(let i=0;i<20;i++)step()
    const feet=step()
    const turn=(yaw:number)=>step({type:'look',yaw,pitch:yaw*.55})
    const pose=()=>[a.rig.head.rotation.y,a.rig.head.rotation.x,a.rig.thorax.rotation.y]
    const start=pose()
    turn(.436)
    const first=pose()
    for(let i=0;i<4;i++)step()
    const before=pose()
    const afterFeet=turn(-.436),after=pose()
    for(const [i,angle] of after.entries()){
      assert(first[i]>start[i]&&first[i]-start[i]<.012,'ease out of rest at joint '+i)
      assert(angle>before[i],'turning joint stopped abruptly at '+i)
    }
    for(const [i,foot] of afterFeet.entries()){
      assert(foot.p.distanceTo(feet[i].p)<1e-5&&foot.q.angleTo(feet[i].q)<1e-5)
    }
    for(let i=0;i<45;i++)step()
    const [yaw,pitch,chest]=pose()
    assert(yaw<-.31&&pitch<-.10&&chest<-.02)
  }finally{ctx.dispose()}
})

test('the pivot preserves each loaded sole in world space and takes a final recovery step',()=>{
  for(const angle of [90,-90,180,-179]){
    const ctx=rig(),{step,w,soles,vertex}=ctx
    try{
      let prev=step(),swings=0
      const high=[false,false]
      for(let i=0;i<150;i++){
        const feet=step(i?undefined:{type:'look',yaw:angle*deg,pitch:0})
        const ground=soles.map(indices=>Math.min(...indices.map(j=>vertex(j).y)))
        assert(Math.abs(Math.min(...ground))<.001)
        for(const [k,foot] of feet.entries()){
          assert(foot.p.distanceTo(prev[k].p)<.028,'foot skipped a pose')
          if(Math.max(prev[k].p.y,foot.p.y)-w.actor.p[1]<.1051){
            assert(foot.p.distanceTo(prev[k].p)<.0005,'sole slipped')
            assert(foot.q.angleTo(prev[k].q)<.002,'loaded sole swivelled')
          }
          const raised=ground[k]>.023
          if(raised&&!high[k])swings++
          high[k]=raised
        }
        prev=feet
      }
      assert.equal(swings,Math.abs(angle)>100?4:2)
      assert(!high.some(Boolean))
    }finally{ctx.dispose()}
  }
})

test('walking, leaping or reversing in mid-turn preserves ankle continuity through landing',()=>{
  for(const cmd of [{type:'move',forward:1,right:0},{type:'jump'},{type:'look',yaw:-1.36,pitch:0}] as const){
    for(const tick of [10,18,27,38,49]){
      const ctx=rig(),{step}=ctx
      try{
        let last=step()
        for(let n=0;n<150;n++){
          const now=step(n===0?{type:'look',yaw:Math.PI/2,pitch:0}:n===tick?cmd:undefined)
          const span=Math.max(...now.map((f,i)=>f.p.distanceTo(last[i].p)))
          assert(span<.102,JSON.stringify({cmd,tick,n,span}))
          if(n===tick&&cmd.type==='move')assert(span<.009)
          last=now
        }
      }finally{ctx.dispose()}
    }
  }
})

test('gaze / the lap, props, helmet and both handlebars own their contact points independently of gaze',()=>{
  const ctx=rig(),{a,vertex,hands}=ctx
  const settle=(intent:Partial<AvatarFrame>)=>{
    for(let i=0;i<55;i++)a.update({...frame,...intent,time:i*DT})
    a.root.updateMatrixWorld(true)
  }
  try{
    const seats:Vector3[][]=[]
    for(const looking of [-1.22,1.22]){
      settle({action:'sit',looking,sitting:{height:.455,depth:.28,yaw:looking}})
      seats.push([a.rig.footL,a.rig.footR,a.rig.handL,a.rig.handR].map(b=>b.position.clone()))
    }
    assert(seats[0].every((p,i)=>p.distanceTo(seats[1][i])<.004))
    for(const angle of [-.42,.42])for(const pt of [[.24,1.05,-.38],[.11,1.83,-.34]]){
      const centre=new Vector3(...pt).applyAxisAngle(new Vector3(0,1,0),angle)
      settle({action:'carry',carry:centre.toArray(),held:{round:true,halfWidth:.122},looking:angle*1.65})
      for(const fingers of hands){
        const d=Math.min(...fingers.map(i=>vertex(i).distanceTo(centre)))-.122
        assert(Math.abs(d)<.013,String(d))
      }
    }
    for(const {ride:r} of compile(loadSources('campus'),'campus').entities)if(r){
      const seat=r.cabin?r.seat[0]:0
      const mirror=([x,y,z]:Vec):Vec=>[2*seat-x,y,z]
      const ride={seat:r.seat,leftGrip:mirror(r.grip),rightGrip:r.grip,leftRest:mirror(r.foot),rightRest:r.foot,
        cabin:r.cabin?{steps:r.cabin.steps}:undefined}
      for(const looking of [-1.55,0,1.55]){
        settle({action:'ride',ride,looking})
        for(const [i,hand] of [a.rig.handL,a.rig.handR].entries()){
          const palm=new Vector3(0,-.071,0).applyQuaternion(hand.quaternion).add(hand.position)
          palm.y-=.039
          assert(palm.distanceTo(new Vector3(...(i?ride.rightGrip:ride.leftGrip)))<.008)
        }
        if(r.cabin){assert(!a.rig.helmet.visible);continue}
        assert(a.rig.helmet.position.distanceTo(a.rig.head.position)<1e-6)
        assert(a.rig.helmet.quaternion.angleTo(a.rig.head.quaternion)<1e-6)
      }
    }
  }finally{ctx.dispose()}
})

test('first person uses the complete body below the neck and fits the eye to its animated collar',()=>{
  const a=createAvatar(data)
  try{
    const mesh=a.root.getObjectByName('player-skin') as SkinnedMesh
    const g=mesh.geometry
    const {position}=g.attributes,index=g.index!
    const boundary=new Map<number,[number,number]>()
    const keys=new Map<string,number>(),vertices:number[]=[]
    for(let i=0;i<position.count;i++){
      const key=[position.getX(i),position.getY(i),position.getZ(i)].join()
      const id=keys.get(key)??i
      keys.set(key,id)
      vertices.push(id)
    }
    a.firstPerson(true)
    for(let i=0;i<g.drawRange.count;i+=3)for(let k=0;k<3;k++){
      const p=vertices[index.getX(i+k)],q=vertices[index.getX(i+(k+1)%3)]
      const edge=Math.min(p,q)*position.count+Math.max(p,q)
      if(!boundary.delete(edge))boundary.set(edge,[p,q])
    }
    const rim=new Set([...boundary.values()].flat())
    assert(rim.size>0)
    // No open arm or waist seam and no camera-dependent mesh deformation.
    for(const i of rim)assert(position.getY(i)>1.39,'unexpected opening at '+i)
    a.root.position.set(124,3,-82)
    a.root.rotation.set(.071,1.34,.084,'YXZ')
    for(let i=0;i<180;i++){
      const yaw=i*Math.PI/41,pitch=-(i%19)/18*1.25
      const seated=i>=120,grip=i>=60&&!seated
      a.update({...frame,time:i*DT,pitch,looking:yaw,action:seated?'sit':grip?'carry':'free',
        speed:i<60?3.3:0,sitting:seated?{height:.46,depth:.45,yaw}:undefined,
        carry:grip?[.235,.8+.398*Math.sin(i*.1),-.46]:null,
        held:grip?{round:true,halfWidth:.122}:null})
      const turn=new Quaternion().setFromEuler(new Euler(pitch,yaw,.04,'YXZ'))
      const half=(i%2?52:34)*Math.PI/180
      const head=a.rig.head.position.clone().applyQuaternion(a.root.quaternion).add(a.root.position)
      const eye=a.fitEye(head.clone().add(new Vector3(0,.056,0)),turn,half)
      assert(eye.distanceTo(head)<.49,'eye left the body')
      const view=turn.clone().invert()
      for(const j of rim){
        const p=mesh.applyBoneTransform(j,new Vector3().fromBufferAttribute(position,j))
          .applyMatrix4(mesh.matrixWorld).sub(eye).applyQuaternion(view)
        assert(p.z>=0||p.y<p.z*Math.tan(half),'collar visible at '+i)
      }
    }
    a.firstPerson(false)
    assert.equal(g.drawRange.count,index.count)
  }finally{a.dispose()}
})
