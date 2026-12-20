// SPDX-License-Identifier: MIT
import test from 'node:test'
import {strict as assert} from 'node:assert'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Vector3,SkinnedMesh} from 'three'
import {designs} from '../scripts/qa/vehicle-designs'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {DT,type Transition} from '../src/kernel/protocol'
import {transferDuration,transferSample} from '../src/systems/transfer'
import {chairRoot,sideTicks,type Desk} from '../src/systems/chairStep'
import {createAvatar,type AvatarFrame} from '../src/view/avatar'
import {Gait} from '../src/view/avatar/gait'
import type {Vec} from '../src/content/schema'

const data=Uint8Array.from(gunzipSync(readFileSync('public/models/player.bin.gz'))).buffer
const frame:AvatarFrame={dt:DT,time:0,speed:0,strafe:0,grounded:true,vertical:0,action:'free',
  charge:0,release:0,steer:0,pitch:0,carry:null,ride:null,held:null}
const make=()=>createAvatar(data)

test('desk sidestep clears the trailing knee and reaches a distant counter with both feet on its rung',()=>{
  const a=make()
  try{
    for(const side of [-1,1])for(const high of [false,true]){
      const desk:Desk=high?{height:1.068,reach:.514,brace:{y:.251,z:-.158}}:
        {height:.758,reach:.342,post:{x:.176*side,z:-.398}}
      const seat={height:high?.739:.436,depth:high?.351:.43,yaw:0,desk}
      const x=side*(high?.402:.423),z=high?.68:.72
      let lowest=Infinity
      for(let i=0;i<=sideTicks;i++){
        const stage=i/sideTicks,r=chairRoot(x,z,stage)
        a.update({...frame,time:i*DT,action:'sit',sitting:seat,side,contact:r.settle,
          transfer:{stage,via:[x-r.x,.014*r.settle,z-r.z],dock:[-r.x,-.014*(1-r.settle),-r.z]}})
        lowest=Math.min(lowest,a.rig.kneeL.position.y,a.rig.kneeR.position.y)
      }
      assert(lowest>(high?.38:.235),String(lowest))
      for(const {position:p} of [a.rig.handL,a.rig.handR]){
        assert(p.y>desk.height+.045&&p.y<desk.height+.08)
        assert(-p.z+.105>desk.reach)
      }
      if(desk.brace)for(const {position:p} of [a.rig.footL,a.rig.footR]){
        assert(Math.abs(p.y-desk.brace.y-.105)<.005)
        assert(p.z>desk.brace.z&&p.z-.14<desk.brace.z)
      }
    }
  }finally{a.dispose()}
})

test('idle eyes lead each head turn and yield immediately to a supported pose',()=>{
  for(const [time,sign] of [[2.49,1],[8.60,-1]]){
    const g=new Gait()
    g.advance({...frame,time},DT,true,0)
    assert(g.glanceX*sign>.07&&Math.abs(g.look)<.001)
    g.advance({...frame,time:time+.77},DT,true,0)
    assert(g.look*sign>.23&&Math.abs(g.glanceX)<.001)
    g.advance({...frame,time,action:'sit'},DT,false,0)
    assert.equal(Math.abs(g.glanceX)+Math.abs(g.glanceY)+Math.abs(g.look),0)
  }
})

test('sole velocity cancels root travel in the load-bearing phase, including reverse and sidesteps',()=>{
  const a=make()
  try{
    for(const [speed,strafe] of [[2.92,0],[5.7,0],[-2.92,0],[0,2.92],[0,-2.92]]){
      let loaded=0,worst=0
      const prev=new Vector3()
      for(let i=0;i<205;i++){
        a.update({...frame,speed,strafe,time:i*DT})
        const p=a.rig.footR.position
        if(i>40&&prev.y<.108&&p.y<.108){
          worst=Math.max(worst,Math.hypot(p.z-prev.z-speed*DT,p.x-prev.x+strafe*DT))
          loaded++
        }
        prev.copy(p)
      }
      assert(loaded>15&&worst<.003,JSON.stringify({speed,strafe,worst,loaded}))
    }
  }finally{a.dispose()}
})

