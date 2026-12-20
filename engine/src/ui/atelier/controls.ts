// SPDX-License-Identifier: MIT
import {attire,basePortrait,looks,dyes,portraitRanges,type ColorSlot,type Portrait} from '../../content/portrait'
import {complexion,hairColor} from '../../view/atelier/fibre'
import {lookbook} from '../../content/portraitPresets'
import {icon} from './icons'
import {tabs,cuts,looksCN,label,colors,skinSamples,recipes,irises,type Axis} from './catalogue'
import type {studio} from './stage'

export function button(cmd:string,title:string,body:string,classes=''){
  return '<button type="button" data-cmd="'+cmd+'" class="'+classes+'" aria-label="'+title+'" title="'+title+'">'+body+'</button>'
}
export function symbol(cmd:string,title:string,sym=cmd,classes=''){
  return button(cmd,title,icon(sym),'symbol '+classes)
}
const rgb=(a:number[])=>'#'+a.map(x=>Math.round(255*Math.min(1,Math.max(0,x))).toString(16).padStart(2,'0')).join('')
const format=(key:Axis,n:number)=>{
  if(key==='bodyFrame'&&(n===0||n===1||n===.5))return n===0?'柔和':n===1?'挺阔':'均衡'
  if(key==='height')return n+' cm'
  if(key==='build'||key==='headSize')return Math.round(n*100)+'%'
  const [min]=portraitRanges[key]
  const v=Math.round(n*100)
  return (min<0&&v>0?'+':'')+v+(min===0?'%':'')
}
export function paintRange(range:HTMLInputElement){
  const lo=Number(range.min),hi=Number(range.max),x=Number(range.value)
  const base=range.dataset.home?Number(range.dataset.home):Math.max(lo,0)
  const percent=(x:number)=>100*(x-lo)/(hi-lo)+'%'
  range.style.setProperty('--start',percent(Math.min(x,base)))
  range.style.setProperty('--end',percent(Math.max(x,base)))
  range.style.setProperty('--zero',percent(base))
}
export function axis(k:Axis,p:Portrait){
  const [lo,hi]=portraitRanges[k],unit=k==='height'?1:k==='headSize'||k==='build'?.001:.01
  const home=lo<0?0:k==='height'?176:k==='headSize'||k==='build'?1:0
  return '<label class="axis"><span>'+label[k]+'</span>'+
    '<input type="range" aria-label="'+label[k]+'" data-axis="'+k+'" min="'+lo+'" max="'+hi+'" step="'+unit+'" value="'+p[k]+'" data-home="'+home+'">'+
    '<output>'+format(k,p[k])+'</output></label>'
}
const readable:Record<ColorSlot,string>={hairColor:'发色',tipColor:'发梢',browColor:'眉色',irisColor:'瞳色',lipColor:'唇色'}
function color(slot:ColorSlot){
  const title=readable[slot],orig=slot==='browColor'?'随发色':(slot==='irisColor'||slot==='lipColor')?'自然':'预设'
  return '<div class="paint"><label><span>'+title+'</span><input type="color" data-color="'+slot+'" aria-label="自定'+title+'"><output></output></label>'+
    button('default-'+slot,'恢复'+title,orig,'link')+'</div>'
}
function dot(cmd:string,name:string,hex:string){
  return button(cmd,name,'<span style="--dot:'+hex+'"></span>','swatch')
}
export const styleKeys=Object.keys(cuts) as Portrait['style'][]
type Stamp=Parameters<ReturnType<typeof studio>['stamps']>[0][number]

/** Controls are bound to one draft. Switching the region may build
 * thumbnails, but slider ticks only replace text and a range gradient. */
