// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Group,Scene,Vector3,type Object3D,type SkinnedMesh} from 'three'
import {readCage} from '../src/view/atelier/cage'
import {enterWorld} from '../src/app/entry'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {ready} from '../src/kernel/physics'
import {DT} from '../src/kernel/protocol'
import {World} from '../src/kernel/world'
import {actorSample} from '../src/systems/actor'
import {handoffTicks,offerTicks,recoverTicks,settleTicks} from '../src/systems/community/handoff'
import {palmSockets} from '../src/systems/palmSockets'
import {createAvatar,type AvatarFrame} from '../src/view/avatar'
import {anatomy} from '../src/view/avatar/identity'
import {palmOffset} from '../src/view/avatar/palms'
import {EquipmentDraw} from '../src/view/equipmentDraw'
import {equipmentOffer,OfferEye,receiveOffer} from '../src/view/equipmentOffer'
import {ParticipantView} from '../src/view/participants'

await ready()
const campus=compile(loadSources('campus'),'campus')
const data=Uint8Array.from(gunzipSync(readFileSync('public/models/player.bin.gz'))).buffer

test('community / a real club loan never leaves the donor before contact or draws a second mesh',t=>{
  const w=new World(campus),player=createAvatar(data),scene=new Scene(),cast=new ParticipantView(scene,player,true)
  t.after(()=>{cast.dispose();player.dispose();w.dispose()})
  const game=campus.actions.find(e=>e.id==='town.round')!,host=game.scrimmage!.host,id=game.item!
  const e=w.defs.get(id)!,b=e.body!
  assert(b.shape==='box')
  const mesh=new Group(),draw=new EquipmentDraw(),bindings=new Map([[id,{e,mesh}]])
  scene.add(player.root,mesh)
  const sockets=palmSockets('blaster',b.size,e.grip?.sockets)
  const pad=(hand:Object3D,side:number,trigger=false)=>{
    const offset=palmOffset(.023,side,trigger?'trigger':'support',new Vector3())
    return mesh.worldToLocal(hand.localToWorld(offset))
  }
  const frame=()=>{
    const s=w.state,a=s.actor,sample=actorSample(s),q=s.social!,m=q.people[host],root=player.root
    root.position.fromArray(a.p);root.rotation.y=sample.bodyYaw
    const p=w.physics.p(id),orientation=w.physics.q(id)
    mesh.position.fromArray(p);mesh.quaternion.fromArray(orientation)
    const offer=equipmentOffer(s,bindings)
    const acquisition=draw.begin(s,w.events,offer?.e.id)
    const input:AvatarFrame={...sample,dt:DT,time:s.tick*DT,carry:null,ride:null,held:null,acquisition}
    if(a.held===id){
      input.carry=root.worldToLocal(mesh.position.clone()).toArray()
      input.held={id,round:false,mass:b.mass,halfWidth:b.size[0]/2,halfHeight:b.size[1]/2,halfDepth:b.size[2]/2}
      input.tool={...sockets,kind:'blaster',p:input.carry,q:root.quaternion.clone().invert().multiply(mesh.quaternion).toArray()}
    }
    player.update(receiveOffer(offer,root,input))
    draw.follow(acquisition,s,bindings,root,player.rig)
    cast.update(a.p,s.tick,DT,[{id:host,p:m.p,yaw:m.yaw,pitch:m.pitch,velocity:m.v,
      camo:true,outfit:'varsity',team:'none',offer}])
    scene.updateMatrixWorld(true)
    const donor=scene.getObjectByName('participant:'+host)!
    assert(!donor.getObjectByName('participant:'+id))
    assert(mesh.visible&&mesh.parent===scene)
    assert.deepEqual(w.physics.p(id),p)
    assert.deepEqual(w.physics.q(id),orientation)
    const front=pad(donor.getObjectByName('handR')!,1)
    const rear=pad(donor.getObjectByName('handL')!,-1)
    const left=pad(player.rig.handL,-1),right=pad(player.rig.handR,1,true)
    if(offer?.front===1)assert(front.distanceTo(new Vector3(0,-.039,-.241))<.001)
    if(offer?.rear===1)assert(rear.distanceTo(new Vector3(0,-.027,.20))<.001)
    if(offer?.reach===1){
      assert(!acquisition)
      assert(left.distanceTo(new Vector3(...sockets.left!.p))<.003)
      assert(right.distanceTo(new Vector3(...sockets.right.p))<.003)
      assert(front.distanceTo(left)>.13)
      assert.deepEqual(mesh.position.toArray(),p)
      assert.deepEqual(mesh.quaternion.toArray(),orientation)
    }
    return {offer,front,left,right,p:mesh.position.clone()}
  }
  enterWorld(w,'dorm');w.advance(30)
  frame()
  w.run({type:'use'});w.run({type:'use'})
  for(let i=0;i<460&&w.state.social!.intro?.handoff?.at===undefined;i++){
    frame();w.step()
  }
  const h=w.state.social!.intro!.handoff!
  assert(h.at!==undefined)
  // First-person anticipation yields to each axis of manual look, an
  // active step and a camera switch. It must never steer the actor.
  const eye=new OfferEye(),s=w.state,yaw=s.actor.yaw,pitch=s.actor.pitch
  for(let i=0;i<75;i++)eye.frame(s,DT,true)
  const resting=eye.frame(s,DT,true)
  assert(resting>.9)
  assert.equal(eye.frame(s,0,true),resting)
  const turn={...s,actor:{...s.actor,yaw:yaw+.9}}
  for(let i=0;i<32;i++)eye.frame(turn,DT,true)
  assert(eye.frame(turn,DT,true)<.04)
  assert.equal(eye.frame(s,DT,false),0)
  assert.equal(eye.frame({...s,actor:{...s.actor,pitch:-.82}},DT,true),0)
  assert.equal(eye.frame({...s,actor:{...s.actor,v:[-.82,0,0]}},DT,true),0)
  assert.equal(s.actor.yaw,yaw)
  assert.equal(s.actor.pitch,pitch)
  let previous=frame(),overlap=0
  for(let n=1;n<handoffTicks+settleTicks;n++){
    w.step()
    const current=frame()
    assert(current.offer)
    assert(current.p.distanceTo(previous.p)<.041)
    if(current.offer.front===1&&current.offer.reach===1)overlap++
    if(n<handoffTicks)assert(!w.actor.held)
    else assert.equal(w.actor.held,id)
    if(n===handoffTicks){
      assert(current.p.distanceTo(previous.p)<.002)
      for(const key of ['left','right','front'] as const)
        assert(current[key].distanceTo(previous[key])<.002,key+' jumped on transfer')
    }
    previous=current
  }
  assert(overlap>=handoffTicks-offerTicks)
  assert(previous.front.distanceTo(previous.left)>.32)
})

