// SPDX-License-Identifier: MIT
import {esc,ico} from '../ui/icons'
import {canJoin,chooseRooms,isTopic,playing,queryRooms,topicNames,topics,type Filter} from './directory'
import {btn,fill} from './layout'
import {endpoint,type CampusLink} from './link'
import type {Lobby,Listing,Topic} from './types'

const labels={all:'全部',...topicNames}
const filters=(['all',...topics] as const).map(f=>btn('filter-'+f,labels[f])).join('')
const icons={walk:'compass',badminton:'game',football:'flag',parcel:'box'} as const
function row(r:Listing){
  const kind=playing(r)?r.activity as Topic:r.topic
  const note=r.locked?'暂停加入':r.seats>=6?'满员':playing(r)?'可观战':r.activity==='offer'?'正在约球':'等朋友'
  const vacancy=r.seats-r.online
  return '<div class="wl-post"><i class="wl-stamp '+kind+'">'+ico(icons[kind])+'</i><div><strong>'+esc(r.title)+
    '</strong><small>'+topicNames[kind]+' · '+note+'</small></div><span>'+r.online+' / 6'+(vacancy?'<small>留位 '+vacancy+'</small>':'')+
    '</span><button type="button" data-wl="go-'+r.id+'"'+(canJoin(r)?'':' disabled')+' aria-label="加入 '+esc(r.title)+'">'+
    (r.locked?'已锁':r.seats>=6?'已满':'加入')+'</button></div>'
}

/** The public board is only opened on request. The default is a private invite.
 * No background discovery when hidden, playing solo, connected or offline. */
