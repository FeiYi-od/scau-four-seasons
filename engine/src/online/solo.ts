// SPDX-License-Identifier: MIT
import type {Vec} from '../content/schema'
import {dist} from '../kernel/math'
import {courses} from './courses'
import {atStart,isOuting,startingSpot,type Outing,type Party} from './party'
import {PartyGame} from './partyGame'
import {ShuttleMatch} from './shuttles'
import {Soccer} from './soccer'
import {Classmate,classmatesFor,approach} from './soloCrew'
import {RATE,localRound,type RoomActor,type RoomEvent,type RoomFrame,type RoomInput,type Parcel,type Say,type MatchEngine} from './types'
import {stops,venues} from './venues'
import {handoff} from './layout'

export const soloCourts={
  bird:{sport:'badminton',title:'单打',detail:'先到 5 分'},
  doubles:{sport:'badminton',title:'双打',detail:'和阿扬搭档'},
  spar:{sport:'badminton',title:'陪练',detail:'阿澄陪练 · 连回 3 拍'},
  pair:{sport:'football',title:'同队',detail:'和校队打配合'},
  duel:{sport:'football',title:'对阵',detail:'挑战强队'},
  drill:{sport:'football',title:'练习',detail:'热身 60 秒'}
} as const
export type CourtKey=keyof typeof soloCourts
export type SoloMode=Outing|CourtKey|'parcel'
export type Choice={kind:SoloMode;course?:number}
export const isCourt=(v:string):v is CourtKey=>Object.hasOwn(soloCourts,v)
export const localPlayer='campus.player'
export function playingAgain(choice:Choice):Choice{
  if(choice.kind==='still')return {kind:'still',course:((choice.course??0)+1)%courses.length}
  return choice
}
export function siteFor(choice:Choice,again?:Party){
  const k=choice.kind
  if(isOuting(k)){
    const n=classmatesFor(k).length+1
    return startingSpot(k,again?.kind===k?(again.players.indexOf(localPlayer)+n-1)%n:0,n,choice.course)
  }
  return isCourt(k)?venues[soloCourts[k].sport]:stops.west
}
export const mealPoint=(p:Vec,stop:keyof typeof stops)=>dist(p,stops[stop].point)<4&&Math.abs(p[1]-stops[stop].point[1])<1.9

/** One in-memory game. No server, offer, reservation, generated human seat
 * or link state. Both the player and schoolmates submit ordinary actions.
 * Only the existing fixed-step engines award points or advance the race. */
