// SPDX-License-Identifier: MIT
import {Group,type Mesh,type Object3D} from 'three'
import drawing from '../../../art/vehicles/campus-cart.json'
import type {Entity,Vec} from '../../content/schema'
import type {Vehicle} from '../../kernel/protocol'
import {cabinWheels} from '../../systems/cabin'
import {cartShadows} from './cartShadows'
import {basketSection,cartHatch} from './cartHatch'
import {pipework} from '../art/pipework'

type Drawing=Parameters<ReturnType<typeof pipework>>[2]
type Spec=NonNullable<Entity['ride']>
const pos=([x,y,z]:number[]):Vec=>[(drawing.origin[1]-y)*.001,(z-drawing.origin[2])*.001,(drawing.origin[0]-x)*.001]
// Right rear edge of the tyre, in the same coordinate frame as the grip.
const rear=pos([drawing.swivels.RR[0]+drawing.axle[0]-drawing.wheelRadius,drawing.swivels.RR[1],drawing.axle[2]])
const keys=['FL','FR','RL','RR'] as const

/** Author's rigid groups. The plate and fork turn around the vertical
 * swivel, the tyre spins on a separate axle behind that swivel. */
export function campusCart(){
  const make=pipework(drawing.surfaces),root=new Group()
  root.name=drawing.asset
  root.add(make('Chassis',drawing.origin,drawing.body as Drawing,basketSection))
  const rear=make('Basket.rear',drawing.hinge,drawing.flap as Drawing)
  rear.position.fromArray(pos(drawing.hinge));root.add(rear)
  const support=make('Fork',[0,0,0],drawing.fork as Drawing)
  const wheel=make('Wheel',drawing.axle,drawing.wheel as Drawing)
  for(const key of keys){
    const [x,y,angle]=drawing.swivels[key]
    const swivel=support.clone(),hub=wheel.clone()
    swivel.name='Swivel.'+key
    swivel.position.fromArray(pos([x,y,0]))
    swivel.rotation.y=angle*Math.PI/180
    hub.name='Hub.'+key
    hub.position.set(-drawing.axle[1]*.001,drawing.axle[2]*.001,-drawing.axle[0]*.001)
    swivel.add(hub);root.add(swivel)
  }
  return root
}

export function mountCart(mesh:Object3D,spec:Spec,shade?:Mesh){
  const imprint=shade&&cartShadows(shade)
  if(shade)mesh.add(shade)
  const hatch=cartHatch(mesh)
  const wheels=keys.map(key=>({key,swivel:mesh.getObjectByName('Swivel.'+key)!,hub:mesh.getObjectByName('Hub.'+key)!}))
  return (vehicle:Vehicle,boarding=1)=>{
    hatch(vehicle.cartSeat?boarding:0)
    const pose=cabinWheels(spec,vehicle)
    for(let i=0;i<wheels.length;i++){
      const {key,swivel,hub}=wheels[i],{steer,travel}=pose[key]
      swivel.position.y=vehicle.springs?.[i]??0
      swivel.rotation.y=steer
      hub.rotation.x=-travel/spec.wheelRadius
      imprint?.(i,swivel.position,steer,hub.position.z,vehicle)
    }
  }
}

/** Both frames share the rendered world transform. This keeps the palms
 * locked on inclines and when a render step interpolates vehicle poses. */
export function cartContact(mesh:Object3D,operator:Object3D,grip:Vec,progress:number){
  const inverse=operator.quaternion.clone().invert()
  const centre=mesh.position.clone().set(0,grip[1],grip[2]).applyQuaternion(mesh.quaternion)
    .add(mesh.position).sub(operator.position).applyQuaternion(inverse).toArray()
  return {centre,orientation:inverse.multiply(mesh.quaternion).toArray(),
    rear:[rear[0],rear[1]-grip[1],rear[2]-grip[2]] as Vec,radius:drawing.gripRadius*.001,spacing:Math.abs(grip[0]),progress}
}