export class Hall{
  get status(){
    return !this.page?'选择房间':this.error?'暂不可用':this.request&&!this.items.length?'查询中':'浏览中'
  }
  private page=false
  private shown=false
  private manage=false
  private filter:Filter='all'
  private items:Listing[]=[]
  private request?:AbortController
  private refreshAt=0
  private error=''
  private lastAddress=''
  private get=(id:string)=>this.shell.querySelector<HTMLElement>('#wl-'+id)!
  private action=(key:string)=>this.shell.querySelector<HTMLButtonElement>('[data-wl="'+key+'"]')!
  constructor(private shell:HTMLElement,private address:HTMLInputElement,private link:CampusLink,private note:(s:string)=>void){
    this.get('filters').innerHTML=filters
    address.addEventListener('input',()=>{
      this.stop();this.items=[];this.error='';this.lastAddress=''
      if(this.page)this.draw()
    })
    address.addEventListener('change',()=>{if(this.page)this.query()})
    document.addEventListener('visibilitychange',()=>{
      if(document.hidden)this.stop()
      else if(this.page&&this.shown)this.query()
    })
    this.pageTo(false)
  }
  private stop(){
    this.request?.abort()
    this.request=undefined
    this.refreshAt=0
  }
  private pageTo(open:boolean){
    this.page=open
    this.get('private').hidden=open
    this.get('public').hidden=!open
    this.get('offline-note').hidden=open
    this.action('public').setAttribute('aria-pressed',String(open))
    this.action('private').setAttribute('aria-pressed',String(!open))
    this.stop()
    this.get('state').textContent=this.status
    if(open)this.query()
  }
  private query(){
    if(!this.shown||!this.page||this.request||document.hidden||this.link.state==='online'||this.link.state==='retry'||this.link.state==='dial')return
    this.error=''
    let url
    try{url=endpoint(this.address.value)}catch{
      this.error='先在下方填写可用的房间服务地址。'
      ;(this.get('advanced') as HTMLDetailsElement).open=true
      this.draw();return
    }
    const c=this.request=new AbortController()
    this.lastAddress=this.address.value
    this.draw()
    queryRooms(url,this.link.world,c.signal).then(items=>{
      if(c.signal.aborted)return
      this.items=items
      this.refreshAt=performance.now()+7200
    },e=>{
      if(c.signal.aborted)return
      this.items=[];this.error=e.message
    }).finally(()=>{
      if(c.signal.aborted)return
      this.request=undefined;this.draw()
    })
  }
  private draw(){
    this.get('state').textContent=this.status
    for(const f of ['all',...topics])this.action('filter-'+f).setAttribute('aria-pressed',String(this.filter===f))
    const list=chooseRooms(this.items,this.filter),available=list.filter(canJoin),target=available.find(r=>!playing(r))
    const waiting=!!this.request&&!this.items.length
    this.action('refresh').disabled=!!this.request
    this.get('total').textContent=this.error?'大厅暂不可用':waiting?'正在寻找同服房间…':available.length+' 间可加入 · 共 '+list.length+' 间'
    const hint=this.error||(waiting?'正在查询空位…':this.lastAddress?'还没有'+(this.filter==='all'?'':labels[this.filter])+'公开房。开一间，等人来。':'地址已更改，点刷新查看。')
    const board=this.get('halls')
    const focus=board.contains(document.activeElement)?(document.activeElement as HTMLElement)?.dataset.wl:undefined
    const changed=list.length?list.map(row).join(''):'<div class="wl-empty">'+ico('radio')+'<span>'+esc(hint)+'</span></div>'
    if(board.dataset.rendered!==changed){
      fill(board,changed)
      if(focus)this.action(focus)?.focus({preventScroll:true})
    }
    const title=this.filter==='all'?'创建公开房':'创建'+labels[this.filter]+'房'
    fill(this.get('making'),this.error?'':(target?btn('quick','快速加入','wl-primary'):'')+
      btn('create-public',title,target?'':'wl-primary'))
  }
  private dial(opening:{listing:string}|{make:Topic}){
    this.stop()
    try{this.link.connect(this.address.value,undefined,opening)}
    catch{this.note('请检查房间服务地址。')}
  }
  handle(key:string,lobby?:Lobby){
    if(key==='private'||key==='public'){this.note('');this.pageTo(key==='public');return true}
    if(key==='refresh'){this.query();return true}
    if(key.startsWith('filter-')){
      const filter=key.slice(7)
      if(filter==='all'||isTopic(filter))this.filter=filter
      this.draw();return true
    }
    if(key==='create-public'||key==='quick'||key.startsWith('go-')){
      if(!this.page||this.link.state==='dial')return true
      if(key==='create-public')this.dial({make:this.filter==='all'?'walk':this.filter})
      else{
        const rooms=chooseRooms(this.items,this.filter)
        const row=rooms.find(r=>canJoin(r)&&(key==='quick'?!playing(r):r.id===key.slice(3)))
        if(row&&this.lastAddress===this.address.value)this.dial({listing:row.id})
        else this.query()
      }
      return true
    }
    if(lobby&&lobby.owner===this.link.id){
      if(key==='manage'){this.manage=!this.manage;this.room(lobby);return true}
      if(key==='hide'||key==='lock'||key==='unlock'){
        this.link.send({op:'lobby',kind:key});return true
      }
      if(key.startsWith('publish-')){
        const topic=key.slice(8)
        if(isTopic(topic))this.link.send({op:'lobby',kind:'publish',topic})
        return true
      }
    }
    return false
  }
  private room(l:Lobby){
    const owner=l.owner===this.link.id
    const mode=(l.open?'公开 · '+topicNames[l.topic]:'好友房')+(l.locked?' · 暂停加入':'')
    const controls=owner&&this.manage?'<div class="wl-controls">'+(l.open?btn('hide','转为好友房'):'')+
      btn(l.locked?'unlock':'lock',l.locked?'恢复加入':'暂停加入')+
      '<small>'+(l.open?'更换公开玩法':'选择玩法后公开房间，同服玩家可以加入')+'</small>'+
      topics.map(t=>btn('publish-'+t,topicNames[t],l.open&&t===l.topic?'wl-selected':'')).join('')+'</div>':''
    fill(this.get('room-name'),'<div class="wl-title"><strong>'+esc(l.title)+'</strong><small>'+mode+'</small>'+
       (owner?btn('manage',this.manage?'收起':'管理'):'')+'</div>'+controls)
    this.action('share').disabled=l.locked||this.link.state!=='online'
  }
  sync(visible:boolean,lobby?:Lobby){
    const opening=!this.shown&&visible
    this.shown=visible
    if(!visible){this.stop();this.manage=false;return}
    if(lobby){this.stop();this.room(lobby);return}
    if(opening&&this.page)this.query()
  }
  changed(){
    this.stop()
    if(this.link.state==='online'){this.pageTo(false);this.items=[];this.lastAddress=''}
    if(this.link.state==='failed'&&this.page)this.query()
    if(this.link.state==='offline')this.manage=false
  }
  update(now:number){
    if(this.refreshAt&&now>=this.refreshAt&&!this.request){this.refreshAt=0;this.query()}
  }
}
