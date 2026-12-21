// SPDX-License-Identifier: MIT
import {ico,esc} from '../ui/icons'
import {dist} from '../kernel/math'
import type {Vec} from '../content/schema'
import {venues,stops,capacity,enrollment} from './venues'
import type {RoomFrame,Sport,RoomActor} from './types'

export const logo='<svg class="wl-sign" viewBox="0 0 44 44" aria-hidden="true" fill="none" stroke="currentColor" stroke-linecap="round"><circle cx="22" cy="22" r="20" stroke-width="1.7"/><path d="M8 26l8-11 7 11 5-7 8 9M11 30h21" stroke-width="2.6" stroke-linejoin="round"/><circle cx="28" cy="12" r="2.4" fill="currentColor" stroke="none"/></svg>'
export const btn=(action:string,html:string,kind='')=>'<button type="button" class="'+kind+'" data-wl="'+action+'">'+html+'</button>'
const pitch='<svg viewBox="0 0 210 110" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="5" y="5" width="200" height="100"/><circle cx="105" cy="55" r="19"/><path d="M105 5v100M5 21h29v68H5M205 21h-29v68h29M5 41h12v28H5M205 41h-12v28h12"/><path d="M34 42q12 13 0 26m142 0q-12-13 0-26"/><circle cx="105" cy="55" r="2" fill="currentColor"/></svg>'
const court='<svg viewBox="0 0 210 110" fill="none" stroke="currentColor" stroke-width="1.65" aria-hidden="true"><path d="M5 9h200v92H5zM5 17h200M5 93h200M17 9v92M75 9v92M105 5v100M135 9v92M193 9v92M5 55h70M135 55h70"/><path d="M105 6v98" stroke-width="4"/></svg>'
function venue(s:Sport,title:string,actions:string){
  const v=venues[s]
  return '<article class="wl-card '+s+'">'+(s==='football'?pitch:court)+'<small>'+v.title+'</small><h3>'+title+'</h3><div class="wl-row">'+actions+'</div></article>'
}
// A compact, original illustration of the campus gates, canopy and lake.
const campus='<svg class="wl-dusk" viewBox="0 0 510 134" aria-hidden="true" preserveAspectRatio="xMaxYMid slice">'+
 '<defs><linearGradient id="wl-sky" x1="0" x2="0.8" y1="0" y2="0.6"><stop stop-color="#016661"/><stop offset=".48" stop-color="#268d7a"/><stop offset="1" stop-color="#ffca8a"/></linearGradient><linearGradient id="wl-shore"><stop stop-color="#16443e"/><stop offset="1" stop-color="#388e78"/></linearGradient><g id="wl-gate"><path fill="#28544b" d="M283 94V62l7-8h8v38m60 1V56h12v39m-64 0V44h12v51m19 0V44h12v51M277 65v-5h33v6m37 0v-6h30v5M311 43h35v8h-35"/><path fill="#ffe3aa" d="M302 39l11-3 4-4h22l5 4 10 3-5 3h-44ZM272 54l7-1 6-4h23v6l-31 2Zm76-5h23l5 4 7 1-6 3-29-2Z"/><path fill="#225149" d="M297 35q30 6 62 0l-8 7h-45Zm-27 17 40 1v6h-31Zm77 1 38-1-8 7h-30Z"/><path fill="#ed965f" d="M313 43h31v8h-31Z"/></g></defs>'+
 '<path fill="url(#wl-sky)" d="M0 0h510v134H0z"/><circle fill="#ffe8a8" cx="398" cy="39" r="24"/>'+
 '<path fill="#f5d397" opacity=".45" d="M319 24q18-8 25-7t36 6Zm71 26q14-3 22-4t30 4Z"/>'+
 '<path fill="#517e67" opacity=".6" d="M127 81q54-47 115-7 26-20 64 1c28-18 53-7 74 1q31-22 73-19l59 29v24H127Z"/>'+
 '<path fill="#396e5b" d="M219 89q15-25 40-17 15-5 31 14h66q17-12 27-9 28-22 54-5 21-8 73 8v31H219Z"/>'+
 '<use href="#wl-gate"/><path fill="#1f5347" d="M164 91h346v5H164z"/><path fill="url(#wl-shore)" d="M0 96h510v38H0z"/>'+
 '<path stroke="#fbcd89" stroke-width="1.6" opacity=".8" d="M371 99h50m-39 4h32m-10 4h25m-50 4h35m-17 5h13m-77-17h31m-10 5h14m-80 6h42"/>'+
 '<path fill="#164e46" d="M0 86q188-7 294 18l-61 8 93 12 18 10H0zm510-86h-63c-19 7-18 20-10 27q-5 19 21 16l18 18q4 23-4 43-28-1-47 13l-24 17h109Z"/>'+
 '<path stroke="#164e46" fill="none" stroke-width="3" d="M476 60q1-8 8-19m-11 9-17-14"/>'+
 '<path fill="#102f30" d="M510 0h-29q-21 12-6 20-6 21 25 17l-4 53-40 44h54Z"/>'+
 '<path fill="none" stroke="#205952" stroke-linecap="round" stroke-width="1.6" d="M359 22q6 0 8 4 1-4 7-5m-26 8q4 1 5 3 2-3 5-3M389 68q4 0 6 3 2-3 6-3"/></svg>'
