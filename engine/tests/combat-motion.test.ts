// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {BackSide,DoubleSide,FrontSide,Raycaster,SkinnedMesh,Vector3} from 'three'
import R from '@dimforge/rapier3d-compat'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import {createAvatar} from '../src/view/avatar'
import {RagdollManager} from '../src/view/ragdoll'
import {ContactSurface} from '../src/view/avatar/contactSurface'
import {Presentation} from '../src/view/presentation'
import {FLOP_TICKS,meleeCooldown,meleeDuration,peakTick,strikePose,strikeRadius,type StrikeFrame} from '../src/systems/strike'

const bytes=Uint8Array.from(gunzipSync(readFileSync('public/models/player.bin.gz'))).buffer
const still={
  grounded:true,speed:0,strafe:0,vertical:0,pitch:0,steer:0,ride:null,action:'free',
  held:null,charge:0,release:0,carry:null,ground:{height:()=>0,rise:0}
} as const

test('strike rigs / measure the leading skinned knuckles and shoes on both sides against the gameplay sweep',()=>{
  for(const side of [1,-1] as const)for(const y of [1.283,.94,.172]){
    const a=createAvatar(bytes)
    try{
      const kind=y>1?'punch':'kick',k=side===1?'R':'L'
      const at=peakTick(kind)
      const strike:StrikeFrame={kind,side,phase:0,aim:{x:0,y,yaw:0,step:0}}
      for(let i=-36;i<=at;i++){
        strike.phase=i/meleeDuration(kind)
        a.update({...still,time:(i+36)/90,dt:1/90,melee:i<0?null:strike})
      }
      a.root.updateMatrixWorld(true)
      const skin=a.rig.hip.parent as SkinnedMesh
      skin.skeleton.update()
      const point=strikePose(strike).point
      const z=point[2]-strikeRadius(kind),out=new Vector3()
      let front=Infinity
      for(let i=0;i<skin.geometry.attributes.position.count;i++){
        skin.getVertexPosition(i,out).applyMatrix4(skin.matrixWorld)
        if(Math.abs(out.y-point[1])<.10&&Math.abs(out.x-point[0])<.12)front=Math.min(front,out.z)
      }
      assert(Math.abs(front-z)<.033,JSON.stringify({side,y,z,front}))
      const support=a.rig[k==='R'?'footL':'footR'].getWorldPosition(out)
      if(kind==='kick')assert(support.y>.064&&support.y<.145)
    }finally{a.dispose()}
  }
})

test('strike rigs / alternating arms and changing to a kick carry the preceding guard through the switch',t=>{
  const a=createAvatar(bytes),cd=meleeCooldown('punch')
  t.after(()=>a.dispose())
  const marked=[a.rig.hip,a.rig.head,a.rig.handL,a.rig.handR,a.rig.footL,a.rig.footR]
  for(let tick=-30;tick<cd*2+24;tick++){
    const k=Math.max(0,Math.floor(tick/cd)),age=tick-Math.min(2,k)*cd
    const before=marked.map(b=>b.position.clone())
    const kind=k>=2?'kick':'punch'
    const melee:StrikeFrame={kind,phase:age/meleeDuration(kind),side:k===1?-1:1,chained:k>0,
      aim:{x:0,y:kind==='kick'?.94:1.29,yaw:0,step:.13},
      stop:age>=peakTick(kind)?peakTick(kind)-.43:undefined}
    a.update({...still,dt:1/90,time:(tick+30)/90,melee:tick<0?null:melee})
    if(age===0&&k>0)for(const [i,b] of marked.entries()){
      const jump=b.position.distanceTo(before[i])
      assert(jump<(i<2?.036:.067),JSON.stringify({tick,jump,bone:b.name}))
    }
  }
})

