// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import {strict as assert} from 'node:assert'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Euler,Quaternion,SkinnedMesh,Vector3} from 'three'
import {compile} from '../src/content/compiler'
import {DT,RADIUS,type Cmd} from '../src/kernel/protocol'
import {plane,wave} from '../src/kernel/math'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import {replay} from '../src/kernel/replay'
import {actorSample} from '../src/systems/actor'
import {crouchDepth} from '../src/systems/stance'
import {createAvatar,type AvatarFrame} from '../src/view/avatar'
import {Handling} from '../src/view/avatar/handling'

const data=Uint8Array.from(gunzipSync(readFileSync('public/models/player.bin.gz'))).buffer
const id='room.prop'
const objects={
  sphere:{round:true,mass:.61,x:.122,y:.122,z:.122,reach:.46},
  box:{round:false,mass:3.6,x:.24,y:.24,z:.24,reach:.7},
  board:{round:false,mass:12,x:1.05,y:.24,z:.2,reach:.9}
}
type Prop=keyof typeof objects
const grab={type:'grab',id} as const
await ready()

// Exercise the real command path and spring. A target in front of the
// player cannot stand in for the actual moving rigid body in these tests.
function room(kind:Prop,far=false,at?:{distance:number;shelf?:number;side?:number}){
  const {round,mass,x,y,z,reach}=objects[kind]
  const shelf=at?.shelf??0,side=at?.side??0,d=at?.distance??(far?1.89:z+.43)
  const body=round?{mode:'dynamic',shape:'ball',radius:x,mass}:{mode:'dynamic',shape:'box',size:[2*x,2*y,2*z],mass}
  const lab=compile([{file:'room',data:{schema:1,id:'room',map:'room',spawn:'room.entry',title:'Grips',entities:[
    {id:'room.floor',name:'floor',p:[0,-.1,0],body:{mode:'fixed',shape:'box',size:[34,.2,34]}},
    {id:'room.entry',name:'spawn',p:[0,0,0],anchor:{target:[0,1.6,-3]}},
    ...(shelf?[{id:'room.plinth',name:'support',p:[side,shelf/2,-d],body:{mode:'fixed',shape:'box',size:[.33,shelf,.31]}}]:[]),
    {id,name:kind,p:[side,y+shelf+.01,-d],body,grip:{reach}}]}}],'room')
  const w=new World(lab),a=createAvatar(data),{rig}=a
  const mesh=a.root.getObjectByName('player-skin') as SkinnedMesh
  const {position,sleeve}=mesh.geometry.attributes
  const hands:number[][]=[[],[]]
  for(let i=0;i<position.count;i++){
    if(position.getY(i)<.885&&sleeve.getX(i)>.9)hands[position.getX(i)<0?0:1].push(i)
  }
  const centre=new Vector3(),rotation=new Quaternion(),point=new Vector3(),up=new Vector3(0,1,0)
  const wrists=[rig.handL,rig.handR]
  function step(command?:Cmd){
    if(command)w.request(command,'agent')
    const prev=wrists.map(b=>b.position.clone()),pose=wrists.map(b=>b.quaternion.clone())
    const head=rig.head.position.clone()
    const events=w.step()
    assert(!events.some(e=>e.type==='command.rejected'),JSON.stringify(events))
    const s=actorSample(w.state)
    a.root.position.fromArray(w.actor.p)
    a.root.rotation.y=s.bodyYaw
    centre.fromArray(w.position(id)).sub(a.root.position).applyAxisAngle(up,-s.bodyYaw)
    rotation.copy(a.root.quaternion).invert().multiply(new Quaternion().fromArray(w.physics.q(id)))
    const turn=new Euler().setFromQuaternion(rotation,'YXZ').y
    a.update({...s,crouch:crouchDepth(w.actor),yaw:s.bodyYaw,time:w.state.tick*DT,dt:DT,ride:null,
      carry:w.actor.held?centre.toArray():null,
      held:w.actor.held?{id,round,mass,halfWidth:x,halfHeight:y,halfDepth:z,turn}:null})
    a.root.updateMatrixWorld(true)
    rotation.invert()
    return {head:head.distanceTo(rig.head.position),
      wrist:Math.max(...wrists.map((b,i)=>b.position.distanceTo(prev[i]))),
      angle:Math.max(...wrists.map((b,i)=>b.quaternion.angleTo(pose[i])))}
  }
  function contacts(tolerance=.014){
    assert.equal(w.actor.held,id)
    for(const hand of hands){
      let gap=Infinity
      for(const i of hand){
        mesh.applyBoneTransform(i,point.fromBufferAttribute(position,i)).sub(centre).applyQuaternion(rotation)
        const d=round?point.length()-x:Math.max(Math.abs(point.x)-x,Math.abs(point.y)-y,Math.abs(point.z)-z)
        gap=Math.min(gap,d)
      }
      assert(Math.abs(gap)<tolerance,kind+' tick '+w.state.tick+' hand gap '+gap)
    }
  }
  for(let i=0;i<20;i++)step()
  return {rig,w,step,contacts,dispose(){w.dispose();a.dispose()}}
}

