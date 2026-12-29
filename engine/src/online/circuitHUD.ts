// SPDX-License-Identifier: MIT
import type {PadState} from '../app/gamepad'
import {ico,type Icon} from '../ui/icons'
import {bottles,bump,carLeg,circuits,cleared,delivery,deliveryGoal,driverAt,isCircuit,place,surge,tow,stopwatch,type Circuit} from './circuit'
import {festivalIcon} from './festivalArt'
import type {CampusLink} from './link'
import type {Party} from './party'
import {RATE,roundParty,type RoomFrame} from './types'

type Race=Party&{kind:Circuit;runs:NonNullable<Party['runs']>}
export function racing(s:Party|undefined,id:string):s is Race{
  return !!s&&isCircuit(s.kind)&&!!s.runs&&s.players.includes(id)&&(s.phase==='count'||s.phase==='live')
}
export type RaceCue={title:string;icon:string;text:string;clock:string;tone:string;
  action?:{name:string;icon:Icon};onlyAction?:boolean;speed?:number;model?:string}

/** A room event provides only state and actions. The campus strip, stick,
 * driving display and sports controls own their usual layout and input. */
export class CircuitHUD{
  private s?:Race
  private tick=0
  private blocked=true
  private keys=new Set<string>()
  private stick=0
  private thumb=0
  private go=false
  private tap=false
  private last=-Infinity
  private sentTurn=0
  private sentGo=false
  private notice=''
  private noticeEnd=0
  private seenJump=false
  private seenBoost=false
  get active(){return !!this.s}
  constructor(private link:CampusLink,private menu:()=>void,
    private local?:()=>{id:string;drive:(v:Extract<import('./party').PartyInput,{act:'drive'}>)=>boolean}|undefined){}
  private get id(){return this.local?.()?.id??this.link.id}
  update(f:RoomFrame,now:number){
    const s=roundParty(f),id=this.id
    if(!racing(s,id)){if(this.s)this.clear();return}
    if(s.key!==this.s?.key){
      this.clear()
      this.seenJump=this.seenBoost=false
      this.notice='';this.noticeEnd=0
    }
    const prev=this.s?.runs[this.s.players.indexOf(id)],r=s.runs[s.players.indexOf(id)]
    const delivered=s.kind==='tandem'&&this.s&&s.drops!==this.s.drops
    this.s=s;this.tick=f.tick
    this.blocked=s.paused!==undefined||!!r[8]
    if(this.blocked)this.release()
    const car=carLeg(s.kind,r[0]/100)
    if(s.kind==='tandem'&&prev){
      if(driverAt(prev[0]/100)!==driverAt(r[0]/100)){
        this.release()
        this.note(this.passenger?'换手 · 绿灯递出':'换手 · 轮到你开车',now,2450)
      }else if(delivered)this.note('送到了',now,970)
    }
    if(prev&&carLeg(s.kind,prev[0]/100)!==car)this.note('换项 · 接下来跨栏',now,2400)
    if(prev&&!(prev[7]&bump)&&r[7]&bump)this.note(car?'绕开路障，别蹭边':'白线起跳，绕开挡板',now)
    if(r[7]&cleared)this.seenJump=true
    if(r[6]<100)this.seenBoost=true
  }
  private note(text:string,now:number,ms=1650){this.notice=text;this.noticeEnd=now+ms}
  private get passenger(){
    const s=this.s
    return s?.kind==='tandem'&&driverAt(s.runs[0][0]/100)!==s.players.indexOf(this.id)
  }
  private start(pulse:boolean){
    if(!this.s||this.blocked)return
    if(this.s.kind==='tandem'){
      if(this.passenger){
        if(!pulse)return
        this.tap=true
      }else if(pulse&&this.go){this.release();return}
    }else this.tap||=pulse&&this.go
    this.go=true;this.push(performance.now())
  }
  move(x:number,y:number){
    this.thumb=Math.abs(x)>.22?Math.sign(x):0
    if(y>.72&&!this.thumb)this.release()
    else if(this.thumb||y<-.3)this.start(false)
    else this.push(performance.now())
  }
  press(){this.start(true)}
  private push(now:number){
    const local=this.local?.()
    if(!this.s||!local&&this.link.state!=='online')return
    const held=(k:string,a:string)=>Number(this.keys.has(k)||this.keys.has(a))
    const turn=this.go&&!this.passenger?Math.sign(held('KeyD','ArrowRight')-held('KeyA','ArrowLeft')+this.thumb+this.stick):0
    const changed=this.sentGo!==this.go||this.sentTurn!==turn||this.tap
    if(now-this.last<42||!changed&&(!this.go||now-this.last<190))return
    const input={op:'party',act:'drive',key:this.s.key,go:this.go,turn,pulse:this.tap} as const
    if(local?local.drive(input):this.link.send(input)){
      this.last=now;this.sentTurn=turn;this.sentGo=this.go;this.tap=false
    }
  }
  release(){
    this.keys.clear();this.thumb=this.stick=0;this.go=this.tap=false
    this.push(performance.now())
  }
  clear(){
    this.s=undefined;this.blocked=true;this.release()
    this.last=-Infinity;this.sentTurn=0;this.sentGo=false
  }
  key(e:KeyboardEvent){
    if(e.altKey||e.metaKey||e.ctrlKey)return
    const k=e.code
    e.stopImmediatePropagation()
    if(k==='Tab'||k==='Space'||k.startsWith('Arrow'))e.preventDefault()
    if(e.repeat)return
    if(e.type==='keyup'){this.keys.delete(k);this.push(performance.now());return}
    if(k==='Escape'||k==='KeyX'){this.menu();return}
    if(this.blocked)return
    if(k==='KeyS'||k==='ArrowDown'){this.release();return}
    if(['KeyA','KeyD','ArrowRight','ArrowLeft'].includes(k))this.keys.add(k)
    if(this.keys.has(k)||k==='Space'||k==='KeyW'||k==='ArrowUp'||k==='Enter')this.start(k==='Space'||k==='Enter')
  }
  pad(p:PadState){
    if(p.hit('b')||p.hit('menu')){this.menu();return}
    this.stick=Math.abs(p.left.x)>.28?Math.sign(p.left.x):Number(p.down('right'))-Number(p.down('left'))
    if(p.hit('down'))this.release()
    else if(this.stick||p.hit('a')||p.hit('up')||p.rt>.3)this.start(p.hit('a'))
  }
  padEnd(){this.stick=0}
  cue(now:number,covered:boolean,pad:boolean,touch:boolean,guided:boolean):RaceCue|undefined{
    const s=this.s
    if(!s)return
    const retry=!this.local?.()&&this.link.state!=='online',paused=retry||s.paused!==undefined
    if((covered||paused)&&this.go)this.release()
    this.push(now)
    const i=s.players.indexOf(this.id),r=s.runs[i],a=circuits[s.kind]
    const dist=r[0]/100,lap=Math.min(a.laps,1+Math.floor(dist/a.loop)),car=carLeg(s.kind,dist)
    const counting=s.phase==='count',left=Math.max(1,Math.ceil((s.until-(s.paused??this.tick))/RATE)),done=!!r[8]
    const mode=s.kind==='duo'?(car?'赛车':'跨栏'):lap+' / '+a.laps+' 圈'
    const key=pad?'A':touch?'轻点':'空格',steer=pad?'摇杆':touch?'摇杆':'← →'
    if(s.kind==='tandem'&&!paused&&!done){
      const helper=this.passenger,stand=delivery(dist,r[1]/100,s.seed,s.drops!)
      const side=stand?.direction===1?'右':'左'
      const title=(helper?'副驾':'驾驶')+' · '+bottles(s)+(bottles(s)<deliveryGoal?' / '+deliveryGoal:'')+' 瓶'
      const route=stand?'靠'+side+' · '+Math.max(0,Math.ceil(stand.gap))+' 米':lap===1?'过方格线换手':'驶过终点'
      const text=!helper&&!this.go?key+'起步 · '+steer+' 变道':
        stand?.ready?(helper?key+'递出酸奶':'保持路线，等同伴递出'):
        now<this.noticeEnd?this.notice:helper&&stand?'看'+side+'侧绿灯 · '+key+'递出':route
      const action:RaceCue['action']=helper?{name:'递出',icon:'go'}:this.go?{name:'停车',icon:'stop'}:{name:'起步',icon:'go'}
      return {title,text,icon:helper?festivalIcon('milk'):ico('car'),action,onlyAction:helper,
        tone:stand?.ready?'go':counting?'slow':'',clock:counting?String(left):left<=10?left+' 秒':'',
        ...guided&&!helper&&{speed:r[2]/100,model:'粟米 So七'}}
    }
    const title=paused?(retry?'正在重连':'等同伴回来'):done?'第 '+s.score[i]+' 名 · '+stopwatch(r[8]):
      counting?'准备出发':!this.go?a.title:'第 '+place(s,i)+' 名 · '+mode
    const boost=r[6]===100,hit=!!(r[7]&bump)
    const text=paused?'本局已暂停':done?'等同伴冲线':
      !this.go?(touch&&!pad?'轻点起步 · 摇杆变道':key+' 起步 · '+steer+' 变道'):
      counting?'灯亮自动起步':now<this.noticeEnd?this.notice:
      s.kind==='duo'&&car&&a.loop-dist<23?'过方格线，换跨栏':
      car?(r[7]&tow?'跟车蓄力':r[7]&surge?'加速中':!this.seenBoost?steer+' 变道 · '+key+'冲刺':
        !boost?'跟车蓄力':guided?key+'冲刺':'冲刺就绪'):
      !this.seenJump?'白线处'+key+'跳跃':guided?key+'跳跃 · 绕开挡板':r[7]&cleared?'跨栏成功':''
    const icon=ico(paused?'wifi':done?'medal':counting?'timer':car?'car':'flag')
    const tone=hit?'stop':counting?'slow':r[7]&(cleared|surge)?'go':''
    const clock=counting?String(left):left<=10?left+' 秒':''
    const action:RaceCue['action']=!this.go?{name:'起步',icon:'go'}:car?
      {name:boost?'冲刺':'蓄力',icon:'ride'}:{name:'跳跃',icon:'jump'}
    return {icon,title,text,tone,clock,...!done&&!paused&&{action},
      ...guided&&car&&!done&&{speed:r[2]/100,model:s.kind==='kart'?'五山 26':'粟米 So七'}}
  }
}
