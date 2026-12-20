// SPDX-License-Identifier: MIT
import type {View} from '../view/scene'
import type {AudioBus} from '../app/sound'
import {btn} from './icons'

export function viewfinder(){
  return `<section id="camera" hidden aria-label="手机相机">
    ${btn('end-photo','close','退出相机')}
    <div class="sensor"><span>照片</span><small>后置</small></div>
    <div class="camera-tray"><div class="focal">
      <button data-action="photo-zoom:1" aria-label="标准焦距" aria-pressed="true">1×</button>
      <button data-action="photo-zoom:2" aria-label="两倍变焦" aria-pressed="false">2</button>
    </div><div class="photo-controls">
      ${btn('photo-roll','picture','查看照片')}
      <button data-action="shoot" aria-label="拍摄" title="拍摄（空格）"></button>
      ${btn('camera','switch','切换自拍与后置镜头')}
    </div></div><output aria-live="polite"></output>
  </section>`
}

export class Viewfinder{
  private preview?:string
  private writing=false
  constructor(private el:HTMLElement,private v:View,private sound:AudioBus){}
  enter(){
    this.v.phoneLens={side:'rear',zoom:1}
    this.el.hidden=false;this.sync()
    void this.v.album.load().then(()=>this.latest())
  }
  leave(){
    this.v.phoneLens=undefined
    this.el.hidden=true
    if(this.preview)URL.revokeObjectURL(this.preview)
    this.preview=undefined
    this.el.querySelector('img')?.remove()
  }
  private latest(){
    const newest=this.v.album.shots[0]
    if(!newest||this.el.hidden)return
    const btn=this.el.querySelector<HTMLElement>('[data-action="photo-roll"]')!
    if(this.preview)URL.revokeObjectURL(this.preview)
    const thumb=btn.querySelector('img')??btn.appendChild(new Image())
    thumb.alt='';thumb.src=this.preview=URL.createObjectURL(newest.blob)
  }
  private sync(){
    const lens=this.v.phoneLens!
    for(const [i,b] of this.el.querySelectorAll('button[data-action^="photo-zoom"]').entries()){
      const value=lens.side==='selfie'?(i===0?.7:1):i+1
      const chosen=lens.zoom===value
      b.setAttribute('aria-label',value+' 倍焦距')
      b.setAttribute('aria-pressed',String(chosen))
      b.textContent=value+(chosen?'×':'')
    }
    this.el.querySelector('small')!.textContent=lens.side==='selfie'?'自拍':'后置'
    this.el.querySelector('output')!.textContent=''
  }
  act(name:string,id?:string){
    const lens=this.v.phoneLens
    if(!lens)return
    if(name==='photo-zoom'){
      lens.zoom=lens.side==='selfie'?(id==='2'?1:.7):id==='2'?2:1
      this.sync()
    }else if(name==='camera'){
      lens.side=lens.side==='selfie'?'rear':'selfie';lens.zoom=1
      this.sync()
      if(!this.v.reducedMotion)this.el.querySelector('[data-action="camera"] svg')?.animate(
        [{transform:'rotate(0)'},{transform:'rotate(180deg)'}],{duration:310})
    }else if(name==='shoot'&&!this.writing){
      const shot=this.v.takePhonePhoto()
      if(!shot)return
      this.sound.shutter()
      if(!this.v.reducedMotion)this.el.animate([{backgroundColor:'#0006'},{backgroundColor:'transparent'}],{duration:200})
      this.writing=true
      void shot.then(saved=>{
        this.writing=false
        if(this.el.hidden)return
        this.latest()
        const note=this.el.querySelector('output')!
        note.textContent=!saved?'照片未保存':this.v.album.volatile?'已拍摄 · 仅本次游戏可见':''
      })
    }
  }
}
