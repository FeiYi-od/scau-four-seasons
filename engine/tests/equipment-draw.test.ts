// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Group,Quaternion,Vector3} from 'three'
import kit from '../content/packs/campus.kit.json'
import type {Entity} from '../src/content/schema'
import {History} from '../src/kernel/events'
import {DT,type TravelState} from '../src/kernel/protocol'
import {palmSockets} from '../src/systems/palmSockets'
import {carryPose} from '../src/systems/toolPose'
import {createAvatar,type AvatarFrame} from '../src/view/avatar'
import {palmOffset} from '../src/view/avatar/palms'
import {EquipmentDraw} from '../src/view/equipmentDraw'

const data=Uint8Array.from(gunzipSync(readFileSync('public/models/player.bin.gz'))).buffer
const idle:AvatarFrame={action:'free',dt:DT,time:0,speed:0,strafe:0,grounded:true,vertical:0,pitch:0,
  charge:0,release:0,steer:0,carry:null,held:null,ride:null}
const serve=(events:History,id:string,tick:number)=>{
  events.emit({type:'item.served',tick,origin:'system',subject:id,target:'player'})
  events.flush()
}

test('equipment / a supply rises on its real hand, mirrors the grip and reaches the physical sight before use',()=>{
  for(const [id,side,first] of [['kit.wave',1,false],['kit.wave',1,true],['kit.toy',-1,true],['kit.camera',1,false]] as const){
    const player=createAvatar(data)
    try{
      const e=kit.entities.find(v=>v.id===id) as Entity
      if(e.body?.shape!=='box')throw Error(id)
      const kind=id==='kit.camera'?'camera':'blaster',which=side===1?'right':'left'
      const {size,mass}=e.body,sockets=palmSockets(kind,size,e.grip?.sockets),grip=sockets.right
      const events=new History(),draw=new EquipmentDraw(),mesh=new Group(),bindings=new Map([[id,{mesh,e}]])
      const s={tick:0,actor:{}} as TravelState
      const {root,rig}=player,hand=side>0?rig.handR:rig.handL
      root.rotation.y=-2.12;root.position.set(822,-10,-287)
      player.firstPerson(first)
      for(let i=0;i<30;i++)player.update({...idle,time:i*DT})
      draw.begin(s,events)
      serve(events,id,30)
      const d=s.actor.device={id,kind,side:which,lift:0,raised:false}
      for(let i=0;i<=33;i++){
        s.tick=i+30
        d.lift=first?Math.min(i/16,1):0
        const acquisition=draw.begin(s,events)
        const pose=carryPose(e,which,false,.08,10,d.lift,0)
        mesh.position.fromArray(pose.p).applyQuaternion(root.quaternion).add(root.position)
        mesh.quaternion.multiplyQuaternions(root.quaternion,new Quaternion(...pose.q))
        const p=mesh.position.clone(),q=mesh.quaternion.clone()
        player.update({...idle,action:'carry',time:s.tick*DT,acquisition,carry:pose.p,
          held:{id,round:false,mass,halfWidth:size[0]/2,halfDepth:size[2]/2,halfHeight:size[1]/2},
          tool:{...pose,...sockets,kind,primarySide:which,progress:d.lift}})
        draw.follow(acquisition,s,bindings,root,rig)
        const point=palmOffset(grip.radius??.019,side,grip.shape,new Vector3()).applyQuaternion(hand.quaternion)
          .add(hand.position).applyQuaternion(root.quaternion).add(root.position)
        const local=new Vector3(...grip.p);local.x*=side
        const gap=point.distanceTo(local.applyQuaternion(mesh.quaternion).add(mesh.position))
        assert(gap<.003,id+' did not track the hand at '+i+': '+gap)
        if(i===0)assert(mesh.position.y<p.y-.22,'first frame is already at chest height')
        if(i>=26||d.lift>.87){
          assert(!acquisition)
          assert(mesh.position.equals(p)&&mesh.quaternion.equals(q))
        }
      }
    }finally{player.dispose()}
  }
})

test('equipment / no hip draw on a real pickup, person-to-person pass, use, release, or restore',()=>{
  const id='kit.wave',draw=new EquipmentDraw(),events=new History()
  const s={tick:45,actor:{}} as TravelState
  const device={id,kind:'blaster' as const,lift:0,raised:false}
  const frame=()=>draw.begin(s,events)
  const release=()=>{delete s.actor.device;assert(!frame())}
  const equip=()=>{serve(events,id,s.tick);s.actor.device=device}
  assert(!frame())
  s.actor.device=device;assert(!frame())
  release();equip();assert(!draw.begin(s,events,id))
  release();equip();assert(frame());s.tick+=.61
  const paused=frame()
  assert(paused?.reach&&paused.reach>0)
  assert.deepEqual(frame(),paused)
  events.restore(events.seq);assert(!frame())
  release();equip();assert(frame())
  s.devices={[id]:{uses:1,last:Math.ceil(s.tick)}}
  assert(!frame())
  s.tick+=2;release();equip();assert(frame());release()
})
