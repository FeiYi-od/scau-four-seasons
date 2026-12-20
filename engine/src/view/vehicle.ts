// SPDX-License-Identifier: MIT
import * as T from 'three'
import type {Entity,Vec} from '../content/schema'
import {transferSample} from '../systems/transfer'
import type {Actor} from '../kernel/protocol'

export const SIDE_STAND_ANGLE=-1.285
export const helmetOffset:Vec=[0,-.014,-.046]

type Stand=NonNullable<NonNullable<Entity['ride']>['stand']>
/** Select complete faces inside an authored part, reusing material and vertex
 * buffers. Refuse the split when an updated GLB no longer matches its binding. */
export function attachStand(model:T.Object3D,part:Stand){
  const frame=model.getObjectByName(part.node)
  if(!(frame instanceof T.Mesh)||!frame.geometry.index)throw Error('Missing stand frame '+part.node)
  const geometry:T.BufferGeometry=frame.geometry
  const index=geometry.index!,p=geometry.getAttribute('position')
  const inside=(id:number)=>part.min.every((low,i)=>{
    const n=p.getComponent(id,i)
    return n>=low&&n<=part.max[i]
  })
  const base:number[]=[],leg:number[]=[]
  for(let i=0;i<index.count;i+=3){
    const a=index.getX(i),b=index.getX(i+1),c=index.getX(i+2)
    const dest=inside(a)&&inside(b)&&inside(c)?leg:base
    dest.push(a,b,c)
  }
  if(leg.length!==part.faces*3)throw Error('Stand geometry changed in '+part.node)
  geometry.setIndex(base)
  const moving=new T.BufferGeometry()
  for(const [k,v] of Object.entries(geometry.attributes))moving.setAttribute(k,v)
  moving.setIndex(leg)
  const pivot=new T.Group(),mesh=new T.Mesh(moving,frame.material)
  pivot.name='CentreStand';pivot.position.fromArray(part.pivot)
  mesh.name='StandFeet';mesh.position.copy(pivot.position).negate()
  mesh.castShadow=frame.castShadow;mesh.receiveShadow=frame.receiveShadow
  pivot.add(mesh);frame.add(pivot)
  return hingeStand(pivot,part.angle)
}

export function foldStand(pivot:T.Object3D,angle:number){
  const axis=pivot.userData.ws_hinge
  if(Array.isArray(axis))pivot.quaternion.setFromAxisAngle(new T.Vector3().fromArray(axis).normalize(),angle)
  else pivot.rotation.x=angle
}
export function hingeStand(pivot:T.Object3D,angle:number){
  return (a:Actor,id:string,coasting=false)=>{
    const stage=coasting?1:a.transition?.host===id?
      a.transition.rolling!==undefined?1:transferSample(a.transition).stage:a.riding===id?1:0
    const t=T.MathUtils.smoothstep(stage,.68,.96)
    foldStand(pivot,angle*t)
  }
}
