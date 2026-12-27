// SPDX-License-Identifier: MIT
import type {ExtraHost} from './types'
import type {Round} from './match'
import {plane,look,wave} from '../../src/kernel/math'
import {availability,times,locationOf,inGarage,people,stages} from './rules'
import type {CampusChart,Target} from './map'
import {instruments} from './instruments'

export function display(h:ExtraHost,m:Round,chart:CampusChart){
  const {overlay:el,art:{icon},esc}=h
  // Freeze the same campus preferences for this round. A map remains
  // available on demand even when the live inset is switched off.
  const {guided,minimap}=h.hud
  el.className=guided?'wo-hud':'wo-hud immersive'
  el.classList.toggle('no-chart',!minimap)
  el.innerHTML='<div class="wo-pain"></div><div class="wo-bearing"></div><div class="wo-off"></div>'+
    '<div class="wo-left"><div class="wo-phase"><button data-bag="pause" aria-label="暂停对局"><i></i><i></i></button></div>'+
      '<section></section><div class="wo-feed"></div></div><button class="wo-mini" data-bag="map" aria-label="查看地图"></button>'+
    '<div class="wo-life"></div><div class="wo-kit"></div><div class="wo-clip"></div><div class="wo-focus"></div><div class="wo-prompt"></div>'
  const [pain,bearing,off,left,mini,life,kit,clip,focus,prompt]=Array.from(el.children) as HTMLElement[]
  const score=left.querySelector('section')!,feed=left.querySelector<HTMLElement>('.wo-feed')!
  if(!minimap)mini.innerHTML=icon('map')
  const {world:w}=h
  el.classList.toggle('compact',h.view.compact)
  const fly=instruments(h,m)
  let painted=-1,lastMap=-1,previousPhase=''
  // Replacing a pressed button before pointerup swallows its click.
  const drawn=new Map<HTMLElement,string>()
  function update(node:HTMLElement,html:string){
    if(drawn.get(node)===html||node.querySelector('button:active'))return
    node.innerHTML=html
    drawn.set(node,html)
  }
  const hint=(key:string,title:string,op:string,sub:string)=>'<button data-bag="'+op+'"><kbd>'+key+'</kbd><span>'+esc(title)+'<small>'+esc(sub)+'</small></span></button>'
  const bar=(value:number,max:number)=>'<div><i style="width:'+value/max*100+'%"></i></div>'
  const meter=(op:string,name:string,symbol:string,key:string,n:number,max:number)=>
    '<button data-bag="'+op+'" aria-label="'+name+'，当前 '+Math.ceil(n)+'"><kbd>'+key+'</kbd>'+icon(symbol)+
    '<span>'+bar(n,max)+'</span><b>'+Math.ceil(n)+'</b></button>'
  function paint(destination?:Target){
    const t=m.clock,a=w.actor,pos=m.you.p
    const hurt=t-m.hitTime,tag=t-m.hitMarked
    pain.style.opacity=String(Math.max(m.outOfBounds?.4:0,.85-hurt*1.8))
    if(hurt<1.2&&m.from>0){
      const arc=wave(a.yaw-look(pos,m.bots[m.from-1].p))*180/Math.PI
      bearing.style.transform='translate(-50%,-50%) rotate('+arc+'deg)';bearing.hidden=false
    }else bearing.hidden=true
    const bead=m.phase==='play'&&h.view.bead(39)
    focus.hidden=!a.device||!!a.riding||m.phase!=='play'
    focus.classList.toggle('hit',tag<.26)
    focus.classList.toggle('aim',!!bead)
    focus.style.left=(bead?bead.x:50)+'%';focus.style.top=(bead?bead.y:50)+'%'
    const air=m.waiting||m.airborne
    if(air)fly()
    if(t<painted+.085&&m.phase===previousPhase)return
    if(m.phase!==previousPhase)el.classList.toggle('flying',air)
    previousPhase=m.phase
    painted=t
    const dir=((Math.round(-a.yaw*180/Math.PI)%360)+360)%360
    const live=air?[]:m.ports.filter(e=>availability(e,m.age,!!m.items.permit)==='open')
    const r=m.ring
    if(minimap&&(t>lastMap+.21||air!==mini.classList.contains('air'))){
      mini.classList.toggle('air',air)
      lastMap=t;mini.innerHTML=chart.draw({round:m,layer:inGarage(pos)?'lower':'near',pin:destination,mini:true})+(guided?'<span><kbd>M</kbd>'+
        (air?'查看航线':r.closing?'撤离关闭':live.length?live.length+' 处可撤离':'查看撤离时间')+'</span>':'')
    }
    if(air)return
    const name=locationOf(w,pos)
    const lines=guided?m.notes.filter(n=>t-n.at<5.1).slice(0,3).map(n=>'<span>'+esc(n.text)+'</span>').join(''):''
    const bearingName=dir+'° '+['北','东北','东','东南','南','西南','西','西北'][Math.round(dir/45)%8]
    update(score,'<div><span aria-label="剩余选手">'+icon('users')+'<b>'+m.living+'</b>/'+people.length+'</span>'+
      '<span aria-label="淘汰">'+icon('sight')+m.tags+'</span>'+
      '<span aria-label="搜索">'+icon('open')+Math.min(3,m.searched)+'/3</span></div>'+
      (guided?'<small><span>'+esc(name)+'</span> '+bearingName+'</small>':''))
    update(feed,lines)
    const inventory=h.inventory.measure(m.items,m.types)
    const cache=m.closestCache()
    const priority=!destination&&cache&&plane(cache.p,pos)<(m.searched===0?140:60)?cache:undefined
    const next=destination??live.sort((x,y)=>plane(pos,x.p)-plane(pos,y.p))[0]
    const shouldMove=m.outOfBounds||!priority&&!destination&&plane(pos,r.next)>r.target
    const target=shouldMove?r.next:priority?.p??next?.p
    const guide=shouldMove?'进圈':priority?'物资':next?.code?next.code+' 点':destination?.vehicle?'车辆':'标记'
    const bearingTarget=destination&&target===destination.p&&plane(pos,target)>18?
      chart.directions(destination,pos).find(p=>plane(pos,p)>9)??target:target
    const compass=target&&bearingTarget?'<span><i>↑</i>'+guide+' '+Math.round(plane(pos,target))+' m</span>':''
    off.classList.toggle('storm',m.outOfBounds)
    update(off,'<b>'+(m.outOfBounds?'圈外掉血':r.moving?'正在缩圈':'距缩圈')+' '+times(r.seconds)+'</b>'+compass+
      (guided?'<small>第 '+r.stage+' / '+(stages.length-1)+' 阶段　'+(inGarage(pos)&&r.stage>=3?'尽快离开车库':r.closing?'留到最后即夺冠':'白圈为下一安全区')+'</small>':r.closing?'<small>撤离点已关闭</small>':inGarage(pos)&&r.stage>=3?'<small>尽快离开车库</small>':''))
    const arrow=off.querySelector('i')
    if(arrow&&bearingTarget)arrow.style.transform='rotate('+wave(a.yaw-look(pos,bearingTarget))+'rad)'
    update(life,meter('heal','恢复体力','heart','1',m.you.hp,100)+meter('armor','补充防护','guard','2',m.you.guard,75))
    life.classList.toggle('danger',m.you.hp<=25)
    const p=m.prompt(),vehicle=m.vehicle
    const ride=p?.ride?'上车':'找车'
    update(kit,'<button data-bag="pack" aria-label="背包，已用 '+inventory.slots+' 格，物资价值 '+inventory.value+'"><kbd>B</kbd>'+
      icon('bag')+'<span>背包 </span>'+inventory.slots+'/10<small>'+icon('coins')+' '+h.art.number(inventory.value)+'</small></button>'+
      (vehicle||a.transition?'':'<button data-bag="vehicle"><kbd>F</kbd>'+icon('bike')+ride+'</button>'))
    const action=m.holstered?'拔枪':'收枪'
    const state=m.holstered?'已收枪':a.device?.feed?'换筒中':!m.armed?'装备中':!m.clip?'空筒':''
    clip.classList.toggle('empty',!vehicle&&!m.clip&&!m.holstered)
    update(clip,vehicle?'<div><b>'+esc(vehicle.name)+'</b><strong>'+vehicle.speedKmh+'</strong> km/h</div>'+
      '<small>WASD 驾驶　空格 刹车　E 下车</small>':
      '<button data-bag="holster" aria-label="'+action+'，剩余 '+m.clip+' 发，备用 '+m.reserves+' 筒">'+
        '<span><b>'+(state||'<strong>'+m.clip+'</strong> / 8')+'</b> '+m.reserves+' 筒'+
        '<i><em style="width:'+m.clip*12.5+'%"></em></i></span>'+
        '<span><kbd>G</kbd>'+action+'</span></button>'+
      '<small>'+(m.holstered?'靠近车辆按 E 上车':'右键 瞄准　左键 发射　R 换筒')+'</small>')
    const message=m.port?hint('E','撤离中　'+(m.port.seconds-m.left).toFixed(1)+' 秒','use','留在光圈内 · 再按取消')+bar(m.progress,1):
      p?.op==='ready'?guided?'<div>'+esc(p.title)+'　·　'+esc(p.note)+'</div>':'':
      p?hint('E',p.title,'use',p.note):!guided?'':priority&&m.age<22?'<div>'+esc(priority.name)+'　·　'+Math.ceil(plane(pos,priority.p))+' m</div>':m.age<12?'<div>'+(h.view.compact?'点右上角地图查看撤离点':'M 查看校园地图与撤离点')+'</div>':''
    update(prompt,message)
  }
  return {paint,dispose(){el.replaceChildren();el.className=''}}
}
