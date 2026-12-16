// SPDX-License-Identifier: GPL-3.0-only
import * as T from 'three'
import * as runtime from '@runtime'
import {disposeScene,setLook,refreshLook} from '@engine'
import {addInterior} from './interior.js'
import {Visit} from './visit.js'
import {loadPlaza} from './exterior.js'
import {race} from './race.js'
import {activity,program} from './activities.js'
import {icon} from './icons.js'

// The campus page owns the document. Everything here lives in its own shadow
// tree and only listens while the gym is the active view.
let root=null,panel,active=false,hooks={}
const $=id=>root.getElementById(id)
const gameNames={basketball:'篮球',volleyball:'排球',badminton:'羽毛球',tennis:'网球','table-tennis':'乒乓球',
  swim50:'50 米自由泳',swim25:'25 米自由泳',bowling:'保龄球',soccer:'巨球足球',sword:'水上剑术'}
const {extra,about,createApp,clearKeys}=runtime
const {SPORTS={},KEY_LABELS={},virtual=[],release,prepare,match,populate}=runtime.competition||{}
Object.assign(program,extra)
const displayNames={skateboard:'滑板绕标',cycle:'单车配速',climb:'攀岩横移',billiards:'台球',yoga:'瑜伽',aerobics:'健美操',wushu:'武术',taekwondo:'跆拳道',shuttle:'折返跑'}
Object.assign(gameNames,displayNames)
const swimming=s=>s.startsWith('swim')
const order=Object.keys(gameNames).filter(s=>swimming(s)||program[s]||SPORTS[s])
const playable=order.filter(s=>swimming(s)||program[s])
const tourNames=['全景','场边','步行']
const layouts={basketball:'篮球比赛',volleyball:'排球比赛',teaching:'排球教学'}

async function gunzip(bytes){
  const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))
  return new Response(stream).arrayBuffer()
}

