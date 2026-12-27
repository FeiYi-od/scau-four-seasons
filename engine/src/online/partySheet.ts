// SPDX-License-Identifier: MIT
import {ico} from '../ui/icons'
import {btn,fill,row} from './labels'
import {who} from './layout'
import {beds,desired,isOuting,outings,winners,type Outing,type Party} from './party'
import {flowerIcon,printArt} from './partyArt'
import {RATE,type RoomFrame} from './types'

const details=(kind:Outing)=>{
  const a=outings[kind]
  return '<div class="outing-title">'+printArt(kind)+'<div><small>'+a.place+' · '+a.time+' 秒</small><h2>'+a.title+'</h2></div></div>'
}
export const partyShelf=Object.keys(outings).filter(isOuting).map(k=>{
  const a=outings[k]
  return row('info-'+k,k==='bloom'?'flower':k==='fruit'?'leaf':'flag',a.title,a.style+' · '+a.time+' 秒')
}).join('')

export function clockFor(s:Party,tick:number,until=s.until){
  return Math.max(0,Math.ceil((until-(s.paused??tick))/RATE))
}
export function result(s:Party,f:RoomFrame,id:string){
  const best=winners(s)
  if(s.kind==='bloom')return best.length?'花印集齐了':'收集了 '+s.stage+' 枚花印'
  if(!best.length)return '时间到，无人冲线'
  if(best.length>1)return '并列第一'
  if(s.kind==='fruit')return best[0]===id?'你赢了':who(f,best[0])+' 获胜'
  return (best[0]===id?'你':who(f,best[0]))+'率先冲线'
}
export function stamps(s:Party){
  return '<span class="petals" aria-label="已收集 '+s.stage+' 枚花印">'+
    beds.map((_,i)=>i<s.stage?flowerIcon(desired(s,i)):'<i></i>').join('')+'</span>'
}
const actionRow=(body:string)=>'<div class="wl-row outing-intents">'+body+'</div>'
function active(s:Party,f:RoomFrame,id:string){
  const joined=s.players.includes(id),n=s.players.length
  const clock='<time class="wl-seconds"></time> 秒'
  if(s.phase==='over'){
    const order=s.players.map((pid,i)=>({pid,n:s.score[i]})).sort((a,b)=>
      s.kind==='bloom'?b.n-a.n:s.kind==='fruit'?a.n-b.n:(a.n||99)-(b.n||99))
    const table=order.map(({pid,n})=>'<li><span>'+who(f,pid)+(pid===id?' · 我':'')+'</span><b>'+
      (s.kind==='bloom'?n+' 枚花印':s.kind==='fruit'?'烫到 '+n+' 次':n?'第 '+n+' 名':'未冲线')+'</b></li>').join('')
    const replay=s.ready.includes(id)?'<span>等同伴 · '+s.ready.length+' / '+n+'</span>':btn('party-again','再来一局','wl-primary')
    return '<h3>'+result(s,f,id)+(s.kind==='bloom'?stamps(s):'')+'</h3><ol>'+table+'</ol>'+
      (joined?actionRow(replay+btn('party-drop','换个玩法')):'<p>等同伴结算 · '+clock+'</p>')
  }
  const pending=s.phase==='offer'
  if(s.paused!==undefined)return '<p>等同伴重新连上…</p>'+(joined?btn('party-drop','离开这局'):'')
  if(!joined)return pending?'<p>'+who(f,s.players[0])+' 邀你一起玩 · '+clock+'</p>'+
    actionRow(btn('party-join','一起去'+outings[s.kind].place,'wl-primary')+btn('decline','稍后')):
    '<p>'+n+' 人正在玩，下一局再加入吧。</p>'+actionRow(btn('resume-party','回校园逛逛','wl-primary'))
  const phase=pending?n===1?'等人应约':n+' 人同行':s.phase==='gather'?s.ready.length+' / '+n+' 人到场':
    s.phase==='count'?'准备出发':s.kind==='bloom'?'花印 '+s.stage+' / '+beds.length:s.kind==='fruit'?'第 '+(s.stage+1)+' 轮':'正在比赛'
  if(pending&&n===1&&f.actors.filter(a=>!a.bot).length===1&&!f.lobby?.locked){
    return '<p>等朋友加入 · '+clock+'</p>'+actionRow(
      btn('party-share',ico('invite')+'邀请朋友','wl-primary')+btn('party-drop','取消邀请'))
  }
  const text=pending&&n===1?'去校园等':'继续'
  return '<p>'+phase+' · '+clock+(pending&&n>1?'后集合':'')+'</p>'+
    actionRow(btn('resume-party',text,'wl-primary')+btn('party-drop',pending&&s.players[0]===id?'取消邀请':'退出这局'))
}

export function drawParty(el:HTMLElement,f:RoomFrame,id:string,preview?:Outing){
  const s=f.lobby?.party,kind=s?.kind??preview
  if(!kind){fill(el,'');return}
  const rule=s?.phase==='over'?'':'<p class="outing-rule">'+outings[kind].rule+'</p>'
  const invite=actionRow(btn('party-ask-'+kind,ico('invite')+'发起邀请','wl-primary')+btn('all-games','换一个'))
  fill(el,details(kind)+rule+(s?active(s,f,id):invite))
  if(s){
    const clock=el.querySelector('time'),left=String(clockFor(s,f.tick))
    if(clock&&clock.textContent!==left)clock.textContent=left
  }
}
