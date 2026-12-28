// SPDX-License-Identifier: MIT
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js'
import {mountFleet} from './fleet.mjs'
import {campus, createLake} from './scenery.mjs'

const $ = id => document.getElementById(id)
async function inflate(data) {
  const bytes = Uint8Array.fromBase64 ? Uint8Array.fromBase64(data) :
    Uint8Array.from(atob(data), c=>c.charCodeAt(0))
  const decoded = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))
  return new Response(decoded).arrayBuffer()
}

async function main() {
  const {ship,site,plate,shape,report} = JSON.parse($('assets').textContent)
  $('assets').remove()
  const renderer = new T.WebGLRenderer({canvas:document.querySelector('canvas'),antialias:true})
  renderer.setPixelRatio(Math.min(1.6,devicePixelRatio))
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFSoftShadowMap
  renderer.shadowMap.autoUpdate = false
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.12
  const scene = new T.Scene()
  scene.background = new T.Color(0xcce4eb)
  scene.fog = new T.Fog(0xcce4eb,215,540)
  const camera = new T.PerspectiveCamera(40,1,.15,1400)
  const controls = new OrbitControls(camera,renderer.domElement)
  controls.enablePan = false
  controls.maxPolarAngle = Math.PI*.47
  controls.minDistance = 8
  controls.maxDistance = 435
  const sky = new T.HemisphereLight(0xe4f5ff,0xb7ad9b,1.5)
  const sun = new T.DirectionalLight(0xffedce,3.2)
  sun.castShadow = true
  Object.assign(sun.shadow.camera,{left:-135, right:135, top:135, bottom:-135, near:1, far:480})
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.mapSize.set(2048,2048)
  sun.shadow.bias = -.00028
  sun.shadow.normalBias = .055
  scene.add(sky,sun,sun.target)
  const pmrem = new T.PMREMGenerator(renderer)
  const room = new RoomEnvironment()
  scene.environment = pmrem.fromScene(room).texture
  scene.environmentIntensity = .22
  room.dispose()
  pmrem.dispose()
  const [model,centerOn] = await Promise.all([
    inflate(ship).then(buf => new GLTFLoader().parseAsync(buf,'')),
    Promise.all([inflate(site),inflate(plate)]).then(([raw,img])=>campus(scene,raw,img,shape))
  ])
  const fleet = mountFleet(scene,model.scene,report)
  const waters = report.lakes
  for (const lake of waters) $('lake').add(new Option(lake.name,lake.key))
  let clearWater = null
  let lake, row, mode='fit', visible=true, preset='orbit'
  let dirty = false
  function redraw() {
    if (dirty) return
    dirty = true
    requestAnimationFrame(() => {
      dirty = false
      const d = camera.position.distanceTo(controls.target)
      scene.fog.near = Math.max(215,d*.96)
      scene.fog.far = Math.max(540,d+470)
      camera.far = Math.max(1400,d+710)
      camera.updateProjectionMatrix()
      renderer.render(scene,camera)
      $('progress').hidden = true
    })
  }
  function frame() {
    const fitted = row ?? lake.fit
    const points = new T.Box3().setFromPoints(lake.faces.flat().map(p=>new T.Vector3(...p)))
    const center = points.getCenter(new T.Vector3())
    const size = points.getSize(new T.Vector3())
    const top = preset === 'overhead' || !row
    if (!top) {
      const [x,z] = fitted.centers[0], [u,v] = fitted.centers.at(-1)
      center.set((x+u)*.5,lake.level+4*fitted.scale,(z+v)*.5)
      size.set(report.modelXZ[0]*fitted.scale,0,
        Math.hypot(x-u,z-v)+report.modelXZ[1]*fitted.scale)
    }
    const portrait = camera.aspect < .9
    const direction = new T.Vector3()
    const field = 2*Math.tan(T.MathUtils.degToRad(camera.fov*.5))
    let distance
    if (top) {
      const turn = portrait && size.x > size.z
      direction.set(turn ? .0005 : 0,1,turn ? 0 : .0005)
      const [width,height] = turn ? [size.z,size.x] : [size.x,size.z]
      distance = 1.26*Math.max(width/camera.aspect,height)/field
    } else {
      direction.set(portrait ? -1 : -.47,portrait ? 1.16 : 1.36,portrait ? .28 : 1)
      const wide = portrait ? size.z*.95+size.x*.28 : size.x*.85+size.z*.55
      const tall = portrait ? size.x*.65+size.z*.21 : size.x*.42+size.z*.60
      distance = Math.max(wide/camera.aspect*1.28, tall*1.52)/field+size.x*.21
      if (preset === 'close' && row) {
        // Look back from above the bow, inside the checked water footprint.
        const [x,z] = fitted.centers[0]
        const bow = new T.Vector3(-1,0,0).applyAxisAngle(new T.Vector3(0,1,0),fitted.yaw)
        center.set(x,lake.level+6.3*row.scale,z).addScaledVector(bow,34*row.scale)
        direction.set(-1,portrait ? .9 : .64,row.centers.length > 1 ? .65 : .12)
        distance = 32*row.scale
      }
      direction.applyAxisAngle(new T.Vector3(0,1,0),fitted.yaw)
    }
    controls.target.copy(center)
    controls.maxDistance = Math.max(435,distance*1.2)
    camera.position.copy(center).addScaledVector(direction.normalize(), distance)
    controls.update()
    redraw()
  }
  function update(recenter=true) {
    const target = waters.find(v=>v.key === $('lake').value)
    if (target !== lake) {
      clearWater?.()
      lake = target
      clearWater = createLake(scene,lake)
      const box = new T.Box3().setFromPoints(lake.faces.flat().map(p=>new T.Vector3(...p)))
      const mid = box.getCenter(new T.Vector3())
      centerOn(mid.x,mid.z)
    }
    row = lake[mode]
    if (visible) fleet.show(lake.key,mode)
    else fleet.hide()
    $('fit').setAttribute('aria-pressed',String(mode==='fit'))
    $('actual').setAttribute('aria-pressed',String(mode==='actual'))
    $('toggle').textContent = visible ? '隐藏舰队' : '显示舰队'
    $('close').disabled = !row || !visible
    const count = row?.centers.length ?? 0
    const status = visible ? (row ? count+' 艘　'+Math.round(row.scale*100)+'%' : '0 艘') : '舰队已隐藏'
    $('position').textContent = lake.name+'　/　'+status
    const metrics = row ? '最近岸距 '+row.shore.toFixed(1)+' 米'+
      (row.gap !== null ? '　舰间净距 '+row.gap.toFixed(1)+' 米' : '') : '未找到符合净距要求的原尺寸位置'
    $('distances').textContent = visible ? metrics : '拖动环视　滚轮或双指缩放'
    if (recenter) {
      if (!row && preset==='close') preset = 'orbit'
      frame()
      sun.target.position.copy(controls.target)
      sun.position.copy(controls.target).add(new T.Vector3(-118,175,95))
    }
    renderer.shadowMap.needsUpdate = true
    redraw()
  }
  $('license').onclick = () => $('credits').showModal()
  $('lake').onchange = () => update()
  for (const id of ['fit','actual']) $(id).onclick = () => {mode=id;update()}
  $('toggle').onclick = () => {visible=!visible;update(false)}
  for (const id of ['orbit','overhead','close']) $(id).onclick = () => {preset=id;frame()}
  function resize() {
    renderer.setSize(innerWidth,innerHeight,false)
    camera.aspect = innerWidth/innerHeight
    camera.updateProjectionMatrix()
    if (lake) frame()
  }
  controls.addEventListener('change',redraw)
  window.addEventListener('resize',resize)
  resize()
  update()
}

main().catch(error=>{
  console.error(error)
  $('progress').textContent='地图载入失败，请使用支持 WebGL 2 的浏览器。\n'+error.message
})