let app, visit, model, roomKeys
let mode='loading',sport='basketball',muted=false,opponent=2,local=1,panelKind=''
let prefs={},records={},savedFocus
const edition=()=>model.edition==='hd'?'HD':'WEB'
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const btn=(action,text,ico='',klass='control',extra='')=>`<button type="button" class="${klass}" data-action="${action}" ${extra}>${ico?icon(ico):''}${text?`<span>${text}</span>`:''}</button>`
const tool=(a,title,ic)=>btn(a,'',ic,'control square',`aria-label="${title}" title="${title}"`)
const tag=(s)=>`<span class="tag">${s}</span>`
const actionLabel=s=>program[s]?.label||(s==='basketball'?'半场 1 对 1':s==='volleyball'?'双人组队':swimming(s)?'四道计时':s==='bowling'?'轮流投球':'单人对战')
const isTouch=runtime.isTouchDevice
function clearInput(){
  if(!app)return
  clearKeys(app.input)
  visit.stick=[0,0]
  visit.held=false
}
function homeOf(s){
  if(virtual.includes(s))return 'lobby'
  return roomKeys.find(id=>model.rooms[id].sports.includes(s))
}
function where(s){
  if(virtual.includes(s))return 'lobby'
  if(visit.r?.sports.includes(s))return visit.room
  return homeOf(s)
}
function message(text){
  $('toast').textContent=text
  $('toast').classList.add('show')
  clearTimeout(message.timer)
  message.timer=setTimeout(()=>$('toast').classList.remove('show'),2200)
}
function loadStatus(text) {
  $('loader').hidden=!text
  $('status').textContent=text||''
}
function sound(){
  if(!app.audio.unlocked){
    app.audio.unlocked=true
    app.audio.ensure()
    app.audio.setMuted(muted)
  }
}
function closePanel(){
  if(panel.open)panel.close()
  panel.innerHTML=''
  panelKind=''
  clearInput()
  if(mode==='visit'&&savedFocus?.isConnected)savedFocus.focus({preventScroll:true})
}
function sheet(title,small,content,wide=false,kind=''){
  clearInput()
  if(!panel.open)savedFocus=root.activeElement
  panelKind=kind
  panel.className='ws '+(wide?'wide':'')
  panel.innerHTML=`<div class="sheet-head"><div><div class="eyebrow">${small}</div><h2 id="sheetTitle">${title}</h2></div>${tool('close','关闭','close')}</div>${content}`
  if(!panel.open)panel.showModal()
  panel.scrollTop=0
}
function back(){
  if(mode==='match'){
    if(app.session?.ended||app.session?.state.phase==='over'&&swimming(sport))return exitGame()
    app.session?.setPaused(!app.session.paused)
  }else if(panelKind==='sports'){
    // Closing the sports list hands the page back to the campus.
    leave()
  }else{
    closePanel()
    if(active&&mode==='visit')sportsSheet()
  }
}
let currentAction='',nearGame='',locationId=''
function scheduleGuide(id,s=''){
  const r=model.rooms[id]
  const point=id==='door'?model.route.entry:virtual.includes(s)?model.route.activity:
    s==='climb'?model.route.climb:r.target
  const title=id==='door'?'竞赛馆北门':(s?gameNames[s]:r.name)
  closePanel()
  if(visit.room===id&&s&&canPlay(s))return config(s)
  if(!visit.navigate({id,sport:s,point,title})){
    message('这里暂时找不到通路，请稍微挪动后再试')
    updateHome()
    return
  }
  updateHome()
}
function canPlay(s){
  if(!s||!visit.r)return false
  if(virtual.includes(s))return visit.atDesk
  if(!visit.r.sports.includes(s))return false
  if(visit.room==='gym')return s===visit.game
  return true
}
// Move the client-side player to a sport's own court. Only the gym's world
// changes; the campus walker keeps its own position and comes back to it.
function placeAt(id,s){
  const r=model.rooms[id]
  if(!r)return false
  const point=s==='climb'?model.route.climb:r.target
  visit.cancelRoute()
  const put=p=>{visit.position=[...p];visit.room=null}
  put(point)
  if(!visit.map.at(...visit.position))put(r.target)
  if(!visit.map.at(...visit.position))return false
  visit.setGame(id,s)
  visit.update(0)
  if(visit.room!==id){put(r.target);visit.update(0)}
  return visit.room===id
}
function routeOrPlay(s){
  if(canPlay(s))return config(s)
  const id=where(s)||homeOf(s)
  if(id&&placeAt(id,s)&&canPlay(s))return config(s)
  message('这处场地暂时无法开始这项练习')
}
function sportsEntry(s,here){
  const at=here.includes(s)
  const label=at?'当前场馆 · 可在此开始':virtual.includes(s)?'门厅 · 趣味挑战':'位于 '+model.rooms[homeOf(s)]?.name
  return `<button class="entry" data-action="play:${s}"><span class="pict">${icon(s,24)}</span>
    <span class="entry-name">${gameNames[s]}<small>${label}</small></span>${icon(at?'play':'arrow',19)}</button>`
}
function sportsSheet(){
  const room=visit.room,r=model.rooms[room]
  const here=r?playable.filter(s=>r.sports.includes(s)):[]
  const others=playable.filter(s=>!here.includes(s))
  const section=(title,list)=>list.length?`<div class="eyebrow subgroup">${title}　 /　${list.length} 项</div>
    <div class="entry-grid">${list.map(s=>sportsEntry(s,here)).join('')}</div>`:''
  const note=here.length?'':`<p class="fine">当前所在「${esc(r?.name||'场馆通道')}」没有可练的运动项目，请返回校园前往对应场地。</p>`
  sheet('全部运动',`${esc(r?.name||'场馆')}　 /　${playable.length} 项可练运动`,`
    ${note}
    ${section('当前场馆',here)}
    ${section('其他场地',others)}
    <p class="fine">选择其他场地会直接在练习中站到场边，不影响校园里的步行位置。</p>
    <div class="form-end">${btn('leave','返回校园','bike','secondary')}</div>`,true,'sports')
}
function arrived(goal){
  if(goal.sport&&!virtual.includes(goal.sport)&&goal.id===visit.room){
    visit.setGame(goal.id,goal.sport)
  }
  if(virtual.includes(goal.sport))nearGame=goal.sport
  if(goal.id==='door')visit.yaw=0
  else if(visit.r&&visit.room!=='lobby'){
    const [x,y]=visit.r.world
    visit.yaw=Math.atan2(visit.position[0]-x,y-visit.position[1])
  }
  visit.pitch=-.066
  updateHome()
  message(goal.id==='door'?'已到竞赛馆北门，继续向前走出馆':goal.sport?'已到达 · '+goal.title+'　按 E 开始':'已到达 · '+goal.title)
}
function refreshLocation(force=false){
  if(mode!=='visit'||!$('locName'))return
  const r=visit.r
  const id=visit.room
  const game=visit.game
  const atDesk=virtual.length&&visit.atDesk
  if(!atDesk)nearGame=''
  const token=[id,game,visit.layout,visit.area.name,visit.area.level,visit.atExit&&Math.cos(visit.yaw)>.22,visit.atDesk,nearGame,visit.mode].join('|')
  if(!force&&locationId===token)return
  locationId=token
  $('locName').textContent=visit.area.name
  $('locLevel').textContent=visit.area.level
  $('locNote').textContent=({
    table:'活动球台 · 模拟布场',main:layouts[visit.layout],pool:'50 m · 10 道',short:'25 m · 6 道',
    lobby:atDesk?'趣味挑战 · 虚拟活动':'前往竞赛馆 · 训练区 · 泳馆',
    skate:'室外滑板池',gym:game==='climb'?'攀岩区 · 模拟布场':'单车区 · 模拟布场',
    class:'模拟教学 · '+displayNames[visit.layout],cafe:'休息区',upper:'上层 · 两片场地',net:'下层 · 两片场地',
  })[id]||(r?'训练场地':visit.area.height?'楼梯 · 注意转角':visit.area.outdoor?'树伞广场 · 室外':'可步行通道')
  $('vnav').hidden=!r
  let label,ic='arrow'
  if(atDesk){
    currentAction=nearGame?'play:'+nearGame:'fun'
    label=nearGame?'开始'+gameNames[nearGame]:'趣味挑战'
  }else if(game){
    currentAction='play:'+game
    label='开始'+gameNames[game]
  }else if(visit.atExit&&!visit.target&&Math.cos(visit.yaw)>.22){
    currentAction='outside'
    label='返回校园'
    ic='bike'
  }else{
    currentAction='rooms'
    label='选目的地'
    ic='layers'
  }
  $('walkActions').innerHTML=`
    ${id==='main'||r?.variants?btn('layout','换布场','layers','control layout-button'):''}
    ${btn('games','全部运动','trophy')}
    ${visit.target&&!game&&!atDesk?'':btn(currentAction,label,ic,'control main-act')}`
}
function stepHud(){
  if(mode!=='visit')return
  refreshLocation()
  const target=visit.target
  if(!target||!$('routeArrow'))return
  $('routeArrow').style.transform=`rotate(${visit.bearing}rad)`
  const left=Math.ceil(visit.goalDistance)+' m'
  if($('routeLeft').textContent!==left)$('routeLeft').textContent=left
  const follow=$('follow')
  follow.classList.toggle('held',!!(visit.held||app.input.keys.has('Space')))
}
function updateHome(){
  const views=tourNames.map((v,i)=>btn('view:'+i,v,'','vtab',`aria-pressed="${visit.mode===i}"`)).join('')
  const target=visit.target
  // Keep pointer capture (and the keyboard direction) when crossing a door.
  const oldStick=$('joystick')
  const held=visit.held
  const touch=isTouch()
  $('visit').innerHTML=`
    <header class="strip">
      <div class="mast"><div class="seal">${icon('brand',30)}</div><div><strong>华南农业大学</strong><small>综合体育馆 <span>·</span> ${edition()}</small></div></div>
      <nav>${btn('ride','出馆','bike','control ride-button','aria-label="步行至竞赛馆北门出馆"')}${tool('sound',muted?'开启声音':'静音',muted?'mute':'sound')}${tool('full','切换全屏','full')}${tool('info','建模依据和使用说明','info')}</nav>
    </header>
    <div id="lower">
      <div class="place">
        <div class="meta"><span class="tag" id="locLevel"></span><span id="locNote"></span></div>
        <button class="place-name" data-action="rooms"><h1 id="locName"></h1>${icon('down',24)}</button>
      </div>
      <nav id="walkActions" class="actions"></nav>
    </div>
    <nav id="vnav" class="vnav">${views}${tool('reset','重置视角','reset')}</nav>
    <div id="help">${visit.mode===2?(touch?'拖动摇杆移动 · 滑动画面转向':'WASD 移动　拖动转向　Shift 加速　M 导览　E 互动'):(touch?'滑动画面环顾场馆':'拖动环顾　滚轮缩放　WASD 继续步行')}</div>
    ${visit.mode===2&&touch?'<div id="joystick"><div></div></div>':''}
    <nav class="room-nav">${btn('rooms','场馆导览','layers')}</nav>
    ${target?`<div class="route-hud">
      <div class="route-line"><i id="routeArrow">${icon('north',27)}</i>
      <div><small>步行前往</small><strong>${target.title}</strong></div><b id="routeLeft"></b>
      ${tool('cancelroute','取消引导','close')}</div>
      <button type="button" id="follow">${icon('walk')}${touch?'按住跟随':'按住空格跟随'}</button></div>`:''}`
  visit.held=!!(target&&held)
  const hold=$('follow')
  if(hold){
    hold.onpointerdown=e=>{e.preventDefault();hold.setPointerCapture(e.pointerId);visit.held=true}
    hold.onpointerup=hold.onpointercancel=hold.onlostpointercapture=()=>{visit.held=false}
    hold.oncontextmenu=()=>false
  }
  if(oldStick)visit.stick=[0,0]
  refreshLocation(true)
  stepHud()
  const joy=$('joystick')
  if(joy){
    const move=ev=>{
      const r=joy.getBoundingClientRect(),x=(ev.clientX-r.left-r.width/2)/36,y=(ev.clientY-r.top-r.height/2)/36
      const n=Math.max(1,Math.hypot(x,y))
      visit.stick=[x/n,y/n]
      joy.firstChild.style.transform=`translate(${x/n*31}px,${y/n*31}px)`
    }
    joy.onpointerdown=ev=>{joy.setPointerCapture(ev.pointerId);move(ev)}
    joy.onpointermove=ev=>{if(joy.hasPointerCapture(ev.pointerId))move(ev)}
    joy.onlostpointercapture=()=>{visit.stick=[0,0];joy.firstChild.style.transform='none'}
  }
}
// The sports client no longer walks the visitor around: home is the sports
// list, with the tour HUD kept out of the way.
function home(){
  mode='visit'
  closePanel()
  $('matchbar').hidden=true
  $('swim').hidden=true
  $('training').hidden=true
  $('visit').hidden=true
  visit.enter(false)
  loadStatus('')
  sportsSheet()
  root.activeElement?.blur?.()
}
function rooms(){
  const entries=roomKeys.map(id=>{
    const r=model.rooms[id]
    const current=id===visit.room
    return `<button class="entry" data-action="route:${id}" aria-pressed="${current}">
    <span class="pict">${icon(r.sports[0]||'brand',24)}</span>
    <span class="entry-name">${r.name}<small>${r.level}　${({MAIN:'主馆',EAST:'东馆',POOL:'西馆',PLAZA:'室外'})[r.wing]}${current?' · 所在位置':' · 步行前往'}</small></span>${icon('walk',19)}</button>`
  })
  sheet('场馆导览',`五山校区　 /　${roomKeys.length} 处空间`,`<div class="schematic">
    <div class="west">西馆<span>游泳</span></div><div class="plaza">树伞<br>广场</div>
    <div class="central">主馆<span>比赛 · 训练</span></div><div class="east">东馆<span>训练</span></div>
    <small>北 ↑</small></div><div class="entry-grid">${entries.join('')}
    <button class="entry" data-action="route:door"><span class="pict">${icon('bike',24)}</span>
      <span class="entry-name">竞赛馆北门<small>1F　北侧入口 · 返回校园</small></span>${icon('walk',19)}</button></div>
    <p class="fine">选好目的地后，沿金色箭头步行，或按住${isTouch()?'跟随按钮':'空格'}跟随。路线根据公开图纸估建，仅供游戏使用。</p>`,true)
}
function gameEntry(s){
  const ready=canPlay(s)
  const location=virtual.includes(s)?'门厅 · 趣味挑战':model.rooms[where(s)].name
  return `<button class="entry" data-action="play:${s}"><span class="pict">${icon(s,24)}</span>
    <span class="entry-name">${gameNames[s]}<small>${ready?'可在此开赛':'前往 '+location}</small></span>${icon(ready?'play':'walk',19)}</button>`
}
function games(){
  sportsSheet()
}
function controls(s,count=1,inHud=false){
  if(program[s])return `<p>${program[s].help}</p>`
  if(swimming(s))return '<p>倒计时结束后，交替按 J 和 K 或连续轻点空格。每次间隔约半秒，保持连击可提速。手机可点左右划水键。</p>'
  if(s==='sword'&&!inHud)return '<p>使用游戏原有指令，比赛画面下方会显示操作提示。</p>'
  const maps=count===2?['p1','p2']:['solo']
  return maps.map((m,i)=>{
    const L=KEY_LABELS[m]
    const actions=SPORTS[s].controls.filter(([_,k])=>L[k]).slice(0,5)
      .map(([name,k])=>`<span><kbd>${L[k]}</kbd> ${name}</span>`).join('')
    return `<div class="keys-side">${count===2?'<b>P'+(i+1)+'</b>':''}${actions}${inHud?'<span><kbd>Esc</kbd> 暂停</span>':''}</div>`
  }).join('')
}
function config(s){
  if(!canPlay(s)){
    if(placeAt(where(s)||homeOf(s),s)&&canPlay(s))return config(s)
    message('这处场地暂时无法开始这项练习')
    return
  }
  sport=s
  const meta=SPORTS[s]
  if(!prefs[s])prefs[s]=Object.fromEntries((meta?.options||[]).map(o=>[o.key,o.def]))
  const options=Object.fromEntries(Object.entries(prefs[s]))
  const dual=!!meta&&!meta.singlePlayerOnly&&!options.doubles&&!isTouch()
  if(!dual)local=1
  let settings=''
  if(meta){
    const select=(key,name,values,labels,value)=>`<label class="setting">${name}<select data-setting="${key}">
      ${values.map((v,i)=>`<option value="${i}" ${value===v?'selected':''}>${esc(labels[i])}</option>`).join('')}</select></label>`
    if(dual)settings+=select('local','参赛方式',[1,2],['单人对电脑','本地双人'],local)
    if(local===1)settings+=select('level','对手水平',[1,2,3,4,5],['入门','轻松','普通','进阶','高手'],opponent)
    for(const opt of meta.options||[])settings+=select(opt.key,opt.label,opt.values,opt.labels,options[opt.key])
  }
  const destination=virtual.includes(s)?'趣味挑战 · 虚拟场地':model.rooms[where(s)].name
  const best=records[s]?`<p class="fine">${records[s]}</p>`:''
  sheet(gameNames[s],destination+ '　 /　'+ actionLabel(s),`
    <div class="form-grid">${settings}</div>
    <div class="instructions">${controls(s,local)}${isTouch()&&meta?'<p>手机请横屏，使用画面两侧的摇杆和按键。</p>':''}</div>
    ${best}
    <div class="form-end">${btn('games','切换项目','','secondary')}${btn('start','开始比赛','play','main-act control')}</div>`)
}
function settingChange(ev){
  const slug=ev.target.dataset.setting
  if(!slug)return
  const idx=Number(ev.target.value)
  if(slug==='level')opponent=idx+1
  else if(slug==='local')local=idx+1
  else prefs[sport][slug]=SPORTS[sport].options.find(o=>o.key===slug).values[idx]
  config(sport)
  panel.querySelector('[data-setting="'+slug+'"]')?.focus()
}
function info(){
  sheet('建模依据与操作','华南农业大学　 /　综合体育馆',`
    <section class="copy"><h3>${visit.area.name}</h3><p>${visit.r?.note||'通道、门洞和楼梯结合公开图纸估建。请勿用游戏路线作现场导航。'}</p>
    <p>依据公开建筑图、剖面和照片估建。主馆按校方容量布置 7,570 席，排号、座距、装修和训练区设备均为推算。游戏用的计分、旗帜和场地颜色会随布场变化。</p>
    <h3>在馆内走动</h3>
    <p>拖动转向，滚轮缩放。WASD 或方向键步行，Shift 加速，Q / R 转身。M 选择步行目的地，沿金色箭头走或按住空格跟随。到了场馆按 E 参赛，Esc 暂停或取消导航。手机可用摇杆或按住跟随。</p>
    <h3>来源</h3><p>
    <a href="https://www.scau.edu.cn/2024/0704/c1300a379886/page.htm" target="_blank" rel="noopener">学校启用公告</a>　
    <a href="https://www.gooood.cn/en/south-china-agricultural-university-gym-by-scut.htm" target="_blank" rel="noopener">设计院图纸及实景</a>　
    <a href="https://www.archiposition.com/items/9628ce9147" target="_blank" rel="noopener">建筑设计说明</a></p>
    <p>校园采用 KevinYoung-Kw / scau-four-seasons。${about}地图数据 © OpenStreetMap contributors。离线可用，打开参考链接需要网络。</p>
    <p>按公开平面推定门洞和步行路线。体能室、活动球台及教学室采用游戏布场。<a href="https://gf.gzggzy.cn/gz1/M00/0C/A1/CsUnsV_PJw-AHmMEAA0zunMcmpU815.pdf#page=9" target="_blank" rel="noopener">早期设计任务书</a></p>
    <details><summary>项目及资源许可</summary>${$('notices').innerHTML}</details></section>`)
}
function setLayout(name){
  closePanel()
  if(!visit.setGame(visit.room,name))message('这里会放置器材，请挪到空处再换布场')
  updateHome()
}
function pickLayout(){
  if(visit.r.variants){
    sheet('切换布场',visit.r.name+'　 /　模拟教学',`<div class="stack">${visit.r.sports.map(id=>
      btn('set:'+id,displayNames[id],id,'entry',`aria-pressed="${id===visit.layout}"`)).join('')}</div>
      <p class="fine">${visit.r.note}</p>`)
    return
  }
  sheet('切换布场','竞赛馆　 /　活动看台',`<div class="stack">${Object.entries(layouts).map(([name,title])=>
    btn('set:'+name,title,name==='basketball'?'basketball':'volleyball','entry',`aria-pressed="${name===visit.layout}"`)).join('')}</div>
    <p class="fine">教学布场收起下层活动看台，并排设置四片排球场。开赛使用单片比赛场地。</p>`)
}
function pause(paused){
  if(!paused){closePanel();return}
  sheet('已暂停',gameNames[sport],`<div class="instructions">${controls(sport,local)}</div>
    <div class="form-end">${btn('leave','返回校园','bike','secondary')}${btn('exit','返回场馆','','secondary')}${btn('restart','重新开始','reset','secondary')}${btn('resume','继续','play','control main-act')}</div>`,'', 'pause')
}
function result(title,detail){
  records[sport]=detail
  sheet(title,gameNames[sport]+'　 /　完赛',`<div class="score-text">${esc(detail)}</div>
    <div class="form-end">${btn('leave','返回校园','bike','secondary')}${btn('exit','返回场馆','','secondary')}${btn('restart','再来一局','reset','control main-act')}</div>`,'','result')
}
function matchResult(s,session){
  const f=session.sim.scoreboard?.(s)
  const stats=session.sim.summary?.(s)?.headline || (f?`${f.left.main}　∶　${f.right.main}`:s.players?.map(p=>p.total??0).join('　∶　'))
  const title=s.winner==null||s.winner===-1?'平局':local===2?'P'+(s.winner+1)+' 获胜':s.winner===0?'比赛获胜':'比赛结束'
  result(title,stats||title)
}
const showSwim=()=>`<div id="chrono"><strong id="split"></strong><span id="chronos"></span><b id="rank"></b><div><i id="distance"></i></div></div>
  <div id="raceCall"></div><div class="swim-controls"><button data-stroke="KeyJ">左划 <kbd>J</kbd></button>
  <div id="freestyle">交替划水</div><button data-stroke="KeyK">右划 <kbd>K</kbd></button></div>`