test('community / leaving mid-offer drops the receiver pose and keeps the original toy on the donor',t=>{
  const w=new World(campus)
  t.after(()=>w.dispose())
  enterWorld(w,'dorm');w.advance(30);w.run({type:'use'});w.run({type:'use'})
  for(let i=0;i<460&&w.state.social!.intro?.handoff?.at===undefined;i++)w.step()
  const h=w.state.social!.intro!.handoff!
  assert(h.at!==undefined)
  const mesh=new Group(),bindings=new Map([[h.item,{mesh,e:w.defs.get(h.item)!}]])
  w.advance(offerTicks+2)
  const frame=()=>{
    mesh.position.fromArray(w.physics.p(h.item));mesh.quaternion.fromArray(w.physics.q(h.item))
    return equipmentOffer(w.state,bindings)!
  }
  assert.equal(frame().reach,1)
  const p=mesh.position.clone()
  w.run({type:'cancel'})
  const first=frame()
  assert(first.front===1&&mesh.position.distanceTo(p)<.01)
  let last=first
  for(let i=0;i<=recoverTicks;i++){
    w.step()
    const offer=frame()
    assert.equal(offer.front,1)
    assert(offer.reach<=last.reach&&offer.rear>=last.rear)
    assert(!w.actor.held)
    last=offer
  }
  assert.equal(last.reach,0)
  assert.equal(last.rear,1)
  assert.equal(w.state.social?.loan?.item,h.item)
  assert.equal(w.events.since(0,{type:'resident.handed'}).events.length,0)
})

