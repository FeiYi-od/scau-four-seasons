// SPDX-License-Identifier: MIT
import type {Vec} from '../content/schema'
import {isCircuit} from './circuit'
import {CircuitGame} from './circuitGame'
import {startRelay,leaveRelay,playRelay,toss} from './disc'
import {RATE,type RoomActor,type Say} from './types'
import {courseOf,courses,gateHalf} from './courses'
import {festivalKind,rounds} from './festival'
import {beginFestival,festivalDrop,playFestival,serve} from './festivalGame'
import {atStart,beds,bloomRadius,grove,horizontal,leader,outings,progress,pulses,radius,
  tagRange,target,trafficLight,validLane,type Party,type PartyInput} from './party'

/** Gather on foot. Only the room can accept a start, a move or a score. */
export class PartyGame{
  state?:Party
  private race?:CircuitGame
  private serial=0
  private lastTick=0
  private held=0
  private contacts=new Set<number>()
  private feet:Vec[]=[]
  private pauseFeet?:Vec[]
  private previous=new Map<string,{tick:number;p:Vec}>()
  constructor(private people:Map<string,RoomActor>,private away:Set<string>,private say:Say){}
  playing(id:string){return !!this.state?.players.includes(id)}
  private phase(s:Party,phase:Party['phase'],tick:number,seconds:number){
    s.phase=phase;s.at=tick;s.until=tick+RATE*seconds;s.ready=[]
    delete s.paused
  }
  private open(kind:Party['kind'],players:string[],tick:number,course?:number){
    this.race=undefined
    this.held=0;this.contacts.clear();this.previous.clear();this.feet=[];this.pauseFeet=undefined
    this.state={key:++this.serial,kind,...(course!==undefined&&{course}),phase:'offer',players,ready:[],at:tick,until:tick+65*RATE,
      stage:0,score:players.map(()=>0),seed:Math.floor(Math.random()*65536)}
  }
  /** An offline heat already has its roster. Use the same start boxes,
   * countdown, inputs and scoring without going through invitations. */
  startLocal(kind:Party['kind'],tick:number,course?:number,rematch?:Party){
    const players=[...this.people.keys()]
    if(!players.some(id=>this.people.get(id)?.bot))throw Error('缺少校内同伴')
    this.open(kind,players,tick,course)
    const s=this.state!
    this.phase(s,'gather',tick,32)
    if(rematch){
      s.key=this.serial=rematch.key+1
      if(isCircuit(kind))s.seed=(s.seed&65534)|((rematch.seed&1)^1)
    }
    return s
  }
  private end(message=''){
    this.race=undefined
    this.state=undefined;this.previous.clear();this.feet=[];this.pauseFeet=undefined;this.contacts.clear()
    if(message)this.say('line',message)
  }
  drop(id:string){
    const s=this.state
    if(!s||!s.players.includes(id))return
    if(s.phase==='offer'&&id!==s.players[0]){
      s.players=s.players.filter(p=>p!==id);s.score.pop()
      if(s.players.length<2)s.until=s.at+65*RATE
    }else if(s.phase==='live'&&s.players.length>2){
      // Preserve the others' turns and scores. All per-seat arrays must
      // shrink together; a joining visitor can never take over a score.
      const i=s.players.indexOf(id),before=s.players[leader(s)],rank=s.score[i]
      s.players.splice(i,1);s.score.splice(i,1)
      s.back?.splice(i,1);s.outside?.splice(i,1);s.passed?.splice(i,1)
      this.race?.drop(s,i)
      this.feet.splice(i,1);this.pauseFeet?.splice(i,1)
      this.previous.delete(id);this.held=0
      if(s.kind==='bloom'&&s.players[leader(s)]!==before)delete s.called
      if(s.kind==='still'&&rank)s.score=s.score.map(k=>k>rank?k-1:k)
      if(festivalKind(s.kind)){
        festivalDrop(s,i,s.paused??Math.max(this.lastTick,s.at))
        if(s.kind==='chairs'&&s.stage>=rounds)this.phase(s,'over',this.lastTick,35)
      }
      else if(s.kind==='disc')leaveRelay(s,i,s.paused??Math.max(this.lastTick,s.at))
      else if(s.carrier!==undefined){
        if(s.carrier===i)s.carrier=i%s.players.length
        else if(s.carrier>i)s.carrier--
        this.resetContacts(s)
      }
    }else this.end(s.phase==='over'?'':'这局散了，随时可以再约。')
  }
  handle(id:string,v:PartyInput,tick:number){
    const s=this.state
    if(v.act==='ask'){
      if(!s)this.open(v.kind,[id],tick,v.course)
      return
    }
    if(!s||v.key!==s.key)return
    if(v.act==='drop'){this.drop(id);return}
    if(s.paused!==undefined||s.players.some(p=>this.away.has(p))||tick>=s.until)return
    const a=this.people.get(id)!
    if(v.act==='join'&&s.phase==='offer'&&!this.playing(id)&&s.players.length<(s.kind==='tandem'?2:6)){
      s.players.push(id);s.score.push(0)
      if(s.players.length===2)s.until=tick+7*RATE
      return
    }
    if(!this.playing(id))return
    if(v.act==='drive'&&(s.phase==='live'||s.phase==='count'))this.race?.input(s.players.indexOf(id),v,tick)
    if(v.act==='here'&&s.phase==='gather'&&atStart(a,s)&&!s.ready.includes(id))s.ready.push(id)
    if(v.act==='serve'&&s.phase==='live'&&v.stage===s.stage){
      serve(s,a,tick)
      if(tick>=s.until)this.phase(s,'over',tick,35)
    }
    if(v.act==='toss'&&s.kind==='disc'&&s.phase==='live')toss(s,a,v.turn,tick)
    if(v.act==='signal'&&s.phase==='live'&&s.kind==='bloom'&&v.stage===s.stage&&s.players[leader(s)]===id)s.called=true
    if(v.act==='again'&&s.phase==='over'&&!s.ready.includes(id)){
      s.ready.push(id)
      if(s.ready.length===s.players.length){
        const course=s.course===undefined?undefined:(s.course+1)%courses.length
        this.open(s.kind,[...s.players.slice(1),s.players[0]],tick,course)
        if(this.state&&isCircuit(s.kind))this.state.seed=(this.state.seed&65534)|((s.seed&1)^1)
      }
    }
  }
  /** Freeze relative deadlines once, without sending a new deadline each tick. */
  private waiting(s:Party,tick:number){
    if(s.players.some(id=>this.away.has(id))){
      if(s.paused===undefined){
        s.paused=tick
        this.race?.clear()
        if(s.phase==='live'&&s.kind==='still')this.pauseFeet=s.players.map(id=>[...this.people.get(id)!.p])
        this.held=0
      }
      return true
    }
    if(s.paused!==undefined){
      const gap=tick-s.paused
      s.until+=gap;s.at+=gap
      if(s.next!==undefined)s.next+=gap
      if(s.safe)s.safe+=gap
      if(s.flipped!==undefined)s.flipped+=gap
      if(s.relay){
        s.relay.readyAt+=gap
        if(s.relay.shot){s.relay.shot.start+=gap;s.relay.shot.end+=gap}
      }
      if(s.outside)s.outside=s.outside.map(t=>t?t+gap:0)
      if(this.pauseFeet&&s.back){
        // A pause is not a green light. Do not let a runner win just by
        // sprinting while the other participant is reconnecting.
        for(const [i,p] of this.pauseFeet.entries()){
          const at=progress(p,s),now=progress(this.people.get(s.players[i])!.p,s)
          if(!s.score[i]&&s.back[i]===null&&now>at+.45)s.back[i]=Math.max(0,Math.min(courseOf(s).length*10,Math.round(10*at)))
        }
        this.pauseFeet=undefined
      }
      delete s.paused
    }
    return false
  }
  step(tick:number){
    this.lastTick=tick
    const s=this.state
    if(!s||this.waiting(s,tick))return
    const crew=s.players.map(id=>this.people.get(id)!)
    if(s.phase==='offer'){
      if(crew.length<2){
        if(tick>=s.until)this.end('邀请已收起，等人齐再约。')
      }else if(s.kind==='tandem'||tick>=s.until||crew.length>=this.people.size-this.away.size){
        this.phase(s,'gather',tick,32)
      }
      return
    }
    if(s.phase==='over'){if(tick>=s.until)this.end();return}
    if(s.phase==='gather'){
      s.ready=s.ready.filter(id=>atStart(this.people.get(id)!,s))
      if(s.ready.length===crew.length){
        this.phase(s,'count',tick,3)
        if(isCircuit(s.kind))this.race=new CircuitGame(s.kind,s)
      }
      else if(tick>=s.until)this.end('有人没到集合点，下次再出发。')
      return
    }
    if(s.phase==='count'){
      if(crew.some(a=>!atStart(a,s))){
        this.race=undefined;delete s.runs;delete s.drops
        this.phase(s,'gather',tick,15)
        return
      }
      if(tick<s.until)return
      this.phase(s,'live',tick,outings[s.kind].time)
      if(this.race)return
      if(s.kind==='disc')startRelay(s,tick)
      else if(s.kind==='fruit'){
        s.carrier=s.seed%crew.length;s.safe=tick+RATE;s.next=tick+pulses[0]*RATE
        s.outside=crew.map(()=>0)
      }else if(s.kind==='still'){
        const c=courseOf(s)
        s.next=tick+Math.round(RATE*(s.course===1?1.2:2));s.back=crew.map(()=>null)
        if(c.gates.length)s.passed=crew.map(()=>0)
      }else beginFestival(s,tick)
    }
    // Campus poses are trusted for ordinary roaming. Discontinuities from
    // travel, loading a save or boarding a vehicle cannot win a round.
    for(const a of crew){
      const old=this.previous.get(a.id)
      if(a.mode!=='foot'||old&&horizontal(old.p,a.p)>4+(tick-old.tick)*14/RATE){
        if(crew.length>2)this.drop(a.id)
        else this.end('有同伴离开了场地，这局结束。')
        return
      }
      if(!old||old.p!==a.p||tick-old.tick>RATE/2)this.previous.set(a.id,{tick,p:a.p})
    }
    if(this.race)this.race.step(s,tick)
    else if(s.kind==='disc')playRelay(s,crew,tick)
    else if(s.kind==='bloom')this.bloom(s,crew,tick)
    else if(s.kind==='fruit')this.fruit(s,crew,tick)
    else if(s.kind==='still')this.still(s,crew,tick)
    else playFestival(s,crew,tick)
    if(tick>=s.until)this.phase(s,'over',tick,35)
  }
  private bloom(s:Party,crew:RoomActor[],tick:number){
    const p=beds[s.stage][target(s)],i=leader(s)
    const inside=(a:RoomActor)=>horizontal(a.p,p)<=bloomRadius&&Math.abs(a.p[1]-p[1])<.9
    if(!inside(crew[i])||!crew.some((a,j)=>j!==i&&inside(a))){this.held=0;return}
    if(++this.held<Math.round(.38*RATE))return
    this.held=0
    for(const [j,a] of crew.entries())if(inside(a))s.score[j]++
    s.stage++;delete s.called
    if(s.stage===beds.length)s.until=tick
  }
  private fruit(s:Party,crew:RoomActor[],tick:number){
    const carrier=s.carrier!,a=crew[carrier]
    let closest=tagRange,receiver=-1
    const touching=new Set<number>()
    for(const [j,b] of crew.entries()){
      const out=horizontal(b.p,grove)>radius||Math.abs(b.p[1]-grove[1])>1.75
      if(!out)s.outside![j]=0
      else if(!s.outside![j])s.outside![j]=tick
      else if(tick-s.outside![j]>=RATE*2){
        // Running out of the circle is not a safe hiding place.
        s.carrier=j;this.ring(s,tick);return
      }
      if(j===carrier||out)continue
      const d=horizontal(a.p,b.p)
      if(d<tagRange+.3&&this.contacts.has(j))touching.add(j)
      if(d<closest&&Math.abs(a.p[1]-b.p[1])<1.65&&!this.contacts.has(j)){
        receiver=j;closest=d
      }
    }
    this.contacts=touching
    if(receiver>=0&&tick>=s.safe!&&!s.outside![carrier]){
      s.carrier=receiver;s.safe=tick+Math.round(1.45*RATE)
      this.resetContacts(s)
    }
    if(tick>=s.next!)this.ring(s,tick)
  }
  private resetContacts(s:Party){
    // A new carrier may be shoulder to shoulder with several people.
    // Standing still through a bell must never count as an approach.
    const p=this.people.get(s.players[s.carrier!])!.p
    this.contacts.clear()
    s.players.forEach((id,i)=>{
      if(horizontal(this.people.get(id)!.p,p)<tagRange+.3)this.contacts.add(i)
    })
  }
  private ring(s:Party,tick:number){
    s.score[s.carrier!]++
    if(++s.stage===pulses.length){s.until=tick;return}
    s.carrier=(s.carrier!+1)%s.players.length;s.safe=tick+RATE
    s.next=tick+pulses[s.stage]*RATE
    s.outside!.fill(0);this.resetContacts(s)
    s.until=tick+pulses.slice(s.stage).reduce((a,b)=>a+b)*RATE
  }
  private still(s:Party,crew:RoomActor[],tick:number){
    const c=courseOf(s)
    if(tick>=s.next!){
      s.stage++
      const light=trafficLight(s)
      if(light==='stop')this.feet=crew.map(a=>[...a.p])
      const jitter=((s.seed>>(s.stage%10))%9)/7*c.jitter
      s.next=tick+Math.round(RATE*(light==='go'?c.green+jitter:light==='slow'?c.yellow:c.red+jitter))
    }
    const red=trafficLight(s)==='stop'
    for(const [i,a] of crew.entries()){
      if(s.score[i])continue
      const x=progress(a.p,s),lane=validLane(a.p,s),back=s.back![i]
      if(back!==null){
        if(lane&&x<=back/10+.26){
          s.back![i]=null
          if(red)this.feet[i]=[...a.p]
        }
        continue
      }
      if(!lane||red&&horizontal(a.p,this.feet[i])>.45){
        const at=red?progress(this.feet[i],s):x
        s.back![i]=Math.min(c.length-1,Math.max(0,Math.floor(at)-c.penalty))*10
        continue
      }
      const gate=c.gates[s.passed?.[i]??0]
      if(!red&&gate&&x>=gate.x){
        if(Math.abs(a.p[2]-c.point[2]-gate.z)<=gateHalf)s.passed![i]++
        else s.back![i]=(gate.x-2)*10
        continue
      }
      if(!red&&x>=c.length){
        s.score[i]=s.score.filter(Boolean).length+1
        s.until=Math.min(s.until,tick+8*RATE)
      }
    }
    if(s.score.every(Boolean))s.until=tick
  }
}
