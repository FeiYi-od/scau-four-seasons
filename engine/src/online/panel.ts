// SPDX-License-Identifier: MIT
import type {Vec} from '../content/schema'
import {esc,ico} from '../ui/icons'
import {RoomCursor} from './cursor'
import {currentTopic,isTopic,topicNames,topics} from './directory'
import {Hall} from './hall'
import {btn,fill,gameOption,place,row,startingAddress} from './labels'
import {friends,presentGathering,parcelUI,handoff} from './layout'
import {endpoint,readInvite,sharedAddress,type CampusLink} from './link'
import {drawParty,partyCaption,partyShelf} from './partySheet'
import {isCircuit} from './circuit'
import {isOuting,type Outing} from './party'
import {festivalKind} from './festival'
import {courses} from './courses'
import {RoomShare} from './share'
import {StudentCard} from './student'
import {headings,type Page} from './shell'
import {enrollment} from './venues'
import {localRound,roundParty,type Lobby,type RoomFrame} from './types'
import {isCourt,localPlayer,soloCourts,type Choice} from './solo'
import {courtSheet,mealSheet} from './soloSheet'

type Shelf='party'|'campus'|'dining'|'cup'
const quickStart='https://github.com/KevinYoung-Kw/scau-wushan/blob/main/engine/docs/room-quickstart.md'
const live=(page:Page)=>['room','share','manage','leave','crew','games','rules','bird','ball'].includes(page)
const helpLink='<a target="_blank" rel="noopener noreferrer" href="'+quickStart+'">联机指南'+ico('go')+'</a>'
const secure=()=>location.protocol==='https:'
const addressTip=()=>startingAddress(location)===sharedAddress?'官网已提供房间服务。使用自己的服务时，请填写 wss:// 地址。':secure()?'请填写房主提供的 wss:// 地址。':'各自打开游戏时，请填房主终端里的 ws:// 地址。'
const startHelp=()=>'<strong>和朋友在同一个 Wi-Fi 下玩</strong>'+
  '<p>房主打开联机包，选择「局域网发链接」，从终端给出的网址进入校园。</p>'+
  '<p>创建好友房，再点「邀请朋友」。朋友用浏览器扫码就能加入。</p>'+
  '<div class="wl-row">'+helpLink+btn('custom',ico('settings')+'已有服务地址','wl-secondary')+'</div>'
const route=(page:Page):Page=>live(page)?'room':page==='public'||page==='join'?page:'home'

/** The room service outlives every sheet. Browsing/backing out of a menu
 * cannot quit a room. Only a confirmed leave releases the player's seat. */