export function panel(area:HTMLElement,stage:ReturnType<typeof studio>,tab:number,pane:number,p:Portrait){
  const t=tabs[tab],[section,axes]=t.panes[pane],choice=recipes[section]
  const list:Array<Omit<Stamp,'canvas'>>=[]
  let html=''
  const row=(name:string)=>'<div class="kicker">'+name+'</div>'
  function card(cmd:string,name:string,model:Portrait,kind:Stamp['kind']){
    list.push({model,kind})
    return button(cmd,name,'<div class="imprint"><canvas></canvas><i>'+icon('check',12)+'</i></div><span>'+name+'</span>','sample')
  }
  if(section==='衣装'){
    const outfits={home:['米白日常','#ede5cd','#384150'],court:['07 球衣','#146b5b','#e8ce90'],trail:['户外夹克','#d6532b','#2c3747'],varsity:['榕荫校队','#792538','#f7e8cc'],expedition:['岭野远行','#b35932','#cfb078'],scholar:['竹影书院','#245448','#cab58f'],kapok:['木棉晴日','#b84231','#253b52'],mist:['湖雾连帽','#90a7ca','#525947'],authored:['原装','#888174','#95867c'],pine:['松青短袖','#2e504f','#2b354c'],sprig:['新叶棒球衫','#8b9074','#dbccb3'],relay:['藏青运动衫','#313448','#eadcc5']}
    html+='<div class="looks">'+attire.map(k=>{
      const [name,a,b]=outfits[k]
      return button('wear-'+k,name,'<span style="--fabric:'+a+';--trim:'+b+'"></span>'+name,'wear')
    }).join('')+'</div>'
  }
  if(section==='精选'){
    html+='<div class="samples editions">'+lookbook.map(({id,title,model})=>card('preset-'+id,title,model,'look')).join('')+'</div>'
  }
  if(section==='比例'){
    html+='<div class="modes frames">'+['柔和','均衡','挺阔'].map((name,i)=>button('frame-'+i,'身形 · '+name,name)).join('')+'</div>'
  }
  if(section==='轮廓'){
    html+=row('基础脸型')+'<div class="samples">'+looks.map(look=>card('look-'+look,looksCN[look],basePortrait(look),'look')).join('')+'</div>'
  }
  const top=section==='眼睛'?axes.slice(0,2):[]
  if(top.length)html+='<div class="axes eye-basics">'+top.map(k=>axis(k,p)).join('')+'</div>'
  if(choice){
    if(section==='轮廓')html+=row('脸型组合')
    const type=section==='轮廓'?'outline':section==='眼睛'||section==='眼神'?'eye':section==='鼻子'?'nose':section==='嘴唇'?'mouth':section==='下颌'?'lower':'upper'
    html+='<div class="samples '+type+'">'+choice.map(([name,part],i)=>card('style-'+i,name,{...p,...part},type)).join('')+'</div>'
  }
  if(section==='肤色'){
    html+=row('肤色')+'<div class="swatches">'+skinSamples.map(([name,tone,warmth],i)=>
      dot('tone-'+i,name,rgb(complexion({...p,tone,warmth}).toArray()))).join('')+'</div>'
  }
  if(section==='发色'||section==='发型'){
    html+='<div class="swatches dyes">'+dyes.map(d=>dot('dye-'+d,colors[d][0],rgb(hairColor({...p,dye:d,hairColor:'auto'}).toArray()))).join('')+'</div>'
    html+=color('hairColor')
  }
  if(section==='发型'){
    html+='<div class="samples cuts">'+styleKeys.map(style=>card('cut-'+style,cuts[style],{...p,style},'hair')).join('')+'</div>'
  }
  if(section==='发色')html+=color('tipColor')+color('browColor')
  if(section==='眼神'){
    html+=row('虹膜颜色')+'<div class="swatches">'+irises.map(([name,hex],i)=>dot('ink-'+i,name,hex)).join('')+'</div>'
    html+=color('irisColor')
  }
  if(section==='嘴唇')html+=color('lipColor')
  if(section==='眉毛')html+=color('browColor')
  html+='<div class="axes">'+axes.slice(top.length).map(k=>axis(k,p)).join('')+'</div>'
  if(section==='红斑'||section==='痣')html+='<div class="plain">'+button('clear','移除'+section,'移除'+section,'link')+'</div>'
  area.innerHTML=html
  const stamps=list.map((entry,i)=>({...entry,canvas:area.querySelectorAll('canvas')[i]}))
  stage.stamps(stamps)
  const inputs=area.querySelectorAll<HTMLInputElement>('input[data-axis]')
  const tiles=area.querySelectorAll<HTMLButtonElement>('.sample,.swatch,.frames button,.wear')
  const paints=area.querySelectorAll<HTMLInputElement>('input[data-color]')
  function sync(p:Portrait){
    for(const input of inputs){
      const k=input.dataset.axis as Axis
      if(Math.abs(input.valueAsNumber-p[k])>1e-6)input.value=String(p[k])
      const text=format(k,p[k])
      input.nextElementSibling!.textContent=text
      input.setAttribute('aria-valuetext',text)
      paintRange(input)
    }
    for(const tile of tiles){
      const [what,v]=tile.dataset.cmd!.split('-')
      const on=what==='preset'?(Object.entries(lookbook.find(e=>e.id===v)!.model)).every(([k,x])=>p[k as keyof Portrait]===x):what==='wear'?p.attire===v:what==='frame'?p.bodyFrame===+v*.5:what==='look'?p.look===v:what==='cut'?p.style===v:what==='tone'?
        p.tone===skinSamples[+v][1]&&p.warmth===skinSamples[+v][2]:what==='ink'?p.irisColor===irises[+v][1]:what==='dye'?p.dye===v&&p.hairColor==='auto':
        Object.entries(choice[+v][1]).every(([key,x])=>p[key as keyof Portrait]===x)
      tile.setAttribute('aria-pressed',String(on))
    }
    for(const input of paints){
      const slot=input.dataset.color as ColorSlot
      const base=slot==='lipColor'?'#bd6f65':slot==='tipColor'?'#b0734c':slot==='irisColor'?'#69432b':slot==='browColor'?
        rgb(hairColor(p).multiplyScalar(.63).toArray()):rgb(hairColor(p).toArray())
      const real=p[slot]
      input.value=real==='auto'?base:real
      input.nextElementSibling!.textContent=input.value.toUpperCase()
      const btn=input.closest('.paint')!.querySelector('button')!
      btn.setAttribute('aria-pressed',String(real==='auto'))
    }
  }
  sync(p)
  return {sync,axes,section,choice}
}
