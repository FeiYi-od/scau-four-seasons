// SPDX-License-Identifier: MIT
import type {Assets} from '../app/assets'
import type {HUD} from '../ui/hud'
import type {World} from '../kernel/world'
import type {View} from '../view/scene'
import {warmStudentCollar} from '../view/avatar/human'
import {dist} from '../kernel/math'
import {canSeparateOnJoin,roomLanding} from './placement'
import {RoomStage} from './stage'
import {RoomRides} from './rides'
import {drivenPose} from './vehicleTrack'
import {CampusLink,readInvite} from './link'
import {RoomPanel} from './panel'
import {beforeWalk,PartyTrip,signalFor} from './partyClient'
import {SoloTrip} from './soloTrip'
import {playingAgain,type Choice} from './solo'
import {mealAction,mealLabels} from './soloSheet'
import {bearings,TrailHUD} from './trailHUD'
import type {Party} from './party'
import {roomOccupancy} from './labels'
import {CircuitHUD} from './circuitHUD'
import {MatchHUD} from './match'
import {buildDom} from './shell'
import {MatchControls} from './input'
import {PassingDialogue,passingPrompt} from './dialogue'
import {matchCue,roomCue} from './audio'
import {venues,stops,enrollment} from './venues'
import {RATE,roundParty,type RoomActor,type RoomFrame,type Sport} from './types'
import './rooms.css'
import './hall.css'
import './student.css'
import './party.css'

