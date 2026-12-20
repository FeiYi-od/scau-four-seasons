// SPDX-License-Identifier: MIT
import type {Liquid} from '../../systems/acoustics'

const rate=24000,frames=14400

/** A low displacement followed by many independently damped droplets.
 * Each bubble has a short upward bend as the air pocket collapses.
 * Synthesized once per style and variation, never on every swim frame. */
export function swash({style,variation}:Liquid){
  const a=new Float32Array(frames),stroke=style==='stroke',small=style==='wade'
  const scale=small?.54:stroke?1.03:1
  let state=0x3bb3c71^(variation+5)*73561
  const random=()=>{state^=state<<13;state^=state>>>17;state^=state<<5;return (state>>>0)/4294967296}
  const sheet=(delay:number,length:number,cut:number,amount:number)=>{
    const first=Math.round(delay*scale*rate),size=Math.round(length*rate*scale)
    const fast=1-Math.exp(-2*Math.PI*cut/rate),slow=fast*.24
    let x=0,y=0,z=0
    for(let i=0;i<size;i++){
      const r=2*random()-1,t=i/size
      x+=fast*(r-x);y+=slow*(r-y);z+=fast*(x-y-z)
      a[i+first]+=z*amount*Math.min(1,t*(stroke?4.6:13.5))*(1-t)**2
    }
  }
  // A stroke pulls water for longer than a foot strike. Stagger one
  // deeper surge, spray and lift so the motion has a direction.
  sheet(0,.39,321,.933)
  sheet(.034,.32,1041,.37)
  if(stroke)sheet(.169,.35,629,.68)
  for(let n=0;n<7;n++)sheet(.026+.247*random(),.052+.119*random(),1540+2490*random(),.041+.071*random())
  const tau=2*Math.PI
  function bubble(at:number,hz:number,volume:number,rise:number,decay:number){
    const first=Math.round(at*scale*rate),bend=1-Math.exp(-1/(rate*decay*.64))
    const fall=Math.exp(-1/(rate*decay))
    let phase=0,k=0,gain=volume
    for(let i=first;i<frames&&gain>.00023;i++){
      phase+=tau*hz*(1+rise*k)/rate
      k+=bend*(1-k)
      a[i]+=Math.sin(phase)*gain*Math.min(1,(i-first)/19)
      gain*=fall
    }
  }
  // Entrained air at the hand or shoe is audible under the spray. Small
  // isolated drops fall back with a lighter, delayed burst.
  for(let n=0;n<(small?10:stroke?19:37);n++){
    const at=.018+random()**1.21*(stroke?.36:.24)
    const hz=184+954*random()**1.7
    bubble(at,hz,(.013+.079*random())*(1-hz/1700),.10+.27*random(),.005+.012*random())
  }
  for(let n=0;n<(small?24:stroke?83:122);n++){
    const at=.038+.444*random()**1.21,hz=885+4540*random()**1.48
    const volume=(.013+.049*random())*(1-hz/7820)*(1.16-at)
    bubble(at,hz,volume,.024+.134*random(),.002+.006*random())
  }
  let peak=.01
  for(const value of a)peak=Math.max(peak,Math.abs(value))
  for(let i=0;i<a.length;i++)a[i]*=(small?.67:stroke?.519:.71)/peak*Math.min(1,(a.length-i)/240)
  return a
}

export class WaterBank{
  private bank=new Map<string,AudioBuffer>()
  constructor(private c:BaseAudioContext){}
  read(liquid:Liquid){
    const key=liquid.style+liquid.variation
    let b=this.bank.get(key)
    if(!b){
      const pair=liquid.style==='stroke'
      b=this.c.createBuffer(pair?2:1,frames,rate)
      const left=b.getChannelData(0)
      left.set(swash(liquid))
      // The avatar sweeps both arms together. Keep the displacement in
      // phase, but scatter the bubbles differently on the two sides.
      if(pair){
        const right=b.getChannelData(1)
        right.set(swash({...liquid,variation:liquid.variation+4}))
        for(let i=0;i<frames;i++){
          const a=left[i],b=right[i]
          left[i]=.61*a+.24*b
          right[i]=.61*b+.24*a
        }
      }
      this.bank.set(key,b)
    }
    return b
  }
}
