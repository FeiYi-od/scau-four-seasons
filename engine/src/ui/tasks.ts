// SPDX-License-Identifier: MIT
import type {World} from '../kernel/world'
import {dist} from '../kernel/math'
import type {Mission} from '../systems/objectives'
import {esc,ico,distance,type Icon} from './icons'
import {printArt,type Print} from '../online/partyArt'
import {row} from './controls'
import type {RouteTracker} from './navigation'

const types:Record<Mission['kind'],[Icon,string]>={
  deliver:['box','取送'],photo:['camera','摄影'],story:['person','故事'],guide:['route','探索'],
  challenge:['flag','挑战'],basketball:['ball','篮球'],scrimmage:['game','社团'],badminton:['game','羽毛球']
}

const prints:Record<Mission['kind'],Print>={
  deliver:'takeaway',photo:'bloom',story:'crew',guide:'open',challenge:'still',
  basketball:'ball',scrimmage:'ball',badminton:'bird'
}

/** A snapshot of the live world, never a guess about the saved slot. */
export function progressPrint(m?:Mission){
  const count=m?.progress
  const caption=m?'<span class="save-goal">'+ico('flag')+'<span>'+esc(m.title)+'</span>'+
    (count?'<small>'+count.current+' / '+count.total+'</small>':'')+'</span>':''
  return {art:printArt(m?prints[m.kind]:'open'),caption}
}

function place(w:World,m:Mission){
  const name=m.target&&w.targetName(m.target)
  // The entry label and the character label are often redundant.
  if(m.area&&name&&m.area.includes(name)&&m.goal.includes(name))return m.area.split(' · ')[0]
  return name&&m.area&&!m.area.includes(name)?m.area+' · '+name:m.area||name||''
}

/** Keep the home action and full journal on the same authored step. */
export function taskShortcut(w:World,m:Mission){
  const spot=place(w,m)
  return row('missions',m.id===w.state.mission?'nav':'flag',m.goal,
    [m.title,spot].filter(Boolean).join(' · '))
}

function task(w:World,m:Mission){
  const on=m.id===w.state.mission
  const [icon,kind]=types[m.kind],spot=place(w,m),steps=m.steps??[]
  const heading='<header><span>'+ico(icon)+kind+'</span>'+
    (on?'<b>'+ico('flag')+'跟踪中</b>':m.progress?'<b>'+m.progress.current+' / '+m.progress.total+'</b>':'')+'</header>'
  // Histories can be open-ended. Show one previous beat and the next
  // concrete step. The current goal is already the most prominent text.
  const at=steps.findIndex(step=>step.status==='current')
  const before=at>0?steps[at-1]:undefined,after=at>=0?steps[at+1]:undefined
  const label=(x:string)=>'<span>'+esc(x)+'</span>'
  const step=(x:string,cls:string)=>'<li class="'+cls+'"><i aria-hidden="true">'+
    (cls==='done'?ico('check'):'')+'</i>'+label(x)+'</li>'
  const timeline='<ol>'+(before?step(before.label,'done'):'')+step(m.goal,'current')+
    (after&&m.kind!=='story'?step(after.label,'pending'):'')+'</ol>'
  const info=m.detail&&m.detail!==m.goal?'<p>'+esc(m.detail)+'</p>':''
  const metric=m.progress&&(!steps.length||on)?'<small>'+m.progress.current+' / '+m.progress.total+'</small>':''
  const destination=m.target?'<button type="button" class="task-target" data-action="select:'+esc(m.target)+
    '" aria-label="在地图查看'+esc(spot)+'">'+ico('pin')+'<span>'+esc(spot)+'</span><small data-distance></small>'+ico('more')+'</button>':
    spot?'<div class="task-place">'+ico('pin')+label(spot)+'</div>':''
  const guide=!m.target&&!on?'':on?
    '<button type="button" class="task-button stop" data-action="untrack">'+ico('close')+'停止跟踪</button>':
    '<button type="button" class="task-button" data-action="track:'+esc(m.id)+'">'+ico('nav')+'跟踪任务</button>'
  return '<article data-mission="'+esc(m.id)+'"'+(on?' class="tracked"':'')+'>'+heading+
    '<h2>'+esc(m.title)+metric+'</h2>'+timeline+info+destination+guide+'</article>'
}

export function taskPage(tracker:RouteTracker,field=false){
  const rows=tracker.missions(),w=tracker.w,id=w.state.mission
  const list=rows.slice().sort((a,b)=>Number(b.id===id)-Number(a.id===id))
  const leads=w.society.stories.leads()
  if(field&&!list.length&&!leads.length){
    // Offer real, available campus encounters. Do not create a task, reveal
    // hidden story topics or replace a personal route just by looking.
    const picks=w.def.actions.filter(a=>!a.story?.topic&&(a.story||a.errand)&&w.actionAvailable(a)&&
      (a.story?w.society.stories.describe(a.id)?.stage==='new':!w.society.errands.describe(a.id))).slice(0,2)
    return '<div class="task-discover"><p>暂时没有任务'+(picks.length?'，可以去帮个忙':'。和路上的同学聊聊吧。')+'</p>'+
      picks.map(a=>'<button type="button" class="row encounter" data-action="start:'+esc(a.id)+'">'+
        printArt(a.story?'crew':a.errand?.kind==='sketch'?'bloom':'takeaway')+'<span><b>'+esc(a.title)+'</b><small>'+
        esc(w.society.stories.describe(a.id)?.label??a.description)+'</small></span>'+ico('more')+'</button>').join('')+
      row('activities','game','查看活动')+'</div>'
  }
  if(!list.length&&!leads.length)return '<div class="journal-empty">'+ico('flag')+
    '<h2>暂时没有任务</h2><p>和路上的同学聊聊，或去看看附近的活动。</p>'+
    '<button data-action="activities" class="task-button">查看活动'+ico('more')+'</button></div>'
  // No badge, alert, forced travel or implied commitment. A lead only
  // previews a place on the same world map as an ordinary destination.
  const heard=leads.map(item=>'<article class="task-lead" data-lead="'+esc(item.id)+'">'+
    '<header><span>'+ico('person')+'听说</span></header><h2>'+esc(w.targetName(item.who))+'</h2>'+
    '<p>'+esc(item.hint)+'</p><button type="button" class="task-target" data-action="select:'+esc(item.at)+
    '">'+ico('pin')+'<span>'+esc(w.targetName(item.at))+'</span>'+ico('more')+'</button></article>').join('')
  return '<div class="task-list">'+list.map(m=>task(w,m)).join('')+heard+
    '<button class="task-extra" data-action="activities">'+ico('game')+'场地活动'+ico('more')+'</button></div>'
}

/** Only the distance changes on most frames. Never replace a button under
 * a thumb, move focus, scan roads or issue an action while reading. */
export function updateDistances(panel:HTMLElement,tracker:RouteTracker){
  const w=tracker.w,rows=tracker.missions()
  for(const el of panel.querySelectorAll<HTMLElement>('[data-mission]')){
    const m=rows.find(r=>r.id===el.dataset.mission)
    const q=el.querySelector('[data-distance]')
    if(!q||!m?.target)continue
    const guide=w.state.mission===m.id?tracker.guidance():undefined
    const text=guide?.arrived?'已到附近':guide?.reachable?distance(guide.distance):
      '直线 '+distance(dist(w.actor.p,w.position(m.target)))
    if(q.textContent!==text)q.textContent=text
  }
}
