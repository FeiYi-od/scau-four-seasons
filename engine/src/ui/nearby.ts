// SPDX-License-Identifier: MIT
import {ico,esc} from './icons'
import {row} from './controls'
import type {Print} from '../online/partyArt'
import {gameOption} from '../online/labels'
import {bindSelection,moveSelection} from '../online/cursor'
import './nearby.css'

/** Keep the ordinary phone actions and the scrollable list. Each heading is
 * a shortcut into that same list, so a wheel, a stick or a swipe still works. */
const pick=(key:string,art:Print,title:string,detail:string)=>gameOption(key,art,title,detail,undefined,'phone')
export function nearbySheet(fields:string,campus:string,items:string,active:string,playing:string|undefined,online:boolean){
  const live=playing?'<div class="activity-now">'+row('dismiss','flag','继续游戏',playing)+
    row('solo','game','查看本局','规则与退出')+'</div>':active
  const picks='<div class="wl-prints">'+
    (online?pick('room-games','play','一起玩','查看房间里的玩法'):
      pick('solo','kart','一个人玩','派对、运动、竞速和饭点'))+
    pick('room','crew',online?'我的房间':'多人同行','邀请同伴或加入房间')+
    pick('missions','bloom','校园任务','查看手头的任务和路线')+'</div>'
  const sections=[['推荐',live||picks],['球场',fields],['校园',campus],['物件',items]].filter(([,html])=>html)
  return guideSheet('附近活动',shelves(sections))
}

/** Long guides keep a single scroll surface. The shortcuts jump within it,
 * so the D-pad, swipe, wheel and assistive navigation reach the same rows. */
export const shelves=(parts:string[][])=>parts.filter(([,html])=>html).map(([name,html],i)=>
  '<section class="field-group" aria-label="'+esc(name)+'" id="near-'+i+'">'+html+'</section>').join('')

export function guideSheet(title:string,html:string,back='phone-back',extra=''){
  return '<header class="activity-head phone-head"><b class="guide-name">'+esc(title)+'</b>'+extra+
    '<button type="button" class="near-back" data-action="'+back+'"><kbd>Esc</kbd>'+ico('back')+'返回</button></header>'+
    '<div class="near-list"><div class="phone-body">'+html+'</div><i aria-hidden="true" hidden></i></div>'
}

export function bindNearby(panel:HTMLElement){
  const body=panel.querySelector<HTMLElement>('.phone-body')!
  const groups=[...body.querySelectorAll<HTMLElement>(':scope > .field-group')]
  const tabs=groups.map((group,i)=>{
    const button=document.createElement('button')
    button.type='button'
    button.dataset.action='activity-tab:'+i
    button.setAttribute('aria-controls',group.id)
    button.textContent=group.getAttribute('aria-label')
    return button
  })
  if(tabs.length){
    const title=panel.querySelector<HTMLElement>('.guide-name')!,nav=document.createElement('nav')
    nav.className='wl-tabs'
    nav.setAttribute('aria-label',title.textContent??'')
    nav.append(...tabs)
    title.replaceWith(nav)
  }
  const reading=panel.dataset.page==='help'
  if(reading)body.tabIndex=0
  bindSelection(body)
  const arrow=(e:KeyboardEvent)=>{
    if(e.defaultPrevented||!e.code.startsWith('Arrow')||e.altKey||e.ctrlKey||e.metaKey)return
    if((e.target as Element)?.matches('input,textarea,select,canvas,[contenteditable]'))return
    if((e.target as Element)?.closest('[role="tablist"],.swatches')&&/Left|Right/.test(e.code))return
    if(reading&&e.target===body&&['ArrowDown','ArrowUp'].includes(e.code))return
    e.preventDefault()
    moveSelection(panel,e.code)
  }
  panel.addEventListener('keydown',arrow)
  const covers=body.querySelector<HTMLElement>('.wl-prints,.activity-now,.save-overview')
  let selected=-1
  const update=()=>{
    // The printed row is shorter than the lists. Measure it independently
    // so a slow thumb or an analogue stick never scrolls into an empty gap.
    if(covers){
      const height=covers.offsetHeight+'px'
      if(body.style.getPropertyValue('--covers')!==height)body.style.setProperty('--covers',height)
    }
    const top=body.scrollTop+42
    let at=0
    for(const [i,el] of groups.entries())if(el.offsetTop<=top)at=i
    const group=groups[at]
    const height=group?.offsetHeight??body.scrollHeight,extra=height-body.clientHeight
    const track=body.nextElementSibling as HTMLElement
    track.hidden=!!covers&&at===0||extra<3
    if(!track.hidden){
      const fraction=Math.max(.12,body.clientHeight/height)
      track.style.height=fraction*100+'%'
      track.style.top=Math.max(0,Math.min(1,(body.scrollTop-(group?.offsetTop??0))/extra))*(1-fraction)*100+'%'
    }
    if(!groups.length||at===selected)return
    selected=at
    tabs.forEach((button,i)=>button.setAttribute('aria-pressed',String(i===at)))
    body.dataset.section=String(at)
  }
  body.addEventListener('scroll',update,{passive:true})
  const resize=new ResizeObserver(update)
  resize.observe(body)
  for(const group of groups)resize.observe(group)
  if(covers)resize.observe(covers)
  const content=new MutationObserver(update)
  if(!groups.length)content.observe(body,{childList:true,subtree:true})
  update()
  const go=(i:number)=>{
    const group=groups[i]
    if(!group)return
    body.scrollTop=group.offsetTop
    update()
    const first=group.querySelector<HTMLElement>('button:enabled,a[href]')
    if(reading)body.focus({preventScroll:true})
    else first?.focus({preventScroll:true})
  }
  return {go,dispose(){
    resize.disconnect();content.disconnect()
    panel.removeEventListener('keydown',arrow)
    body.removeEventListener('scroll',update)
  }}
}