function disposeGame(){
  release?.(app)
  app.session?.dispose()
  if((swimming(sport)||program[sport])&&app.engine.scene!==visit.world)disposeScene(app.engine.scene)
  app.session=null
  window.__session=null
  $('matchbar').hidden=true
  $('swim').hidden=true
  $('training').hidden=true
  app.engine.camera.up.set(0,1,0)
  clearInput()
}
function exitGame(){
  disposeGame()
  home()
}
async function start(){
  if(!canPlay(sport))return
  refreshLook()
  sound()
  if(mode==='match')disposeGame()
  mode='loading'
  closePanel()
  $('visit').hidden=true
  loadStatus('正在准备'+gameNames[sport])
  clearInput()
  try{
    const key=where(sport)
    visit.cancelRoute()
    visit.leave()
    const engine=app.engine
    engine.setSplit?.(1)
    engine.camera.rotation.order='XYZ'
    $('matchbar').innerHTML=tool('pause','暂停比赛','pause')
    $('matchbar').hidden=false
    if(swimming(sport)){
      const scene=new T.Scene()
      addInterior(model,key,scene,scene,engine)
      engine.setScene(scene)
      $('swim').innerHTML=showSwim()
      $('swim').hidden=false
      app.session=race({engine,scene,metres:sport==='swim50'?50:25,ui:$('swim'),audio:app.audio,showPause:pause,
        finish:({place,time})=>{
          const k='ws-fast-'+sport
          let best=time
          try{
            best=Math.min(Number(localStorage.getItem(k))||time,time)
            localStorage.setItem(k,best)
          }catch{}
          result('第 '+place+' 名',time.toFixed(2)+' 秒　个人最佳 '+best.toFixed(2)+' 秒')
        }})
    }else if(program[sport]){
      if(sport!=='billiards')await prepare?.()
      const scene=new T.Scene()
      addInterior(model,key,scene,scene,engine,sport)
      engine.setScene(scene)
      $('training').hidden=false
      app.session=activity({engine,scene,sport,room:key,ui:$('training'),audio:app.audio,showPause:pause,finish:result})
    }else{
      await match({app,sport,visit,model,local,opponent,options:prefs[sport],key,matchResult})
    }
    window.__session=app.session
    mode='match'
    loadStatus('')
    root.activeElement?.blur?.()
  }catch(error){
    console.error(error)
    disposeGame()
    home()
    message('比赛加载失败，请检查本地资源')
  }
}

