// SPDX-License-Identifier: MIT
import {BufferAttribute,InstancedMesh,Mesh,Vector3,type Object3D} from 'three'
import type {Vec} from '../../content/schema'
import {components} from './finish'

type Pose={rest:BufferAttribute;position:BufferAttribute;normal:BufferAttribute;pivot:Vec}
const poses=new WeakMap<BufferAttribute,Pose>()

/** A fork may already be braking when the rider first sees it. Always
 * fit hands from its open profile, then apply the requested travel once. */
export function bladePose(position:unknown){return position instanceof BufferAttribute?poses.get(position):undefined}

function resolve(position:BufferAttribute,normal:BufferAttribute,index:BufferAttribute,wire:BufferAttribute,at:Vector3){
  const group=components(position.count,index)
  const bounds=new Map<number,{lo:number;hi:number;sign:number}>(),reject=new Set<number>()
  // Only a pair of isolated, narrow blades, one in front of each grip.
  // A wire, grip, basket frame or joined control must stay with the fork.
  for(let i=0;i<position.count;i++){
    const id=group(i)
    if(reject.has(id))continue
    const h=position.getY(i)-at.y,z=position.getZ(i)-at.z,x=Math.abs(position.getX(i))
    if(wire.getX(i)||Math.abs(x-at.x)>.14||Math.abs(h)>.06||z>-.027||z<-.125){
      reject.add(id);bounds.delete(id)
      continue
    }
    const part=bounds.get(id)
    if(!part)bounds.set(id,{lo:x,hi:x,sign:Math.sign(position.getX(i))})
    else if(part.sign*position.getX(i)<0){reject.add(id);bounds.delete(id)}
    else{part.lo=Math.min(x,part.lo);part.hi=Math.max(x,part.hi)}
  }
  const pair=[...bounds].filter(([,b])=>b.lo<at.x-.032&&b.hi>at.x+.015)
  if(pair.length!==2)return
  const [[,left],[,right]]=pair
  if(left.sign===right.sign||Math.abs(left.lo-right.lo)>.002||Math.abs(left.hi-right.hi)>.002)return
  const hub=pair[0][1].lo
  const seams=new Set<string>(),point=new Vector3()
  const key=(i:number)=>point.fromBufferAttribute(position,i).toArray().join()
  let x=0,z=0,n=0
  for(let i=0;i<position.count;i++){
    const id=group(i)
    if(id!==pair[0][0]&&id!==pair[1][0])continue
    seams.add(key(i))
    if(Math.abs(point.x)<hub+.014){
      x+=Math.abs(point.x);z+=point.z;n++
    }
  }
  if(n<6)return
  x/=n;z/=n
  const moved=new Set<number>()
  // Caps on sharp edges carry separate normals. Include their vertices,
  // but reject any seam that would split off part of a neighbouring mesh.
  for(let i=0;i<position.count;i++){
    if(Math.abs(Math.abs(position.getX(i))-at.x)>.14||!seams.has(key(i)))continue
    if(!bounds.has(group(i)))return
    moved.add(i)
  }
  for(let j=0;j<index.count;j+=3){
    const a=moved.has(index.getX(j))
    if(moved.has(index.getX(j+1))!==a||moved.has(index.getX(j+2))!==a)return
  }
  // 7.5 mm of control travel at the hand, capped for a very short blade.
  const angle=Math.min(.19,.0075/(at.x-x))
  if(!(angle>0))return
  const closed=position.clone(),tilt=normal.clone(),axis=new Vector3(0,1,0)
  for(const i of moved){
    const s=Math.sign(position.getX(i))
    point.fromBufferAttribute(position,i)
    point.x-=s*x;point.z-=z
    point.applyAxisAngle(axis,-s*angle)
    closed.setXYZ(i,point.x+s*x,point.y,point.z+z)
    point.fromBufferAttribute(normal,i).applyAxisAngle(axis,-s*angle)
    tilt.setXYZ(i,point.x,point.y,point.z)
  }
  const pose:Pose={rest:position,position:closed,normal:tilt,pivot:[x,z,angle]}
  poses.set(position,pose);poses.set(closed,pose)
  return pose
}

/** Active chassis own their BufferGeometry shell. Switch between two
 * immutable attribute sets shared per source; no mesh, draw group, dynamic
 * upload or shadow shader is added. Parked instances never attach a rig. */
export function mergedBlades(node:Object3D|undefined,grip:Vec){
  if(!(node instanceof Mesh)||node instanceof InstancedMesh)return
  const g=node.geometry,ix=g.index,p=g.getAttribute('position'),n=g.getAttribute('normal'),wire=g.getAttribute('_ws_cable')
  if(!ix||!(p instanceof BufferAttribute)||!(n instanceof BufferAttribute)||!wire||!g.hasAttribute('_ws_pbr'))return
  const pose=poses.get(p)??resolve(p,n,ix,wire,new Vector3(...grip).sub(node.position))
  if(!pose)return
  let pressed=false
  return (brake:boolean)=>{
    if(pressed===brake)return
    pressed=brake
    g.setAttribute('position',brake?pose.position:p)
    g.setAttribute('normal',brake?pose.normal:n)
  }
}
