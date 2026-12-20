// SPDX-License-Identifier: MIT
import type {Bed,Cue} from '../../systems/acoustics'
import {HZ} from '../../kernel/protocol'
import {canopyRate,groveVoice} from './wildlife'
import {dropRate,rainTrack} from './rain'
import type {Smooth} from './room'
import type {Sampler,SoundLoop} from './library'

type Voice={level:GainNode;side:StereoPannerNode}

export type Layer=(type:BiquadFilterType,hz:number,rate:number,offset:number,pan:number,out?:AudioNode)=>
  {level:GainNode;filter:BiquadFilterNode;side:StereoPannerNode;src:AudioBufferSourceNode}
export function breathe(c:BaseAudioContext,param:AudioParam,hz:number,depth:number){
  const lfo=c.createOscillator(),scale=c.createGain()
  lfo.frequency.value=hz;scale.gain.value=depth
  lfo.connect(scale).connect(param)
  lfo.start()
  return lfo
}

export class Landscape{
  private air
  private leaves
  private rain
  private scatter?:ReturnType<Landscape['drops']>
  private shower?:AudioBuffer[]
  private pool?:ReturnType<Landscape['water']>
  private day?:Voice[]
  private night?:Voice[]
  private local:GainNode
  private depth?:SoundLoop
  private shore?:SoundLoop
  private foliage?:SoundLoop
  private canopy?:Voice
  private lastBranch=-1
  private lastStartle=-Infinity
  constructor(private c:BaseAudioContext,private out:AudioNode,private layer:Layer,private set:Smooth,private samples?:Sampler){
    this.local=c.createGain()
    this.local.connect(out)
    const a=this.air=layer('lowpass',440,.779,1.21,-.33)
    breathe(c,a.filter.frequency,.169,99)
    this.leaves=layer('bandpass',1420,.914,.861,.56)
    breathe(c,this.leaves.filter.frequency,.234,447)
    this.rain=layer('lowpass',4100,1.093,.57,.19)
  }
  private drops(time:number,t:number){
    const {c}=this
    const buffers=this.shower??=[true,false].map(left=>{
      const data=rainTrack(left),b=c.createBuffer(1,data.length,dropRate)
      b.getChannelData(0).set(data)
      return b
    })
    const level=c.createGain(),filter=c.createBiquadFilter()
    this.set(level.gain,0,t)
    filter.type='lowpass';filter.Q.value=-2
    level.connect(filter).connect(this.out)
    const sources=buffers.map((buffer,i)=>{
      const src=c.createBufferSource(),p=c.createStereoPanner()
      p.pan.value=i?.72:-.74
      src.buffer=buffer;src.loop=true
      src.connect(p).connect(level)
      src.start(t,time%buffer.duration)
      return src
    })
    return {level,filter,sources}
  }
  private water(){
    const {layer,c,out}=this
    const current=layer('bandpass',459,.532,1.744,-.094)
    const bank=layer('bandpass',684,.595,.241,.2)
    const swell=c.createGain()
    const ripples=layer('bandpass',2047,.644,1.192,-.17,swell)
    // Two irregular swells, independent of a swimmer's stroke rhythm.
    swell.connect(out)
    const sources=[current.src,bank.src,ripples.src,breathe(c,swell.gain,.397,.29),
      breathe(c,swell.gain,.711,.17),breathe(c,bank.filter.frequency,.372,191)]
    const waterSide=c.createStereoPanner()
    waterSide.connect(out)
    return {current,bank,ripples,sources,waterSide}
  }
  private voices(night:boolean,time:number,t:number){
    const {c,out}=this
    return [true,false].map(near=>{
      const src=c.createBufferSource(),level=c.createGain(),side=c.createStereoPanner()
      const data=groveVoice(night,near),buffer=c.createBuffer(1,data.length,canopyRate)
      buffer.getChannelData(0).set(data)
      src.buffer=buffer;src.loop=true
      // A time change can seek into the middle of a call. Use the same
      // fade as other bed changes even for the first entry to this layer.
      this.set(level.gain,0,t)
      src.connect(level).connect(side).connect(near?this.local:out)
      src.start(t,time%buffer.duration)
      return {level,side}
    })
  }
  /** Only a nearby, sudden event can disturb the closer layer. The far
   * chorus, water and wind continue without speech-like ducking. */
  react(cue:Cue,t:number){
    if(cue.occluded||cue.distance>9||t-this.lastStartle<.65)return
    const level=cue.label==='vehicle.bell'?.67:
      cue.label==='vehicle.impact'||cue.label==='water.entered'?.76:
      cue.label==='body.impact'&&cue.parts.some(p=>p.level>.39)?.35:0
    if(level*cue.gain<.14)return
    const g=this.local.gain
    this.lastStartle=t
    g.cancelScheduledValues(t)
    g.setTargetAtTime(1-Math.min(.88,level*cue.gain),t+.035,.085)
    g.setTargetAtTime(1,t+.74,1.05)
  }
  bed(b:Bed,f:number,t:number){
    const set=this.set,k=b.field,bank=k?.bank??0,side=k?.bankSide??0,flow=k?.flow??0
    const dry=f*(b.under?0:b.inside?.12:1)
    const day=k?.day??1,life=dry*(k?.wildlife??0)*(1-.91*b.rain)
    const outdoor=b.under?.11:b.swimming?.53:1
    if(life>.004)this.foliage??=this.samples?.loop('foliage',t,this.out)
    if(this.foliage){
      set(this.foliage.level.gain,life*b.wind*.81,t,.53)
      set(this.foliage.src.playbackRate,.75+4.36*b.wind+.056*Math.sin(b.tick/418),t,.36)
    }
    set(this.air.level.gain,f*b.wind*.59*outdoor,t,.261)
    set(this.leaves.level.gain,f*b.wind*(.063+.19*b.rain+.036*day)*outdoor,t,.311)
    // The far wash and discrete drops attenuate separately under cover.
    // Keep some roof sound while removing the close, bright attacks.
    const rain=b.rain
    set(this.rain.level.gain,f*(b.inside?.047:.035)*rain,t,.192)
    set(this.rain.filter.frequency,b.inside?674:2530,t,.176)
    if(rain>.001)this.scatter??=this.drops(b.tick/HZ,t)
    if(this.scatter){
      const {level,filter,sources}=this.scatter
      const exposed=b.inside?.064:.164-.042*(k?.early??0)
      set(level.gain,f*exposed*Math.sqrt(rain)*(1-.19*(b.motion??0)),t,.168)
      set(filter.frequency,b.inside?872:6310,t,.112)
      if(!rain){
        for(const src of sources)src.stop(t+1.28)
        this.scatter=undefined
      }
    }
    if(b.under)this.depth??=this.samples?.loop('depth',t,this.out)
    if(this.depth){
      set(this.depth.level.gain,b.under?f*(.194+.079*b.current):0,t,.12)
      set(this.depth.src.playbackRate,.92+.22*b.current,t,.175)
      if(!b.under){
        this.depth.src.stop(t+.87)
        this.depth=undefined
      }
    }
    const near=bank>0||b.current>0
    if(near&&!this.pool)this.pool=this.water()
    if(this.pool){
      const q=this.pool
      this.shore??=this.samples?.loop('shore',t,q.waterSide)
      if(this.shore){
        set(this.shore.level.gain,dry*(bank*.094+b.current*.02),t,.33)
        set(this.shore.src.playbackRate,.754+.123*flow+.097*Math.sin(b.tick/347),t,.33)
      }
      const wash=outdoor*(this.shore?.36:1)
      set(q.current.level.gain,f*(b.under?.071:.036)*b.current,t,.097)
      set(q.bank.level.gain,dry*bank*(.047+.028*flow)*wash,t,.31)
      set(q.ripples.level.gain,dry*bank*(.014+.022*flow+.01*b.rain)*wash,t,.28)
      set(q.waterSide.pan,.69*side,t,.18)
      set(q.bank.side.pan,.86*side,t,.14)
      set(q.ripples.side.pan,.62*side-.22,t,.15)
      if(!near){
        for(const s of q.sources)s.stop(t+1.9)
        this.shore?.src.stop(t+1.9)
        this.shore=undefined
        this.pool=undefined
      }
    }
    const birds=this.samples?.library.group('canopy')
    if(day*life>.002&&!birds)this.day??=this.voices(false,b.tick/HZ,t)
    if((1-day)*life>.002)this.night??=this.voices(true,b.tick/HZ,t)
    // Independent bearings for the two banks of voices. The feet and
    // wheels of a moving listener affect the closest calls first.
    const yaw=b.bearing??0,motion=b.motion??0
    // Bias the nearer calls toward an exposed bank and away from nearby
    // walls. These bearings come from the listener's cached observations.
    const bankPan=.34*bank,wallPan=.19*(k?.early??0)
    const direction=(pan:number)=>pan*(1-bankPan-wallPan)+bankPan*side-wallPan*(k?.side??0)
    if(birds){
      // Irregular call windows in world time. Two listeners at the
      // same place hear the same flock without a looping wall of birds.
      const window=Math.floor(b.tick/(HZ*3.94)),seed=Math.imul(window+181,0x9e3779b1)>>>0
      if(day*life>.015&&window!==this.lastBranch&&b.tick/HZ-window*3.94>.214+(seed%187)*.008){
        this.lastBranch=window
        if(!this.canopy){
          const level=this.c.createGain(),side=this.c.createStereoPanner()
          level.connect(side).connect(this.local)
          this.canopy={level,side}
        }
        if((seed>>>9)%7!==0){
          const buffer=this.samples!.read({group:'canopy',gain:1},seed)
          if(buffer){
            const src=this.c.createBufferSource()
            src.buffer=buffer;src.playbackRate.value=.94+.002*((seed>>>12)%57)
            src.connect(this.canopy.level);src.start(t)
          }
        }
      }
      if(this.canopy){
        const bearing=1.7+.71*(this.lastBranch%8)
        set(this.canopy.side.pan,direction(.72*Math.sin(yaw+bearing)),t,.18)
        set(this.canopy.level.gain,.051*day*life*(1-.46*motion),t,.23)
      }
    }
    if(this.day){
      const [a,b]=this.day
      set(a.level.gain,birds?0:.0134*day*life*(1-.34*motion),t,.69)
      set(b.level.gain,birds?0:.0077*day*life,t,.87)
      set(a.side.pan,direction(.69*Math.sin(yaw+1.29)),t,.13)
      set(b.side.pan,.49*Math.sin(yaw-1.76),t,.17)
    }
    if(this.night){
      const [a,b]=this.night
      set(a.level.gain,.0111*(1-day)*life*(1-.54*motion),t,.49)
      set(b.level.gain,.0092*(1-day)*life,t,.83)
      set(a.side.pan,direction(.54*Math.sin(yaw-.87)),t,.13)
      set(b.side.pan,.41*Math.sin(yaw+2.18),t,.16)
    }
  }
}
