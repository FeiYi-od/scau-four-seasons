// SPDX-License-Identifier: MIT
import {btn,ico,esc,type Icon} from './icons'
export const row=(a:string,i:Icon,title:string,desc='',suffix='',best='')=>'<button class="row" data-action="'+esc(a)+'">'+ico(i)+'<span><b>'+esc(title)+(best?'<span class="personal-best">'+esc(best)+'</span>':'')+'</b>'+(desc?'<small>'+esc(desc)+'</small>':'')+'</span>'+(suffix||ico('more'))+'</button>'
export const pill=(a:string,i:Icon,name:string,primary=false)=>btn(a,i,name,esc(name),primary?'solid':'light')
export const tag=(v:string)=>'<em>'+esc(v)+'</em>'
