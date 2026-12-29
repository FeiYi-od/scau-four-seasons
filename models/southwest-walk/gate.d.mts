// SPDX-License-Identifier: MIT
import type {Physics} from '../../engine/src/kernel/physics'
type Collider=ReturnType<Physics['attachSkin']>['collider']
type Point=[number,number,number]
export const gateX:number,gateZ:number
export function gate(make:()=>object,
  block:(x:number,y:number,z:number,width:number,height:number,depth:number,yaw:number)=>Collider[],
  ground:(x:number,z:number)=>number,group:object,actor:{p:Point;riding?:string|null}):{
    state():{fraction:number;goal:number;angle:number;waiting:boolean}
    toggle():void
    restored(actor:{p:Point;riding?:string|null}):boolean
    step(dt:number,actor:Point,riding?:boolean):boolean
  }
