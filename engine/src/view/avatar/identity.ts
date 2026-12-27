// SPDX-License-Identifier: MIT
import type {Bone,Object3D} from 'three'
import type {Part} from './model'

export type AvatarModel='human'|'kite'|'custom'
export type BodyRig=Record<Part,Bone>
export const anatomy={thigh:.415,shin:.394,arm:.279,sleeve:.246,ankle:.105,heel:.076,
  spine:.467,hip:.9,head:.65,thorax:.254,neck:.556,shoulder:.192,shoulderZ:.032}

/** Partial, persistent controls. Blink and smile are 0..1, gaze is -1..1
 * with positive values pointing to the actor's right and up. */
export type FaceExpression=Readonly<{blink?:number;blinkLeft?:number;blinkRight?:number;smile?:number;speak?:number;lookX?:number;lookY?:number}>

/** The motion controller owns the pose. A view may follow the live joints
 * or only the player's ground transform. Mount transfers resource ownership. */
export interface ModelAdapter {
  readonly root:Object3D
  readonly appearance?:import('./wardrobe').WardrobeInfo
  readonly kind:'skinned'|'rigid'
  readonly title:string
  readonly warnings?:readonly string[]
  setExpression?(input:FaceExpression):void
  update?(rig:BodyRig,rim?:import('./rim').Rim):void
  firstPerson?(yes:boolean):void
  dispose?():void
}