export class SoloRound{
  tick=0
  private events:RoomEvent[]=[]
  private serial=0
  private playfield?:PartyGame
  private court?:MatchEngine
  private crew:RoomActor[]
  private brains:Classmate[]=[]
  private meal?:Parcel
  private handTo?:Vec
  private say:Say=(kind,text,by,actor)=>{
    this.events.push({kind,text,by,actor,at:this.tick,id:++this.serial})
    if(this.events.length>8)this.events.shift()
  }
  get party(){return this.playfield?.state}
  get finished(){return this.party?.phase==='over'||this.court?.game.phase==='over'||!!this.meal?.delivered}
  get abandoned(){return !!this.playfield&&!this.party}
  get result(){return this.court?.game}
  constructor(readonly choice:Choice,readonly me:RoomActor,again?:Party){
    const k=choice.kind
    if(me.bot||me.id!==localPlayer)throw Error('单人活动需要自己的角色。')
    this.crew=[me]
    if(isCourt(k)){
      const sport=soloCourts[k].sport
      this.court=sport==='badminton'?new ShuttleMatch([me],this.say,k==='doubles',k==='spar'||k==='bird'?k:undefined):
        new Soccer([me],k==='pair',this.say,k==='drill'?'training':k==='duel'?'challenge':'friendly')
      return
    }
    const others=classmatesFor(k)
    this.crew.push(...others)
    if(k==='parcel'){
      const p=stops.west.point
      this.handTo=[p[0]+.96,p[1],p[2]+.29]
      others[0].p=[p[0]+2.45,p[1],p[2]+.4]
      this.meal={first:others[0].id,holder:others[0].id,since:0}
      return
    }
    if(again?.kind===k){
      const order=again.players.slice(1).concat(again.players[0])
      this.crew.sort((a,b)=>order.indexOf(a.id)-order.indexOf(b.id))
    }
    this.playfield=new PartyGame(new Map(this.crew.map(a=>[a.id,a])),new Set(),this.say)
    const s=this.playfield.startLocal(k,0,choice.course,again)
    for(const [i,a] of this.crew.entries())if(a.bot){
      const start=startingSpot(k,i,this.crew.length,s.course)
      a.p=start.p;a.yaw=start.yaw
      this.brains.push(new Classmate(a,this.brains.length))
    }
  }
  pose(p:Vec,yaw:number,speed:number,mode:RoomActor['mode'],cue?:RoomActor['cue']){
    if(this.court||this.finished)return
    this.me.p=[...p];this.me.yaw=yaw;this.me.speed=speed;this.me.mode=mode;this.me.cue=cue
  }
  input(v:RoomInput){
    if(this.finished)return false
    if(this.court&&v.op==='play'){this.court.play(localPlayer,v);return true}
    const s=this.party
    if(s&&v.op==='party'&&(v.act==='serve'||v.act==='drive'||v.act==='toss'||v.act==='signal')&&v.key===s.key){
      this.playfield!.handle(localPlayer,v,this.tick);return true
    }
    const bag=this.meal
    if(bag&&v.op==='parcel'&&handoff(this.frame(),localPlayer,this.me.p)===v.act){
      if(v.act==='receive'){
        bag.holder=bag.accepted=localPlayer;delete bag.offerUntil
        return true
      }
      if(v.act==='deliver'){bag.delivered=this.tick;return true}
    }
    return false
  }
  step(){
    if(this.finished||this.abandoned)return
    this.tick++
    while(this.events.length&&this.events[0].at+RATE*3<this.tick)this.events.shift()
    if(this.court){this.court.step();return}
    if(this.meal){
      const partner=this.crew[1]
      if(!this.meal.accepted){
        approach(partner,this.handTo!,1.72,this.me.p)
        if(!partner.speed&&!this.meal.offerUntil)this.meal.offerUntil=this.tick+RATE*12
        if(this.meal.offerUntil&&this.meal.offerUntil<=this.tick)delete this.meal.offerUntil
      }else if(mealPoint(this.me.p,'west')){
        approach(partner,[this.handTo![0]+1.6,this.handTo![1],this.handTo![2]],1.26,this.me.p)
      }
      return
    }
    const field=this.playfield!,s=field.state!
    if(s.phase==='gather'){
      for(const a of this.crew)if(atStart(a,s)&&!s.ready.includes(a.id))field.handle(a.id,{op:'party',act:'here',key:s.key},this.tick)
    }
    if(s.phase==='live'){
      for(const brain of this.brains)brain.play(s,this.crew,this.tick,v=>field.handle(brain.actor.id,v,this.tick))
    }
    field.step(this.tick)
  }
  frame():RoomFrame{
    // Stage interpolation needs earlier values. No previously drawn actor,
    // score, action or flight may change when the next tick is simulated.
    const p=this.meal
    const f:RoomFrame=structuredClone({tick:this.tick,actors:this.court?.actors??this.crew,
      events:this.events,...(this.court&&{game:this.court.game}),...(p&&{parcel:p})})
    f[localRound]={kind:this.choice.kind,...(this.party&&{party:structuredClone(this.party)})}
    if(p&&!p.delivered){
      const actor=f.actors.find(a=>a.id===p.holder)!
      actor.parcel=p.offerUntil?'offer':'hold'
    }
    return f
  }
}
