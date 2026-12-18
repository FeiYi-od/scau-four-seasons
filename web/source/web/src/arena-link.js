// SPDX-License-Identifier: MIT
// 综合体育馆的场馆客户端（three.js）接入。场馆与校园共用同一文档：步行穿过竞赛馆北门后，
// 内景由网页引擎自己绘制（见 arena-surface.js），这里只在场内按需打开运动练习。
// 场馆数据第一次打开时才读取，不计入首屏载入。
(function(){
  const host=document.createElement('div')
  host.id='gym'
  host.hidden=true
  host.tabIndex=-1
  host.style.cssText='position:fixed;inset:0;z-index:300;opacity:0;transition:opacity .22s'
  document.body.appendChild(host)
  const notices='<pre>three.js · MIT License · © three.js authors\n五山来信 · 校园模型脚本 GPL-3.0-only，网页客户端 MIT\n地图数据 © OpenStreetMap contributors · ODbL 1.0\n完整许可文本见本页源码注释与仓库 LICENSE。</pre>'
  // The north door is the competition hall's ground-floor entrance on the
  // campus side, behind the arcade columns. Walking through it is the campus
  // walker's own move: the page engine draws the interior from there, so the
  // gym client no longer opens by itself at the door. The client opens on
  // request from inside, for the sports (see open()).
  let parked=false,restore=false,busy=false,gym=null,hinted=false,snap=null
  const listeners=new Set()
  let lastState='',button=null,fallback=null,doorHint='',riderHint=false
  function ready(){
    return mode&&renderer&&view&&!document.hidden&&$('landing').hidden&&
      !document.querySelector('dialog[open]')&&$('solar').hidden&&!incident&&!boarding&&!saddle&&!leap
  }
  function onFoot(){return rig===1&&!cycle}
  function near(){
    const [x,y]=eyeAt()
    // The same north approach can be reached from the tree-plaza walk to
    // the west, or the east training side. Distances are game metres.
    return y>=-513.5&&Math.hypot(x-clamp(x,111,201),y+502.6)<=16.4
  }
  function sync(){
    if(parked||gymOpen||busy||!ready())return
    const close=near()&&!arenaSurface.active
    if(doorHint&&(!close||riderHint&&!cycle)&&$('toast').textContent===doorHint){
      $('toast').classList.remove('show')
      doorHint=''
    }
    if(close&&!hinted&&Math.cos(view[4]*rad)<-.1){
      hinted=true
      const front=Math.abs(eyeAt()[0]-146.5)<1.5
      const message=cycle?(coarse?'下车后从竞赛馆北门进入':'按 F 下车，从竞赛馆北门进入'):
        front?'从前方北门走进竞赛馆':'竞赛馆入口在北面廊下'
      doorHint=message
      riderHint=!!cycle
      toast(message,2100)
    }else if(!close)hinted=false
  }
  function park(){
    if(parked)return
    parked=true
    stopAuto();cancel();releaseMotion()
    restore=!$('audio').paused
    $('audio').pause()
    // Suspend the solar clock as well as input while the gym is on screen.
    mode=false
    cancelAnimationFrame(sunFrame)
    sunFrame=0
    renderer?.rest()
  }
  function resume(){
    parked=false
    mode=true
    if(restore)$('audio').play().catch(()=>{})
    restore=false
    resumeSun()
    request()
    sync()
  }
  // ---- campus side: sports button, window.arenaSports, window.__arena ----
  function canOpen(){
    return !gymOpen&&!busy&&onFoot()&&arenaSurface.active&&ready()
  }
  function stateKey(){return [!!arenaSurface.active,canOpen(),!!gymOpen].join('|')}
  function emit(){
    const key=stateKey()
    if(key===lastState)return
    lastState=key
    const info={active:!!arenaSurface.active,available:canOpen(),open:!!gymOpen}
    for(const fn of listeners){
      try{fn(info)}catch(error){console.error(error)}
    }
  }
  function onchange(fn){
    if(typeof fn!=='function')return()=>{}
    listeners.add(fn)
    return()=>{listeners.delete(fn)}
  }
  function mountButton(){
    if(!button){
      button=document.createElement('button')
      button.id='arenaSports'
      button.type='button'
      button.textContent='全部运动'
      button.addEventListener('click',()=>{open()})
    }
    // The campus dock is built by another script, possibly after this one, so
    // look it up again on every state update instead of only at load.
    let target=document.querySelector('#arenaDock [data-slot="sports"]')
    if(!target)target=document.getElementById('arenaDock')
    if(!target){
      if(!fallback){
        fallback=document.createElement('div')
        fallback.id='arenaSportsDock'
        fallback.style.cssText='position:fixed;right:18px;bottom:18px;z-index:40;display:none'
        document.body.appendChild(fallback)
      }
      target=fallback
    }
    if(button.parentElement!==target)target.appendChild(button)
    const inArena=!!(typeof arenaSurface!=='undefined'&&arenaSurface&&arenaSurface.active)
    if(fallback&&target!==fallback)fallback.style.display='none'
    if(fallback&&target===fallback)fallback.style.display=inArena?'':'none'
    const available=canOpen()
    button.disabled=!available
    button.setAttribute('aria-disabled',String(!available))
    button.hidden=!inArena
    button.style.display=inArena?'':'none'
  }
  async function open(){
    if(gymOpen)return true
    if(busy)return false
    if(!arenaSurface.active){
      toast('先步行穿过竞赛馆北门进入综合体育馆')
      return false
    }
    if(!onFoot()){
      toast('请下车步行进入综合体育馆')
      return false
    }
    if(!ready())return false
    busy=true
    showArenaGuide(false)
    // Remember where the campus walker stood, in campus coordinates, so the
    // hand-back can put it on exactly the same spot and heading.
    const [ex,ey,ez]=eyeAt()
    const yaw=view[4],pitch=view[5]
    const floor=arenaSurface.ground(ex,ey,ez-1.65)??(ez-1.65)
    const lift=arenaSurface.lift||0
    snap={x:ex,y:ey,floor,yaw,pitch}
    // The gym client uses the gym's own coordinates and three.js yaw: the
    // model is x=east, y=north lifted by lift, and its camera yaw is the
    // negative of the campus bearing in degrees, converted to radians.
    const start={
      position:[ex,ey,floor-lift],
      yaw:-yaw*Math.PI/180,
      pitch:-pitch*Math.PI/180,
      room:arenaSurface.room(ex,ey,floor)
    }
    park()
    gymOpen=true
    host.hidden=false
    requestAnimationFrame(()=>{host.style.opacity=1})
    mountButton()
    emit()
    try{
      if(!gym){
        const [indoor,shell]=await Promise.all([wushanNet.read('arenaIndoor'),wushanNet.read('arenaShell')])
        gym=await WushanGym.open(host.shadowRoot||host.attachShadow({mode:'open'}),{indoor,shell,notices},{leave})
      }
      gym.enter(start)
      host.focus({preventScroll:true})
      return true
    }catch(error){
      console.error(error)
      host.hidden=true
      host.style.opacity=0
      gymOpen=false
      snap=null
      toast('综合体育馆暂时无法打开，请稍后再试')
      resume()
      return false
    }finally{
      busy=false
      mountButton()
      emit()
    }
  }
  function close(){
    if(busy||!gymOpen)return false
    if(gym&&typeof gym.leave==='function')gym.leave()
    return true
  }
  // The gym stops its own engine and then calls this. It only hands the page
  // back; calling gym.leave() here would loop.
  function leave(){
    if(!gymOpen)return
    gymOpen=false
    host.style.opacity=0
    setTimeout(()=>{if(!gymOpen)host.hidden=true},240)
    if(document.activeElement===host)host.blur()
    releaseMotion()
    // Put the walker back on the spot and heading it had when the sports
    // client opened, not out at the door.
    const saved=snap
    snap=null
    if(saved){
      const floor=arenaSurface.active?(arenaSurface.ground(saved.x,saved.y,saved.floor)??saved.floor):groundAt(saved.x,saved.y)
      aim([saved.x,saved.y,floor+1.65],saved.yaw,saved.pitch)
    }
    updateWalk()
    resume()
    request()
    mountButton()
    emit()
  }
  function tick(){
    mountButton()
    emit()
    sync()
  }
  // `open` is the method; its boolean state is available as `isOpen` (and as
  // number/boolean coercion of `open`, since a single property cannot be both
  // a method and a getter).
  open[Symbol.toPrimitive]=()=>gymOpen?1:0
  window.arenaSports={open,close,get available(){return canOpen()},get isOpen(){return !!gymOpen},onchange}
  window.__arena={
    get active(){return arenaSurface.active},
    get ready(){return arenaSurface.ready},
    get pose(){return arenaSurface.pose},
    get view(){return view?view.slice():null},
    get eye(){return view?eyeAt():null},
    get yaw(){return view?view[4]:null},
    get pitch(){return view?view[5]:null},
    get room(){
      if(!arenaSurface.active||!view)return null
      const [x,y,z]=eyeAt()
      return arenaSurface.room(x,y,z-1.65)
    },
    get open(){return !!gymOpen},
    get lift(){return arenaSurface.lift}
  }
  mountButton()
  emit()
  document.addEventListener('visibilitychange',tick)
  const timer=setInterval(tick,95)
  window.addEventListener('pagehide',()=>clearInterval(timer),{once:true})
})()
