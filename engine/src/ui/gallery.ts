// SPDX-License-Identifier: MIT
import type {CameraRoll} from '../view/cameraRoll'
import {ico,clock,esc} from './icons'
import {setPaper} from './homeWallpaper'

/** The phone and the physical camera share one local camera roll. Blobs
 * are never put in an agent snapshot, analytics event or network request. */
export class Gallery{
  private urls:string[]=[]
  private visit=0
  private surface?:HTMLElement
  private active?:HTMLImageElement
  private origin?:{top:number;item:HTMLElement}
  constructor(private roll:CameraRoll,private preview?:(open:boolean)=>void){}
  dispose(){
    ++this.visit
    this.surface=undefined;this.active=undefined;this.origin=undefined
    for(const u of this.urls)URL.revokeObjectURL(u)
    this.urls.length=0
  }
  get zoomed(){return !!this.active}
  html(){
    return '<section class="camera-roll"><div class="filmstrip"></div><div class="photo-detail" hidden></div></section>'
  }
  mount(panel:HTMLElement){
    this.surface=panel.querySelector('.camera-roll')!
    const visit=this.visit
    void this.roll.settled().then(()=>{
      if(visit===this.visit)this.grid()
    })
  }
  grid(){
    if(!this.surface)return
    this.active=undefined
    const grid=this.surface.querySelector<HTMLElement>('.filmstrip')!
    this.surface.querySelector<HTMLElement>('.photo-detail')!.hidden=true
    if(!grid.hidden&&grid.childElementCount)return
    grid.hidden=false
    if(this.origin){
      const {top,item}=this.origin
      this.origin=undefined
      this.preview?.(false)
      this.surface.parentElement!.scrollTop=top
      item.focus({preventScroll:true})
    }
    if(grid.childElementCount)return
    const count=this.roll.shots.length
    grid.innerHTML=count?'<header><b>'+count+' 张照片</b><small>'+(this.roll.volatile?'仅限本次游戏':'最近 24 张 · 仅本机')+'</small></header>':
      '<div class="roll-empty">'+ico('camera')+'<strong>还没有照片</strong><button data-action="photo">打开相机</button></div>'
    for(const [n,shot] of this.roll.shots.entries()){
      const b=document.createElement('button'),img=document.createElement('img')
      const url=URL.createObjectURL(shot.blob)
      this.urls.push(url)
      img.src=url;img.alt=shot.place+' · '+clock(shot.hour);img.decoding='async';img.loading='lazy'
      b.dataset.action='inspect-shot:'+n
      b.append(img);grid.append(b)
    }
  }
  inspect(n:number){
    if(!this.surface||!this.urls[n])return
    const item=this.roll.shots[n]
    if(!item)return
    const details=this.surface.querySelector<HTMLElement>('.photo-detail')!
    const grid=this.surface.querySelector<HTMLElement>('.filmstrip')!
    const thumb=grid.querySelector<HTMLElement>('[data-action="inspect-shot:'+n+'"]')!
    this.origin={top:this.surface.parentElement!.scrollTop,item:thumb}
    grid.hidden=true;details.hidden=false
    this.preview?.(true)
    this.surface.parentElement!.scrollTop=0
    details.innerHTML='<header><button data-action="album-grid">'+ico('less')+'全部</button><span>'+esc(item.place)+' · '+clock(item.hour)+'</span></header>'+
      '<img alt="'+esc(item.place)+'"><footer><a download="五山-'+item.at+(item.blob.type==='image/png'?'.png':'.jpg')+'">'+
        ico('download')+'保存原图</a><button data-action="make-wall">'+ico('phone')+'设为壁纸</button></footer>'
    details.querySelector('a')!.href=this.urls[n]
    this.active=details.querySelector('img')!;this.active.src=this.urls[n]
  }
  apply(){
    const img=this.active
    if(!img?.naturalWidth)return false
    // Preserve the full original. Keep a small private derivative so that
    // the chosen paper survives eviction from the local roll.
    const canvas=document.createElement('canvas')
    canvas.width=684;canvas.height=1390
    const k=Math.max(684/img.naturalWidth,1390/img.naturalHeight)
    const w=img.naturalWidth*k,h=img.naturalHeight*k
    canvas.getContext('2d')!.drawImage(img,(684-w)/2,(1390-h)/2,w,h)
    return setPaper('custom',canvas.toDataURL('image/jpeg',.91))
  }
}