// The campus page parks its own engine while the gym is open. Leaving is a
// hand-back, not a page change: the walker continues from where it opened us.
function leave(){
  if(!active)return
  if(mode==='match'||mode==='loading')disposeGame()
  closePanel()
  clearInput()
  visit.leave()
  app.engine.stop()
  mode='visit'
  active=false
  hooks.leave?.()
}
// start: {position:[x,y,z] in the gym's own coordinates, yaw, pitch, room}
// from the campus walker when the sports client opens.
function enter(start){
  active=true
  refreshLook()
  clearInput()
  const pose=start&&typeof start==='object'?start:null
  if(pose&&Array.isArray(pose.position)&&pose.position.length===3&&pose.position.every(Number.isFinite)){
    visit.position=[pose.position[0],pose.position[1],pose.position[2]]
    if(!visit.map.at(...visit.position))visit.position=[...model.route.entry]
    if(Number.isFinite(pose.yaw))visit.yaw=pose.yaw
    if(Number.isFinite(pose.pitch))visit.pitch=pose.pitch
  }
  visit.mode=2
  visit.cancelRoute()
  visit.room=null
  mode='visit'
  closePanel()
  $('matchbar').hidden=true
  $('swim').hidden=true
  $('training').hidden=true
  $('visit').hidden=true
  visit.enter(false)
  app.engine.start()
  app.engine.resize()
  loadStatus('')
  sportsSheet()
  root.activeElement?.blur?.()
}

