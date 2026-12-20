// SPDX-License-Identifier: MIT
import * as T from 'three'
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js'
import kit from '../../../content/packs/campus.kit.json'
import {portableArt} from '../../../src/view/art/portable'
import {bindTool} from '../../../src/view/art/loaded'

const renderer=new T.WebGLRenderer({alpha:true,antialias:true})
renderer.shadowMap.enabled=true
renderer.shadowMap.type=T.PCFShadowMap
renderer.shadowMap.autoUpdate=false
const scene=new T.Scene()
const room=new RoomEnvironment(),probe=new T.PMREMGenerator(renderer)
scene.environment=probe.fromScene(room,.025).texture
room.dispose();probe.dispose()
scene.environmentIntensity=.29
const background=0xe6ebf1
const key=new T.DirectionalLight(0xfff4e5,1.94)
key.position.set(-1.75,3.2,-1.9)
key.castShadow=true
key.shadow.mapSize.set(3072,3072)
key.shadow.normalBias=.00035
key.shadow.bias=-.00003
key.shadow.radius=4
const rim=new T.DirectionalLight(0xe1f2ff,2.1)
rim.position.set(1,.75,1.3)
scene.add(key,rim,new T.HemisphereLight(0xfffaff,0xa4b4ce,1.34))
const floor=new T.Mesh(new T.PlaneGeometry(10,10),new T.ShadowMaterial({color:0x566882,opacity:.18}))
floor.rotation.x=-Math.PI/2
floor.receiveShadow=true
scene.add(floor)
const photo=document.createElement('canvas'),ctx=photo.getContext('2d')

const models=new Map()
function model(id){
  if(models.has(id))return models.get(id)
  const e=kit.entities.find(q=>q.id==='kit.'+id)
  if(!e||!['blaster','camera'].includes(e.view?.kind))throw Error('Unknown portable '+id)
  const {design,kind,color}=e.view
  const root=portableArt(kind,e.body.size,design,color)
  const apply=bindTool(e,root)
  apply?.({tick:300,actor:{device:{id:e.id}},devices:{}})
  root.traverse(o=>{
    if(!o.isMesh)return
    o.castShadow=![o.material].flat().some(m=>m.transparent||m.transmission)
    o.receiveShadow=true
  })
  scene.add(root)
  const m={root,size:e.body.size,cameras:new Map()}
  models.set(id,m)
  return m
}

// Side views keep the physical frame. Obliques fit the visible silhouette
// and turntables use a single fixed projection for the full revolution.
function frame({root,size:[,h,d]},view,aspect){
  const span=Math.max(d/aspect,h)*.567
  if(view==='side'){
    const c=new T.OrthographicCamera(-span*aspect,span*aspect,span,-span,.01,8)
    c.position.set(-1,0,0);c.lookAt(0,0,0)
    return c
  }
  const c=new T.PerspectiveCamera(32,aspect,.01,8)
  c.position.set(...(view==='rear'?[-.76,.65,1.15]:[-1.1,.46,-.78])).multiplyScalar(d)
  c.lookAt(0,0,0);c.updateMatrixWorld()
  const vp=new T.Matrix4().multiplyMatrices(c.projectionMatrix,c.matrixWorldInverse)
  const box=new T.Box3(),v=new T.Vector3(),m=new T.Matrix4()
  const samples=view==='turntable'?24:1
  for(let i=0;i<samples;i++){
    root.rotation.y=i*Math.PI*2/samples
    root.updateMatrixWorld()
    root.traverseVisible(o=>{
      if(!o.isMesh)return
      m.multiplyMatrices(vp,o.matrixWorld)
      const a=o.geometry.attributes.position
      for(let j=0;j<a.count;j++)box.expandByPoint(v.fromBufferAttribute(a,j).applyMatrix4(m))
    })
  }
  const size=box.getSize(v)
  c.zoom=1.71/Math.max(size.x,size.y)
  const center=box.getCenter(v).multiplyScalar(c.zoom*.5)
  c.setViewOffset(aspect,1,center.x*aspect,.026-center.y,aspect,1)
  return c
}

window.portable=(id,view,phase)=>{
  const item=model(id),{root,size:[w,h,d],cameras}=item
  for(const m of models.values())m.root.visible=m.root===root
  const video=view==='turntable',width=video?1536:2400,height=width*5/8
  if(photo.width!==width){
    renderer.setSize(width,height,false)
    photo.width=width;photo.height=height
  }
  if(!cameras.has(view))cameras.set(view,frame(item,view,width/height))
  const camera=cameras.get(view)
  root.rotation.y=phase*Math.PI*2
  const r=Math.hypot(w,h,d)*.56
  const shadow=key.shadow.camera
  Object.assign(shadow,{left:-r,right:r,bottom:-r,top:r,near:.01,far:8})
  shadow.updateProjectionMatrix()
  floor.visible=false
  renderer.setClearColor(view==='side'?background:0,view==='side'?1:0)
  renderer.shadowMap.needsUpdate=true
  renderer.render(scene,camera)
  if(view==='side')return renderer.domElement.toDataURL('image/png')
  // Soften the receiving plane alone. Keep the same shadow map, first-pass
  // silhouette, clear plastic, contact shading and highlights untouched.
  ctx.clearRect(0,0,width,height)
  ctx.drawImage(renderer.domElement,0,0)
  root.visible=false
  floor.visible=true;floor.position.y=-h*.5-.002
  renderer.render(scene,camera)
  ctx.save()
  ctx.globalCompositeOperation='destination-over'
  ctx.filter='blur('+Math.round(.026*height)+'px)'
  ctx.drawImage(renderer.domElement,0,0)
  ctx.filter='none'
  ctx.fillStyle='#'+background.toString(16)
  ctx.fillRect(0,0,width,height)
  ctx.restore()
  return video?photo.toDataURL('image/jpeg',.97):photo.toDataURL('image/png')
}
