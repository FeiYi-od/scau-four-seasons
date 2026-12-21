// SPDX-License-Identifier: MIT
import {esc,ico} from './icons'
import {medallion,rankName,landscape} from './stampArt'
import {modeName,type StampNotice} from './stampNotice'
import type {Milestones,Milestone} from '../systems/milestones'

const tabs={all:'全部',earned:'已获得',locked:'待发现'}
export type AlbumTab=keyof typeof tabs
export const albumTab=(id:string):AlbumTab=>Object.hasOwn(tabs,id)?id as AlbumTab:'all'
const date=new Intl.DateTimeFormat('zh-CN',{year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false})
const when=(at:number)=>'<time datetime="'+new Date(at).toISOString()+'">'+date.format(at)+'</time>'

// Only decode art visible in the first handset projection. A locked secret
// and its details always resolve to the same unidentified ticket.
export function developPrint(panel:HTMLElement,ready:()=>void){
  const banner=panel.querySelector<HTMLImageElement>('.stamp-landscape')
  const scene=landscape(banner?.dataset.scene??'')
  if(banner&&scene)banner.src=scene
  const pending=Array.from(panel.querySelectorAll<HTMLImageElement>('.stamp-art,.stamp-landscape[src]'))
    .slice(0,10).filter(image=>!image.complete)
  if(pending.length)void Promise.allSettled(pending.map(image=>image.decode())).then(()=>{
    if(panel.contains(pending[0]))ready()
  })
}

function state(rule:Milestone,book:Milestones){
  const {at,count}=book.stamp(rule.id)
  const hidden=!!rule.secret&&!at,rank=rule.rarity??'normal'
  const title=hidden?'隐藏足迹':rule.title,hint=hidden?rule.secret!:rule.hint
  const progress=!hidden&&!at&&rule.goal?count+' / '+rule.goal:''
  return {at,hidden,rank,title,hint,progress}
}

function entry(rule:Milestone,idx:number,book:Milestones,grid:boolean){
  const {at,hidden,rank,title,hint,progress}=state(rule,book)
  const label=[title,rankName[rank],at?'已获得':'待发现',progress,at?date.format(at):hint].filter(Boolean).join('，')
  const mark=at?'<i class="stamp-tick">'+ico('check')+'</i>':''
  const icon=medallion(rule,hidden)
  return '<li class="'+(at?'collected':'waiting')+' '+rank+(hidden?' unrevealed':'')+'">'+
    '<button type="button" data-action="stamp-open:'+idx+'" aria-label="'+esc(label)+'">'+
    '<span class="stamp-print">'+icon+mark+'</span>'+
    '<span class="stamp-caption"><strong>'+esc(title)+'</strong>'+
    (grid?'':at?when(at):'<span class="stamp-clue">'+esc(hint)+'</span>')+
    (progress?'<span class="stamp-meter"><progress value="'+book.stamp(rule.id).count+'" max="'+rule.goal+'" aria-label="达成进度"></progress>'+progress+'</span>':'')+
    '</span>'+(grid?'':ico('more'))+'</button></li>'
}

function closeUp(rule:Milestone,book:Milestones,destination:(id:string)=>string){
  const {at,hidden,rank,title,hint,progress}=state(rule,book)
  const icon=hidden?'secret':rule.art??rule.icon??'medal'
  return '<section class="footprints stamp-detail '+rank+(at?' collected':' waiting')+'">'+
    '<div class="stamp-showcase"><img class="stamp-landscape" data-scene="'+esc(icon)+'" alt="" draggable="false"><div class="stamp-print">'+medallion(rule,hidden)+'</div></div>'+
    '<div class="stamp-story"><small>'+esc(rule.group)+' · '+rankName[rank]+(rule.secret?' · 隐藏':'')+'成就</small>'+
    '<h2>'+esc(title)+'</h2><p>'+esc(hint)+'</p>'+
    (at?'<div class="stamp-earned">'+ico('check')+'首次获得 '+when(at)+'</div>':
      progress?'<div class="stamp-meter"><progress value="'+book.stamp(rule.id).count+'" max="'+rule.goal+'" aria-label="达成进度"></progress>'+progress+'</div>':
      '<div class="stamp-state">'+(hidden?'获得后揭晓':'待发现')+'</div>')+'</div>'+
    (!hidden&&rule.guide?'<button class="stamp-route" data-action="mark:'+esc(rule.guide)+'">'+ico('nav')+'<span>导航至'+esc(destination(rule.guide))+'</span></button>':'')+
    '<button class="stamp-return" data-action="stamp-return">返回收藏册</button>'+
    (at?'<button class="stamp-erase" data-action="stamp-erase" hidden>删除留影</button>':'')+'</section>'
}

export function footprintPage(book:Milestones,tab:AlbumTab,selected:number|undefined,notice:StampNotice|undefined,
                              destination:(id:string)=>string,frames?:boolean){
  if(selected!==undefined&&book.list[selected])return closeUp(book.list[selected],book,destination)
  const n=book.earned.length,total=book.list.length,grid=tab==='all'
  const rows=book.list.map((rule,index)=>({rule,index,at:book.stamp(rule.id).at??0}))
  const groups=new Map<string,typeof rows>()
  if(tab==='earned')rows.sort((a,b)=>b.at-a.at)
  for(const row of rows){
    if(!grid&&!!row.at!==(tab==='earned'))continue
    const group=tab==='earned'?'最近获得':row.rule.group
    if(!groups.has(group))groups.set(group,[])
    groups.get(group)!.push(row)
  }
  const contents=Array.from(groups,([group,items])=>
    '<h3>'+esc(group)+(grid?'<small>'+items.filter(item=>item.at).length+' / '+items.length+'</small>':'')+'</h3>'+
    '<ul>'+items.map(({rule,index})=>entry(rule,index,book,grid)).join('')+'</ul>').join('')
  const next=book.list.find(rule=>!rule.secret&&!book.stamp(rule.id).at)
  return '<section class="footprints '+(grid?'stamp-grid':'stamp-list')+'">'+
    '<header><img class="stamp-landscape" draggable="false" alt=""><div class="stamp-total"><small>已收集</small>'+
    '<div><b>'+n+'</b> / '+total+'</div><progress aria-label="已获得足迹" value="'+n+'" max="'+total+'"></progress></div></header>'+
    '<nav aria-label="查看足迹">'+Object.entries(tabs).map(([id,title])=>
      '<button data-action="stamp-tab:'+id+'" aria-pressed="'+(tab===id)+'">'+title+'</button>').join('')+'</nav>'+
    (contents||'<div class="stamp-empty">'+ico(tab==='earned'?'walk':'medal')+'<strong>'+
      (tab==='earned'?'还没有获得足迹':'本册已集齐')+'</strong>'+
      (tab==='earned'&&next?'<p>'+esc(next.hint)+'</p><button data-action="stamp-tab:locked">看看待发现的足迹</button>':'')+'</div>')+
    (notice?'<button class="stamp-alerts" data-action="stamp-alerts">'+ico(notice.preference==='silent'?'mute':'bell')+
      '<span>成就通知</span><b>'+modeName[notice.preference]+'</b>'+ico('more')+'</button>':'')+
    (frames===undefined?'':'<button class="stamp-alerts stamp-frames" data-action="stamp-frames" role="switch" aria-checked="'+frames+'">'+
      ico('camera')+'<span>解锁时留影</span><b>'+(frames?'已开启':'已关闭')+'</b><i></i></button>')+
    '<footer>'+ico(book.persistent?'phone':'info')+(book.persistent?'保存在本机，读档后保留':'仅在本次游玩中保留')+'</footer></section>'
}
