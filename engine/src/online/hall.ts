// SPDX-License-Identifier: MIT
import {outings} from './party'
import {discIcon} from './partyArt'
import {festivalKind} from './festival'
import {festivalIcon} from './festivalArt'
import {esc,ico} from '../ui/icons'
import {canJoin,chooseRooms,isTopic,playing,quickSeat,queryRooms,topicNames,topics,type Filter} from './directory'
import {btn,fill,pictogram} from './labels'
import {endpoint,type CampusLink} from './link'
import type {Listing,Topic} from './types'

const labels={all:'全部',...topicNames}
const filters=(['all',...topics] as const).map(f=>btn('filter-'+f,labels[f])).join('')
function activityIcon(k:Listing['outing'],topic:Topic){
  if(!k)return topic==='walk'?ico('compass'):pictogram(topic)
  if(festivalKind(k))return festivalIcon(k)
  if(k==='tandem')return festivalIcon('milk')
  if(k==='disc')return discIcon
  return ico(k==='kart'?'car':k==='vault'?'jump':k==='bloom'?'flower':k==='fruit'?'leaf':'flag')
}
function row(r:Listing){
  const kind=playing(r)?r.activity as Topic:r.topic
  const note=r.locked?'暂停加入':!canJoin(r)?'满员':r.outing?r.seeking?'等人一起玩':'下一局加入':playing(r)?'可观战':r.activity==='offer'?'正在约球':'等朋友'
  const reserved=r.seats-r.online
  return '<button type="button" class="wl-post" data-wl="go-'+esc(r.id)+'"'+(canJoin(r)?'':' disabled')+'>'+
    activityIcon(r.outing,kind)+
    '<span><strong>'+esc(r.title)+'</strong><small>'+(r.outing?outings[r.outing].title:topicNames[kind])+' · '+note+'</small></span>'+
    '<span>'+r.online+' / '+(r.capacity??6)+(reserved?'<small>留位 '+reserved+'</small>':'')+'</span>'+
    (r.locked?ico('lock'):!canJoin(r)?ico('friends'):ico('more'))+'</button>'
}

/** Browsing never reserves a seat. Only query this service while the board
 * is actually open and cancel pending work as soon as the player leaves. */
export class Hall{
  private shown=false
  private filter:Filter='all'
  private items:Listing[]=[]
  private request?:AbortController
  private refreshAt=0
  private error=''
  private lastAddress=''
  private get=(id:string)=>this.shell.querySelector<HTMLElement>('#wl-'+id)!
  private action=(key:string)=>this.shell.querySelector<HTMLButtonElement>('[data-wl="'+key+'"]')!
  constructor(private shell:HTMLElement,private address:()=>string,private link:CampusLink,private note:(s:string)=>void){
    this.get('filters').innerHTML=filters
    document.addEventListener('visibilitychange',()=>{
      if(document.hidden)this.stop()
      else if(this.shown)this.query()
    })
  }
  show(visible:boolean){
    if(this.shown===visible)return
    this.shown=visible;this.stop()
    if(!visible)this.collapse(false)
    if(visible){
      if(this.address()!==this.lastAddress)this.items=[]
      this.query()
    }
  }
  collapse(focus=true){
    const filters=this.get('filters')
    if(filters.hidden)return false
    filters.hidden=true
    this.action('filters').setAttribute('aria-expanded','false')
    if(focus)this.action('filters').focus({preventScroll:true})
    return true
  }
  private stop(){
    this.request?.abort()
    this.request=undefined
    this.refreshAt=0
  }
  private query(){
    if(!this.shown||this.request||document.hidden||!['failed','offline'].includes(this.link.state))return
    this.error=''
    let url
    try{url=endpoint(this.address())}catch{
      this.error='先在房间服务里设置地址。'
      this.draw();return
    }
    const c=this.request=new AbortController()
    this.lastAddress=this.address()
    this.draw()
    queryRooms(url,this.link.world,c.signal,this.link.mods).then(items=>{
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
    for(const f of ['all',...topics])this.action('filter-'+f).setAttribute('aria-pressed',String(this.filter===f))
    const list=chooseRooms(this.items,this.filter),available=list.filter(canJoin),target=available.find(quickSeat)
    const waiting=!!this.request&&!this.items.length
    fill(this.action('filters'),ico('adjust')+(this.filter==='all'?'全部活动':labels[this.filter]))
    this.action('refresh').setAttribute('aria-busy',String(!!this.request))
    this.get('total').textContent=this.error?'重试':waiting?'寻找房间…':list.length?available.length+' / '+list.length+' 间可加入':'刷新'
    const hint=this.error||(waiting?'正在查询空位…':this.filter==='all'?'还没有公开房，开一间等同学吧。':'还没有'+labels[this.filter]+'房。')
    const board=this.get('halls')
    fill(board,list.length?list.map(row).join(''):'<div class="wl-empty">'+ico(this.error?'offline':'radio')+'<span>'+esc(hint)+'</span></div>')
    const title=this.filter==='all'?'创建公开房':'创建'+labels[this.filter]+'房'
    const quick=target&&available.length>1
    fill(this.get('making'),this.error?btn('settings','检查房间服务','wl-secondary'):
      (quick?btn('quick','快速加入','wl-primary'):'')+btn('create-public',title,list.length?'wl-secondary':'wl-primary'))
  }
  private dial(opening:{listing:string}|{make:Topic}){
    this.stop()
    try{this.link.connect(this.address(),undefined,opening)}
    catch{this.note('请检查房间服务地址。')}
  }
  handle(key:string){
    if(!this.shown)return false
    if(key==='refresh'){this.query();return true}
    if(key==='filters'){
      if(!this.collapse()){
        this.get('filters').hidden=false
        this.action('filters').setAttribute('aria-expanded','true')
        this.action('filter-'+this.filter).focus({preventScroll:true})
      }
      return true
    }
    if(key.startsWith('filter-')){
      const filter=key.slice(7)
      if(filter==='all'||isTopic(filter))this.filter=filter
      this.collapse()
      this.get('halls').scrollTop=0
      this.draw();return true
    }
    if(key==='create-public'||key==='quick'||key.startsWith('go-')){
      if(key==='create-public')this.dial({make:this.filter==='all'?'walk':this.filter})
      else{
        const rooms=chooseRooms(this.items,this.filter)
        const row=rooms.find(r=>canJoin(r)&&(key==='quick'?quickSeat(r):r.id===key.slice(3)))
        if(row&&this.lastAddress===this.address())this.dial({listing:row.id})
        else this.query()
      }
      return true
    }
    return false
  }
  update(now:number){
    if(this.refreshAt&&now>=this.refreshAt&&!this.request){this.refreshAt=0;this.query()}
  }
}
