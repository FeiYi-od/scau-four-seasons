// SPDX-License-Identifier: MIT
import * as T from 'three'
import {OrbitControls} from 'three/examples/jsm/controls/OrbitControls.js'

const {report,faces}=window.source
const canvas=document.querySelector('canvas')
const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,preserveDrawingBuffer:true})
renderer.setPixelRatio(Math.min(devicePixelRatio,2))
renderer.shadowMap.enabled=true
renderer.shadowMap.type=T.PCFShadowMap
renderer.toneMapping=T.ACESFilmicToneMapping
renderer.toneMappingExposure=.99
const scene=new T.Scene(),target=report.constrained.actor.actor
const camera=new T.PerspectiveCamera(55,1,.025,125)
const controls=new OrbitControls(camera,canvas)
controls.minDistance=.2
controls.maxDistance=20
scene.background=new T.Color(0xd8e7ed)
scene.fog=new T.FogExp2(0xdce8ec,.026)
scene.add(new T.HemisphereLight(0xf5fbff,0xa9b2af,1.62))
const light=new T.DirectionalLight(0xfff0ce,2.65)
light.castShadow=true
light.shadow.mapSize.setScalar(2048)
light.shadow.normalBias=.007
light.shadow.bias=-.00012
Object.assign(light.shadow.camera,{left:-9,right:9,bottom:-9,top:9,near:.5,far:74})
light.shadow.camera.updateProjectionMatrix()
light.target.position.fromArray(target)
scene.add(light,light.target)
const materials=[new T.MeshStandardMaterial({vertexColors:true,flatShading:true,roughness:.96,side:T.DoubleSide}),
  new T.LineBasicMaterial({color:0x344632,transparent:true,opacity:.48})]
const group=(trial)=>{
  const obj=new T.Group(),geo=new T.BufferGeometry(),p=[],rgb=[]
  for(const f of faces){
    const color=new T.Color(f.ink)
    for(let i=0;i<3;i++){
      const [x,y,z]=f.v[i]
      p.push(x,trial?f.y[i]:y,z)
      rgb.push(color.r,color.g,color.b)
    }
  }
  geo.setAttribute('position',new T.Float32BufferAttribute(p,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
  geo.computeVertexNormals()
  const mesh=new T.Mesh(geo,materials[0])
  mesh.castShadow=mesh.receiveShadow=true
  const wire=new T.LineSegments(new T.WireframeGeometry(geo),materials[1])
  wire.position.y=.004
  wire.visible=false
  obj.add(mesh,wire);scene.add(obj)
  return obj
}
const states=[group(false),group(true)]
const cameras={
  edge:[[-124.32,1.57,251.21],[-122.45,1.62,248.55]],
  across:[[-125.67,1.52,248.8],[-122.83,1.48,247.9]],
  east:[[-121.59,2.32,248.7],[-122.43,1.75,247.91]],
  high:[[-130.7,8.1,252.2],[-122.67,1.7,245.9]],
  lane:[[-126.74,2.52,251.33],[-122.51,1.59,247.73]]
}
let trial=true,pose='edge',azimuth=315
function draw(){
  const w=canvas.clientWidth,h=canvas.clientHeight
  const angle=T.MathUtils.degToRad(azimuth)
  light.position.copy(light.target.position).add(new T.Vector3(18*Math.sin(angle),15,18*Math.cos(angle)))
  states[0].visible=!trial;states[1].visible=trial
  renderer.setSize(w,h,false)
  camera.aspect=w/h
  camera.updateProjectionMatrix()
  renderer.render(scene,camera)
  for(const b of document.querySelectorAll('[data-trial]'))b.setAttribute('aria-pressed',String(+b.dataset.trial===+trial))
  for(const b of document.querySelectorAll('[data-camera]'))b.setAttribute('aria-pressed',String(b.dataset.camera===pose))
}
function show(which,next){
  trial=which
  if(next){
    pose=next
    camera.position.fromArray(cameras[pose][0])
    controls.target.fromArray(cameras[pose][1])
    controls.update()
  }
  draw()
  return {position:camera.position.toArray(),target:controls.target.toArray(),
          azimuth,triangles:faces.length,trial,pose}
}
for(const b of document.querySelectorAll('[data-trial]'))b.onclick=()=>show(!!+b.dataset.trial)
for(const b of document.querySelectorAll('[data-camera]'))b.onclick=()=>show(trial,b.dataset.camera)
document.querySelector('input[type=range]').oninput=e=>{azimuth=+e.target.value;draw()}
document.querySelector('input[type=checkbox]').onchange=e=>{
  for(const o of states)o.children[1].visible=e.target.checked
  draw()
}
addEventListener('keydown',e=>{
  if(e.code==='Space'&&!e.target.closest('button,input')){e.preventDefault();show(!trial)}
})
controls.addEventListener('change',draw)
addEventListener('resize',draw)
show(false,'edge')
window.relief={show,cameras:Object.keys(cameras)}
