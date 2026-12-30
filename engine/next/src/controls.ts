// SPDX-License-Identifier: MIT
// Consume the same look deltas, stick, pointer lock, keyboard and camera
// switch as the campus. No second layer of controls lives over the HUD.
import type {Controls as CampusInput} from '../../src/app/input'
import type {View} from '../../src/view/scene'
import type {HUD,MovementHUD} from '../../src/ui/hud'
import type {Game,Input} from './sim'
import type {Foley} from './foley'
import {onSite} from './web'
import {clamp} from './ground'
import {followInput} from './lens'
import {exchangePitch} from '../../src/systems/walkFrame'
import {site} from './court'
import {motionHz} from './presentation'

export class Controls{
 yaw=site.start[2];pitch=.225;distance=3.1;first=false;lastLook=-10;clock=0
 behind=false
 kit=0;tail=1;face:Record<string,number>={};closet=false
 action:string[]=[]
 private native?:CampusInput
 private brake=false
 private muted=false
 private freeLook=()=>false
 private canAim=()=>false
 private read?:()=>Game
 constructor(private audio:Foley){}
 clear(){this.action=[];this.brake=false}
 bind(native:CampusInput,hud:HUD,view:View,game:()=>Game,blocked:()=>boolean,activity=(_pickup=false)=>false,campus=()=>false){
   this.native=native;this.read=game;view.zoom=this.distance
   this.canAim=()=>view.w?.tetherReady
   if(onSite)this.audio.library=hud.sound.library
   this.freeLook=()=>!!(view.phoneLens||view.phone||view.suspended||view.transit?.active)
   const unlock=()=>this.audio.unlock()
   window.addEventListener('keydown',unlock,{capture:true})
   window.addEventListener('pointerdown',unlock,{capture:true})
   window.addEventListener('blur',()=>this.clear())
   const shared=()=>!!hud.roomRide?.()
   const roomUse=()=>!!native.onRoomRide?.()
   const roomDriver=()=>!!view.w?.guestFleet
   // Mouse motion belongs to the displayed frame. Waiting for a 60 Hz
   // motor tick stacks two or more turns on high refresh displays.
   native.onMovementLook=(dx,dy)=>{
     if(blocked()||campus()||this.freeLook())return false
     this.turn(game(),dx,dy)
     return true
   }
   native.onMovementKey=code=>{
     if(blocked())return false
     const s=game()
     // F remains the single shared boarding key. A room seat can only
     // be assigned by the server, before any local passenger shortcut.
     if((code==='KeyF'||code==='KeyE'&&shared())&&roomUse())return true
     if(campus()||(['KeyE','KeyF','KeyG','KeyR','KeyB','KeyY','KeyX'].includes(code)&&activity(code==='KeyG')))return false
     const rear=code==='KeyF'&&!roomDriver()&&!s.onBoard&&
       (native.usingPad||native.keys.has('ShiftLeft')||native.keys.has('ShiftRight'))&&s.prompt().passenger
     const common:Record<string,string>={KeyE:'use',KeyF:rear?'rear':'use',KeyB:'horn',KeyN:'low',
       KeyX:s.nearDoor!==undefined?'close':'cancel',Space:'jump',KeyY:'seat',KeyG:'lights'}
     const action=common[code]
     if(action==='horn'&&(!s.ride||s.rear))return false
     if(action){this.act(action,true);return true}
     if(code==='Escape'&&(s.trip||s.shutting||s.p.climb)){
       this.act('cancel',true);return true
     }
     return false
   }
   const original=native.onAction
   native.onAction=id=>{
     if(!blocked()&&(id==='use'||id==='other')&&shared()&&roomUse())return
     if(!blocked()&&!campus()&&(!['use','other','cancel','bell'].includes(id)||!activity())){
       const action:Record<string,string>={jump:'jump',crouch:'low',use:'use',other:'rear',cancel:'cancel',bell:'horn'}
       if(action[id]){this.act(action[id],true);return}
     }
     original(id)
   }
   hud.movement=()=>{
     if(blocked()||shared()||activity())return
     const s=game(),frame=this.describe(s,roomDriver())
     if(view.w?.convoy&&s.vehicleId&&s.ride&&!s.rear&&!s.trip){
       const act=frame.act
       frame.actions.push({id:'toggleTow',key:'T',icon:'cart',label:'接桶'})
       frame.act=(id,down)=>{
         if(id==='toggleTow'){if(down)original(id)}
         else act(id,down)
       }
     }
     return frame
   }
   this.sync=()=>{
     this.behind=view.lookBehind
     if(this.first!==view.first){
       // C changes the eye, not the aim. Preserve even a custom up/down
       // look when returning from the other view or a film shot.
       this.pitch=exchangePitch(exchangePitch(this.pitch,this.first),view.first)
       this.first=view.first
     }
     if(this.muted===hud.sound.enabled)this.audio.mute(this.muted=!hud.sound.enabled)
   }
 }
 sync=()=>{}
 private act=(id:string,down:boolean)=>{
   const s=this.read?.()
   if(id==='brake'){this.brake=down;return}
   if(!down||!s)return
   if(id==='seat'){
     const list=s.choices(s.p),selected=list.includes(s.preferred)?s.preferred:list[0]
     if(list.length)s.preferred=list[(list.indexOf(selected)+1)%list.length]
   }else if(id==='camera')this.native?.onAction('camera')
   else this.action.push(id)
 }
 private describe(s:Game,sharedDriver=false):MovementHUD{
   const p=s.p,actions:MovementHUD['actions']=[]
   const car=s.onBoard
   // The second thumb starts a jump at contact. Waiting for a click
   // spends up to a full stride on the ground, often after the run
   // stick has lifted. Hold captures one press with no auto-repeat.
   if(p.climb?.tuck)return {actions,act:this.act}
   if(p.climb){
     // Use the ordinary jump and crouch slots. E and Space share the
     // same pull while hanging; they should not produce duplicate taps.
     const t=p.climb,grip=t.kind==='ledge'&&(t.phase==='hang'||t.phase==='approach')
     if(grip){
       actions.push({id:'jump',key:'空格',icon:'jump',hold:true,label:'攀上',context:false},
         {id:'low',key:'N',icon:'down',label:t.phase==='hang'?'松手':'取消'})
     }else if(!t.reversing&&!t.stopping&&t.phase!=='release'){
       actions.push({id:'cancel',key:'X',icon:'down',label:'取消',context:false})
     }
     return {actions,active:true,act:this.act}
   }
   const {label:hint,boarding,passenger,cycle}=s.prompt()
   const kind=s.parked?.kind??s.mount?.kind
   const icon=kind==='bus'?'bus':kind==='bike'||kind==='board'?'bike':kind==='cart'||kind==='trike'?'cart':'car'
   if(hint)actions.push({id:'use',key:car||boarding?'F':'E',icon:car?'leave':boarding?icon:'ride',label:hint,context:hint!=='取消'&&(!s.ride||Math.abs(s.car.speed)<.2)})
   if(s.ride&&!s.trip){
     if(!s.rear){
       actions.push({id:'brake',key:'空格',icon:'brake',label:'刹车',hold:true},
         {id:'horn',key:'B',icon:'bell',label:'鸣笛'},{id:'lights',key:'G',icon:'day',label:'车灯'})
     }
   }else if(!car){
     if(passenger&&!sharedDriver)actions.push({id:'rear',key:'Shift+F',icon:'bench',label:passenger})
     if(cycle&&(!sharedDriver||!passenger))actions.push({id:'seat',key:'Y',icon:'switch',label:'换座'})
     if(s.nearDoor!==undefined)actions.push({id:'close',key:'X',icon:'door',label:'关门'})
     if(!s.shutting){
       actions.push({id:'jump',key:'空格',icon:'jump',hold:true,label:'跳跃',context:false})
       actions.push({id:'low',key:'N',icon:'down',label:p.low?'起身':'蹲下'})
     }
   }
   return {actions,boarding,speed:s.ride?s.car.speed:undefined,vehicle:s.ride?s.mount?.name??'So7':undefined,act:this.act}
 }
 private turn(game:Game,dx:number,dy:number){
   this.yaw-=dx
   // Both lenses use the same world aim, including rooftop tethers.
   const gaze=exchangePitch(this.pitch,this.first)-dy
   const upper=this.canAim()&&!game.onBoard?1.12:.74
   this.pitch=exchangePitch(clamp(gaze,-1.25,upper),this.first)
   this.lastLook=game.time
 }
 input(game:Game):Input{
   this.clock=game.time
   const n=this.native
   const sample=n?.motionSample(game.ride&&!game.rear,1/motionHz)
   if(sample&&(sample.dx||sample.dy))this.turn(game,sample.dx,sample.dy)
   if(sample)this.distance=sample.zoom
   const key=(...v:string[])=>Number(v.some(k=>n?.keys.has(k)))
   const x=sample?.x??0,y=sample?.y??0
   const left=key('KeyA','ArrowLeft')-key('KeyD','ArrowRight')-x,move=key('KeyW','ArrowUp')-key('KeyS','ArrowDown')-y
   const brake=this.brake||!!sample?.brake||!!key('Space')||!!n?.braking
   const actions=this.action.splice(0)
   const manual=!!(left||move||brake||game.trip||actions.includes('use')||actions.includes('rear'))
   const guide=n?.motorGuide?.(manual)
   return {...(guide??{left:clamp(left,-1,1),move:clamp(move,-1,1),brake}),
     run:!!sample?.run||Math.hypot(x,y)>.79||!!key('ShiftLeft','ShiftRight'),yaw:this.yaw,actions}
 }
 ui(game:Game,dt:number){this.sync();if(!this.freeLook())followInput(this,game,dt)}
}
