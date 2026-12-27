// SPDX-License-Identifier: MIT
// Adapted from yc5991, scau-wushan #54 (2b91ba37). See NOTICE.md.
import type {ModHost,ModInstance} from '../../src/mods/api'
import type {Vec} from '../../src/content/schema'
import {dist,plane} from '../../src/kernel/math'
import {bagRules,withinReach,newDay,everydayKey,type Stash} from './campusBag'
import {illustrated} from './illustrations'
import './bag.css'

const tools=new Map([
  ['notebook',{action:'missions',label:'翻看任务',icon:'tasks',hint:'查看当前的任务和进度。'}],
  ['map',{action:'map',label:'展开地图',icon:'map',hint:'查看楼层，选择路线或标记目的地。'}],
  ['watch',{action:'weather',label:'查看天气',icon:'watch',hint:'查看校园时间、季节和天气。'}],
  ['stopwatch',{action:'activities',label:'挑选活动',icon:'timer',hint:'查找校园活动和计时挑战。'}],
  ['film',{action:'album',label:'查看相册',icon:'camera',hint:'翻看留在手机里的校园照片。'}],
  ['camera',{action:'camera-kit',label:'取出相机',icon:'camera',hint:'用晴川 35 取景和拍照，照片保存在手机相册。'}],
])

