// SPDX-License-Identifier: MIT
import {bottoms,shoes,trousers,sneakers,headwear,headColors,headColour,hairPin,tints,headNames} from '../systems/garments'
import {groups,cuts,clothIcon,hatIcon,comboIcon,loadStars,storeStars,type Group,lookKey,fromKey,keepPair,shoeIcon,trouserIcon} from './clothing'
import {modelAccept} from '../app/modelFiles'
import type {View} from '../view/scene'
import {initialPersona,outfits,wearing,masked,type Persona} from '../systems/persona'
import {Fitting} from '../view/fitting'
import {esc,ico,btn} from './icons'
type Wardrobe=Record<Persona['outfit'],string>
export const clothes:Wardrobe={home:'日常',court:'07 球衣',trail:'户外夹克',weave:'织跃',varsity:'榕荫校队',expedition:'岭野远行',
  scholar:'竹影书院',kapok:'木棉晴日',mist:'湖雾连帽',sprig:'新叶棒球衫',relay:'藏青运动衫',pine:'松青短袖'}
const flight:Wardrobe={...clothes,home:'滑行服',court:'竞速服',trail:'山地风衣'}
export const colors:Wardrobe={
  home:'#ede5cd',court:'#146b5b',trail:'#d6532b',
  weave:'linear-gradient(130deg,#273845 47%,#efaf43 48% 57%,#204a56 58%)',
  varsity:'linear-gradient(125deg,#f7e8cc 29%,#792538 30% 84%,#d99742 85%)',
  expedition:'linear-gradient(135deg,#b35932 24%,#cfb078 25% 62%,#495847 63%)',
  scholar:'linear-gradient(135deg,#ebf0f1 28%,#245448 29% 61%,#8ba47f 62% 79%,#cab58f 80%)',
  kapok:'linear-gradient(120deg,#b84231 39%,#f7e8c6 40% 58%,#253b52 59%)',
  mist:'linear-gradient(155deg,#90a7ca 51%,#e6e6df 52% 62%,#525947 63%)',
  sprig:'linear-gradient(130deg,#dbccb3 25%,#80856b 26% 66%,#f1d596 67% 73%,#777c62 74%)',
  pine:'linear-gradient(128deg,#275154 54%,#2d2421 54% 62%,#28364d 62%)',
  relay:'linear-gradient(130deg,#313448 43%,#eadcc5 44% 51%,#313448 52%)'
}
export const modelNames={human:'学生',kite:'飞梭',custom:'本地角色'}
type Page='models'|'closet'|'powers'
// Keep the action IDs in older phone shortcuts and replays valid.
const action=(id:Persona['outfit'])=>id==='home'?'campus':id==='court'?'sport':id
const suited=(p:Persona)=>p.model==='human'&&p.outfit==='weave'&&p.reel&&masked(p)
export function studioPage(atelier?:boolean,mode:Page=atelier===undefined?'models':'closet'){
  return '<div class="studio studio-'+mode+'">'+
    '<div class="mannequin"><canvas class="model-stage" aria-label="拖动或按方向键旋转角色" tabindex="0"></canvas>'+
    '<div class="fitting-tools">'+btn('turn-body','axes','转动角色')+btn('fit-body','expand','查看细节')+
    (mode==='closet'?btn('shuffle-outfit','shuffle','换一件'):'')+'</div>'+
    (mode==='closet'?'<div class="studio-shortcuts">'+(atelier?btn('atelier','adjust','人物工坊','<span>捏脸</span>'):'')+
      '<button data-action="swap-pin" hidden>换边</button></div>':'')+
    '<span class="model-state" role="status"></span></div>'+
    '<div class="dresser"><div class="garments"></div><div class="equipment"></div>'+
    '<div class="hood-style"></div><div class="choice"></div><div class="wardrobe-response" role="status"></div>'+
    '<input type="file" accept="'+modelAccept+'" multiple id="body-file" hidden>'+
    '<div class="fitting-pair"><div class="selection-title"></div><button class="wear" data-action="wear">应用</button></div></div></div>'
}
export class Studio{
  hasAtelier=false
  private collection:Group='套装'
  private readonly stars=loadStars()
  private picks(p:Persona){
    const kit=p.model==='kite'?flight:clothes
    const type=this.collection
    const item=(key:string,title:string,icon:string,chosen:boolean)=>({key,title,icon,chosen})
    if(p.model==='human'){
      if(type==='下装')return bottoms.map(b=>item('bottom:'+b,trousers[b].name,trouserIcon(b),(p.bottom??'match')===b))
      if(type==='鞋履')return shoes.map(s=>item('shoes:'+s,sneakers[s].name,shoeIcon(s),(p.shoes??'match')===s))
    }
    if(p.model==='human'&&type==='头饰')return headwear.map(id=>
      item('hat:'+id,headNames[id],hatIcon(id,p.headColor),(p.headwear??'auto')===id))
    if(type==='收藏')return [...this.stars].reverse().flatMap(id=>{
      const c=fromKey(id)!
      if((c.bottom||c.shoes||c.headwear)&&p.model!=='human')return []
      return [item('ensemble:'+id,kit[c.outfit],comboIcon(c),id===lookKey(p))]
    })
    const upper=type==='上衣'
    return outfits.filter(key=>key!=='weave'||p.outfit==='weave').map(key=>
      item((upper?'top:':'outfit:')+action(key),kit[key],clothIcon(key),p.outfit===key&&(upper||!p.bottom&&!p.shoes)))
  }
  private rackHTML(p:Persona){
    const list=this.picks(p)
    return '<div class="look-filter">'+groups.map((g,i)=>p.model==='human'||g==='套装'||g==='收藏'?
      '<button data-action="collection:'+i+'" aria-pressed="'+(this.collection===g)+'">'+g+'</button>':'').join('')+
      '</div><div class="swatches">'+(list.map(o=>
      '<button data-action="'+esc(o.key)+'" aria-label="'+esc(o.title)+'" aria-pressed="'+o.chosen+'">'+
      '<i>'+o.icon+'</i><span>'+esc(o.title)+'</span></button>').join('')||
      '<span class="no-stars">选好搭配后，点爱心收藏整套</span>')+'</div>'
  }
  private rail(unit:HTMLElement,p:Persona){
    const rail=unit.querySelector<HTMLElement>('.swatches')
    const title=unit.querySelector<HTMLElement>('.selection-title')!
    const closet=this.mode==='closet',native=p.model!=='custom'
    const hat=p.headwear??'auto',tint=headColour(p),customHat=hat!=='none'&&hat!=='auto'
    const hats=this.collection==='头饰'
    const surface=unit.querySelector<HTMLElement>('.mannequin')!
    const row=surface.querySelector<HTMLElement>('.swatch-colors')??surface.appendChild(document.createElement('div'))
    row.className='swatch-colors'
    row.innerHTML=hats&&customHat?headColors.map(id=>'<button data-action="head-color:'+id+
      '" style="--swatch:'+tints[id].base+'" aria-label="'+tints[id].name+'" title="'+tints[id].name+'" aria-pressed="'+(tint===id)+'"></button>').join(''):''
    const pin=surface.querySelector<HTMLButtonElement>('[data-action=swap-pin]')
    const atelier=surface.querySelector<HTMLButtonElement>('[data-action=atelier]')
    if(pin){
      pin.hidden=!hats||!hairPin(hat)
      pin.title=p.pinSide==='left'?'戴到右侧':'戴到左侧'
      pin.setAttribute('aria-label',pin.title)
      if(atelier)atelier.hidden=!pin.hidden
    }
    const location=hairPin(hat)?(p.pinSide==='left'?' · 左侧':' · 右侧'):''
    const item=hats?{name:headNames[hat],detail:customHat?tints[tint].name+location:'头饰'}:this.collection==='下装'?trousers[p.bottom??'match']:this.collection==='鞋履'?sneakers[p.shoes??'match']:undefined
    const name=item?.name??(native?(p.model==='kite'?flight:clothes)[p.outfit]:this.style(p))
    const parts=[customHat&&headNames[hat],p.bottom&&trousers[p.bottom].name,p.shoes&&sneakers[p.shoes].name].filter(Boolean)
    const detail=item?.detail??(parts.length?parts.join(' · '):native?cuts[p.outfit].fabric:this.name(p))
    const star=this.stars.has(lookKey(p))
    title.innerHTML=closet?'<div><b>'+esc(name)+'</b><small>'+esc(detail)+'</small></div>'+
      (native?'<button data-action="star-outfit" aria-pressed="'+star+'" aria-label="'+
        (star?'移出收藏':'收藏这套')+'">'+ico('heart')+'</button>':''):''
    const pick=rail?.querySelector<HTMLElement>('[aria-pressed=true]')
    if(rail&&pick)rail.scrollLeft=pick.offsetLeft-(rail.clientWidth-pick.clientWidth)*.5
    const shuffle=unit.querySelector<HTMLButtonElement>('[data-action=shuffle-outfit]')
    if(shuffle)shuffle.hidden=!native||!rail?.querySelector('[aria-pressed=false]')
  }
  private previous?:Persona
  private epoch=-1
  private fitting?:Fitting
  private revision=0
  private staged=false
  private host?:HTMLElement
  draft?:Persona
  mode?:Page
  constructor(private view:View){}
  name(p:Persona=initialPersona){
    return this.view.wardrobe.cast?.find(p.asset)?.actor.name??this.view.wardrobe.entries.find(x=>x.id===p.asset)?.name??modelNames[p.model]
  }
  style(p:Persona=initialPersona){
    return this.view.wardrobe.cast?.find(p.asset)?.look.name??(p.model==='custom'?'随模型':clothes[p.outfit])
  }
  mount(panel:HTMLElement,mode:Page){
    this.dispose(false)
    const unit=this.host=panel.querySelector<HTMLElement>('.studio')!
    this.mode=mode
    const epoch=this.view.w.events.epoch
    if(epoch!==this.epoch){this.previous=undefined;this.epoch=epoch}
    const {appearance,playerPortrait=this.view.movementDefault}=this.view.w.state
    this.collection='套装'
    unit.addEventListener('wheel',e=>{
      const rail=(e.target as Element)?.closest<HTMLElement>('.swatches')
      if(!rail||!e.deltaY||Math.abs(e.deltaY)<Math.abs(e.deltaX)||rail.scrollWidth<=rail.clientWidth)return
      e.preventDefault()
      rail.scrollLeft+=e.deltaY*(e.deltaMode===1?19:1)
    },{passive:false})
    unit.addEventListener('keydown',e=>{
      const current=(e.target as Element)?.closest<HTMLButtonElement>('.swatches button,.look-filter button')
      if(!current||!['ArrowLeft','ArrowRight'].includes(e.code))return
      const next=e.code==='ArrowRight'?current.nextElementSibling:current.previousElementSibling
      e.preventDefault()
      if(next instanceof HTMLButtonElement){next.focus({preventScroll:true});next.click()}
    })
    this.draft??={...appearance??initialPersona}
    if(!appearance&&this.draft.outfit==='home'&&playerPortrait&&playerPortrait.attire!=='authored'&&outfits.includes(playerPortrait.attire))this.draft.outfit=playerPortrait.attire
    const file=unit.querySelector<HTMLInputElement>('#body-file')!
    file.addEventListener('change',async ()=>{
      const [item,...companions]=Array.from(file.files??[]);file.value=''
      if(!item)return
      const ticket=++this.revision
      const prior=this.staged
      this.pending('正在检查角色')
      try{
        const profile=await this.view.wardrobe.add(item,companions)
        if(ticket!==this.revision)return
        await this.set({model:'custom',asset:profile.id})
      }catch(error){if(ticket===this.revision){this.staged=prior;this.reject(error)}}
    })
    this.fitting=new Fitting(this.view.renderer,this.view.wardrobe,unit.querySelector('canvas')!)
    void this.set({})
  }
  private pending(message:string){
    this.staged=false
    this.host!.querySelector('.model-state')!.textContent=message
    this.host!.querySelector<HTMLButtonElement>('.wear')!.disabled=true
  }
  private reject(error:unknown){
    this.host!.querySelector('.model-state')!.textContent=''
    const response=this.host!.querySelector<HTMLElement>('.wardrobe-response')!
    response.classList.add('error')
    response.textContent=error instanceof Error&&/[\u4e00-\u9fff]/.test(error.message)?error.message:'无法读取模型，请一起选择模型与对应贴图。'
    if(this.staged)this.host!.querySelector<HTMLButtonElement>('.wear')!.disabled=false
  }
  get selection(){return this.staged?this.draft:undefined}
  input(name:string,id:string){
    if(!this.host||!this.fitting||!this.draft)return false
    switch(name){
      case 'collection':case 'star-outfit':{
        if(this.mode!=='closet'||this.draft.model==='custom')return false
        const p=this.draft
        if(name==='collection'){
          this.collection=groups[Number(id)]??'套装'
          const zoomed=this.fitting.region(this.collection==='下装'?'legs':this.collection==='鞋履'?'feet':this.collection==='头饰'?'head':'body',p.pinSide==='left')
          const zoom=this.host.querySelector<HTMLButtonElement>('[data-action="fit-body"]')!
          zoom.innerHTML=ico(zoomed?'min':'expand');zoom.setAttribute('aria-label',zoom.title=zoomed?'查看全身':'查看细节')
        }else{
          const key=lookKey(p)
          if(this.stars.has(key))this.stars.delete(key)
          else this.stars.add(key)
          storeStars(this.stars)
        }
        this.host.querySelector('.garments')!.innerHTML=this.rackHTML(p)
        this.rail(this.host,p)
        const button=this.host.querySelector<HTMLButtonElement>(name==='collection'?'[data-action="collection:'+id+'"]':'[data-action=star-outfit]')
        button?.focus({preventScroll:true})
        this.host.dispatchEvent(new Event('previewpaint',{bubbles:true}))
        break
      }
      case 'shuffle-outfit':{
        const list=this.picks(this.draft).filter(o=>!o.chosen)
        if(list.length){
          const [kind,value]=list[Math.floor(Math.random()*list.length)].key.split(':')
          this.input(kind,value)
        }
        break
      }
      case 'turn-body':this.fitting.rotate(1);break
      case 'fit-body':{
        const close=this.fitting.zoom(),btn=this.host.querySelector<HTMLButtonElement>('[data-action="fit-body"]')!
        btn.innerHTML=ico(close?'min':'expand');btn.setAttribute('aria-label',btn.title=close?'查看全身':'查看细节')
        break
      }
      case 'select-body':
        if(id==='human'||id==='kite')void this.set({model:id})
        else if(this.view.wardrobe.cast?.find(id)||this.view.wardrobe.entries.some(x=>x.id===id))void this.set({model:'custom',asset:id})
        break
      case 'import-body':this.host.querySelector<HTMLInputElement>('#body-file')!.click();break
      case 'weave-kit':
        if(suited(this.draft)){
          const active=this.view.w.state.appearance
          void this.set({},this.previous??(active&&!suited(active)?active:initialPersona))
        }else{
          this.previous={...this.draft}
          void this.set({model:'human',outfit:'weave',reel:true,mask:true})
        }
        break
      case 'swap-pin':{
        if(!hairPin(this.draft.headwear)||this.collection!=='头饰')return false
        const side=this.draft.pinSide==='left'?'right':'left'
        this.fitting.facePin(side==='left')
        void this.set({pinSide:side});break
      }
      case 'hat':{
        const hat=headwear.find(h=>h===id)
        if(!hat||this.draft.model!=='human')return false
        if(hairPin(hat)&&!hairPin(this.draft.headwear))this.fitting.facePin(false)
        void this.set({headwear:hat,...this.draft.headColor&&{headColor:this.draft.headColor}})
        break
      }
      case 'head-color':{
        const tint=headColors.find(c=>c===id)
        if(!tint||!this.draft.headwear||this.draft.headwear==='none')return false
        void this.set({headColor:tint});break
      }
      case 'bottom':case 'shoes':{
        if(this.draft.model!=='human')return false
        const bottom=bottoms.find(x=>x===id),pair=shoes.find(x=>x===id)
        if(name==='bottom'&&bottom)void this.set({bottom})
        else if(name==='shoes'&&pair)void this.set({shoes:pair})
        else return false
        break
      }
      case 'ensemble':{
        const look=fromKey(id)
        if(!look||!this.stars.has(id))return false
        void this.set(this.draft.model==='human'?{headwear:'auto',...look}:look);break
      }
      case 'outfit':case 'top':{
        const outfit=outfits.find(key=>key===id||action(key)===id)
        if(!outfit)return false
        if(name==='top'&&outfit===this.draft.outfit)break
        void this.set({outfit,...name==='top'&&keepPair(this.draft)});break
      }
      case 'hood':if(id==='silk'||id==='visor')void this.set({maskStyle:id,mask:true});break
      case 'equip-mask':void this.set({mask:!masked(this.draft)});break
      case 'equip-line':if(!this.view.w.tetherEnabled)return false;void this.set({reel:!this.draft.reel});break
      default:return false
    }
    return true
  }
  private async set(change:Partial<Persona>,restore?:Persona){
    const ticket=++this.revision,unit=this.host!,models=this.mode==='models',powers=this.mode==='powers'
    const enabled=this.view.w.tetherEnabled
    const p=this.draft=restore?{...restore}:wearing(this.draft,change)
    if(powers&&!unit.querySelector('[data-action="weave-kit"]'))
      unit.querySelector('.garments')!.innerHTML=btn('weave-kit','mask','织跃套装','<span>织跃套装</span>')
    const quick=unit.querySelector<HTMLButtonElement>('[data-action="weave-kit"]')
    if(quick){
      const on=suited(p),active=this.view.w.state.appearance
      const label=on?(this.previous||active&&!suited(active)?'换回原装':'换回日常'):'织跃套装'
      quick.title=label;quick.setAttribute('aria-label',label)
      quick.setAttribute('aria-pressed',String(on))
      quick.innerHTML=ico(on?'undo':'mask')+'<span>'+label+'</span>'
    }
    const custom=this.view.wardrobe.entries.find(x=>x.id===p.asset)
    const option=(id:string,title:string,subtitle:string,yes:boolean)=>
      '<button data-action="select-body:'+id+'" aria-pressed="'+yes+'">'+
      '<span><b>'+esc(title)+'</b><small>'+esc(subtitle)+'</small></span>'+ico(yes?'check':'more')+'</button>'
    const garments=unit.querySelector<HTMLElement>('.garments')!
    const cast=this.view.wardrobe.cast,selected=cast?.find(p.asset)
    const cards=cast?.list.map(row=>{
      const chosen=selected?.actor===row
      const asset=chosen?selected.look.asset:row.clothes[0].asset
      return '<button data-action="select-body:'+asset+'" data-performer="'+esc(row.id)+'" aria-pressed="'+chosen+'">'+
        '<img alt="" src="'+esc(row.thumb??'')+'"><span>'+esc(row.name)+'</span>'+(chosen?ico('check'):'')+'</button>'
    }).join('')
    const jackets=selected?.actor.clothes.map(o=>{
      const on=selected.look===o
      return '<button data-action="select-body:'+o.asset+'" data-garment="'+esc(o.id)+'" aria-pressed="'+on+'">'+
        '<img alt="" src="'+esc(o.thumb??'')+'"><span>'+esc(o.name)+'</span>'+(on?ico('check'):'')+'</button>'
    }).join('')
    const choices=models?
      (cards?'<div class="cast-picks">'+cards+'</div>':'')+
      '<div class="built">'+option('human','学生','校园日常',p.model==='human')+
      option('kite','飞梭',enabled?'飞索装备':'滑行服',p.model==='kite')+'</div>'+
      '<div class="library">'+this.view.wardrobe.entries.map(x=>option(x.id,x.name,x.title,x.id===p.asset)).join('')+'</div>'+
      (this.view.wardrobe.canImport?btn('import-body','load','导入本地角色','<span>导入本地角色</span><small>GLB · VRM · FBX · OBJ · MMD</small>','import-body'):''):
      (jackets?'<div class="cast-picks tops">'+jackets+'</div>':p.model==='custom'?'<p>这件服装随模型导入。选择内置角色可试穿校内服装。</p>':
        this.rackHTML(p))
    const active=document.activeElement as HTMLElement
    const focus=unit.contains(active)?active?.dataset.action:null
    const scrolled=garments.querySelector<HTMLElement>('.library')?.scrollTop??0
    if(!powers)garments.innerHTML=choices
    this.rail(unit,p)
    if(scrolled&&!change.asset){const list=garments.querySelector<HTMLElement>('.library');if(list)list.scrollTop=scrolled}
    if(powers)unit.querySelector('.equipment')!.innerHTML=(enabled?
      '<button role="switch" aria-checked="'+p.reel+'" data-action="equip-line">'+
        ico('ride')+'<span>腕部飞索</span><i></i></button>':
      '<button data-action="mods-detail:campus.tether" aria-label="在应用空间查看双腕飞索">'+
        ico('ride')+'<span>双腕飞索</span>'+ico('more')+'</button>')+
      (p.model==='human'?'<button role="switch" aria-checked="'+masked(p)+'" data-action="equip-mask">'+
        ico('mask')+'<span>全脸面罩</span><i></i></button>':'')
    if(powers)unit.querySelector('.hood-style')!.innerHTML=masked(p)?
      '<button aria-pressed="'+(p.maskStyle!=='visor')+'" data-action="hood:silk">织网眼片</button>'+
      '<button aria-pressed="'+(p.maskStyle==='visor')+'" data-action="hood:visor">弧面风镜</button>':''
    if(!powers)unit.querySelector('.choice')!.innerHTML=btn(models?'closet':'models',models?'shirt':'person',models?'试穿服装':'更换人物',
      '<span>'+esc(models?'试穿服装':'更换人物')+'</span><small>'+esc(models?this.style(p):this.name(p))+'</small>'+ico('more'))+
      (!models&&this.view.w.actor.helmet?btn('stow','garage','收起头盔','收起头盔'):'')
    const response=unit.querySelector<HTMLElement>('.wardrobe-response')!
    response.classList.remove('error')
    response.textContent=[powers&&enabled&&p.reel?(this.view.compact?'左右索可同时牵引，松手放线。':'左右键各控制一只手，按住牵引，松开脱离。按住 Q 时可用空格连续接索。'):'',
      custom?.kind==='rigid'?'未识别出可驱动的人形，仅整体跟随。':'',selected?'':models&&custom?(custom.stored?'模型保留在本机。':'仅本次可用。'):''].filter(Boolean).join('')
    if(focus)unit.querySelector<HTMLButtonElement>('[data-action="'+CSS.escape(focus)+'"]')?.focus({preventScroll:true})
    this.pending('试装中')
    try{
      await this.fitting!.show(enabled||!p.reel?p:{...p,reel:false},model=>this.view.fitStudent(model,this.view.w.state.playerPortrait??this.view.movementDefault))
      if(ticket!==this.revision)return
      unit.querySelector('.model-state')!.textContent=''
      const apply=unit.querySelector<HTMLButtonElement>('.wear')!
      apply.disabled=false;apply.textContent=models?'使用此角色':powers?'应用装备':'穿上'
      this.staged=true
    }catch(error){
      if(ticket===this.revision)this.reject(error)
    }
  }
  dispose(discard=true){
    this.revision++;this.staged=false
    if(discard)this.draft=undefined
    this.fitting?.dispose();this.fitting=undefined;this.host=undefined;this.mode=undefined
  }
}
