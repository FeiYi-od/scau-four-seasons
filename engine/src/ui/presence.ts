// SPDX-License-Identifier: MIT
// A presentation preference cannot add a rule, cancel a trip or change a replay.
// Release an idle screen to the scene. Mouse movement or a single touch restores
// the controls, without a modal tutorial or any permanent help text.
const key='wushan.controls.guide'
const radarKey='wushan.controls.minimap'
// The HUD wakes in capture, before the canvas sees the press. Remember
// that press only, so another finger or a fast second tap still works.
const wakeTouches=new WeakSet<PointerEvent>()
export const wokeControls=(event:PointerEvent)=>wakeTouches.has(event)

export class Presence{
  private pointers=new Set<number>()
  private last=performance.now()
  private asleep=false
  guided=false
  minimap=true
  constructor(private root:HTMLElement,private compact:boolean){
    try{
      this.guided=localStorage.getItem(key)==='on'
      this.minimap=localStorage.getItem(radarKey)!=='off'
    }catch{}
    this.apply()
    const release=(event:PointerEvent)=>{
      if(this.pointers.delete(event.pointerId))this.wake()
    }
    window.addEventListener('pointerdown',event=>{
      if(this.compact||event.pointerType==='touch'){
        if(this.asleep&&event.pointerType==='touch')wakeTouches.add(event)
        this.pointers.add(event.pointerId);this.wake()
      }else if(!(event.target instanceof HTMLCanvasElement))this.wake()
      else this.fade()
    },true)
    window.addEventListener('pointerup',release,true)
    window.addEventListener('pointercancel',release,true)
    window.addEventListener('blur',()=>{this.pointers.clear();this.fade()})
    window.addEventListener('pointermove',event=>{
      if(event.pointerType==='mouse'&&!event.buttons&&!document.pointerLockElement&&event.clientX>=0&&event.clientY>=0)this.wake()
    },{passive:true})
    window.addEventListener('keydown',event=>{
      if(!event.metaKey&&!event.ctrlKey&&!event.altKey&&!this.compact&&event.code!=='Tab')this.fade()
    },true)
    root.addEventListener('focusin',event=>{
      if(event.target instanceof HTMLElement&&event.target.matches(':focus-visible'))this.wake()
    })
    if(!compact)this.fade()
  }
  private apply(){
    this.root.classList.toggle('immersive',!this.guided)
  }
  toggleMap(){
    this.minimap=!this.minimap
    try{localStorage.setItem(radarKey,this.minimap?'on':'off')}catch{}
    return this.minimap
  }
  toggle(){
    this.guided=!this.guided
    this.apply()
    try{localStorage.setItem(key,this.guided?'on':'off')}catch{}
    if(this.compact||this.guided)this.wake()
    else this.fade()
  }
  wake(){
    this.last=performance.now()
    if(this.asleep){this.asleep=false;this.root.classList.remove('resting')}
  }
  fade(){
    if(!this.guided&&!this.asleep){
      this.asleep=true;this.root.classList.add('resting')
    }
  }
  frame(){
    if(!this.asleep&&!this.guided&&!this.pointers.size&&performance.now()-this.last>(this.compact?3050:1600)){
      if(!this.compact&&this.root.querySelector('#quick button:hover, #quick button:focus-visible'))return
      this.fade()
    }
  }
}