test('community / at 30 fps the edited donor plants the shoes and extends from the shoulder before release',t=>{
  const cage=readCage(Uint8Array.from(gunzipSync(readFileSync('public/models/atelier.bin.gz'))).buffer)
  const w=new World(campus),scene=new Scene(),player=createAvatar(data),view=new ParticipantView(scene,player,true,cage)
  t.after(()=>{view.dispose();player.dispose();w.dispose()})
  enterWorld(w,'dorm');w.advance(30)
  w.run({type:'use'});w.run({type:'use'})
  const {item,host}=w.state.social!.intro!.handoff!
  const mesh=new Group(),bindings=new Map([[item,{mesh,e:w.defs.get(item)!}]])
  const {face,appearance,outfit}=w.defs.get(host)!.resident!
  assert(appearance)
  const sole:number[]=[]
  let first:SkinnedMesh|undefined
  let steps=0,overlap=0
  for(let frame=0;frame<154&&!w.actor.held;frame++){
    w.advance(3)
    const s=w.state,m=s.social!.people[host]
    mesh.position.fromArray(w.physics.p(item));mesh.quaternion.fromArray(w.physics.q(item))
    const offer=equipmentOffer(s,bindings)!
    view.update(w.actor.p,s.tick,3*DT,[{id:host,p:m.p,yaw:m.yaw,pitch:m.pitch,velocity:m.v,
      headYaw:m.headYaw,observing:false,camo:true,outfit,team:'none',face,appearance,offer,
      floor:p=>w.physics.support(p,.25,.31)?.y}])
    scene.updateMatrixWorld(true)
    const root=scene.getObjectByName('participant:'+host)!
    const shoes=root.getObjectByName('participant-skin') as SkinnedMesh
    const vertices=shoes.geometry.attributes.position
    if(!first){
      first=shoes
      assert(root.getObjectByName('atelier-face'))
      for(let i=0;i<vertices.count;i++)if(vertices.getY(i)<.14)sole.push(i)
      assert(sole.length)
    }
    assert.equal(shoes,first)
    if(offer.reach===1&&offer.front===1&&!w.actor.held)overlap++
    for(const side of ['L','R']){
      const arm=root.getObjectByName('arm'+side)!
      assert(arm.scale.y<1.03,'arm '+side+' stretched to '+arm.scale.y+' at '+s.tick)
    }
    if(Math.hypot(m.v[0],m.v[2])<.4)continue
    steps++
    // On a descent the swinging foot may be lower in world coordinates
    // than the planted one. Measure each against the ground beneath it.
    const lows=[new Vector3(0,Infinity,0),new Vector3(0,Infinity,0)],v=new Vector3()
    for(const index of sole){
      shoes.getVertexPosition(index,v).applyMatrix4(shoes.matrixWorld)
      const low=lows[vertices.getX(index)<0?0:1]
      if(v.y<low.y)low.copy(v)
    }
    const gap=Math.min(...lows.map(low=>low.y-w.physics.support(low.toArray(),.25,.31)!.y))
    assert(gap>-.005&&gap<.018,'shoe gap '+gap+' at '+s.tick)
  }
  assert(steps>24)
  assert.equal(overlap,Math.floor((handoffTicks-offerTicks)/3))
  assert.equal(w.actor.held,item)
})

