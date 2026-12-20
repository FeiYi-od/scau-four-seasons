// SPDX-License-Identifier: MIT
import * as T from 'three'
import {clamp} from '../kernel/math'
import {HZ,type TravelState} from '../kernel/protocol'
import type {Parcel} from '../systems/delivery'
import {contact} from './props'
import {makeCarton,silkCanopy} from './art/parcel'

const ease=(t:number)=>t*t*(3-2*t)

/** The case, its fold lines, and suspension points move together. Use ticks
 * (also restored) for the entire descent and collapse. The unboxing finish
 * is visual only: a collection never delays a tool or spawns a second copy. */
export class DeliveryView{
  readonly root=new T.Group()
  private parcel=makeCarton()
  private nylon=new T.MeshStandardMaterial({roughness:.76,vertexColors:true,side:T.DoubleSide})
  private chute=new T.Mesh(silkCanopy(),this.nylon)
  private shade=contact()
  private live?:Parcel
  private opened=0
  constructor(){
    this.root.name='campus-delivery'
    this.chute.name='parachute'
    this.chute.castShadow=this.chute.receiveShadow=true
    this.chute.position.y=.351
    this.root.add(this.parcel.casework,this.shade)
    this.parcel.casework.add(this.chute)
    for(const m of [this.nylon,this.parcel.stock]){
      m.transparent=true
      m.forceSinglePass=true
    }
  }
  frame(s:TravelState,dt:number){
    const box=s.parcel??this.live
    if(!box||!s.parcel&&(s.tick<box.arrival||this.opened>=.56||s.actor.held!==box.id)){
      this.root.visible=false;this.live=undefined;return
    }
    this.opened=s.parcel?0:this.opened+dt
    this.live=box;this.root.visible=true
    this.root.position.fromArray(box.p);this.root.rotation.y=box.yaw
    const {casework,lids,stock}=this.parcel
    const u=clamp((s.tick-box.at)/(box.arrival-box.at)),age=(s.tick-box.arrival)/HZ
    const sway=Math.sin(u*5.8)*Math.sin(u*Math.PI)
    // Slight wind at altitude, a flare and a single, damped tap on landing.
    const dx=Math.min(.148,.041*box.height)*sway
    const y=age>0?Math.max(0,Math.sin(Math.min(Math.PI,age*16)))*.021:box.height*(1-u)*(.74+.26*(1-u))
    const open=ease(clamp(this.opened/.34)),fade=ease(clamp((this.opened-.205)/.344))
    lids[0].rotation.x=-open*2.01;lids[1].rotation.x=open*1.94
    casework.position.set(dx,y+.004,0)
    casework.rotation.set(.039*sway,-sway*.11,sway*.076)
    stock.opacity=1-fade
    this.shade.position.set(dx,.018,0)
    this.shade.scale.set(1.08+y*.14,.82+y*.14,1)
    this.shade.material.opacity=.63*(1-fade)/(1+y*1.6)
    this.chute.visible=box.height>2&&this.opened<.187
    if(this.chute.visible){
      this.nylon.opacity=1-ease(clamp(this.opened/.18))
      this.chute.rotation.z=-sway*.168
      const spill=ease(clamp((age+.015)/.48)),settle=ease(clamp((age-.32)/.39))
      this.chute.morphTargetInfluences![0]=spill*(1-settle)
      this.chute.morphTargetInfluences![1]=settle
    }
  }
}
