// SPDX-License-Identifier: MIT
import {esc,ico,type Icon} from './icons'
import type {Milestones,Milestone} from '../systems/milestones'

const tabs={all:'全部',earned:'已获得',locked:'待发现'}
export type AlbumTab=keyof typeof tabs
export const albumTab=(id:string):AlbumTab=>Object.hasOwn(tabs,id)?id as AlbumTab:'all'
const icons:Record<string,Icon>={
  'arena.walk':'walk','arena.basket':'ball','arena.sprint':'timer','arena.bird':'medal',
  'campus.two-wheels':'bike','campus.bus':'bus','campus.lunch':'box','campus.flight':'up',
  'campus.west-lake':'moon','arena.garage':'garage','arena.parking':'check'
}
const date=new Intl.DateTimeFormat('zh-CN',{year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false})
const scene=`<svg viewBox="0 0 272 114" preserveAspectRatio="xMaxYMax slice" aria-hidden="true">
  <circle cx="216" cy="41" r="20" fill="#ffcb7e"/>
  <path fill="#6ea890" d="M0 85Q45 68 100 86T186 69T272 48V114H0Z"/>
  <path fill="#a3cdb0" d="m110 104 36-30 31 14 45-22 50-8v56H110Z"/>
  <path d="M157 85q13-6 15-27m-13 9 15 5 9-11m59 16q-5-22 11-44m-21 4 14 12 12-3" stroke="#1b6059" stroke-width="3" fill="none"/>
  <path fill="#25766a" d="M151 55q-7-14 11-11 14-18 18 1 15-3 9 13-7 12-26 6-15 2-12-9M216 28q-1-13 13-14 13-20 25 0 30-4 24 20-12 16-36 5-26 6-26-11"/>
  <path fill="#114e4a" d="M0 94q28 4 61-1 46-9 92-2 41 6 119-15v38H0Z"/>
  <g fill="#ffdfa4"><path d="M166 93V69l52-7 37 8v17l-37 9Z"/><path fill="#e2a76e" d="M218 62v34l37-9V70Z"/></g>
  <path stroke="#166258" stroke-width="4" fill="none" d="m168 76 49-7 36 7m-83 5 46-6 36 6m-81 5 44-5 36 5"/>
  <path d="M110 114Q140 91 175 91l48 2 49-10v31" fill="#145854"/>
  <path d="M161 114q60-18 29-22" fill="none" stroke="#f7db98" stroke-width="3" stroke-dasharray="5 4"/>
  <path d="m175 22 5 2 4-4 m1 11 4 1 4-3" stroke="#bce0c9" fill="none" stroke-linecap="round"/>
</svg>`

function entry(rule:Milestone,book:Milestones){
  const {at,count}=book.stamp(rule.id),hidden=rule.secret&&!at
  const goal=rule.goal??1,progress=goal>1&&!at
  const text=hidden?rule.secret!:rule.hint
  return '<li data-stamp="'+esc(rule.id)+'" class="'+(at?'collected':'waiting')+'">'+
    '<i>'+ico(hidden?'etc':icons[rule.id]??'medal')+'</i>'+
    '<div><strong>'+esc(hidden?'隐藏足迹':rule.title)+'</strong><p>'+esc(text)+'</p>'+
    (progress?'<div class="stamp-meter"><progress value="'+count+'" max="'+goal+'" aria-label="达成进度"></progress>'+count+' / '+goal+'</div>':'')+
    (at?'<time datetime="'+new Date(at).toISOString()+'">'+ico('check')+esc(date.format(at))+'</time>':'')+'</div></li>'
}

export function footprintPage(book:Milestones,tab:AlbumTab){
  const stamps=book.earned,n=stamps.length,total=book.list.length
  const selected=book.list.filter(rule=>tab==='all'||!!book.stamp(rule.id).at===(tab==='earned'))
  const groups=tab==='earned'?['最近获得']:[...new Set(selected.map(rule=>rule.group))]
  const latest=stamps.sort((a,b)=>book.stamp(b.id).at!-book.stamp(a.id).at!)
  return '<section class="footprints"><header>'+scene+'<small>校园成就</small>'+
    '<div><b>'+n+'</b> / '+total+' 枚</div><progress aria-label="已获得足迹" value="'+n+'" max="'+total+'"></progress></header>'+
    '<nav aria-label="查看足迹">'+Object.entries(tabs).map(([id,title])=>'<button data-action="stamp-tab:'+id+'" aria-pressed="'+(tab===id)+'">'+title+'</button>').join('')+'</nav>'+
    (selected.length?groups.map(group=>'<h3>'+esc(group)+'</h3><ul>'+
      (tab==='earned'?latest:selected.filter(rule=>rule.group===group)).map(rule=>entry(rule,book)).join('')+'</ul>').join(''):
      '<p class="stamp-empty">'+(tab==='earned'?'还没有足迹。试试从体育馆北门走到球场。':'本期足迹已集齐。')+'</p>')+
    '<footer>'+ico(book.persistent?'phone':'info')+(book.persistent?'保存在此浏览器，读档后保留':'当前仅在本次游玩中保留')+'</footer></section>'
}
