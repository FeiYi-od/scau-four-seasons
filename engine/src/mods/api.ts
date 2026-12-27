// SPDX-License-Identifier: MIT
import type {World} from '../kernel/world'
import type {Fact} from '../kernel/events'
import type {View} from '../view/scene'
import type {HUD} from '../ui/hud'
import type {Controls} from '../app/input'
import type {createAvatar} from '../view/avatar'
import type {placement} from '../systems/acoustics'

export type ModHost = {
  world:World
  view:View
  hud:HUD
  input:Controls
  gfx:typeof import('./graphics')
  avatar:()=>ReturnType<typeof createAvatar>
  placement:typeof placement
  notice:(text:string)=>void
  shared:(id:string)=>ModInstance
  exit:()=>void
  reportFailure:(error:unknown)=>void
}
export type ModInstance = {
  dispose():void
  launch?():void
  stop?():void
  handle?(action:string):boolean
  status?():unknown
  beforeStep?():void
  afterStep?(events:readonly Fact[]):void
  draw?(dt:number):void
}
export type ModCode = {activate(host:ModHost):ModInstance}
export type Listing = {
  id:string
  version:string
  title:string
  summary:string
  author:string
  description:string
  controls:string
  touchControls?:string
  label:string
  icon:string
  mode:'library'|'room'|'solo'|'local'|'gear'
  requires:string[]
  digest:string
  bytes:number
  unpacked:number
  path:string
}
