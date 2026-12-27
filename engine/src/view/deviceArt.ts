// SPDX-License-Identifier: MIT
import {posters,paintPoster} from './colourPapers'
import {campusPaper} from './campusPaper'
// Paint once for both the open phone and the screen in the actor’s hand.
const classics=[
  {id:'campus',title:'湖畔时光',inks:['#113544','#477e78','#a8dbc5','#507d69','#113f3c','#052632']},
  {id:'jade',title:'青岚',inks:['#113544','#477e78','#a8dbc5','#507d69','#113f3c','#052632']},
  {id:'orchid',title:'花信',inks:['#39234d','#865677','#f2b4a4','#ec8281','#984071','#291c44']},
  {id:'tide',title:'潮汐',inks:['#0a2d53','#35649a','#b7e8f4','#4db3dc','#1564a1','#081e44']},
  {id:'ink',title:'夜航',inks:['#16192b','#35364a','#c4baba','#655d71','#282c49','#090d1d']}
] as const
export const papers=[...posters,...classics] as const
export const clockColour=(id:string)=>posters.find(p=>p.id===id)?.text??'#ffffff'
export const wallKey='wushan.handset.wall.1'
export function chosenPaper(){
  try{
    const id=localStorage.getItem(wallKey)
    if(id==='custom'||papers.some(p=>p.id===id))return id!
  }catch{}
  return papers[0].id
}
export function drawWallpaper(canvas:HTMLCanvasElement,photo?:HTMLImageElement,id=chosenPaper(),hour=8,weather:string='clear'){
  if(!photo&&posters.some(p=>p.id===id))return paintPoster(canvas,id)
  if(!photo&&id==='campus')return campusPaper(canvas,hour,weather)
  const c=canvas.getContext('2d')!
  const w=canvas.width,h=canvas.height
  if(photo?.naturalWidth){
    const k=Math.max(w/photo.naturalWidth,h/photo.naturalHeight)
    const x=photo.naturalWidth*k,y=photo.naturalHeight*k
    c.drawImage(photo,(w-x)/2,(h-y)/2,x,y)
    const scrim=c.createLinearGradient(0,0,0,h)
    scrim.addColorStop(0,'#04151d87');scrim.addColorStop(.52,'#08152126');scrim.addColorStop(.8,'#01161fb8');scrim.addColorStop(1,'#0614268c')
    c.fillStyle=scrim;c.fillRect(0,0,w,h)
    return
  }
  const [a,b,l,m,d,e]=(classics.find(p=>p.id===id)??classics[0]).inks
  c.save()
  c.scale(w/360,h/740)
  const blend=(g:CanvasGradient,...tones:string[])=>{
    tones.forEach((tone,i)=>g.addColorStop(i/(tones.length-1),tone))
    return g
  }
  const field=(g:CanvasGradient)=>{c.fillStyle=g;c.fillRect(0,0,360,740)}
  field(blend(c.createLinearGradient(98,24,268,732),a,b,m,e))
  const light=(x:number,y:number,r:number,color:string)=>field(blend(c.createRadialGradient(x,y,0,x,y,r),color+'db',color+'62',color+'00'))
  const fold=(path:string,g:CanvasGradient,edge='#ffffff36')=>{
    const profile=new Path2D(path)
    c.fillStyle=g;c.fill(profile);c.strokeStyle=edge;c.lineWidth=.72;c.stroke(profile)
  }
  if(id==='orchid'){
    light(320,286,318,l)
    fold('M -20 45 C 56 255 446 151 364 644 L 364 788 H-20Z',blend(c.createLinearGradient(278,172,53,552),l,m,d,a))
    fold('M390 293 C 212 395 -21 315 -57 574 L-57 860 H390Z',blend(c.createLinearGradient(78,380,230,721),l,d,e))
    fold('M-30 408 Q 211 438 324 770 H-30Z',blend(c.createLinearGradient(-55,452,231,772),m,a,d))
  }else if(id==='tide'){
    light(55,322,289,l)
    fold('M-33 303 C 99 351 168 171 396 272 L396 822 H-33Z',blend(c.createLinearGradient(145,218,242,482),l,m,d,a))
    fold('M-27 514 C 102 316 276 481 406 306 L406 792 H-27Z',blend(c.createLinearGradient(181,338,220,605),l,m,d,e))
    fold('M-24 394 C65 564 298 380 410 500 V800 H-24Z',blend(c.createLinearGradient(96,434,183,719),m,d,e,b))
  }else if(id==='ink'){
    light(277,360,255,b)
    for(let i=0;i<4;i++){
      c.save();c.translate(42+101*i,408-i*21);c.rotate(.51)
      c.beginPath();c.ellipse(0,0,134,544,0,0,Math.PI*2)
      c.fillStyle=blend(c.createLinearGradient(-140,0,142,0),e,a,b,d,m,l)
      c.fill();c.lineWidth=.8;c.strokeStyle='#d0deff45';c.stroke();c.restore()
    }
    field(blend(c.createLinearGradient(0,0,0,740),a+'cc',a+'18',e+'a6'))
  }else{
    light(335,257,275,l)
    fold('M-4 482 C142 240 231 381 380 101 L380 800 H-4Z',blend(c.createLinearGradient(142,226,303,458),l,'#89cfaf',m,d))
    fold('M-10 195 C47 418 273 283 386 526 L386 848 H-10Z',blend(c.createLinearGradient(152,285,40,538),'#cfdfb1','#77b99d',d,e))
    fold('M-29 704 C140 328 248 543 388 255 V902 H-29Z',blend(c.createLinearGradient(270,326,397,613),l,'#409388','#135755',e))
    fold('M-29 368 Q208 438 321 787 H-29Z',blend(c.createLinearGradient(114,379,3,692),m,'#21615c',a,e))
  }
  field(blend(c.createLinearGradient(0,0,0,740),'#0718223b','#10253105','#07122362','#09122439'))
  c.restore()
}
