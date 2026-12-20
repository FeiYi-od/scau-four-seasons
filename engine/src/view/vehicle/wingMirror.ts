// SPDX-License-Identifier: MIT
import * as T from 'three'
import {HZ} from '../../kernel/protocol'
import {registerOverlay} from '../modelSource'
import {planarReflection} from '../reflection'

type Glass={
  node:T.Object3D
  center:T.Vector3
  rotation:T.Quaternion
  width:number
  height:number
  radius:number
}

const direction=new T.Vector3(),across=new T.Vector3(),up=new T.Vector3(),delta=new T.Vector3()

/** The camera sits behind the physical glass. A convex mirror moves its
 * virtual entrance pupil towards the surface, widening the field without
 * altering the central reflected ray. Project the four aperture corners
 * exactly, so looking sideways never slides the view across the glass. */
export function wingView(eye:T.PerspectiveCamera,camera:T.PerspectiveCamera,plane:T.Matrix4,radius:number){
  const center=camera.position.setFromMatrixPosition(plane)
  direction.setFromMatrixColumn(plane,2).normalize()
  across.setFromMatrixColumn(plane,0)
  up.setFromMatrixColumn(plane,1)
  const w=across.length(),h=up.length()
  delta.setFromMatrixPosition(eye.matrixWorld).sub(center)
  const distance=delta.dot(direction)
  if(!(distance>.02&&distance<3&&w>0&&h>0&&radius>0))return false
  // Paraxial approximation to a convex spherical section. With an
  // infinite radius this is the usual off-axis flat mirror.
  delta.multiplyScalar(1/(1+2*delta.length()/radius))
  const near=delta.dot(direction),x=across.dot(delta)/w,y=up.dot(delta)/h
  camera.position.add(delta).addScaledVector(direction,-2*near)
  camera.up.copy(up).normalize()
  camera.lookAt(direction.add(camera.position))
  camera.near=near
  camera.far=eye.far
  camera.layers.mask=eye.layers.mask
  camera.updateMatrixWorld()
  camera.projectionMatrix.makePerspective(x-w,x+w,h-y,-h-y,near,camera.far)
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
  return true
}

const valid=(p:unknown,n:number):p is number[]=>Array.isArray(p)&&p.length===n&&p.every(Number.isFinite)

function surfaces(host:T.Object3D){
  const rows:Glass[]=[]
  host.traverse(node=>{
    const meta=node.userData.ws_mirror
    if(!meta||meta.schema!==1||!valid(meta.center,3)||!valid(meta.normal,3)||!valid(meta.size,2)||
      !meta.size.every((d:number)=>d>0&&d<1)||!Number.isFinite(meta.radius)||meta.radius<.3)return
    const n=new T.Vector3().fromArray(meta.normal),r=new T.Vector3(n.z,0,-n.x)
    if(Math.abs(n.lengthSq()-1)>.001||r.lengthSq()<.1)return
    n.normalize();r.normalize()
    const matrix=new T.Matrix4().makeBasis(r,new T.Vector3().crossVectors(n,r),n)
    rows.push({node,center:new T.Vector3().fromArray(meta.center),radius:meta.radius,
      rotation:new T.Quaternion().setFromRotationMatrix(matrix),width:meta.size[0],height:meta.size[1]})
  })
  return rows
}

const vertexShader=`
varying vec2 glassUv;
void main(){
  // A reflected view faces the opposite way to the glass normal's basis.
  glassUv=vec2(1.-uv.x,uv.y);
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}`
const fragmentShader=`
varying vec2 glassUv;
uniform sampler2D reflectionMap;
uniform float reflectionEnabled;
void main(){
  if(reflectionEnabled<.5)discard;
  vec3 light=texture2D(reflectionMap,glassUv).rgb;
  gl_FragColor=vec4(light*vec3(.83,.88,.91),1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`

/** One active side, one small target and no persistent observer. Mirror
 * work is scheduled by the same pass arbiter as glass, water and floors. */
export class WingMirror{
  private host?:T.Object3D
  private glass:Glass[]=[]
  private selected?:Glass
  private previous?:Glass
  private position=new T.Vector3()
  private sample=new T.Vector3()
  private basis=new T.Vector3()
  private tick=0
  private last=-Infinity
  private pass=planarReflection({
    height:0,maxSize:224,aspect:2.24,
    include:o=>o.userData.reflect!==false,
    reuse:()=>{
      if(this.previous!==this.selected||this.tick<this.last)return false
      const matrix=this.lens.matrixWorld
      const d=this.position.setFromMatrixPosition(matrix).distanceToSquared(this.sample)
      const turn=this.position.setFromMatrixColumn(matrix,2).normalize().dot(this.basis)
      if(d>1.44||turn<.99)return false
      return this.tick-this.last<(d<.0001&&turn>.99999?HZ/5:HZ/20)
    },
    project:(eye,camera)=>{
      if(!this.selected||!wingView(eye,camera,this.lens.matrixWorld,this.selected.radius))return false
      this.sample.setFromMatrixPosition(this.lens.matrixWorld)
      this.basis.setFromMatrixColumn(this.lens.matrixWorld,2).normalize()
      this.previous=this.selected
      this.last=this.tick
      return true
    }
  })
  private lens=new T.Mesh(new T.CircleGeometry(1,36),new T.ShaderMaterial({
    uniforms:this.pass.uniforms,vertexShader,fragmentShader,transparent:true
  }))
  constructor(){
    // Reserve the primary bounce for screen-sized mirrors (water, glass
    // and the court). Do not alternately blank a lake and a small wing.
    this.lens.renderOrder=8
    this.lens.material.name='Convex glass'
    registerOverlay(this.lens,()=>this.selected?.node)
    this.pass.bind(this.lens)
  }
  update(host:T.Object3D,camera:T.PerspectiveCamera,tick:number){
    this.tick=tick
    if(this.host!==host){
      this.host=host
      this.glass=surfaces(host)
    }
    let nearest=Infinity,choice:Glass|undefined
    for(const g of this.glass){
      if(!g.node.visible)continue
      g.node.updateWorldMatrix(true,false)
      const p=this.position.copy(g.center).applyMatrix4(g.node.matrixWorld).project(camera)
      if(p.z<-1||p.z>1||Math.abs(p.x)>1.14||Math.abs(p.y)>1.1)continue
      const score=p.x*p.x+p.y*p.y
      if(score<nearest){choice=g;nearest=score}
    }
    if(choice===this.selected)return
    this.lens.removeFromParent()
    this.selected=choice
    this.previous=undefined
    if(choice){
      const {node,center,rotation,width,height}=choice
      this.lens.name='WingMirror:'+node.name
      this.lens.position.copy(center)
      this.lens.quaternion.copy(rotation)
      this.lens.scale.set(width/2,height/2,1)
      node.add(this.lens)
    }
  }
  dispose(){
    this.lens.removeFromParent()
    this.pass.dispose()
    this.lens.geometry.dispose()
    this.lens.material.dispose()
  }
}