export function buildDom(){
 const root=document.createElement('div')
 root.id='wushan-link'
 root.innerHTML=
   '<div id="wl-ribbon" hidden></div><div id="wl-invite" hidden></div><div id="wl-context" hidden></div>'+
   '<div id="wl-say" hidden role="status" aria-live="polite"></div>'+
   '<div id="wl-match" hidden>'+
     '<div id="wl-score"></div><canvas id="wl-pitch" width="228" height="338" hidden></canvas>'+
     '<div id="wl-timing" hidden></div><div id="wl-help"></div>'+
     '<div id="wl-move"><i></i></div><div id="wl-shots"></div>'+
     btn('quit','离场 '+ico('close'),'wl-quit')+'<div id="wl-result" hidden></div></div>'+
   '<div id="wl-glass" hidden><section id="wl-panel" role="dialog" aria-modal="true" aria-label="五山同行">'+
    '<header>'+logo+'<h2>五山同行</h2><div id="wl-state"></div>'+
       '<button type="button" data-wl="back" aria-label="关闭">'+ico('close')+'</button></header>'+
    '<div id="wl-content">'+
     '<div id="wl-connect">'+
      '<nav class="wl-switch" aria-label="联机方式">'+btn('private','好友房')+btn('public','公共大厅')+'</nav>'+
      '<div id="wl-private">'+
      '<div class="wl-hero">'+campus+'<small>私人邀请 · 最多 6 人</small><h3>今天，约在哪儿？</h3></div>'+
      '<div class="wl-join">'+btn('create',ico('radio')+' 创建好友房','wl-primary')+
      '<div><input autocomplete="off" id="wl-code" aria-label="邀请链接或邀请码" placeholder="粘贴邀请链接或邀请码" maxlength="768">'+btn('join','加入 '+ico('next'))+'</div></div>'+
      '</div><div id="wl-public" hidden>'+
         '<div id="wl-filters"></div>'+
         '<div class="wl-meta"><span id="wl-total" role="status"></span>'+btn('refresh','刷新')+'</div>'+
         '<div id="wl-halls"></div><div id="wl-making"></div>'+
         '<p id="wl-privacy">同一服务器的玩家都能看到公开房。只想跟朋友玩，可创建好友房。</p>'+
      '</div>'+
      '<details id="wl-advanced"><summary>房间服务</summary>'+
      '<input type="url" aria-label="房间服务地址" id="wl-address" autocomplete="off" spellcheck="false" maxlength="260">'+
      '<p>自建房间请使用同一台房间服务。公网连接使用 wss://。</p></details>'+
      '<p id="wl-offline-note"></p></div>'+
     '<div id="wl-lobby" hidden>'+
      '<div id="wl-room-name"></div><div class="wl-people"><div id="wl-friends"></div><div class="wl-row">'+btn('wave',ico('hand')+' 招手')+btn('share',ico('share')+' 邀请','wl-primary')+'</div></div>'+
      '<input id="wl-copy" aria-label="复制后发给朋友" readonly hidden>'+
      '<div id="wl-choices">'+
       venue('badminton','羽毛球 <em>1 对 1 · 2 对 2</em>',btn('bird','单打')+btn('doubles','双打')+btn('spar','阿澄陪练'))+
       venue('football','足球 <em>5 对 5</em>',btn('pair','同队')+btn('duel','对阵')+btn('drill','练习'))+
       '</div><div id="wl-session"></div>'+
      '<div id="wl-errand"></div>'+
      '<footer><span>同房最多 6 人 · 一次一场球</span>'+btn('leave','退出房间')+'</footer>'+
     '</div><div id="wl-error" role="status" aria-live="polite"></div>'+
    '</div></section></div>'
 document.body.appendChild(root)
 return root
}
export function fill(el:HTMLElement,html:string){
 if(el.dataset.rendered!==html){
   el.innerHTML=html;el.dataset.rendered=html
 }
 el.hidden=!html
}
export function friends(f:RoomFrame,id:string,p:Vec){
 const rows=f.actors.filter(a=>!a.bot)
 return rows.map(a=>'<div><b>'+esc(a.name.slice(0,1))+'</b><span>'+esc(a.name)+
 (a.id===id?' · 我':'')+(a.id===f.lobby?.owner?'<i>房主</i>':'')+'</span><small>'+(f.missing?.includes(a.id)?'重连中':a.id===id?'在线':a.team!=null?'场上':Math.round(dist(a.p,p))+' m')+'</small></div>').join('')
}
export const who=(f:RoomFrame,id?:string)=>esc(f.actors.find(a=>a.id===id)?.name??'同学')
export function gathering(f:RoomFrame,id:string,declined:boolean){
 const o=f.offer,g=f.game
 if(g)return '<div class="wl-op">'+ico('eye')+'<div><strong>'+venues[g.sport].title+'　'+g.score.join(' : ')+'</strong><small>比赛中 · 可到场边观战</small></div>'+btn('watch','观战')+'</div>'
 if(!o||declined&&id!==o.host&&id!==o.guest)return ''
 const joined=enrollment(o).includes(id),size=capacity(o),seats=enrollment(o).length
 const closes=o.lockAt?Math.max(0,Math.ceil((o.lockAt-f.tick)/60)):undefined
 const title=o.sport==='badminton'?(o.format==='doubles'?'羽毛球双打':'羽毛球单打'):o.format==='together'?'五人制 · 同队':'五人制 · 对阵'
 const line=closes&&seats<size?seats+' 人已赴约 · '+closes+' 秒后开场':joined?(o.guest||o.format==='practice'?(o.ready.includes(id)?'等对方到场':'正在前往球场'):'等朋友应约'):who(f,o.host)+' 约你去'+venues[o.sport].title
 return '<div class="wl-op">'+ico('flag')+'<div><strong>'+title+'</strong><small>'+line+'</small></div>'+
  (joined?btn('cancel','取消'):seats>=size||closes===0?'':btn('decline','稍后')+btn('accept','赴约','wl-primary'))+'</div>'
}
export function parcelUI(f:RoomFrame,id:string,p:Vec,compact=false){
 const a=f.parcel
 const at=(point:Vec,r=4)=>Math.abs(p[1]-point[1])<1.9&&dist(p,point)<=r
 const carrier=f.actors.find(v=>v.id===a?.holder)
 let label='',action='',near=false
 if(a?.delivered){label='阿禾收到饭了，趁热！'}
 else if(!a){
   near=at(stops.west.point)
   label=near?'小宁想请你们给阿禾捎一袋饭':'两人接力 · 从西园给阿禾捎饭'
   action=near?btn('take','接过饭袋','wl-primary'):btn('west','去西园')
 }else if(a.holder===id){
    if(!a.accepted){
      near=f.actors.some(v=>v.id!==id&&!v.bot&&v.team==null&&at(v.p,3))
      label=a.offerUntil?'等身边的朋友接过饭袋':near?'把饭递给身边的朋友':'和朋友碰头，交给对方跑下一段'
      action=near&&!a.offerUntil?btn('offer','递饭袋','wl-primary'):''
    }else{
      near=at(stops.steps.point)
      label=near?'阿禾就在台阶旁边':'送到体育馆门口，交给阿禾'
      action=near?btn('deliver','交给阿禾','wl-primary'):btn('steps','去体育馆')
    }
    if(!compact)action+=btn('return','退回')
 }else if(a.offerUntil&&carrier&&at(carrier.p,3)){
   label=who(f,a.holder)+' 正把饭递给你';action=btn('receive','接过来','wl-primary');near=true
 }else{
   label=who(f,a.holder)+(a.accepted?' 正往体育馆送饭':' 拿着饭，去找同伴碰头')
   if(!a.accepted&&!at(stops.west.point))action=btn('west','去西园')
 }
 return compact&&!near?'':'<div class="wl-op">'+ico('box')+'<div><strong>'+label+'</strong></div>'+action+'</div>'
}
export const guide=(bird:boolean)=>bird?
 [['primary','J','高远'],['short','R','轻吊'],['power','K','扣杀']]:
 [['primary','J','传 / 要球'],['short','R','长传'],['through','I','直塞'],['power','K','射 / 抢断']]