test('idle, pivot, take-off and impact are reproducible at a fixed tick',()=>{
  const sample=()=>{
    const a=make()
    try{
      let weight=0,gaze=0,pivot=0,leap=0,cushion=0
      for(let i=0;i<660;i++){
        const air=i>=540&&i<630
        a.update({...frame,time:i*DT,yaw:Math.max(0,Math.min(105,i-435))*DT*2.2,
          grounded:!air,vertical:air?4.7-(i-540)*DT*9.81:0})
        if(i<435){
          weight=Math.max(weight,Math.abs(a.rig.hip.position.x))
          gaze=Math.max(gaze,Math.abs(a.rig.head.rotation.y))
        }else if(i<540)pivot=Math.max(pivot,a.rig.footL.position.y)
        else if(air)leap=Math.max(leap,a.rig.handR.position.distanceTo(a.rig.handL.position))
        else cushion=Math.max(cushion,.9-a.rig.hip.position.y)
      }
      return {weight,gaze,pivot,leap,cushion}
    }finally{a.dispose()}
  }
  const v=sample()
  assert.deepEqual(v,sample())
  assert(v.weight>.024&&v.gaze>.25&&v.pivot>.148&&v.leap>.66&&v.cushion>.075,JSON.stringify(v))
})

test('seat surface and lap contacts use deformed vertices and survive viewpoint changes',()=>{
  const a=make()
  try{
    const mesh=a.root.getObjectByName('player-skin') as SkinnedMesh
    const g=mesh.geometry,{position,sleeve}=g.attributes
    const at=(i:number)=>mesh.applyBoneTransform(i,new Vector3().fromBufferAttribute(position,i))
    const index=g.index!
    for(const height of [.39,.46,.52]){
      for(let i=0;i<40;i++)a.update({...frame,action:'sit',sitting:{height,depth:.49,yaw:0},time:i*DT})
      a.root.updateMatrixWorld(true)
      const hand:Vector3[]=[],thigh:Vector3[]=[]
      let seat=Infinity
      for(let i=0;i<position.count;i++){
        if(position.getX(i)<0)continue
        if(sleeve.getX(i)>.8&&position.getY(i)<.875)hand.push(at(i))
        if(sleeve.getX(i)<.15&&position.getY(i)>.36&&position.getY(i)<.98){
          const p=at(i)
          thigh.push(p)
          if(Math.abs(p.z)<.22)seat=Math.min(seat,p.y-height)
        }
      }
      assert(Math.abs(seat)<.01,String(seat))
      assert(hand.some(p=>thigh.some(q=>p.distanceTo(q)<.011)))
    }
    a.firstPerson(true)
    const near=index.array.slice(0,g.drawRange.count)
    assert(near.length<index.count&&near.some(i=>position.getY(i)<.09))
    assert(near.every(i=>position.getY(i)<1.47))
    a.firstPerson(false)
    assert.equal(g.index,index)
    assert.equal(g.drawRange.count,index.count)
  }finally{a.dispose()}
})