function click(action){
  const [op,val]=action.split(':')
  if(mode==='loading')return
  switch(op){
    case 'close':back();break
    case 'games':games();break
    case 'rooms':rooms();break
    case 'route':scheduleGuide(val);break
    case 'fun':games(true);break
    case 'cancelroute':visit.cancelRoute();updateHome();break
    case 'info':info();break
    case 'layout':pickLayout();break
    case 'set':setLayout(val);break
    case 'view':visit.view(Number(val));updateHome();break
    case 'reset':visit.reset();updateHome();break
    case 'play':routeOrPlay(val);break
    case 'start':case 'restart':start();break
    case 'pause':case 'resume':app.session?.setPaused(!app.session.paused);break
    case 'exit':exitGame();break
    case 'leave':leave();break
    case 'ride':if(visit.atExit)leave();else scheduleGuide('door');break
    case 'outside':if(visit.atExit)leave();break
    case 'sound':muted=!muted;app.audio.setMuted(muted);updateHome();break
    case 'full':(document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen?.())?.catch(()=>message('当前窗口不支持全屏'));break
  }
}
window.addEventListener('keydown',e=>{
  if(!active||e.repeat||e.altKey||e.metaKey||e.ctrlKey)return
  if(panel.open){
    if(e.code==='Escape'){
      e.preventDefault()
      e.stopImmediatePropagation()
      back()
    }
    return
  }
  if(mode!=='visit')return
  if(e.code==='KeyM')rooms()
  if(e.code==='KeyE'){
    if(visit.target&&visit.target.sport&&canPlay(visit.target.sport))return config(visit.target.sport)
    // Leaving is done by walking out of the north door, not with a key.
    if(!visit.target||visit.game||(virtual.length&&visit.atDesk))click(currentAction)
  }
  if(e.code==='Escape'){if(visit.mode!==2)visit.view(2);else visit.cancelRoute();updateHome()}
},{capture:true})
window.addEventListener('blur',()=>{
  if(!active)return
  clearInput()
  if(mode==='match'&&!app.session?.paused&&!app.session?.ended&&app.session?.state.phase!=='over')app.session?.setPaused(true)
})

