// SPDX-License-Identifier: MIT
// Station a polyline in campus metres without inferring an origin from the asset.
import assert from 'node:assert/strict'
import {z} from 'zod'
import type {Vec} from '../../../src/content/schema'
import type {XZ} from '../../../src/content/roads'
import {RADIUS} from '../../../src/kernel/protocol'

const metre=z.number().min(-100000).max(100000)
const xyz=z.tuple([metre,metre,metre])
const point=z.union([xyz,z.tuple([metre,metre])])
const frame=z.union([z.enum(['world','campus-blender']),z.strictObject({
  kind:z.literal('local-blender'),
  anchors:z.array(z.strictObject({local:xyz,world:xyz})).min(2).max(32)
})])
const route=z.strictObject({
  id:z.string().trim().min(1).max(96),
  intent:z.enum(['entrance','stairs','floor','roof','bridge','underpass','road','shoulder','lawn','path']),
  points:z.array(point).min(1).max(128),
  layer:z.string().trim().min(1).max(160).optional(),
  step:z.number().min(.05).max(.5).default(.25),
  radius:z.number().min(0).max(3).default(RADIUS),
  tolerance:z.number().min(.005).max(.25).default(.08),
  walk:z.boolean().default(false)
})
const schema=z.strictObject({schema:z.literal(1),frame,routes:z.array(route).min(1).max(64)})
export type Route=z.infer<typeof route>
export type Station={xz:XZ;expectedY?:number;distance:number;vertex?:number;normal:XZ}

// Z up in Blender, Y up and Z south in the engine. Fit only a horizontal
// rotation and a translation. A scale or tilt error belongs in the source.
function fit(f:z.infer<typeof frame>){
  let c=1,s=0,tx=0,ty=f==='campus-blender'?-6.13:0,tz=0
  const anchors=typeof f==='object'?f.anchors:[]
  if(anchors.length){
    const n=anchors.length
    const mean=(fn:(a:typeof anchors[number])=>number)=>anchors.reduce((t,a)=>t+fn(a),0)/n
    const u=mean(a=>a.local[0]),v=mean(a=>-a.local[1]),x=mean(a=>a.world[0]),z=mean(a=>a.world[2])
    let dot=0,cross=0
    for(const a of anchors){
      const dx=a.local[0]-u,dz=-a.local[1]-v,px=a.world[0]-x,pz=a.world[2]-z
      dot+=dx*px+dz*pz
      cross+=dx*pz-dz*px
    }
    const r=Math.hypot(dot,cross)
    assert(r>1e-8&&anchors.some(a=>Math.hypot(a.local[0]-u,-a.local[1]-v)>=.05),'Need separated horizontal anchors')
    c=dot/r;s=cross/r
    tx=x-c*u+s*v;tz=z-s*u-c*v;ty=mean(a=>a.world[1]-a.local[2])
  }
  const project=(p:z.infer<typeof point>)=>{
    const flat=p.length===2,x=p[0],z=f==='world'?(flat?p[1]:p[2]):-p[1]
    const xz:XZ=[tx+c*x-s*z,tz+s*x+c*z]
    assert(xz.every(v=>Math.abs(v)<=100000),'Point outside world coordinate range')
    return {xz,expectedY:flat?undefined:f==='world'?p[1]:p[2]+ty}
  }
  const residuals=anchors.map(a=>{
    const {xz,expectedY}=project(a.local)
    return Math.hypot(xz[0]-a.world[0],expectedY!-a.world[1],xz[1]-a.world[2])
  })
  assert(residuals.every(d=>d<=.02),'Anchors do not fit a rigid metre transform within 2 cm')
  return {project,transform:{rotationXZ:Math.atan2(s,c),translation:[tx,ty,tz],residuals}}
}

export function accessPlan(input:unknown){
  const plan=schema.parse(input),{project,transform}=fit(plan.frame)
  const ids=new Set<string>()
  let total=0,walkLength=0
  const routes=plan.routes.map(spec=>{
    assert(!ids.has(spec.id),'Duplicate route id: '+spec.id)
    ids.add(spec.id)
    assert(spec.points.every(p=>p.length===spec.points[0].length),'Mixed 2D / 3D points: '+spec.id)
    const points=spec.points.map(project)
    const stations:Station[]=[{...points[0],distance:0,vertex:0,normal:[1,0]}]
    assert(++total<=1024,'Split profiles over 1024 stations')
    let distance=0
    for(let i=1;i<points.length;i++){
      const a=points[i-1],b=points[i]
      const dx=b.xz[0]-a.xz[0],dz=b.xz[1]-a.xz[1],length=Math.hypot(dx,dz)
      assert(length>=.001,'Vertical or repeated XZ in route: '+spec.id)
      const n=Math.ceil(length/spec.step)
      total+=n
      assert(total<=1024,'Split profiles over 1024 stations')
      const normal:XZ=[-dz/length,dx/length]
      if(i===1)stations[0].normal=normal
      for(let k=1;k<n;k++){
        const t=k/n,expectedY=a.expectedY===undefined?undefined:a.expectedY+t*(b.expectedY!-a.expectedY)
        stations.push({xz:[a.xz[0]+dx*t,a.xz[1]+dz*t],expectedY,distance:distance+t*length,normal})
      }
      distance+=length
      stations.push({...b,distance,normal,vertex:i})
    }
    if(spec.walk){
      const [x,z]=points[0].xz,[u,v]=points.at(-1)!.xz
      assert(Math.hypot(x-u,z-v)>=.3,'Walk needs distinct endpoints at least 30 cm apart')
      walkLength+=distance
      assert(walkLength<=150,'Split walks over 150 m')
    }
    return {spec,stations}
  })
  return {plan,transform,routes}
}
