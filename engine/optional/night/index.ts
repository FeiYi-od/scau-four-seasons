// SPDX-License-Identifier: MIT
import type {ModHost,ModInstance} from '../../src/mods/api'
import {start,style} from './session'

type Session={
  frame:HTMLIFrameElement
  closed:boolean
  world?:ModHost['world']
  view?:ModHost['view']
  media:string[]
  workers:Set<Worker>
  audio:Set<AudioContext>
  sounds:HTMLAudioElement[]
  fail:(reason:unknown)=>void
}

// One signed, self-contained story. The child document separates its
// controls and HUD from the suspended campus. No route or saved value can
// select a script, URL, map, command, or executable component.
export function activate(host:ModHost):ModInstance{
  let current:Session|undefined
  function stop(){
    const session=current
    if(!session)return
    current=undefined
    session.closed=true
    const {frame,view,world}=session
    try{
      const doc=frame.contentDocument
      if(doc?.pointerLockElement)doc.exitPointerLock()
      for(const worker of session.workers)worker.terminate()
      for(const sound of session.sounds){sound.pause();sound.removeAttribute('src');sound.load()}
      for(const context of session.audio)if(context.state!=='closed')void context.close().catch(()=>{})
      view?.renderer.dispose()
      view?.renderer.forceContextLoss()
      world?.dispose()
    }finally{
      for(const url of session.media)URL.revokeObjectURL(url)
      frame.remove()
      host.input.reset()
      host.hud.modModal(false)
      host.view.renderer.domElement.focus({preventScroll:true})
    }
  }
  function launch(){
    if(current)return
    const frame=document.createElement('iframe')
    frame.title='五山怪谈 · 今晚人齐'
    frame.style.cssText='position:fixed;inset:0;width:100%;height:100%;border:0;z-index:2147483500;background:#071517'
    const session:Session={frame,closed:false,media:[],workers:new Set(),audio:new Set(),sounds:[],fail(error){
      if(current!==session)return
      console.error('五山怪谈',error)
      stop()
      host.reportFailure(new Error('夜班载入失败，请在应用空间重新打开'))
    }}
    current=session
    host.hud.modModal(true)
    host.input.reset()
    document.body.append(frame)
    const win=frame.contentWindow!,doc=win.document
    doc.documentElement.lang='zh-Hans'
    const description=document.getElementById('wushan-build')
    if(!description)throw Error('缺少校园目录')
    doc.head.append(description.cloneNode(true))
    const css=doc.createElement('style')
    css.textContent=(document.getElementById('game-layout')?.textContent??'')+'\n'+style
    css.textContent+='\nbody.cinema04 #night .options{right:144px;top:10px;min-height:44px;align-items:center;gap:1em}'+
      '#boot .ws-state{position:absolute;left:10%;top:55%;display:grid;gap:14px;color:#f3e7cd}'+
      '#boot progress{accent-color:#e5b58a;width:min(320px,75vw)}'+
      '@media(max-width:540px){body.cinema04 #night .options{right:auto;left:12px;gap:.45em}}'
    doc.head.append(css)
    doc.body.innerHTML='<main id="game"><canvas id="view" tabindex="0" aria-label="夜班校园"></canvas><div id="hud"></div></main>'+
      '<div id="boot"><div class="ws-state"><span role="status">接过值班钥匙</span><progress max="100"></progress><em>0%</em></div></div>'
    const out=doc.createElement('button')
    out.type='button'
    out.className='night-exit'
    out.textContent=win.matchMedia('(pointer: coarse)').matches?'返回校园':'返回校园 · P'
    out.style.cssText='position:fixed;right:max(12px,env(safe-area-inset-right));top:max(10px,env(safe-area-inset-top));z-index:2147483510;padding:0 14px;height:44px;border:1px solid #ede1bf5c;border-radius:22px;background:#0e2025e6;color:#f3e7cd;cursor:pointer;font:14px system-ui'
    const exit=()=>{if(current===session){stop();host.exit()}}
    out.addEventListener('pointerdown',e=>e.stopPropagation())
    out.onclick=exit
    doc.body.append(out)
    win.addEventListener('keydown',e=>{
      if(e.code==='KeyP'&&!e.repeat){
        e.preventDefault();e.stopImmediatePropagation();exit()
      }
    },true)
    Object.assign(win,{__packed:window.__packed,__wushanContacts:window.__wushanContacts})
    win.focus()
    start(session,host.gfx,document)
  }
  return {launch,stop,dispose:stop,
    status:()=>current?{chapter:current.frame.contentDocument?.getElementById('night')?.dataset.phase??'loading'}:null}
}
