// SPDX-License-Identifier: MIT
import {drawWallpaper,chosenPaper,wallKey,papers} from '../view/deviceArt'
import {ico} from './icons'
const custom='wushan.handset.image.1'
export function homeWallpaper(canvas:HTMLCanvasElement,complete:()=>void,hour=8,weather:string='clear'){
  drawWallpaper(canvas,undefined,chosenPaper(),hour,weather)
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
export function wallpapers(){
  const item=(id:string,title:string)=>'<button data-action="wall:'+id+'" aria-pressed="'+(chosenPaper()===id)+
    '"><canvas width="280" height="560" data-design="'+id+'"></canvas><span>'+title+'</span>'+ico('check')+'</button>'
  let hasPhoto=false
  try{hasPhoto=!!localStorage.getItem(custom)}catch{}
  return '<div class="papers">'+papers.map(p=>item(p.id,p.title)).join('')+(hasPhoto?item('custom','我的照片'):'')+
    '<button class="pick-wall" data-action="album">'+ico('camera')+'选择照片</button></div>'
}
export function paintPapers(panel:HTMLElement){
  for(const c of panel.querySelectorAll<HTMLCanvasElement>('canvas[data-design]')){
    if(c.dataset.design!=='custom')drawWallpaper(c,undefined,c.dataset.design)
    else{
      const i=new Image()
      i.onload=()=>drawWallpaper(c,i)
      try{i.src=localStorage.getItem(custom)??''}catch{}
    }
  }
}