test('contact / a dressed surface agrees with the full skinned ray for both arms, turned and mirrored',t=>{
  const a=createAvatar(bytes),ray=new Raycaster(),solver=new ContactSurface()
  t.after(()=>a.dispose())
  const mesh=a.rig.hip.parent as SkinnedMesh
  assert(mesh.isSkinnedMesh&&!Array.isArray(mesh.material))
  a.root.position.set(105.46,.135,398.23)
  a.root.rotation.y=1.09
  const material=mesh.material,original=material.side
  t.after(()=>{material.side=original})
  let hits=0,misses=0
  for(const [n,side] of [FrontSide,BackSide,DoubleSide,FrontSide].entries()){
    material.side=side
    a.root.scale.set(n===3?-.93:.93,.96,1.08)
    a.update({...still,time:n*.13,dt:1/90,crouch:n*.21})
    a.root.updateMatrixWorld(true)
    mesh.computeBoundingSphere()
    for(const x of [0,.083,.91]){
      const direction=new Vector3(0,0,1).applyQuaternion(a.root.quaternion)
      const start=new Vector3(x,1.26-.1*n,-.69).applyQuaternion(a.root.quaternion).add(a.root.position)
      ray.set(start,direction);ray.far=1.22
      const full=ray.intersectObject(mesh,false)[0]?.distance
      const fast=solver.distance(mesh,start,direction,ray.far)
      if(full===undefined){misses++;assert.equal(fast,undefined)}
      else{
        hits++
        assert(fast!==undefined&&Math.abs(full-fast)<.0005,JSON.stringify({n,x,full,fast}))
        assert.equal(solver.distance(mesh,start,direction,full-.001),undefined)
      }
    }
  }
  assert(hits>=6&&misses>=4)
})

test('fall rigs / normal fractional renders keep one physical fall, one landing and continuous samples',async t=>{
  await ready()
  const w=new World(compile(loadSources('workshop'),'workshop'),true)
  const a=createAvatar(bytes),draw=new RagdollManager(w),view=new Presentation(w)
  const landings:number[]=[]
  draw.onLanding=tick=>landings.push(tick)
  t.after(()=>{draw.dispose();a.dispose();w.dispose()})
  w.run({type:'debug.pose',p:[0,.125,0],yaw:0,pitch:0},'debug');w.advance(6)
  w.run({type:'melee',op:'flop'})
  const render=(fraction:number)=>{
    const s=view.at(fraction)
    draw.restorePose()
    a.root.position.fromArray(s.actor.p);a.root.rotation.y=s.actor.facing?.yaw??s.actor.yaw
    a.update({...still,time:s.tick/90,dt:1/180,vertical:s.actor.v[1],grounded:s.actor.grounded})
    draw.update(s,1/180,{root:a.root,rig:a.rig},()=>undefined)
    return new Vector3(...draw.playerPivot()!)
  }
  const instance=()=>(draw as unknown as {player:{rig:{frames:number}}}).player.rig
  let last=render(1)
  const first=instance()
  for(let i=1;i<=131;i++){
    view.remember([]);w.step()
    const mid=render(.5),now=render(1)
    assert.equal(instance()===first,true,'recreated on draw '+i)
    assert.equal(first.frames,i)
    assert(mid.distanceTo(now.clone().lerp(last,.5))<.005,'unsampled step '+i)
    last=now
  }
  assert.equal(landings.length,1)
  w.load(w.save());render(1)
  assert.equal(instance()===first,false)
  assert.equal(landings.length,1)
})