for(const e of designs(compile(loadSources('campus'),'campus').entities).filter(e=>!e.ride?.cabin&&!e.ride?.cart)){
  test(e.id+' / leave a moving deck in either direction, brake on the first sole or return to the saddle',()=>{
    const spec=e.ride!
    for(const side of [-1,1])for(const rolling of [-2.1,0,4.35,spec.maxSpeed])for(const cancel of [false,true]){
      const a=make()
      try{
        const via:Vec=[.804*side,0,0],dock:Vec=[0,0,0]
        const duration=transferDuration('dismount',0,0,0,{rolling})
        const t:Transition={id:e.id,host:e.id,kind:'dismount',index:0,duration,yaw:0,initialYaw:0,
          initialPitch:-.105,side,walk:via,via,dock,rolling,reversing:false}
        const near=a.rig[side<0?'footL':'footR'],far=a.rig[side<0?'footR':'footL']
        const joints=[near,far,a.rig.kneeL,a.rig.kneeR,a.rig.hip,a.rig.head,a.rig.handL,a.rig.handR]
        const prev=joints.map(()=>new Vector3()),landing=new Vector3()
        const at=Math.floor(duration*.72)
        let z=0,inside=0,outer=0,crouch=0,peak=0
        for(let i=0;i<=(cancel?2*at+1:duration+57);i++){
          const elapsed=Math.max(0,i-duration)
          const speed=Math.sign(rolling)*Math.max(0,Math.abs(rolling)-DT*(Math.min(i,duration)*2.1+31*elapsed))
          z-=speed*DT
          t.index=cancel&&i>at?Math.max(0,2*at-i):Math.min(i,duration)
          const {p,stage,dock:contact}=transferSample(t)
          const point=([x,y,z]:Vec,s=1):Vec=>[s*x-p[0],y,z]
          a.root.position.set(p[0],0,z)
          const ride:AvatarFrame['ride']={seat:spec.seat,leftGrip:point(spec.grip,-1),rightGrip:point(spec.grip),
            deck:spec.deck,leftRest:point(spec.foot,-1),rightRest:point(spec.deck?.rear??spec.foot),hat:{p:point(spec.seat),q:[0,0,0,1]}}
          const common={...frame,time:i*DT,speed,pitch:-.105}
          a.update(i>=duration&&!cancel?common:{...common,action:'ride',ride,contact,side,still:rolling===0?1:0,
            transfer:i===0||t.index===0?undefined:{stage,gear:1,rolling,via:point(via),dock:point(dock)}})
          for(const [n,joint] of joints.entries()){
            const pos=joint.position
            if(i)peak=Math.max(peak,pos.distanceTo(prev[n]))
            prev[n].copy(pos)
          }
          assert(a.rig.helmet.position.distanceTo(a.rig.head.position)<.001)
          if(i===Math.round(duration*.26)){
            inside=Math.abs(far.position.x+p[0]+side*spec.foot[0])
            outer=side*(near.position.x+p[0])-spec.foot[0]
          }
          if(cancel)continue
          const world=near.position.clone().add(a.root.position)
          if(i===duration-1)landing.copy(world)
          if(rolling&&i>=duration&&elapsed<6){
            assert(world.distanceTo(landing)<.004,JSON.stringify({rolling,side,i,world,landing}))
            crouch=Math.max(crouch,.9-a.rig.hip.position.y)
          }
        }
        const info=JSON.stringify({rolling,side,cancel,peak,inside,outer,crouch})
        assert(peak<.079,info)
        assert(inside<.001&&outer>.11,info)
        if(cancel){
          assert(far.position.y>spec.foot[1]+.10,info)
          const height=spec.deck&&rolling===0?spec.deck.parkHeight:spec.seat[1]
          assert(Math.abs(a.rig.hip.position.y-height-.108)<.004,info)
        }else{
          if(Math.abs(rolling)>3)assert(crouch>.065,info)
          assert(Math.abs(near.position.y-.105)<.001&&Math.abs(far.position.y-.105)<.001,info)
        }
      }finally{a.dispose()}
    }
  })
  test(e.id+' / a planted sole and a guiding hand support both step-through directions',()=>{
    const a=make(),s=e.ride!
    const mirror=([x,y,z]:Vec):Vec=>[-x,y,z]
    try{
      for(const side of [-1,1])for(let i=0;i<=87;i++){
        const stage=i/87,contact=stage*stage*(3-2*stage),origin=.804*side*(1-contact)
        const point=([x,y,z]:Vec):Vec=>[x-origin,y,z]
        const ride={seat:s.seat,leftGrip:point(mirror(s.grip)),rightGrip:point(s.grip),
          deck:s.deck,leftRest:point(mirror(s.foot)),rightRest:point(s.deck?.rear??s.foot)}
        a.update({...frame,action:'ride',ride,contact,still:1,side,
          transfer:{stage,gear:1,via:point([.804*side,0,0]),dock:point([0,0,0])}})
        const outside=a.rig[side<0?'footL':'footR'].position
        const inside=a.rig[side>0?'footL':'footR'].position
        assert(Math.abs(outside.y-.105)<.005||Math.abs(inside.y-s.foot[1]-.108)<.005,stage.toFixed(3))
        // An IK solution can hit the bar perfectly while the forearm passes
        // through the ribcage. Check its path against the rotating torso.
        const elbow=a.rig[side>0?'elbowR':'elbowL'].position
        const wrist=a.rig[side>0?'handR':'handL'].position
        const torso=a.rig.spine,inv=torso.quaternion.clone().invert()
        for(let j=0;j<=8;j++){
          const p=elbow.clone().lerp(wrist,j/8).sub(torso.position).applyQuaternion(inv)
          if(p.y>.02&&p.y<.47)assert(Math.hypot(p.x/.19,p.z/.162)>1,stage.toFixed(3))
        }
        if(stage<.25)continue
        const supported=[a.rig.handL,a.rig.handR].some(h=>{
          const palm=new Vector3(0,-.071,0).applyQuaternion(h.quaternion).add(h.position)
          palm.y-=.039
          return [ride.leftGrip,ride.rightGrip].some(p=>palm.distanceTo(new Vector3(...p))<.018)
        })
        assert(supported,stage.toFixed(3))
      }
    }finally{a.dispose()}
  })
}
