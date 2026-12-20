// SPDX-License-Identifier: MIT
import * as T from 'three'
import {clamp} from '../kernel/math'
import {HZ,type TravelState} from '../kernel/protocol'
import type {Parcel} from '../systems/delivery'
import {Tailor} from './avatar/geometry'
import {contact} from './props'

function box(){
  const m=new Tailor()
  const card=0xd1a373,tape=0x116551,paper=0xfff0cd
  m.block([0,.176,0],[.568,.344,.398],card,.005)
  m.block([0,.328,0],[.58,.05,.408],0xe3b783,.004)
  for(const side of [-1,1]){
    const x=side*.202
    m.block([x,.349,0],[.041,.013,.412],tape,.001)
    m.block([x,.177,side*.204],[.041,.356,.004],tape,.001)
    m.block([x,.177,-side*.204],[.041,.356,.004],tape,.001)
    m.block([0,.152,.201*side],[.242,.107,.006],paper,.001)
    for(const n of [-1,0,1]){
      m.block([.042,.15+.021*n,.205*side],[n===-1?.078:.102,.007,.003],tape,.001)
    }
    m.oval([-.064,.153,.206*side],[.031,.031,.0026],tape,14,7)
    m.cord([[-.082,.163,.21*side],[-.074,.14,.21*side],[-.063,.157,.21*side],[-.053,.14,.21*side],[-.044,.163,.21*side]],.0025,paper,5)
    m.block([side*.284,.143,0],[.005,.027,.4],tape,.001)
  }
  m.block([0,.355,0],[.585,.004,.042],0xa67b49,.001)
  m.block([.041,.359,-.064],[.178,.005,.117],paper,.001)
  for(let i=0;i<17;i++)m.block([-.017+.007*i,.362,-.052],[i%3?.003:.005,.002,.036],0x423d35,.0006)
  return m.build()
}

function chute(){
  const m=new Tailor()
  // Model the scalloped suspension line and fabric lobes, sharing their
  // panel positions so the shrouds always meet the edge of the fabric.
  m.loft([[.868,.581,.581],[.882,.608,.608],[.981,.594,.594],[1.13,.506,.506],
    [1.235,.325,.325],[1.273,.184,.184],[1.29,.048,.048]],(i,t)=>{
      const band=Math.floor((t/Math.PI*6+1e-5))%4
      return i===0?0xd8b888:band===0?0xff9340:band===2?0x229277:0xffefcc
    },72,1,(p,i,t)=>{
      const swell=Math.sin(t*6)**2*(1-i/8)
      p.x*=1+swell*.042;p.z*=1+swell*.042;p.y+=swell*.054
    })
  for(let n=0;n<12;n++){
    const s=Math.sin(n*Math.PI/6),c=-Math.cos(n*Math.PI/6)
    m.cord([[s*.315,0,c*.219],[s*.495,.592,c*.495],[s*.584,.872,c*.584]],.0043,0xd6dabe,5)
  }
  return m.build()
}

/** Lazily shared within one world. Positions and the landing instant are
 * derived from ticks, including halfway through a restored delivery. */
export class DeliveryView{
  readonly root=new T.Group()
  private material=new T.MeshStandardMaterial({roughness:.83,vertexColors:true,side:T.DoubleSide})
  private case=new T.Mesh(box(),this.material)
  private chute=new T.Mesh(chute(),this.material)
  private shade=contact()
  private live?:Parcel
  private opened=0
  constructor(){
    this.root.name='campus-delivery'
    this.case.castShadow=this.case.receiveShadow=true
    this.chute.castShadow=true
    this.case.name='parcel';this.chute.name='parachute'
    this.root.add(this.case,this.shade)
    this.case.add(this.chute)
  }
  frame(s:TravelState,dt:number){
    const box=s.parcel
    if(!box){
      if(!this.live||s.tick<this.live.arrival||this.opened>=.3){this.root.visible=false;this.live=undefined;return}
      this.opened+=dt
      const t=clamp(this.opened/.29)
      this.chute.visible=false
      this.case.position.y=.15*Math.sin(t*Math.PI)
      this.case.scale.setScalar(1-t*t)
      this.shade.material.opacity=.55*(1-t)
      return
    }
    this.opened=0;this.live=box;this.root.visible=true
    this.root.position.fromArray(box.p);this.root.rotation.y=box.yaw
    const u=clamp((s.tick-box.at)/(box.arrival-box.at)),age=(s.tick-box.arrival)/HZ
    const sway=Math.sin(u*5.8)*Math.sin(u*Math.PI)
    const dx=Math.min(.182,.048*box.height)*sway
    const y=age>0?Math.abs(Math.sin(age*19))*Math.exp(-age*11)*.069:box.height*(1-u)*(.89+.11*(1-u))
    this.case.scale.setScalar(1)
    this.case.position.set(dx,y+.004,0)
    this.case.rotation.set(0,-sway*.19,sway*.127)
    this.shade.position.set(dx,.018,0)
    this.shade.scale.set(1.05+y*.14,.79+y*.14,1)
    this.shade.material.opacity=.63/(1+y*1.6)
    this.chute.visible=box.height>2&&age<.49
    if(this.chute.visible){
      const open=1-clamp(age/.49)**1.56
      this.chute.scale.set(.12+.88*open,open,.12+.88*open)
      this.chute.position.set(0,.355,0)
    }
  }
}
