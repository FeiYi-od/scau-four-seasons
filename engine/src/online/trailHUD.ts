// SPDX-License-Identifier: MIT
import {mealAction,mealLabels} from './soloSheet'
import {stops} from './venues'
import {Vector3} from 'three'
import {screenWidth,screenHeight} from '../app/display'
import type {Vec} from '../content/schema'
import type {View} from '../view/scene'
import {dist,clamp} from '../kernel/math'
import {ico,esc,distance} from '../ui/icons'
import {fill,btn} from './labels'
import type {Bearings} from '../ui/locator'
import {atStart,beds,blossom,bloomRadius,desired,flowerNames,grove,horizontal,leader,outingInfo,
  progress,radius,startingSpot,target,trafficLight,validLane} from './party'
import {canToss,catchZone,discGoal,discLane,nearDisc,windup} from './disc'
import {flowerIcon,fruitIcon,discIcon,shades} from './partyArt'
import {clockFor,result,stamps} from './partySheet'
import {TrailArt} from './trailArt'
import {courseOf,nextMark} from './courses'
import {festivalKind,heat,hot} from './festival'
import type {RaceCue} from './circuitHUD'
import {festivalCue,goals} from './festivalHUD'
import {RATE,roundParty,localRound,type RoomFrame} from './types'

const discArrow='<svg class="disc-arrow" aria-hidden="true" viewBox="0 0 28 28"><path d="M6 3l8 11-8 11 15-11Z" fill="currentColor"/></svg>'
const tones={go:'绿灯 · 跑',slow:'黄灯 · 收脚',stop:'红灯 · 停'}
const times=(n:number)=>Math.floor(n/60)+':'+String(n%60).padStart(2,'0')
const way=(p:Vec,icon:string,caption:string,height=1.86)=>({p,icon,caption,height})
type Way=ReturnType<typeof way>

/** Called on room updates, never in the renderer. People are shown only
 * to this room. One highlighted bearing and no history/tracking outside it. */
export function bearings(f:RoomFrame,id:string,track?:string):Bearings|undefined{
  if(f.game||f.missing?.includes(id))return
  const s=roundParty(f)
  const seat=s?.players.indexOf(id)??-1
  const active=seat>=0&&s?.phase==='live'?s:undefined
  const result:Bearings={points:[]},dots=result.points
  const notes=(p:Vec,ink:string,target=false)=>dots.push({p,ink,target})
  const berry=active?.kind==='fruit'?active.players[active.carrier!]:undefined
  if(active)result.span=active.kind==='disc'?84:active.kind==='still'?48:active.kind==='fruit'?34:26
  for(const a of f.actors){
    if(a.bot&&!f[localRound]||a.team!=null||a.id===id||f.missing?.includes(a.id))continue
    if(active&&!active.players.includes(a.id))continue
    if(a.id===berry)notes(a.p,'#ff6550',true)
    else if(!active&&a.id===track)notes(a.p,'#ffda78',true)
    else notes(a.p,'#94f5d0')
  }
  if(active?.kind==='disc'&&active.relay!.shot&&active.relay!.receiver===seat)
    notes(catchZone(active,f.tick),'#ffda78',true)
  if(active?.kind==='bloom'&&leader(active)!==seat){
    beds[active.stage].forEach((p,i)=>{
      if(!active.called||i===target(active))notes(p,shades[blossom(active,i)],true)
    })
  }
  if(active?.kind==='still'&&!active.score[seat])notes(nextMark(active,seat),active.back![seat]==null?'#ffda78':'#ff7551',true)
  if(active&&festivalKind(active.kind))for(const p of goals(active,seat))notes(p,'#ffda78',true)
  return dots.length?result:undefined
}

/** Direction belongs to the campus camera, never the mouse or the actor's
 * facing. Only the requested friend, a brief wave, or the current round is
 * projected. No global names, trail of dots or full-screen result dialog. */
