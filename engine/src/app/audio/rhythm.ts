// SPDX-License-Identifier: MIT
import {HZ} from '../../kernel/protocol'
import {seconds,type Deck} from '../../systems/rhythm/session'
import {tunes,type Song} from '../../systems/rhythm/songs'

// Original arrangements, no samples or remote media. Each voicing has its own
// bass octave, chord tones and high melody. The eighth-note grid is shared
// with the authoritative chart, including rests, chords and sustained hits.
const voices={
  lagoon:[
    [41,57,60,64,67],[40,55,59,62,67],[38,53,57,60,64],[36,52,55,59,62],
    [41,57,60,64,67],[43,55,59,62,65],[45,57,60,64,67],[43,55,59,62,67],
    [41,57,60,64,67],[38,53,57,60,64],[43,55,59,62,65],[36,52,55,59,62]
  ],
  soda:[
    [38,53,57,60,64],[43,53,59,62,64],[40,55,59,62,67],[45,55,61,64,69],
    [38,53,57,60,64],[43,53,59,62,64],[36,52,55,59,62],[40,55,59,62,67],
    [41,57,60,64,67],[40,55,59,62,67],[45,55,60,64,67],[38,53,57,60,65],
    [43,53,59,62,64],[40,55,59,62,67],[45,55,60,64,67],[38,53,57,60,64]
  ],
  orbit:[
    [42,54,57,61,64],[38,54,57,61,64],[45,57,61,64,68],[40,56,59,62,66],
    [42,54,57,61,64],[38,54,57,61,64],[47,54,57,59,62],[37,53,56,59,61],
    [38,54,57,61,64],[40,56,59,62,66],[42,54,57,61,64],[45,57,61,64,68],
    [47,54,57,59,62],[38,54,57,61,64],[40,56,59,62,66],[37,53,56,59,61],
    [42,54,57,61,64],[45,57,61,64,68],[40,56,59,62,66],[42,54,57,61,64]
  ]
}
type Timbre='kick'|'clap'|'hat'|'pluck'|'chime'|'keys'|'bass'|'lead'|'click'
type Sound=[part:Timbre,pitch:number,at:number,level:number,pan:number]

// Score time is measured from "play", not from AudioContext construction.
// Exported separately so a headless renderer can use identical arrangements.
export function arrange(id:Song){
  const chart=tunes[id],beat=chart.beat,funk=id==='soda',club=id==='orbit'
  const events:Sound[]=[]
  const add=(part:Timbre,midi:number,b:number,level:number,pan=0)=>events.push([part,midi,b*beat,level,pan])
  for(let i=0;i<4;i++)add('click',i===3?84:77,i,.105)
  const melody=[[4,2,3,1,3,4,2,1],[2,3,4,3,2,1,3,2],[1,3,2,4,4,3,2,3],[3,4,2,1,3,2,1,4]]
  for(const [index,c] of voices[id].entries()){
    const fill=index%4===3,last=index===voices[id].length-1
    for(let j=0;j<8;j++){
      const b=4+4*index+j*.5
      if(last&&j>4)break
      if(j===0||j===4||club&&j===2||funk&&j===3||fill&&j===7)add('kick',60,b,.31)
      if(j===2||j===6)add('clap',59,b,.215,.06)
      if(j%2||club||fill)add('hat',j%2?63:57,b,j%2?.078:.039,j%2?.39:-.35)
      if(fill&&j===7)add('hat',68,b+.25,.05,.42)
      if(j===0||j===4||j===7&&!fill||funk&&j===3||club&&j%2)
        add('bass',c[0]+(j===3||j===7?12:0),b+(j===0?.014:0),.193)
      if(j===0||j===(funk?3:5)||club&&j===7){
        for(let k=1;k<c.length;k++)
          add('keys',c[k],b+.009*k,k===4?.059:.079,k%2?.38:-.38)
      }
      if(j%2&&(index>3||funk||club))add('pluck',c[1+((j+index)%4)]+12,b,.064,j%4===3?-.6:.6)
    }
  }
  const accents=new Set<number>()
  for(const n of chart.notes){
    if(accents.has(n.at))continue
    accents.add(n.at)
    const b=n.at/beat,i=Math.round((b-4)*2),bar=Math.floor(i/8)
    const c=voices[id][bar],key=melody[(bar+Math.floor(bar/4))%4][i%8]
    const note=c[key]+12
    add(club?'lead':funk?'pluck':'chime',note,b,.159,n.lane<4?.17:-.17)
    add('pluck',note,b+.75,.05,n.lane<4?-.36:.36)
    if(n.length)add('chime',c[4]+12,b+.5,.088)
  }
  const last=voices[id].at(-1)!
  for(let j=0;j<4;j++)add('chime',last[j+1]+12,4+4*voices[id].length+j/6,.096,j%2?.3:-.3)
  return events.sort((a,b)=>a[2]-b[2])
}

