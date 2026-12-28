// SPDX-License-Identifier: MIT
import type {Vec} from '../content/schema'
import {RATE,type RoomActor} from './types'
import {reserves} from './venues'
import {beds,grove,horizontal,leader,progress,radius,startingSpot,target,trafficLight,type Party,type PartyInput} from './party'
import {courseOf,nextMark,racePoint} from './courses'
import {canToss,catchZone,discLane} from './disc'
import {canServe,chairs,menu,milkStops,nextRunner,supplies,taskSlot,wok} from './festival'
import {carLeg,circuits,delivery,driverAt,isCircuit,markSide,raceMarks,type Circuit,type Mark} from './circuit'

// The familiar sports reserves. Their positions and actions live only on
// the visiting stage, never in a save or the campus social simulation.
const classmates=[reserves[2],reserves[3],reserves[1]]
export function classmatesFor(kind:Party['kind']|'parcel'){
  const count=kind==='fruit'||kind==='chairs'?3:kind==='still'||kind==='kart'||kind==='vault'||kind==='duo'?2:1
  return classmates.slice(0,count).map((v):RoomActor=>({...v,p:[0,0,0],mode:'foot',yaw:0,speed:0,bot:true}))
}

// Arrive, brake and turn at a bounded rate. Positions in these venues
// follow the same surveyed lane heights as the player's start marks.
function face(a:RoomActor,q:Vec){
  const dx=q[0]-a.p[0],dz=q[2]-a.p[2]
  if(Math.abs(dx)+Math.abs(dz)<.03)return
  const turn=Math.atan2(-dx,-dz)-a.yaw
  a.yaw+=Math.max(-.19,Math.min(.19,Math.atan2(Math.sin(turn),Math.cos(turn))))
}
export function approach(a:RoomActor,q:Vec,pace:number,lookAt?:Vec){
  const d=horizontal(a.p,q)
  if(d<.06){a.speed=0;if(lookAt)face(a,lookAt);return}
  face(a,q)
  a.speed=Math.min(a.speed+18/RATE,Math.sqrt(24*d),pace)
  const t=Math.min(1,a.speed/(RATE*d))
  a.p=[a.p[0]+(q[0]-a.p[0])*t,a.p[1]+(q[1]-a.p[1])*t,a.p[2]+(q[2]-a.p[2])*t]
}

type Send=(v:PartyInput)=>void
export class Classmate{
  private marks?:{car:boolean;items:Mark[]}
  private lastLight=0
  private lastStage=-1
  private passingAt=0
  private lastDrop=-1
  private target=-1
  private aimUntil=0
  constructor(readonly actor:RoomActor,private skill:number){}

