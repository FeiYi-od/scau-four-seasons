// SPDX-License-Identifier: MIT
import {drawWallpaper,clockColour,chosenPaper,wallKey,papers} from '../view/deviceArt'
import {ico,esc} from './icons'
import {mark} from './appMarks'
const custom='wushan.handset.image.1'
export function homeWallpaper(canvas:HTMLCanvasElement,complete:()=>void,hour=8,weather:string='clear'){
  const id=chosenPaper()
  canvas.parentElement?.style.setProperty('--clock-ink',clockColour(id))
  canvas.classList.toggle('scenic',clockColour(id)==='#ffffff')
  drawWallpaper(canvas,undefined,id,hour,weather)
  if(chosenPaper()!=='custom')return
  const img=new Image()
  img.onload=()=>{
    if(!canvas.isConnected||chosenPaper()!=='custom')return
    drawWallpaper(canvas,img);complete()
  }
  try{const uri=localStorage.getItem(custom);if(uri?.startsWith('data:image/jpeg;base64,'))img.src=uri}catch{}
}
export function setPaper(id:string,data?:string){
  if(id!=='custom'&&!papers.some(p=>p.id===id))return false
  try{
    if(id==='custom'){
      if(data?.startsWith('data:image/jpeg;base64,'))localStorage.setItem(custom,data)
      else if(!localStorage.getItem(custom))return false
    }
    localStorage.setItem(wallKey,id)
    return true
  }catch{return false}
}
export function wallpapers(time:string){
  const current=chosenPaper()
  // A miniature lockup shows exactly where high-contrast colours will sit.
  // Reuse the decoded handset sheet and avoid live miniature renderers.
  const row=['garage','gear','closet','missions'].map(mark).join('')
  const dock=['shuttle','photo','help','settings'].map(mark).join('')
  const item=(id:string,title:string)=>'<button data-action="wall:'+id+'" aria-label="'+title+'" aria-pressed="'+(current===id)+
    '"><span class="paper-screen" aria-hidden="true"><canvas width="236" height="480" data-design="'+id+'"></canvas>'+
    '<time style="color:'+clockColour(id)+'">'+esc(time)+'</time><i>'+row+'</i><i>'+dock+'</i></span>'+
    '<span class="paper-caption">'+title+ico('check')+'</span></button>'
  let hasPhoto=false
  try{hasPhoto=!!localStorage.getItem(custom)}catch{}
  const cover=(id:string)=>id==='custom'?item('custom','我的照片'):item('campus','湖畔时光')
  const group=(list:typeof papers[number][])=>list.map(p=>item(p.id,p.title)).join('')
  return '<div class="papers">'+group(papers.filter(p=>'text' in p))+
    '<h3>校园与照片</h3>'+cover('campus')+(hasPhoto?cover('custom'):'')+
    '<button class="pick-wall'+(hasPhoto?' wide':'')+'" data-action="album">'+ico('camera')+'选择照片</button>'+
    '<h3>流光</h3>'+group(papers.filter(p=>!('text' in p)&&p.id!=='campus'))+'</div>'
}
export function paintPapers(panel:HTMLElement,hour:number,weather:string){
  for(const c of panel.querySelectorAll<HTMLCanvasElement>('canvas[data-design]')){
    if(c.dataset.design!=='custom')drawWallpaper(c,undefined,c.dataset.design,hour,weather)
    else{
      const i=new Image()
      i.onload=()=>drawWallpaper(c,i)
      try{i.src=localStorage.getItem(custom)??''}catch{}
    }
  }
}
