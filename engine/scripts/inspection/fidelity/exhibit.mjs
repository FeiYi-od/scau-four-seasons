// SPDX-License-Identifier: MIT
// Only the separate review build resolves the campus adapter to this layer.
// It shares the camera, light probes, loaded pages and physical world. No
// new entities, seating or collision shapes are introduced by this preview.
import * as T from 'three'
import {gunzipSync} from 'fflate'
import {Landscape as Original} from '../../../src/view/campus'
import {subset,choose} from './selection.mjs'

function batch(model,material,capacity){
  const raw=gunzipSync(Uint8Array.from(atob(model.data),c=>c.charCodeAt(0)))
  const n=model.size
  if(raw.byteLength!==n*16+model.triangles*6)throw Error('Inconsistent geometry')
  const p=new Float32Array(raw.buffer,raw.byteOffset,3*n)
  const c=raw.subarray(n*12,n*15)
  const marks=new Uint8Array(n*4)
  for(let i=0;i<n;i++)marks.set(c.subarray(i*3,i*3+3),i*4)
  const index=new Uint16Array(raw.buffer,raw.byteOffset+n*16,model.triangles*3)
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.BufferAttribute(p,3))
  geo.setAttribute('ink',new T.BufferAttribute(marks,4,true))
  geo.setIndex(new T.BufferAttribute(index,1))
  const mesh=new T.InstancedMesh(geo,material,capacity)
  mesh.count=0
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  mesh.frustumCulled=false
  mesh.receiveShadow=true
  mesh.raycast=()=>{}
  mesh.visible=false
  return mesh
}

function drawList(mesh,record){
  const geometry=mesh.geometry
  const count=geometry.attributes.position.count
  if(count!==record.count*3||geometry.index)throw Error('Source geometry changed')
  const selected=subset(record.count,record.omit)
  const list=new T.BufferAttribute(new selected.constructor(count),1)
  let active
  return {record,update(next){
    if(active===next)return
    if(!next&&active===undefined)return
    if(active===undefined)geometry.setIndex(list)
    active=next
    if(next)list.array.set(selected)
    else for(let i=0;i<count;i++)list.array[i]=i
    list.needsUpdate=true
    geometry.setDrawRange(0,next?selected.length:count)
  }}
}

const modes=['delivered','mid','auto']
export class Landscape extends Original{
  constructor(...args){
    super(...args)
    const [atlas,,scene]=args
    const stage=scene.getObjectByName('五山 · 地形与分区')
    const raw=JSON.parse(document.getElementById('review-data').textContent)
    if(!stage||raw.schema!==1||atlas.geometry.sha256!==raw.geometry)throw Error('Revision mismatch')
    this.reviewStage=stage
    this.reviewTable=raw
    this.reviewLists=new WeakMap()
    this.reviewGroup=new T.Group()
    this.reviewGroup.name='西园 · 桌椅复核'
    scene.add(this.reviewGroup)
    this.reviewMode='auto'
    this.reviewProjection=new T.Matrix4()
    this.reviewFrustum=new T.Frustum()
    this.reviewInstances=raw.objects.map(({transform,object,master})=>{
      const matrix=new T.Matrix4().fromArray(transform)
      const centre=new T.Vector3(0,0,.5).applyMatrix4(matrix)
      return {object,master,matrix,sphere:new T.Sphere(centre,2.35),last:null}
    })
    this.reviewStats={}
    const panel=document.getElementById('review-controls')
    const select=level=>{
      if(!modes.includes(level))throw Error('Unknown review mode')
      this.reviewMode=level
      for(const button of panel.querySelectorAll('button'))
        button.setAttribute('aria-pressed',String(button.value===level))
    }
    for(const button of panel.querySelectorAll('button')){
      button.addEventListener('click',()=>{select(button.value);button.blur()})
    }
    window.addEventListener('keydown',event=>{
      if(event.code==='KeyJ'&&getComputedStyle(panel).visibility!=='hidden'&&!event.repeat&&!event.altKey&&!event.ctrlKey&&!event.metaKey)
        select(modes[(modes.indexOf(this.reviewMode)+1)%modes.length])
    })
    select(this.reviewMode)
    window.chairStudy={inspect:()=>({...this.reviewStats,selected:this.reviewMode}),select}
  }
  reviewInit(material){
    this.reviewBatches=new Map()
    for(const [name,levels] of Object.entries(this.reviewTable.models)){
      const capacity=this.reviewInstances.filter(row=>String(row.master)===name).length
      for(const level of ['mid','near']){
        const mesh=batch(levels[level],material,capacity)
        mesh.name='桌椅试验 / '+name+' / '+level
        this.reviewBatches.set(name+'/'+level,mesh)
        this.reviewGroup.add(mesh)
      }
    }
  }
  update(...args){
    super.update(...args)
    const [camera]=args
    const mode=this.reviewMode
    const present=new Set()
    const listed=this.reviewTable.fragments
    let omitted=0,active=0,resident=0
    for(const mesh of this.reviewStage.children){
      if(!this.reviewLists.has(mesh)){
        const key=mesh.name.split('.').slice(1,4).join('/')+'/'+mesh.userData.chunk
        const row=listed[key]
        if(row&&!this.reviewBatches)this.reviewInit(mesh.material)
        this.reviewLists.set(mesh,row?drawList(mesh,row):null)
      }
      const state=this.reviewLists.get(mesh)
      if(!state)continue
      resident++
      state.update(mode!=='delivered')
      if(!mesh.visible||!this.reviewStage.visible)continue
      active++
      omitted+=state.record.removed
      for(const id of state.record.objects)present.add(id)
    }
    this.reviewFrustum.setFromProjectionMatrix(this.reviewProjection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
    if(this.reviewBatches)for(const mesh of this.reviewBatches.values())mesh.count=0
    let near=0,mid=0,calls=0,faces=0
    for(const row of this.reviewInstances){
      const dist=camera.position.distanceTo(row.sphere.center)
      row.last=choose(mode,dist,row.last,present.has(row.object))
      if(!row.last||!this.reviewFrustum.intersectsSphere(row.sphere))continue
      const mesh=this.reviewBatches.get(row.master+'/'+row.last)
      mesh.setMatrixAt(mesh.count++,row.matrix)
      if(row.last==='near')near++
      else mid++
    }
    if(this.reviewBatches)for(const mesh of this.reviewBatches.values()){
      mesh.visible=mesh.count>0
      if(!mesh.visible)continue
      mesh.instanceMatrix.needsUpdate=true
      calls++;faces+=mesh.count*(mesh.geometry.index.count/3)
    }
    this.reviewStats={mode,near,mid,calls,faces,active,resident,present:present.size,
      omitted:mode==='delivered'?0:omitted}
  }
}
