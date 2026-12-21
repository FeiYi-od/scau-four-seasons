// SPDX-License-Identifier: MIT
import {headwear,headColors,headColour,hairPin,tints,type Headwear,type HeadColor} from '../systems/garments'
import {bottoms,shoes,sneakers,trousers,type Swatch,type Bottom,type Shoes,type Separates} from '../systems/garments'
import type {Persona} from '../systems/persona'
type Outfit=Persona['outfit']
export const groups=['套装','上衣','下装','鞋履','头饰','收藏'] as const
export type Group=typeof groups[number]
type Cut={group:'日常'|'运动'|'外套';fabric:string;shape:'tee'|'varsity'|'hood'|'shell'|'jersey'|'camp';colors:[string,string,string]}
/** Swatches correspond to the cuts in view/avatar. They are tiny drawings
 * of the garment, not extra mannequin renders running in the carousel. */
export const cuts:Record<Outfit,Cut>={
  home:      {group:'日常',fabric:'奶油白 · 短袖',shape:'tee',colors:['#f1e5c9','#436453','#d7c7a4']},
  court:     {group:'运动',fabric:'松柏绿 · 球衣',shape:'jersey',colors:['#175e50','#f9edcc','#d6b357']},
  trail:     {group:'外套',fabric:'橘红 · 防风夹克',shape:'shell',colors:['#d25c35','#233d42','#fbd290']},
  weave:     {group:'运动',fabric:'藏蓝 · 机能服',shape:'shell',colors:['#254454','#edaf39','#081d2d']},
  varsity:   {group:'外套',fabric:'酒红 · 棒球夹克',shape:'varsity',colors:['#81263a','#f1e6cb','#dfa950']},
  expedition:{group:'外套',fabric:'沙棕 · 冲锋衣',shape:'shell',colors:['#c7a470','#4b5945','#b35435']},
  scholar:   {group:'日常',fabric:'墨绿 · 拼色上衣',shape:'camp',colors:['#27504b','#f3f2e7','#c09d67']},
  kapok:     {group:'日常',fabric:'木棉红 · 拼色短袖',shape:'camp',colors:['#b94533','#f7e8c6','#294058']},
  mist:      {group:'外套',fabric:'雾蓝 · 连帽上衣',shape:'hood',colors:['#91a9cb','#f7f7ef','#657ca9']},
  sprig:     {group:'日常',fabric:'苔绿 · 棒球衫',shape:'varsity',colors:['#81886d','#e3d7bd','#f0d599']},
  relay:     {group:'运动',fabric:'藏青 · 运动上衣',shape:'shell',colors:['#293550','#eee5ce','#9d4f3e']},
  pine:      {group:'日常',fabric:'松青 · 短袖',shape:'tee',colors:['#235256','#224846','#306363']}
}
export function clothIcon(id:Outfit){
  const {shape,colors:[main,trim,accent]}=cuts[id],short=shape==='tee'||shape==='camp'||shape==='jersey'
  const arms=shape==='varsity'||shape==='camp'?trim:main
  const body='<path d="M25 11 Q32 15 39 11 L47 14 C49 26 43 36 46 55 Q32 58 18 55 C21 36 15 26 17 14Z" fill="'+main+'"/>'
  const sleeve=short?'M19 13 Q13 13 12 17 L6 27 16 32 21 26Z':'M19 13 Q12 13 11 20 L5 49 13 52 21 26Z'
  const arm='<path d="'+sleeve+'" fill="'+arms+'"/>'+
    '<path d="'+(short?'M6.7 25.5l10 5':'M5.4 47l8.2 2.4')+'" stroke="'+(shape==='varsity'?main:trim)+'" stroke-width="2.2"/>'+
    (shape==='shell'?'<path d="M17 15 Q12 23 8 45" stroke="'+trim+'" stroke-width="3"/>':'')
  const mark=shape==='jersey'?'<path d="M24 29h7v10h-7zM34 29h6l-4 10" stroke="'+trim+'" stroke-width="2.3"/>':
    shape==='hood'?'<path d="M23 39h18l3 9H20z" fill="'+accent+'"/><path d="M29 20v9M35 20v8" stroke="'+trim+'"/>':
    shape==='varsity'?'<path d="M20 51h24M32 20v34M20 47l5-5M44 47l-5-5" stroke="'+trim+'" stroke-width="1.3"/><path d="M36 26l2 5 1-3 1 3 2-5" stroke="'+accent+'" stroke-width="1.7"/>':
    shape==='shell'?'<path d="M32 17v38M20 43l6-5M44 43l-6-5" stroke="'+trim+'" stroke-width="1.4"/><path d="M36 25h7v5h-7z" fill="'+accent+'"/>':
    shape==='camp'?'<path d="M18 27h28v6H18z" fill="'+trim+'"/><path d="M18 32h28" stroke="'+accent+'" stroke-width="1.5"/>':''
  return '<svg aria-hidden="true" viewBox="0 0 64 64" fill="none" stroke="none" stroke-linecap="round" stroke-linejoin="round">'+
    (shape==='hood'?'<path d="M19 15C16 0 48 0 45 15" fill="'+accent+'"/>':'')+
    arm+'<g transform="translate(64 0) scale(-1 1)">'+arm+'</g>'+body+mark+
    '<path d="M25 11 Q32 24 39 11Z" fill="#122a39" opacity=".45"/><path d="M25 11 Q32 24 39 11" stroke="'+trim+'" stroke-width="2"/>'+
    '<path d="M19 20 Q22 48 28 55 L18 55 Q20 43 19 20" fill="#142c42" opacity=".13"/>'+
    '<path d="M44 26 Q39 38 40 54 L46 55Z" fill="#173439" opacity=".11"/>'+
    '<path d="M18 55 Q32 58 46 55" stroke="#152735" opacity=".2" stroke-width="1.3"/></svg>'
}
export type Combination=Pick<Persona,'outfit'|'bottom'|'shoes'|'headwear'|'headColor'|'pinSide'>
const starKey='wushan.closet.stars.1'
// Older releases saved just a kit ID. Keep those favourites in the same slot.
export function lookKey(c:Combination){
  const pieces=[c.outfit,c.bottom??'match',c.shoes??'match']
  if(c.headwear&&c.headwear!=='auto')
    return [...pieces,c.headwear,c.headwear==='none'?'default':headColour(c),...c.pinSide==='left'?['left']:[]].join('/')
  return c.bottom||c.shoes?pieces.join('/'):c.outfit
}
export function fromKey(value:string):Combination|undefined{
  const parts=value.split('/')
  const [outfit,bottom='match',pair='match',hat,ink]=parts as [Outfit,Bottom,Shoes,Headwear,HeadColor|'default']
  if(!Object.hasOwn(cuts,outfit)||!bottoms.includes(bottom)||!shoes.includes(pair)||![1,3,5,6].includes(parts.length))return
  if(parts.length===6&&(parts[5]!=='left'||!hairPin(hat)))return
  if(parts.length>=5&&(!headwear.includes(hat)||hat==='auto'||(hat==='none'?ink!=='default':ink==='default'||!headColors.includes(ink))))return
  return {outfit,...bottom!=='match'&&{bottom},...pair!=='match'&&{shoes:pair},
    ...hat&&{headwear:hat},...hairPin(hat)&&{pinSide:parts[5]==='left'?'left':'right'},...ink&&ink!=='default'&&{headColor:ink}}
}
export function loadStars(){
  const result=new Set<string>()
  try{
    const values=JSON.parse(localStorage.getItem(starKey)??'[]')
    if(Array.isArray(values))for(const id of values){
      const c=typeof id==='string'?fromKey(id):undefined
      if(c)result.add(lookKey(c))
    }
  }catch{}
  return result
}
export function storeStars(stars:Set<string>){
  try{localStorage.setItem(starKey,JSON.stringify([...stars]))}catch{}
}