test('community / a turned handoff keeps fitted sleeves in reach and both palms on the rigid case',()=>{
  const cage=readCage(Uint8Array.from(gunzipSync(readFileSync('public/models/atelier.bin.gz'))).buffer)
  const host=campus.actions.find(e=>e.id==='town.round')!.scrimmage!.host
  for(const {step,turn,pitch,cancel,...shape} of [
    {height:145,build:.84,bodyFrame:0,headSize:.88,step:1,pitch:-.49,turn:.39},
    {height:205,build:.84,bodyFrame:1,headSize:.88,step:1,pitch:-.49,turn:-.39},
    {height:145,build:1.14,bodyFrame:1,headSize:1.15,step:3,pitch:.49,turn:0},
    {height:205,build:1.14,bodyFrame:0,headSize:1.15,step:6,pitch:0,turn:0},
    {height:176,build:.9,bodyFrame:.5,headSize:1,step:2,pitch:-.24,turn:0,cancel:true}
  ]){
    const w=new World(campus),player=createAvatar(data),scene=new Scene(),view=new ParticipantView(scene,player,true,cage)
    try{
      enterWorld(w,'dorm');w.advance(30)
      w.run({type:'portrait',id:host,appearance:shape})
      w.run({type:'use'});w.run({type:'use'})
      const yaw=w.actor.yaw,{item}=w.state.social!.intro!.handoff!
      w.run({type:'look',pitch,yaw})
      const mesh=new Group(),bindings=new Map([[item,{mesh,e:w.defs.get(item)!}]])
      const {face,appearance,outfit}=w.defs.get(host)!.resident!
      const socket=new Vector3(),pad=new Vector3(),a=new Vector3(),b=new Vector3()
      let twoHands=false,presented=false,settled=false,declined=false
      for(let elapsed=0;elapsed<460;elapsed+=step){
        const h=w.state.social!.intro?.handoff
        if(h?.at!==undefined&&h.taken===undefined){
          const age=w.state.tick-h.at
          if(turn&&age>=14&&age<=30)w.run({type:'look',pitch,yaw:yaw+turn*(age-14)/16})
          if(cancel&&age>=offerTicks){w.run({type:'cancel'});declined=true}
        }
        w.advance(step)
        const s=w.state,m=s.social!.people[host]
        mesh.position.fromArray(w.physics.p(item));mesh.quaternion.fromArray(w.physics.q(item))
        const offer=equipmentOffer(s,bindings)
        if(!offer){settled=true;break}
        view.update(w.actor.p,s.tick,step*DT,[{id:host,p:m.p,yaw:m.yaw,pitch:m.pitch,velocity:m.v,
          headYaw:m.headYaw,observing:false,camo:true,outfit,team:'none',face,appearance,overlay:m.appearance,
          offer,floor:p=>w.physics.support(p,.25,.31)?.y}])
        scene.updateMatrixWorld(true)
        const skin=scene.getObjectByName('participant-skin') as SkinnedMesh
        const where=shape.height+' cm at '+s.tick
        assert.equal(skin.parent!.userData.stature,shape.height)
        for(const side of ['L','R']){
          const joint=(key:string)=>skin.skeleton.getBoneByName(key+side)!
          const arm=joint('arm'),elbow=joint('sleeve'),hand=joint('hand'),right=side==='R'
          // Check both the IK channels and the fitted matrices consumed
          // by the skin. A narrower shoulder changes the segment axes.
          assert(arm.scale.y<1.03,where+' '+side+' IK '+arm.scale.y)
          b.setFromMatrixPosition(elbow.matrix)
          assert(a.setFromMatrixPosition(arm.matrix).distanceTo(b)<1.03*anatomy.arm,where+' upper '+side)
          assert(a.setFromMatrixPosition(hand.matrix).distanceTo(b)<1.03*anatomy.sleeve,where+' forearm '+side)
          if((right?offer.front:offer.rear)===1){
            palmOffset(.019,right?1:-1,'support',pad).multiplyScalar(.9+.1*shape.bodyFrame)
            mesh.worldToLocal(hand.localToWorld(pad))
            socket.set(0,right?-.039:-.027,right?-.241:.20)
            assert(pad.distanceTo(socket)<.001,where+' slipped '+side)
          }
        }
        twoHands||=offer.rear===1&&offer.front===1
        presented||=offer.reach===1&&offer.front===1
        if(declined&&offer.rear===1&&offer.reach===0){settled=true;break}
      }
      assert(twoHands&&presented&&settled,'incomplete handoff at '+shape.height)
      if(cancel)assert(declined&&!w.actor.held)
      else assert.equal(w.actor.held,item)
    }finally{view.dispose();player.dispose();w.dispose()}
  }
})