const incoming=()=>readInvite(location.hash)
export class CampusRoom{
  private shell=buildDom()
  private get=<T extends HTMLElement=HTMLElement>(id:string)=>this.shell.querySelector<T>('#wl-'+id)!
  private link:CampusLink
  private lounge:RoomPanel
  private trip:PartyTrip
  private solo?:SoloTrip
  private get player(){return this.solo?.id??this.link.id}
  private get available(){return !!this.solo||this.link.state==='online'}
  private trail:TrailHUD
  private match:MatchHUD
  private circuit:CircuitHUD
  private get panel(){return this.lounge.visible}
  private frame?:RoomFrame
  private stage?:RoomStage
  private nextEvent=0
  private lastChime=-Infinity
  private active=false
  private watching=false
  private closingUntil=0
  private openWhenFree=false
  private watchUntil=0
  private previewUntil=0
  private locked=false
  private pads:MatchControls
  private dialogue=new PassingDialogue()
  private arrival?:{sport:Sport;after:number;until:number;last:number}
  private checkSpawn=false
  private calloutUntil=0
  private rideNotice?:string
  private lastPose=0
  private lastUI=0
  private star?:RoomActor
  private autoJoin=!!incoming()
  constructor(private w:World,private view:View,private hud:HUD,private data:Assets,version:string,mods?:import('./packs').Rules,admission?:import('../ui/admission/print').StudentSource){
    if(data.atelier)warmStudentCollar(data.body,view.player.rig.hip)
    this.link=new CampusLink('ws2.campus.'+version.replace(/[^\w.:-]/g,'-').slice(0,78),mods)
    this.pads=new MatchControls(this.get('move'),this.get('shots'),()=>this.controlling?this.star:undefined,value=>this.solo?this.solo.drive(value):this.link.send(value))
    this.lounge=new RoomPanel(this.shell,this.link,()=>this.close(),admission)
    this.trip=new PartyTrip(this.link,this.lounge,w,view,()=>this.close(),()=>this.readyToTravel(),s=>this.message(s))
    this.trail=new TrailHUD(this.get('hike'),view,(id,out)=>!!this.stage?.grip(id,out))
    this.circuit=new CircuitHUD(this.link,()=>hud.openRoom(),()=>this.solo)
    this.match=new MatchHUD(this.shell,this.pads,view.compact)
    this.shell.classList.toggle('touch',view.compact)
    hud.controls.onRoomPad=p=>{
      if(this.panel){this.lounge.cursor.pad(p,()=>this.lounge.back());return true}
      if(this.circuit.active){this.circuit.pad(p);return true}
      if(this.active){this.match.padMenu(p,key=>this.act(key));return true}
      // Keep the left stick live. D-pad replies are reserved only while
      // an unblocked, optional invitation is visible on foot.
      if(this.solo&&p.hit('menu')&&hud.controls.active){hud.openRoom();return true}
      if(this.canSignal()&&(p.hit('right')||p.hit('y')&&this.handoff())){this.act('party-signal');return true}
      if(hud.inviting&&hud.controls.active&&(p.hit('right')||p.hit('left'))){
        return hud.answerInvitation(p.hit('right')?'Enter':'Backspace')
      }
      return false
    }
    hud.onRoomChoice=key=>this.act(key)
    hud.controls.onRoomRide=()=>!this.active&&!this.panel&&!hud.paused&&!hud.phone.open&&
      !!this.stage?.rides?.interact()
    hud.roomRide=()=>!this.active&&!this.panel?this.stage?.rides?.hint:undefined
    hud.controls.onRoomPadEnd=()=>{this.pads.releasePad();this.circuit.padEnd()}
    hud.roomHandoff=()=>this.handoff()
    hud.phone.outings=()=>({playing:this.solo?.title,online:this.link.sharedLocked})
    hud.onRoom=(start,back)=>this.open(start,back)
    this.link.onChange=()=>this.changed()
    this.link.onFrame=f=>this.receive(f)
    this.shell.addEventListener('click',e=>{
      if(e.target===this.get('glass')){this.close();return}
      const a=(e.target as Element).closest<HTMLElement>('[data-wl]')
      if(a){e.stopPropagation();this.act(a.dataset.wl!)}
    })
    this.shell.oncontextmenu=e=>{if(!(e.target instanceof HTMLInputElement))e.preventDefault()}
    this.shell.addEventListener('pointerdown',e=>e.stopPropagation())
    this.shell.addEventListener('pointerup',e=>e.stopPropagation())
    addEventListener('keydown',e=>this.keyboard(e),true)
    addEventListener('keyup',e=>this.keyboard(e),true)
    const release=()=>{if(this.circuit.active){this.circuit.release();this.pads.reset()}if(this.active){this.pads.reset();this.pads.push()}}
    addEventListener('blur',release)
    document.addEventListener('visibilitychange',()=>{
      if(document.hidden){this.dialogue.cover(performance.now());release()}
    })
    addEventListener('pagehide',()=>{
      if(this.panel)this.close()
      if(this.solo)this.stopSolo()
      this.link.leave()
    })
    addEventListener('offline',()=>this.link.disconnected())
    addEventListener('online',()=>this.link.recovered())
    // Pasting a second link over an open tab changes only the fragment.
    // Never switch rooms or send an invitation until the player confirms.
    addEventListener('hashchange',()=>{
      if(!['offline','failed'].includes(this.link.state))return
      const code=incoming()
      this.lounge.incoming(code)
      this.autoJoin=!!code&&!this.panel
    })
    this.sync()
  }
  inspect(){
    // Keep the invitation and the reconnect credential out of Agent APIs,
    // exports and saved games. Observer access is read-only.
    const ride=this.stage?.rides
    const solo=this.solo
    return structuredClone({state:this.link.state,
      ...(solo&&{solo:{...solo.choice,id:solo.id,started:solo.started,finished:solo.finished,party:solo.party}}),id:this.link.id,visible:this.panel,match:!!this.star,watching:this.watching,frame:this.frame,
      sharedVehicles:this.link.sharedVehicles,sharedBins:this.link.sharedBins,passenger:ride?.passenger&&{...ride.passenger,p:this.w.actor.p,eye:this.w.eye},
      renderedVehicles:ride?.inspect()??[]})
  }
  private handoff(){
    if(!this.solo||this.panel||!this.frame||!this.hud.availableForInvitation)return
    const action=mealAction(this.frame,this.w.actor.p)
    if(action==='receive'||action==='deliver')return mealLabels[action]
  }
  private canSignal(){
    if(this.panel||!this.frame||!this.hud.availableForInvitation||this.hud.inviting)return false
    return !!(this.solo&&mealAction(this.frame,this.w.actor.p)||signalFor(this.frame,this.player,this.w.actor.p))
  }
  private keyboard(e:KeyboardEvent){
    if(e.isComposing||this.hud.editing||this.link.localActivity&&!this.solo)return
    const press=e.type==='keydown'&&!e.repeat
    if(e.code==='F2'&&!e.altKey&&!e.metaKey&&!e.ctrlKey){
      e.preventDefault();e.stopImmediatePropagation()
      if(press&&!this.active)this.panel?this.close():this.hud.openRoom()
      else if(press&&performance.now()<this.closingUntil)this.openWhenFree=!this.openWhenFree
      return
    }
    if(this.panel){
      e.stopImmediatePropagation()
      this.lounge.cursor.keyboard(e,()=>this.lounge.back(),key=>this.act(key))
      return
    }
    if(this.circuit.active){this.circuit.key(e);return}
    if((e.ctrlKey||e.metaKey||e.altKey)&&(!this.active||e.type!=='keyup'))return
    if(!this.active){
      if(this.solo&&e.code==='Escape'&&this.hud.controls.active){
        e.preventDefault();e.stopImmediatePropagation()
        if(press)this.hud.openRoom()
        return
      }
      if((e.code==='Enter'||e.code==='NumpadEnter'||e.code==='KeyE'&&this.handoff())&&this.canSignal()){
        e.preventDefault();e.stopImmediatePropagation()
        if(press)this.act('party-signal')
        return
      }
      if(this.frame&&this.hud.inviting&&this.hud.controls.active&&!this.hud.phone.open&&!this.hud.paused&&
        (e.code==='Enter'||e.code==='NumpadEnter'||e.code==='Backspace')){
        if(e.type==='keydown'&&this.hud.answerInvitation(e.code,e.repeat)){
          e.preventDefault();e.stopImmediatePropagation()
        }
      }
      return
    }
    if(this.match.inPrompt){
      e.stopImmediatePropagation()
      this.loungePrompt(e,press);return
    }
    e.stopImmediatePropagation();e.preventDefault()
    if(press&&e.code==='KeyH'){this.match.help();return}
    if(e.code==='Escape'||e.code==='KeyX'){
      if(press)this.act('quit')
      return
    }
    if(this.watching)return
    if(this.frame?.game?.phase==='over'){
      if(press&&e.code==='Enter')this.act('again')
      return
    }
    if(/^(Arrow(Up|Left|Down|Right)|Key[WASDJKIRO]|Space|ShiftLeft|ShiftRight)$/.test(e.code))this.pads.key(e)
  }
  private loungePrompt(e:KeyboardEvent,press:boolean){
    e.preventDefault()
    if(!press)return
    if(e.code==='Escape'||e.code==='KeyX'){this.act('resume');return}
    if(e.code==='Tab'||e.code.startsWith('Arrow')){
      this.get('exit').querySelector<HTMLButtonElement>('button:not(:focus)')?.focus({preventScroll:true})
    }else if(e.code==='Space'||e.code==='Enter'){
      this.act((document.activeElement as HTMLElement)?.dataset.wl==='quit-now'?'quit-now':'resume')
    }
  }
  private get controlling(){
    const f=this.frame,g=f?.game
    return !this.match.inPrompt&&!!this.star&&this.available&&!!g&&g.phase!=='over'&&!f?.missing?.some(id=>g.players.includes(id))
  }
  private lock(){
    const want=this.active||this.panel||this.circuit.active,c=this.hud.controls
    if(want===this.locked)return
    this.locked=want
    if(want){c.mouse.suspend();c.reset();c.active=false;c.phoneWalk=false}
    else if(!this.hud.paused&&!this.hud.editing&&!this.view.transit?.active){c.active=true;c.reset()}
    document.body.classList.toggle('wl-busy',want)
  }
  get sharedLocked(){return this.link.sharedLocked}
  // An agreed rule cannot be dropped while still advertising it to peers.
  leaveOnSharedFailure(){if(this.link.sharedLocked)this.link.leave()}
  setSharedMods(keys:import('./packs').Rules){this.link.setSharedMods(keys)}
  acquireLocalActivity(){
    if(this.panel)throw Error('请先关闭同行面板。')
    return this.link.acquireLocalActivity()
  }
  withLocalActivity<T>(run:()=>Promise<T>){
    return this.link.withLocalActivity(run)
  }
  private open(start?:'solo'|'games',back?:()=>void){
    if(this.active||this.hud.editing||this.link.localActivity&&!this.solo||this.solo&&!this.solo.started)return
    if(this.circuit.active)this.circuit.release()
    this.lounge.open(start,this.frame,back)
    this.hud.sound.click();this.lock();this.sync()
  }
  private close(){
    if(this.panel&&this.solo?.finished){this.stopSolo();return}
    if(this.panel)this.lounge.hide()
    ;(document.activeElement as HTMLElement)?.blur?.()
    this.lock();this.sync()
  }
  private message(text:string,ms=3100){
    if(this.panel)this.lounge.note(text,ms)
    else {
      if(this.hud.inviting)this.dialogue.dismiss()
      this.get('say').textContent=text;this.get('say').hidden=false;this.calloutUntil=performance.now()+ms
    }
  }
  private clearField(){
    this.trip.clear();this.trail.clear();this.circuit.clear();this.lock()
    this.nextEvent=this.lastPose=0
    this.frame=undefined;this.star=undefined;this.arrival=undefined;this.dialogue=new PassingDialogue()
    this.stage?.dispose();this.stage=undefined;this.view.sharedRoom=undefined
    this.watchUntil=this.previewUntil=0;this.gameplay(false)
    this.get('say').hidden=true
    this.hud.roomBearings=undefined
  }
  private startSolo(choice:Choice,again?:Party){
    if(!this.readyToTravel())return
    const busy=beforeWalk(this.w,this.frame,this.player)
    if(busy){this.message(busy,this.panel?0:3100);return}
    if(this.solo)this.stopSolo()
    let release:(()=>void)|undefined
    try{
      release=this.link.acquireLocalActivity()
      this.solo=new SoloTrip(this.w,this.view,choice,release,this.link.nickname,again)
    }catch(e){
      release?.()
      this.message(e instanceof Error?e.message:'暂时无法出发。')
      return
    }
    this.close()
  }
  private stopSolo(){
    if(!this.solo)return
    this.solo.end()
    this.solo=undefined
    this.pads.reset()
    if(this.panel)this.lounge.hide()
    this.clearField()
    this.sync()
  }
  private soloAction(action:string){
    const solo=this.solo!,f=this.frame
    if(action==='quit'||action==='party-drop'){
      const next=solo.finished&&action==='party-drop'
      this.stopSolo()
      if(next)this.open('solo')
    }else if((action==='again'||action==='party-again')&&solo.finished){
      this.startSolo(playingAgain(solo.choice),solo.party)
    }else if(f&&action==='party-signal'){
      const meal=mealAction(f,this.w.actor.p)
      if(meal==='steps'||meal==='west'){
        if(this.readyToTravel())this.w.request({type:'travel',id:stops[meal].id})
        return
      }
      if(meal){solo.drive({op:'parcel',act:meal});return}
      const v=signalFor(f,solo.id,this.w.actor.p)
      if(v)solo.drive(v)
    }
  }
  private playSolo(now:number){
    const solo=this.solo!
    if(this.star&&this.controlling&&now-this.lastPose>=55){this.pads.push();this.lastPose=now}
    const f=solo.advance(this.panel||this.hud.paused||this.hud.phone.open||this.match.inPrompt)
    if(!f)return
    if(typeof f==='string'){this.stopSolo();this.message(f);return}
    if(!this.stage){
      this.stage=new RoomStage(this.view,this.data)
      this.view.sharedRoom=this.stage
    }
    this.receive(f)
    if(solo.finished&&!f.game)this.open()
  }
  private changed(){
    const link=this.link
    this.lounge.changed()
    if(link.state!=='online')this.hud.roomBearings=undefined
    if(link.state==='retry'&&this.active)this.pads.reset()
    if(link.state==='offline'||link.state==='failed'){
      this.clearField()
      if(link.state==='failed'&&!this.panel)this.message(link.error,6000)
    }
    if(link.state==='online'){
      this.checkSpawn=!this.stage
      this.stage??=new RoomStage(this.view,this.data)
      if(link.sharedVehicles)this.stage.rides??=new RoomRides(this.w,this.view,link,()=>this.pose(),s=>{
        this.rideNotice=s;this.message(s)
      })
      this.view.sharedRoom=this.stage
      this.pose()
      if(incoming()){
        try{history.replaceState(null,'',location.pathname+location.search)}catch{}
      }
    }
    this.sync()
  }
  private readyToTravel(){
    const s=this.w.state
    if(this.w.actor.riding||this.w.movement?.ridingLocal?.()||this.stage?.rides?.passenger){this.message('先下车，才能使用场地传送。');return false}
    if(s.badminton||s.football||s.social?.match||s.training||this.w.actor.transition||this.view.transit?.active){
      this.message('先结束当前活动，再去赴约。');return false
    }
    return true
  }
  private travel(id:string){
    this.close()
    const point=this.w.defs.get(id)
    const roster=this.frame?.actors.filter(a=>!a.bot)??[]
    const slot=roster.findIndex(a=>a.id===this.link.id)
    if(point?.anchor&&slot>0){
      const at=this.w.landing(point)
      const p=roomLanding(this.w,at,slot,roster,this.link.id)
      if(p){this.w.request({type:'visit',p,yaw:at.yaw,pitch:at.pitch});return}
    }
    this.w.request({type:'travel',id})
  }
  private act(action:string){
    const link=this.link
    if(action==='menu'){this.hud.openRoom();return}
    this.hud.sound.click()
    const choice=this.lounge.selection(action)
    if(choice){this.startSolo(choice);return}
    if(this.lounge.handle(action,this.frame))return
    if(action==='guide'&&this.active){this.match.help();return}
    if(action==='resume'){this.match.resume();return}
    if(action==='quit'&&this.match.confirm())return
    if(action==='quit-now')action='quit'
    if(this.solo){this.soloAction(action);return}
    if(action==='quit'&&this.watching){this.watchUntil=0;this.gameplay(false);this.sync();return}
    if(action==='quit'){
      if(link.send({op:'exit'}))this.closingUntil=performance.now()+3000
      if(link.state!=='online')link.leave()
      return
    }
    if(link.state!=='online')return
    if(this.frame&&this.trip.act(action,this.frame))return
    if(action==='wave'){link.send({op:'wave'});this.close();return}
    if(action==='again'){
      if(!this.match.again&&!this.frame?.missing?.some(id=>this.frame?.game?.players.includes(id))&&link.send({op:'again'}))this.match.request()
      return
    }
    if(action==='decline'){this.dialogue.dismiss();this.close();return}
    if(action==='cancel'){link.send({op:'cancel'});return}
    if(action==='accept'){
      if(!this.readyToTravel())return
      if(this.frame?.parcel?.holder===link.id&&!this.frame.parcel.delivered){this.message('请先把饭递给朋友，或退回西园。');return}
      link.send({op:'accept'});this.close();return
    }
    if(action==='watch'&&this.frame?.game){
      if(this.readyToTravel()){
        this.watchUntil=performance.now()+30000;this.previewUntil=0
        this.travel(venues[this.frame.game.sport].id)
      }
      return
    }
    if(action==='west'||action==='steps'){if(this.readyToTravel())this.travel(stops[action].id);return}
    if(action==='offer'||action==='receive'||action==='return'||action==='deliver'||action==='take'){
      link.send({op:'parcel',act:action});this.close();return
    }
    if(['bird','spar','doubles','pair','duel','drill'].includes(action)){
      if(!this.readyToTravel())return
      if(this.frame?.parcel?.holder===link.id&&!this.frame.parcel.delivered){this.message('先交接饭袋或退回西园，就能去打球。');return}
      const sport=action==='bird'||action==='spar'||action==='doubles'?'badminton':'football'
      const format=action==='doubles'?'doubles':action==='spar'||action==='drill'?'practice':action==='pair'?'together':'versus'
      link.send({op:'ask',sport,format});this.close()
    }
  }
  private pose(){
    if(this.stage?.rides?.passenger)return
    const a=this.w.actor,u=this.w.state.playerPortrait??this.view.movementDefault
    const vehicle=this.link.sharedVehicles?drivenPose(this.w):undefined
    const bins=this.stage?.rides?.bins?.samples(!!vehicle)
    const mode=vehicle||a.riding?'ride':a.seated?'sit':a.water?.swimming?'swim':'foot'
    const cue=mode==='foot'?this.view.movementCue?.():undefined
    this.link.send({op:'pose',p:a.p,yaw:a.facing?.yaw??a.yaw,
      look:u?.look,hair:u?.style,dye:u?.dye,height:u?.height,attire:this.w.state.appearance?.outfit??u?.attire,speed:Math.min(250,Math.hypot(a.v[0],a.v[2])),
      mode,...(cue?{cue}:{}),...(vehicle?{vehicle}:{}),...(bins?{bins}:{})})
  }
  private gameplay(on:boolean,watching=false){
    if(this.active===on&&this.watching===watching)return
    this.watching=watching
    if(this.stage)this.stage.watching=watching
    this.active=on
    this.match.show(on,watching,this.frame?.game)
    if(on){
      // Use the ordinary HUD handoff to dismiss a map or phone opened
      // while waiting. Our active flag prevents re-opening this panel.
      if(this.hud.worldMap.open||this.hud.phone.open)this.hud.openRoom()
      this.get('say').hidden=true;this.calloutUntil=0
      this.close()
    }
    this.lock()
    // The other client may already have received the end of a match.
    // Honour F2 pressed while our own exit acknowledgement was in flight.
    const reopen=!on&&this.openWhenFree&&performance.now()<this.closingUntil
    this.closingUntil=0;this.openWhenFree=false
    if(reopen&&this.link.state==='online')this.hud.openRoom()
  }
  private chime(kind:'arrival'|'invite',now:number){
    if(document.hidden||this.active||now-this.lastChime<420&&kind==='arrival')return
    this.hud.sound.remote(roomCue(kind,this.w.state.tick))
    this.lastChime=now
  }
  private receive(f:RoomFrame){
    const l=this.link,id=this.player,now=performance.now(),o=f.offer
    // A resumed connection may receive one compatibility snapshot before
    // its v2 subscription gets back to the server. It contains riders but
    // omits all vehicles. An actual release always marks the guest on foot.
    if(l.sharedVehicles&&this.stage?.rides?.passenger&&!f.vehicles&&!f.bins&&
       f.actors.some(a=>a.id===id&&a.mode==='ride'))return
    if(f.game&&!this.frame?.game)this.previewUntil=now+7800
    const party=roundParty(f),prior=roundParty(this.frame)
    if(!this.lounge.quiet&&(o&&!this.frame?.offer&&o.host!==id&&o.format!=='practice'||
       party?.phase==='offer'&&party.key!==prior?.key&&party.players[0]!==id))this.chime('invite',now)
    if(party?.players.includes(id)&&party.key===prior?.key&&
        (party.phase!==prior.phase||party.stage!==prior.stage||party.carrier!==prior.carrier||party.called&&!prior.called||
         party.seating?.mode==='dash'&&prior.seating?.mode!=='dash'||party.flipped!==undefined&&prior.flipped===undefined||
         party.passed?.[party.players.indexOf(id)]!==prior.passed?.[prior.players.indexOf(id)]))this.chime('arrival',now)
    const former=this.frame?.lobby,wasControlling=this.controlling
    const changedHold=!!this.frame?.missing?.length!==!!f.missing?.length
    const changedPlay=this.frame?.game?.phase!==f.game?.phase||this.frame?.game?.owner!==f.game?.owner
    this.frame=f
    const racing=this.circuit.active
    this.circuit.update(f,now)
    if(racing!==this.circuit.active){this.lock();this.get('say').hidden=true}
    if(former&&f.lobby?.owner===id&&former.owner!==id)this.message('你接任了房主，可在同行里管理房间。')
    this.star=f.game?.players.includes(id)?f.actors.find(a=>a.id===id):undefined
    if(wasControlling&&!this.controlling)this.pads.reset()
    if(!f.game||this.star)this.watchUntil=this.previewUntil=0
    if(this.watchUntil&&now>this.watchUntil){
      this.watchUntil=0;this.message('场地还没准备好，请再试一次。')
    }
    const watch=!!(f.game&&!this.star&&(this.watching||(this.watchUntil&&
      !this.view.journey.pending&&!this.view.transit?.active&&dist(this.w.actor.p,venues[f.game.sport].point)<16)))
    if(watch)this.watchUntil=0
    this.gameplay(!!this.star||watch,watch)
    if(this.circuit.active)this.checkSpawn=false
    if(this.checkSpawn&&f.actors.some(a=>a.id===id)){
      this.checkSpawn=false
      const a=this.w.actor,peers=f.actors.filter(a=>!a.bot),slot=peers.findIndex(x=>x.id===id)
      if(slot>0&&!this.stage?.rides?.passenger&&!this.active&&!this.hud.paused&&!this.view.journey.pending&&canSeparateOnJoin(this.w)&&
        peers.slice(0,slot).some(x=>dist(x.p,a.p)<.68)){
        const p=roomLanding(this.w,a,slot,peers,id)
        if(p)this.w.request({type:'visit',p,yaw:a.yaw,pitch:a.pitch})
      }
    }
    const seated=!!this.stage?.rides?.passenger
    this.stage?.push(f,id,now)
    if(!this.solo)this.trip.receive(f,now)
    if(!seated&&this.stage?.rides?.passenger&&this.calloutUntil){
      // A passenger may take a newly vacated seat before the previous
      // attempt's hint expires. Keep unrelated invitations and dialogue.
      const note=this.get('say')
      if(this.rideNotice&&note.textContent===this.rideNotice){
        note.hidden=true;this.calloutUntil=0
      }
      this.rideNotice=undefined
    }
    if(o&&enrollment(o).includes(id)&&(o.guest||o.format==='practice')&&!o.ready.includes(id)){
      if(!this.arrival){
        if(!this.readyToTravel()){l.send({op:'cancel'});return}
        this.arrival={sport:o.sport,after:now+320,until:now+34000,last:0}
        const v=venues[o.sport]
        if(dist(this.w.actor.p,v.point)>3)this.travel(v.id)
        else this.close()
      }
      const t=this.arrival,v=venues[t.sport]
      if(now>t.until){
        l.send({op:'cancel'});this.arrival=undefined;this.message('场地暂时到不了，已取消这次约球。')
      }else if(now>t.after&&now-t.last>650&&dist(this.w.actor.p,v.point)<15&&
         Math.abs(this.w.actor.p[1]-v.point[1])<1.85&&!this.view.journey.pending&&!this.view.transit?.active){
        t.last=now;this.pose();l.send({op:'ready'})
      }
    }else this.arrival=undefined
    for(const e of f.events){
      if(e.id<=this.nextEvent)continue
      this.nextEvent=e.id
      if(f.tick-e.at>2*RATE)continue
      if(this.star&&f.game){
        const at=f.actors.find(a=>a.id===e.actor)?.p??f.game.ball
        const cue=matchCue(e,this.w.state.tick,dist(this.star.p,at),(at[0]-this.star.p[0])*.04)
        if(cue&&!document.hidden)this.hud.sound.remote(cue)
      }
      // The speaker already has a response line for this proposal or handoff.
      if(e.kind==='line'&&(o&&e.actor===venues[o.sport].actor||
        f.parcel?.offerUntil&&e.actor===f.parcel.holder&&e.actor!==id||
        f.parcel?.holder===id&&!f.parcel.accepted&&e.actor===stops.west.actor))continue
      if((e.kind==='wave'||e.kind==='arrival')&&e.actor&&e.actor!==id){
        if(!this.lounge.quiet&&!this.active&&!party){
          if(!this.panel)this.trail.notice(e.actor,now,e.kind==='arrival')
          if(former&&e.kind==='arrival')this.chime('arrival',now)
        }
        continue
      }
      if(e.kind==='line'){
        this.get('say').textContent=(e.by?e.by+'　':'')+e.text
        this.calloutUntil=now+3150
        this.get('say').hidden=false
      }
    }
    // MatchControls also reads the current service phase. Never spend
    // the first input after a point or reconnect waiting for a HUD poll.
    if(changedPlay||changedHold||wasControlling!==this.controlling||now-this.lastUI>=80){this.sync();this.lastUI=now}
  }
  private sync(){
    const l=this.link,id=this.player,f=this.frame,linked=l.state==='online'||l.state==='retry'
    const p=this.w.actor.p,now=performance.now()
    const prompt=l.state==='online'&&f&&!this.active&&!this.circuit.active?passingPrompt(f,id,p,now<this.previewUntil):undefined
    const display=!document.hidden&&!this.panel&&this.hud.availableForInvitation
    const line=this.dialogue.update(prompt,now,display&&!(this.lounge.quiet&&prompt?.invite))
    this.hud.invite(line)
    this.hud.roomShortcut(linked&&f?roomOccupancy(f):'',l.state==='retry',!!prompt?.invite&&!line)
    this.hud.roomBearings=this.available&&f&&!this.active&&!this.circuit.active?bearings(f,id,this.lounge.tracked):undefined
    if(f&&linked&&this.panel)this.lounge.sync(f,p)
    const g=f?.game,me=this.star??(this.watching?f?.actors.find(a=>a.team===0):undefined)
    if(!this.active||!g||!me||!f)return
    this.match.draw(f,g,me,l.state==='retry',this.hud.controls.usingPad)
  }
  update(){
    if(this.autoJoin&&!this.link.localActivity&&!this.hud.editing&&!this.active&&!this.view.transit?.active&&!this.view.journey.pending&&!document.getElementById('boot')){
      this.autoJoin=false;this.hud.openRoom()
    }
    const now=performance.now()
    if(this.solo)this.playSolo(now)
    this.stage?.rides?.update(now)
    const covered=this.panel||document.hidden,pad=this.hud.controls.usingPad
    const race=this.circuit.cue(now,covered,pad,this.view.compact,this.hud.guided)
    this.match.event(race,this.circuit,covered,pad)
    if(this.frame)this.trail.draw(this.frame,this.player,this.lounge.tracked,now,
      !this.active&&!covered&&(!!race||this.hud.availableForInvitation&&!this.hud.inviting),this.link.state==='retry',race)
    if(this.panel)this.lounge.update(now,this.hud.controls.usingPad)
    if(this.link.state==='online'&&now-this.lastPose>=(this.active?55:83)){
      this.lastPose=now
      if(this.star)this.pads.push()
      else this.pose()
    }
    if(this.active)this.match.update(now)
    if(this.calloutUntil&&now>this.calloutUntil){this.get('say').hidden=true;this.calloutUntil=0}
  }
}
