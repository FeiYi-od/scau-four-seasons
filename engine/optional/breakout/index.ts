// SPDX-License-Identifier: MIT
// Adapted from yc5991's outing host. A mounted package holds no DOM,
// listeners, bodies or overlays until the player chooses to launch it.
import type {ModHost,ModInstance} from '../../src/mods/api'
import type {Save,Recording} from '../../src/kernel/protocol'
import type {Extension} from './types'
import {session} from './session'

export function activate(host:ModHost):ModInstance {
  const {world:w,view:v,hud,input}=host
  const kit=host.shared('wushan.inventory') as ReturnType<typeof import('../inventory').activate>
  let running:Extension|undefined,release:(()=>void)|undefined
  function stop(){
    const cleanup=release
    release=undefined
    if(cleanup)cleanup()
  }
  function launch(){
    if(running)return
    if(w.movement?.handsBusy?.()||w.actor.water?.swimming||w.state.training||w.actor.righting)
      throw Error('请先回到校园空地，结束当前活动')
    const layer=document.createElement('div'),panel=document.createElement('section')
    const overlay=document.createElement('div'),toast=document.createElement('div')
    layer.id='outing-bag'
    panel.className='bag-panel';panel.tabIndex=-1
    panel.setAttribute('role','dialog')
    panel.setAttribute('aria-modal','true')
    panel.setAttribute('aria-label','五山突围')
    toast.className='bag-toast';toast.setAttribute('role','status');toast.hidden=true
    layer.append(overlay,panel,toast)
    let timer=0,base:Save|undefined,campus:Save|undefined,log:Recording|undefined
    const camera={first:v.first,zoom:v.zoom,cinema:v.cinema}
    const before=v.onCampusFrame
    const frame=(dt:number)=>{
      before?.(dt)
      try{running?.draw(dt)}catch(e){host.reportFailure(e)}
    }
    const keys=(ev:KeyboardEvent)=>{
      if(ev.metaKey||ev.altKey||ev.ctrlKey||ev.isComposing||!running)return
      if(!panel.hidden&&ev.code==='Tab'){
        const choices=[...panel.querySelectorAll<HTMLButtonElement>('button:enabled')]
        const index=choices.indexOf(document.activeElement as HTMLButtonElement)
        choices[(index<0?ev.shiftKey?choices.length-1:0:(index+(ev.shiftKey?-1:1)+choices.length)%choices.length)]?.focus()
        ev.preventDefault();ev.stopImmediatePropagation();return
      }
      if(!panel.hidden&&['Space','Enter'].includes(ev.code)&&ev.target instanceof HTMLButtonElement&&panel.contains(ev.target))return
      if(!running.key(ev)&&panel.hidden)return
      ev.preventDefault();ev.stopImmediatePropagation()
    }
    function modal(show:boolean){
      hud.modModal(show)
      panel.hidden=!show
      if(show)panel.focus({preventScroll:true})
      else{
        v.renderer.domElement.focus({preventScroll:true})
        input.mouse.resume()
      }
      toast.hidden=true
    }
    function resetForActivity(){
      // Validate the return trip first. No previous save or slot is overwritten.
      if(!base){
        const snapshot=w.save()
        base=w.activityStart(snapshot)
        campus=snapshot
        log={...w.recording}
        v.activityController?.(true)
      }
      w.activityAllows=undefined
      w.load(base)
      const {appearance,playerPortrait}=campus!.state
      if(appearance)w.run({type:'appearance',...appearance,reel:false})
      if(playerPortrait)w.run({type:'portrait',id:'player',appearance:playerPortrait,replace:true})
      v.first=false;v.cinema=false;v.zoom=5.3
    }
    function notice(text:string){
      clearTimeout(timer)
      toast.hidden=false;toast.textContent=text
      timer=window.setTimeout(()=>toast.hidden=true,2500)
    }
    function exit(){stop();host.exit()}
    running=session({...host,...kit,sound:hud.sound,panel,overlay,modal,notice,exit,resetForActivity})
    release=()=>{
      const open=running
      running=undefined
      window.removeEventListener('keydown',keys,true)
      if(v.onCampusFrame===frame)v.onCampusFrame=before
      clearTimeout(timer)
      try{open?.dispose()}finally{
        layer.remove()
        document.body.classList.remove('campus-extra')
        w.activityAllows=undefined
        try{
          if(campus&&log){
            input.reset()
            Object.assign(v,camera)
            v.activityController?.(false)
            w.load(campus)
            // World.load normally opens a new recording. Restore the original
            // log at its original tick without any outing commands in it.
            delete w.recording.base;delete w.recording.truncated
            Object.assign(w.recording,log)
          }
        }finally{hud.modModal(false)}
      }
    }
    try{
      document.getElementById('game')!.append(layer)
      document.body.classList.add('campus-extra')
      v.onCampusFrame=frame
      window.addEventListener('keydown',keys,true)
      running.handle('open')
    }catch(error){stop();throw error}
  }
  return {launch,stop,dispose:stop,handle:action=>running?.handle(action)??false,
    status:()=>running?.status()??null,beforeStep:()=>running?.beforeStep(),afterStep:events=>running?.afterStep(events)}
}
