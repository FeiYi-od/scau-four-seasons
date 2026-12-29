// SPDX-License-Identifier: MIT
import * as T from 'three'
import type {Fact} from '../kernel/events'

// One short, depth-tested burst at the actual contact, independent of the
// camera. Reuse its triangles for successive punches, even during a combo.
export class StrikeImpact{
  private positions=new T.BufferAttribute(new Float32Array(6*3*3),3)
  private material=new T.MeshBasicMaterial({color:0xffe9bd,transparent:true,depthWrite:false,side:T.DoubleSide})
  mesh=new T.Mesh(new T.BufferGeometry().setAttribute('position',this.positions),this.material)
  private age=0
  private kick=false
  private size=0
  constructor(){
    this.mesh.visible=false
    this.mesh.frustumCulled=false
    this.mesh.raycast=()=>{}
    this.material.forceSinglePass=true
  }
  contact(e:Fact){
    const d=e.data
    if(e.subject!=='player'||(e.type!=='melee.hit'&&e.type!=='melee.blocked')||
      !Array.isArray(d?.at)||!Array.isArray(d.dir))return
    this.kick=d.kind==='kick'
    this.size=(this.kick?.30:.22)*(e.type==='melee.blocked'?.8:1)
    const {mesh}=this
    mesh.position.fromArray(d.at)
    mesh.rotation.y=Math.atan2(d.dir[0],d.dir[2])
    mesh.translateZ(-.045)
    this.age=0
    mesh.visible=true
    this.draw(0)
  }
  draw(dt:number){
    if(!this.mesh.visible)return
    this.age+=dt
    const t=this.age/(this.kick?.19:.145)
    if(t>=1){this.mesh.visible=false;return}
    this.material.opacity=.93*(1-t*t)
    const width=.014*(1-t),r=this.size*(.31+.69*t),z=-t*.085
    for(let i=0;i<6;i++){
      const a=i*Math.PI/3+.25,x=Math.cos(a),y=Math.sin(a)
      const end=r*(i%2?1.1:.91),start=end-this.size*.37*(1-t)
      this.positions.setXYZ(i*3,x*start-width*y,y*start+width*x,z)
      this.positions.setXYZ(i*3+1,x*start+width*y,y*start-width*x,z)
      this.positions.setXYZ(i*3+2,x*end,y*end,z-.017)
    }
    this.positions.needsUpdate=true
  }
}
