// SPDX-License-Identifier: MIT
import {Matrix4,Quaternion,Vector3,type Object3D} from 'three'
import type {Entity} from '../content/schema'
import type {History} from '../kernel/events'
import {clamp} from '../kernel/math'
import {HZ,type TravelState} from '../kernel/protocol'
import {palmSockets} from '../systems/palmSockets'
import type {BodyRig} from './avatar/identity'
import {palmOffset} from './avatar/palms'

export type Equipment={e:Entity;mesh:Object3D}
export type Acquisition={from:'hip'|'person';reach:number}
const ease=(n:number)=>{const t=clamp(n);return t*t*(3-2*t)}

/** Supply moves a body directly to carry. Follow the real animated palm
 * for the short draw from the hip. A pickup, hand pass, release, restore
 * or actual activation must keep its own measured world transform. */
export class EquipmentDraw{
  private epoch=-1
  private cursor=0
  private held?:string
  private served?:number
  private x=new Vector3()
  private y=new Vector3()
  private z=new Vector3()
  private basis=new Matrix4()
  private turn=new Quaternion()

  begin(s:TravelState,events:History,offered?:string):Acquisition|undefined{
    const a=s.actor,d=a.device,id=d?.id
    if(this.epoch!==events.epoch)this.served=undefined
    else if(id!==this.held){
      this.served=id&&id!==offered?
        events.since(this.cursor,{type:'item.served',subject:id,target:'player'}).events.at(-1)?.tick:undefined
    }
    this.epoch=events.epoch;this.cursor=events.seq;this.held=id
    if(this.served===undefined)return
    if(d&&!a.reach&&!d.pass&&!d.feed&&d.id!==offered&&(s.devices?.[d.id]?.last??-1)<this.served){
      const progress=Math.max((s.tick-this.served)/(.286*HZ),d.lift/.87)
      if(progress<1)return {from:'hip',reach:ease(progress)}
    }
    this.served=undefined
  }

  follow(take:Acquisition|undefined,s:TravelState,bindings:ReadonlyMap<string,Equipment>,root:Object3D,rig:BodyRig){
    const d=s.actor.device
    if(!d||take?.from!=='hip')return
    const side=d.side==='left'?-1:1
    this.attach(bindings.get(d.id),side,take.reach,root,rig)
    if(d.offhand)this.attach(bindings.get(d.offhand.id),-side,take.reach,root,rig)
  }

  private attach(binding:Equipment|undefined,side:number,t:number,root:Object3D,rig:BodyRig){
    if(!binding?.mesh.visible)return
    const {e,mesh}=binding,kind=e.grip?.tool
    if(e.body?.shape!=='box'||!kind)return
    const socket=palmSockets(kind,e.body.size,e.grip?.sockets).right
    const hand=side<0?rig.handL:rig.handR
    // Undo ToolPalm's socket orientation. The barrel now lifts with the
    // rotating wrist rather than drifting across the abdomen on its own.
    const x=this.x.fromArray(socket.back),y=this.y.fromArray(socket.fingers)
    if(side<0){x.x*=-1;y.x*=-1}
    y.normalize().negate();x.multiplyScalar(side).projectOnPlane(y).normalize()
    const z=this.z.crossVectors(x,y)
    const q=this.turn.setFromRotationMatrix(this.basis.makeBasis(x,y,z)).invert()
      .premultiply(hand.quaternion).premultiply(root.quaternion)
    const palm=palmOffset(socket.radius??.019,side,socket.shape,y)
      .applyQuaternion(hand.quaternion).add(hand.position).applyQuaternion(root.quaternion).add(root.position)
    // Even when an extreme pitch makes the wrist turn more slowly, finish
    // the turn about the palm itself, not about the centre of the housing.
    q.slerp(mesh.quaternion,ease((t-.8)/.2))
    x.fromArray(socket.p);x.x*=side
    mesh.position.copy(palm).sub(x.applyQuaternion(q))
    mesh.quaternion.copy(q)
  }
}
