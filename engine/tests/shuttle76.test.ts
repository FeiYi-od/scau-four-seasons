// SPDX-License-Identifier: MIT
import {preGarage} from './fixtures/preGarage'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {DoubleSide,Mesh,MeshStandardMaterial,Quaternion,Raycaster,Vector3 as V} from 'three'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
import {mountCoach} from '../src/view/vehicle/coach'
import {ShuttleRadio} from '../src/view/vehicle/shuttleRadio'
import {HZ} from '../src/kernel/protocol'
import {passengerKit} from '../src/view/vehicle/passengerKit'
import {createAvatar} from '../src/view/avatar'
import type {Vec} from '../src/content/schema'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {World} from '../src/kernel/world'
import {ready} from '../src/kernel/physics'
import {replay} from '../src/kernel/replay'
import {dist,look,plane,vadd,wave} from '../src/kernel/math'
import type {Cmd} from '../src/kernel/protocol'
import {rotateBy} from '../src/systems/handPose'
import {vehicleDirectory} from '../src/systems/vehicleDirectory'
import {handwheel,rackLock} from '../src/systems/steering'
import {transferSample} from '../src/systems/transfer'

await ready()
const campus=compile(loadSources('campus'),'campus'),id='fleet.zijing'
const unit=campus.entities.find(e=>e.id===id)!,spec=unit.ride!,slots=unit.seat!.slots
const send=(w:World,cmd:Cmd)=>{
  const events=w.run(cmd)
  assert(!events.some(f=>f.type==='command.rejected'),JSON.stringify([cmd,events]))
}
function start(){
  const w=new World(campus,true)
  send(w,{type:'travel',id:'shuttle.taishan9'});w.advance(24)
  return w
}

test('shuttle / GLBs retain all rigid pivots and authored seat numbers',()=>{
  function glb(key:string){
    const bytes=gunzipSync(readFileSync('public/models/'+key+'.glb.gz'))
    assert.equal(bytes.subarray(0,4).toString(),'glTF')
    const json=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)).toString())
    assert.equal(json.asset.copyright,'FeiYi-od')
    assert.equal(json.asset.extras.license,'GPL-3.0-only')
    const parts=new Map<string,number[]>()
    let triangles=0
    for(const n of json.nodes){
      assert(!parts.has(n.name))
      parts.set(n.name,n.translation)
      const p=json.meshes[n.mesh].primitives[0]
      assert.deepEqual(Object.keys(p.attributes),['POSITION','NORMAL','COLOR_0','_WS_PBR'])
      const wheel=['wheelFL','wheelFR','wheelRL','wheelRR'].indexOf(n.name)
      if(wheel>=0){
        const {min,max}=json.accessors[p.attributes.POSITION]
        const {width,outset}=spec.cabin!.tyres![wheel]
        assert(Math.abs(max[0]-min[0]-width)<.00001)
        assert(Math.abs((max[0]+min[0])*.5-outset*(wheel%2?1:-1))<.00001)
      }
      triangles+=json.accessors[p.indices].count/3
    }
    return {parts,triangles}
  }
  const near=glb('s76zijing-near'),far=glb('s76zijing')
  assert.deepEqual(near.parts,far.parts)
  assert.equal(near.triangles,456543)
  assert(far.triangles<near.triangles/6)
  assert.equal(glb('s76taishan').triangles,45408)
  assert.equal(slots.length,16)
  assert.equal(slots[0].at[0],.38)
  for(const key of ['RadioHandset','RadioCable','RadioPTT','RadioTX','RadioRX'])assert.ok(near.parts.has(key))
  for(const s of slots){
    const k='Belt'+s.id.slice(1),a=near.parts.get(k+'Open')!
    assert.deepEqual(a,near.parts.get(k+'Closed'))
    assert.ok(dist(a as Vec,vadd(s.at,spec.offset))<.00001)
  }
  assert.deepEqual(near.parts.get('steering'),spec.steeringPivot)
  for(const key of ['FL','FR','RL','RR']){
    const axle=key[0]==='F'?spec.frontHub!:spec.rearHub!
    assert.deepEqual(near.parts.get('wheel'+key),[(key[1]==='L'?-1:1)*spec.cabin!.track/2,axle[1],axle[2]])
  }
  assert(Math.abs(rackLock(spec)-26*Math.PI/180)<1e-6)
  const radius=dist(spec.grip,spec.steeringPivot!)
  assert(Math.abs(radius-.187)<1e-6)
  assert(Math.abs(handwheel(spec,rackLock(spec))*radius-.080712)<1e-6)
})

