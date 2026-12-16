// SPDX-License-Identifier: MIT
// Local Y is up, a neutral stance faces +Z. Each joint pivots at its proximal end.
import * as T from 'three'
import {disposeScene} from '@engine'

export class Stickman {
  constructor({body,accent,skin}){
    const root=this.group=new T.Group()
    this.joints={}
    const materials=new Map()
    const joint=(name,parent,x,y,z=0)=>{
      const part=new T.Group()
      parent.add(part)
      part.position.set(x,y,z)
      this.joints[name]=part
      return part
    }
    const add=(parent,color,geometry,x,y,z)=>{
      if(!materials.has(color))materials.set(color,new T.MeshStandardMaterial({color,roughness:.72}))
      const m=new T.Mesh(geometry,materials.get(color))
      m.castShadow=true
      m.position.set(x,y,z)
      parent.add(m)
      return m
    }
    const oval=(parent,color,x,y,z,a,b,c)=>{
      const part=add(parent,color,new T.SphereGeometry(1,18,12),x,y,z)
      part.scale.set(a,b,c)
      return part
    }
    const limb=(j,color,r,len)=>add(j,color,new T.CapsuleGeometry(r,len-1.4*r,5,12),0,-len/2,0)
    const dark='#133438',sole='#fbfaf0'
    const hip=this.hip=joint('hip',root,0,.937)
    const spine=joint('spine',hip,0,.016)
    const chest=joint('chest',spine,0,.235)
    const neck=joint('neck',chest,0,.28)
    const head=joint('head',neck,0,.068)
    oval(hip,dark,0,-.015,0,.182,.127,.118)
    oval(spine,body,0,.154,0,.169,.247,.113)
    oval(chest,body,0,.103,0,.214,.205,.126)
    oval(chest,accent,0,.235,0,.157,.043,.105)
    oval(neck,skin,0,.033,0,.073,.089,.071)
    oval(head,skin,0,.124,.013,.143,.159,.143)
    oval(head,dark,0,.20,-.028,.154,.129,.154)
    oval(head,body,0,.255,-.012,.16,.099,.159)
    oval(head,accent,0,.228,.132,.147,.021,.126)
    for(const s of [-1,1]){
      const side=s===1?'L':'R'
      oval(head,dark,.054*s,.136,.148,.012,.019,.012)
      const shoulder=joint('sh'+side,chest,s*.213,.182)
      limb(shoulder,skin,.053,.307)
      limb(shoulder,body,.072,.15)
      const elbow=joint('el'+side,shoulder,0,-.305)
      limb(elbow,skin,.045,.278)
      oval(elbow,accent,0,-.224,0,.055,.039,.055)
      oval(elbow,skin,0,-.307,.012,.053,.069,.055)
      const leg=joint('hip'+side,hip,.093*s,0)
      limb(leg,skin,.074,.414)
      limb(leg,dark,.094,.25)
      const knee=joint('kn'+side,leg,0,-.415)
      limb(knee,skin,.061,.419)
      const foot=joint('ft'+side,knee,0,-.422)
      oval(foot,sole,0,.023,0,.063,.117,.061)
      oval(foot,dark,0,-.025,.057,.078,.072,.146)
      oval(foot,accent,0,-.073,.056,.08,.025,.15)
    }
  }
  apply(pose,dt,speed){
    const ratio=1-Math.exp(-speed*dt)
    for(const [id,node] of Object.entries(this.joints)){
      const v=pose[id]||[0,0,0]
      for(let i=0;i<3;i++){
        const axis='xyz'[i]
        node.rotation[axis]+=(T.MathUtils.degToRad(v[i])-node.rotation[axis])*ratio
      }
    }
    this.hip.position.y+=(.937+(pose.lift||0)-this.hip.position.y)*ratio
  }
  dispose(){disposeScene(this.group)}
}
