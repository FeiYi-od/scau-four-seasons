// SPDX-License-Identifier: MIT
import {RATE} from './types'
import type {Party,PartyInput} from './party'
import {bump,carLeg,circuits,cleared,delivery,driverAt,finishLine,gridLane,limit,markSide,onTrack,raceMarks,surge,tow,
  type Circuit,type Run} from './circuit'

type Pilot=ReturnType<typeof pilot>
const pilot=(side:number)=>({
  distance:0,side,speed:0,turn:0,height:0,vertical:0,energy:100,
  boost:0,hit:0,clean:0,finish:0,wind:false,
  go:false,steer:0,intent:-Infinity,pulse:-Infinity
})
const wire=(a:Pilot):Run=>[Math.round(100*a.distance),Math.round(100*a.side),Math.round(100*a.speed),
  Math.round(100*a.turn),Math.round(100*a.height),Math.round(100*a.vertical),Math.floor(a.energy),
  (a.boost?surge:0)|(a.hit?bump:0)|(a.clean?cleared:0)|(a.wind?tow:0),a.finish]
const clamp=(x:number,n:number)=>Math.max(-n,Math.min(n,x))
const dt=1/RATE

/** A temporary room sport. Neither an ordinary pose nor a client clock can
 * advance the race. The only messages from drivers are steering and presses. */
