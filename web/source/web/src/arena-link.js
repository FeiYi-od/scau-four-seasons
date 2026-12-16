// SPDX-License-Identifier: MIT
// 综合体育馆入口。场馆与校园共用同一文档：步行走到北门外墙就进馆，出馆时落在门外骑楼里。
// 没有按钮，也不按键。场馆数据第一次进馆时才读取，不计入首屏载入。
(function(){
  const host=document.createElement('div')
  host.id='gym'
  host.hidden=true
  host.tabIndex=-1
  host.style.cssText='position:fixed;inset:0;z-index:300;opacity:0;transition:opacity .22s'
  document.body.appendChild(host)
  const notices='<pre>three.js · MIT License · © three.js authors\n五山来信 · 校园模型脚本 GPL-3.0-only，网页客户端 MIT\n地图数据 © OpenStreetMap contributors · ODbL 1.0\n完整许可文本见本页源码注释与仓库 LICENSE。</pre>'
  // The north door is the competition hall's ground-floor entrance on the
  // campus side, behind the arcade columns. In the campus model the porch in
  // front of it is a raised platform with no steps, so its edge is a low wall
  // at y≈-511.4. Walking up to that edge in front of the door opens the gym.
  const DOOR={x:146.5,half:2.5,near:-509.8,far:-512.2,out:[146.5,-508.6]}
  let parked=false,restore=false,busy=false,gym=null,hinted=false
  function ready(){
    return mode&&renderer&&view&&!document.hidden&&$('landing').hidden&&
      !document.querySelector('dialog[open]')&&$('solar').hidden&&!incident&&!boarding&&!saddle&&!leap
  }
  function onFoot(){return rig===1&&!cycle}
  function atDoor(){
    const [x,y]=eyeAt()
    return Math.abs(x-DOOR.x)<=DOOR.half&&y<=DOOR.near&&y>=DOOR.far
  }
  function near(){
    const [x,y]=eyeAt()
    // The same north approach can be reached from the tree-plaza walk to
    // the west, or the east training side. Distances are game metres.
    return y>=-513.5&&Math.hypot(x-clamp(x,111,201),y+502.6)<=16.4
  }
  function sync(){
    if(parked||gymOpen||busy||!ready())return
    const close=near()
    if(onFoot()&&close&&atDoor()){enter();return}
    if(close&&!hinted){
      hinted=true
      toast(cycle?'按 F 下车，步行到体育馆竞赛馆北门前进入':'走到体育馆竞赛馆北门前，继续向前进入')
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
  async function enter(){
    if(busy||!ready()||!onFoot()||!atDoor())return
    busy=true
    park()
    gymOpen=true
    host.hidden=false
    requestAnimationFrame(()=>{host.style.opacity=1})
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
      host.style.opacity=0
      gymOpen=false
      toast('综合体育馆暂时无法打开，请稍后再试')
      resume()
    }finally{
      busy=false
    }
  }
  // The gym stops its own engine and then calls this. It only hands the page
  // back; calling gym.leave() here would loop.
  function leave(){
    if(!gymOpen)return
    gymOpen=false
    host.style.opacity=0
    setTimeout(()=>{if(!gymOpen)host.hidden=true},240)
    if(document.activeElement===host)host.blur()
    // Step out of the door on foot, facing the campus.
    releaseMotion()
    aim([DOOR.out[0],DOOR.out[1],groundAt(DOOR.out[0],DOOR.out[1])+1.65],0,-4)
    updateWalk()
    resume()
  }
  document.addEventListener('visibilitychange',sync)
  const timer=setInterval(sync,95)
  window.addEventListener('pagehide',()=>clearInterval(timer),{once:true})
})()
