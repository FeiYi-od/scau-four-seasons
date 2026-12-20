// SPDX-License-Identifier: MIT
import {screenPoint} from '../app/display'
import * as T from 'three'
import {Turntable} from './turntable'
import {createAvatar} from './avatar'
import {dress,type Wardrobe} from '../app/wardrobe'
import type {Persona} from '../systems/persona'

/** Studio turntable. A second pose, never a second WebGL context. Submit
 * to a private target only on a garment change, resize or drag. */
export class Fitting{
  private scene=new T.Scene()
  private camera=new T.PerspectiveCamera(31,1,.04,25)
  private model:ReturnType<typeof createAvatar>
  private target:Turntable
  private yaw=Math.PI-.33
  private close=false
  private focus:'body'|'legs'|'feet'|'head'='body'
  private priorZoom=false
  private priorYaw=this.yaw
  private pan=0
  facePin(left:boolean,smooth=true){
    cancelAnimationFrame(this.pan)
    if(this.focus!=='head')return
    const end=Math.PI+(left?-.51:.51)
    const turn=Math.atan2(Math.sin(end-this.yaw),Math.cos(end-this.yaw))
    if(!smooth||window.matchMedia('(prefers-reduced-motion: reduce)').matches){
      this.yaw=end;this.queue();return
    }
    const start=this.yaw,begin=performance.now()
    const frame=(now:number)=>{
      const t=Math.min(1,Math.max(0,(now-begin)/274))
      this.yaw=start+turn*t*t*(3-2*t)
      this.queue()
      if(t<1)this.pan=requestAnimationFrame(frame)
    }
    this.pan=requestAnimationFrame(frame)
  }
  region(focus:typeof this.focus,left=false){
    cancelAnimationFrame(this.pan)
    if(this.focus!=='head'&&focus==='head'){this.priorZoom=this.close;this.priorYaw=this.yaw;this.close=true;this.yaw=Math.PI+(left?-.5:.5)}
    if(this.focus==='head'&&focus!=='head'){this.close=this.priorZoom;this.yaw=this.priorYaw}
    this.focus=focus;this.queue()
    return this.close
  }
  private pending=0
  private visible=false
  private generation=0
  private crown=1
  private rack:ReturnType<Wardrobe['rack']>
  private observer:ResizeObserver
  constructor(renderer:T.WebGLRenderer,private library:Wardrobe,readonly canvas:HTMLCanvasElement){
    const avatar=this.model=createAvatar(library.body)
    this.rack=library.rack(avatar)
    avatar.firstPerson(false)
    this.target=new Turntable(renderer,canvas)
    const light=(color:number,power:number,x:number,y:number,z:number)=>{
      const s=new T.DirectionalLight(color,power)
      s.position.set(x,y,z)
      this.scene.add(s)
    }
    light(0xfff1d9,2.04,-2.6,4.1,3.15)
    light(0xd3e5ff,.72,2.1,1.45,2.4)
    light(0xffeed1,3,1.45,2.5,-2.4)
    this.scene.add(new T.HemisphereLight(0xf8fbff,0xffdec3,1.16),avatar.root)
    this.observer=new ResizeObserver(()=>this.queue())
    this.observer.observe(canvas)
    let drag=-1,start=0,initial=0
    canvas.onpointerdown=e=>{
      if(drag>=0)return
      cancelAnimationFrame(this.pan)
      drag=e.pointerId;start=screenPoint(e).x;initial=this.yaw;canvas.setPointerCapture(drag)
    }
    canvas.onpointermove=e=>{
      if(drag!==e.pointerId)return
      this.yaw=initial+(screenPoint(e).x-start)*Math.PI*1.65/Math.max(1,canvas.clientWidth)
      this.queue()
    }
    canvas.onlostpointercapture=e=>{if(e.pointerId===drag)drag=-1}
    canvas.onkeydown=e=>{
      if(e.code==='ArrowLeft'||e.code==='ArrowRight'){
        e.preventDefault();this.rotate(e.code==='ArrowLeft'?-1:1)
      }
    }
  }
  rotate(direction:number){cancelAnimationFrame(this.pan);this.yaw+=direction*Math.PI*.5;this.queue()}
  zoom(){
    this.close=!this.close;this.queue()
    return this.close
  }
  private queue(){
    if(this.pending||!this.visible)return
    this.pending=requestAnimationFrame(()=>{this.pending=0;this.paint()})
  }
  async show(p:Persona,fitStudent:(model:ReturnType<typeof createAvatar>)=>void){
    const n=++this.generation
    this.visible=false
    await this.model.ready
    if(n!==this.generation)return
    if(!await this.rack.select(p.asset)||n!==this.generation)return
    dress(this.model,p)
    fitStudent(this.model)
    this.crown=this.model.rig.head.children.find(o=>o.visible&&o.name.startsWith('headwear.'))?.scale.x??1
    for(let i=0;i<9;i++)this.model.update({dt:1/30,time:.5+i/30,action:'free',speed:0,strafe:0,
      vertical:0,grounded:true,charge:0,release:0,steer:0,pitch:0,carry:null,ride:null,held:null,looking:.15,still:1.5})
    this.visible=true
    this.paint()
  }
  private paint(){
    const {canvas:c,model,camera:cam}=this
    if(!this.visible||!c.isConnected||!c.clientWidth||!c.clientHeight)return
    model.root.rotation.y=this.yaw
    const head=this.focus==='head',feet=this.focus==='feet',legs=this.focus==='legs'
    const y=this.close?(head?1.774-.17*this.crown:feet?.145:legs?.47:1.36):.89
    cam.aspect=c.clientWidth/c.clientHeight
    const z=this.close?Math.max(head?1.02*this.crown:feet?.93:legs?1.94:1.82,(head?.886*this.crown:feet?.81:legs?1.06:1.48)/cam.aspect):Math.max(3.7,1.72/cam.aspect)
    cam.position.set(0,this.close?y+(feet?.3:head?.03:.085):1.16,z)
    cam.lookAt(0,y,0);cam.updateProjectionMatrix()
    this.target.paint(this.scene,cam)
  }
  dispose(){
    this.generation++;this.visible=false;this.rack.stop();cancelAnimationFrame(this.pending);cancelAnimationFrame(this.pan)
    this.observer.disconnect();this.target.dispose();this.model.dispose()
  }
}
