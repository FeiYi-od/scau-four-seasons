// SPDX-License-Identifier: MIT
import {ico} from '../ui/icons'
import {btn,fill,gameOption} from './labels'
import {who} from './layout'
import {discGoal} from './disc'
import {beds,desired,outingInfo,outings,winners,type Outing,type Party} from './party'
import {bottles,deliveryGoal,isCircuit,stopwatch} from './circuit'
import {festivalKind,rounds} from './festival'
import {courses} from './courses'
import {flowerIcon,printArt} from './partyArt'
import {RATE,roundParty,localRound,type RoomFrame} from './types'

const details=(kind:Outing,s?:Party,headline?:string,course?:number,solo=false)=>{
  const a=outingInfo(kind,s?.course??course)
  const note=headline?a.title+(s?.kind==='disc'&&s.relay?' · 最长连传 '+s.relay.best+' 次':''):a.place+' · '+a.time+' 秒'
  const scene=course!==undefined&&!s?courses[course]:undefined
  const choice=scene?btn('course',a.place+' · 换场 '+ico('right'),'wl-text','换场，当前'+a.place+'，'+scene.length+' 米'+scene.style):
    solo&&!s&&(kind==='disc'||kind==='bloom')?
      btn('course',(kind==='disc'?'换湖畔寻花':'换湖畔飞盘')+' '+ico('right'),'wl-text'):
    !s&&(kind==='kart'||kind==='tandem')?
      btn('course',(kind==='kart'?'换双人奶车':'换方程式')+' '+ico('right'),'wl-text'):''
  return '<div class="outing-title">'+printArt(kind,s?.course??course)+'<div>'+(choice||'<small>'+note+'</small>')+'<h2>'+(headline??a.title)+'</h2></div></div>'
}
export const partyShelf=(disc:boolean)=>([disc?'disc':'bloom','fruit','still'] as Outing[]).map(k=>{
  const a=outings[k]
  return gameOption('info-'+k,k,a.title,a.time+' 秒',a.title+'，'+a.style+'，'+a.time+' 秒')
}).join('')

