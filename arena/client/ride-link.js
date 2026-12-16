// SPDX-License-Identifier: MIT
// Runs inside runCampus. The prompt and input share a fresh ground-position
// test. No parent fallback, no interaction from a map focus or an airborne rig.
(function(){
  const button=document.createElement('button')
  button.id='enter-gym'
  button.type='button'
  button.hidden=true
  button.setAttribute('aria-keyshortcuts','E')
  button.style.cssText='position:fixed;z-index:130;bottom:clamp(85px,15vh,138px);left:50%;transform:translateX(-50%);background:#ffdc79;color:#142e27;border:1px solid #ffe398;border-radius:32px;padding:0 21px;height:46px;white-space:nowrap;box-shadow:0 4px 22px #08171058;font:700 15px system-ui;cursor:pointer;touch-action:manipulation'
  const key=matchMedia('(pointer:coarse)').matches?'':'　E'
  button.textContent='进入综合体育馆'+key
  document.body.appendChild(button)
  let parked=false,restore=false,ready=false
  function allowed(){
    if(parked||!mode||!renderer||!view||document.hidden||!$('landing').hidden||
       document.querySelector('dialog[open]')||!$('solar').hidden||incident||boarding||saddle||leap)return false
    if(!((rig===3&&cycle)||(rig===1&&!cycle)))return false
    const [x,y]=cycle?[cycle.x,cycle.y]:eyeAt()
    // The same north approach can be reached from the tree-plaza walk to
    // the west, or the east training side. Distances are game metres.
    return y>=-513.5&&Math.hypot(x-clamp(x,111,201),y+502.6)<=16.4
  }
  function sync(){
    if(parked)return
    if(!ready&&mode&&renderer&&$('landing').hidden&&cycle){
      ready=true
      parent.postMessage('ws:ready','*')
    }
    const visible=allowed()
    if(button.hidden===visible){
      button.hidden=!visible
      button.style.display=visible?'block':'none'
    }
  }
  function parkBike(){
    if(parked)return
    parked=true
    button.hidden=true
    button.style.display='none'
    stopAuto();cancel();releaseMotion()
    restore=!$('audio').paused
    $('audio').pause()
    // Suspend the solar clock as well as input while this iframe is parked.
    mode=false
    cancelAnimationFrame(sunFrame)
    sunFrame=0
    renderer?.rest()
  }
  function enter(){
    if(!allowed())return
    parkBike()
    parent.postMessage('ws:inside','*')
  }
  button.onclick=enter
  window.addEventListener('keydown',ev=>{
    if(ev.code!=='KeyE'||ev.ctrlKey||ev.altKey||ev.metaKey||ev.repeat||
       ev.target.closest('input,textarea,select,[contenteditable]')||!allowed())return
    ev.preventDefault()
    ev.stopImmediatePropagation()
    enter()
  },true)
  window.addEventListener('message',ev=>{
    if(ev.source!==parent)return
    if(ev.data==='ws:stop')parkBike()
    if(ev.data==='ws:ride'&&parked){
      parked=false
      mode=true
      if(restore)$('audio').play().catch(()=>{})
      restore=false
      resumeSun()
      request()
      sync()
    }
  })
  document.addEventListener('visibilitychange',sync)
  const timer=setInterval(sync,95)
  window.addEventListener('pagehide',()=>clearInterval(timer),{once:true})
})()
