import {rideNotes} from './rideNotes'
import {parkAtStop,putAway,shiftLabel,shiftState,stampTicket,ticket} from './runLog'
import {nightTouch} from './touch'
import {resumeChapter} from './volumes'
import {driveGuide} from './driveGuide'
import {album} from './album'
import {watch} from './watch'
import {saga} from './saga'
import {byId} from './catalog'
import * as T from 'three'
import {series} from './series'
import {fitShuttle} from './fit'
import {wetNight} from './finish'
import {sound} from './audio'
import {display} from './interface'
import {services} from 'ws/systems/shuttleLines'
import {startService,dispatch} from 'ws/systems/shuttleService'
import {vehicleFoot,toVehicle} from 'ws/systems/riding'
import {vadd,look,plane,forward} from 'ws/kernel/math'
import {bus,driverStart,relief,bench} from './cabin'
import {feet} from 'ws/systems/community/bound'
import {duel,enemy} from './fight'
import {cabinEntries} from 'ws/systems/cabin'
import {footSpace} from 'ws/systems/transfer'
import {HZ} from 'ws/kernel/protocol'
const PI=Math.PI
const up=(p,y)=>vadd(p,[0,y,0]),clamp=x=>Math.min(1,Math.max(0,x)),mix=(a,b,t)=>a.map((x,i)=>x+(b[i]-x)*clamp(t))
export function initWorld(w){
 w.nightReserved=true
 w.run({type:'travel',id:'shuttle.taishan9'})
 const v=w.state.vehicles[bus]
 delete v.service;delete v.curb
 Object.assign(w.defs.get(bus).ride,{foot:[-.28,.352,-2.138],steeringPivot:[-.42,1.143,-2.134],grip:[-.233,1.143,-2.134]})
 w.run({type:'cycle',pace:'paused'});w.run({type:'time',hour:23.8})
 w.run({type:'weather',mode:'rain',seconds:.1});w.advance(15);driverStart(w)
}
export async function initNight(w,view,input,hud,data,models){
 const {man,hero,girl,ghost,pose,light,edge,umbrella,rings}=models
 const A=sound(),ui=display(view),weather=wetNight(view,[man,girl])
 const stops=services.get(bus).stops,spec=w.defs.get(bus).ride,opening=w.save()
 let v=w.state.vehicles[bus],a=w.actor,m=w.state.social.people[enemy]
 const foot=()=>vehicleFoot(w.physics.p(bus),spec,v.yaw,v.pitch,v.roll)
 const at=(x,y,z)=>vadd(foot(),toVehicle([x,y,z],v.yaw,v.pitch,v.roll))
 const addr=()=>at(-.42,1.55,-1.83),front=()=>at(-.24,0,-3.55)
 const focus=(eye,target,fov=49,roll=0)=>view.frameFrom({eye,target,fov,roll})
 const towards=p=>w.request({type:'look',yaw:look(a.p,p),pitch:-.14})
 const timed=new URLSearchParams(location.search).has('capture')
 document.addEventListener('visibilitychange',()=>{real=performance.now()})
 const pause=()=>{input.reset();input.mouse?.end?.();input.active=false}
 const pref=k=>localStorage.getItem('night04.'+k)==='1'
 let soft=pref('soft'),mute=pref('mute')
 function options(){ui.options(soft,mute);A.soft(soft);A.mute(mute);ui.el.classList.toggle('soft',soft)}
 let phase='',since=0,clock=0,stamp=0,held=false,started=false,option=0,refusals=0
 let wheel=0,index=0,clue=false,stolen=false
 let hits=0,hurt=0
 fitShuttle(view.bindings.get(bus).mesh)
 const rider=relief(w,view,man)
 const fight=duel(w,view,models,()=>phase,blocked=>{
   if(blocked){A.tap();return}
   hurt++;A.cue(98,.48,.65);if(!soft)ui.pulse()
   if(hurt>=4){w.request({type:'melee',op:'flop'});go('down')}
 },()=>A.cue(102,.3,.19))
 view.nightCast=(s,dt)=>{
   if(phase==='check'&&rider.boarding){rider.boardAt(clock-stamp);rider.draw(s,dt,clock)}
   else if(phase==='steal'||phase==='pull'||stolen&&phase==='theft')rider.draw(s,dt,clock)
   else fight.draw(s,dt)
 }
 view.nightReach=frame=>{if(phase==='pull')rider.grasp(frame,hero)}
 let scareAt=2.36,breath=false,apparition=0,real=performance.now()
 let evil=false,shiver=false,past=false,girlOn=false,lastKnock=-9
 let button=[],lost=''
 const route=driveGuide(w,view,ui,hud,stops),radio=rideNotes()
 const ping=()=>{if(!soft)A.cue(670,.11,.085,.3,445)}
 let entry=0,stopped=0,wrong=0,violation='',picks='',lastStop=0
 const missed='经管学院，伞上有两道白线。那一站我把林夏留在了雨里。'
 function go(name,lock=false){
  touch.reset()
  route.hide(name==='routeBook')
  phase=name;since=w.state.tick;stamp=clock;held=lock;button=[]
  view.frameFrom(null);ui.menu('','','','');ui.el.dataset.phase=name;options()
  if(held)pause();else input.active=true
 }
 function menu(name,style,id,title,body,list,action){
  go(name,true);button=list.map((_,i)=>()=>action(i));ui.menu(style,id,title,body,list);options()
 }
 const contact=album(ui)
 const controlRoom=watch({w,view,A,ui,models,menu,go,notify,focus,clock:()=>clock,restart})
 const nights=saga({w,view,A,ui,models,go,menu,focus,notify,phase:()=>phase,soft:()=>soft,clock:()=>clock,restart})
 const chapters=series({nextBook:()=>restart("parcel"),w,view,A,ui,models,go,menu,focus,notify,phase:()=>phase,soft:()=>soft,clock:()=>clock,home:library})
 function restart(chapter){
   const u=new URL(location.href)
   u.searchParams.set('chapter',chapter)
   // Start a fresh shift without decoding the campus or recompiling its
   // WebGL programs. Never retain old actor handles after World.load.
   A.stop();radio.reset();pause();controlRoom.clear();nights.clear();chapters.clear();view.frameFrom(null)
   const saved=chapter==='continueBus'?ticket():null
   if(!saved){
     try{w.load(opening)}catch(error){console.warn('Restarting campus',error);return location.replace(u.href)}
     bindDriver()
   }
   entry=stopped=wrong=hits=hurt=refusals=option=wheel=index=apparition=0
   clue=stolen=shiver=past=girlOn=evil=breath=false
   lastKnock=-9;violation='';picks='';lastStop=0;lost='';extraction=-1;started=false
   ui.el.style.setProperty('--veil','0')
   history.replaceState(null,'',u.href)
   if(saved){started=true;options();return restoreShift(saved)}
   ready()
 }
 function library(main=false,archive=false){
   if(chapters.active()){
     if(main)return restart('title')
     // Keep the current campus district behind the chapter list.
   }
   if(main)return title()
   if(archive){
     const names=['失车','换班','交班','多出来的乘客','末班车已收班']
     const ledger=names.map((name,i)=>'0'+(i+1)+'　'+(pref('end'+(i+1))?name:'未查明')).join('<br>')
     const logs=[['receipt','西园的饭票'],['memo','第六床的便签'],['bed','倒写的床牌'],['quiet','四声敲门'],['resolved','林夏的伞']].filter(([k])=>pref(k)).map(([,name])=>name)
     const violations=['同桌','未取餐','第三声','第三个签名','背影','多了一步','空床','替她应到','明晚见','接错的人'].filter(k=>pref('violation.'+k))
     return menu('archive','story','夜班档案　 /　交接记录','失物登记簿',ledger+'<br><br>巡查物证　'+(logs.join('、')||'尚未找到')+'<br>违规记录　'+(violations.join('、')||'暂无')+'<br>终章　'+([pref('ending.again')?'无人认领':'',pref('resolved')?'天亮以前':''].filter(Boolean).join('、')||'待归档'),['卷一目录','全系列物证柜'],i=>i?restart('vault'):library())
   }
   const last=localStorage.getItem('night04.passage')
   const resume=['supper','gatehouse','twelve','thirteen','dawn'].includes(last)
   menu('chapters','story','五 山 怪 谈　 /　卷 一','收车','从竞赛馆接过值班钥匙，沿小巴路线找林夏。巡查时按 R 重读规则，按 G 获取提示。',[
     '第一章　末班小巴','第二章　西园的一人份','第三章　华山熄灯以后','终章　　南门失物招领','档案室　结局与物证',...(resume?['继续上次巡查']:[]),'序章　两道白线','返回五卷目录'],i=>{
       if(!i)return !ticket()&&!chapters.active()&&plane(a.p,foot())<5?rules():restart('drive')
       if(i===4)return library(false,true)
       if(i===5&&resume)return chapters.start(last)
       if(i>4)return restart(i===(resume?6:5)?'story':'books')
       chapters.start(['','supper','gatehouse','dawn'][i])
   })
 }
 function title(){
  const last=resumeChapter()
  menu('title','cover','游 历 五 山　 /　夜 班 档 案　 04','五山怪谈','<span>今晚人齐　／　校园规则怪谈</span><br>林夏失踪的第七天，寝室长发来一条消息。<br>「你妹没回家吗？她刚才还在我上铺。」',['从序章开始','五卷目录','从卷二开始　帮我带一下','物证柜与结局',...(last?['继续　'+last.title]:[])],i=>i===0?prologue():i===1?nights.book.list():i===2?restart('parcel'):i===3?nights.book.archive():restart(last.id))
 }
 function prologue(){
  menu('story','story','华山十三栋　 /　熄灯前','两道白线','妹妹失踪七天。她们每天熄灯前拍一张查寝照，报的都是六个。<br><br>今晚我去竞赛馆替人值晚班。五号分机的线明明已经拔了，却响起来。<br><br>「哥，看伞边。别看我。我现在不好认。」',['看寝室长发来的七张合照','直接值班','从站台开始','五卷目录'],i=>i===0?photos():i===1?controlRoom.start():i===2?inspect(0):restart('books'))
 }
 function photos(n=0,zoom=false){
   const memo=['窗外的十二栋还开着灯。她们挤成一排，林夏怕下梯子，只把手从帘子里伸出来。','十二栋熄了灯，站前排的女生戴上了眼镜。','星期三。她们在分面膜，连拍照的室友都换了睡衣。','六个人，五张脸。寝室长说，我妹的脚后跟还没好，不爱下来。','这晚下过一场雨。我看了半天窗上的水痕，才发现有个地方一直没动。','上铺的栏杆，右边那一格。她露在外头的指甲上面沾着个什么。','寝室长发了段语音。我问谁最后见过她，一个熟悉的声音抢着说「我啊，就刚才」。\n很快，消息撤回了。']
   const lead=zoom?'那是一只小飞虫。<br>我划回第一天。它还站在我妹的指甲上，一直没挪过地方。':memo[n].replace('\n','<br>')
   menu('album','story','查寝群　 /　0'+(n+1)+'　─　07',zoom?'那只手没动过':'今晚人齐',lead,[n===6?'听完撤回的语音':'后一晚',zoom?'看全图':'放大床栏','前一晚','去值夜班'],i=>{
     if(i===0&&n===6||i===3){localStorage.setItem('night04.album',zoom?'detail':'seen');return watchIntro()}
     if(i===1){if(!zoom)localStorage.setItem('night04.finger','1');return photos(n,!zoom)}
     photos((n+(i===2?6:1))%7,zoom)
   })
   contact.render(n,zoom)
 }
 function watchIntro(){
   menu('story','story','竞赛馆北门　 /　值班台','刚才是谁？','那句「我啊」，听着跟林夏一样。<br>我摊开上周的调度单。二十三时五十六分，人齐，收车。垫在底下的一联，透出很小一个「没」。<br><br>调度员说，跑一趟她失踪那晚的路线，或许能接到她。钥匙锁在监控柜里。<br><br>每轮找出一处变化，按上报顺序输入三个柜号。',['接通监控','重新翻相册','去站台'],i=>i===0?controlRoom.start():i===1?photos():restart('inspect'))
 }
 function inspect(i){
  localStorage.setItem('night04.route','inspect')
  index=i
  menu('inspect','inspect','泰山九栋　 /　CAM 0'+(i+1)+'　　● LIVE','哪一把是她的伞？','那把伞破过两次，我在伞边缝了两道白色反光带。<br>切换机位数一数，选一张带上车作对照。',['切换机位','留下这张照片'],k=>{
    if(k===0){A.tap();inspect(1-i)}
    else{clue=i===1;A.cue();rules()}
  })
 }
 const driverRules='一　以站牌为准。广播报错站名，别开门。<br>二　桥上听见敲栏杆，保持车速，别回头。<br>三　林夏的伞有两道白线。她叫我「哥」，从不连叫两声。'
 const shift='妹妹林夏失踪七天了。今晚我替最后见过她的司机跑一班紫荆 04。交接簿上早就填好了我的名字。'
 function rules(){
   const saved=ticket()
   menu('rules','story','行车交接簿　 /　04 号','司机须知',shift+'<br><br>'+driverRules+
     '<br><span>教四 → 经管学院 → 教六 → 西南门　·　R 复查</span>'+
     (saved?'<b class="intent">已有靠站记录。重新发车会覆盖这班车的进度。</b>':''),
     saved?['继续　'+shiftLabel(stops,saved),'重新发车，使用新照片']:['收起交接簿，去开车'],
     i=>saved&&!i?restoreShift(saved):station())
 }
 function routeBook(){
   const was=phase,origin=since,age=stamp
   const line=route.lines[entry],atStop=was==='stop',p=foot()
   const nav=line.locate(p,v.yaw,v.speed)
   const turn=nav.next?(nav.until<7?'现在':Math.ceil(nav.until)+' 米后')+nav.direction:'沿车道靠站'
   const next=atStop?'已靠站。对照交接簿，再决定是否开门。':shiver?'过桥期间别停车。车厢里的话不能当作调度指令。':
     nav.offRoute?'沿原路找回青线。有黄虚线时可参考它回到车道。':nav.wrongWay?'车头朝反了。找开阔处调头。':nav.approach?'进站区后按住空格，停稳才能开门。':turn+'，距离下一站约 '+Math.ceil(nav.remain)+' 米。'
   const log=clue?'随车照片　伞边有两道白线。':'记得补伞时，我用了一长一短两截反光带。'
   const title=stops[entry].name+' → '+stops[entry+1].name
   const saved=lastStop&&ticket()
   const choices=[atStop?'回到站台':'继续驾驶','查看行车记录']
   if(saved)choices.push('回到标题，保留'+stops[saved.stop].name+'进度')
   function open(notes=false){
     choices[1]=notes?'查看线路图':'查看行车记录'
     menu('routeBook','story','04 号　 /　暂停行车　　'+(entry+1)+' / 4',notes?'行车记录':title,
       notes?radio.log(stops,entry,picks,atStop):
       '<b class="intent">'+next+'</b><span class="atlas"></span><span class="legend">上北　·　白色车头　·　青色去路　·　黄点车站</span>'+
       driverRules+'<br><br>'+log+'<br>'+(girlOn?'她已坐在最后一排。':'我要在末班车上找到妹妹。'),
       choices,i=>{
         if(i===1)return open(!notes)
         if(i===2)return restart('title')
         if(atStop)stopStory(true)
         else {go(was);since=origin;stamp=age}
       })
     if(!notes)route.overview(ui.el.querySelector('.atlas'),entry,p,v)
   }
   open()
 }
 function station(){
  putAway();lastStop=0;picks='';radio.reset()
  localStorage.setItem('night04.route','drive')
  go('start');view.first=false;A.tap(-1);w.request({type:'ride',id:bus})
 }
 function restoreShift(receipt=ticket()){
   if(!receipt)return dispatchSheet()
   const state=shiftState(receipt)
   try{
     w.load(parkAtStop(opening,stops,spec,receipt))
     // With the brake held let the native suspension find all four contacts.
     w.run({type:'move',forward:0,right:0,brake:true})
     w.advance(24);w.run({type:'move',forward:0,right:0,brake:false})
     if(w.actor.riding!==bus)throw Error('seat')
   }catch(error){
     console.warn('Could not park the shuttle at this stop',error)
     w.load(opening);bindDriver()
     return dispatchSheet('这班车的站台记录无法恢复。可以从泰山九栋重新发车。')
   }
   bindDriver()
   entry=state.entry;clue=state.clue;girlOn=state.girlOn;wrong=state.wrong
   past=state.past;picks=receipt.picks;lastStop=receipt.stop
   if(wrong)violation=missed
   localStorage.setItem('night04.route','drive')
   view.first=false
   if(state.pending)return stopStory(true)
   menu('depart','story','紫荆 04　 /　靠站记录',shiftLabel(stops,receipt),
     '刚才停在'+stops[lastStop].name+'。'+(picks.at(-1)==='1'?'车门合上，她坐到了最后一排。':'车门没开。')+
     '<b class="intent">'+(entry===1?'前面是桥。听见敲击声别停，也别回头。':'沿青色箭头开到'+stops[entry+1].name+'，进站后刹停。')+'</b>'+driverRules,
     ['继续驾驶','回到标题'],i=>i?restart('title'):go('drive'))
 }
 function bindDriver(){
   v=w.state.vehicles[bus];a=w.actor;m=w.state.social.people[enemy]
   w.nightReserved=true;rider.seat();fight.reset();view.remember()
 }
 function dispatchSheet(message=''){
   const saved=message?null:ticket()
   menu('restart','story','泰山九栋　 /　23 · 47','找回林夏',shift+'<br><br>'+driverRules+
     '<br><span>手动驾驶　·　沿青线靠站　·　R 查看线路簿</span>'+
     (message?'<b class="intent">'+message+'</b>':saved?'<b class="intent">已存靠站记录。重新发车会覆盖本班记录。</b>':''),
     saved?['继续　'+shiftLabel(stops,saved),'从泰山九栋重新发车']:['转动钥匙'],i=>saved&&!i?restoreShift():station())
 }
 function warning(){
  A.tap(-.25);A.cue(119,.58,.45)
  menu('warning','speak','23 · 48　 /　泰山九栋','「师傅，爆胎了！」',refusals?['「不信？那你下来，自己摸一下。」','「一直开，等着翻车啊？」','「你妹妹也坐过这车，对吧？」'][Math.min(2,refusals-1)]:'「后轮都瘪了。快下来看看，我给你扶着。」',['下车检修','下车跟他动手',refusals>=2?'按住喇叭，等他让路':'不理他，继续开'],i=>{
   option=i
   if(i===2){
     refusals++;go('block');A.tap()
     if(refusals>=3){A.cue(264,.76,.155,0,258);A.cue(317,.83,.101,0,309)}
     return
   }
   go('exit');view.first=false;input.reset();w.request({type:'dismount'})
  })
 }
 function nearEntry(){
   const entries=cabinEntries(foot(),spec,v),left=entries.find((_,i)=>spec.cabin.entry[i][0]<0)
   return left&&footSpace(w.physics,left,.395)?left:entries.find(q=>footSpace(w.physics,q,.395))??entries[0]
 }
 function opponentMark(){
   const wanted=at(wheel*1.53,0,-3.31)
   return footSpace(w.physics,wanted,.39)??up(wanted,a.p[1]-wanted[1])
 }
 function startFight(pulled=false){
   const p=pulled?rider.plan.via:opponentMark()
   fight.start(p,pulled?v.yaw+rider.plan.side*PI/2:undefined)
   towards(p);view.first=false;go('fight')
   A.tap(-1)
 }
 function escape(reason){
  lost=reason;stolen=true;go('theft')
  w.nightReserved=false;startService(w,bus,w.emit('shuttle.driver',bus,bus+'.driver',{seat:'00'}).id)
  if(v.service){Object.assign(v.service,{initial:false,phase:'driving',brake:false,departAt:w.state.tick,throttle:1});delete v.service.guestAt;delete v.service.door;delete v.service.doorYaw}
  A.cue(217,1.4,.3,-1);A.tap()
 }
 function result(no,title,description){
   if(lastStop)putAway()
   A.stop();A.cue(136,3,.24)
   localStorage.setItem('night04.end'+no,'1')
   localStorage.setItem('night04.route','supper')
   const num=[1,2,3,4,5].filter(n=>pref('end'+n)).length
   const afterword=[null,'后轮没坏。看见他坐进驾驶位后，有五秒可以按 E 拉人。','别贴身乱打。拉开一步，正对他，等他扑空再出拳。','交接簿又多了一行司机。林夏求我别把她留在车上。',violation,'我把湿伞撑开。伞骨里掉出半张饭票。'][no]
   description+='<br><b class="intent">'+afterword+'</b>隔天，林夏那张停用的饭卡在西园刷了一次。扣了一人份。'
   menu('end','story','夜班档案　 /　结局 0'+no+'　　已找到 '+num+' / 5',title,description,['继续　西园的一人份','从发车前重来','回到序章'],i=>restart(['supper','drive','story'][i]))
 }
 function wheelPoint(){return at(wheel*1.26,.18,1.66)}
 function key(k){
  if(k==='h'||k==='n'){
    if(k==='h')soft=!soft;else mute=!mute
    localStorage.setItem('night04.'+(k==='h'?'soft':'mute'),(k==='h'?soft:mute)?'1':'0')
    options();return true
  }
  if(k==='g'&&nights.active()&&nights.help())return true
  if((k==='g'||k==='r')&&chapters.active()&&chapters.help(k))return true
  if(phase==='watchRules'&&k==='g'&&controlRoom.help())return true
  if(k==='r'&&(phase==='stop'||(phase==='drive'||phase==='start')&&a.riding===bus&&!a.transition)){routeBook();return true}
  if(k==='t'&&(phase==='start'||phase==='return'||phase==='drive'||phase==='walk')&&!a.riding&&!a.transition){
    towards(phase==='walk'?wheelPoint():nearEntry());return true
  }
  if(button.length){
   if((nights.reading||chapters.reading||phase==='watchRules'||phase==='routeBook')&&(k==='r'||k==='escape')){button[0]();return true}
   const i=Number(k)-1
   if(button[i]){A.init();A.cue(326,.13,.11);button[i]()}
   return true
  }
  if(phase==='watch'){controlRoom.key(k);return true}
  if(nights.active())return nights.key(k)||held
  if(phase==='patrol'){
    if(k==='t'){chapters.aim();return true}
    return chapters.key(k)
  }
  if(phase==='start'&&['w','arrowup','s','arrowdown'].includes(k)&&(a.riding||a.transition)){
     if(a.riding===bus&&!a.transition)warning();return true
  }
  if(phase==='steal'&&['e','f',' '].includes(k)){
    if(clock-stamp>=5){escape('car');return true}
    if(rider.prepare()){go('pull');pause();A.tap(-1)}
    return true
  }
  if(phase==='fight'&&['j','k'].includes(k)){w.request({type:'melee',op:k==='j'?'punch':'kick'});return true}
  if(phase==='drive'&&k==='q'&&shiver&&!past){backward();return true}
  if(k==='f'||k==='e'){
    if(['start','return','drive'].includes(phase)&&!a.riding&&!a.transition){
      const door=nearEntry()
      if(plane(door,a.p)<2.3)w.request({type:'ride',id:bus})
      else towards(door)
      return true
    }
    if(phase!=='drive'||shiver)return true
  }
  return held||phase==='block'&&['w','s','arrowup','arrowdown'].includes(k)
 }
 window.addEventListener('keydown',e=>{
   if(!started||e.altKey||e.ctrlKey||e.metaKey||hud.paused)return
   let k=e.key.toLowerCase()
   if((e.repeat&&(held||nights.active()&&['1','2','3','4',' ','f'].includes(k)||['h','n','q','j','k','e','r','t','g'].includes(k)))||key(k)){e.stopImmediatePropagation();e.preventDefault()}
 },true)
 ui.el.addEventListener('click',e=>{if(!touch.allowClick(e))return;let b=(e.target as HTMLElement).closest('button');if(b)key(b.dataset.key)})
 for(let type of ['mousedown','pointerdown','touchstart'])ui.el.addEventListener(type,e=>e.stopPropagation())

 const touch=nightTouch(input,hud,ui,()=>({
   phase,choosing:phase==='caseMenu'&&chapters.choosing,riding:a.riding===bus,transition:!!a.transition,shiver:shiver&&!past,
   site:ui.el.dataset.site||'',prompt:ui.prompt,
   watch:phase==='watch'?controlRoom.state:null,patrol:phase==='patrol'?chapters.state:null
 }),id=>{
   if(!started||hud.paused)return
   A.init()
   if(id==='c')input.onAction('camera')
   else if(!key(id)&&id==='f')input.onAction('use')
 })
 const current=()=>w.state.tick
 const tickAge=()=>(current()-since)/HZ
 let extraction=-1
 function before(){
   touch.before()
   if(phase==='fight'){w.nightFinisher=hits>=2;fight.step()}
 }
 function control(){
   if(phase!=='pull')return
   const mark=rider.mark(),d=plane(mark,a.p)
   const move=(forward,sprint=false)=>w.request({type:'move',forward,right:0,sprint,brake:false,orient:'view'})
   if(extraction<0){
     if(d>.13&&tickAge()<2.4){
       towards(mark);move(clamp(d*1.9),d>1.35);return
     }
     move(0);towards(rider.plan.via)
     extraction=current()
   }
   const q=rider.advance(current()-extraction)
   if(q>.68&&q<1){
     const remaining=.947-plane(a.p,rider.plan.via)
     move(-Math.min(.34,Math.max(0,remaining*4)))
   }
   if(q===1){move(0);startFight(true)}
 }
 function judge(events){
   if(phase!=='fight')return
   for(const e of events)if(e.type==='melee.hit'&&e.target===enemy){
     hits++;A.cue(132,.35,.45)
     if(e.data?.response==='fall'||hits>=3){go('won');break}
   }
 }
 const passages=[
  ['广播「教六，到了。」','窗上的水流下来，露出站牌上一个「四」字。伞下的人朝我招手。',0],
  ['经管学院的站牌下','「哥，我的卡没钱了。」她把伞往上抬了一点。两道白线晃了我的眼。',1],
  ['哥哥，我要回家。','她和车并排走了半站。我的车停下，她还在走。她又喊了声「哥哥」，一点没喘。',0],
  ['终点站，西南门。','「哥，别把我留在车里。」声音从最后一排传来。',2]
 ]
 function stopStory(quiet=false){
   if(!quiet&&stampTicket(entry+1,picks,clue))lastStop=entry+1
   const [title,body,answer]=passages[entry]
   if(!quiet)A.cue(620,.4,.16,.6,510)
   menu('stop','speak','站牌　 /　0'+(entry+1)+'　'+stops[entry+1].name,title,body+(clue&&entry<3?'<br>交接照片　·　两道反光带':'')+'<br><span>R　翻看交接簿'+(lastStop===entry+1?'　·　已记下本站':'')+'</span>',entry===3?['把车交给下一个司机','熄火，叫林夏的名字']:['拒载，驶离车站','请她上车'],i=>{
     if(entry===3){
      if(i===0)return result(3,'交班','你把钥匙交给下一个人。他转过身去，脖子上有一圈熟悉的纹身。<br><br>手机亮了。林夏　「明晚换你来拦车。」')
      if(!girlOn||wrong)return haunt('wrong')
      return result(5,'末班车已收班','你拿走钥匙。有人把那把伞塞进你手里。雨停了。<br><br>「哥，两道白线是你补的。第三道，是我在车上等你的时候补的。」<br>车上只剩一把湿漉漉的伞。')
     }
     if(i!==answer){
        wrong++
        violation=['教四站，广播报的是教六。我听信了广播，开了门。',missed,'教六站，她连叫了两声「哥」。我把模仿她的人放上车了。'][entry]
      }
     else if(i===1)girlOn=true
     entry++;stopped=0
     if(i!==answer&&i===1)haunt('wrong')
     else{
       picks+=String(i)
       if(stampTicket(entry,picks,clue))lastStop=entry
       go('drive');if(i!==answer)A.tap(-1)
     }
   })
 }
 function haunt(reason){
   lost=reason;breath=false;evil=false;scareAt=2.06+Math.random()*.93
   go('haunt',true);A.cue(54,.96,.28,-.74)
 }
 function backward(){
   violation=stopped>HZ*3.2?'桥上停车太久，敲击声追上来了。听见敲击时保持行驶。':'我在桥上回了头。声音就在身后，可交接簿说过，眼睛别离开路。'
   past=true;shiver=false;wrong++;haunt('wrong')
 }
 function after(events){
   const t=tickAge()
   if(phase==='block'&&t>1.8){
     if(refusals>=3){view.first=false;go('drive')}
     else warning()
   }
   if(phase==='exit'&&!a.transition&&!a.riding){
     wheel=plane(a.p,at(1.35,0,-2))<plane(a.p,at(-1.35,0,-2))?1:-1
     if(option===1)startFight()
     else{go('walk');towards(wheelPoint())}
   }
   if(phase==='walk'&&plane(wheelPoint(),a.p)<1&&Math.abs(wheelPoint()[1]-a.p[1])<1.3){
    rider.prepare(true);go('check',true);A.tap(-1)
   }
   if(phase==='fight')judge(events)
   if(phase==='won'&&tickAge()>1.27){
     fight.clear()
     go('return');towards(nearEntry());A.cue(300,.5,.2)
   }
   if(phase==='down'&&t>2.1)escape('fight')
   if(phase==='theft'&&tickAge()>4.4)haunt(lost)
   if(phase==='return'&&a.riding===bus&&!a.transition){go('drive');view.first=false}
   if(phase==='drive'&&a.riding===bus&&!a.transition){
    const p=foot(),d=plane(p,stops[entry+1].at)
    if(!past&&entry===1&&p[0]<582&&p[0]>310&&Math.abs(p[2]-481)<12){
     shiver=true
     if(t-lastKnock>2.25){lastKnock=t;A.tap(1)}
     if(Math.abs(v.speed)<.65)stopped++;else stopped=0
     if(stopped>HZ*3.2)backward()
    }else if(shiver){past=true;shiver=false;A.tap(-1)}
    if(d<17&&Math.abs(p[1]-stops[entry+1].at[1])<3.2&&Math.abs(v.speed)<.34&&phase==='drive')stopStory()
   }
 }
 function notify(top,plain,tip='',point=null,cap=''){
   ui.goal(top,plain);ui.tip(tip)
   const gap=point?plane(a.p,point):0
   ui.mark(point,point?cap+'　'+(gap<10?gap.toFixed(1):Math.round(gap))+' m':'')
 }
 function ready(){
   if(started)return
   started=true;options()
   let s=new URLSearchParams(location.search).get('chapter')
   if(byId(s))nights.start(byId(s))
   else if(s==='books')nights.book.list()
   else if(/^vol[2-5]$/.test(s))nights.book.index(+s.at(-1))
   else if(s==='vault')nights.book.archive()
   else if(s==='ledger')library(false,true)
   else if(/^vault[2-5]$/.test(s))nights.book.evidence(+s.at(-1))
   else if(s==='drive')dispatchSheet()
   else if(s==='continueBus')restoreShift()
   else if(s==='story')prologue()
   else if(s==='watch')controlRoom.start()
   else if(s==='album')photos()
   else if(s==='missing')nights.book.missing()
   else if(s==='inspect')inspect(0)
   else if(s==='chapters')library()
   else if(['supper','gatehouse','twelve','thirteen','dawn'].includes(s))chapters.start(s)
   else title()
 }
 function renderScare(dt,t){
   const miss=lost==='wrong',base=miss?at(.36,0,-1.2):a.p
   const eyes=miss?addr():up(base,1.61)
   const angle=miss?v.yaw-2.12:v.yaw+.43
   if(!breath&&t>=scareAt-1.18){A.hiss(miss?-1:1);breath=true}
   const glide=soft?0:clamp((t-scareAt+.21)/.21)**3
   const gap=(soft?3.7:4.9)-glide*4.46+.1*(1-glide)*Math.sin(t*2.3)
   const point=up(vadd(eyes,forward(angle),gap),-1.795-.08*glide)
   focus(eyes,up(point,1.712+.135*glide),52-glide*6,glide*.17)
   pose(ghost,point,angle+PI,clock,dt,{pitch:-.21+glide*.38})
   ghost.root.rotation.z=.021+.011*glide
   ghost.root.updateMatrixWorld(true)
   const skull=ghost.rig.head.getWorldPosition(new T.Vector3())
   const axis=vadd(eyes,forward(angle),gap)
   ghost.root.position.add(new T.Vector3(...axis).sub(skull))
   models.reveal.value=soft?.06:.11+glide*1.23
   light.color.setHex(0xa4d6d5);light.position.fromArray(up(vadd(point,forward(angle),-.5),1.28));light.intensity=.93+glide*.65
   edge.position.fromArray(up(vadd(point,forward(angle),.68),2.2));edge.intensity=5
   ui.el.style.setProperty('--veil',String(soft?.12:Math.max(clamp(1-t*2.6)*.9,clamp((t-scareAt-.49)*16))))
   if(t>scareAt&&!evil){evil=true;A.sting();A.cue(150,1,.45)}
   if(t>scareAt+1.44){
    ui.el.style.setProperty('--veil','0')
    if(miss)result(4,'多出来的乘客','读卡器报了两次你的名字。你在最后一排看见了自己。<br><br>当晚记录　·　上车 1 人　下车 0 人　司机缺勤。')
    else if(lost==='fight')result(2,'换班','你醒来时，04 号已经回到原点。方向盘上挂着一张黑白证件照。<br><br>那是你明天的工牌。')
    else result(1,'失车','「哥，开门。」身后的声音又近了一点。<br><br>你终于明白，为什么末班车的交接簿上，司机一栏每晚都换一个人。')
   }
 }

 function frame(dt=.016){
  const now=performance.now(),delta=(now-real)/1000;real=now
  if(!started||hud.paused||document.hidden)return
  clock+=timed?Math.min(dt||.016,.15):Math.min(delta,.4)
  if(phase==='routeBook')return
  if(phase==='drive'&&(!a.riding||a.transition))route.hide()
  let t=held?clock-stamp:tickAge()
  const pos=a.p,eye=addr()
  models.hideDouble()
  models.xu.root.visible=man.root.visible=ghost.root.visible=girl.root.visible=false
  models.reveal.value=0;light.intensity=edge.intensity=0;light.color.setHex(0xffcb94)
  const grey=phase==='rift'||phase==='haunt'||phase==='theft'||phase==='breach'
  A.tick(dt,grey||shiver);ui.el.classList.toggle('fear',grey||shiver)
  if(phase==='watch'){controlRoom.frame();return}
  if(nights.active()){nights.frame(dt);return}
  if(chapters.active()){chapters.frame(dt);return}
  const illum=(p,intensity=1.65)=>{light.position.fromArray(p);light.intensity=intensity}
  const rim=(p,z=4)=>{edge.position.fromArray(p);edge.intensity=z}
  const figure=(p,yaw,n=2)=>{
   pose(girl,p,yaw,clock,dt)
   umbrella.visible=true;rings.forEach((e,i)=>e.visible=i<n)
   illum(up(vadd(p,forward(yaw),.98),1.38),1.44)
   rim(up(vadd(p,forward(yaw),-.75),2.9),4)
  }
  if(['title','story','rules','restart','end','chapters','archive','folio','finale'].includes(phase)){
    let cam=at(-4.65+Math.cos(clock*.17)*.26,1.12+.03*Math.sin(clock*.43),-8.58)
    focus(cam,at(1.36,1.12,-.96),47,-.015)
    const dest=at(-3.22,.04,-3.43)
    if(phase!=='end')figure(dest,look(dest,cam)-.28)
    else pose(ghost,dest,look(dest,cam),clock,dt)
    illum(at(-3.54,1.43,-4.63),1.73);rim(at(-2.28,3.28,-2.56),6)
  }else if(phase==='depart'){
    // Show the actual driving view behind the receipt. Revisiting a stop
    // need not stream an unrelated exterior camera, then stream the road.
    if(girlOn){bench(view,girl,dt,clock,3);umbrella.visible=false}
  }else if(phase==='inspect'){
    const dest=at(2.04,.12,-6.17+index*.54),cam=at(-.89,2.24,-7.74)
    figure(dest,look(dest,cam)+.45,index+1)
    focus(cam,up(at(2,.1,-5.47+index*.54),1.47),36)
  }else if(phase==='start'||phase==='return'||phase==='drive'&&(!a.riding||a.transition)){
    if(a.transition)notify('紫荆　04',a.riding?'正在下车':'正在登车')
    else if(!a.riding){
      const door=nearEntry(),side=plane(door,at(-1.28,0,-1.9))<2?'左':'右'
      notify(phase==='drive'?'下一站　/　'+stops[entry+1].name:'泰山九栋　 /　行车交接','走到'+side+'前门，按 F 坐进驾驶位',
        phase==='return'?'他手里攥着林夏的校园卡。　·　T 转向驾驶位':'WASD 移动　·　T 转向驾驶位',up(door,.78),'驾驶位')
    }
    else notify('23 · 48　 /　泰山九栋','开往教四　·　按 W 起步','A / D 转向　·　空格刹车　·　C 切视角　·　R 线路簿')
  }else if(['warning','block','exit','walk'].includes(phase)){
    const passing=phase==='block'&&refusals>=3
    const crossing=phase==='exit'&&option===1||passing
    const q=crossing?clamp((t-.17)/1.24):0,step=q*q*(3-2*q)
    const p=at(-.25-(passing?2.32:1.28)*step+.08*(1-step)*Math.sin(clock*1.4),0,-3.52+(phase==='block'?.24:.21*step))
    const facing=crossing?look(p,mix(at(-2.6,0,-3.42),at(-1.21,0,-2.21),step)):look(p,eye)
    pose(man,p,facing,clock,dt,{pitch:-.112,guard:step*.6,speed:6*q*(1-q)})
    illum(at(-.57,1.78,-2.8),1.08);rim(at(-1.23,2.2,-4.42))
    if(phase==='warning'||phase==='block'){
      focus(at(-.54,1.33,-1.97),at(.022,1.42,-3.5),47+.32*Math.sin(clock*1.7))
      if(phase==='block')notify('紫荆　04',passing?'他退到路边，手里攥着一张卡。':'他又贴上来了',passing?'「那你记住，别在桥上等我。」':'「喂！我跟你说话呢！」')
    }
    if(phase==='exit')notify('泰山九栋','正在下车')
    if(phase==='walk')notify('检修　 /　后轮','沿车身走到后轮检查轮胎','WASD 移动　·　T 转向后轮　·　走近自动检查',wheelPoint(),'后轮')
  }else if(phase==='check'){
    if(t<1.47||!rider.boarding){
      focus(at(2.19*wheel,.76,1.21),at(.68*wheel,.32,1.67),43)
      illum(at(1.68*wheel,.65,1.35),.97)
      notify('轮胎检查','胎压正常','没有破口。刚才那声漏气，是从哪儿传来的？')
    }else{
      const side=rider.plan.side
      focus(at(side*3.79,1.251,.011),at(side*1.14,1.02,-1.95),51)
      illum(at(side*1.94,1.762,-1.41),1.88)
      notify('前门　／　扶杆响了','他往驾驶位里钻。','等倒计时亮起，五秒内按 E 拉人。')
    }
    if(t>(rider.boarding?3.19:1.64)){rider.seat();A.tap(-wheel);A.cue(94,.8,.4);go('steal',true)}
  }else if(phase==='steal'){
    focus(at(-2.92,1.24,-2.55),at(spec.seat[0],1.23,spec.seat[2]),48)
    illum(at(-1.56,1.88,-1.11),1.75)
    notify('驾驶位有人　 /　'+Math.max(0,5-t).toFixed(1)+' 秒','按 E 把他拽下来','<u style="width:'+Math.round(100*clamp(1-t/5))+'%"></u>「师傅，借我开一趟。」')
    if(t>=5)escape('car')
  }else if(phase==='pull'){
    const side=rider.plan.side,r=rider.progress,follow=clamp(t*1.26)
    focus(at(side*(3.84+.27*follow),1.31+.19*r,-.61-1.83*follow),at(side*(.61+.58*r),1.1,-1.62-.39*r),55,soft?0:.018*Math.sin(r*PI*2))
    illum(at(side*1.9,1.88,-1.11),1.39)
    notify('紫荆　04',r<.12?'冲向驾驶位':'抓住他的胳膊，往后退！','准备还击　·　J 出拳　K 踢击')
  }else if(['fight','won','down'].includes(phase)){
    const p=feet(m,current()),fighting=phase==='fight'
    illum(up(mix(p,pos,.5),2.65),2);rim(up(p,3.75),3)
    if(fighting)notify('格斗　 /　体力　'+'● '.repeat(Math.max(0,4-hurt)),'保持距离，正面还击','J 出拳　·　K 踢击　·　WASD 走位　·　已命中 '+hits+' 次',plane(p,a.p)>2.4?up(p,2.18):null,'拦车人')
    else notify('泰山九栋',phase==='won'?'他倒下了':'眼前一黑')
  }else if(phase==='theft'){
    const p=foot()
    focus(up(pos,1.68),up(p,1),64)
    notify('紫荆 04　 /　失联','小巴被开走了',t>2?'「哥，你怎么没上车？」':'')
  }else if(phase==='haunt')renderScare(dt,t)
  else if(phase==='drive'){
    const {nav,headline,note,distance}=route.show(entry,foot(),v,clock)
    const incoming=radio.listen(entry,girlOn,nav.along/route.lines[entry].length,w.state.tick/HZ,
       !shiver&&!note&&nav.kind!=='align'&&nav.until>Math.max(34,6*Math.abs(v.speed))&&nav.remain>Math.max(47,6*Math.abs(v.speed)+17)&&v.speed>1,ping)
    const tip=shiver?(stopped>HZ?'桥上不能停　·　按 W 驶离':'车厢里有人敲扶手　·　保持车速，别回头'):
      note||incoming||(entry===1&&!past?'过桥时别停车，别回头　·　R 交接簿':entry===0&&nav.along<55?'沿青色箭头行驶　·　A / D 转向　·　空格刹车':'空格刹车　·　C 切视角　·　F 下车')
    notify('0'+(entry+1)+' / 04　'+stops[entry+1].name+'　·　'+distance,headline,tip)
    if(shiver){
      const distance=foot()[0]
      if(distance<534&&distance>470){
        const place=[465,foot()[1],480.36]
        pose(ghost,place,look(place,foot()),clock,dt)
        if(!apparition){A.cue(51,2,.24,-1);apparition=1}
      }else if(distance<470&&distance>453){
        if(apparition===1){A.tap(-.8);A.cue(92,1.28,.4);apparition=2}
        const p=at(2.29,0,-.8);pose(ghost,p,look(p,eye),clock,dt,{pitch:-.12})
        models.reveal.value=soft?.14:.35
      }else if(distance<=453&&distance>439){const p=[453,foot()[1],480.36];pose(ghost,p,look(p,eye),clock,dt)}
    }
    else if(girlOn){bench(view,girl,dt,clock,3);umbrella.visible=false}
  }else if(phase==='stop'){
   const p=at(2,.05,-3.85),cam=at(-.21,1.64,-2.8)
   figure(p,look(p,cam),entry===1?2:1)
   focus(cam,up(at(2,.05,-3.22),1.44),46)
  }
 }
 if(__NIGHT_QA__&&new URLSearchParams(location.search).has('qa'))(window as any).testNight={w,view,input,hud,models,services,rider,fight,controlRoom,nights,chapters,at,nearEntry,wheelPoint,route,key,get state(){return [phase,held,a.p,a.riding,a.transition?.kind,m.p,hits,hurt,clock-stamp,w.state.tick]},debug:{dispatch,restart,go,startFight,escape,haunt,stopStory,setTime(t){stamp=clock-t}}}
 return {ready,paused:()=>held||document.hidden,before,control,after,frame(dt){frame(dt);touch.refresh();weather(at,clock,phase,v)}}
}
