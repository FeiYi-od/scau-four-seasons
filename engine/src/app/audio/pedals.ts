// SPDX-License-Identifier: MIT
import {clamp} from '../../kernel/math'
import type {Bed} from '../../systems/acoustics'
import type {Layer} from './landscape'
import type {Smooth} from './room'

/** A modulator, not an audible loop. Each cycle is a slightly different
 * excitation of a stationary metal resonance. Wheel speed therefore changes
 * the timing of the clicks without tuning the metal like an electric motor.
 * Only three control buffers are needed, even at high cadence. */
function modulator(c:BaseAudioContext,output:AudioParam,kind:'links'|'pawls'|'pressure',t:number){
  const rate=8000,grain=320
  const pressure=kind==='pressure',ratchet=kind==='pawls',count=pressure?4:ratchet?37:29
  const values=c.createBuffer(1,count*grain,rate),data=values.getChannelData(0)
  for(let j=0;j<count;j++){
    const stress=.8+.16*Math.cos(2*Math.PI*j/(pressure?2:7))+.06*Math.sin(19.47*j)
    const delay=.073+.028*Math.sin(2.73*j)
    for(let i=0;i<grain;i++){
      const phase=i/grain,x=Math.max(0,phase-delay),tail=Math.max(0,x-.141)
      const attack=(1-Math.exp(-x*92))*Math.exp(-x*(ratchet?15:8))
      const echo=(1-Math.exp(-tail*71))*Math.exp(-tail*12)
      data[j*grain+i]=pressure?.66+.34*stress*Math.sin(phase*Math.PI)**2:
        ratchet?stress*(attack+.25*echo):.104+stress*(attack+.36*echo)
    }
  }
  const node=c.createBufferSource()
  node.buffer=values;node.loop=true;node.playbackRate.value=0
  node.connect(output);node.start(t)
  return {node,step:grain/rate}
}

/** Shared hub and chain on the bicycle bus. The optional pedals spec is the
 * sole selector. Tooth counts are timbre choices, never simulation inputs. */
export class PedalTrain{
  private links
  private pawls
  private pressure
  private chain:GainNode
  private hub:GainNode
  private push
  private sources:AudioScheduledSourceNode[]
  private stand=false
  private rolling=false
  private loaded=false
  private lastStrike=-Infinity
  constructor(c:BaseAudioContext,bike:AudioNode,layer:Layer,private set:Smooth,t:number){
    const quiet=()=>{const g=c.createGain();g.gain.value=0;return g}
    const metal=(mask:AudioNode,dest:GainNode,hz:number,q:number)=>{
      const band=c.createBiquadFilter()
      band.type='bandpass';band.frequency.value=hz;band.Q.value=q
      mask.connect(band).connect(dest)
    }
    const link=quiet(),pawl=quiet(),stress=quiet()
    this.chain=quiet();this.hub=quiet()
    // Independent, band-limited grains eliminate the repeating pitch one
    // would hear if the actual samples sped up with the rear sprocket.
    const running=layer('bandpass',1570,.944,.287,.115,link)
    const bearing=layer('bandpass',2970,.914,.653,.035,pawl)
    running.level.gain.value=1;bearing.level.gain.value=1
    this.links=modulator(c,link.gain,'links',t)
    this.pawls=modulator(c,pawl.gain,'pawls',t)
    this.pressure=modulator(c,stress.gain,'pressure',t)
    link.connect(stress)
    metal(stress,this.chain,1032,1.52)
    metal(stress,this.chain,2370,8.73)
    metal(pawl,this.hub,1825,5.32)
    metal(pawl,this.hub,3150,11.83)
    this.chain.connect(bike);this.hub.connect(bike)
    this.push=layer('bandpass',515,.795,.381,-.117,bike)
    this.sources=[running.src,bearing.src,this.links.node,this.pawls.node,this.pressure.node,this.push.src]
  }
  stop(t:number){for(const node of this.sources)node.stop(t+.85)}
  private strike(t:number,level:number,hz:number,duration:number){
    if(t-this.lastStrike<.215)return
    this.lastStrike=t
    const {filter,level:tap}=this.push
    filter.frequency.cancelScheduledValues(t)
    filter.frequency.setValueAtTime(hz,t)
    filter.frequency.exponentialRampToValueAtTime(hz*.43,t+duration)
    tap.gain.cancelScheduledValues(t)
    tap.gain.setValueAtTime(0,t)
    tap.gain.linearRampToValueAtTime(level,t+.006)
    tap.gain.exponentialRampToValueAtTime(.0001,t+duration)
    tap.gain.linearRampToValueAtTime(0,t+duration+.004)
  }
  bed(b:Bed,gain:number,t:number){
    const k=b.rolling,p=k?.pedals
    // Suppress aliasing when authors use unusually small wheels. This only
    // bounds the modulation bandwidth; physical rates are left intact.
    const alive=gain>0&&!!p,revs=alive?Math.min(k.turns,7):0
    const crank=alive?Math.min(Math.abs(p.crank),5):0,hub=alive?Math.min(p.hub,6):0
    const set=this.set
    // Soft stops preserve chain phase during a coast. The pawls have their
    // own clock, including when a rider has jumped off a moving bicycle.
    set(this.links.node.playbackRate,crank?18*revs*this.links.step:0,t,.019)
    set(this.pressure.node.playbackRate,2*crank*this.pressure.step,t,.019)
    set(this.pawls.node.playbackRate,22*hub*this.pawls.step,t,.018)
    const moving=clamp(revs/.53),light=clamp(revs/3.65)
    const torque=p&&p.crank>0?.75+.22*k.load:.57
    set(this.chain.gain,crank?gain*torque*moving*(.162+.143*light):0,t,.027)
    set(this.hub.gain,hub?gain*moving*(.188+.234*light)*(p?.rear?1:.58):0,t,.021)
    if(!alive||k.coast||!p.ground){
      this.stand=false;this.rolling=false;this.loaded=false
      return
    }
    // A grounded start, catch after rolling, and shoe touching down. Each
    // fires at most once per transition. Tiny stop/start speed noise cannot
    // pump the shoe sound, nor can a released or airborne vehicle trigger it.
    if(this.rolling&&b.speed<.08){
      this.strike(t,gain*.142,682,.147)
      this.rolling=false
    }
    if(this.stand&&p.crank>0&&b.speed>.073&&b.speed<1.4){
      this.strike(t,gain*.16,891,.128)
      this.stand=false
    }else if(this.rolling&&p.crank>0&&!this.loaded&&b.speed>.95){
      this.strike(t,gain*.101,1547,.055)
    }
    if(b.speed<.043)this.stand=true
    if(b.speed>.92){this.rolling=true;this.stand=false}
    this.loaded=p.crank>0
  }
}