export class CircuitGame{
  private seats:Pilot[]
  private driving
  private running
  constructor(private kind:Circuit,s:Party){
    this.seats=s.players.map((_,i)=>pilot(kind==='tandem'?0:gridLane(i,s.players.length)))
    if(kind==='tandem')s.drops=0
    this.driving=raceMarks(kind,true,s.seed)
    this.running=raceMarks(kind,false,s.seed)
    s.runs=this.seats.map(wire)
  }
  drop(s:Party,i:number){
    this.seats.splice(i,1);s.runs!.splice(i,1)
    this.rank(s)
  }
  clear(){
    for(const a of this.seats){
      a.go=false;a.steer=0;a.pulse=a.intent=-Infinity
    }
  }
  input(i:number,v:Extract<PartyInput,{act:'drive'}>,tick:number){
    const a=this.seats[i]
    if(!a||a.finish)return
    a.go=v.go;a.steer=v.turn;a.intent=tick
    if(v.pulse&&v.go)a.pulse=tick
  }
  private rank(s:Party){
    for(const [i,a] of this.seats.entries())s.score[i]=a.finish?
      1+this.seats.filter(b=>b.finish&&b.finish<a.finish).length:0
  }
  private deliver(s:Party,tick:number){
    // The chassis stays in slot zero even when control changes hands.
    // Discard buffered inputs at the stripe, including a late delivery tap.
    const a=this.seats[0],seat=driverAt(a.distance),pilot=this.seats[seat],helper=this.seats[1-seat]
    const go=pilot.go&&tick-pilot.intent<RATE*.72
    a.turn+=((go?pilot.steer*5.8:0)-a.turn)*.19
    a.side=clamp(a.side+dt*a.turn,limit)
    if(Math.abs(a.side)===limit)a.turn=0
    a.speed+=clamp((go?8.5:0)-a.speed,dt*10)
    const end=finishLine('tandem')
    a.distance=Math.min(end,a.distance+a.speed*dt)
    const next=delivery(a.distance,a.side,s.seed,s.drops!)
    if(tick-helper.pulse<=.16*RATE&&next?.ready){
      s.drops=s.drops!|(1<<next.i)
      s.score[1-seat]++
      helper.pulse=-Infinity
    }
    if(driverAt(a.distance)!==seat)this.clear()
    if(a.distance===end){
      a.speed=a.turn=0;a.finish=tick-s.at;s.until=tick
    }
    s.runs=[wire(a),wire(a)]
  }
  step(s:Party,tick:number){
    const k=this.kind,lap=circuits[k].loop,end=finishLine(k),elapsed=tick-s.at
    if(elapsed<=0)return
    if(k==='tandem')return this.deliver(s,tick)
    // Sample opponents before advancing any seat. Drafting and side contact
    // must be independent of which guest opened the room.
    const sidePush=this.seats.map(a=>{
      a.wind=false
      if(a.finish)return 0
      const car=carLeg(k,a.distance)
      let push=0
      for(const b of this.seats){
        if(b===a||b.finish||car!==carLeg(k,b.distance))continue
        const dx=b.distance-a.distance,dz=a.side-b.side
        if(car&&dx>4.5&&dx<13.4&&Math.abs(dz)<1.45&&b.speed>6)a.wind=true
        const width=car?2.12:.75
        if(Math.abs(dx)<(car?5.16:.68)&&Math.abs(dz)<width&&Math.abs(a.height-b.height)<.62)
          push+=(Math.sign(dz)||Math.sign(-dx))*(width-Math.abs(dz))*6
      }
      return clamp(push,4)
    })
    let finish=false
    for(const [i,a] of this.seats.entries()){
      if(a.finish)continue
      const car=carLeg(k,a.distance),go=a.go&&tick-a.intent<RATE*.72
      if(a.hit)a.hit--
      if(a.clean)a.clean--
      if(a.boost)a.boost--
      if(car)a.energy=Math.min(100,a.energy+(a.wind?49:12)*dt)
      if(go&&tick-a.pulse<=.18*RATE&&a.hit===0){
        if(car&&a.energy>=100){
          a.energy=0;a.boost=Math.round(RATE*1.6);a.pulse=-Infinity
        }else if(!car&&a.height===0){
          a.vertical=6.18;a.pulse=-Infinity
        }
      }
      if(a.height||a.vertical){
        a.vertical-=16*dt
        a.height+=a.vertical*dt
        if(a.height<=0){a.height=a.vertical=0}
      }
      const bend=onTrack(k,a.distance).bend
      const targetTurn=go?a.steer*(car?6.6:5.3):0
      a.turn+=(targetTurn-a.turn)*(car?.16:a.height?.12:.24)
      a.side+=dt*(a.turn+sidePush[i])
      if(Math.abs(a.side)>limit){
        a.side=clamp(a.side,limit)
        if(Math.abs(a.turn)>4&&!a.hit){
          a.hit=22;a.boost=0;a.speed*=.68
        }
        a.turn=0
      }
      const pace=car?12.5+(a.boost?5:0)+(a.wind?1.1:0):6.25+(a.boost?2.05:0)
      const target=go?pace*(a.hit?.5:1):0
      a.speed+=clamp(target-a.speed,(car?10.4:13)*dt)
      // The inside line is shorter, but slippery at the kerb. Steering
      // across the track trades a little forward pace for lateral travel.
      const ds=a.speed*dt*(1-.015*Math.abs(a.turn))/(1-bend*clamp(a.side,3.5)*.55)
      const at=a.distance%lap
      for(const m of car?this.driving:this.running){
        const contact=m.at-(car&&m.type!=='pad'?2.36:0)
        if(at>=contact||at+ds<contact||Math.abs(a.side-markSide(m,elapsed,s.seed))>m.half+(m.type==='pad'?0:car?.89:.19))continue
        if(m.type==='pad'){
          if(a.height<.36){a.boost=Math.max(a.boost,Math.round(RATE*.92));a.hit=0}
        }else if(m.type==='bar'&&a.height>.61){
          a.clean=36
        }else{
          // Soft obstacles cost time, never strand a slower player.
          a.speed*=.31;a.hit=car?28:35;a.boost=a.clean=0
          if(!car&&m.type==='bar'&&!a.height)a.vertical=3.3
        }
      }
      a.distance=Math.min(end,a.distance+ds)
      if(car&&!carLeg(k,a.distance)){
        a.speed=Math.min(a.speed,6.25);a.boost=a.hit=0;a.pulse=-Infinity
      }
      if(a.distance===end){
        a.finish=elapsed;a.speed=a.turn=a.height=a.vertical=a.boost=a.hit=a.clean=0;a.wind=false
        finish=true
      }
    }
    if(finish){this.rank(s);s.until=Math.min(s.until,tick+12*RATE)}
    if(this.seats.every(a=>a.finish))s.until=tick
    s.runs=this.seats.map(wire)
  }
}