export function clockFor(s:Party,tick:number,until=s.until){
  return Math.max(0,Math.ceil((until-(s.paused??tick))/RATE))
}
export function partyCaption(s:Pick<Party,'phase'|'players'>,id:string){
  if(s.phase==='over')return '查看成绩'
  if(s.phase==='offer')return '查看邀请'
  return s.players.includes(id)?'回到本局':'本局详情'
}
export function result(s:Party,f:RoomFrame,id:string){
  const best=winners(s)
  if(s.kind==='tandem')return best.length?'合送 '+bottles(s)+' 瓶！':
    bottles(s)>=deliveryGoal?'时间到，未冲线':'送到 '+bottles(s)+' / '+deliveryGoal+' 瓶'
  if(s.kind==='milk')return best.length?'酸奶送到了':'送到第 '+s.stage+' 站'
  if(s.kind==='cook')return best.length?'三道菜，开饭！':'做了 '+s.stage+' 道菜'
  if(s.kind==='chairs')return !best.length?'无人抢到':best.length>1?'并列第一':(best[0]===id?'你':who(f,best[0]))+'抢到最多'
  if(s.kind==='disc')return best.length?'六次传接成功':'接住了 '+s.stage+' 次'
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
      s.kind==='tandem'?0:festivalKind(s.kind)||s.kind==='bloom'||s.kind==='disc'?b.n-a.n:s.kind==='fruit'?a.n-b.n:(a.n||99)-(b.n||99))
    const table=order.map(({pid,n})=>'<li><span>'+who(f,pid)+(pid===id?' · 我':'')+'</span><b>'+
      (s.kind==='tandem'?'递出 '+n+' 瓶':isCircuit(s.kind)&&n?'第 '+n+' 名 · '+stopwatch(s.runs![s.players.indexOf(pid)][8]):s.kind==='milk'?n+' 棒':s.kind==='cook'?n+' 次出力':s.kind==='chairs'?n+' 分':s.kind==='disc'?n+' 次':s.kind==='bloom'?n+' 枚':s.kind==='fruit'?'烫 '+n+' 次':n?'第 '+n+' 名':'未冲线')+'</b></li>').join('')
    const replay=s.ready.includes(id)?'<span>等同伴 · '+s.ready.length+' / '+n+'</span>':btn('party-again',s.course===undefined?'再来一局':'下一场 · '+courses[(s.course+1)%courses.length].place,'wl-primary')
    return (s.kind==='bloom'?stamps(s):'')+'<ol aria-label="'+(s.kind==='disc'?'个人接盘次数':'本局成绩')+'">'+table+'</ol>'+
      (joined?actionRow(replay+btn('party-drop','换个玩法')):'<p>等同伴结算 · '+clock+'</p>')
  }
  const pending=s.phase==='offer'
  if(s.paused!==undefined)return '<p>等同伴重新连上…</p>'+(joined?btn('party-drop','离开这局'):'')
  if(!joined)return pending?'<p>'+who(f,s.players[0])+' 邀你一起玩 · '+clock+'</p>'+
    actionRow(btn('party-join','一起去'+outingInfo(s.kind,s.course).place,'wl-primary')+btn('decline','稍后')):
    '<p>'+n+' 人正在玩，下一局再加入吧。</p>'+actionRow(btn('resume-party','回校园逛逛','wl-primary'))
  const phase=pending?n===1?'等人应约':n+' 人同行':s.phase==='gather'?s.ready.length+' / '+n+' 人到场':
    s.phase==='count'?'准备出发':s.kind==='chairs'?'第 '+(s.stage+1)+' / '+rounds+' 轮':
      s.kind==='milk'?'已送 '+s.stage+' 站':s.kind==='cook'?'已做好 '+s.stage+' 道':s.kind==='disc'?'已接 '+s.stage+' / '+discGoal:s.kind==='bloom'?'花印 '+s.stage+' / '+beds.length:s.kind==='fruit'?'第 '+(s.stage+1)+' 轮':'正在比赛'
  if(pending&&n===1&&f.actors.filter(a=>!a.bot).length===1&&!f.lobby?.locked){
    return '<p>等朋友加入 · '+clock+'</p>'+actionRow(
      btn('party-share',ico('invite')+'邀请朋友','wl-primary')+btn('party-drop','取消邀请'))
  }
  const text=pending&&n===1?'去校园等':'继续'
  return '<p>'+phase+' · '+clock+(pending&&n>1?'后集合':'')+'</p>'+
    actionRow(btn('resume-party',text,'wl-primary')+btn('party-drop',pending&&s.players[0]===id?'取消邀请':'退出这局'))
}

// The same station and scoring rules apply to either roster. A player
// arriving alone needs to know what the schoolmate will do for them.
const together:Partial<Record<Outing,string>>={
  disc:'和阿扬隔湖传盘，合力接住六次。金圈对准他时抛盘，轮到你接就跑进圈里。',
  bloom:'和阿扬轮流认花。收到花讯，跑进对应的花圈等他。两人到齐，收下一枚花印。',
  milk:'和阿扬在金圈交接。轮到你接棒时点「接酸奶」，最后一棒把酸奶送进冷柜。',
  cook:'阿扬去拿另一份食材。把你的带回锅边，等指针进绿区再点「翻锅」。合做三道菜。',
  tandem:'和阿扬同开一辆粟米 So七。司机靠近奶站，搭档看绿灯递酸奶。过线换手，两圈合送 6 瓶。'
}
export function drawParty(el:HTMLElement,f:RoomFrame|undefined,id:string,preview?:Outing,course?:number){
  const s=roundParty(f),kind=s?.kind??preview
  if(!kind){fill(el,'');return}
  const solo=!f||!!f[localRound]
  const guide=solo&&together[kind]||outingInfo(kind,s?.course??course).rule
  const rule=s?.phase==='over'?'':'<p class="outing-rule">'+guide+'</p>'
  const start=actionRow(solo?btn('solo-start',ico('go')+'出发','wl-primary'):
    btn('party-ask-'+kind,ico('invite')+'发起邀请','wl-primary'))
  const headline=s?.phase==='over'&&f?result(s,f,id):undefined
  fill(el,details(kind,s,headline,course,solo)+rule+(s&&f?active(s,f,id):start))
  if(s&&f){
    const clock=el.querySelector('time'),left=String(clockFor(s,f.tick))
    if(clock&&clock.textContent!==left)clock.textContent=left
  }
}