export function activate(h:ModHost):ModInstance{
  const {world:w,view:v,hud,input}=h
  const {inventory,art,chest,esc}=h.shared('wushan.inventory') as ReturnType<typeof import('../inventory').activate>
  const {campusItems,bagLimit,lockerLimit}=inventory
  const {button,icon,close,grid,metrics,detail,gauge}=art
  const {readDay,dayAction,restock,earnKeepsake}=bagRules(inventory)
  const layer=document.createElement('div'),panel=document.createElement('section')
  const hint=document.createElement('button'),toast=document.createElement('div')
  layer.id='campus-bag'
  panel.className='bag-panel';panel.hidden=true;panel.tabIndex=-1
  panel.setAttribute('role','dialog');panel.setAttribute('aria-modal','true')
  panel.setAttribute('aria-labelledby','bag-title')
  hint.className='bag-near';hint.hidden=true;hint.type='button'
  toast.className='bag-toast';toast.setAttribute('role','status');toast.hidden=true
  layer.append(hint,panel,toast)
  const controller=new AbortController(),{signal}=controller
  let timer=0
  function notice(message:string){
    clearTimeout(timer)
    toast.textContent=message;toast.hidden=false
    timer=window.setTimeout(()=>toast.hidden=true,2550)
  }
  let day=newDay(),locked=false,snapshot:string|null=null
  let lastFoot:Vec=[...w.actor.p],epoch=w.events.epoch
  let current:Stash|undefined,selected='',tab='bag'
  const nearby=()=>day.stashes.find(s=>withinReach(w,s))
  const models=new Map<number,ReturnType<typeof chest>>()
  // A pre-Mod account may have the author's embedded copy in its phone save.
  // Use it only for the first migration. New campus saves never own this bag.
  try{
    snapshot=localStorage.getItem(everydayKey)
    if(snapshot===null){
      const legacy=hud.phone.saved()?.save as {campusBag?:unknown}|undefined
      if(legacy?.campusBag){
        day=readDay(JSON.stringify(legacy.campusBag))
        save()
      }
    }else day=readDay(snapshot)
  }catch{locked=true}

  function sync(){
    if(locked)return false
    try{
      const text=localStorage.getItem(everydayKey)
      if(text===snapshot)return false
      day=readDay(text);snapshot=text
      if(!panel.hidden){current=nearby();render()}
      return true
    }catch{locked=true;notice('无法读取本机背包，已暂停保存')}
    return false
  }
  function save(){
    if(locked)return
    if(sync()){notice('背包已在其他窗口更新，请重新操作');return}
    if(locked)return
    try{
      const text=JSON.stringify(day)
      localStorage.setItem(everydayKey,text)
      snapshot=text
    }catch{locked=true;notice('本机空间不足，当前进度仅本次有效')}
  }
  window.addEventListener('storage',e=>{
    if(e.key===everydayKey||e.key===null)sync()
  },{signal})

  let query=''
  // Only replace the results while the player is typing. Preserve mobile
  // keyboards, Chinese IME composition, and the caret in the search field.
  function listSites(){
    const list=panel.querySelector<HTMLElement>('.bag-sites')
    if(!list)return
    const normalize=(value:string)=>value.toLowerCase().replace(/[\s·]/g,'')
    const term=normalize(query)
    const sites=day.stashes.map((s,i)=>{
      const items=Object.entries(s.items).map(([id,n])=>({name:campusItems.get(id)!.name,n}))
      return {s,i,items,d:dist(s.p,w.actor.p)}
    }).filter(({s,items})=>normalize(s.name).includes(term)||items.some(t=>normalize(t.name).includes(term)))
      .sort((a,b)=>Number(b.s===current)-Number(a.s===current)||a.d-b.d)
    panel.querySelector('.bag-count')!.textContent=sites.length+' 处'
    list.innerHTML=sites.map(({s,i,items,d})=>{
      const here=s===current
      const mode=here?'打开':s.anchor?'查看路线':'标记位置'
      const amount=here?'附近':d>=1000?(d/1000).toFixed(1)+' km':Math.ceil(d)+' m'
      const names=items.map(({name,n})=>(term&&normalize(name).includes(term)?'<mark>'+esc(name)+'</mark>':esc(name))+(n>1?' ×'+n:''))
      const symbol=s.kind==='kit'?'aid':s.kind==='cooler'?'drink':s.kind==='folio'?'book':s.kind==='duffel'?'box':'bag'
      const stock=items.map(t=>t.name+' '+t.n+' 件').join('，')||'空位，可寄存物品'
      return '<button type="button" data-bag="mark:'+i+'" class="'+(here?'here':'')+'" aria-label="'+
        esc(mode+'，'+s.name+'，'+amount+'，'+stock)+'"><i>'+icon(here?'open':symbol)+'</i><span><b>'+esc(s.name)+'</b><small>'+
        (names.length?names.join(' · '):'空位，可寄存物品')+
        '</small></span><strong>'+amount+'</strong>'+icon(here?'chevron':s.anchor?'go':'pin')+'</button>'
    }).join('')||'<div class="bag-empty">'+icon('pin')+'找不到相符的地点或物品</div>'
    list.scrollTop=0
  }
  panel.addEventListener('input',e=>{
    if(e.target instanceof HTMLInputElement){query=e.target.value;listSites()}
  },{signal})
  function render(){
    if(panel.hidden)return
    if(tab==='near'&&!current)tab='bag'
    const focused=panel.contains(document.activeElement)?(document.activeElement as HTMLElement).dataset.bag:undefined
    const scroll=panel.querySelector('.bag-content')?.scrollTop??0
    const rows=panel.querySelector('.bag-sites')?.scrollTop??0
    const same=panel.dataset.page===tab
    panel.dataset.page=tab
    const page=(code:string,title:string,symbol:string)=>button('tab:'+code,title,symbol,tab===code?'chosen':'')
    const title=tab==='bag'?'校园背包':tab==='locker'?'储物柜':tab==='near'?current?.name:'校园补给点'
    let content:string
    if(tab==='sites'){
      content='<label class="bag-search"><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg>'+
        '<input type="search" maxlength="48" value="'+esc(query)+'" autocomplete="off" placeholder="搜索地点或物品" aria-label="搜索地点或物品">'+
        '<small class="bag-count" aria-live="polite"></small></label>'+
        '<section class="bag-sites" aria-label="按距离排列的补给点"></section>'
    }else{
      const items=tab==='locker'?day.locker:tab==='near'&&current?current.items:day.bag
      if(!items[selected])selected=Object.keys(items)[0]??''
      const t=campusItems.get(selected),packed=inventory.measure(day.bag,campusItems)
      const space=t?inventory.room(day.bag,selected,campusItems,bagLimit):0
      const canStow=!t||inventory.room(day.locker,selected,campusItems,lockerLimit)>0
      const canLeave=!current||!t||inventory.room(current.items,selected,campusItems,lockerLimit)>0
      const other=tab==='bag'?'store':tab==='near'?'pick':'get'
      const verb=tab==='bag'?canStow?'存入储物柜':'储物柜已满':!space?'背包空间不足':tab==='near'?'取一件':'装入背包'
      const tool=tools.get(selected),consumable=t&&['drink','food','aid'].includes(t.kind)
      const info=tool?.hint??(consumable?day.energy>=100?'活力已满，稍后再用。':'可恢复 '+Math.min(t.power,100-day.energy)+' 点活力。':'可以随身携带，也可存入储物柜。')
      const use=tool?button('tool:'+selected,tool.label,tool.icon,'main'):
        consumable?button('use:'+selected,'使用','heart','main',day.energy>=100):''
      const card=t?detail(t)+'<p>'+esc(info)+'</p><div class="bag-choices">'+(tab==='bag'?use:'')+
        button(other+':'+selected,verb,tab==='bag'?'locker':'bag',tab==='locker'?'main':'',tab==='bag'?!canStow:!space)+
        (tab==='bag'&&current?button('put:'+selected,canLeave?'存到附近':'附近已满','box','',!canLeave):'')+'</div>':
        '<div class="bag-empty">'+icon('bag')+(tab==='near'?'这里可以寄存物品':'还没有物品')+'</div>'
      const total=inventory.measure(items,campusItems)
      const movable=tab==='near'?inventory.collect({...items},{...day.bag},campusItems,bagLimit):0
      const gather=!total.count?'已取完':!movable?'背包空间不足':movable===total.count?'全部拾取 · '+total.count+' 件':'拾取 '+movable+' / '+total.count+' 件'
      const place=tab==='near'&&current?'<strong>'+esc(current.name)+'</strong>':''
      const room='<div class="bag-remaining">'+place+icon('bag')+'背包还剩 '+(bagLimit.slots-packed.slots)+' 格 · '+art.kg(bagLimit.grams-packed.grams)+' kg</div>'
      content='<section class="bag-bins">'+(tab==='near'?room:metrics(items,campusItems,tab==='bag'?bagLimit:lockerLimit))+
        grid(items,campusItems,selected,tab==='bag'?bagLimit.slots:Math.max(4,total.slots))+
        (tab==='near'?button('gather',gather,'open','main',!movable):tab==='locker'?room+'<small>完成校园活动，收集纪念物。已领取 '+day.rewards.length+' 份。</small>':'')+
        '</section><section class="bag-side">'+card+'<div class="bag-energy">'+icon('heart')+' 活力 <b>'+day.energy+' / 100</b>'+gauge(day.energy,100)+'</div></section>'
    }
    panel.innerHTML='<div class="bag-window"><header><h2 id="bag-title">'+esc(title)+'</h2>'+close('close')+'</header>'+
      '<nav aria-label="背包分区">'+page('bag','背包','bag')+page('locker','储物柜','locker')+(current?page('near','附近','box'):'')+page('sites','补给点','map')+'</nav>'+
      '<div class="bag-content">'+content+'</div><footer>'+icon(locked?'warn':'check')+(locked?'本机记录不可用，仅本次有效':'自动保存在本机')+'<span>Esc　返回</span></footer></div>'
    if(tab==='sites'){
      listSites()
      if(same)panel.querySelector('.bag-sites')!.scrollTop=rows
      panel.querySelector('footer span')!.textContent='食物和饮品每天零点补充'
    }else{
      for(const holder of panel.querySelectorAll<HTMLElement>('.bag-item i,.bag-hero')){
        const id=holder.parentElement?.dataset.bag?.slice(7)??selected
        const art=illustrated(id)
        if(art)holder.innerHTML=art
      }
    }
    const buttons=[...panel.querySelectorAll<HTMLButtonElement>('button:enabled')]
    for(const b of buttons)if(b.dataset.bag?.startsWith('tab:'))b.setAttribute('aria-pressed',String(b.dataset.bag==='tab:'+tab))
    if(same)panel.querySelector('.bag-content')!.scrollTop=scroll
    if(focused)(buttons.find(b=>b.dataset.bag===focused)??panel).focus({preventScroll:true})
  }
  function hide(resume=true){
    if(panel.hidden)return
    panel.hidden=true;panel.replaceChildren();toast.hidden=true
    current=undefined;delete panel.dataset.page
    hud.modModal(false)
    if(resume){
      v.renderer.domElement.focus({preventScroll:true})
      input.mouse.resume()
    }
  }
  function leave(resume=true){hide(resume);h.exit()}
  panel.addEventListener('click',event=>{
    const op=(event.target as Element).closest<HTMLElement>('[data-bag]')?.dataset.bag
    if(!op||panel.hidden)return
    const [name,id='']=op.split(':')
    if(name==='close'){leave();return}
    if(name==='tab'){tab=id;selected='';toast.hidden=true}
    else if(name==='select'){selected=id;toast.hidden=true}
    else if(name==='mark'){
      const site=day.stashes[Number(id)]
      if(site===current){tab='near';selected=''}
      else if(site?.anchor&&w.defs.has(site.anchor)){
        leave(false);input.onAction('select:'+site.anchor);return
      }else if(site&&w.containsPin(site.p)){
        leave();w.request({type:'pin',p:[...site.p]});h.notice('已标记 · '+site.name);return
      }else{notice('暂时无法标记该地点');return}
    }else if(name==='tool'){
      const item=tools.get(id)
      if(sync()||tab!=='bag'||!item||!day.bag[id])return
      if(item.action==='camera-kit'){
        const camera=w.tools.find(e=>e.grip?.tool==='camera')
        if(!camera){notice('当前地图没有相机');return}
        if(w.actor.held===camera.id){leave();return}
        if(w.actor.held||w.actor.seated||w.actor.riding||w.movement?.ridingLocal?.()||w.passengerSeat||w.state.parcel||w.actor.transition||!w.actor.grounded){
          notice('请先放下手中物品、收好包裹并站稳');return
        }
        leave()
        w.request({type:'equip',id:camera.id})
      }else{
        leave(false);input.onAction(item.action)
      }
      return
    }else{
      if(sync()){notice('背包已在其他窗口更新，请重新操作');return}
      if(current&&!withinReach(w,current)){current=undefined;render();return}
      notice(dayAction(day,name,id,current));save()
      if(name==='gather'&&current&&!Object.keys(current.items).length){tab='bag';selected=''}
    }
    render()
  },{signal})
  panel.addEventListener('keydown',e=>{
    if(panel.hidden)return
    if(e.target instanceof HTMLInputElement){
      if(e.isComposing){e.stopPropagation();return}
      if(e.key==='Escape'&&query){e.preventDefault();query='';e.target.value='';listSites();return}
      if(e.key==='Enter'){
        e.preventDefault()
        const matches=panel.querySelectorAll<HTMLButtonElement>('.bag-sites button')
        if(matches.length===1)matches[0].click()
        else if(matches.length)matches[0].focus()
        return
      }
    }
    if(e.key!=='Tab')return
    const options=[...panel.querySelectorAll<HTMLElement>('button:enabled,input')]
    const at=options.indexOf(document.activeElement as HTMLElement)
    if(at<0||at===0&&e.shiftKey||at===options.length-1&&!e.shiftKey){
      e.preventDefault();options[e.shiftKey?options.length-1:0]?.focus()
    }
  },{signal})
  // Nearby supplies have their own affordance. Campus actions keep every key,
  // including ball return, the bell, boarding, and talking to a neighbour.
  hint.addEventListener('click',()=>input.onAction('mods-launch:campus.bag'),{signal})
  document.getElementById('game')!.append(layer)
  return {
    launch(){
      sync()
      current=nearby()
      tab=current?'near':'bag';selected='';query=''
      hint.hidden=true;panel.hidden=false
      hud.modModal(true)
      render();panel.focus({preventScroll:true})
      if(locked)notice('无法保存背包，本次物品将在离开后重置')
    },
    handle(action){
      if(panel.hidden)return false
      if(action==='escape'||action==='phone'||action==='dismiss')leave()
      return true
    },
    stop(){hide()},
    dispose(){
      controller.abort();clearTimeout(timer)
      hide();layer.remove()
      for(const {root} of models.values())root.removeFromParent()
      models.clear()
    },
    afterStep(events){
      if(events.length){
        const earned=earnKeepsake(day,events),refill=restock(day,events)
        if(earned.length||refill)save()
        if(earned.length)notice('已存入储物柜 · '+earned.join('、'))
        else if(refill)notice('校园食品和饮品已补充')
      }
      if(w.state.tick%15!==0)return
      const a=w.actor,d=plane(a.p,lastFoot);lastFoot=[...a.p]
      if(w.events.epoch!==epoch){epoch=w.events.epoch;return}
      if(!a.riding&&!a.seated&&a.grounded&&d>0&&d<1.8){
        day.distance+=d
        if(day.distance>=40){day.distance-=40;day.energy=Math.max(0,day.energy-1);save()}
      }
    },
    draw(dt){
      const roaming=panel.hidden&&input.active&&!hud.editing&&!v.transit?.active&&!v.phoneLens&&!v.cinema&&!input.replying()&&
        !w.challenge&&!w.state.football&&!w.state.training&&!w.state.badminton&&!w.actor.racket&&!w.actor.riding&&
        !w.actor.transition&&!w.movement?.ridingLocal?.()&&!w.passengerSeat&&!hud.phone.open&&!hud.worldMap.open
      const near=roaming?nearby():undefined
      hint.hidden=!near
      if(near&&hint.dataset.stash!==near.name){
        hint.dataset.stash=near.name
        hint.innerHTML=icon('open')+'<span>'+esc(near.name)+'</span>'+icon('chevron')
      }
      day.stashes.forEach((stash,i)=>{
        let model=models.get(i)
        const visible=dist(w.actor.p,stash.p)<60
        if(!model&&visible){
          model=chest(stash.p,stash.kind,stash.yaw)
          models.set(i,model);v.scene.add(model.root)
        }
        if(!model)return
        model.root.visible=visible
        if(visible)model.lid.rotation.x+=((current===stash||!Object.keys(stash.items).length?-1.23:0)-model.lid.rotation.x)*Math.min(dt*10,1)
      })
    },
    status(){return {visible:!panel.hidden,section:tab,near:nearby()?.name??null,everyday:structuredClone(day),persistent:!locked}}
  }
}