function instrument(c:BaseAudioContext,part:Timbre){
  const rate=24000,length=part==='hat'||part==='click'?.14:part==='clap'?.29:part==='kick'?.49:1.65
  const buffer=c.createBuffer(1,Math.ceil(length*rate),rate),out=buffer.getChannelData(0)
  const tau=2*Math.PI,s=Math.sin,e=Math.exp,freq=part==='bass'?65.4064:part==='keys'?261.6256:523.251
  let seed=8312,prev=0
  for(let i=0;i<out.length;i++){
    const t=i/rate,x=t*tau*freq
    seed=(Math.imul(1664525,seed)+1013904223)>>>0
    const white=seed/2147483648-1,high=white-prev
    let y=0
    switch(part){
      case 'kick': y=s(tau*(48*t+2.7*(1-e(-52*t))))*e(-9.5*t)+.22*high*e(-190*t);break
      case 'clap': y=(.6*white+.18*high)*e(-20*t)*(.64+.47*Math.cos(375*t))+.21*s(1138*t)*e(-34*t);break
      case 'hat': y=(.66*high+.14*s(27368*t)+.13*s(37561*t))*e(-51*t);break
      case 'click': y=(s(x)+.24*s(2.21*x))*e(-42*t);break
      case 'bass': y=(s(x)+.31*s(2*x)+.13*s(3*x))*e(-6*t)*(1-e(-120*t));break
      case 'keys': y=(.54*s(x)+.28*s(x*1.004)+.2*s(2*x)*e(-5*t)+.11*s(3*x))*e(-3.4*t)*(1-e(-65*t));break
      case 'chime': y=(.79*s(x)+.19*s(2.006*x)+.28*s(3.016*x)*e(-12*t))*e(-4.7*t);break
      case 'pluck': y=(s(x+.79*s(x*2)*e(-10*t))+.3*s(2*x))*e(-9*t);break
      case 'lead': y=(.55*s(x)+.39*s(.994*x)+.26*s(x*2)+.19*s(x*3))*e(-6*t);break
    }
    out[i]=y*Math.min(1,(length-t)*52,t*700)
    prev=white
  }
  return buffer
}
const base=(p:Timbre)=>p==='bass'?36:p==='keys'||p==='hat'||p==='clap'||p==='kick'?60:72

// Capture just the transport and recent responses, never the whole score,
// world snapshot, or a reference to an evolving round.
export function musicFrame(d:Deck|undefined,tick:number){
  if(!d)return
  const r=d.round
  return {opened:d.opened,round:r?.cause,song:d.songs[d.index],elapsed:r?seconds(r,tick):0,
    phase:r?r.paused?'paused':r.finished?'result':'live':'preview',
    full:r?.misses===0,recent:r?.recent}
}
export type MusicFrame=ReturnType<typeof musicFrame>

