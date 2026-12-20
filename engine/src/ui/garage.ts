// SPDX-License-Identifier: MIT
import {journey,nextStation,stopAt} from '../systems/shuttleService'
import {vehicleKind} from '../systems/vehicleDirectory'
import type {World} from '../kernel/world'
import type {View} from '../view/scene'
import {Showroom} from '../view/vehicle/showroom'
import {dist} from '../kernel/math'
import {btn,distance,esc,ico} from './icons'
import {pill} from './controls'

// Run on opening the garage only. A ride can move far from its authored
// station. Read live bodies without opening terrain or probing every door.
function localRide(w:World){
  let best:string|undefined,latest=-1,range=Infinity
  for(const {id} of w.rides){
    const v=w.state.vehicles[id]
    if(!v||v.fall||v.coast||!w.physics.object(id)?.isEnabled())continue
    const used=v.lastUsed??-1
    if(used<latest)continue
    const d=dist(w.actor.p,w.position(id))
    if(!Number.isFinite(d))continue
    if(used>latest||d<range||d===range&&best&&id<best){
      best=id;latest=used;range=d
    }
  }
  return best
}

/** Device-local selection. An idle preview never requests a summon, pins
 * a location or changes which vehicle will be approached on foot. */
export class Garage{
  private selected?:string
  private picked?:string
  get current(){return this.selected}
  private room?:Showroom
  constructor(private w:World,private view:View){}
  open(id?:string){
    const w=this.w,a=w.actor
    const vehicle=(k?:string|null)=>k&&w.defs.get(k)?.ride?k:undefined
    const choice=vehicle(id)
    // An automatically suggested bike must not become a preference just
    // because the player glanced at this page before walking elsewhere.
    if(choice)this.picked=choice
    this.selected=choice??a.riding??vehicle(a.seated?.host)??vehicle(a.transition?.host)??vehicle(a.righting?.id)??
      vehicle(a.destination)??vehicle(a.arrivalAim?.id)??vehicle(w.focus()?.id)??vehicle(w.seatChoice()?.seat.host)??
      vehicle(a.preferred)??vehicle(this.picked)??vehicle(a.helmet)??localRide(w)
  }
  private tabSize?:ResizeObserver
  mount(panel:HTMLElement){
    this.dispose()
    const strip=panel.querySelector<HTMLElement>('.bike-tabs.two-rows')
    const active=strip?.querySelector<HTMLElement>('[aria-selected=true]')
    if(strip&&active){
      this.tabSize=new ResizeObserver(()=>{
        if(strip.scrollWidth<=strip.clientWidth)return
        // Reveal only the active model in a narrow horizontal strip.
        // scrollIntoView would also shift the outer phone and page.
        strip.scrollLeft=active.offsetLeft-strip.offsetLeft+(active.offsetWidth-strip.clientWidth)*.5
      })
      this.tabSize.observe(strip)
    }
    const c=panel.querySelector<HTMLCanvasElement>('.bike-preview')
    if(c&&this.selected)this.room=new Showroom(this.view,c,this.selected)
  }
  dispose(){
    this.tabSize?.disconnect();this.tabSize=undefined
    this.room?.dispose();this.room=undefined
  }
  seats(){
    const w=this.w,e=this.selected&&w.defs.get(this.selected)
    if(!e||!e.ride?.cabin||!e.seat)return '<p>这里没有可选的乘客座位。</p>'
    const id=e.id,board=typeof w.boarding(id)!=='string'
    const button=(action:string,label:string,ready:boolean,title:string,rear=false)=>
      '<button type="button" aria-label="'+esc(title)+'"'+(ready?' data-action="'+esc(action)+'"':' disabled')+
      (rear?' class="rear"':'')+'>'+label+'</button>'
    const stop=stopAt(id,w.position(id),w.state.vehicles[id].yaw)
    const tiles=e.seat.slots.map((s,i)=>{
      const key=id+'.'+s.id,away=Math.cos(s.yaw??0)<0,num=String(i+1).padStart(2,'0')
      return {at:s.at,html:button('passenger:'+key,num,!!w.seatChoice(key),num+' 号座'+(away?' · 朝后':''),away)}
    })
    tiles.push({at:e.ride.seat,html:button('ride:'+id,'驾驶',board,'驾驶')})
    tiles.sort((a,b)=>a.at[2]-b.at[2]||a.at[0]-b.at[0])
    const rowCount=new Map<number,number>()
    for(const t of tiles)rowCount.set(t.at[2],(rowCount.get(t.at[2])??0)+1)
    const cols=Math.max(...rowCount.values())
    return '<section class="shuttle-plan"><b>'+esc(e.name)+'</b><p>走到右侧踏步旁，选亮起的座位。</p>'+
      '<div class="shuttle-cabin"><small>车头 ↑</small><div style="grid-template-columns:repeat('+cols+',1fr)">'+
      tiles.map(t=>t.html).join('')+'</div><small>车尾</small></div>'+
      '<p>'+(stop?'司机按环线发车，下一站 '+esc(nextStation(stop.line,stop.i).name)+'。选「驾驶」可自己开。':'横线标出靠背。这里可以坐下休息，开车请选驾驶位。')+'</p></section>'
  }
  html(){
    const w=this.w,a=w.actor,bikes=w.rides
    const e=bikes.find(b=>b.id===this.selected)
    if(!e)return bikes.length?'<h3>附近暂无可用车辆</h3>'+pill('rides','menu','全部车辆'):'<h3>这个世界暂无车辆</h3>'
    const id=e.id,v=w.state.vehicles[id],p=w.position(id)
    const riding=id===a.riding,near=typeof w.boarding(id)!=='string',range=dist(p,a.p)
    const place=esc(w.locality.at(p).name)
    const contents=w.basketContents(id)
    const cart=!!e.ride?.cart
    const aboard=a.seated?.host===id
    const bus=v.service&&journey(id,v.service)
    const state=bus?bus.label:aboard?'乘坐中':riding?v.cartSeat?'坐在车筐里':cart?'推行中':e.ride?.cabin?'驾驶中':'骑行中':v.fall?v.fall.phase==='loose'?'滑动中':'已倒地':v.coast?'滑行中':near?'就在身边':range<2.75?'换侧靠近':'已停放'
    const blocked=!!(a.riding||a.seated||a.transition||a.righting)
    const action=aboard?pill('stand','up',bus?.action??'下车',true):riding?pill('use',cart?'cart':'garage',cart&&!v.cartSeat?'松手':'下车',true):
      blocked?'':bus&&(!near||bus.moving)?pill('summon:'+id,'bell',bus.pickup?'候车 · '+bus.pickup:'呼叫小八',true):v.fall&&range<2.7?pill('right:'+id,'bike','扶起',true):near?pill('ride:'+id,cart?'cart':e.ride?.cabin?'car':'bike',cart?'推车':e.ride?.cabin?e.seat?'驾驶':'上车':'骑上',true):e.ride?.summon?pill('summon:'+id,'bell','召到身边',true):''
    const sit=cart&&near&&!blocked&&!contents.length?pill('cart-seat:'+id,'bench','坐进车'):
      e.seat&&!blocked&&!bus?.moving&&range<6?pill('seats:'+id,'bench','选座'):''
    const color=(key?:string)=>key==='yellow'?'amber':key==='cycle'?'pearl':key==='moped'?'cedar':'azure'
    // Display tabs need not change the stable vehicle directory protocol.
    const category=(b:typeof e)=>b.tags?.includes('garage.special')?'special':vehicleKind(b)
    // Keep the short model switcher stable. A shared unit from the
    // directory can be represented by its model without losing its id.
    const shared=(b:typeof e)=>b.tags?.includes('shared')
    const extra=(b:typeof e)=>b.tags?.includes('garage.additional')
    const models=bikes.filter(b=>!shared(b)&&!extra(b)).concat(bikes.filter(b=>!shared(b)&&extra(b)),bikes.filter(shared))
    const names={bike:'两轮',car:'汽车',bus:'校巴',cart:'推车',special:'特种车'} as const
    const groups=(Object.keys(names) as (keyof typeof names)[]).flatMap(key=>{
      const first=models.find(b=>category(b)===key)
      if(!first)return []
      return ['<button type="button" role="tab" aria-selected="'+(key===category(e))+'" aria-label="'+names[key]+'" data-action="fleet-group:'+esc(first.id)+'">'+
        ico(key==='special'?'flag':key)+'<span>'+names[key]+'</span></button>']
    })
    // One switch per model. Personal units come first. Keep the exact
    // vehicle reached through navigation, even for repeated fleet types.
    const kind=category(e),seen=new Set<string>(),main:typeof models=[]
    for(const b of models){
      if(category(b)!==kind)continue
      const asset=b.view?.asset??b.id
      if(seen.has(asset))continue
      seen.add(asset)
      main.push(asset===(e.view?.asset??e.id)?e:b)
    }
    // Keep route-specific buses in the switcher even with a shared body.
    if(kind==='bus')main.splice(0,main.length,...models.filter(b=>category(b)===kind))
    // Up to two rows of three. When the family outgrows the switcher,
    // reserve the last two places for adjacent groups of four. Changing
    // pages only selects a preview, exactly like selecting a model.
    const pageSize=4,pages=main.length>6?Math.ceil(main.length/pageSize):1
    const page=pages>1?Math.floor(main.indexOf(e)/pageSize):0
    const adjacent=(sign:number)=>{
      const index=(page+sign+pages)%pages,first=main[index*pageSize]
      const label=sign<0?'上一组':'下一组'
      return '<button type="button" class="model-page" aria-label="'+label+' · '+(index+1)+'/'+pages+'" data-action="unit:'+esc(first.id)+'">'+
        (sign<0?ico('less'):'')+label+(sign>0?ico('more'):'')+'</button>'
    }
    const pager=pages>1?adjacent(-1)+adjacent(1):''
    if(pages>1)main.splice(0,main.length,...main.slice(page*pageSize,(page+1)*pageSize))
    const tabs=main.map(b=>{
      const asset=b.view?.asset
      const marks:Record<string,string>={cycle:'单车',moped:'电车',wagon:'高顶',sedan:'三厢',fastback:'轿车',hatch:'掀背'}
      const label=b.view?.badge?.short||(asset&&marks[asset])||b.name.split(' · ')[0]
      return '<button type="button" role="tab" aria-selected="'+(b===e)+'" aria-label="'+esc(b.name)+'" data-action="unit:'+esc(b.id)+'">'+
        (b.ride?.cabin||b.ride?.cart||extra(b)?'':'<i class="'+color(b.view?.asset)+'"></i>')+'<span>'+esc(label)+'</span></button>'
    }).join('')
    const picker=bikes.length>1?btn('rides','list','全部车辆','','bike-picker'):''
    const metric=(amount:string,unit:string,label:string)=>'<div><strong>'+amount+'</strong> '+unit+'<small>'+label+'</small></div>'
    const metres=v.odometer<1000
    const grouped=groups.length>1,model=e.view?.badge?.name
    const selector='<div class="bike-tabs'+(main.length>4||pager?' two-rows':'')+'" role="tablist" aria-label="选择车辆">'+tabs+pager+'</div>'
    return '<section class="mobility '+(grouped?'grouped ':'')+(e.ride?.cabin||cart?'coach':e.view?.asset==='yellow'?'sunflower':color(e.view?.asset))+'">'+
      '<div class="bike-switch">'+(grouped?'<div class="ride-groups" role="tablist" aria-label="车型">'+groups.join('')+'</div>':selector)+picker+'</div>'+
      '<div class="bike-scene"><canvas class="bike-preview" tabindex="0" aria-label="'+esc(e.name)+'三维预览，可拖动或用左右键旋转"></canvas>'+
      '<span aria-hidden="true">'+ico('axes')+'</span></div>'+(grouped?selector:'')+
      '<section class="bike-telemetry"><div class="bike-where"><span><small><i></i>'+state+(model&&!e.name.startsWith(model)?' · '+esc(model):'')+(contents.length>1?' · 筐内 '+contents.length+' 件':contents.length?' · '+esc(w.defs.get(contents[0])!.name):'')+'</small><b>'+esc(e.name)+'</b></span>'+
      (riding?'':'<button aria-label="响铃寻车" data-action="locate-bike:'+esc(id)+'">'+ico('horn')+(e.ride?.cabin?'鸣笛':'响铃')+'</button>')+'</div>'+
      '<div class="bike-location">'+ico('pin')+'<span>'+place+'</span>'+(riding?'':'<em>距我 '+distance(range)+'</em>')+'</div>'+
      '<div class="bike-mileage">'+metric((v.odometer/(metres?1:1000)).toFixed(metres?0:2),metres?'m':'km','总里程')+
      metric((Math.abs(v.speed)*3.6).toFixed(1),'km/h','当前车速')+'</div>'+
      '<div class="bike-ops">'+(riding||aboard?'':pill('mark:'+id,'locate','找车'))+sit+action+'</div></section></section>'
  }
}