test('shuttle / one belt per actual seat and independent microphone mechanisms at both distances',async()=>{
  const w=start()
  try{
    for(const key of ['s76zijing','s76zijing-near']){
      const bytes=Uint8Array.from(gunzipSync(readFileSync('public/models/'+key+'.glb.gz'))).buffer
      const {scene}=await new GLTFLoader().parseAsync(bytes,'')
      const nodes=new Map<string,Mesh>()
      scene.traverse(o=>{if(o instanceof Mesh)nodes.set(o.userData.ws_part,o)})
      const kit=passengerKit(nodes)!
      kit.update({...w.actor,riding:id},id)
      assert.ok(nodes.get('Belt00Closed')!.visible&&!nodes.get('Belt00Open')!.visible)
      for(const slot of slots){
        const s={slot:id+'.'+slot.id,host:id,yaw:slot.yaw??0,height:slot.height,depth:slot.depth}
        kit.update({...w.actor,seated:s},id)
        const closed=[...nodes].filter(([k,m])=>m.visible&&k.endsWith('Closed'))
        assert.deepEqual(closed.map(([k])=>k),['Belt'+slot.id.slice(1)+'Closed'])
      }
      kit.update(w.actor,id)
      const mic=nodes.get('RadioHandset')!,base=mic.position.clone()
      kit.radio!(1,true,true)
      assert.ok(mic.position.y>1.39&&nodes.get('RadioTX')!.visible&&!nodes.get('RadioRX')!.visible)
      kit.radio!(.7,false,true)
      assert.ok(!nodes.get('RadioTX')!.visible&&nodes.get('RadioRX')!.visible)
      kit.radio!(0)
      assert.ok(base.distanceTo(mic.position)<1e-7&&!nodes.get('RadioRX')!.visible)
    }
  }finally{w.dispose()}
})
test('shuttle / local PTT overrides arrival RX, releases without drift on both meshes',async()=>{
  const w=start(),radio=new ShuttleRadio(),eye=new V(100,100,100)
  try{
    const actor={...w.actor,riding:id},state={...w.state,actor}
    const service=state.vehicles[id].service!
    service.phase='boarding';service.initial=false;service.since=state.tick
    radio.press('key',w.actor,unit)
    radio.press('touch',actor,{...unit,view:{...unit.view!,asset:'s76taishan'}})
    assert(!radio.transmitting(id))
    for(const key of ['s76zijing','s76zijing-near']){
      const bytes=Uint8Array.from(gunzipSync(readFileSync('public/models/'+key+'.glb.gz'))).buffer
      const {scene}=await new GLTFLoader().parseAsync(bytes,'')
      const nodes=new Map<string,Mesh>()
      scene.traverse(o=>{if(o instanceof Mesh)nodes.set(o.userData.ws_part,o)})
      const ptt=nodes.get('RadioPTT')!,rest=ptt.position.clone()
      const tx=nodes.get('RadioTX')!,rx=nodes.get('RadioRX')!,material=tx.material
      const draw=mountCoach(scene,id,spec,radio)
      assert.notEqual(tx.material,material)
      assert(tx.material instanceof MeshStandardMaterial&&rx.material instanceof MeshStandardMaterial)
      assert.equal(tx.material.emissive.getHex(),0xff2818)
      assert.equal(rx.material.emissive.getHex(),0x15ed67)
      draw(state,eye)
      assert(rx.visible&&!tx.visible)
      radio.press('key',actor,unit)
      radio.press('touch',actor,unit)
      draw(state,eye)
      assert(tx.visible&&!rx.visible)
      assert(ptt.position.distanceTo(rest.clone().add(new V(.0024,0,.0018)))<1e-7)
      radio.release('key')
      draw(state,eye)
      assert(tx.visible&&!rx.visible)
      radio.release('touch')
      draw(state,eye)
      assert(rx.visible&&!tx.visible&&ptt.position.distanceTo(rest)<1e-7)
      radio.press('key',actor,unit)
      draw(state,eye)
      radio.check(w.actor)
      draw({...state,tick:service.since+HZ},eye)
      assert(!rx.visible&&!tx.visible&&ptt.position.distanceTo(rest)<1e-7)
      draw.dispose()
    }
  }finally{w.dispose()}
})