test('both skinned hands reach the supported object before lift, with no slide or early basket descent',()=>{
  for(const [kind,distance,shelf,side,low] of [
    ['sphere',.56,0,0,false],['sphere',1.224,0,0,false],['box',1.028,0,0,false],['board',1.167,0,0,false],
    ['sphere',.62,0,.08,true],['box',.79,0,.12,true],['sphere',.697,.477,0,false],
    ['sphere',.609,.729,0,false],['sphere',.825,.477,.07,true]
  ] as const){
    const ctx=room(kind,false,{distance,shelf,side}),{step,rig,w,contacts}=ctx
    try{
      for(let i=0;i<52;i++)step(i===0?{type:'look',yaw:0,pitch:-.51}:i===1&&low?{type:'crouch',low}:undefined)
      const feet=[rig.footL,rig.footR],plant=feet.map(b=>b.position.clone())
      const p=w.position(id)
      let touch=false,spin=0
      for(let i=0;i<84;i++){
        const pose=step(i===0?grab:shelf&&i===25?{type:'look',yaw:0,pitch:low?.49:-.09}:undefined)
        const r=w.actor.reach,q=w.position(id)
        assert(pose.head<.052&&pose.wrist<.083,JSON.stringify({kind,distance,i,...pose}))
        for(const [j,foot] of feet.entries())assert(foot.position.distanceTo(plant[j])<.0005)
        if(r&&r.age<=r.contact){
          assert(Math.abs(q[1]-p[1])<.002)
          if(!r.roll)assert(plane(q,p)<.002)
          spin=Math.max(spin,Math.abs(w.physics.object(id).angvel().x))
          if(r.age===r.contact){contacts(.014);touch=true}
        }
        if(q[1]>p[1]+.002){assert(touch);contacts(.022)}
      }
      assert(touch&&w.position(id)[1]>p[1]+.06,JSON.stringify({kind,distance,p,q:w.position(id),touch}))
      if(kind==='sphere'&&distance>1)assert(spin>5)
      assert.equal(w.actor.reach,undefined)
      assert.equal(w.events.since(0,{type:'grip.obstructed'}).events.length,0)
    }finally{ctx.dispose()}
  }
})

