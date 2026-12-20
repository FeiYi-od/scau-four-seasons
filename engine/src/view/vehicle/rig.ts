// SPDX-License-Identifier: MIT
import * as T from 'three'
import type {TravelState} from '../../kernel/protocol'
import {vehicleSignals,vehicleId} from '../vehicleLighting'
import {dashboard,type Panel} from './instruments'
import {mergedBlades} from './blades'
import type {Vec} from '../../content/schema'

/** glTF custom properties enter as userData. No hard-coded vehicle identity,
 * mesh names, vertex offsets, scene position or material colours are needed.
 * Wheels and steering use the engine's ordinary articulated transforms. */
export function mountRig(mesh:T.Object3D,id:string,grip?:Vec){
  const parts=new Map<string,T.Object3D>()
  mesh.traverse(node=>{
    const part=node.userData.ws_part
    if(typeof part==='string')parts.set(part,node)
  })
  if(!parts.has('frame'))return
  const lamps:{material:T.MeshStandardMaterial;rear:boolean;level:number}[]=[]
  for(const name of ['headlamp','stop']){
    const rear=name==='stop'
    parts.get(name)?.traverse(o=>{
      if(!(o instanceof T.Mesh))return
      const attach=(m:T.Material)=>{
        if(!(m instanceof T.MeshStandardMaterial))return m
        // A lens may share its source material with the body. Clone just
        // that lens to avoid turning other parts into emissive surfaces.
        const copy=m.clone()
        // Material.clone omits shader callbacks. A palette-coded lens
        // needs its authored PBR program even after emission is isolated.
        if(o.geometry.hasAttribute('_ws_pbr')){
          copy.onBeforeCompile=m.onBeforeCompile
          copy.customProgramCacheKey=m.customProgramCacheKey
        }
        if(copy.emissive.getHex()===0)copy.emissive.setHex(rear?0xff2e15:0xfff2d7)
        lamps.push({material:copy,rear,level:copy.emissiveIntensity})
        return copy
      }
      o.material=Array.isArray(o.material)?o.material.map(attach):attach(o.material)
    })
  }
  const controls=['left','right'].flatMap(side=>{
    const pivot=parts.get('brake-'+side)
    return pivot?[{pivot,rest:pivot.quaternion.clone(),angle:Number(pivot.userData.ws_angle)}]:[]
  })
  const blades=!controls.length&&grip?mergedBlades(parts.get('steering'),grip):undefined
  const panels:Panel[]=[]
  for(const mode of ['speed','trip'] as const){
    const face=parts.get(mode)
    if(face)panels.push({face,mode,width:face.userData.ws_width,height:face.userData.ws_height})
  }
  const display=panels.length?dashboard(panels[0].face.parent!,panels,parts.get('speed')!.userData.ws_accent):undefined
  return (s:TravelState,eye:T.Vector3)=>{
    if(!mesh.visible)return
    const {v,active,head,rear,brake}=vehicleSignals(s,vehicleId(mesh,id))
    blades?.(brake)
    for(const lamp of lamps)lamp.material.emissiveIntensity=lamp.level*(lamp.rear?rear:head*2.25)
    for(const {pivot,rest,angle} of controls){
      pivot.quaternion.copy(rest)
      if(brake)pivot.rotateY(angle)
    }
    display?.(v,s.hour,active,brake,eye.distanceTo(mesh.position))
  }
}
