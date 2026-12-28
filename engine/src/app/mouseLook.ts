// SPDX-License-Identifier: MIT
/**
 * One relative mouse stream for the game. Only direct play gestures start a
 * session. A modal temporarily hands the cursor back. A manual unlock ends it.
 * Embedded WebViews may not implement Pointer Lock or may forbid it entirely.
 */
export class MouseLook{
  private mode:'idle'|'request'|'locked'|'window'='idle'
  private intent=false
  private resumeIntent=false
  private suspended=false
  private tried=false
  private ticket=0
  private previous?:[number,number]
  private timer?:number
  constructor(private canvas:HTMLCanvasElement,private move:(dx:number,dy:number)=>void,
              private released:()=>void){
    document.addEventListener('pointerlockchange',()=>{
      if(document.pointerLockElement===canvas){
        if(!this.intent||this.suspended){document.exitPointerLock();return}
        this.set('locked')
      }else if(this.mode==='locked'){
        // Browsers usually consume Esc themselves. Do not recapture on
        // the next movement key or return a stuck button to the player.
        this.end()
        this.released()
      }
    })
    document.addEventListener('pointerlockerror',()=>{
      if(this.mode==='request'&&!document.pointerLockElement)this.set('window')
    })
    // Under Pointer Lock Chromium and WebKit need only agree on mousemove.
    // Listening to both relative pointermove and mousemove doubles the angle.
    document.addEventListener('mousemove',e=>{
      if(this.locked)this.move(e.movementX,e.movementY)
    })
    canvas.addEventListener('pointerleave',()=>{this.previous=undefined})
  }
  // The lock can already belong to the canvas when the browser is still
  // queuing pointerlockchange. Accept relative input in that interval,
  // but stop immediately on a modal or a manual release.
  get locked(){return this.engaged&&document.pointerLockElement===this.canvas}
  get engaged(){return this.intent&&!this.suspended}
  private set(mode:typeof this.mode){
    window.clearTimeout(this.timer)
    this.mode=mode
    this.previous=undefined
  }
  private start(){
    if(this.engaged||this.suspended)return
    this.intent=true;this.tried=true
    const id=++this.ticket
    const fallback=()=>{
      if(id===this.ticket&&this.mode==='request')this.set('window')
    }
    if(document.pointerLockElement===this.canvas){this.set('locked');return}
    this.set('request')
    if(typeof this.canvas.requestPointerLock!=='function'){fallback();return}
    // Older implementations dispatch an event without returning a Promise.
    this.timer=window.setTimeout(fallback,1100)
    try{this.canvas.requestPointerLock()?.catch(fallback)}
    catch{fallback()}
  }
  enter(){this.start()}
  movementKey(){
    if(!this.tried&&matchMedia('(any-pointer:fine)').matches)this.start()
  }
  // Keep looking without holding a button if native capture is unavailable.
  // Absolute positions are local to a single continuous visit to the canvas.
  follow(e:PointerEvent){
    if(e.pointerType!=='mouse'||!this.engaged)return false
    if(this.locked||this.mode==='locked')return true
    if(this.mode==='request')return false
    if(e.target!==this.canvas){this.previous=undefined;return false}
    const old=this.previous
    this.previous=[e.clientX,e.clientY]
    if(old)this.move(e.clientX-old[0],e.clientY-old[1])
    return true
  }
  toggle(){
    if(this.engaged){this.end();this.released()}
    else this.start()
  }
  suspend(){
    if(this.suspended)return
    const remember=this.engaged
    this.end()
    this.resumeIntent=remember
    this.suspended=true
  }
  resume(){
    this.suspended=false
    if(this.resumeIntent){
      this.resumeIntent=false
      this.start()
    }
  }
  end(){
    this.ticket++
    this.resumeIntent=false
    this.intent=false
    this.set('idle')
    if(document.pointerLockElement===this.canvas)document.exitPointerLock()
  }
}
