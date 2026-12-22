// SPDX-License-Identifier: MIT
import type {World} from '../kernel/world'
import type {Cmd} from '../kernel/protocol'
import type {Controls} from '../app/input'
import type {View} from '../view/scene'
import type {AudioBus} from '../app/sound'
import type {PadState} from '../app/gamepad'
import {screenWidth,screenHeight,screenPoint} from '../app/display'
import {codes,tunes,type Song} from '../systems/rhythm/songs'
import {total} from '../systems/rhythm/session'
import {ico} from './icons'

type Op=Extract<Cmd,{type:'rhythm'}>['op']
const buttons=['y','b','a','x','down','left','up','right'] as const
const storageKey=(song:Song)=>'wushan.ripple.1.'+song

/** Only the peripheral controls live in HTML. A finger strikes the actual
 * glass plane. Multiple input sources may share one physical pad. */
export class RhythmControls{
  private panel=document.createElement('section')
  private best=new Map<Song,number>()
  private hands=new Map<string,number>()
  private last=''
  constructor(private w:World,private view:View,private controls:Controls,private sound:AudioBus,
    private releaseTouch:()=>void){
    const p=this.panel
    p.hidden=true
    p.id='rhythm'
    p.setAttribute('role','dialog')
    p.setAttribute('aria-label','星湖回响')
    document.getElementById('game')!.appendChild(p)
    for(const song of w.rhythm.cabinets.flatMap(e=>e.rhythm!.songs)){
      try{
        const v=Number(localStorage.getItem(storageKey(song)))
        if(Number.isInteger(v)&&v>0&&v<=100000)this.best.set(song,v)
      }catch{/* A private window can still play. */}
    }
    view.arcade.record=s=>this.best.get(s)??0
    p.addEventListener('click',e=>{
      const action=(e.target as Element).closest('button')?.dataset.rhythmOp
      if(action)this.control(action)
    })
    p.addEventListener('contextmenu',e=>e.preventDefault())
    p.addEventListener('pointerdown',e=>{
      if(e.button!==0||(e.target as Element).closest('button'))return
      e.preventDefault()
      const {x,y}=screenPoint(e)
      const cmd=view.arcade.pick(view.camera,x/screenWidth(),y/screenHeight())
      if(!cmd)return
      if('op' in cmd){this.send(cmd.op);return}
      p.setPointerCapture(e.pointerId)
      this.down('finger'+e.pointerId,cmd.lane)
    })
    const up=(e:PointerEvent)=>this.up('finger'+e.pointerId)
    p.addEventListener('pointerup',up)
    p.addEventListener('pointercancel',up)
    p.addEventListener('lostpointercapture',up)
    const key=(e:KeyboardEvent)=>{
      if(p.hidden||e.metaKey||e.ctrlKey||e.altKey)return
      if(e.code==='Tab')return
      if(e.code==='Enter'&&(e.target as Element)?.closest?.('#rhythm button'))return
      e.preventDefault();e.stopImmediatePropagation()
      if(e.repeat)return
      this.sound.gesture()
      if(e.type==='keyup'){this.up(e.code);return}
      switch(e.code){
        case 'KeyE':case 'Escape':this.send('exit');return
        case 'Enter':case 'Space':this.control('play');return
        case 'ArrowLeft':case 'ArrowRight':{
          const r=w.rhythm.active?.round
          if(!r||r.finished)this.send(e.code==='ArrowLeft'?'previous':'next')
          return
        }
        case 'KeyV':this.control('sound');return
        case 'Backspace':this.send('menu');return
      }
      const lane=codes.indexOf(e.code)
      if(lane>=0)this.down(e.code,lane)
    }
    window.addEventListener('keydown',key,true)
    window.addEventListener('keyup',key,true)
    const pause=()=>{
      if(p.hidden||!this.playing||this.interrupted)return
      this.interrupted=true
      this.send('pause')
    }
    window.addEventListener('blur',pause)
    document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()})
  }
  private interrupted=false
  private get playing(){
    const r=this.w.rhythm.active?.round
    return !!r&&!r.finished&&!r.paused
  }
  private send(op:Op,lane?:number){
    this.w.request(lane===undefined?{type:'rhythm',op}:{type:'rhythm',op,lane})
  }
  private control(action:string){
    const r=this.w.rhythm.active?.round
    if(action==='sound'){this.sound.toggle();this.sync();return}
    if(action==='play'){this.send(this.playing?'pause':r?.paused?'resume':'play');return}
    if(action==='exit'||action==='menu')this.send(action)
  }
  private down(source:string,lane:number){
    if(!this.playing||this.hands.has(source))return
    if(![...this.hands.values()].includes(lane))this.send('down',lane)
    this.hands.set(source,lane)
  }
  private up(source:string){
    const lane=this.hands.get(source)
    if(lane===undefined)return
    this.hands.delete(source)
    if(this.playing&&![...this.hands.values()].includes(lane))this.send('up',lane)
  }
  pad(p:PadState){
    if(this.panel.hidden)return false
    if(p.hit('view'))this.send('exit')
    else if(p.hit('menu'))this.control('play')
    else if(this.playing){
      buttons.forEach((key,i)=>{
        if(p.hit(key))this.down('pad'+i,i)
        if(!p.down(key))this.up('pad'+i)
      })
    }else if(p.hit('b'))this.send(this.w.rhythm.active?.round?'menu':'exit')
    else if(p.hit('a'))this.control('play')
    else if(p.hit('left')||p.hit('right'))this.send(p.hit('left')?'previous':'next')
    return true
  }
  padEnd(){buttons.forEach((_,i)=>this.up('pad'+i))}
  sync(){
    const active=this.w.rhythm.active,p=this.panel,c=this.controls
    if(!active&&p.hidden){
      if(document.body.dataset.rhythm==='return'&&!this.view.arcade.framing)delete document.body.dataset.rhythm
      return
    }
    if(p.hidden){
      this.releaseTouch();c.reset();c.mouse.suspend()
      c.active=false;c.phoneWalk=false
      p.hidden=false
      document.body.dataset.rhythm='on'
    }
    if(!active){
      this.hands.clear();p.hidden=true;this.last=''
      document.body.dataset.rhythm='return'
      this.view.arcade.pad=false
      c.reset();c.active=true;c.mouse.resume()
      return
    }
    if(!this.playing)this.hands.clear()
    this.interrupted=false
    const song=active.songs[active.index],r=active.round,pad=c.usingPad
    this.view.arcade.pad=pad
    const phase=this.playing?'live':r?.finished?'result':r?.paused?'pause':'menu'
    const state=[song,phase,pad,this.sound.enabled].join('/')
    if(state===this.last)return
    this.last=state
    if(r?.finished&&total(r)>(this.best.get(song)??0)){
      this.best.set(song,total(r))
      try{localStorage.setItem(storageKey(song),String(total(r)))}catch{}
    }
    const hint=(s:string)=>'<kbd>'+s+'</kbd>'
    const quit=pad?'视图':'Esc'
    const help=pad?hint('← →')+'选曲 '+hint('A')+'开始':hint('← →')+'选曲 '+hint('空格')+'开始'
    const enabled=this.sound.enabled
    const status=phase==='result'?'演奏结束 '+total(r!)+' 分':phase==='pause'?'已暂停':this.playing?'演奏中':'选曲'
    p.dataset.phase=phase
    p.innerHTML=`
      <button data-rhythm-op="exit" aria-label="离开机台">${ico('back')}<span>退出</span>${hint(quit)}</button>
      <aside>
        ${phase==='pause'||phase==='result'?'<button data-rhythm-op="menu" aria-label="返回选曲">'+ico('list')+'<span>选曲</span></button>':''}
        <button data-rhythm-op="sound" aria-label="${enabled?'关闭声音':'开启声音'}" aria-pressed="${enabled}">${ico(enabled?'sound':'mute')}</button>
        ${this.playing?'<button data-rhythm-op="play" aria-label="暂停">'+ico('pause')+'</button>':''}
      </aside>
      ${phase==='menu'?'<small>'+help+'</small>':''}
      <output aria-live="polite">${tunes[song].title} · ${status}</output>`
  }
}