const base:Record<Outfit,[Bottom,Shoes]>={
  home:['indigo','ink'],court:['track','court'],trail:['sage','runner'],weave:['track','ink'],
  varsity:['track','canvas'],expedition:['sage','leather'],scholar:['khaki','leather'],kapok:['indigo','canvas'],
  mist:['sage','runner'],sprig:['indigo','court'],relay:['track','canvas'],pine:['indigo','court']
}
// Separate the artist's coupled kit into its closest available fabric
// swatches on the first top-only change. A deliberate selection wins.
export function keepPair(p:Combination):Separates{
  return {bottom:p.bottom??base[p.outfit][0],shoes:p.shoes??base[p.outfit][1]}
}
const piece=(s:Swatch,inner:string)=>
  '<svg aria-hidden="true" viewBox="0 0 64 64" fill="'+s.main+'" stroke-linejoin="round" stroke-linecap="round">'+inner+'</svg>'
export function trouserIcon(id:Bottom){
  const s=trousers[id]
  return piece(s,'<path d="M18 6 Q32 8 46 6 L49 55 36 57 32 24 28 57 15 55 Z"/>'+
    '<path d="M19 10 L45 10 M30 10 L30 19 33 17 V10 M19 17 Q23 16 25 11 M45 17 Q41 16 39 11" stroke="#0003" fill="none"/>'+
    '<path d="M22 19 20 54 25 55 29 21 M42 19 44 54 39 55 35 21" fill="#ffffff0f"/>'+
    (id==='sage'?'<path d="M14 26H23V37L14 35Z M41 26H50L50 35 41 37Z" stroke="'+s.trim+'"/>':
      '<path d="M20 13 18 54 M44 13 46 54" fill="none" stroke="'+s.trim+'" stroke-width="'+(id==='track'?2.4:.8)+'"/>')+
    '<path d="M16 52 28 54 M36 54 48 52" stroke="#0003"/>')
}
export function shoeIcon(id:Shoes){
  const s=sneakers[id]
  return piece(s,'<path d="M5 42 L7 24 Q10 23 16 26 Q22 28 29 21 L47 34 Q59 36 59 42 Q54 48 13 47Z" stroke="#2339392b"/>'+
    '<path d="M7 27L15 29 20 42 5 42Z M23 37 L37 30 42 33 30 41Z" fill="'+s.trim+'"/>'+
    '<path d="M5 40 Q48 44 59 39 L59 45 Q51 51 6 47Z" fill="'+(id==='leather'||id==='canvas'?s.trim:'#fdfbf3')+'" stroke="#14192126"/>'+
    '<path d="M30 24 26 28 M34 27 31 31 M38 30 35 34" stroke="'+(id==='leather'?s.trim:'#fff')+'" stroke-width="2"/>')
}
export function hatIcon(kind:Headwear,ink?:HeadColor){
  const {base,deep,thread}=tints[headColour({headwear:kind,headColor:ink})]
  const shape=kind==='cap'?'<path d="M9 37 C8 7 47 6 49 36 L42 44 16 43Z"/><path d="M11 38 Q36 31 47 35 L60 44 Q43 48 29 40 L12 43Z" fill="'+deep+'"/><path d="M31 23l2 6 3-4 2 4 2-6" fill="none" stroke="'+thread+'" stroke-width="2"/><circle cx="28" cy="14" r="2" fill="'+deep+'"/>':
    kind==='bucket'?'<path d="M10 33 L16 16 Q30 12 47 17 L53 34 Q32 39 10 33Z"/><path d="M10 33 Q29 38 53 33 L61 45 Q44 55 3 45Z" /><path d="M10 33 Q29 38 53 33M6 43 Q33 50 58 43" stroke="'+deep+'" fill="none"/><path d="M34 28h10" stroke="'+thread+'" stroke-width="4"/>':
    kind==='beanie'?'<path d="M12 41 C9 1 54 0 52 41Z"/><rect x="9" y="34" width="46" height="16" rx="5" fill="'+deep+'"/><rect x="33" y="36" width="8" height="9" rx="1" fill="'+thread+'"/>':
    kind==='clip'?'<g transform="rotate(-30 32 32)" stroke="#b48851" stroke-width="1.6"><rect x="10" y="20" width="44" height="9" rx="4"/><rect x="10" y="35" width="44" height="9" rx="4" fill="'+thread+'"/></g>':
    kind==='flower'?Array.from({length:5},(_,i)=>'<ellipse cx="32" cy="19" rx="9" ry="13" transform="rotate('+72*i+' 32 32)"/>').join('')+'<circle cx="32" cy="32" r="6" fill="#dfaa40"/>':
    kind==='bow'?'<path d="M9 16 Q5 30 8 42 L32 32 56 42 Q59 30 55 16 L32 25Z"/><path d="M28 30 16 47 25 52 32 33 39 52 48 47 36 30Z" fill="'+deep+'"/><rect x="27" y="23" width="10" height="12" rx="3" fill="'+deep+'"/>':
    '<g fill="none" stroke="#70847e" stroke-width="2.6"><circle cx="32" cy="32" r="17"/><path d="'+(kind==='none'?'M20 44 44 20':'M21 32 29 40 43 25')+'"/></g>'
  return '<svg aria-hidden="true" viewBox="0 0 64 64" fill="'+base+'" stroke-linejoin="round">'+shape+'</svg>'
}
export function comboIcon(c:Combination){
  const pair=keepPair(c)
  return clothIcon(c.outfit)+(c.headwear&&c.headwear!=='none'?'<u>'+hatIcon(c.headwear,c.headColor)+'</u>':'')+'<em style="--pants:'+trousers[pair.bottom!].main+';--shoe:'+sneakers[pair.shoes!].main+'"></em>'
}
