// SPDX-License-Identifier: MIT
import * as T from 'three'
import {delta,dist,look,mul,plane,vadd} from '../kernel/math'
import type {Vec} from '../content/schema'
import type {World} from '../kernel/world'
import type {SpacePlan} from '../systems/space'

export class Trail{
  private geometry=new T.BufferGeometry()
  private mat=new T.MeshBasicMaterial({vertexColors:true,toneMapped:false,opacity:.95,transparent:true,side:T.DoubleSide,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2})
  private arrows:T.InstancedMesh<T.BufferGeometry,T.MeshBasicMaterial>
  private marks:{p:Vec;yaw:number;tilt:number}[]=[]
  private last?:SpacePlan
  private riding:string|null=null
  private matrix=new T.Matrix4()
  private rotation=new T.Euler(0,0,0,'YXZ')
  private scale=new T.Vector3()
  dismount?:{p:Vec;distance:number}
  constructor(readonly w:World,scene:T.Scene){
    // Two contrasting bands remain legible on both pale tile and asphalt.
    // A single instanced mesh keeps the outline coplanar without a second pass.
    const shell=[-.32,0,.055,0,0,-.23,.32,0,.055,.32,0,.28,0,0,.045,-.32,0,.28]
    const core=[-.265,0,.08,0,0,-.155,.265,0,.08,.265,0,.18,0,0,-.022,-.265,0,.18]
    const index=[12,13,16,12,16,17,13,14,15,13,15,16]
    for(let i=0;i<6;i++){
      const j=(i+1)%6
      index.push(i,j,j+6,i,j+6,i+6)
    }
    const colors=Array.from({length:18},(_,i)=>new T.Color(i<12?0x085943:0xffe996).toArray()).flat()
    this.geometry.setAttribute('position',new T.Float32BufferAttribute([...shell,...core,...core],3))
    this.geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
    this.geometry.setIndex(index)
    this.arrows=new T.InstancedMesh(this.geometry,this.mat,70)
    this.arrows.frustumCulled=false
    this.arrows.count=0;scene.add(this.arrows)
  }
  update(path?:SpacePlan){
    const w=this.w,p=w.actor.p
    if(this.last!==path||this.riding!==w.actor.riding){
      this.last=path;this.riding=w.actor.riding
      this.marks=[]
      const parking=path?.parking?w.space.progress(path).parking:null
      this.dismount=path?.parking&&parking!==null?{p:path.parking,distance:parking}:undefined
      if(path?.reachable){
        let walked=0,next=1.45
        for(let i=1;i<path.points.length&&next<=32;i++){
          const a=path.points[i-1],b=path.points[i],d=dist(a,b)
          if(d<.001)continue
          const ray=mul(delta(b,a),1/d),yaw=look(a,b),tilt=Math.atan2(ray[1],Math.hypot(ray[0],ray[2]))
          while(next<=walked+d&&next<=32){
            const q=vadd(a,ray,next-walked)
            // Resolve only near the planned Y. Projecting to a global terrain
            // or deck would paint arrows on a different floor at the same XZ.
            const support=w.physics.support(q,.42,.46)
            if(support){
              q[1]=support.y+.046
              this.marks.push({p:q,yaw,tilt})
            }
            next+=this.riding?2.35:1.52
          }
          walked+=d
        }
      }
    }
    this.arrows.count=0
    for(const mark of this.marks){
      const d=plane(p,mark.p)
      if(d<.97||d>28)continue
      let s=.82+.10*Math.cos(d*1.5-w.state.tick*.06)
      if(d>19)s*=(28-d)/9
      this.rotation.set(mark.tilt,mark.yaw,0)
      this.matrix.makeRotationFromEuler(this.rotation).scale(this.scale.setScalar(s)).setPosition(...mark.p)
      this.arrows.setMatrixAt(this.arrows.count++,this.matrix)
    }
    this.arrows.instanceMatrix.needsUpdate=true
    this.arrows.visible=this.arrows.count>0
  }
}
