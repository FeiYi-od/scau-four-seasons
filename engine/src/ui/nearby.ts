// SPDX-License-Identifier: MIT
import {ico} from './icons'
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
  return '<header class="activity-head"><nav class="wl-tabs" aria-label="附近活动">'+sections.map(([name],i)=>
      '<button type="button" data-action="activity-tab:'+i+'" aria-controls="near-'+i+'" aria-pressed="'+(i===0)+'">'+name+'</button>').join('')+
    '</nav><button type="button" class="near-back" data-action="phone-back"><kbd>Esc</kbd>'+ico('back')+'返回</button></header>'+
    '<div class="near-list"><div class="phone-body">'+sections.map(([name,html],i)=>
      '<section aria-label="'+name+'" id="near-'+i+'">'+html+'</section>').join('')+'</div><i aria-hidden="true"></i></div>'
}

export function bindNearby(panel:HTMLElement){
  const body=panel.querySelector<HTMLElement>('.phone-body')!
  const groups=[...body.children] as HTMLElement[],tabs=[...panel.querySelectorAll<HTMLButtonElement>('.wl-tabs button')]
  bindSelection(body)
  const arrow=(e:KeyboardEvent)=>{
    if(!e.code.startsWith('Arrow')||e.altKey||e.ctrlKey||e.metaKey)return
    e.preventDefault()
    moveSelection(panel,e.code)
  }
  panel.addEventListener('keydown',arrow)
  const covers=body.querySelector<HTMLElement>('.wl-prints,.activity-now')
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
    const group=groups[at],extra=group.offsetHeight-body.clientHeight
    const track=body.nextElementSibling as HTMLElement
    track.hidden=at===0||extra<3
    if(!track.hidden){
      const fraction=Math.max(.12,body.clientHeight/group.offsetHeight)
      track.style.height=fraction*100+'%'
      track.style.top=Math.max(0,Math.min(1,(body.scrollTop-group.offsetTop)/extra))*(1-fraction)*100+'%'
    }
    if(at===selected)return
    selected=at
    tabs.forEach((button,i)=>button.setAttribute('aria-pressed',String(i===at)))
    body.dataset.section=String(at)
  }
  body.addEventListener('scroll',update,{passive:true})
  const resize=new ResizeObserver(update)
  resize.observe(body)
  if(covers)resize.observe(covers)
  update()
  const go=(i:number)=>{
    const group=groups[i]
    if(!group)return
    body.scrollTop=group.offsetTop
    update()
    group.querySelector<HTMLButtonElement>('button:enabled')?.focus({preventScroll:true})
  }
  return {go,dispose(){
    resize.disconnect()
    panel.removeEventListener('keydown',arrow)
    body.removeEventListener('scroll',update)
  }}
}
