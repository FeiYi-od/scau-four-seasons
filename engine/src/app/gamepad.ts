// SPDX-License-Identifier: MIT
import {clamp} from '../kernel/math'

// W3C standard positions, independent of the controller's printed legends.
export const button={
  a:0,b:1,x:2,y:3,lb:4,rb:5,lt:6,rt:7,view:8,menu:9,ls:10,rs:11,
  up:12,down:13,left:14,right:15
} as const
export type PadButton=keyof typeof button
export type PadDevice=Pick<Gamepad,'connected'|'mapping'|'index'|'axes'|'buttons'>

function stick(x=0,y=0){
  const r=Math.hypot(x,y)
  if(!Number.isFinite(r)||r<=.16)return {x:0,y:0}
  const scale=clamp((r-.16)/.84)/r
  return {x:x*scale,y:y*scale}
}
function trigger(value=0){return Number.isFinite(value)?clamp((value-.05)/.95):0}
const bit=(key:PadButton)=>1<<button[key]
export class PadState{
  left={x:0,y:0}
  right={x:0,y:0}
  lt=0
  rt=0
  private held=0
  private pressed=0
  readonly engaged:boolean=false
  readonly directionHit?:string
  constructor(device?:PadDevice,previous?:PadState){
    if(!device)return
    const [x,y,u,v]=device.axes
    this.left=stick(x,y)
    this.right=stick(u,v)
    const buttons=device.buttons
    this.lt=trigger(buttons[button.lt]?.value)
    this.rt=trigger(buttons[button.rt]?.value)
    for(let i=0;i<16;i++){
      const value=buttons[i]
      if(value?.pressed||value?.value>.5)this.held|=1<<i
    }
    this.pressed=this.held&~(previous?.held??0)
    // A stationary, held stick is not a new request to take over the UI
    // from a mouse or touchscreen. Stick drift is filtered before this.
    this.engaged=!!this.pressed||this.moving&&!previous?.moving||this.looking&&!previous?.looking||
      !!this.lt&&!previous?.lt||!!this.rt&&!previous?.rt
    if(this.navigation!==previous?.navigation)this.directionHit=this.navigation
  }
  down(key:PadButton){return !!(this.held&bit(key))}
  hit(key:PadButton){return !!(this.pressed&bit(key))}
  get moving(){return !!(this.left.x||this.left.y)}
  get looking(){return !!(this.right.x||this.right.y)}
  get used(){return !!(this.held||this.lt||this.rt||this.moving||this.looking)}
  get direction(){
    return this.down('up')?'ArrowUp':this.down('down')?'ArrowDown':
      this.down('left')?'ArrowLeft':this.down('right')?'ArrowRight':undefined
  }
  get navigation(){
    const {x,y}=this.left
    return this.direction??(Math.max(Math.abs(x),Math.abs(y))<.55?undefined:
      Math.abs(x)>Math.abs(y)?x<0?'ArrowLeft':'ArrowRight':y<0?'ArrowUp':'ArrowDown')
  }
}
export const neutral=new PadState()

/** Sample once per frame, even with the simulation paused. A held button
 * must not become a new press when a dialog closes or focus returns. */
export class PadReader{
  private index?:number
  private last=neutral
  private blocked=false
  lost=false
  reset(){this.blocked=true;this.last=neutral}
  disconnect(index:number){
    if(this.index!==index)return false
    // The browser can recycle the slot before the next animation frame.
    this.index=undefined;this.reset()
    return true
  }
  read(devices:readonly (PadDevice|null)[]){
    let next=neutral,index:number|undefined
    for(const device of devices){
      if(!device?.connected||device.mapping!=='standard')continue
      const current=device.index===this.index
      const state=new PadState(device,current?this.last:undefined)
      if(current&&state.used||!next.used&&(current||state.used||index===undefined)){
        next=state;index=device.index
      }
      if(current&&state.used)break
    }
    this.lost=this.index!==undefined&&this.index!==index
    if(this.index!==index){
      this.index=index
      this.blocked=next.used
    }
    if(!next.used)this.blocked=false
    this.last=this.blocked?neutral:next
    return this.last
  }
}

export function connectedPads(){
  // Embedded browsers may disable the API through Permissions Policy.
  try{return navigator.getGamepads?.()??[]}catch{return []}
}
