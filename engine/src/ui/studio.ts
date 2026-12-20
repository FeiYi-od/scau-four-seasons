// SPDX-License-Identifier: MIT
import {modelAccept} from '../app/modelFiles'
import type {View} from '../view/scene'
import {initialPersona,outfits,wearing,masked,type Persona} from '../systems/persona'
import {Fitting} from '../view/fitting'
import {esc,ico,btn} from './icons'
type Wardrobe=Record<Persona['outfit'],string>
export const clothes:Wardrobe={home:'日常',court:'07 球衣',trail:'户外夹克',weave:'织跃',varsity:'榕荫校队',expedition:'岭野远行',
  scholar:'竹影书院',kapok:'木棉晴日',mist:'湖雾连帽',sprig:'新叶棒球衫',relay:'藏青运动衫',pine:'松青短袖'}
// Narrow cases show the cut, while the full catalogue name remains
// available to assistive technology and the in-world phone texture.
function swatchName(name:string){
  const label=esc(name),short=esc(name.length>4?name.slice(-3):name)
  return '<span class="swatch-name" data-cut="'+short+'">'+label+'</span>'
}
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
const flightColors:Wardrobe={...colors,home:'#21b4b2',court:'#eee7d5',trail:'#0d464a'}
export const modelNames={human:'学生',kite:'飞梭',custom:'本地角色'}
type Page='models'|'closet'
// Keep the action IDs in older phone shortcuts and replays valid.
const action=(id:Persona['outfit'])=>id==='home'?'campus':id==='court'?'sport':id
const suited=(p:Persona)=>p.model==='human'&&p.outfit==='weave'&&p.reel&&masked(p)
export function studioPage(atelier?:boolean){
  return '<div class="studio">'+
    '<div class="mannequin"><canvas class="model-stage" aria-label="拖动或按方向键旋转角色" tabindex="0"></canvas>'+
    btn('turn-body','axes','转动角色')+btn('fit-body','expand','查看细节')+
    (atelier!==undefined?'<div class="studio-shortcuts">'+
      (atelier?btn('atelier','adjust','人物工坊','<span>人物工坊</span>'):'')+
      btn('weave-kit','mask','织跃套装','<span>织跃套装</span>')+'</div>':'')+
    '<span class="model-state" role="status"></span></div>'+
    '<div class="dresser"><div class="garments"></div><div class="equipment"></div>'+
    '<div class="hood-style"></div><div class="choice"></div><div class="wardrobe-response" role="status"></div>'+
    '<input type="file" accept="'+modelAccept+'" multiple id="body-file" hidden>'+
    '<button class="wear" data-action="wear">应用</button></div></div>'
}
export class Studio{
  hasAtelier=false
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
    this.draft??={...this.view.w.state.appearance??initialPersona}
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
      case 'outfit':{
        const outfit=outfits.find(key=>key===id||action(key)===id)
        if(!outfit)return false
        void this.set({outfit});break
      }
      case 'hood':if(id==='silk'||id==='visor')void this.set({maskStyle:id,mask:true});break
      case 'equip-mask':void this.set({mask:!masked(this.draft)});break
      case 'equip-line':void this.set({reel:!this.draft.reel});break
      default:return false
    }
    return true
  }
  private async set(change:Partial<Persona>,restore?:Persona){
    const ticket=++this.revision,unit=this.host!,models=this.mode==='models'
    const p=this.draft=restore?{...restore}:wearing(this.draft,change)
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
      option('kite','飞梭','飞索装备',p.model==='kite')+'</div>'+
      '<div class="library">'+this.view.wardrobe.entries.map(x=>option(x.id,x.name,x.title,x.id===p.asset)).join('')+'</div>'+
      (this.view.wardrobe.canImport?btn('import-body','load','导入本地角色','<span>导入本地角色</span><small>GLB · VRM · FBX · OBJ · MMD</small>','import-body'):''):
      (jackets?'<div class="cast-picks tops">'+jackets+'</div>':p.model==='custom'?'<p>这件服装随模型导入。选择内置角色可试穿校内服装。</p>':
        '<div class="swatches">'+outfits.map(key=>
          '<button data-action="outfit:'+action(key)+'" aria-label="'+esc((p.model==='kite'?flight:clothes)[key])+'" aria-pressed="'+(p.outfit===key)+'">'+
          '<i style="background:'+(p.model==='kite'?flightColors:colors)[key]+'">'+(p.outfit===key?ico('check'):'')+'</i>'+
          swatchName((p.model==='kite'?flight:clothes)[key])+'</button>').join('')+'</div>')
    const active=document.activeElement as HTMLElement
    const focus=unit.contains(active)?active?.dataset.action:null
    const scrolled=garments.querySelector<HTMLElement>('.library')?.scrollTop??0
    garments.innerHTML=choices
    if(scrolled&&!change.asset){const list=garments.querySelector<HTMLElement>('.library');if(list)list.scrollTop=scrolled}
    unit.querySelector('.equipment')!.innerHTML='<button role="switch" aria-checked="'+p.reel+'" data-action="equip-line">'+
      ico('ride')+'<span>腕部飞索</span><i></i></button>'+
      (p.model==='human'?'<button role="switch" aria-checked="'+masked(p)+'" data-action="equip-mask">'+
        ico('mask')+'<span>全脸面罩</span><i></i></button>':'')
    unit.querySelector('.hood-style')!.innerHTML=masked(p)?
      '<button aria-pressed="'+(p.maskStyle!=='visor')+'" data-action="hood:silk">织网眼片</button>'+
      '<button aria-pressed="'+(p.maskStyle==='visor')+'" data-action="hood:visor">弧面风镜</button>':''
    unit.querySelector('.choice')!.innerHTML=btn(models?'closet':'models',models?'shirt':'person',models?'试穿服装':'更换人物',
      '<span>'+esc(models?'试穿服装':'更换人物')+'</span><small>'+esc(models?this.style(p):this.name(p))+'</small>'+ico('more'))+
      (!models&&this.view.w.actor.helmet?btn('stow','garage','收起头盔','收起头盔'):'')
    const response=unit.querySelector<HTMLElement>('.wardrobe-response')!
    response.classList.remove('error')
    response.textContent=[p.reel?(this.view.compact?'左右索可同时牵引，松手放线。':'左右键各控制一只手，按住牵引，松开脱离。按住 Q 时可用空格连续接索。'):'',
      custom?.kind==='rigid'?'未识别出可驱动的人形，仅整体跟随。':'',selected?'':models&&custom?(custom.stored?'模型保留在本机。':'仅本次可用。'):''].filter(Boolean).join('')
    if(focus)unit.querySelector<HTMLButtonElement>('[data-action="'+CSS.escape(focus)+'"]')?.focus({preventScroll:true})
    this.pending('试装中')
    try{
      await this.fitting!.show(p,model=>this.view.fitStudent(model,this.view.w.state.playerPortrait))
      if(ticket!==this.revision)return
      unit.querySelector('.model-state')!.textContent=''
      const apply=unit.querySelector<HTMLButtonElement>('.wear')!
      apply.disabled=false;apply.textContent=models?'使用此角色':'换好出发'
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
