// SPDX-License-Identifier: MIT
import * as T from 'three'
import type {World} from '../kernel/world'
import type {View} from '../view/scene'
import {Turntable} from '../view/turntable'
import {remaining} from '../systems/handheld'
import {canPair,freeGrip,heldBy,sideOf} from '../systems/hands'
import {capacity} from '../content/loads'
import {clock,esc} from './icons'

/** Create product views of the actual objects, preserving the matrices
 * and materials in the live scene. Repaint only while the app is open. */
function still(view:View,c:HTMLCanvasElement,id:string){
  const source=view.bindings.get(id)?.mesh,e=view.w.defs.get(id),kind=e?.grip?.tool
  if(!source||!kind||!c.clientWidth)return
  const obj=source.clone(),scene=new T.Scene()
  obj.visible=true;obj.position.set(0,0,0);obj.rotation.set(0,0,0)
  if(kind==='blaster')obj.rotation.set(.20,1.18,.13,'ZYX')
  if(kind==='camera')obj.rotation.set(.21,Math.PI-.55,.13,'ZYX')
  if(kind==='racket')obj.rotation.set(-.23,.51,-.67,'ZYX')
  const box=new T.Box3().setFromObject(obj)
  if(box.isEmpty())return
  const size=box.getSize(new T.Vector3())
  obj.position.sub(box.getCenter(new T.Vector3()))
  const aspect=c.clientWidth/c.clientHeight,height=Math.max(size.y,size.x/aspect)*.57
  const cam=new T.OrthographicCamera(-aspect*height,aspect*height,height,-height,.01,20)
  cam.position.set(0,0,3)
  const key=new T.DirectionalLight(0xfff7e2,2.4),fill=new T.DirectionalLight(0xf1fcff,1.5)
  key.position.set(2,5,3);fill.position.set(-4,2,-3)
  scene.add(obj,key,fill,new T.HemisphereLight(0xffffff,0xc8cbde,1.78))
  const photo=new Turntable(view.renderer,c)
  try{photo.paint(scene,cam)}finally{photo.dispose()}
}

export class Gear{
  private urls:string[]=[]
  private observer?:ResizeObserver
  constructor(private w:World,private view:View){}
  dispose(){
    this.observer?.disconnect()
    for(const url of this.urls)URL.revokeObjectURL(url)
    this.urls.length=0
  }
  html(){
    const w=this.w,a=w.actor,d=a.device
    const held=a.held?w.defs.get(a.held):undefined
    const busy=!!(a.riding||a.transition||a.seated||d?.pass||d?.feed)
    // Partners are capabilities on the entities. A new colour, prop or
    // free-handed pair needs no UI registry or hard-coded combination.
    const list=[...w.tools].sort((x,y)=>{
      const rank=(e:typeof x)=>heldBy(a,e.id)?0:held&&canPair(held,e)?1:
        e.grip?.handling?.stance==='long'?2:e.grip?.handling?.paired?3:4
      return rank(x)-rank(y)
    })
    const cards=list.map((e,i)=>{
      const kind=e.grip!.tool!,using=heldBy(a,e.id)
      const side=d&&using?sideOf(d,e.id):undefined
      const pair=held&&!d?.offhand&&!using&&canPair(held,e)
      const label=using?side&&d?.offhand?'放下'+(side==='left'?'左手':'右手'):'放下':pair?'一起拿':a.held?'手上有物':a.riding?'驾驶中':a.seated?'就座中':'拿取'
      const action=using?side&&d?.offhand?'release-hand:'+side:'drop':'equip:'+e.id
      const block=!using&&(busy||!!a.held&&!pair)
      const [title,...tail]=e.name.split(' · ')
      const extra=tail.join(' · ')||(kind==='camera'?'照相机':kind==='racket'?'羽毛球拍':kind==='prop'?'随身物件':'软球玩具')
      const note=kind==='blaster'?remaining(e,w.state)+' / '+capacity(e)+' 发':
        kind==='camera'?'1–4× 变焦':kind==='racket'?'高远 · 吊球 · 扣杀':using?'使用中':''
      const partner=!busy&&!a.held&&list.find((x,j)=>j>i&&canPair(e,x))
      const swap=using&&freeGrip(e)&&!d?.offhand&&!busy
      const option=partner?'<button class="gear-option" data-action="pair:'+esc(e.id)+':'+esc(partner.id)+'">双持 · '+esc(partner.name.split(' · ').pop()!)+'</button>':
        swap?'<button class="gear-option" data-action="device-swap">换到'+(side==='left'?'右手':'左手')+'</button>':''
      return '<div class="gear-group '+kind+(using?' equipped':'')+(e.grip?.handling?.stance==='long'?' long':'')+'">'+
        '<button class="gear-item '+kind+'" data-action="'+esc(action)+'"'+(block?' disabled':'')+'>'+
        '<canvas aria-hidden="true" data-kit="'+esc(e.id)+'"></canvas><span><strong>'+esc(title)+'</strong><small>'+
        esc(extra)+(note?' · '+esc(note):'')+'</small></span><em>'+label+'</em></button>'+option+'</div>'
    })
    return '<div class="pocket-gear">'+cards.join('')+'</div><section class="contact-print" hidden>'+
      '<h3>最近拍摄</h3><div></div><small></small></section>'
  }
  mount(panel:HTMLElement){
    const target=panel.querySelector<HTMLElement>('.contact-print')!
    this.observer=new ResizeObserver(entries=>{
      for(const item of entries){
        const c=item.target as HTMLCanvasElement
        if(c.isConnected&&c.dataset.kit)still(this.view,c,c.dataset.kit)
      }
    })
    for(const c of panel.querySelectorAll('canvas[data-kit]'))this.observer.observe(c)
    const roll=this.view.album
    void roll.load().then(()=>{
      if(!target.isConnected||!roll.shots.length)return
      const strip=target.querySelector('div')!
      for(const shot of roll.shots){
        const a=document.createElement('a'),img=document.createElement('img')
        const link=URL.createObjectURL(shot.blob)
        this.urls.push(link)
        a.href=img.src=link
        a.download='五山-'+shot.at+(shot.blob.type==='image/png'?'.png':'.jpg');img.alt=shot.place+' · '+clock(shot.hour)
        a.title='保存 '+img.alt;img.loading='lazy'
        a.append(img);strip.append(a)
      }
      target.querySelector('small')!.textContent=roll.volatile?'本次游戏内保留，点照片下载':'本机保留最近 24 张，点照片下载'
      target.hidden=false
    })
  }
}
