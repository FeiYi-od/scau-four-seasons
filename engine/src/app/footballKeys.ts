// SPDX-License-Identifier: MIT
import {CourtGuide} from './courtGuide'
import type {Drill,Restart} from '../systems/football/state'
import {clamp} from '../kernel/math'
export type Layout='classic'|'campus'
export type BallAction='shoot'|'pass'|'through'|'loft'
// Set pieces still use the play phase. Do not offer a pass or queue a
// call during someone else's restart or once the run-up has started.
export function footballActions(c:{restart?:Restart;drill?:Drill;kick:boolean}){
  if((c.restart||c.drill)&&!c.kick)return 'watch'
  return c.drill||c.restart==='penalty'?'shoot':'all'
}
const classic:Partial<Record<string,BallAction>>={KeyD:'shoot',KeyS:'pass',KeyW:'through',KeyA:'loft'}
const extra:Partial<Record<string,BallAction>>={KeyK:'shoot',KeyJ:'pass',KeyI:'through',KeyO:'loft'}
const arrow=/^Arrow(Left|Right|Up|Down)$/
const walk=/^Key[WASD]$/

/** Arrow keys may pick the classic map on the first stride. Once the
 * player has chosen how to move, do not reassign keys under their hands. */
export class FootballKeys{
  readonly guide=new CourtGuide()
  layout:Layout='campus'
  changed=-Infinity
  private preference?:Layout
  private picked=false
  private active=false
  get classic(){return this.active&&this.layout==='classic'}
  get pending(){return this.active&&!this.picked}
  constructor(saved?:string|null){
    if(saved==='classic'||saved==='campus')this.layout=this.preference=saved
  }
  begin(enabled:boolean,keys:ReadonlySet<string>){
    if(enabled===this.active)return
    this.guide.reset()
    this.active=enabled
    this.picked=!!this.preference
    this.layout=this.preference??'campus'
    if(!enabled)return
    if(!this.picked&&[...keys].some(k=>walk.test(k)))this.picked=true
  }
  swap(tick:number){
    this.picked=true
    this.changed=tick
    this.layout=this.preference=this.layout==='classic'?'campus':'classic'
    return this.layout
  }
  press(code:string,tick:number){
    if(!this.active)return
    if(!this.picked&&(arrow.test(code)||walk.test(code))){
      this.picked=true
      if(arrow.test(code)){this.layout='classic';this.changed=tick}
    }
    return extra[code]??(this.classic?classic[code]:undefined)
  }
  axes(keys:ReadonlySet<string>){
    const down=(s:string)=>+keys.has(s)
    const x=this.classic?down('ArrowRight')-down('ArrowLeft'):down('KeyD')-down('KeyA')
    const y=this.classic?down('ArrowUp')-down('ArrowDown'):down('KeyW')-down('KeyS')
    return {x,y,run:this.classic&&keys.has('KeyE')}
  }
  aim(keys:ReadonlySet<string>,thumb:{x:number;y:number},yaw:number,op:BallAction){
    const axes=this.axes(keys)
    const x=clamp(axes.x+thumb.x,-1,1),y=clamp(axes.y-thumb.y,-1,1)
    // Sample at release, including a last-frame change of mind. Store the
    // intent in the command so a replay never needs keyboard or camera UI.
    return {heading:Math.hypot(x,y)>.2?yaw-Math.atan2(x,y):yaw,
      ...op==='shoot'&&y>=-.15?{corner:x}:{}}
  }
}