test('shuttle / enter every physical row, face correct direction, save and return along that step',()=>{
  const w=start()
  try{
    const pose=w.physics.pose(id)
    const rows=vehicleDirectory(w)({kind:'bus',text:'紫荆'}).items.find(e=>e.id===id)?.passengers
    assert.equal(rows?.length,16)
    const waiting=w.save()
    for(const [i,s] of slots.entries()){
      // Every row gets the same stop and dwell window.
      w.load(waiting)
      const key=id+'.'+s.id,seat=w.seats.resolve(key)!
      assert.equal(s.source,'Seat.'+String(i+1).padStart(2,'0'))
      assert.deepEqual(rows![i].sit,{type:'sit',id:key})
      assert.equal(rows![i].rearFacing,i>=13)
      assert(seat.entry)
      // Walk from the station along the boarding side, through each
      // distinct doorway in turn. No relocation or collision overrides.
      for(let step=0;step<32;step++){
        const d=plane(w.actor.p,seat.entry)
        if(d<.14)break
        send(w,{type:'look',yaw:look(w.actor.p,seat.entry),pitch:-.2})
        send(w,{type:'move',forward:Math.min(.83,d*1.37),right:0})
        w.advance(5)
      }
      send(w,{type:'move',forward:0,right:0})
      send(w,{type:'look',yaw:look(w.actor.p,seat.p),pitch:-.2})
      w.advance(15)
      assert(plane(w.actor.p,seat.entry)<.18,key+' unreachable entry')
      send(w,{type:'sit',id:key})
      const t=w.actor.transition!
      assert(t.passenger)
      for(let k=0;k<t.duration;k++){
        const from=transferSample({...t,index:k}),to=transferSample({...t,index:k+1})
        assert(dist(from.p,to.p)<.055,key+' jumped')
        assert(Math.abs(wave(from.body-to.body))<.17,key+' spun')
      }
      w.advance(37);w.load(w.save());w.advance(t.duration)
      assert.equal(w.actor.seated?.slot,key)
      assert.equal(w.actor.riding,null)
      assert(Math.abs(wave(w.actor.yaw-w.state.vehicles[id].yaw-(i>=13?Math.PI:0)))<.01)
      assert(dist(vadd(w.actor.p,[0,s.height,0]),vadd(pose.p,rotateBy(s.at,pose.q)))<.002)
      w.load(w.save())
      send(w,{type:'stand'})
      const landing=w.actor.transition!.walk
      w.advance(64);w.load(w.save());w.advance(115)
      assert.equal(w.actor.seated,null)
      assert(!w.actor.transition)
      assert(plane(w.actor.p,landing)<.02&&plane(landing,seat.entry)<.7)
    }
  }finally{w.dispose()}
})

test('shuttle / the old last row lands in the same seat even in mid-transfer',()=>{
  const w=start(),copy=new World(campus,true)
  try{
    const slot=id+'.s16',prior=id+'.s17',seat=w.seats.resolve(slot)!
    send(w,{type:'visit',p:seat.entry!,yaw:look(seat.entry!,seat.p)})
    w.advance(16)
    send(w,{type:'sit',id:slot});w.advance(35)
    const old=preGarage(w,'d76658b9f54df6a69cdbe8a4f6a4607d6b15b862c181f32c00d9dcfdb6e87630')
    delete old.objects['liuyi.ball']
    old.state.actor.transition!.id=prior
    assert.equal(copy.resume(old),'upgrade')
    assert.equal(copy.actor.transition?.id,slot)
    assert.equal(old.state.actor.transition!.id,prior)
    copy.advance(167)
    assert.equal(copy.actor.seated?.slot,slot)
    assert(copy.physics.pose('liuyi.ball'))
    const result=copy.save(),bad=structuredClone(old)
    bad.state.actor.transition!.dock[0]+=2
    assert.throws(()=>copy.resume(bad),/invalid-seat/)
    assert.deepEqual(copy.save(),result)
  }finally{w.dispose();copy.dispose()}
})