test('a reach resumes inside a replay and is immediately interruptible by a drop or shot',()=>{
  for(const age of [2,13,27,36,48]){
    const ctx=room('sphere',false,{distance:1.224}),{w,step}=ctx
    const copy=new World(w.def)
    try{
      step(grab);w.advance(age-1)
      const saved=structuredClone(w.save())
      assert.equal(saved.state.actor.reach?.age,age)
      copy.load(saved)
      for(let i=0;i<74;i++){
        copy.step();w.step()
        assert.deepEqual(copy.actor.reach,w.actor.reach)
        assert(plane(copy.position(id),w.position(id))<.002)
        assert(Math.abs(copy.position(id)[1]-w.position(id)[1])<.002)
      }
      assert.deepEqual(replay(w.def,w.recording).snapshot.state,w.save().state)
      for(const type of ['drop','throw'] as const){
        copy.load(saved)
        const events=copy.run(type==='drop'?{type}:{type,charge:.7,assist:false})
        assert(events.some(e=>e.type===(type==='drop'?'grip.released':'grip.thrown')))
        assert.equal(copy.actor.held,null)
        assert.equal(copy.actor.reach,undefined)
      }
      saved.state.actor.reach!.contact=900
      const before=copy.save()
      assert.throws(()=>copy.load(saved),/invalid-reach/)
      assert.deepEqual(copy.save(),before)
    }finally{copy.dispose();ctx.dispose()}
  }
})

test('floor pickup, lowering, release and re-grip load the legs without sliding the feet',()=>{
  for(const kind of ['sphere','box','board'] as const){
    const ctx=room(kind,true),{step,rig,contacts}=ctx
    const shoes=[rig.footL,rig.footR],before=shoes.map(b=>b.position.clone())
    let dip=0
    try{
      for(let i=0;i<181;i++){
        const command:Cmd|undefined=i===0||i===126?grab:i===54?{type:'look',yaw:0,pitch:-.96}:i===100?{type:'drop'}:undefined
        const {wrist,head,angle}=step(command)
        assert(wrist<.073&&angle<.215&&head<(i<25?.046:.036),JSON.stringify({kind,i,wrist,angle,head}))
        if(i<25)dip=Math.max(dip,.9-rig.hip.position.y)
        for(const [j,shoe] of shoes.entries())assert(shoe.position.distanceTo(before[j])<.0005)
        if(i===27||i===52||i===99||i===180)contacts()
      }
      assert(dip>.095,kind+' insufficient reach')
      assert(rig.thorax.rotation.x<-.31)
    }finally{ctx.dispose()}
  }
})

test('on the move, around corners and across rotating faces both skinned hands follow the surface',()=>{
  for(const kind of ['sphere','box','board'] as const){
    const ctx=room(kind),{step,contacts,w}=ctx
    try{
      for(let i=0;i<175;i++){
        const command:Cmd|undefined=i===0?grab:i===32||i===84?{type:'move',forward:i===32?1:0,right:0}:
          i===92?{type:'look',yaw:1.56,pitch:-.12}:undefined
        const pose=step(command)
        assert(pose.wrist<.075&&pose.angle<.217,kind+' tick '+i)
        if(i>27&&i%3===0)contacts(.022)
      }
      assert(Math.abs(w.actor.p[2])>1)
      if(kind==='sphere')continue
      for(let i=0;i<48;i++){
        const pose=step({type:'turn',radians:.065})
        assert(pose.wrist<.078&&pose.angle<.217,kind+' rotation '+i)
        contacts(.022)
      }
    }finally{ctx.dispose()}
  }
})

test('a low pass continues from the grip, a raised throw extends the wrist and the supporting heel',()=>{
  for(const raised of [false,true]){
    const ctx=room('sphere'),{step,rig,w,contacts}=ctx
    try{
      for(let i=0;i<100;i++)step(i===0?grab:raised&&i>=31&&i<=85?{type:'charge',value:(i-31)/54}:undefined)
      contacts()
      const before=rig.handR.position.clone()
      let height=0,extension=0,heel=0
      for(let i=0;i<55;i++){
        const pose=step(i===0?{type:'throw',charge:.84}:undefined)
        assert.equal(w.actor.held,null)
        assert(pose.wrist<.065&&pose.angle<.27&&pose.head<.02)
        height=Math.max(height,rig.handR.position.y)
        extension=Math.max(extension,before.z-rig.handR.position.z)
        heel=Math.max(heel,rig.footR.position.y-.105)
      }
      assert(extension>.06)
      assert(raised?height>1.78&&heel>.02:height<1.16&&heel<.001)
      assert(rig.handR.position.y<1)
    }finally{ctx.dispose()}
  }
})