export class TrailHUD{
  private art:TrailArt
  private strip:HTMLElement
  private slots:HTMLElement[]=[]
  private point=new Vector3()
  private sign?:{id:string;until:number;arrival:boolean}
  private grip=new Vector3()
  private tick=-1
  private sampled=0
  private drawn=0
  private revision=''
  constructor(private root:HTMLElement,private view:View,private palm?:(id:string,out:Vector3)=>boolean){
    this.strip=root.querySelector<HTMLElement>('#wl-strip')!
    this.art=new TrailArt(view.scene)
  }
  notice(id:string,now:number,arrival=false){
    this.sign={id,arrival,until:now+(arrival?2200:4200)}
  }
  clear(){
    this.art.clear();this.sign=undefined;this.root.hidden=true
    this.revision='';this.drawn=0;this.tick=-1
    fill(this.strip,'')
    this.strip.removeAttribute('data-hot')
    for(const slot of this.slots)fill(slot,'')
  }
  private lastX=0
  private lastY=0
  private pin(i:number,w:Way){
    let el=this.slots[i]
    if(!el){
      el=this.slots[i]=document.createElement('span')
      el.className='hike-pin';this.root.querySelector('#wl-points')!.appendChild(el)
    }
    const [x,y,z]=w.p,width=screenWidth(),height=screenHeight()
    const v=this.point.set(x,y+w.height,z).project(this.view.camera)
    const bx=w.caption?Math.min(width*.23,86):26
    const low=height*.69,high=Math.min(124,height*.32)
    const behind=v.z>1
    let u=(behind?-v.x:v.x),direction=''
    if(!Number.isFinite(u))u=0
    if(behind)u=u<0?-2:2
    if(u>1-bx*2/width)direction='right'
    if(u<bx*2/width-1)direction='left'
    const px=clamp((.5+.5*u)*width,bx,width-bx)
    let py=direction?height*(.42+i*.126):clamp((.5-v.y*.5)*height,high,low)
    // Let the local player occupy the centre of the frame, even when a
    // flower is directly behind their shoulders on a narrow phone.
    if(!direction&&Math.abs(px-width*.5)<Math.min(39,width*.032))py=Math.min(py,height*.43)
    if(i>0&&Math.abs(this.lastX-px)<52&&Math.abs(this.lastY-py)<42)py=this.lastY-43
    this.lastX=px;this.lastY=py
    el.style.transform='translate3d('+Math.round(px)+'px,'+Math.round(py)+'px,0) translate(-50%,-100%)'
    if(el.dataset.edge!==direction)el.dataset.edge=direction
    fill(el,w.icon+(w.caption?'<span>'+w.caption+'</span>':''))
  }
  private offscreen(p:Vec){
    const v=this.point.fromArray(p).project(this.view.camera)
    return v.z>1||Math.abs(v.x)>.9||v.y<-.92||v.y>.92
  }
  private markers(all:Way[]){
    all.forEach((v,i)=>this.pin(i,v))
    for(let j=all.length;j<this.slots.length;j++)this.slots[j].hidden=true
  }
  draw(f:RoomFrame,id:string,tracked:string|undefined,now:number,visible:boolean,retry:boolean,race?:RaceCue){
    const s=roundParty(f),seat=s?.players.indexOf(id)??-1,me=this.view.w.actor.p
    if(this.sign&&this.sign.until<=now)this.sign=undefined
    if(!s||seat<0||s.phase!=='live')this.art.clear()
    if(f.tick!==this.tick){this.tick=f.tick;this.sampled=now}
    const tick=f.tick+Math.min(.1,(now-this.sampled)/1000)*RATE
    // Animate the flight at the campus frame rate, independent of the HUD.
    if(s?.kind==='disc'&&s.phase==='live'&&seat>=0&&!retry&&s.paused===undefined){
      const holder=s.players[s.carrier!]
      const p=holder===id?me:f.actors.find(a=>a.id===holder)?.p
      const shot=s.relay!.shot
      const palm=(!shot||tick<=shot.start+windup)&&this.palm?.(holder,this.grip)?this.grip:undefined
      const receiver=s.players[s.relay!.receiver]
      const other=receiver===id?me:f.actors.find(a=>a.id===receiver)?.p
      this.art.render(s,seat,p,now,me,tick,palm,other)
    }
    if(s&&festivalKind(s.kind)&&s.phase==='live'&&seat>=0&&!retry&&s.paused===undefined)
      this.art.render(s,seat,undefined,now,me,tick,undefined,undefined,this.palm)
    // A sheet hides UI hints, but a live hand-off or a seated classmate
    // remains visible through the glass. Never leave a frozen throw in midair.
    const meal=f[localRound]?.kind==='parcel'&&f.parcel&&!f.parcel.delivered
    if(!visible||!meal&&seat<0&&!tracked&&!this.sign){
      if(!this.root.hidden){this.root.hidden=true;this.revision=''}
      if(retry||s?.paused!==undefined)this.art.hide()
      return
    }
    const key=s?.key+'.'+s?.phase+'.'+s?.stage+'.'+s?.relay?.shot?.start+'.'+s?.called+'.'+s?.carrier+'.'+s?.paused+'.'+retry+'.'+tracked
    if(key===this.revision&&now-this.drawn<30)return
    this.revision=key;this.drawn=now
    this.root.hidden=false
    if(meal){
      const action=mealAction(f,me)
      // On touch, hand the physical exchange to the campus action under
      // the right thumb. The optional journey remains beside the minimap.
      const travel=action==='steps'||action==='west'
      const to=f.parcel!.accepted?stops.steps:stops.west
      const point=f.actors.find(a=>a.id===f.parcel!.first)!.p
      const heading=to===stops.west?'在西园接饭':'把饭捎给阿禾'
      const target=to===stops.west?point:to.point
      this.markers(this.offscreen(target)||horizontal(target,me)>4?[way(target,ico('flag'),to.name,2)]:[])
      this.strip.removeAttribute('data-hot')
      this.strip.dataset.tone=''
      fill(this.strip,btn('menu','<span>'+ico('flag')+'</span><span><strong>'+heading+'</strong><small>'+to.name+
        '</small></span>','hike-now','本局详情')+(action&&(travel||!this.view.compact)?btn('party-signal',ico(travel?'go':'hand')+
        mealLabels[action]+'<kbd>↵</kbd>','hike-signal'):''))
      return
    }
    if(!s||seat<0){
      const peer=tracked??this.sign?.id
      const a=f.actors.find(a=>a.id===peer&&a.team==null&&!f.missing?.includes(a.id))
      const fresh=this.sign?.id===peer,arrival=fresh&&this.sign?.arrival
      const d=a?dist(a.p,me):0
      const symbol=arrival?'friends':fresh?'hand':'locate'
      this.markers(a&&!arrival&&(fresh||d>22)?[way(a.p,ico(symbol),'',2.5)]:[])
      const label=arrival?'加入了房间':fresh?'向你招手 · '+distance(d):distance(d)
      if(this.strip.dataset.tone)this.strip.dataset.tone=''
      fill(this.strip,a&&(fresh||tracked&&d>3)?btn('menu','<span>'+ico(symbol)+'</span><span><strong>'+esc(a.name)+
        '</strong><small>'+label+'</small></span>','hike-now','查看同伴'):'')
      return
    }
    const crew=s.players.map(pid=>f.actors.find(a=>a.id===pid)!)
    const marks:Way[]=[]
    const game=outingInfo(s.kind,s.course),remain=clockFor(s,f.tick)
    let action='',meter=false
    let icon=ico('friends'),title:string=game.title,text='',clock=times(remain),signal=false,tone=''
    if(race){
      ;({title,text,icon,clock,tone}=race)
    }else if(retry||s.paused!==undefined){
      title=retry?'正在重连':'等同伴回来';icon=ico('wifi');this.art.hide()
    }else if(s.phase==='offer'){
      title=s.players.length===1?'等朋友应约':'准备集合'
      text=game.title
    }else if(s.phase==='gather'){
      const spot=startingSpot(s.kind,seat,s.players.length,s.course).p
      const arrived=atStart(crew[seat],s)
      title=arrived?'等同伴到齐':'回到起点';text=game.place
      if(!arrived&&horizontal(me,spot)<85)marks.push(way(spot,ico('flag'),'集合',.8))
    }else if(s.phase==='count'){
      title='准备出发';text=game.title;clock=String(remain);icon=ico('timer')
    }else if(s.phase==='over'){
      title=result(s,f,id);icon=ico('medal');text='查看成绩';clock=''
    }else{
      const carrier=s.carrier===undefined?undefined:seat===s.carrier?me:crew[s.carrier].p
      if(s.kind!=='disc'&&!festivalKind(s.kind))this.art.render(s,seat,carrier,now,me)
      if(festivalKind(s.kind)){
        const cue=festivalCue(s.kind,s,seat,me,f.tick)
        title=cue.title;text=cue.text;icon=cue.icon;tone=cue.tone;meter=cue.heat
        action=cue.action;signal=!!action
        if(cue.mark&&(cue.mark.caption||this.offscreen(cue.mark.p)))marks.push(cue.mark)
      }else if(s.kind==='disc'){
        const r=s.relay!,mine=seat===s.carrier,receiving=r.receiver===seat,goal=catchZone(s,tick)
        const caught=nearDisc(me,goal),ready=f.tick>=r.readyAt
        icon=discIcon
        text='已接 '+s.stage+' / '+discGoal
        if(!ready){
          title=r.miss?'差一点':'接住了！'
          if(r.streak>1)title='连传 '+r.streak+' 次'
        }else if(r.shot){
          title=receiving?(caught?'站稳接盘':'跑向金圈'):mine?'飞盘已抛出':'等同伴接盘'
          if(receiving){
            if(caught)tone='go'
            else if(this.offscreen(goal))marks.push(way(goal,discArrow,'',.6))
          }
        }else if(mine){
          signal=canToss(s,seat,me,f.tick)
          title=signal?'看准落点':'回到岸边'
          if(signal&&nearDisc(crew[r.receiver].p,goal))tone='go'
          if(!signal)marks.push(way(discLane(r.lanes[seat]),ico('revert'),'',.6))
        }else title=receiving?'准备接盘':'等同伴传盘'
      }else if(s.kind==='bloom'){
        const mine=leader(s)===seat,flower=desired(s),goal=beds[s.stage][target(s)]
        const here=(p:Vec)=>horizontal(p,goal)<=bloomRadius&&Math.abs(p[1]-goal[1])<.9
        const found=crew.find((a,i)=>i!==leader(s)&&here(a.p))
        const name=flowerNames[flower]
        icon=mine||s.called?flowerIcon(flower):ico('flower')
        title=mine?(s.called?'跟同伴会合':'找'+name):s.called?'一起找'+name:'看花带路'
        text=stamps(s)
        if(mine){
          signal=!s.called
          if(found)title=here(me)?'正在盖印':'同伴找到了'
          if(found&&!here(me))marks.push(way(found.p,ico('flag'),'',2.4))
        }else{
          if(s.called&&here(me))title=here(crew[leader(s)].p)?'正在盖印':'等同伴过来'
          else if(!s.called)title='等同伴传花讯'
          beds[s.stage].forEach((p,i)=>{
            const which=blossom(s,i)
            if(s.called&&(which!==flower||here(me)))return
            marks.push(way(p,flowerIcon(which),'',1.36))
          })
        }
      }else if(s.kind==='fruit'){
        const mine=s.carrier===seat
        const outside=horizontal(me,grove)>radius
        icon=fruitIcon;clock=String(clockFor(s,f.tick,s.next))+' 秒'
        title=outside?'快回到圈里':mine?'追上同伴':'躲开荔枝'
        text='第 '+(s.stage+1)+' 轮 · 烫到 '+s.score[seat]+' 次'
        if(outside)marks.push(way(grove,ico('revert'),'',.6))
      }else{
        const c=courseOf(s),back=s.back![seat],light=trafficLight(s),x=progress(me,s)
        const gate=c.gates[s.passed?.[seat]??0]
        tone=light;icon=ico(light==='go'?'walk':light==='slow'?'timer':'pause')
        title=tones[light];text=Math.max(0,Math.ceil(c.length-x-.01))+' 米'
        if(s.score[seat]){title='第 '+s.score[seat]+' 名';text='已冲线';tone='';icon=ico('medal')}
        else if(back!=null||!validLane(me,s)){
          tone='stop';icon=ico('revert')
          title=validLane(me,s)?'退回脚印':'回到跑道'
          text=validLane(me,s)?'后退 '+Math.max(1,Math.ceil(x-(back??0)/10-.01))+' 米':'沿红线回场'
          if(gate&&back===(gate.x-2)*10)title='漏过旗门'
        }else if(gate){
          text='旗门 '+((s.passed?.[seat]??0)+1)+' / '+c.gates.length
          marks.push(way(nextMark(s,seat),ico('flag'),Math.max(1,Math.ceil(gate.x-x))+' 米',2.42))
        }
      }
    }
    this.markers(marks)
    if(this.strip.dataset.tone!==tone)this.strip.dataset.tone=tone
    // Clock text changes in place. A thumb held across a second boundary
    // must still be able to pass to a friend.
    const label='<span>'+icon+'</span><span><strong>'+title+'</strong>'+(text?'<small>'+text+'</small>':'')+'</span>'
    const bar=meter?'<i class="hike-heat" aria-hidden="true"></i>':''
    const verb=action||(s.kind==='disc'?'抛盘':'传花讯')
    if(race){
      // Distance, rank and the signal may all change beneath a thumb.
      // Keep the same menu target through every lap and hand-off.
      fill(this.strip,btn('menu','<span></span><span><strong></strong><small></small></span><time></time>','hike-now','本局详情'))
      const menu=this.strip.querySelector('button')!
      const heading=menu.querySelector('strong')!,hint=menu.querySelector('small')!
      fill(menu.firstElementChild as HTMLElement,icon)
      if(heading.textContent!==title)heading.textContent=title
      if(hint.textContent!==text)hint.textContent=text
      hint.hidden=!text
      menu.querySelector('time')!.hidden=!clock
    }else fill(this.strip,btn('menu',label+bar+(clock?'<time></time>':''),'hike-now','同行 · '+title)+
      (signal?btn('party-signal',ico(action?'hand':'send')+verb+'<kbd>↵</kbd>','hike-signal'):''))
    const level=meter?heat(s,tick):0
    if(meter)this.strip.style.setProperty('--heat',(level*100).toFixed(1)+'%')
    const ready=meter&&hot(level)&&f.tick>=(s.safe??0)
    if(this.strip.hasAttribute('data-hot')!==ready)this.strip.toggleAttribute('data-hot',ready)
    if(meter){
      // Change the instruction in place. Never replace the button under
      // a thumb the instant the timing window opens or closes.
      const hint=this.strip.querySelector('strong')!,message=ready?'现在翻锅':title
      if(hint.textContent!==message)hint.textContent=message
    }
    const time=this.strip.querySelector('time')
    if(time&&time.textContent!==clock)time.textContent=clock
  }
}