// Build the gym once, on first entry. Data arrives as gzip buffers from the
// campus loader; nothing is read from the page.
export async function boot(shadow,data,bridge){
  root=shadow
  hooks=bridge||{}
  // hooks.look() (optional) returns {season, minutes, sun} from the campus clock.
  setLook(()=>{const look=hooks.look; return typeof look==='function'?look():look})
  panel=$('sheet')
  panel.addEventListener('change',settingChange)
  panel.addEventListener('cancel',ev=>{ev.preventDefault();back()})
  panel.addEventListener('click',ev=>{
    if(ev.target!==panel)return
    const r=panel.getBoundingClientRect()
    if(ev.clientX<r.x||ev.clientX>r.right||ev.clientY<r.y||ev.clientY>r.bottom)back()
  })
  root.addEventListener('click',e=>{
    const b=e.target.closest('[data-action]')
    if(!b)return
    sound()
    click(b.dataset.action)
  })
  $('notices').innerHTML=data.notices||''
  model=JSON.parse(new TextDecoder().decode(await gunzip(data.indoor)))
  roomKeys=Object.keys(model.rooms)
  loadPlaza(await gunzip(data.shell))
  if(Object.keys(SPORTS).sort().join(',')!==order.filter(s=>!swimming(s)&&!program[s]).sort().join(','))throw Error('运动清单和原项目不一致')
  const indoor=populate&&((scene,parent)=>populate(scene,parent,model,visit,app,sport))
  app=createApp($('stage'),$('hud'),pause,controls,message,indoor,()=>active)
  const engine=app.engine
  visit=new Visit(model,engine,app.input,()=>active&&mode==='visit'&&!panel.open)
  visit.onWalk=updateHome
  visit.onLocation=()=>refreshLocation(true)
  visit.onStep=stepHud
  visit.onArrive=arrived
  visit.onExit=()=>leave()
  window.__wushan={app,visit,model,get mode(){return mode},get active(){return active}}
  mode='visit'
  loadStatus('')
  return {enter,leave}
}
