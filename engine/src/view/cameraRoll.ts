// SPDX-License-Identifier: MIT
import * as T from 'three'
import type {World} from '../kernel/world'
import type {OpticalFrame} from '../systems/handheld'
import type {Quat,Vec} from '../content/schema'

type Exposure=OpticalFrame&{at:number;device:string;hour:number;place:string;index:number}
export type Photograph=Exposure&{blob:Blob;key:string}
const maxShots=24

/** Photos are local render output. Replays and agent saves only contain
 * the exposure's pose and index, never a browser handle or image data. */
export class CameraRoll{
  private store?:Promise<IDBDatabase|undefined>
  readonly shots:Photograph[]=[]
  private ready?:Promise<void>
  pending?:Exposure
  lastCapture=-Infinity
  volatile=false
  constructor(private w:World){
    w.events.subscribe(events=>{
      for(const e of events){
        if(e.type!=='camera.captured'||!e.data||!e.target)continue
        const {at:p,q,fov,zoom,hour,index}=e.data
        this.pending={p:p as Vec,q:q as Quat,fov:Number(fov),zoom:Number(zoom),hour:Number(hour),
          index:Number(index),at:Date.now(),device:e.target,place:this.w.place}
      }
    })
  }
  private db(){
    return this.store??=new Promise<IDBDatabase|undefined>(resolve=>{
      const fail=()=>{this.volatile=true;resolve(undefined)}
      try{
        const req=indexedDB.open('wushan-camera-'+this.w.def.id,1)
        req.onupgradeneeded=()=>req.result.createObjectStore('shots',{keyPath:'key'})
        req.onsuccess=()=>{req.result.onversionchange=()=>req.result.close();resolve(req.result)}
        req.onerror=req.onblocked=fail
      }catch{fail()}
    })
  }
  load(){
    return this.ready??=this.db().then(db=>new Promise<void>(resolve=>{
      if(!db){resolve();return}
      const fail=()=>{this.volatile=true;resolve()}
      try{
        const req=db.transaction('shots').objectStore('shots').getAll()
        req.onsuccess=()=>{
          const shots=req.result.filter((r:Photograph)=>r.blob instanceof Blob&&['image/jpeg','image/png'].includes(r.blob.type)
            &&typeof r.place==='string'&&Number.isSafeInteger(r.at)&&Number.isFinite(r.hour)&&typeof r.key==='string')
          this.shots.push(...shots.sort((a,b)=>b.at-a.at).slice(0,maxShots))
          resolve()
        }
        req.onerror=fail
      }catch{fail()}
    }))
  }
  private async persist(shot:Photograph){
    await this.load()
    const db=await this.db()
    this.shots.unshift(shot);this.shots.sort((a,b)=>b.at-a.at)
    const overflow=this.shots.splice(maxShots)
    if(!db)return
    try{
      const tx=db.transaction('shots','readwrite'),store=tx.objectStore('shots')
      tx.onabort=()=>{this.volatile=true}
      store.put(shot)
      for(const old of overflow)store.delete(old.key)
    }catch{this.volatile=true}
  }
  private pendingWrite?:Promise<boolean>
  async settled(){
    await this.load()
    await this.pendingWrite
  }
  phone(canvas:HTMLCanvasElement,frame:OpticalFrame,side:'selfie'|'rear'){
    const exposure:Exposure={...frame,device:'phone.'+side,place:this.w.place,
      at:Date.now(),index:this.w.state.tick,hour:this.w.state.hour}
    return this.write(canvas,exposure)
  }
  private write(canvas:HTMLCanvasElement,exposure:Exposure){
    const previous=this.pendingWrite
    const task=new Promise<boolean>(resolve=>{
      // Read this render pass now. Disk writes may finish in a later frame.
      try{
        canvas.toBlob(blob=>{
          if(!blob){resolve(false);return}
          const shot={...exposure,blob,key:exposure.at+'-'+exposure.index+'-'+Math.random().toString(36).slice(2)}
          void Promise.resolve(previous).then(()=>this.persist(shot)).then(()=>resolve(true),()=>resolve(false))
        },'image/png')
      }catch{resolve(false)}
    })
    this.pendingWrite=task
    return task
  }
  capture(canvas:HTMLCanvasElement,screen?:T.Object3D){
    const exposure=this.pending!
    this.pending=undefined
    this.lastCapture=performance.now()
    if(screen instanceof T.Mesh&&screen.material instanceof T.MeshBasicMaterial){
      const material=screen.material
      const c=document.createElement('canvas');c.width=384;c.height=226
      const ctx=c.getContext('2d')!,scale=Math.max(c.width/canvas.width,c.height/canvas.height)
      const w=canvas.width*scale,h=canvas.height*scale
      ctx.drawImage(canvas,(c.width-w)/2,(c.height-h)/2,w,h)
      material.map?.dispose()
      const texture=material.map=new T.CanvasTexture(c)
      texture.colorSpace=T.SRGBColorSpace
    }
    void this.write(canvas,exposure)
  }
}
