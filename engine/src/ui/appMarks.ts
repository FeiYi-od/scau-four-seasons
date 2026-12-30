// SPDX-License-Identifier: MIT
// The HUD symbols stay monochrome. The launcher and the small physical
// display in the player's hand use the very same 4×4 RGBA source.
import {stampImage} from './stampArt'
import {btn,esc,ico,type Icon} from './icons'
import {repository} from '../../package.json'
declare const __HANDSET_ICONS__:string
let sheet:HTMLImageElement|undefined
const mounted=new WeakSet<HTMLElement>()
export function loadMarks(panel:HTMLElement,ready:()=>void){
  if(typeof __HANDSET_ICONS__==='undefined'||mounted.has(panel))return
  mounted.add(panel)
  loadExtras(ready)
  if(!sheet){
    sheet=new Image()
    sheet.decoding='async'
    sheet.src=__HANDSET_ICONS__
  }
  panel.style.setProperty('--marks','url("'+sheet.src+'")')
  if(!sheet.complete)sheet.addEventListener('load',ready,{once:true})
}
const cells=['garage','gear','photo','closet','missions','activities','powers','saves',
  'shuttle','album','settings','help','phone','weather','wallpapers','mail']
const marks:Record<string,string>={
  moon:'<path fill="#f5e4be" d="M42 7a12 12 0 1 0 12 17A13 13 0 0 1 42 7"/><path d="M31 22v27a5 5 0 0 0 10 0" fill="none" stroke="#ffe6c4" stroke-width="3" stroke-linecap="round"/><path fill="#cc4636" d="M8 40C11 17 48 17 54 40q-8-4-15 0-8-4-15 0-8-4-16 0"/><path d="M14 34h34m-37 3h40" fill="none" stroke="#ffe7c6" stroke-width="1.4"/>',
  convoy:'<path fill="#e2ffc3" d="M14 21h32l-3 29H18z"/><path fill="#699132" d="M22 25h4l1 20h-3zm11 0h4l-1 20h-3z"/><path fill="#f1ffdf" d="M11 15h10l2-4h13l2 4h10v5H11z"/><g stroke="#254033" stroke-width="4" fill="#ffe892"><circle cx="22" cy="49" r="4"/><circle cx="41" cy="49" r="4"/></g><path fill="#ffe15c" d="M47 25h14l-3 9 4 2-17 15 5-12-5-2z"/>',
  drop:'<path d="M10 29Q31 9 54 29L35 47h-6zM23 24l7 22m11-22-7 22" fill="none" stroke="#edfff6" stroke-width="2"/><path d="M7 30a25 21 0 0 1 50 0q-9-7-17 0-8-7-16 0-8-7-17 0" fill="#fff7de"/><path d="M17 26Q18 14 32 9q-9 9-8 21zm30 0Q46 14 32 9q9 9 8 21z" fill="#ffad51"/><rect x="24" y="42" width="16" height="13" rx="3" fill="#ffedb1"/><path fill="#b55429" d="M30 42h4v13h-4z"/>',
  line:'<path fill="none" stroke="#9af0ff" stroke-width="2.7" d="M4 43Q37 62 42 16M11 59Q39 46 53 7"/><path fill="#f2fdfd" d="M8 32q20-3 23-23l7 5 11-3-5 12 5 6Q27 32 24 52l-5-10-13 2 7-9z"/><path fill="#3f648d" d="M21 31l17-12-11 18z"/>',
  bag:'<rect x="24" y="9" width="16" height="14" rx="6" fill="none" stroke="#703c31" stroke-width="4"/><rect x="10" y="30" width="44" height="20" rx="6" fill="#853e29"/><rect x="15" y="15" width="34" height="40" rx="11" fill="#ffda93"/><rect x="18" y="31" width="28" height="21" rx="6" fill="#ffad51"/><path fill="#83452c" d="M21 35h22v3H21z"/><path fill="#fff6e4" d="M32 18l5 5-5 5-5-5z"/>'
}
// The original badges sit on the same inset as the handset atlas. Keep the
// raster used on the small screen local and derive it from trusted paths only.
const tones:Record<string,[string,string]>={
  convoy:['#b5df68','#31774e'],drop:['#67c6cf','#245578'],line:['#6a85c8','#182952'],
  moon:['#385462','#111b2a'],bag:['#ffb776','#bd5439']
}
const extras=new Map<string,HTMLImageElement>()
function loadExtras(ready:()=>void){
  for(const key of Object.keys(marks)){
    if(extras.has(key))continue
    const img=new Image(),[a,b]=tones[key]
    img.onload=ready
    img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 64 64">'+
      '<defs><linearGradient id="g" x2=".45" y2=".85"><stop stop-color="'+a+'"/><stop offset="1" stop-color="'+b+'"/></linearGradient></defs>'+
      '<rect width="64" height="64" rx="15" fill="url(#g)"/>'+marks[key]+'</svg>')
    extras.set(key,img)
  }
}
/*! Official GitHub mark, https://github.com/primer/octicons/blob/main/icons/mark-github-24.svg
MIT License

Copyright (c) 2026 GitHub Inc.

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE. */
const git='M10.226 17.284c-2.965-.36-5.054-2.493-5.054-5.256 0-1.123.404-2.336 1.078-3.144-.292-.741-.247-2.314.09-2.965.898-.112 2.111.36 2.83 1.01.853-.269 1.752-.404 2.853-.404 1.1 0 1.999.135 2.807.382.696-.629 1.932-1.1 2.83-.988.315.606.36 2.179.067 2.942.72.854 1.101 2 1.101 3.167 0 2.763-2.089 4.852-5.098 5.234.763.494 1.28 1.572 1.28 2.807v2.336c0 .674.561 1.056 1.235.786 4.066-1.55 7.255-5.615 7.255-10.646C23.5 6.188 18.334 1 11.978 1 5.62 1 .5 6.188.5 12.545c0 4.986 3.167 9.12 7.435 10.669.606.225 1.19-.18 1.19-.786V20.63a2.9 2.9 0 0 1-1.078.224c-1.483 0-2.359-.808-2.987-2.313-.247-.607-.517-.966-1.034-1.033-.27-.023-.359-.135-.359-.27 0-.27.45-.471.898-.471.652 0 1.213.404 1.797 1.235.45.651.921.943 1.483.943.561 0 .92-.202 1.437-.719.382-.381.674-.718.944-.943'
export const gitMark='<svg viewBox="0 0 24 24" fill="currentColor" stroke="none" aria-hidden="true"><path d="'+git+'"/></svg>'
export function mark(action:string){
  const cell=cells.indexOf(action)
  if(action==='footprints')return '<i class="app-mark stamp" aria-hidden="true">'+stampImage('app')+'</i>'
  if(action==='mods')return '<i class="app-mark mods" aria-hidden="true"><svg viewBox="0 0 48 48"><g fill="#fff"><rect x="9" y="9" width="13" height="13" rx="4"/><rect x="9" y="26" width="13" height="13" rx="4"/><rect x="26" y="26" width="13" height="13" rx="4"/></g><path stroke="#ffed99" stroke-width="4" stroke-linecap="round" d="M28 15.5h10m-5-5v10"/></svg></i>'
  if(action==='github')return '<i class="app-mark code" aria-hidden="true">'+gitMark+'</i>'
  if(Object.hasOwn(marks,action)){
    const [a,b]=tones[action]
    return '<i class="app-mark extra" aria-hidden="true" style="--from:'+a+';--to:'+b+'"><svg viewBox="0 0 64 64">'+marks[action]+'</svg></i>'
  }
  if(cell<0)return ''
  return '<i class="app-mark stock" aria-hidden="true" style="background-position:'+(cell%4*100/3)+'% '+(Math.floor(cell/4)*100/3)+'%"></i>'
}
export function appRow(action:string,image:string,title:string,subtitle=''){
  return '<button class="row" data-action="'+esc(action)+'" data-image="'+esc(image)+'">'+(mark(image)||ico('cube'))+
    '<span><b>'+esc(title)+'</b>'+(subtitle?'<small>'+esc(subtitle)+'</small>':'')+'</span>'+ico('more')+'</button>'
}
export function appTile(action:string,symbol:Icon,title:string,image=action){
  const art=mark(image)
  if(!art)return btn(action,symbol,title,'<span>'+esc(title)+'</span>','app-tile')
  return '<button type="button" class="app-tile" data-action="'+esc(action)+'" data-image="'+esc(image)+'" aria-label="'+esc(title)+'">'+
    art+'<i hidden>'+ico(symbol)+'</i><span>'+esc(title)+'</span></button>'
}
export function drawMark(ctx:CanvasRenderingContext2D,id:string,x:number,y:number,size:number){
  const cell=cells.indexOf(id)
  if(id==='mods'){
    ctx.save();ctx.translate(x-size/2,y-size/2);ctx.scale(size/48,size/48)
    const fill=ctx.createLinearGradient(8,0,35,48)
    fill.addColorStop(0,'#6cd6b8');fill.addColorStop(1,'#005846')
    ctx.beginPath();ctx.roundRect(0,0,48,48,12);ctx.fillStyle=fill;ctx.fill()
    ctx.fillStyle='white';ctx.beginPath()
    for(const [a,b] of [[9,9],[9,26],[26,26]])ctx.roundRect(a,b,13,13,4)
    ctx.fill();ctx.strokeStyle='#ffed99';ctx.lineCap='round';ctx.lineWidth=4
    ctx.stroke(new Path2D('M28 15.5h10m-5-5v10'));ctx.restore()
    return true
  }
  if(id==='github'){
    ctx.save();ctx.translate(x-size/2,y-size/2);ctx.scale(size/24,size/24)
    ctx.beginPath();ctx.roundRect(0,0,24,24,5.9);ctx.fillStyle='#151824';ctx.fill()
    ctx.translate(3,3);ctx.scale(.75,.75);ctx.fillStyle='white';ctx.fill(new Path2D(git));ctx.restore()
    return true
  }
  const badge=extras.get(id)
  if(badge?.naturalWidth){
    ctx.drawImage(badge,x-size/2,y-size/2,size,size)
    return true
  }
  if(!sheet?.naturalWidth||cell<0)return false
  const s=sheet.naturalWidth/4,width=size*1.1
  ctx.drawImage(sheet,(cell%4)*s,Math.floor(cell/4)*s,s,s,x-width/2,y-width/2,width,width)
  return true
}
export function projectPage(){
  const link=(path:string,icon:Icon,text:string,description:string)=>
    '<a class="row" target="_blank" rel="noopener noreferrer" href="'+esc(repository.url+path)+'">'+ico(icon)+
    '<span><b>'+text+'</b><small>'+description+'</small></span>'+ico('go')+'</a>'
  return '<section class="project-app"><header>'+mark('github')+'<b>游历五山</b><small>'+esc(repository.url.split('/').slice(-2).join(' / '))+'</small></header>'+
    link('','github','打开开源仓库','查看项目与最新版本')+
    link('/tree/main/'+repository.directory,'axes','五山引擎','运行、调试与扩展')+
    link('/tree/main/game','game','自定义玩法','创建你的第一个玩法包')+
    link('/blob/main/CONTRIBUTING.md','cube','共建指南','建筑、角色与玩法投稿')+
    link('/issues','info','反馈问题','报告故障或提出建议')+'</section>'
}
