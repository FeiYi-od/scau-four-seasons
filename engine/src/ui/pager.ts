// SPDX-License-Identifier: MIT
/** One page per activation. Hold repeats after intent is clear. The
 * buttons stay mounted while the centre changes, keeping pointer capture. */
export function bindPager(root:HTMLElement,turn:(delta:number)=>void){
  const ctrl=new AbortController(),opts={signal:ctrl.signal}
  let active:HTMLButtonElement|undefined,pointer=-1,timer=0,key='',steps=0
  const stop=()=>{
    clearTimeout(timer)
    const el=active,id=pointer
    active=undefined;pointer=-1;key=''
    if(el){
      el.classList.remove('pressed')
      if(id>=0&&el.hasPointerCapture(id))el.releasePointerCapture(id)
    }
  }
  function step(b:HTMLButtonElement){
    if(b.disabled||b.hidden||!b.isConnected||b.closest('[inert],[hidden]')){stop();return}
    turn(Number(b.dataset.turn))
  }
  const begin=(b:HTMLButtonElement)=>{
    active=b;steps=0
    b.classList.add('pressed')
    const repeat=()=>{
      if(b!==active)return
      ++steps
      step(b)
      if(b===active)timer=window.setTimeout(repeat,Math.max(119,230-steps*24))
    }
    timer=window.setTimeout(repeat,352)
  }
  for(const b of root.querySelectorAll<HTMLButtonElement>('button[data-turn]')){
    const inside=(e:PointerEvent)=>b.contains(document.elementFromPoint(e.clientX,e.clientY))
    b.addEventListener('pointerdown',e=>{
      if(e.button||active||b.disabled)return
      e.preventDefault()
      pointer=e.pointerId
      b.setPointerCapture(pointer)
      begin(b)
    },opts)
    b.addEventListener('pointermove',e=>{
      if(e.pointerId===pointer&&!inside(e))stop()
    },opts)
    b.addEventListener('pointerup',e=>{
      if(e.pointerId!==pointer)return
      stop()
      if(!steps&&inside(e))step(b)
    },opts)
    const lost=(e:PointerEvent)=>{if(e.pointerId===pointer)stop()}
    b.addEventListener('lostpointercapture',lost,opts)
    b.addEventListener('pointercancel',lost,opts)
    b.addEventListener('blur',()=>{if(active===b&&key)stop()},opts)
    b.addEventListener('contextmenu',e=>e.preventDefault(),opts)
    b.addEventListener('keydown',e=>{
      if(e.code!=='Space'&&e.code!=='Enter'&&e.code!=='NumpadEnter')return
      e.preventDefault()
      if(e.repeat||active)return
      key=e.code
      begin(b)
    },opts)
    b.addEventListener('keyup',e=>{
      if(active!==b||e.code!==key)return
      e.preventDefault()
      stop()
      if(!steps)step(b)
    },opts)
    // Switch Control and screen-reader activation produce only a click.
    b.addEventListener('click',e=>{if(!e.detail&&!active)step(b)},opts)
  }
  window.addEventListener('blur',stop,opts)
  document.addEventListener('visibilitychange',stop,opts)
  return ()=>{stop();ctrl.abort()}
}
