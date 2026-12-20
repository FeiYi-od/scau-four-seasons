// SPDX-License-Identifier: MIT
// A source can only start once. Keep its downstream filters and envelopes
// for the next contact, after the entire previous sound has decayed.
type Layer={gain:GainNode;band?:BiquadFilterNode}

export class Voice{
  private readonly input:GainNode
  private readonly filter:BiquadFilterNode
  private readonly side:StereoPannerNode
  private readonly layers:Layer[]=[]
  private cursor=0
  available=0
  constructor(private c:BaseAudioContext,out:AudioNode,room?:AudioNode){
    this.input=c.createGain()
    this.filter=c.createBiquadFilter()
    this.filter.type='lowpass';this.filter.Q.value=-1.5
    this.side=c.createStereoPanner()
    this.input.connect(this.filter).connect(this.side).connect(out)
    if(room)this.side.connect(room)
  }
  position(pan:number,cutoff:number,gain:number,time:number){
    this.cursor=0
    this.side.pan.setValueAtTime(pan,time)
    this.filter.frequency.setValueAtTime(cutoff,time)
    this.input.gain.setValueAtTime(gain,time)
  }
  layer(){
    const i=this.cursor++
    if(!this.layers[i]){
      const gain=this.c.createGain()
      gain.connect(this.input)
      this.layers[i]={gain}
    }
    return this.layers[i]
  }
  noise(layer:Layer,q:number,time:number){
    if(!layer.band){
      const band=layer.band=this.c.createBiquadFilter()
      band.type='bandpass'
      band.Q.value=q
      band.connect(layer.gain)
    }else{
      // A buffer can start on the nearest sample, a fraction before
      // its automation event. Restore the fresh-node defaults there
      // while the previous source is already silent.
      const reset=Math.max(0,time-1/this.c.sampleRate)
      layer.band.Q.setValueAtTime(q,reset)
      layer.band.frequency.setValueAtTime(layer.band.frequency.defaultValue,reset)
      layer.gain.gain.setValueAtTime(layer.gain.gain.defaultValue,reset)
    }
    return layer.band
  }
  disconnect(){this.side.disconnect()}
}
