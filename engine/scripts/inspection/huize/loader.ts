// SPDX-License-Identifier: MIT
// Optional map trial. Never replace a renderable core on an async callback.
import * as T from 'three'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
import type {Asset} from '../../../src/content/schema'
import {ResourceError} from '../../../src/app/resources'
import {inflate,manifest,pathFor} from '../../../src/app/assets'
import {registerModel} from '../../../src/view/modelSource'

function release(group:T.Group){
  group.removeFromParent()
  const meshes=new Set<T.BufferGeometry>(),materials=new Set<T.Material>()
  group.traverse(o=>{
    if(!(o instanceof T.Mesh))return
    meshes.add(o.geometry)
    for(const m of Array.isArray(o.material)?o.material:[o.material])materials.add(m)
  })
  for(const g of meshes)g.dispose()
  // This preview validates untextured originals before packaging.
  for(const m of materials)m.dispose()
}

/** Camera range, independent of player pose and view direction. Fetch once
 * within 92 m, keep through turns and round trips, evict beyond 146 m.
 * There is no copied roof in the detail group. It contains only the 60
 * separately authored ornaments and tile segments missing from the core. */
export class NearbyParts{
  private root?:T.Group
  private readonly bed=new Map<T.MeshStandardMaterial,T.Color>()
  private pigment(detail:boolean){
    // The authored bedding reads as brown cement on a slow connection.
    // Only while uncovered, give it the projected-area average from the
    // original 12 upper pan and cover-tile meshes. Never add a second shell.
    for(const [m,c] of this.bed){
      if(detail)m.color.copy(c)
      else m.color.setRGB(.18083491,.31479806,.20960931)
    }
  }
  private pending?:AbortController
  private retry=0
  private info={status:'base',loads:0,shown:0,released:0,errors:0,aborted:0,ms:0}
  constructor(private readonly base:T.Object3D,private readonly asset:string,private readonly ref:Asset,
              private readonly prepare:(group:T.Object3D)=>void){
    base.traverse(o=>{
      if(o instanceof T.Mesh&&o.material instanceof T.MeshStandardMaterial&&o.material.name==='HZ55 · 坐浆阴缝')
        this.bed.set(o.material,o.material.color.clone())
    })
    this.pigment(false)
    if(new URLSearchParams(location.search).has('capture'))
      Object.defineProperty(window,'__nearParts',{get:()=>({...this.info,active:this.root?1:0}),configurable:true})
  }
  update(eye:T.Vector3){
    const d2=this.base.position.distanceToSquared(eye)
    if(d2>146*146){
      if(this.root){
        release(this.root);this.root=undefined;this.pigment(false)
        this.info.released++;this.info.status='base'
      }
      if(this.pending){
        this.pending.abort();this.pending=undefined
        this.info.aborted++;this.info.status='base'
      }
    }else if(d2<92*92&&!this.pending&&!this.root&&performance.now()>=this.retry){
      this.pending=new AbortController()
      void this.load(this.pending)
    }
  }
  private async load(task:AbortController){
    const start=performance.now(),path=pathFor(this.ref)
    this.info.status='loading';this.info.loads++
    let staged:T.Group|undefined
    try{
      const f=manifest.files[path]
      if(!f||f.sha256!==this.ref.sha256||f.bytes!==this.ref.bytes)throw new ResourceError('Unsigned optional resource',path,true)
      const data=await inflate(path,task.signal)
      task.signal.throwIfAborted()
      const glb=await new GLTFLoader().parseAsync(data,'')
      staged=glb.scene
      task.signal.throwIfAborted()
      registerModel(this.asset,glb,false)
      this.prepare(staged)
      this.base.add(staged)
      this.root=staged;staged=undefined;this.pigment(true)
      this.info.shown++;this.info.status='ready';this.info.ms=performance.now()-start
    }catch(error){
      if(staged)release(staged)
      if(task.signal.aborted)return
      this.info.errors++;this.info.status='degraded'
      this.retry=error instanceof ResourceError&&error.permanent?Infinity:
        performance.now()+Math.min(300000,30000*Math.pow(2,this.info.errors-1))
    }finally{
      if(this.pending===task)this.pending=undefined
    }
  }
}
