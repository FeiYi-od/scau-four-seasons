// SPDX-License-Identifier: MIT
type Touch={x:number;y:number}
export type HandsetTap=Touch&{
  phase:number
  /** When successive hits overlap, start at the previous point in mid-air. */
  from?:Touch&{lift:number}
  hover?:number
  /** Releasing a hand partway across the glass keeps its lateral position. */
  retract?:{at:number;exit:number}
}
const edge=(n:number)=>Math.max(0,Math.min(1,n))

/** Linear progress along the reach. The rig eases this only once. */
export function tapLift(f:HandsetTap){
  const start=f.from?.lift??0
  return edge(Math.min(start+(1-start)*f.phase/.47,Math.max(f.hover??0,(1-f.phase)/.45)))
}

/** Presentation time only. This is a gesture, not an input queue. The UI
 * responds immediately. A burst of taps can leave at most one target.
 * Stowing reverses an unfinished reach instead of touching the hip. */
export class HandsetTouch{
  current?:HandsetTap
  private next?:Touch
  private discarding=false
  get beforeContact(){return !!this.current&&!this.discarding&&(this.current.phase<.47||!!this.next)}
  point(x:number,y:number){
    if(!Number.isFinite(x)||!Number.isFinite(y))return
    const at={x:edge(x),y:edge(y)}
    if(this.current)this.next=at
    else this.current={...at,phase:0}
  }
  cancel(){
    this.next=undefined
    const f=this.current
    if(f&&!this.discarding){
      // The usual reverse path would slide across the previous button.
      // Rejoin the outgoing arc at the same height instead.
      if((f.from&&f.phase<.5)||(f.hover!==undefined&&f.phase>.55)){
        f.retract={at:f.phase,exit:1-.45*tapLift(f)}
        f.phase=f.retract.exit
      }
      delete f.hover
      this.discarding=true
    }
  }
  advance(seconds:number,reduced=false){
    const f=this.current
    if(!f)return
    if(reduced){
      this.next=undefined
      this.current=undefined
      this.discarding=false
      return
    }
    if(!(seconds>0))return
    // At low presentation rates leave a genuine contact sample. When
    // closing there is no need to wait for the finger to reach the glass.
    const dt=Math.min(.118,seconds),release=this.discarding
    const step=release?(f.phase<.5?-1:1)*dt/.436:dt/(this.next?.436:.62)
    const u=f.phase+step
    if(!release&&this.next&&f.phase>=.47){
      // First clear the glass. If the second click arrived after the
      // arm started to descend, resume at the actual height reached.
      const lift=f.hover??=tapLift(f)
      if(u>=.73){
        this.current={...this.next,phase:0,from:{x:f.x,y:f.y,lift}}
        this.next=undefined
        return
      }
    }
    if(u<=0||u>=1){
      this.current=this.next?{...this.next,phase:0}:undefined
      this.next=undefined
      this.discarding=false
    }else f.phase=!release&&f.phase<.47&&u>.55?.506:u
  }
}