test('fall rigs / all four hinge limits are live, fixed ticks survive missed renders, get up without a root jump',async t=>{
  await ready()
  const w=new World(compile(loadSources('workshop'),'workshop'),true)
  const a=createAvatar(bytes),draw=new RagdollManager(w)
  const landings:{tick:number;impulse:number;y:number}[]=[]
  draw.onLanding=(tick,at,impulse)=>landings.push({tick,impulse,y:at[1]})
  t.after(()=>{draw.dispose();a.dispose();w.dispose()})
  const render=(n:number)=>{
    draw.restorePose()
    a.root.position.fromArray(w.actor.p);a.root.rotation.y=w.actor.facing?.yaw??w.actor.yaw
    a.update({...still,time:w.state.tick/90,dt:n/90,grounded:w.actor.grounded,vertical:w.actor.v[1]})
    draw.update(w.state,n/90,{root:a.root,rig:a.rig},()=>undefined)
    a.root.updateMatrixWorld(true)
    return a.rig.hip.getWorldPosition(new Vector3())
  }
  w.run({type:'debug.pose',p:[0,.125,0],yaw:0,pitch:0},'debug')
  w.advance(6)
  render(1)
  w.run({type:'melee',op:'flop'})
  const launched=w.save()
  let before=render(1)
  const physics=(draw as unknown as {player:{rig:{world:R.World}}}).player.rig.world
  const hinges:R.RevoluteImpulseJoint[]=[]
  physics.impulseJoints.forEach(j=>{
    if(j.type()===R.JointType.Revolute)hinges.push(j as R.RevoluteImpulseJoint)
  })
  assert.equal(hinges.length,4)
  for(const j of hinges)assert(j.limitsEnabled()&&j.limitsMax()-j.limitsMin()<Math.PI)
  let ground=new Vector3()
  for(let i=1;i<=FLOP_TICKS;i++){
    w.step()
    const hip=render(1)
    assert(hip.distanceTo(before)<.09,'pelvis discontinuity at '+i)
    assert(hip.y>.174&&hip.y<1.42)
    for(const side of ['L','R'] as const){
      const r=a.rig
      const forearm=r[`elbow${side}`].position.distanceTo(r[`hand${side}`].position)
      const thigh=r[`thigh${side}`].position.distanceTo(r[`knee${side}`].position)
      assert(forearm>.23&&forearm<.26&&thigh>.4&&thigh<.435,'limb length at '+i)
      if(i>=156&&i<201){
        const toe=r[`foot${side}`].localToWorld(new Vector3(0,-.08,-.218))
        assert(toe.y>.084&&r[`tips${side}`].getWorldPosition(new Vector3()).y>.10,'floor at '+i)
      }
    }
    if(i===120){
      ground=hip.clone()
      assert(hip.y<.5)
      assert(hip.distanceTo(render(0))<.0005)
    }
    before=hip
  }
  assert(!w.state.ragdoll&&!draw.playerPivot())
  assert.equal(landings.length,1,JSON.stringify(landings))
  assert(landings[0].tick>25&&landings[0].tick<140&&landings[0].y<.6&&landings[0].impulse>=8)
  assert(before.y>1)
  w.load(launched)
  render(1)
  for(let i=0;i<20;i++){w.advance(6);render(6)}
  assert(new Vector3(...draw.playerPivot()!).distanceTo(ground)<.17)
  assert.equal(landings[1]?.tick,landings[0].tick)
  // No draw on the cancel tick. The next render must already be upright.
  w.run({type:'cancel'})
  w.advance(28)
  assert(render(28).y>1)
  assert.equal(draw.playerPivot(),undefined)
  w.load(launched)
  w.advance(130)
  render(130)
  assert.equal(landings.length,2,'restoring a settled fall must not replay its impact')
})

test('fall rigs / knees, wrists and torso stay on continuous arcs through forward, sideways and backward recoveries',async t=>{
  await ready()
  const w=new World(compile(loadSources('workshop'),'workshop'),true)
  const a=createAvatar(bytes),draw=new RagdollManager(w)
  t.after(()=>{draw.dispose();a.dispose();w.dispose()})
  const render=()=>{
    draw.restorePose()
    a.root.position.fromArray(w.actor.p);a.root.rotation.y=w.actor.facing?.yaw??w.actor.yaw
    a.update({...still,time:w.state.tick/90,dt:1/90,grounded:w.actor.grounded,vertical:w.actor.v[1]})
    draw.update(w.state,1/90,{root:a.root,rig:a.rig},()=>undefined)
    a.root.updateMatrixWorld(true)
  }
  w.run({type:'debug.pose',p:[0,.125,0],yaw:0,pitch:0},'debug')
  w.advance(6);render()
  w.run({type:'melee',op:'flop'})
  const start=w.save()
  const bones=['hip','head','handL','elbowL','handR','elbowR','kneeL','kneeR','footL','footR'] as const
  const prev=bones.map(()=>new Vector3()),now=new Vector3()
  // Hold the recovery destination fixed while varying the landing direction.
  // Several directions cross a nearly straight limb or a 180 degree rotation.
  for(let dir=-1;dir<12;dir++){
    if(dir>=0){
      w.load(start)
      const angle=Math.PI*dir/6
      w.state.ragdoll!.impulse=[Math.sin(angle)*2.07,.68,Math.cos(angle)*2.07]
    }
    render()
    for(let i=1;i<=FLOP_TICKS;i++){
      w.step();render()
      if(i<122)continue
      for(const [j,k] of bones.entries()){
        a.rig[k].getWorldPosition(now)
        if(i>122)assert(now.distanceTo(prev[j])<.125,`${k} at step ${i}, direction ${dir} moved ${now.distanceTo(prev[j])} m`)
        prev[j].copy(now)
      }
    }
  }
})