export function bindings(bird:boolean,touch:boolean){
 return guide(bird).map(([act,key,label])=>touch?'<button type="button" data-stroke="'+act+'">'+label+'</button>':'<span><kbd>'+key+'</kbd> '+label+'</span>').join('')
}
export function radar(canvas:HTMLCanvasElement,f:RoomFrame,me:RoomActor){
 const ctx=canvas.getContext('2d')
 if(!ctx||!f.game)return
 const s=me.team===0?1:-1
 const xy=(p:Vec)=>[114+s*(p[0]+284.728)*3,169+s*(p[2]+626.657)*3]
 ctx.clearRect(0,0,228,338);ctx.strokeStyle='#d2e8d19a';ctx.lineWidth=2.2
 ctx.strokeRect(13,17,202,304);ctx.beginPath();ctx.moveTo(13,169);ctx.lineTo(215,169);ctx.stroke()
 ctx.beginPath();ctx.arc(114,169,24,0,Math.PI*2);ctx.stroke()
 for(const y of [17,279])ctx.strokeRect(57,y,114,42)
 for(const a of f.actors){
   if(a.mode!=='football')continue
   const [x,y]=xy(a.p)
   ctx.fillStyle=a.team===0?'#73ffce':'#ffab6b'
   ctx.beginPath();ctx.arc(x,y,a.bot?6:8,0,Math.PI*2);ctx.fill()
   if(a.id===me.id){ctx.strokeStyle='#fff';ctx.lineWidth=3;ctx.beginPath();ctx.arc(x,y,13,0,Math.PI*2);ctx.stroke()}
 }
 const [x,y]=xy(f.game.ball)
 ctx.fillStyle='white';ctx.beginPath();ctx.arc(x,y,5.5,0,Math.PI*2);ctx.fill()
}
