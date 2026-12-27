// SPDX-License-Identifier: MIT
import type {Round} from './match'
import type {ExtraHost} from './types'
import {look,plane,wave,clamp} from '../../src/kernel/math'
import {autoOpen} from './flight'

const degrees=180/Math.PI
const rose=['北','东北','东','东南','南','西南','西','西北']
const wrap=(n:number)=>(n%360+360)%360
// As the pilot brakes the canopy, hand the compass back to the on-foot
// view. Both instruments interpolate across north on the shorter arc.
export function travelHeading(m:Round){
  const d=m.descent,yaw=m.w.actor.yaw
  return m.waiting?m.line.yaw:m.airborne?d.heading+wave(yaw-d.heading)*d.flare:yaw
}

// Only move the two strips while in flight. Keep the pressed key, map and
// pause button mounted across readings, including the transition to glide.
export function instruments(h:ExtraHost,m:Round){
  const {art:{icon},overlay}=h,keys=h.view.compact?'摇杆':'WASD'
  const deck=document.createElement('section')
  deck.className='wo-flight'
  deck.setAttribute('aria-label','降落引导')
  deck.innerHTML='<div class="wo-phase"><button data-bag="pause" aria-label="暂停对局"><i></i><i></i></button><strong></strong></div>'+
    '<button class="wo-perspective" data-bag="perspective" title="切换视角 (C)" aria-label="第一视角" aria-pressed="false" hidden>'+icon('eye')+'<kbd>C</kbd></button>'+
    '<div class="wo-heading"><div class="wo-course" aria-hidden="true"><div></div><i></i></div><b></b>'+
      '</div><div class="wo-waypoint">'+icon('pin')+'<span></span><strong></strong></div>'+
    '<div aria-hidden="true" class="wo-spot"><i></i></div>'+
    '<div class="wo-alt"><div class="wo-alt-scale" aria-hidden="true"><div></div><em>开伞</em></div>'+
      '<div class="wo-read"><small>离地</small><b></b> m</div>'+
      '<div class="wo-sink"><small></small><b></b> m/s</div></div>'+
    '<div class="wo-director"><button data-bag="jump"><kbd>空格</kbd><span></span></button>'+
      '<button data-bag="rejoin" hidden><kbd>G</kbd>回到原落点</button>'+
      '<div><b></b><small></small></div><i></i></div>'
  overlay.append(deck)
  const get=(selector:string)=>deck.querySelector<HTMLElement>(selector)!
  const phase=get('.wo-phase strong'),course=get('.wo-course>div'),dir=get('.wo-heading>b')
  const markView=get('.wo-spot'),point=new h.gfx.Vector3()
  const waypoint=get('.wo-waypoint span'),range=get('.wo-waypoint strong'),goal=get('.wo-course i')
  const scale=get('.wo-alt-scale>div'),threshold=get('.wo-alt-scale em'),alt=get('.wo-read b')
  const speed=get('.wo-sink b'),kind=get('.wo-sink small')
  const action=get('.wo-director button'),key=get('.wo-director span'),mode=get('.wo-director b')
  const resume=get('[data-bag="rejoin"]'),perspective=get('.wo-perspective')
  const hint=get('.wo-director small'),progress=get('.wo-director i')
  const ticks=Array.from({length:9},(_,i)=>{
    const tick=document.createElement('span')
    tick.style.left=(i-4)*20+'%'
    course.append(tick)
    return tick
  })
  const metres=Array.from({length:9},(_,i)=>{
    const tick=document.createElement('span')
    tick.style.top=(i-4)*17+'%'
    scale.append(tick)
    return tick
  })
  let lastYaw=-1,lastBand=-1,last=-1
  const set=(element:HTMLElement,s:string)=>{if(element.textContent!==s)element.textContent=s}
  return function paint(){
    // Project the actual point after camera collision and hand-off. Keep
    // it independent of the slower instrument update, including free look.
    const mark=m.landingPoint
    point.fromArray(mark);point.y+=.45
    point.project(h.view.camera)
    const visible=point.z>0&&point.z<1&&Math.abs(point.x)<.84&&point.y>-.76&&point.y<.6
    markView.hidden=!visible||m.altitude<3.5
    if(!markView.hidden){
      markView.style.left=(50+point.x*50)+'%'
      markView.style.top=(50-point.y*50)+'%'
      markView.style.opacity=String(clamp((m.altitude-3.5)/8)*clamp((.76+point.y)*10))
    }
    if(last>=0&&m.clock-last<.04&&deck.dataset.phase===m.phase)return
    last=m.clock
    const flight=m.waiting,fall=m.phase==='fall',d=m.descent,pos=m.you.p
    const heading=h.view.first&&!flight?m.w.actor.yaw:travelHeading(m)
    const aim=mark!==m.drop.p,distance=plane(pos,mark)
    const angle=distance<1?0:wave(heading-look(pos,mark))*degrees
    // Five labelled divisions span 90 degrees. Wrap north without spinning
    // the tape. A gold diamond marks the landing course, or points off scale.
    const yaw=wrap(-heading*degrees),step=Math.floor(yaw/15)*15
    if(step!==lastYaw){
      lastYaw=step
      ticks.forEach((tick,i)=>{
        const n=wrap(step+(i-4)*15)
        tick.textContent=n%45?String(n):rose[n/45]
        tick.classList.toggle('cardinal',n%45===0)
      })
    }
    course.style.transform='translateX('+(step-yaw)*20/15+'%)'
    set(dir,String(wrap(Math.round(yaw))).padStart(3,'0')+'°')
    goal.style.left=(50+clamp(angle*20/15,-46,46))+'%'
    goal.style.transform='rotate('+(Math.abs(angle)>35?(angle>0?90:-90):0)+'deg)'
    set(waypoint,m.landingName)
    set(range,distance>999?(distance/1000).toFixed(2)+' km':Math.round(distance)+' m')

    const height=m.altitude,band=Math.floor(height/10)*10
    if(band!==lastBand){
      lastBand=band
      metres.forEach((tick,i)=>{
        const value=band+(4-i)*10
        tick.hidden=value<0
        tick.textContent=String(value)
      })
    }
    scale.style.transform='translateY('+(height-band)*1.7+'%)'
    threshold.hidden=!fall
    threshold.style.top=(50+(height-autoOpen)*1.7)+'%'
    set(alt,height<10?height.toFixed(1):String(Math.round(height)))
    set(kind,flight?'航速':'下降')
    set(speed,flight?String(Math.round(d.speed)):Math.max(0,d.sink).toFixed(1))

    const opening=!fall&&!flight&&d.inflation<1,flare=d.flare>0&&!fall&&!flight
    const stage=flight?'航线飞行':fall?d.exit<1?'离机中':'自由落体':opening?'展伞中':flare?'准备着陆':'滑翔中'
    set(phase,stage)
    // Keep a semantic phase for assistive technology and map controls
    // without announcing continuously changing numbers.
    if(deck.getAttribute('aria-label')!==stage)deck.setAttribute('aria-label',stage)
    deck.classList.toggle('flaring',flare)
    deck.classList.toggle('manual',!flight&&!m.assisted&&!aim)
    deck.classList.toggle('opening',opening)
    if(deck.dataset.phase!==m.phase)deck.dataset.phase=m.phase
    perspective.hidden=flight
    if((perspective.getAttribute('aria-pressed')==='true')!==h.view.first)
      perspective.setAttribute('aria-pressed',String(h.view.first))
    action.hidden=!(flight||fall)
    resume.hidden=m.phase!=='glide'||m.assisted||opening||height<14||pos[1]-m.drop.p[1]<14
    deck.classList.toggle('returnable',!resume.hidden)
    set(key,flight?'跳出机舱':'立即开伞')
    set(mode,!h.hud.guided&&flight?Math.max(1,Math.ceil(m.flightTime-m.flightAge))+' s':flight?Math.max(1,Math.ceil(m.flightTime-m.flightAge))+' 秒后自动跳伞':
      fall?'离地 '+autoOpen+' m 自动开伞':opening?'展开伞翼':flare?'拉平减速':m.assisted?'自动滑翔':aim?'已选空地':'手动滑翔')
    set(hint,flight?'':fall?m.assisted?'':keys+' 调整方向':
      opening?Math.min(100,Math.round(d.inflation*100))+'%':flare?'':m.assisted?keys+' 接管':aim?'':h.view.compact?'松杆就近降落':'松开方向键就近降落')
    progress.hidden=!flight&&!fall&&!opening
    progress.style.transform='scaleX('+clamp(flight?m.flightAge/m.flightTime:
      fall?(m.line.from[1]-height)/(m.line.from[1]-autoOpen):d.inflation,0,1)+')'
  }
}