export class RoomPanel{
  private page:Page='home'
  private solo=false
  private assessing=false
  private fromHome=false
  private backToActivities?:()=>void
  private parcelPreview=false
  private get options(){
    return this.solo?{parties:true,discs:true,festivals:true,cups:true}:this.link
  }
  /** Resolve only the local selection actually on screen. The network
   * has no action or packet that can enter a solo game. */
  selection(action:string):Choice|undefined{
    if(!this.solo||!this.visible||this.assessing||this.link.sharedLocked)return
    if(this.page==='rules'&&action==='solo-start'){
      if(this.parcelPreview)return {kind:'parcel'}
      if(this.preview)return {kind:this.preview,course:this.previewCourse}
    }
    if(isCourt(action)&&this.page===(soloCourts[action].sport==='football'?'ball':'bird'))return {kind:action}
  }
  private origin:Page='home'
  private launch:Page='home'
  private get=<T extends HTMLElement=HTMLElement>(id:string)=>this.root.querySelector<T>('#wl-'+id)!
  private action=(key:string)=>this.root.querySelector<HTMLButtonElement>('#wl-panel [data-wl="'+key+'"]')!
  private address=startingAddress(location)
  quiet=false
  private share:RoomShare
  private student:StudentCard
  private receipt=false
  private hall:Hall
  readonly cursor:RoomCursor
  private firstView=false
  private lastRoster=0
  private statusUntil=0
  private pickAgain=false
  private overview?:number
  private publishing=false
  private current:Shelf='party'
  private course=0
  get previewCourse(){return this.preview==='still'&&this.options.festivals?this.course:undefined}
  private preview?:Outing
  tracked?:string
  private rosterKey=''
  private get code(){return this.get<HTMLInputElement>('code')}
  private get field(){return this.get<HTMLInputElement>('address')}
  get visible(){return !this.get('glass').hidden}
  constructor(private root:HTMLElement,private link:CampusLink,private close:()=>void,admission:import('../ui/admission/print').StudentSource={}){
    this.student=new StudentCard(root,link,admission)
    this.cursor=new RoomCursor(this.get('panel'))
    this.share=new RoomShare(root,link,s=>this.note(s))
    this.hall=new Hall(root,()=>this.address,link,s=>this.note(s))
    this.get('start').innerHTML=startHelp()
    this.get('instructions').innerHTML='<p>'+addressTip()+' '+helpLink+'</p>'
    this.field.placeholder=location.protocol==='https:'?'wss://…/room':'ws://…/room'
    this.code.addEventListener('input',()=>this.note(''))
    this.field.addEventListener('input',()=>this.note(''))
    this.incoming(readInvite(location.hash))
  }
  incoming(code?:string){
    this.receipt=!!code;this.code.value=code??''
    if(this.visible&&code&&!this.solo)this.change('join')
  }
  note(text:string,ms=3600){
    const el=this.get('error')
    el.textContent=text;el.hidden=!text
    this.statusUntil=text&&ms>0?performance.now()+ms:0
  }
  open(start?:'solo'|'games',frame?:RoomFrame,back?:()=>void){
    this.backToActivities=back
    this.get('glass').hidden=false
    this.assessing=!!frame?.[localRound]
    this.solo=this.assessing||start==='solo'&&!this.link.sharedLocked
    if(this.assessing&&frame){
      const s=roundParty(frame)
      if(s?.kind==='still'&&s.course!==undefined)this.course=s.course
      if(s)drawParty(this.get('brief'),frame,localPlayer)
      else fill(this.get('brief'),mealSheet(frame))
      this.change('rules',s?.phase==='over'||frame.parcel?.delivered?'party-again':'resume-party')
      return
    }
    if(this.solo){this.change('games');return}
    if(start==='games'&&this.link.state==='online'&&frame&&!frame.offer&&!frame.game&&!roundParty(frame)){
      this.change('games');return
    }
    this.change(this.link.state==='online'||this.link.state==='retry'?'room':this.receipt?'join':'home')
  }
  hide(){
    this.backToActivities=undefined
    this.solo=this.assessing=this.fromHome=this.parcelPreview=false
    this.overview=undefined
    this.pickAgain=false
    this.preview=undefined
    this.hall.show(false)
    this.share.clear()
    if(this.page==='student')this.student.close()
    this.get('glass').hidden=true
    this.note('')
    if(!this.receipt)this.code.value=''
    if(this.link.state==='dial')this.link.leave()
  }
  private returnFromMenu(){
    const restore=this.backToActivities
    this.close()
    restore?.()
  }
  back(){
    if(this.assessing){this.close();return}
    if(this.solo&&this.page==='games'){
      if(this.fromHome){this.fromHome=this.solo=false;this.change('home','solo')}
      else this.returnFromMenu()
      return
    }
    if(this.page==='public'&&this.hall.collapse())return
    if(this.page==='manage'&&this.publishing){
      this.publishing=false
      this.get('topics').hidden=true
      this.action('topics').setAttribute('aria-expanded','false')
      this.cursor.start('topics')
      return
    }
    switch(this.page){
      case 'home':case 'room':this.returnFromMenu();break
      case 'rules':this.change('games','info-'+(this.parcelPreview?'parcel':this.preview==='tandem'?'kart':
        this.solo&&this.preview==='bloom'?'disc':this.preview));break
      case 'bird':case 'ball':this.change('games','court-'+this.page);break
      case 'games':case 'crew':case 'share':case 'leave':case 'manage':this.change('room',this.page==='leave'?'leave':this.page);break
      case 'dial':this.link.leave();this.change(this.launch);break
      case 'student':this.change(this.origin,'student');break
      case 'connection':this.change(this.origin);break
      default:this.change('home',this.page==='join'?'enter':'public')
    }
  }
  private shelf(wanted:Shelf){
    const {parties,festivals,cups,discs}=this.options
    this.current=!parties||!cups&&wanted==='cup'||!festivals&&wanted==='dining'?'campus':wanted
    this.get('shelves').hidden=!parties
    this.action('shelf-cup').hidden=!cups
    this.action('shelf-dining').hidden=!festivals
    this.action('shelf-campus').textContent=festivals?'运动':'校园'
    this.action('info-chairs').hidden=!festivals
    const meals=festivals?'dining':'campus'
    if(this.get('errand').parentElement!==this.get(meals))this.get(meals).append(this.get('errand'))
    if(this.current==='party')fill(this.get('outings'),partyShelf(discs))
    if(this.solo)fill(this.get('errand'),gameOption('info-parcel','takeaway','顺路捎个饭','西园 · 体育馆'))
    for(const kind of ['party','campus','cup','dining']){
      this.get(kind==='party'?'outings':kind).hidden=kind!==this.current
      const tab=this.action('shelf-'+kind)
      tab.disabled=kind===this.current
      tab.setAttribute('aria-pressed',String(tab.disabled))
    }
    return this.current==='cup'?'info-kart':this.current==='dining'?'info-milk':this.current==='campus'?'court-bird':discs?'info-disc':'info-bloom'
  }
  private change(next:Page,key?:string){
    if(!this.visible)return
    const old=this.page
    if(old==='share')this.share.clear()
    if(old==='student')this.student.close()
    if(next==='student'){
      this.origin=old==='crew'?'crew':route(old)
      this.student.open();key='roll'
    }
    if(next==='connection'){
      this.origin=route(old)
      this.get('start').hidden=!!this.address
      this.get('manual-service').hidden=!this.address
      this.field.value=this.address
    }
    if(next==='dial')this.launch=route(old)
    if(next==='join'){
      this.get('manual').hidden=this.receipt
      fill(this.get('received'),this.receipt?ico('ticket')+'<strong>收到一份好友邀请</strong>'+btn('edit','换一个','wl-text'):'')
      this.get('join-tip').textContent=this.receipt?'单人进度留在本机。':'请和朋友使用同一房间服务。'
      key??='join'
    }
    this.page=next
    this.student.show(['home','join','crew'].includes(next))
    if(next!=='games')this.get('shelves').hidden=true
    if(next==='games'){
      const start=this.shelf(key?.startsWith('court-')?'campus':this.current)
      key??=start
    }
    if(next==='crew')this.lastRoster=0
    if(next!=='rules'){this.preview=undefined;this.parcelPreview=false}
    if(next==='bird'||next==='ball')fill(this.get(next),courtSheet(next,this.solo))
    this.action('solo').hidden=next!=='home'
    const panel=this.get('panel')
    if(next==='home'){
      const create=this.action('create'),cap=create.querySelector('small')!
      cap.textContent=this.address===sharedAddress?'最多 4 人':this.address===startingAddress(location)?'最多 6 人':'邀请好友'
      create.setAttribute('aria-label','创建好友房，'+cap.textContent)
      key??='create'
    }
    panel.toggleAttribute('data-solo',this.solo)
    panel.dataset.page=next
    panel.dataset.mode=live(next)?'live':'entry'
    for(const sheet of panel.querySelectorAll<HTMLElement>('[data-sheet]'))sheet.hidden=sheet.dataset.sheet!==next
    panel.toggleAttribute('data-tray',!!headings[next])
    this.get('title').textContent=headings[next]??''
    if(next==='manage')this.publishing=false
    this.action('leave').hidden=next!=='room'
    panel.setAttribute('aria-label',this.solo?'一个人玩 · '+(next==='games'?'选择玩法':headings[next]??'本局'):headings[next]??'五山同行')
    this.action('back').querySelector('span')!.textContent=(next==='home'||next==='room')&&!this.backToActivities?'回到校园':'返回'
    this.hall.show(next==='public')
    if(next==='share'){this.share.open();key=this.get('local').hidden?'copy':'second'}
    if(next==='public')key='filters'
    this.firstView=next==='room'&&!key
    if(next==='room'){this.lastRoster=0;key??='share'}
    this.note('')
    this.label()
    this.get('content').scrollTop=0
    this.get('content').inert=false
    this.cursor.start(key)
    if(next==='join'&&key!=='student'&&!this.receipt&&!this.root.matches('.touch,.pad'))this.code.focus({preventScroll:true})
  }
  private label(){
    const l=this.link
    if(l.state==='online'&&this.page!=='room'){
      const sport=this.page==='bird'||this.page==='ball'||this.page==='rules'
      fill(this.get('state'),ico(sport?'game':'friends')+(sport?'一起玩':'五山同行'))
      return
    }
    const state=l.state==='retry'?'正在重连':l.state==='dial'?'连接中':l.state==='online'?'已连接':place(this.address,location)
    const icon=l.state==='retry'||!this.address?'offline':state==='仅本机'?'desktop':'wifi'
    const settings=this.page==='home'||this.page==='join'
    fill(this.get('state'),settings?btn('settings',ico('settings')+state,'wl-text','房间服务，'+state):ico(icon)+state)
  }
  changed(){
    const l=this.link
    if(l.state==='online'){
      this.receipt=false;this.code.value=''
      if(this.visible&&this.page==='dial')this.change('room')
    }else if(l.state==='dial')this.change('dial')
    else if(l.state==='failed'&&this.visible){
      this.change(this.page==='dial'?this.launch:'home')
      this.note(l.error,0)
    }
    if(this.visible)this.label()
  }
  private settings(){
    this.change('connection')
  }
  private manage(l:Lobby){
    const lock=l.locked?row('unlock','unlock','允许加入'):row('lock','lock','暂停加入')
    const hide=l.open?row('hide','eye','转为好友房'):''
    const label=l.open?'更改默认主题':'开放到公共大厅'
    const hint=l.open?'开局后大厅显示当前玩法，散场后恢复默认主题。':'选定后，使用同一服务的人就能看到房间。'
    const methods=topics.map(t=>btn('publish-'+t,topicNames[t],l.open&&t===l.topic?'wl-selected':'')).join('')
    fill(this.get('controls'),'<div class="wl-nav">'+lock+hide+row('topics','friends',label,l.open?topicNames[l.topic]:'')+'</div>'+
      '<div id="wl-topics" hidden><p>'+hint+'</p><div class="wl-modes">'+methods+'</div></div>')
    this.get('topics').hidden=!this.publishing
    const toggle=this.action('topics')
    toggle.setAttribute('aria-controls','wl-topics')
    toggle.setAttribute('aria-expanded',String(this.publishing))
  }
  handle(key:string,frame?:RoomFrame){
    if(!this.visible)return false
    const l=this.link,lobby=frame?.lobby
    if(key==='solo'&&this.page==='home'&&!l.sharedLocked){
      this.fromHome=true;this.open('solo');return true
    }
    if(key==='back'||key==='resume-party'){this.back();return true}
    if(this.solo)return this.assessing?false:this.choose(key)
    if(key==='party-drop'&&lobby?.party?.phase==='over')this.pickAgain=true
    if(key==='stop'&&this.page==='dial'){this.back();return true}
    if(key==='leave'){
      const transfer=lobby?.owner===l.id&&frame!.actors.filter(v=>!v.bot).length>1
      this.get('depart').textContent=(transfer?'房主将交给同伴。':'')+'退出后回到自己的校园，单人存档保留。'
      this.change('leave','stay');return true
    }
    if(key==='stay'){this.change('room');return true}
    if(key==='exit-room'&&this.page==='leave'){l.leave();this.close();return true}
    if(l.state==='retry'){this.note('正在恢复你的座位，请稍候。');return true}
    if(key==='student'){this.change('student');return true}
    if(this.page==='student')return this.student.handle(key,note=>{
      this.change(this.origin,'student')
      if(note)this.note(note)
    })
    if(key==='settings'){this.settings();return true}
    if(key==='custom'){
      this.get('start').hidden=true;this.get('manual-service').hidden=false
      this.cursor.start('save-address')
      if(!this.root.matches('.pad'))this.field.focus({preventScroll:true})
      return true
    }
    if(key==='reset-address'){
      this.field.value=startingAddress(location);this.note('')
      if(!this.field.value){
        this.address='';this.get('start').hidden=false;this.get('manual-service').hidden=true
        this.cursor.start('custom');this.label()
      }
      return true
    }
    if(key==='save-address'){
      try{
        if(!this.field.value.trim())throw Error('请先填入房主提供的地址。')
        const url=endpoint(this.field.value)
        if(secure()&&!url.startsWith('wss:'))throw Error('当前页面需要 wss:// 地址。')
        this.address=url;this.change(this.origin);this.note('已设置本次联机的服务地址')
      }catch(e){
        this.note(e instanceof Error&&!(e instanceof TypeError)?e.message:secure()?'请检查 wss:// 地址和端口。':'请检查地址和端口，例如 ws://127.0.0.1:4188/room',0)
        this.field.focus()
      }
      return true
    }
    if(key==='edit'){this.receipt=false;this.code.value='';this.change('join');this.code.focus();return true}
    if(key==='enter'){this.change('join');return true}
    if(key==='public'||key==='create'||key==='join'){
      if(!this.address){this.settings();return true}
      if(key==='public'){this.change('public');return true}
      const code=key==='join'?readInvite(this.code.value):undefined
      if(key==='join'&&!code){
        this.note('请粘贴完整的邀请链接或邀请码。',0)
        this.code.focus();return true
      }
      try{l.connect(this.address,code)}catch{this.settings();this.note('请检查房间服务地址。')}
      return true
    }
    if(this.hall.handle(key))return true
    if(l.state!=='online')return true
    if(key==='second'&&this.page==='share'){this.share.second();return true}
    if(this.page==='room'&&key==='crew'){
      this.change('crew','wave')
      if(frame)this.sync(frame,frame.actors.find(a=>a.id===l.id)?.p??[0,0,0])
      return true
    }
    if(this.page==='crew'&&key==='alerts'){
      this.quiet=!this.quiet
      this.action('alerts').querySelector('small')!.textContent=this.quiet?'仅角标':'开启'
      return true
    }
    // An invitation or a result isn't a modal lock. Let even a spectator
    // reach the roster and leave, without adding a second row of actions.
    if(this.page==='room'&&frame&&lobby?.party&&(key==='room-info'||key==='games')){
      this.overview=key==='room-info'?lobby.party.key:undefined
      this.firstView=true
      this.get('content').scrollTop=0
      this.sync(frame,frame.actors.find(a=>a.id===l.id)?.p??[0,0,0])
      return true
    }
    if(this.page==='room'&&key==='games'&&frame){
      this.change('games')
      this.sync(frame,frame.actors.find(a=>a.id===l.id)?.p??[0,0,0])
      return true
    }
    if(this.choose(key,frame))return true
    if((key==='share'||key==='party-share')&&!lobby?.locked){this.change('share');return true}
    if(key==='copy'&&this.page==='share'){void this.share.copy();return true}
    if(lobby?.owner===l.id){
      if(key==='manage'){this.change('manage');this.manage(lobby);this.cursor.start();return true}
      if(key==='topics'){
        this.publishing=!this.publishing
        this.manage(lobby)
        this.cursor.start(this.publishing?'publish-'+lobby.topic:'topics')
        return true
      }
      if(key==='hide'||key==='lock'||key==='unlock'){this.publishing=false;l.send({op:'lobby',kind:key});return true}
      if(key.startsWith('publish-')){
        const topic=key.slice(8)
        if(this.publishing&&isTopic(topic)){
          this.publishing=false
          this.cursor.start('topics')
          l.send({op:'lobby',kind:'publish',topic})
        }
        return true
      }
    }
    return false
  }
  private choose(key:string,frame?:RoomFrame){
    const l=this.options,id=this.solo?localPlayer:this.link.id
    if(this.solo&&this.page==='games'&&key==='info-parcel'){
      this.parcelPreview=true
      fill(this.get('brief'),mealSheet())
      this.change('rules','solo-start')
      return true
    }
    if(this.solo&&this.page==='rules'&&key==='course'&&(this.preview==='disc'||this.preview==='bloom')){
      this.preview=this.preview==='disc'?'bloom':'disc'
      drawParty(this.get('brief'),undefined,id,this.preview)
      this.cursor.start('course')
      return true
    }
    if(this.page==='rules'&&key==='course'&&l.cups&&(this.preview==='kart'||this.preview==='tandem')){
      this.preview=this.preview==='kart'?'tandem':'kart'
      drawParty(this.get('brief'),frame,id,this.preview)
      this.cursor.start('course')
      return true
    }
    if(this.page==='rules'&&key==='course'&&this.preview==='still'&&l.festivals){
      this.course=(this.course+1)%courses.length
      drawParty(this.get('brief'),frame,id,'still',this.course)
      this.cursor.start('course')
      return true
    }
    if(this.page==='games'&&(key==='shelf-party'||key==='shelf-campus'||key==='shelf-cup'||key==='shelf-dining')){
      const start=this.shelf(key==='shelf-cup'?'cup':key==='shelf-campus'?'campus':key==='shelf-dining'?'dining':'party')
      if(frame)this.sync(frame,frame.actors.find(a=>a.id===id)?.p??[0,0,0])
      this.get('content').scrollTop=0
      this.cursor.start(start)
      return true
    }
    if(this.page==='games'&&(key==='court-bird'||key==='court-ball')){
      this.change(key==='court-bird'?'bird':'ball',key==='court-bird'?'bird':'pair')
      return true
    }
    if(this.page==='games'&&key.startsWith('info-')){
      const kind=key.slice(5)
      if(isOuting(kind)&&l.parties&&(!isCircuit(kind)||l.cups)&&(!festivalKind(kind)||l.festivals)&&!frame?.game&&!frame?.offer&&!frame?.lobby?.party){
        this.preview=kind
        drawParty(this.get('brief'),frame,id,kind,this.previewCourse)
        this.change('rules',this.solo?'solo-start':'party-ask-'+kind)
      }
      return true
    }
    return false
  }
  sync(f:RoomFrame,p:Vec){
    if(!this.visible||this.solo||!live(this.page))return
    const l=this.link,id=l.id,lobby=f.lobby
    const users=f.actors.filter(a=>!a.bot)
    const retry=l.state==='retry',locked=!!lobby?.locked,full=users.length>=(lobby?.capacity??6)
    if(this.page==='share'&&(locked||retry||full)){
      this.change('room')
      this.note(retry?'连接恢复后可以继续邀请。':locked?'房主已暂停加入。':'房间已满。')
    }
    if(this.page==='manage'&&lobby){
      if(lobby.owner!==id)this.change('room')
      else this.manage(lobby)
    }
    const party=lobby?.party,active=!!f.offer||!!f.game||!!party
    if(this.pickAgain&&!party){
      this.pickAgain=false
      if(!active&&this.page==='room')this.change('games')
    }
    if(active&&['games','rules','bird','ball'].includes(this.page))this.change('room')
    if(this.page==='games'){
      if(!retry&&(this.get('shelves').hidden===l.parties||this.action('shelf-cup').hidden===l.cups||this.action('shelf-dining').hidden===l.festivals))
        this.cursor.start(this.shelf(this.current))
      if(this.current===(l.festivals?'dining':'campus'))fill(this.get('errand'),parcelUI(f,id,p))
      this.get('content').inert=retry
      return
    }
    if(this.page==='crew'){
      const key=users.map(u=>u.id+':'+u.name).join('.')+'-'+lobby?.owner+'-'+f.missing?.join('.')+'-'+this.tracked
      const now=performance.now()
      if(!this.lastRoster||now-this.lastRoster>500||this.rosterKey!==key){
        fill(this.get('friends'),friends(f,id,p,this.tracked));this.lastRoster=now;this.rosterKey=key
      }
      this.action('wave').disabled=retry
      return
    }
    if(this.page!=='room')return
    const mode=(lobby?.open?'公开 · '+topicNames[currentTopic(lobby.topic,party?.kind,f.game?.sport)]:'好友房')+(locked?' · 已锁定':'')
    const manage=lobby?.owner===id?btn('manage',ico('adjust')+mode+' · 管理','wl-text','房间管理，'+mode):''
    const title=lobby?.title??'五山同行'
    if(this.get('title').textContent!==title)this.get('title').textContent=title
    const crew=this.action('crew')
    const count=users.length+' / '+(lobby?.capacity??6),capacity=crew.querySelector('small')!
    if(crew.getAttribute('aria-label')!=='同伴，'+count){
      capacity.textContent=count.replaceAll(' ','')
      crew.querySelector('strong')!.dataset.count=capacity.textContent
      crew.setAttribute('aria-label','同伴，'+count)
    }
    const share=this.action('share')
    share.disabled=retry||locked||full
    const label=locked?'暂停加入':full?'已满员':'邀请朋友',caption=share.querySelector('strong')!
    if(caption.textContent!==label){caption.textContent=label;share.setAttribute('aria-label',label)}
    const overview=!!party&&this.overview===party.key
    const games=this.action('games'),selection=games.querySelector('strong')!
    const captionGame=overview?partyCaption(party,id):'一起玩'
    if(selection.textContent!==captionGame){selection.textContent=captionGame;games.setAttribute('aria-label',captionGame)}
    share.hidden=!!party&&!overview||!!f.game||!!f.offer&&f.offer.host!==id
    games.hidden=crew.hidden=active&&!overview
    this.get('room-options').hidden=active&&!overview&&share.hidden
    this.get('room-options').classList.toggle('one',active&&!overview)
    const session=this.get('session')
    presentGathering(session,f,id)
    if(overview)fill(this.get('bulletin'),'')
    else drawParty(this.get('bulletin'),f,id)
    fill(this.get('direct'),!active&&(handoff(f,id,p)||f.parcel?.holder===id)?parcelUI(f,id,p):'')
    if(!retry)fill(this.get('state'),manage||ico(locked?'lock':'friends')+mode)
    if(this.firstView&&!retry){
      if(session.querySelector('[data-wl=accept]'))this.cursor.start('accept')
      else if(overview)this.cursor.start('games')
      else if(party){
        const main=this.get('bulletin').querySelector<HTMLElement>('.wl-primary')
        this.cursor.start(main?.dataset.wl??'back')
      }
      else if(f.game)this.cursor.start('watch')
      else if(f.offer)this.cursor.start('cancel')
      else if(users.length>1||share.disabled)this.cursor.start('games')
    }
    this.firstView=false
    for(const area of ['session','direct','bulletin','controls'])this.get(area).inert=retry
  }
  update(now:number,gamepad:boolean){
    if(this.root.classList.contains('pad')!==gamepad){
      this.root.classList.toggle('pad',gamepad)
      this.get('key-ok').textContent=gamepad?'A':'Enter'
      this.get('key-back').textContent=gamepad?'B':'Esc'
    }
    this.hall.update(now)
    if(this.statusUntil&&now>=this.statusUntil)this.note('')
  }
}
