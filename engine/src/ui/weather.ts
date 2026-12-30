// SPDX-License-Identifier: MIT
import {paces,forecast,type ClimatePlan} from '../systems/clock'
import {HZ} from '../kernel/protocol'
import {climates,seasons,type Climate,type Weather} from '../systems/weather'
import {clock,esc,ico,type Icon} from './icons'

const labels:Record<Climate,string>={clear:'晴朗',overcast:'多云',rain:'阵雨',mist:'薄雾'}
const icons:Record<Climate,Icon>={clear:'sun',overcast:'cloud',rain:'rain',mist:'fog'}
export const weatherName=(w:Weather)=>labels[w.mode]
export const weatherIcon=(w:Weather,hour:number):Icon=>w.mode==='clear'&&(hour<6||hour>=19)?'moon':icons[w.mode]
const names={spring:'春',summer:'夏',autumn:'秋',winter:'冬'}
const hours:[number,Icon,string][]=[[7.75,'sun','清晨'],[12.5,'day','正午'],[17.45,'evening','黄昏'],[20,'moon','夜晚']]

function readSky(w:Weather,hour:number,place:string,plan?:ClimatePlan){
  const c=w.cycle,next=c&&plan?forecast(c,plan,HZ):null
  const covered=w.covered
  const caption=w.remaining?'天气变化中':covered?'有遮蔽':w.rain>.02?'露天降雨':'露天'
  const wet=covered?0:Math.round(w.wet*100)
  return {
    style:'weather-now '+w.mode+(hour<6||hour>=19?' night':''),
    name:names[w.season??'spring']+'日 · '+weatherName(w),icon:weatherIcon(w,hour),
    caption:place+' · '+caption,
    next:next?'约 '+next.seconds+' 秒后'+labels[next.mode]:c?'已固定':'',
    wet,surface:covered?'遮蔽下的路面':wet?'露天路面湿度':'露天路面',
    humidity:wet?wet+'%':'干燥'
  }
}

export function skyPage(w:Weather,hour:number,place:string,plan?:ClimatePlan){
  const c=w.cycle,sky=readSky(w,hour,place,plan)
  const labelsByPace={normal:'自动',fast:'快进',paused:'定格'}
  const manual=!!(c?.holdWeather||c?.holdTime)
  const control=c&&plan?'<div class="seasons tempo" role="group" aria-label="时间与天气">'+paces.map(pace=>{
    const active=c.pace===pace&&(pace==='paused'||!manual)
    return '<button data-action="cycle:'+pace+'" aria-pressed="'+active+'">'+labelsByPace[pace]+'</button>'
  }).join('')+'</div>':''
  const option=(cmd:string,pic:Icon,name:string,selected:boolean)=>
    '<button data-action="'+cmd+'" aria-pressed="'+selected+'">'+ico(pic)+'<span>'+name+'</span></button>'
  return '<section class="'+sky.style+'">'+
    '<div><time>'+clock(hour)+'</time><b>'+sky.name+'</b></div>'+ico(sky.icon)+
    '<p>'+esc(sky.caption)+'</p></section>'+
    '<section class="sky-choices"><div class="seasons" role="group" aria-label="季节">'+
      seasons.map(value=>'<button data-action="season:'+value+'" aria-pressed="'+(value===(w.season??'spring'))+'">'+names[value]+'</button>').join('')+
    '</div>'+control+'<h3>天气<small>'+sky.next+'</small></h3><div>'+
      climates.map(id=>option('weather:'+id,icons[id],labels[id],w.mode===id)).join('')+
    '</div><h3>时间<small>'+(c&&plan?(c.holdTime||c.pace==='paused'?'已固定':plan.daySeconds===1440?(c.pace==='fast'?'10 秒一小时':'1 分钟一小时'):Number((plan.daySeconds/(c.pace==='fast'?360:60)).toFixed(1))+' 分钟一天'):'')+'</small></h3><div>'+
      hours.map(([t,i,name])=>option('time:'+t,i,name,Math.abs(t-hour)<.04)).join('')+
    '</div></section>'+
    '<section class="road-water"><div><b>'+sky.surface+'</b><span>'+sky.humidity+'</span></div>'+
    '<meter value="'+sky.wet+'" min="0" max="100" aria-label="路面湿度"></meter></section>'
}

/** Keep the local forecast in step with a walk without replacing a
 * button under the finger or scrolling the inventory back to the top. */
export function updateSky(panel:HTMLElement,w:Weather,hour:number,place:string,plan?:ClimatePlan){
  const sky=readSky(w,hour,place,plan)
  const now=panel.querySelector<HTMLElement>('.weather-now')!
  const text=(selector:string,value:string)=>{
    const el=panel.querySelector(selector)!
    if(el.textContent!==value)el.textContent=value
  }
  if(now.className!==sky.style){
    now.className=sky.style
    now.querySelector('svg')!.outerHTML=ico(sky.icon)
  }
  text('.weather-now time',clock(hour))
  text('.weather-now b',sky.name)
  text('.weather-now p',sky.caption)
  text('.sky-choices h3 small',sky.next)
  text('.road-water b',sky.surface)
  text('.road-water span',sky.humidity)
  const meter=panel.querySelector('meter')!
  if(meter.value!==sky.wet)meter.value=sky.wet
  for(const button of panel.querySelectorAll<HTMLButtonElement>('.sky-choices button[data-action^="weather:"],.sky-choices button[data-action^="time:"]')){
    const [kind,id]=button.dataset.action!.split(':')
    const selected=kind==='weather'?id===w.mode:Math.abs(Number(id)-hour)<.04
    if(button.getAttribute('aria-pressed')!==String(selected))button.setAttribute('aria-pressed',String(selected))
  }
}
