// SPDX-License-Identifier: MIT
import {esc,ico,distance} from './icons'
import {journey,services,stopAt} from '../systems/shuttleService'
import {plane} from '../kernel/math'
import type {World} from '../kernel/world'
import {pill} from './controls'

export function shuttlePage(w:World){
  const id='fleet.zijing',v=w.state.vehicles[id],line=services.get(id),a=w.actor
  if(!line||!v)return '<p>当前地图没有校巴服务</p>'
  const at=w.position(id),here=stopAt(id,at,v.yaw),aboard=a.seated?.host===id
  const route=v.service&&journey(id,v.service)
  const distanceTo=plane(at,a.p)
  const nearest=line.stops.reduce((best,stop)=>plane(stop.at,a.p)<plane(best.at,a.p)?stop:best)
  const active=v.service?.stop??here?.i
  const near=distanceTo<6
  const status=route?.label??(aboard?'已入座':a.riding===id?'驾驶中':near?'小巴已到附近':'离你 '+distance(distanceTo))
  const actions=aboard?pill('stand','up',route?.action??'下车',true):
    a.riding||a.seated||a.transition?pill('garage','car','查看行程',true):
    (near?pill('seats:'+id,'bench','选择座位',true):pill('summon:'+id,'call','呼叫小八',true))+
    (near?pill('mark:'+id,'nav','找车'):pill('bus-stop:'+line.stops.indexOf(nearest),'nav','去最近站'))
  return '<section class="shuttle-app"><header><span>04</span><div><b>紫荆小巴</b><small>五山校园环线</small></div>'+
    '<em>'+ico('pin')+nearest.name+'</em></header><div class="bus-image"><canvas class="bike-preview" aria-label="拖动查看紫荆小巴" tabindex="0"></canvas></div>'+
    '<div class="bus-line">'+line.stops.map(({name},i)=>'<button data-action="bus-stop:'+i+'" class="bus-stop'+
      (i===active?' at':'')+'"><i></i>'+esc(name)+'</button>').join('')+'</div>'+
    '<div class="bus-tray"><b class="bus-status">'+esc(status)+'</b><div>'+actions+'</div></div></section>'
}