test('a changed identity restarts the reach, saved grips settle immediately and mass affects timing',()=>{
  function evaluate(mass:number,dt:number){
    const h=new Handling()
    const held={id:'a',round:false,mass,halfWidth:.24}
    const frame:AvatarFrame={action:'carry',dt,time:0,speed:0,strafe:0,grounded:true,vertical:0,
      charge:0,release:0,steer:0,pitch:0,carry:[0,1,-.7],ride:null,held}
    h.advance(frame,dt,true)
    assert.equal(h.reach,1)
    held.id='b'
    for(let i=0;i<Math.round(.1/dt);i++){
      h.advance(frame,dt,false)
      assert.equal(h.changed,i===0)
    }
    assert(h.reach>0&&h.reach<1)
    return h.reach
  }
  assert(evaluate(12,DT)<evaluate(.6,DT))
  assert(Math.abs(evaluate(3,DT)-evaluate(3,1/30))<1e-9)
})

test('the bend plane and sleeve roll stay continuous when a moving grip lines up with the arm',()=>{
  for(const backward of [false,true]){
    const ctx=room(backward?'box':'sphere'),{rig,step}=ctx
    const arms=[rig.armL,rig.armR,rig.sleeveL,rig.sleeveR],elbows=[rig.elbowL,rig.elbowR]
    try{
      for(let i=0;i<145;i++){
        const positions=elbows.map(b=>b.position.clone()),rotations=arms.map(b=>b.quaternion.clone())
        step(i===0?grab:i===32?{type:'move',forward:backward?-1:1,right:backward?1:0,sprint:true}:
          i===74&&!backward?{type:'look',yaw:2.54,pitch:0}:i===100?{type:'drop'}:undefined)
        for(const [k,e] of elbows.entries())assert(e.position.distanceTo(positions[k])<.095,'elbow flipped at '+i)
        for(const [k,b] of arms.entries())assert(b.quaternion.angleTo(rotations[k])<.63,'sleeve flipped at '+i)
      }
    }finally{ctx.dispose()}
  }
})

test('sprinting, strafing, reversing and quick turns follow a moving grip while the view remains free',()=>{
  for(const kind of ['sphere','box','board'] as const){
    for(const [forward,right,turn] of [[1,0,-1.65],[0,1,2.35],[-1,0,2.98]]){
      const ctx=room(kind),{w,step,contacts}=ctx
      const e=w.defs.get(id)!,{x,z,round}=objects[kind]
      const local=new Vector3(),q=new Quaternion()
      let clearance=Infinity,worst=0
      try{
        for(let i=0;i<256;i++){
          const pose=step(i===0?grab:i===36?{type:'move',forward,right,sprint:true}:
            i===106?{type:'look',yaw:turn,pitch:0}:undefined)
          if(i<59)continue
          if(i===106)assert(Math.abs(wave(w.actor.yaw-turn))<1e-6)
          const p=w.position(id),err=plane(w.carryPoint(e),p)
          if(i===105||i===255)assert(err<.005,JSON.stringify({kind,i,err}))
          local.fromArray(w.actor.p).sub(new Vector3().fromArray(p))
          local.y=0;local.applyQuaternion(q.fromArray(w.physics.q(id)).invert())
          const gap=round?local.length()-x:
            Math.hypot(Math.max(0,Math.abs(local.x)-x),Math.max(0,Math.abs(local.z)-z))
          clearance=Math.min(clearance,gap)
          worst=Math.max(worst,pose.wrist)
          if(i%3===0)contacts(.022)
        }
        assert(clearance>RADIUS&&worst<.082,JSON.stringify({kind,forward,right,turn,clearance,worst}))
        const shot=w.shot(.61,false)!
        step({type:'throw',charge:.61,assist:false})
        assert.equal(w.actor.held,null)
        assert(plane(w.physics.velocity(id),shot.velocity)<.05)
      }finally{ctx.dispose()}
    }
  }
})
