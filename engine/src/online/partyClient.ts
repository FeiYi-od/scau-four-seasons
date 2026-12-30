// SPDX-License-Identifier: MIT
import type {World} from '../kernel/world'
import type {View} from '../view/scene'
import {courses} from './courses'
import {canToss} from './disc'
import {canServe} from './festival'
import type {CampusLink} from './link'
import type {RoomPanel} from './panel'
import {roundParty,type RoomFrame} from './types'
import {atStart,isOuting,leader,outingInfo,startingSpot,type Outing,type PartyInput} from './party'

export function beforeWalk(w:World,frame:RoomFrame|undefined,id:string){
  const a=w.actor,s=w.state,q=s.social
  if(frame?.parcel?.holder===id&&!frame.parcel.delivered)return '先交接饭袋，再一起出发。'
  if(a.held||a.seated||a.flight||a.tether||a.loading||a.righting||a.water?.swimming||w.movement?.handsBusy?.())
    return '请先空手站到地面上。'
  if(s.mission||s.challenge||q?.intro||q?.reply||q?.coaching||q?.errands?.exchange||a.destination)
    return '先结束手头的任务或导航，再一起出发。'
}

export function signalFor(f:RoomFrame,id:string,p:World['actor']['p']):PartyInput|undefined{
  const s=roundParty(f)
  if(!s)return
  const i=s.players.indexOf(id)
  if(s.kind==='disc'&&canToss(s,i,p,f.tick))return {op:'party',act:'toss',key:s.key,turn:s.relay!.turn}
  if(canServe(s,i,p,f.tick))return {op:'party',act:'serve',key:s.key,stage:s.stage}
  if(s.kind==='bloom'&&s.phase==='live'&&s.paused===undefined&&s.players[leader(s)]===id&&!s.called)
    return {op:'party',act:'signal',key:s.key,stage:s.stage}
}

/** A room frame can never decide where to teleport the player. A fresh
 * local invitation/acceptance authorizes one visit to a local start mark.
 * Do not repeat that visit on a reconnect or after someone moves away. */
export class PartyTrip{
  private ticket?:{kind:Outing;course?:number;key?:number;previous?:number;until:number}
  private arrive?:{key:number;after:number;last:number}
  constructor(private link:CampusLink,private panel:RoomPanel,private w:World,private view:View,
    private close:()=>void,private check:()=>boolean,private note:(s:string)=>void){}
  clear(){
    this.ticket=this.arrive=undefined
    this.panel.tracked=undefined
  }
  act(key:string,f:RoomFrame){
    const id=this.link.id
    if(key.startsWith('find-')){
      const peer=key.slice(5)
      if(f.actors.some(a=>a.id===peer&&!a.bot&&a.team==null&&a.id!==id)&&!f.missing?.includes(peer)){
        this.panel.tracked=this.panel.tracked===peer?undefined:peer
        this.close()
      }
      return true
    }
    if(!key.startsWith('party-'))return false
    if(!this.link.parties)return true
    const s=f.lobby?.party,ask=key.startsWith('party-ask-'),kind=ask?key.slice(10):s?.kind
    if(!isOuting(kind))return true
    if(s&&key==='party-drop'){
      if(this.link.send({op:'party',act:'drop',key:s.key}))this.ticket=this.arrive=undefined
      return true
    }
    if(s&&key==='party-signal'){
      const v=signalFor(f,id,this.w.actor.p)
      if(v)this.link.send(v)
      return true
    }
    let msg:PartyInput
    const course=kind==='still'?this.panel.previewCourse:undefined
    if(ask&&!s&&!f.offer&&!f.game)msg={op:'party',act:'ask',kind,...(course!==undefined&&{course})}
    else if(key==='party-join'&&s?.phase==='offer')msg={op:'party',act:'join',key:s.key}
    else if(key==='party-again'&&s?.phase==='over')msg={op:'party',act:'again',key:s.key}
    else return true
    if(!this.check())return true
    const reason=beforeWalk(this.w,f,id)
    if(reason){this.note(reason);return true}
    if(!this.link.send(msg)){this.note('连接不稳，稍后再试。');return true}
    const agreed=msg.act==='ask'?msg.course:msg.act==='again'&&s?.course!==undefined?(s.course+1)%courses.length:s?.course
    this.ticket={kind,course:agreed,until:performance.now()+96000,
      ...(msg.act==='again'?{previous:msg.key}:msg.act==='join'?{key:msg.key}:{})}
    this.arrive=undefined
    // When alone keep the invite action within reach.
    if(!ask||f.actors.some(a=>a.id!==id&&!a.bot&&!f.missing?.includes(a.id)))this.close()
    return true
  }
  receive(f:RoomFrame,now:number){
    const s=f.lobby?.party,id=this.link.id,t=this.ticket
    if(this.panel.tracked&&!f.actors.some(a=>a.id===this.panel.tracked&&!a.bot&&a.team==null))this.panel.tracked=undefined
    if(!s||!s.players.includes(id)||s.paused!==undefined||!this.link.parties)return
    if(t&&t.kind===s.kind&&t.course===s.course&&s.key!==t.previous&&t.key===undefined)t.key=s.key
    if(s.phase!=='gather'||s.ready.includes(id)||document.hidden)return
    const index=s.players.indexOf(id)
    if(t&&t.kind===s.kind&&t.course===s.course&&t.key===s.key&&now<t.until){
      if(this.view.journey.pending||this.view.transit?.active)return
      const reason=beforeWalk(this.w,f,id)
      this.ticket=undefined
      if(reason||!this.check()){
        this.link.send({op:'party',act:'drop',key:s.key})
        if(reason)this.note(reason)
        return
      }
      const spot=startingSpot(s.kind,index,s.players.length,s.course),phys=this.w.physics
      phys.ensure(spot.p)
      const ground=phys.support(spot.p,.38,.48)
      if(ground)spot.p[1]=ground.y+.016
      if(!ground||!phys.canStand(spot.p)||!this.w.defs.get(outingInfo(s.kind,s.course).id)?.anchor?.travel){
        this.link.send({op:'party',act:'drop',key:s.key})
        this.note('集合点暂时到不了。')
        return
      }
      if(this.panel.visible)this.close()
      this.w.request({type:'visit',...spot})
      this.arrive={key:s.key,after:now+460,last:0}
    }
    const a=this.arrive,me=f.actors.find(p=>p.id===id)
    if(a?.key===s.key&&me&&now>=a.after&&now-a.last>550&&!this.view.journey.pending&&!this.view.transit?.active&&atStart(me,s)){
      a.last=now
      this.link.send({op:'party',act:'here',key:s.key})
    }
  }
}