  play(s:Party,crew:RoomActor[],tick:number,send:Send){
    const a=this.actor,i=s.players.indexOf(a.id),key=s.key
    if(i<0||s.phase!=='live')return
    const age=(tick-s.at)/RATE
    if(isCircuit(s.kind)){
      this.pilot(s,s.kind,i,tick,send)
      return
    }
    if(s.stage!==this.lastStage){
      this.lastStage=s.stage;this.lastLight=tick
    }
    const focus=crew.find(p=>!p.bot)!
    if(s.kind==='disc'){
      const relay=s.relay!,lane=relay.lanes[i]
      if(relay.receiver===i){
        const end=catchZone(s,tick)
        // Read the moving spot on the far lawn. Only commit on release.
        const centre=discLane(lane)
        const mark=relay.shot?end:discLane(lane,(end[2]-centre[2])*.36)
        approach(a,mark,relay.shot?4.85:2.4,focus.p)
      }else{
        a.speed=0;face(a,focus.p)
        if(tick>=relay.readyAt+RATE*.78&&canToss(s,i,a.p,tick))
          send({op:'party',act:'toss',key,turn:relay.turn})
      }
    }else if(s.kind==='milk'){
      const at=milkStops[s.stage],side=i===s.carrier?-.68:.68
      approach(a,[at[0],at[1],at[2]+side],4.8,focus.p)
      if(i===nextRunner(s)&&canServe(s,i,a.p,tick))send({op:'party',act:'serve',key,stage:s.stage})
    }else if(s.kind==='cook'){
      const slot=taskSlot(s,i)
      if(slot<0)return
      const supply=supplies[menu[s.stage].items[slot]]
      const edge:Vec=[wok[0]+(slot?1.25:-1.25),wok[1],wok[2]-.37]
      // The cook brings one ingredient. Leave the toss to the player.
      approach(a,s.stock![slot]?edge:supply,3.55,wok)
    }else if(s.kind==='chairs'){
      const r=s.seating!
      if(r.mode==='rest'||r.owners.includes(i)){a.speed=0;return}
      if(r.mode==='line'||!r.armed[i]){
        this.lastLight=tick;this.target=-1
        const start=startingSpot('chairs',i,crew.length)
        approach(a,start.p,4.7,chairs[3])
        return
      }
      if(tick-this.lastLight<RATE*(.33+this.skill*.12)){a.speed=0;return}
      const seats=r.lit.filter((_,j)=>r.owners[j]<0)
      if(!seats.length)return
      if(!seats.includes(this.target)){
        seats.sort((u,v)=>horizontal(chairs[u],a.p)-horizontal(chairs[v],a.p))
        this.target=seats[(this.skill+s.stage)%Math.min(2,seats.length)]
      }
      approach(a,chairs[this.target],4.42+((this.skill+s.stage)%3)*.40)
    }else if(s.kind==='still'){
      const c=courseOf(s),mark=nextMark(s,i),back=s.back![i],rank=s.score[i]
      if(rank){a.speed=0;return}
      const lane=(i-(crew.length-1)*.5)*1.38
      const light=trafficLight(s)
      if(back===null&&(light==='stop'||light==='slow'&&tick-this.lastLight>12||light==='go'&&tick-this.lastLight<11+this.skill*6)){
        a.speed=0;return
      }
      const x=progress(a.p,s)
      const q=racePoint(c,back===null?Math.min(c.length+.35,x+5):back/10-.1,
        mark[2]-c.point[2]+lane*(c.gates.length?.55:1))
      approach(a,q,back===null?4.35+this.skill*.44:3.7)
    }else if(s.kind==='bloom'){
      if(leader(s)===i&&!s.called&&tick-this.lastLight>RATE*.6)
        send({op:'party',act:'signal',key,stage:s.stage})
      if(!s.called&&leader(s)!==i&&horizontal(focus.p,beds[s.stage][target(s)])>2.7){
        a.speed=0;face(a,focus.p);return
      }
      const q=beds[s.stage][target(s)]
      approach(a,[q[0],q[1],q[2]+.73],3.6,focus.p)
    }else if(s.kind==='fruit'){
      const holder=crew[s.carrier!]
      if(holder===a){
        const nearest=crew.filter(b=>b!==a).sort((b,c)=>horizontal(a.p,b.p)-horizontal(a.p,c.p))
        if(tick>this.aimUntil||this.target<0||this.target===i){
          this.target=crew.indexOf(nearest[0]);this.aimUntil=tick+RATE*1.5
        }
        approach(a,crew[this.target].p,tick<(s.safe??0)?2.3:5.18)
      }else{
        this.target=-1
        // Sweep several paths within the chalk circle. Avoid both the
        // carrier and the other runners instead of sticking to the rim.
        let best=-Infinity,goal=grove
        for(let j=0;j<12;j++){
          const angle=j*Math.PI/6+this.skill*.7
          const q:Vec=[a.p[0]+Math.sin(angle)*3.35,grove[1],a.p[2]+Math.cos(angle)*3.35]
          if(horizontal(q,grove)>radius-.75)continue
          let score=Math.min(11,horizontal(q,holder.p))-.18*horizontal(q,grove)+Math.sin(age+angle)*.9
          for(const b of crew)if(b!==a&&b!==holder)score-=Math.max(0,3-horizontal(q,b.p))
          if(score>best){best=score;goal=q}
        }
        approach(a,goal,horizontal(a.p,holder.p)<6?3.7:2.42)
      }
    }
  }

  private pilot(s:Party,k:Circuit,i:number,tick:number,send:Send){
    const r=s.runs![i],d=r[0]/100,side=r[1]/100
    if(r[8]||(tick-s.at)<(this.skill+1)*13)return
    const input=(aim:number,pulse=false)=>{
      const diff=aim-side-r[3]*.0011
      send({op:'party',act:'drive',key:s.key,go:true,turn:Math.abs(diff)<.27?0:Math.sign(diff),pulse})
    }
    if(k==='tandem'){
      const next=delivery(d,side,s.seed,s.drops!)
      if(driverAt(d)===i)input((next?.direction??0)*3.25)
      else if(next?.ready){
        if(next.i!==this.lastDrop){this.lastDrop=next.i;this.passingAt=tick+6}
        if(tick>=this.passingAt)input(side,true)
      }
      return
    }
    const car=carLeg(k,d)
    if(this.marks?.car!==car)this.marks={car,items:raceMarks(k,car,s.seed)}
    const pos=d%circuits[k].loop,pace=Math.max(4,r[2]/100)
    const mark=this.marks.items.find(m=>m.at>pos+(car&&m.type!=='pad'?2.36:0))
    let aim=this.skill?1.4:-1.6,pulse=false
    if(mark){
      const gap=mark.at-pos
      const at=markSide(mark,tick-s.at+gap/pace*RATE,s.seed)
      if(mark.type==='bar'){
        pulse=gap/pace<.40&&gap>.74&&!r[4]
        aim=side
      }else if(mark.type==='pad')aim=at
      else aim=at>0?-3.15:3.15
      if(car&&r[6]===100&&gap>9&&this.skill===0)pulse=true
    }
    input(aim,pulse)
  }
}
