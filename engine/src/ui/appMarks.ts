// SPDX-License-Identifier: MIT
// App artwork is independent from the monochrome HUD symbols. A handset
// also carries its small outline, for the 3D character's 224px screen.
import {btn,esc,ico,type Icon} from './icons'

const pictures:Record<string,string>={
  garage:`<path d="M1 42Q39 27 64 34v30H0Z" fill="#0572db" opacity=".46"/>
    <g fill="#1952a3" stroke="#daffff" stroke-width="2">
    <circle cx="15" cy="42" r="7.8"/><circle cx="49" cy="42" r="7.8"/></g>
    <g stroke="#fff" stroke-width="3" fill="none"><path d="M15 42h18q3 0 5-5l5-13m6 18-7-25h-6"/></g>
    <path fill="#eefeff" d="M5 36q5-10 23-9l5 10H22q-7-7-17-1m33 0q9-10 20-1l-1 2q-9-5-19 2Z"/>
    <path fill="#133870" d="M10 26q0-3 3-3h13q4 0 4 5H10Z"/>
    <path fill="#ffe76c" d="M43 21h13l-2 7h-9z"/>
    <path stroke="#f3ffff" stroke-width="2" d="M7 18h12m-7-5h14m18 7 5-7"/> `,
  activities:`<g transform="rotate(-28 32 32)"><circle cx="32" cy="32" r="21" fill="#fff8de"/>
    <path stroke="#f87432" fill="none" stroke-width="2.9" d="M10.5 32h43M32 10.5v43M17 16.5q16 15.5 0 31m30 0q-16-15.5 0-31"/></g>
    <path fill="#fff" opacity=".5" d="M12 34Q17 12 39 14Q17 22 12 34Z"/>`,
  photo:`<path fill="#343842" d="M7 25q0-6 6-6h7l4-6h16l4 6h7q6 0 6 6v20q0 6-6 6H13q-6 0-6-6Z"/>
    <path fill="#171a21" d="M7 26h50v18H7Z"/>
    <circle cx="32" cy="33" r="14.9" fill="#a9b0ba"/><circle cx="32" cy="33" r="13.2" fill="#080e1c"/>
    <circle cx="32" cy="33" r="10.2" fill="#263f70"/><circle cx="32" cy="33" r="7.6" fill="#121b34"/>
    <circle cx="28" cy="29" r="4.1" fill="#8afaff" opacity=".69"/>
    <circle cx="38" cy="38" r="2.8" fill="#b3a0ff" opacity=".78"/><circle cx="49" cy="24" r="2.3" fill="#ffe077"/>`,
  gear:`<g fill="none" stroke-width="4" stroke="#77472a"><rect x="25" y="8" rx="5" width="14" height="11"/>
    <path d="M13 30v18m38-18v18" stroke-width="7"/></g>
    <path d="M14 28q0-15 18-15t18 15v21q0 6-6 6H20q-6 0-6-6Z" fill="#fff6d9"/>
    <path d="M20 29q1-10 12-10t12 10" fill="none" stroke="#ffc45b" stroke-width="3"/>
    <rect x="19" y="34" width="26" height="16" rx="5" fill="#ee913c"/><path d="M22 39h20" stroke="#8d4632" stroke-width="2"/>
    <path d="M37 38h3v6h-3z" fill="#fff5a0"/><rect x="28" y="24" width="8" height="5" rx="2" fill="#904932"/>`,
  saves:`<path d="M9 19q0-4 4-4h12l5 5h20q4 0 4 5v20H9z" fill="#06836c"/>
    <rect x="13" y="23" width="38" height="21" rx="3" fill="#b3ffdc"/>
    <path fill="#fff" d="M7 27h50l-4 20q-1 5-6 5H17q-5 0-6-5Z"/>
    <circle cx="32" cy="39" r="9.6" fill="#0bad86"/><path stroke="white" d="M32 33v7l4 2" fill="none" stroke-width="2.5"/>`,
  closet:`<path d="M17 17 24 14l8 6 8-6 7 3 12 11-8 8-5-4v19H18V32l-5 4-8-8Z" fill="#fff4f5"/>
    <path d="M25 15q6 13 14 0M20 46h24" fill="none" stroke="#ffabc6" stroke-width="3.2"/>
    <path d="M35 27h8v6l-4 3-4-3Z" fill="#ec6691"/>`,
  missions:`<path d="M9 20 24 14l16 6 15-6v33l-15 5-16-5-15 5Z" fill="#fff9e8"/>
    <path d="M24 14v33l16 5V20Z" fill="#c3cdef"/>
    <path d="M16 42q5-14 14-9t15-7" stroke="#44518f" stroke-width="2.8" stroke-dasharray="3 5"/>
    <circle cx="16" cy="42" r="3.4" fill="#5668c0"/>
    <path d="M42 32V10l12 5-12 6" fill="#ffad45" stroke="#cf6415" stroke-width="2.2"/>`,
  help:`<path d="M10 16q13-5 22 2 9-7 22-2v34q-11-5-22 1-11-6-22-1Z" fill="#fafaff"/>
    <path d="M32 20v29M16 24q6-2 11 1m-11 6q6-2 11 1m-11 6q6-2 11 1" fill="none" stroke="#928aff" stroke-width="2.3"/>
    <path d="M39 14h9v19l-4-4-5 4Z" fill="#ffcb5c"/>`,
  settings:`<g stroke="#435060" stroke-width="5.2">
    ${Array.from({length:12},(_,i)=>'<path d="M32 9v6" transform="rotate('+i*30+' 32 32)"/>').join('')}</g>
    <circle cx="32" cy="32" r="19.4" fill="#455261"/><circle cx="32" cy="32" r="14" fill="#eff3fc"/>
    <circle cx="32" cy="32" r="11.3" fill="#748295"/><circle cx="32" cy="32" r="7.5" fill="#dce6f0"/>
    <circle cx="32" cy="32" r="5.8" fill="#445668"/>`,
}
export function appTile(action:string,symbol:Icon,title:string){
  const mark=pictures[action]
  if(!mark)return btn(action,symbol,title,'<span>'+esc(title)+'</span>','app-tile')
  return '<button type="button" class="app-tile" data-action="'+esc(action)+'" aria-label="'+esc(title)+'">'+
    '<svg class="app-art" viewBox="0 0 64 64" fill="none" stroke="none" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">'+mark+'</svg>'+
    '<i hidden>'+ico(symbol)+'</i><span>'+esc(title)+'</span></button>'
}
