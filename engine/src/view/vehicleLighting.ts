// SPDX-License-Identifier: MIT
import {MathUtils,type Object3D} from 'three'
import type {Vehicle,TravelState} from '../kernel/protocol'

// A pooled presentation slot can be assigned to a different chassis. Do
// not trust or rewrite similarly named Blender custom properties.
const assignments=new WeakMap<Object3D,string>()
export function assignVehicle(model:Object3D,id:string){assignments.set(model,id)}
export function vehicleId(model:Object3D,fallback:string){return assignments.get(model)??fallback}

/** Light transport and the visible lens must agree on the same fixed-tick state.
 * A small daytime running light fades up as the sky approaches twilight. */
export function vehicleLamp(hour:number,active:boolean){
  if(!active)return 0
  const elevation=Math.cos((hour-12.5)*Math.PI/13.7)
  return 1-.86*MathUtils.smoothstep(elevation,.015,.31)
}
export function vehiclePowered(vehicle:Vehicle,ridden:boolean){
  return ridden||!!vehicle.coast||!!vehicle.service
}

/** In model space the mounting point is the outer face of the lens and -Z
 * is the optical axis. A lamp on a fork inherits steering, pitch and lean.
 * Resolve once at attachment, never search the tree in the render loop. */
export function vehicleLens(mesh:Object3D){
  let lens=mesh.getObjectByName('VehicleHeadlamp')
  if(!lens)mesh.traverse(node=>{
    if(!lens&&node.userData.ws_part==='headlamp')lens=node
  })
  return lens
}

export function vehicleSignals(s:TravelState,id:string){
  const v=s.vehicles[id],a=s.actor,ridden=a.riding===id,active=vehiclePowered(v,ridden)
  const brake=v.service?.brake??(ridden&&(a.motion.brake||v.speed*a.motion.forward<-.035))
  // A parked locator chirp pulses the actual lens and tail reflector.
  // The engine and the rider's projected beam remain off.
  const age=s.tick-v.lastBell
  const pulse=!active&&age>=0&&age<50&&age%33<17
  const head=pulse?1:vehicleLamp(s.hour,active)
  return {v,active,brake,head,rear:brake||pulse?2.8:active?.20+.42*head:0}
}
