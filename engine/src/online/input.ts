// SPDX-License-Identifier: MIT
import type {CourtInput,RoomActor,Stroke} from './types'
import {clamp} from '../kernel/math'
const strokes:Record<string,Stroke>={KeyJ:'primary',Space:'primary',KeyR:'short',KeyK:'power',KeyI:'through'}
/** Screen-forward is netward for either half. A guest attacks the opposite
 * end; the server always receives a movement vector in shared world axes. */
export function toWorld(a:RoomActor,x:number,y:number){
  const s=a.team===1?-1:1,n=Math.max(1,Math.hypot(x,y))
  return a.mode==='football'?{x:s*x/n,z:s*y/n}:{x:s*y/n,z:-s*x/n}
}
export class MatchControls{
  private keys=new Set<string>()
  private stick={x:0,y:0}
  private finger?:number
  private hold?:number
  private ball?:number
  private powerKey=''
  constructor(private pad:HTMLElement,private padActions:HTMLElement,private actor:()=>RoomActor|undefined,private send:(cmd:CourtInput)=>void){
    const move=(e:PointerEvent)=>{
      if(this.finger!==e.pointerId)return
      const rect=pad.getBoundingClientRect(),r=Math.max(1,rect.width*.36)
      const x=(e.clientX-rect.x-rect.width/2)/r,y=(e.clientY-rect.y-rect.height/2)/r
      const n=Math.max(1,Math.hypot(x,y))
      this.stick=n===1&&Math.hypot(x,y)<.13?{x:0,y:0}:{x:x/n,y:y/n}
      this.moveThumb()
    }
    const release=(e:PointerEvent)=>{
      if(this.finger!==e.pointerId)return
      this.finger=undefined;this.stick={x:0,y:0};this.moveThumb();this.push()
    }
    pad.onpointerdown=e=>{
      e.preventDefault()
      if(this.finger!==undefined||!this.actor())return
      pad.setPointerCapture(e.pointerId);this.finger=e.pointerId;move(e);this.push()
    }
    pad.onpointermove=move;pad.onlostpointercapture=pad.onpointercancel=pad.onpointerup=release
    padActions.onpointerdown=e=>{
      const button=(e.target as Element).closest<HTMLElement>('[data-stroke]')
      if(!button||!this.actor())return
      e.preventDefault()
      const key=button.dataset.stroke as Stroke
      if(key==='power'&&this.actor()?.mode==='football'){
        this.ball=e.pointerId;padActions.setPointerCapture(e.pointerId);this.charge('touch')
      }else this.push(key)
    }
    padActions.onpointerup=e=>{if(e.pointerId===this.ball){this.ball=undefined;this.shoot('touch')}}
    padActions.onpointercancel=padActions.onlostpointercapture=e=>{
      if(e.pointerId===this.ball){this.ball=undefined;this.hold=undefined}
    }
  }
  private moveThumb(){
    this.pad.firstElementChild!.setAttribute('style','transform:translate('+this.stick.x*82+'%,'+this.stick.y*82+'%)')
  }
  reset(){
    this.keys.clear();this.hold=this.ball=this.finger=undefined;this.powerKey=''
    this.stick={x:0,y:0};this.moveThumb()
  }
  key(e:KeyboardEvent){
    const down=e.type==='keydown',code=e.code
    if(!this.actor()||down&&e.repeat)return
    if(down)this.keys.add(code)
    else this.keys.delete(code)
    if(strokes[code]==='power'&&this.actor()?.mode==='football'){
      if(down)this.charge(code)
      else this.shoot(code)
    }else this.push(down?strokes[code]:undefined)
  }
  private charge(code:string){
    if(this.hold!==undefined)return
    this.hold=performance.now();this.powerKey=code
  }
  get power(){return this.hold===undefined?0:clamp((performance.now()-this.hold)/710,.05,1)}
  private shoot(code:string){
    if(this.hold===undefined||this.powerKey!==code)return
    this.push('power',Math.max(.38,this.power));this.hold=undefined
  }
  push(key?:Stroke,power?:number){
    const a=this.actor()
    if(!a)return
    const k=(a:string,b:string)=>Number(this.keys.has(a)||this.keys.has(b))
    const x=k('KeyD','ArrowRight')-k('KeyA','ArrowLeft')+this.stick.x
    const y=k('KeyS','ArrowDown')-k('KeyW','ArrowUp')+this.stick.y
    const move=toWorld(a,x,y)
    this.send({op:'play',...move,fast:this.keys.has('ShiftLeft')||this.keys.has('ShiftRight')||Math.hypot(this.stick.x,this.stick.y)>.83,key,power})
  }
}
