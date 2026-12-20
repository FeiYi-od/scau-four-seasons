// SPDX-License-Identifier: MIT
import {clamp} from '../../kernel/math'
import type {MotorBed} from '../../systems/acoustics'
import {type Layer} from './landscape'
import type {Smooth} from './room'

/** Two firing orders and a filtered intake bed. All oscillators stay
 * phase-continuous through throttle changes and gear shifts. Their common
 * panner lives on the vehicle, not the player who may have jumped off. */
export class Combustion{
  private block
  private exhaust
  private intake
  private source:AudioScheduledSourceNode[]
  constructor(c:BaseAudioContext,out:AudioNode,layer:Layer,private set:Smooth,t:number){
    const partials=(levels:number[],hz:number)=>{
      const osc=c.createOscillator(),gain=c.createGain()
      gain.gain.value=0
      osc.setPeriodicWave(c.createPeriodicWave(new Float32Array(levels.length),Float32Array.from(levels)))
      osc.frequency.value=hz
      osc.connect(gain).connect(out);osc.start(t)
      return {osc,gain}
    }
    this.block=partials([0,.09,.54,.22,.93,.13,.58,.08,.341,.19,.069,.12,.078,.033,.051,.039],31)
    this.exhaust=partials([0,.36,.07,.13,.044,.41,.027,.16,.178,.046,.035,.09,.012,.026,.049,.03,.021],47)
    this.intake=layer('bandpass',277,.53,.413,.09,out)
    this.source=[this.block.osc,this.exhaust.osc,this.intake.src]
  }
  stop(t:number){for(const src of this.source)src.stop(t+.85)}
  bed(m:MotorBed|undefined,gain:number,t:number){
    const set=this.set
    if(!m){
      set(this.block.gain.gain,0,t,.094)
      set(this.exhaust.gain.gain,0,t,.092)
      set(this.intake.level.gain,0,t,.107)
      return
    }
    const rev=clamp((m.rpm-(m.heavy?630:745))/(m.heavy?1630:3100))
    const f0=m.rpm/60*(m.heavy?3:2)
    const knock=gain*(.64+rev*.34+m.load*.65)
    set(this.block.osc.frequency,f0,t,.033)
    set(this.exhaust.osc.frequency,f0*1.5014,t,.049)
    set(this.block.gain.gain,knock*(m.heavy?.037:.028),t,.046)
    set(this.exhaust.gain.gain,knock*(m.inside?.014:.022),t,.062)
    set(this.intake.filter.frequency,226+rev*247+m.load*86,t,.077)
    set(this.intake.level.gain,gain*(.012+rev*.026+m.load*.032),t,.067)
  }
}
