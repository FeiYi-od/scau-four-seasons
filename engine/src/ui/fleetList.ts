// SPDX-License-Identifier: MIT
import type {World} from '../kernel/world'
import type {View} from '../view/scene'
import {fleetLimits,vehicleDirectory,type VehicleFilter} from '../systems/vehicleDirectory'
import {Showroom} from '../view/vehicle/showroom'
import {distance,esc,ico} from './icons'

const filters={all:'全部',bike:'两轮',car:'汽车',bus:'校巴',cart:'推车',recent:'用过的'}
type Filter=keyof typeof filters
const count=24
export class FleetList{
  private text=''
  private scope:Filter='all'
  private skip=0
  private top=0
  private preview=new Map<string,HTMLCanvasElement>()
  private watch?:IntersectionObserver
  private pending=0
  private panel?:HTMLElement
  constructor(private w:World,private view:View){}
  reset(){this.text='';this.scope='all';this.skip=0;this.top=0}
  dispose(){
    const scroller=this.panel?.querySelector<HTMLElement>('.fleet-results')
    if(scroller)this.top=scroller.scrollTop
    this.panel=undefined
    this.watch?.disconnect();this.watch=undefined
    cancelAnimationFrame(this.pending);this.pending=0
  }
  html(){
    return '<section class="fleet-directory"><label class="fleet-search">'+ico('search')+
      '<input type="search" id="ride-search" maxlength="'+fleetLimits.text+'" aria-label="搜索车辆" autocomplete="off" enterkeyhint="search" placeholder="车号、车型或地点" value="'+esc(this.text)+'"></label>'+
      '<div role="group" class="fleet-filter" aria-label="选择车型或记录">'+Object.entries(filters).map(([key,label])=>
        '<button type="button" data-scope="'+key+'" aria-pressed="'+(this.scope===key)+'">'+label+'</button>').join('')+'</div>'+
      '<div class="fleet-summary" aria-live="polite"></div>'+
      '<div class="fleet-results" role="region" aria-label="车辆列表"></div></section>'
  }
  mount(panel:HTMLElement,selected?:string){
    this.panel=panel
    const query=vehicleDirectory(this.w)
    const box=panel.querySelector<HTMLElement>('.fleet-results')!
    const header=panel.querySelector<HTMLElement>('.fleet-summary')!
    const input=panel.querySelector<HTMLInputElement>('#ride-search')!
    const buttons=[...panel.querySelectorAll<HTMLButtonElement>('.fleet-filter button')]
    const visible=new Set<HTMLCanvasElement>()
    // Paint a single low-resolution still per real GLB, not one live
    // WebGL scene per parked unit. Never block search to bake the fleet.
    const paint=()=>{
      this.pending=0
      let rendered=false
      for(const c of visible){
        if(!c.isConnected){visible.delete(c);continue}
        const asset=c.dataset.asset!
        const saved=this.preview.get(asset)
        if(saved){
          c.width=saved.width;c.height=saved.height
          c.getContext('2d')!.drawImage(saved,0,0)
        }else if(rendered)continue
        else{
          const id=c.dataset.host!
          if(!c.clientWidth||!c.clientHeight)continue
          const room=new Showroom(this.view,c,id,true)
          room.dispose()
          rendered=true
          const still=document.createElement('canvas')
          still.width=c.width;still.height=c.height
          still.getContext('2d')!.drawImage(c,0,0)
          if(this.preview.size>=24)this.preview.delete(this.preview.keys().next().value!)
          this.preview.set(asset,still)
        }
        c.dataset.ready='1';visible.delete(c);this.watch?.unobserve(c)
      }
      if(visible.size)this.pending=requestAnimationFrame(paint)
    }
    const watch=this.watch=new IntersectionObserver(entries=>{
      if(this.watch!==watch)return
      for(const entry of entries){
        const c=entry.target as HTMLCanvasElement
        if(entry.isIntersecting&&!c.dataset.ready)visible.add(c)
        else visible.delete(c)
      }
      if(!this.pending&&visible.size)this.pending=requestAnimationFrame(paint)
    },{root:box,rootMargin:'85px'})
    let total=0
    const render=(extend=false,restore=false)=>{
      const recent=this.scope==='recent'
      const kind:VehicleFilter['kind']=this.scope==='all'||this.scope==='recent'?undefined:this.scope
      const offset=extend?this.skip:0
      const result=query({text:this.text,kind,recent,offset,limit:restore?Math.max(count,Math.min(fleetLimits.items,this.skip)):count})
      total=result.matched
      if(!extend){
        visible.clear();watch.disconnect();box.replaceChildren()
        header.innerHTML='<span>'+(recent?'最近使用':'离我最近')+'</span><span>'+total+' 辆</span>'
        for(const b of buttons)b.setAttribute('aria-pressed',String(b.dataset.scope===this.scope))
      }
      box.querySelector('.fleet-more')?.remove()
      const rows=result.items.map(v=>{
        const location=[v.model&&v.model.name!==v.name&&!v.name.startsWith(v.model.name+' · ')?v.model.name:'',v.address.name,v.address.name===v.address.region?'':v.address.region].filter(Boolean)
        const state=v.state==='riding'?v.kind==='cart'?'推行中':'使用中':v.state==='fallen'?'已倒地':v.state==='tipping'?'滑动中':v.state==='righting'?'扶起中':v.marked?'导航中':v.state==='coasting'?'滑行中':v.state==='transfer'?'接近中':''
        const picture=v.asset?'<canvas data-asset="'+esc(v.asset)+'" data-host="'+esc(v.id)+'" aria-hidden="true"></canvas>':ico(v.kind)
        return '<button type="button" class="fleet-result" data-action="unit:'+esc(v.id)+'" aria-current="'+(v.id===selected)+'">'+
          '<span class="fleet-model">'+picture+'</span><span><b>'+esc(v.name)+'</b><small>'+esc(location.join(' · '))+
          '</small></span><em>'+(state||distance(v.distance))+'</em>'+ico('more')+'</button>'
      }).join('')
      this.skip=offset+result.items.length
      const more=this.skip<total?'<button type="button" class="fleet-more">更多车辆</button>':''
      const empty=recent&&!this.text.trim()?'还没有用过车':'没有匹配的车辆'
      box.insertAdjacentHTML('beforeend',rows+more+(total?'':'<p class="fleet-empty">'+empty+'</p>'))
      for(const c of box.querySelectorAll<HTMLCanvasElement>('canvas:not([data-ready])'))watch.observe(c)
      if(!extend)box.scrollTop=restore?this.top:0
      box.dispatchEvent(new Event('fleetpaint',{bubbles:true}))
      box.querySelector('.fleet-more')?.addEventListener('click',()=>{
        const start=this.skip
        render(true)
        box.querySelectorAll<HTMLButtonElement>('.fleet-result')[start]?.focus()
      })
    }
    input.addEventListener('input',()=>{this.text=input.value;render()})
    input.addEventListener('keydown',e=>{
      if(e.isComposing)return
      if(e.key==='Enter'||e.key==='ArrowDown'){
        e.preventDefault()
        const first=box.querySelector<HTMLButtonElement>('.fleet-result')
        if(e.key==='Enter')first?.click()
        else first?.focus()
      }
    })
    box.addEventListener('keydown',e=>{
      if(e.key!=='ArrowDown'&&e.key!=='ArrowUp')return
      const target=e.target as HTMLElement
      if(!target.matches('.fleet-result'))return
      e.preventDefault()
      if(e.key==='ArrowDown'&&target.nextElementSibling?.matches('.fleet-more'))render(true)
      const next=e.key==='ArrowDown'?target.nextElementSibling:target.previousElementSibling??input
      if(next instanceof HTMLElement)next.focus()
    })
    box.addEventListener('scroll',()=>{
      if(box.isConnected&&this.skip<total&&box.scrollHeight-box.clientHeight-box.scrollTop<160)render(true)
    },{passive:true})
    for(const b of buttons)b.addEventListener('click',()=>{
      this.scope=b.dataset.scope as Filter
      render()
    })
    render(false,true)
  }
}
