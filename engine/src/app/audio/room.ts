// SPDX-License-Identifier: MIT
import type {Bed} from '../../systems/acoustics'

export type Smooth=(param:AudioParam,value:number,time:number,rate?:number)=>void

// Two independent, deterministic diffuse tails. Convolver normalization
// varies with sample rate, so normalize the energy here. This is a synthetic
// response, not a claim to have recorded the building's impulse response.
function diffuse(c:BaseAudioContext){
  const rate=c.sampleRate,ir=c.createBuffer(2,Math.ceil(rate*.91),rate)
  let state=0x19b831
  for(let side=0;side<2;side++){
    const a=ir.getChannelData(side)
    let energy=0,low=0
    const soft=1-Math.exp(-2*Math.PI*4260/rate)
    for(let i=Math.floor(rate*.027);i<a.length;i++){
      const t=i/rate-.027
      state^=state<<13;state^=state>>>17;state^=state<<5
      low+=(state/2147483648-low)*soft
      const v=low*Math.min(1,Math.max(0,t*44))*Math.exp(-8.3*t)
      a[i]=v;energy+=v*v
    }
    const scale=1/Math.sqrt(energy)
    for(let i=0;i<a.length;i++)a[i]*=scale
  }
  return ir
}

/** Static delay taps avoid Doppler warble when probes change at an
 * opening. Blend their levels, direction and the diffuse field instead. */
export class Reflections{
  readonly input:GainNode
  private readonly taps:{volume:GainNode;side:StereoPannerNode}[]=[]
  private tail?:GainNode
  private readonly brightness:BiquadFilterNode
  constructor(private c:BaseAudioContext,private out:AudioNode,private set:Smooth){
    const mono=this.input=c.createGain()
    mono.channelCount=1;mono.channelCountMode='explicit'
    const floor=c.createBiquadFilter()
    floor.type='highpass';floor.frequency.value=84;floor.Q.value=-3
    this.brightness=c.createBiquadFilter()
    this.brightness.type='lowpass';this.brightness.Q.value=-3
    mono.connect(floor).connect(this.brightness)
    for(const seconds of [.0093,.0227,.0481,.0793]){
      const delay=c.createDelay(.1),side=c.createStereoPanner(),volume=c.createGain()
      volume.gain.value=0
      delay.delayTime.value=seconds
      this.brightness.connect(delay).connect(volume).connect(side).connect(out)
      this.taps.push({volume,side})
    }
  }
  private furnish(){
    const {c,out}=this
    const tail=this.tail=c.createGain(),ir=c.createConvolver()
    tail.gain.value=0
    ir.normalize=false
    ir.buffer=diffuse(c)
    this.brightness.connect(tail).connect(ir).connect(out)
  }
  bed(b:Bed,t:number){
    const room=b.field?.room??(b.inside?.6:0),close=b.field?.close??.35
    const direct=b.field?.early??(b.inside?.53:0),pan=b.field?.side??0
    const energy=b.under?.011:.012+.214*direct+.089*room
    const set=this.set
    set(this.brightness.frequency,3200+3290*close+740*room,t,.18)
    const reflected=room>.12&&!b.under
    if(reflected&&!this.tail)this.furnish()
    if(this.tail)set(this.tail.gain,reflected?room*(.374+.21*(1-close)):0,t,.21)
    for(let i=0;i<this.taps.length;i++){
      const {volume,side}=this.taps[i]
      const strength=i===0?.14+.74*close:i===1?.59:i===2?.56-.25*close:.5*room*(1-.6*close)
      const angle=i===0?pan*.9:i===1?-.59+.36*pan:i===2?.63+.34*pan:-.41
      set(volume.gain,energy*strength,t,.117)
      set(side.pan,angle,t,.09)
    }
  }
}
