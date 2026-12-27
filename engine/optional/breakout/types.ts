// SPDX-License-Identifier: MIT
import type {ModHost} from '../../src/mods/api'
import type {Fact} from '../../src/kernel/events'
import type {activate} from '../inventory'

export type ExtraHost=Pick<ModHost,'world'|'view'|'placement'|'avatar'|'exit'|'notice'|'hud'>&
  Pick<ReturnType<typeof activate>,'gfx'|'inventory'|'art'|'chest'|'esc'>&{
    sound:ModHost['hud']['sound'];panel:HTMLElement;overlay:HTMLElement
    modal:(visible:boolean)=>void;resetForActivity:()=>void
  }
export interface Extension{
  handle:(action:string)=>boolean
  key:(ev:KeyboardEvent)=>boolean
  beforeStep:()=>void
  afterStep:(events:readonly Fact[])=>void
  draw:(dt:number)=>void
  status:()=>unknown
  dispose:()=>void
}
