// SPDX-License-Identifier: MIT
// 综合体育馆入口。场馆与校园共用同一文档：进馆前停住校园引擎，出馆后原地恢复。
// 场馆数据第一次进馆时才读取，不计入首屏载入。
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
  const host=document.createElement('div')
  host.id='gym'
  host.hidden=true
  host.tabIndex=-1
  host.style.cssText='position:fixed;inset:0;z-index:300'
  document.body.appendChild(host)
  const notices='<pre>three.js · MIT License · © three.js authors\n五山来信 · 校园模型脚本 GPL-3.0-only，网页客户端 MIT\n地图数据 © OpenStreetMap contributors · ODbL 1.0\n完整许可文本见本页源码注释与仓库 LICENSE。</pre>'
  let parked=false,restore=false,busy=false,gym=null,leftAt=0
  function allowed(){
    if(parked||gymOpen||!mode||!renderer||!view||document.hidden||!$('landing').hidden||
       document.querySelector('dialog[open]')||!$('solar').hidden||incident||boarding||saddle||leap)return false
    if(!((rig===3&&cycle)||(rig===1&&!cycle)))return false
    const [x,y]=cycle?[cycle.x,cycle.y]:eyeAt()
    // The same north approach can be reached from the tree-plaza walk to
    // the west, or the east training side. Distances are game metres.
    return y>=-513.5&&Math.hypot(x-clamp(x,111,201),y+502.6)<=16.4
  }
  function sync(){
    if(parked||gymOpen)return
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
    // Suspend the solar clock as well as input while the gym is on screen.
    mode=false
    cancelAnimationFrame(sunFrame)
    sunFrame=0
    renderer?.rest()
  }
  function resumeRide(){
    parked=false
    mode=true
    if(restore)$('audio').play().catch(()=>{})
    restore=false
    resumeSun()
    request()
    sync()
  }
  async function enter(){
    if(busy||!allowed())return
    busy=true
    parkBike()
    gymOpen=true
    host.hidden=false
    try{
      if(!gym){
        const [indoor,shell]=await Promise.all([wushanNet.read('arenaIndoor'),wushanNet.read('arenaShell')])
        gym=await WushanGym.open(host.shadowRoot||host.attachShadow({mode:'open'}),{indoor,shell,notices},{leave})
      }
      gym.enter()
      host.focus({preventScroll:true})
    }catch(error){
      console.error(error)
      host.hidden=true
      gymOpen=false
      toast('综合体育馆暂时无法打开，请稍后再试')
      resumeRide()
    }finally{
      busy=false
    }
  }
  // The gym stops its own engine and then calls this. It only hands the page
  // back; calling gym.leave() here would loop.
  function leave(){
    if(!gymOpen)return
    gymOpen=false
    leftAt=performance.now()
    host.hidden=true
    if(document.activeElement===host)host.blur()
    resumeRide()
  }
  button.onclick=enter
  window.addEventListener('keydown',ev=>{
    // The key that let the player out must not let them straight back in.
    if(ev.code!=='KeyE'||ev.ctrlKey||ev.altKey||ev.metaKey||ev.repeat||performance.now()-leftAt<400||
       ev.target.closest('input,textarea,select,[contenteditable]')||!allowed())return
    ev.preventDefault()
    ev.stopImmediatePropagation()
    enter()
  },true)
  document.addEventListener('visibilitychange',sync)
  const timer=setInterval(sync,95)
  window.addEventListener('pagehide',()=>clearInterval(timer),{once:true})
})()
