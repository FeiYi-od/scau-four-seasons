// SPDX-License-Identifier: MIT
// Reuse the atelier catalogue. No second set of ranges, shape recipes, or
// colour keys in the student card. Height is still fixed by the player rig.
import type {Portrait,ColorSlot} from '../../content/portrait'
import {tabs,recipes,type Axis} from '../atelier/catalogue'
import {esc} from '../icons'

// A body panel may be renamed as fitting controls evolve. The avatar
// catalogue owns the groups and their order. Outfits have a separate tab.
const bodyParts=tabs.find(tab=>tab.mode==='body')!.panes
  .filter(([,axes])=>axes.length).map(([name])=>name)
export const parts=[
  ['轮廓','轮廓','下颌','耳朵'],['眉眼','眼睛','眉毛','眼神'],['鼻形','鼻子'],
  ['嘴唇','嘴唇'],['发束','发型','发色'],['肤色','肤色','红斑','痣'],['身形',...bodyParts]
] as const
const pigment:Partial<Record<string,[ColorSlot,string,string]>>={
  嘴唇:['lipColor','唇色','#bd6f65'],眉毛:['browColor','眉色','#50312a'],
  眼神:['irisColor','瞳色','#69432b'],发型:['hairColor','发色','#3b261e'],发色:['tipColor','发梢','#b0734c']
}
const library=new Map(tabs.flatMap(t=>t.panes))
const slots=Object.values(pigment).map(v=>v![0])
export const validSlot=(key?:string):key is ColorSlot=>!!key&&slots.includes(key as ColorSlot)
export function recipeIndex(name:string,p:Portrait){
  return recipes[name].findIndex(([,changes])=>Object.entries(changes).every(([k,v])=>p[k as keyof Portrait]===v))
}
function header(name:string,p:Portrait){
  let content='<strong>'+esc(name)+'</strong>'
  const choices=recipes[name]
  if(choices?.length){
    const chosen=recipeIndex(name,p)
    content+='<select aria-label="'+name+'预设" data-feature="'+name+'"><option value="-1" disabled>自定</option>'+
      choices.map(([n],i)=>'<option value="'+i+'"'+(chosen===i?' selected':'')+'>'+esc(n)+'</option>').join('')+'</select>'
  }
  const item=pigment[name]
  if(item){
    const [key,title,fallback]=item
    const value=p[key]==='auto'?fallback:p[key]
    content+='<label class="ad-ink">'+title+'<input type="color" aria-label="'+title+'" data-ink="'+key+'" value="'+esc(value)+'"></label>'+
      '<button type="button" data-id="natural-'+key+'" aria-label="恢复默认'+title+'"'+(p[key]==='auto'?' disabled':'')+'>还原</button>'
  }
  return '<div class="ad-feature">'+content+'</div>'
}
export function fineControls(p:Portrait,part:number,slider:(axis:Axis)=>string){
  return parts[part].slice(1).map(name=>{
    const keys=library.get(name)!.filter(k=>k!=='height'&&k!=='bodyFrame')
    return '<section class="ad-section">'+header(name,p)+
      '<div class="ad-axes">'+keys.map(slider).join('')+'</div></section>'
  }).join('')
}
export function syncTuning(area:HTMLElement,p:Portrait){
  for(const select of area.querySelectorAll<HTMLSelectElement>('select[data-feature]'))
    select.value=String(recipeIndex(select.dataset.feature!,p))
  for(const b of area.querySelectorAll<HTMLButtonElement>('button[data-id^="natural-"]')){
    const slot=b.dataset.id!.split('-')[1]
    if(validSlot(slot))b.disabled=p[slot]==='auto'
  }
}
