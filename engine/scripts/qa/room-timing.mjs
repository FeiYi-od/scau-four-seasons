// SPDX-License-Identifier: MIT
// Playwright serializes this function into each client. Sample display
// intervals even while the journey holds the previous image, but count
// submitted work only when the engine has actually drawn a new frame.
export function watchRoom(){
  if(window.finishRoomSample)throw Error('A room timing sample is already active')
  const times=[],long=[],cost=[],draws=[],faces=[],start=performance.now()
  const initial=window.wushan.metrics().frame
  let lastFrame=initial,prev,hidden=document.hidden
  const observer=PerformanceObserver.supportedEntryTypes.includes('longtask')
    ?new PerformanceObserver(list=>long.push(...list.getEntries().map(e=>e.duration))):undefined
  observer?.observe({type:'longtask'})
  const tick=()=>{
    const t=performance.now(),m=window.wushan.metrics()
    if(prev!==undefined)times.push(t-prev)
    prev=t
    if(lastFrame!==m.frame){
      lastFrame=m.frame
      cost.push(m.timing.submittedMs)
      draws.push(m.draws)
      faces.push(m.triangles)
    }
    handle=requestAnimationFrame(tick)
  }
  const visibility=()=>{hidden||=document.hidden}
  document.addEventListener('visibilitychange',visibility)
  let handle=requestAnimationFrame(tick)
  window.finishRoomSample=()=>{
    delete window.finishRoomSample
    cancelAnimationFrame(handle)
    document.removeEventListener('visibilitychange',visibility)
    if(observer){
      long.push(...observer.takeRecords().map(e=>e.duration))
      observer.disconnect()
    }
    if(hidden||document.hidden)throw Error('A measured client was backgrounded')
    if(!times.length||!cost.length)throw Error('No frames were presented during the room sample')
    const quantiles=values=>{
      values.sort((a,b)=>a-b)
      return [.5,.95,.99,1].map(f=>+values[Math.floor((values.length-1)*f)].toFixed(2))
    }
    const m=window.wushan.metrics(),r=window.wushan.room().frame
    return {ms:Math.round(performance.now()-start),frames:lastFrame-initial,
      interval:quantiles(times),submitted:quantiles(cost),
      over25:times.filter(t=>t>25).length,over50:times.filter(t=>t>50).length,
      tasks:observer?long.length:null,longest:observer?Math.max(0,...long):null,
      draws:quantiles(draws),triangles:quantiles(faces),geometries:m.geometries,textures:m.textures,
      seats:r?.actors.length,bots:r?.actors.filter(x=>x.bot).length,hits:r?.game?.hits,scale:m.scale}
  }
}

export function readRoom(){
  return window.finishRoomSample()
}