/** Short look-ahead avoids frame quantisation. A background tab, load or
 * simulation hitch can rejoin the song, never replay a queue of stale hits. */
export class RhythmBand{
  private bank=new Map<Timbre,AudioBuffer>()
  private sheet=new Map<Song,Sound[]>()
  private mix?:GainNode
  private playing?:number
  private deck?:number
  private song?:Song
  private phase=''
  private music:Sound[]=[]
  private cursor=0
  private epoch=0
  private last=-1
  constructor(private c:BaseAudioContext,private output:AudioNode){}
  private fade(now:number){
    this.mix?.gain.setTargetAtTime(0,now,.009)
    this.mix=undefined
  }
  stop(now=this.c.currentTime){
    this.fade(now)
    this.phase='';this.deck=undefined;this.playing=undefined;this.last=-1
    this.cursor=0;this.song=undefined
  }
  private play(part:Timbre,pitch:number,time:number,level:number,pan=0){
    const c=this.c
    let buffer=this.bank.get(part)
    if(!buffer){buffer=instrument(c,part);this.bank.set(part,buffer)}
    const src=c.createBufferSource(),g=c.createGain()
    src.buffer=buffer;src.playbackRate.value=2**((pitch-base(part))/12)
    g.gain.value=level
    src.connect(g)
    if(pan){
      const p=c.createStereoPanner();p.pan.value=pan
      g.connect(p).connect(this.mix!)
    }else g.connect(this.mix!)
    src.start(time)
  }
  update(frame:MusicFrame,tick:number,now=this.c.currentTime){
    if(!frame){if(this.deck!==undefined)this.stop(now);return}
    const {opened,round,song,phase,elapsed,recent}=frame,chart=tunes[song]
    const jump=phase==='live'&&Math.abs(now-this.epoch-elapsed)>.075
    if(opened!==this.deck||song!==this.song||round!==this.playing||phase!==this.phase||jump){
      this.fade(now)
      this.phase=phase;this.deck=opened;this.song=song;this.playing=round
      this.cursor=0;this.last=recent?.at(-1)?.tick??-1
      if(phase==='paused')return
      this.mix=this.c.createGain()
      this.mix.gain.value=phase==='preview'?.51:.94
      this.mix.connect(this.output)
      if(!this.sheet.has(song))this.sheet.set(song,arrange(song))
      this.music=this.sheet.get(song)!
      if(phase==='result'){
        const tones=frame.full?[64,67,72,76,79]:[62,65,69,72]
        tones.forEach((m,i)=>this.play('chime',m,now+.079*i,.12))
        return
      }
      if(phase==='preview'){
        // Four bars from this record, not a permanent lobby soundtrack.
        const at=4*chart.beat
        this.epoch=now+.35-at
        this.play('chime',voices[song][0][1]+12,now,.103)
        this.mix.gain.setTargetAtTime(0,now+.35+15*chart.beat,.32)
        while(this.music[this.cursor]?.[2]<at)this.cursor++
      }else this.epoch=now-elapsed
    }
    if(phase==='paused'||phase==='result')return
    const limit=phase==='preview'?20*chart.beat:chart.duration
    while(this.cursor<this.music.length){
      const [part,midi,offset,level,pan]=this.music[this.cursor]
      const time=this.epoch+offset
      if(time>now+.27||offset>=limit)break
      this.cursor++
      if(time>=now-.055)this.play(part,midi,Math.max(now,time),level,pan)
    }
    // A small dry return, once per locally resolved strike, separate from
    // the recorded arrangement. Chords produce two tactile transients.
    if(!recent?.length||this.last>=recent.at(-1)!.tick)return
    for(const h of recent){
      if(h.tick>this.last&&h.grade!=='miss'&&tick-h.tick<HZ*.12)
        this.play('click',h.grade==='perfect'?88:81,now,.085,h.lane<4?.33:-.33)
    }
    this.last=recent.at(-1)!.tick
  }
}