test('shuttle / E drives, passenger selection uses the near side, cancellable and validated in snapshots',()=>{
  const w=start()
  try{
    assert.equal(w.focus()?.id,id)
    const before=w.save(),seat=w.seatChoice()!.seat
    assert.equal(seat.slot,id+'.s01')
    assert.equal(w.chooseSeat(w.focus(),seat),false)
    assert(!w.seatChoice(id+'.s17'))
    assert.deepEqual(w.save(),before)
    send(w,{type:'sit',id:seat.slot})
    w.advance(117)
    const bad=w.save()
    bad.state.actor.transition!.via[0]+=1
    assert.throws(()=>w.load(bad),/invalid-transfer/)
    send(w,{type:'cancel'});w.advance(130)
    assert(!w.actor.transition&&!w.actor.seated)
    assert(plane(w.actor.p,before.state.actor.p)<.03)
    send(w,{type:'use'});w.advance(290)
    assert.equal(w.actor.riding,id)
    send(w,{type:'move',forward:1,right:0});w.advance(160)
    assert(w.state.vehicles[id].odometer>2)
    assert(dist(w.seats.resolve(seat.slot)!.p,seat.p)>2)
    send(w,{type:'use'});w.advance(160)
    assert(!w.actor.riding)
    assert.deepEqual(replay(w.def,w.recording).snapshot,w.save())
  }finally{w.dispose()}
})

test('shuttle / front row passenger turns below the real sloped windscreen',async()=>{
  const bytes=(file:string)=>Uint8Array.from(gunzipSync(readFileSync('public/models/'+file+'.gz'))).buffer
  const {scene}=await new GLTFLoader().parseAsync(bytes('s76zijing-near.glb'),'')
  scene.updateMatrixWorld(true)
  const glass=scene.getObjectByName('glassFront') as Mesh
  assert(glass&&!Array.isArray(glass.material))
  glass.material.side=DoubleSide
  const ray=new Raycaster(),forward=new V(0,0,-1)
  const w=start()
  try{
    const base=w.save()
    for(const slot of slots.filter(s=>s.at[2]<-1)){
      w.load(base)
      send(w,{type:'sit',id:id+'.'+slot.id})
      const t=w.actor.transition!,pose=w.physics.pose(id)
      const inverse=new Quaternion(...pose.q).invert(),origin=new V(...pose.p)
      const avatar=createAvatar(bytes('player.bin'))
      let checked=0
      try{
        for(let index=0;index<=t.duration;index++){
          const sample=transferSample({...t,index}),yaw=sample.body,stage=sample.stage
          avatar.root.position.set(...sample.p);avatar.root.rotation.y=yaw
          const inv=avatar.root.quaternion.clone().invert()
          const local=(p:Vec)=>new V(...p).sub(avatar.root.position).applyQuaternion(inv).toArray()
          avatar.update({action:stage?'sit':'free',dt:1/90,time:index/90,speed:0,strafe:0,charge:0,release:0,still:1,
            side:t.side,yaw,grounded:true,vertical:0,steer:0,pitch:sample.pitch,carry:null,held:null,contact:sample.dock,
            transfer:stage?{via:local(t.via),dock:local(t.dock),stage,gear:0}:undefined,ride:null,
            sitting:stage?{height:slot.height,depth:slot.depth,yaw:wave(sample.yaw-t.yaw),passengerTurn:wave(t.yaw-yaw)}:undefined})
          if(!stage||index%4)continue
          avatar.root.updateMatrixWorld(true)
          for(const p of [new V(0,.21,-.044),new V(0,.12,-.133),new V(.078,.128,-.075)]){
            avatar.rig.head.localToWorld(p).sub(origin).applyQuaternion(inverse).add(new V(...spec.offset))
            if(Math.abs(p.x)>.69)continue
            assert(p.y<1.955)
            ray.set(new V(p.x,p.y,0),forward)
            const hit=ray.intersectObject(glass)[0]
            if(!hit)continue
            checked++
            assert(p.z>hit.point.z+.045,'glass contact '+slot.id+' at '+index)
          }
        }
        assert(checked>35)
      }finally{avatar.dispose()}
    }
  }finally{w.dispose()}
})
