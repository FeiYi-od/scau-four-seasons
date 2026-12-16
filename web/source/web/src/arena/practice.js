// SPDX-License-Identifier: MIT
// Default practice mode uses only Three.js and generated geometry.
import * as T from 'three'
import {drills} from './drills.js'

export const extra=drills
export const competition=null
export const about='练习版在场地内提供投篮、回球、游泳和体能小游戏。'
export const isTouchDevice=()=>matchMedia('(pointer:coarse)').matches

export function makeSun(parent,{size,dir,intensity,color,shadowMap}){
  const sun=new T.DirectionalLight(color,intensity)
  const hemi=new T.HemisphereLight(0xfffcf1,0xa5a896,1.5)
  sun.position.set(...dir)
  sun.castShadow=!!shadowMap
  Object.assign(sun.shadow.camera,{near:.1,far:135,left:-size,right:size,top:size,bottom:-size})
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.mapSize.set(shadowMap,shadowMap)
  sun.shadow.normalBias=.022
  parent.add(hemi,sun)
  return {hemi,sun}
}

export function makeSky(top,horizon,ground){
  const material=new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,
    uniforms:{top:{value:new T.Color(top)},horizon:{value:new T.Color(horizon)},ground:{value:new T.Color(ground)}},
    vertexShader:'varying float h;void main(){h=normalize(position).y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`uniform vec3 top,horizon,ground;
      varying float h;
      void main(){
        vec3 c=mix(horizon,top,smoothstep(.0,.65,h));
        gl_FragColor=vec4(mix(c,ground,smoothstep(.0,.15,-h)),1.);
        #include <colorspace_fragment>
      }`
  })
  const sky=new T.Mesh(new T.SphereGeometry(430,40,22),material)
  sky.userData.isSky=true
  sky.renderOrder=-1
  return sky
}

export function disposeScene(root){
  const materials=new Set(),geometry=new Set(),textures=new Set()
  root.traverse(node=>{
    if(node.geometry)geometry.add(node.geometry)
    for(const m of [].concat(node.material||[]))materials.add(m)
    if(node.isInstancedMesh)node.dispose()
    node.shadow?.dispose()
  })
  for(const m of materials){
    for(const val of Object.values(m))if(val?.isTexture)textures.add(val)
    m.dispose()
  }
  for(const item of [...geometry,...textures])item.dispose()
}

class PracticeEngine {
  constructor(stage){
    const renderer=this.renderer=new T.WebGLRenderer({antialias:true,powerPreference:'high-performance'})
    renderer.setPixelRatio(Math.min(devicePixelRatio,1.65))
    renderer.shadowMap.enabled=true
    renderer.shadowMap.type=T.PCFShadowMap
    this.q={shadow:1024}
    this.camera=new T.PerspectiveCamera(72,1,.052,1300)
    stage.append(renderer.domElement)
    window.addEventListener('resize',()=>this.resize())
    this.resize()
  }
  resize(){
    const {clientWidth:w,clientHeight:h}=this.renderer.domElement.parentElement
    // The gym is hidden while the campus is on screen.
    if(!w||!h)return
    this.renderer.setSize(w,h,false)
    this.camera.aspect=w/Math.max(1,h)
    this.camera.updateProjectionMatrix()
  }
  setScene(scene){this.scene=scene}
  start(){
    this.stop()
    let last=performance.now()
    const draw=now=>{
      const dt=T.MathUtils.clamp((now-last)/1000,0,.08)
      last=now
      this.onFrame?.(dt*this.timeScale,dt)
      if(this.scene)this.renderer.render(this.scene,this.camera)
      this.frame=requestAnimationFrame(draw)
    }
    this.frame=requestAnimationFrame(draw)
  }
  stop(){cancelAnimationFrame(this.frame)}
}

class Chimes {
  ensure(){
    if(!window.AudioContext)return
    this.context??=new AudioContext()
    if(this.context.state==='suspended')this.context.resume().catch(()=>{})
  }
  setMuted(value){this.muted=value}
  play(key){
    const ctx=this.context
    if(!ctx||this.muted)return
    const note=ctx.createOscillator(),gain=ctx.createGain(),now=ctx.currentTime
    const freq=({ui:520,uiOk:780,uiBack:236,bounce:180})[key]||440
    note.frequency.setValueAtTime(freq,now)
    note.frequency.exponentialRampToValueAtTime(key==='bounce'?62:freq*1.36,now+.094)
    gain.gain.setValueAtTime(.052,now)
    gain.gain.exponentialRampToValueAtTime(.0001,now+.146)
    note.connect(gain).connect(ctx.destination)
    note.start(now)
    note.stop(now+.15)
  }
}

export function createApp(stage,hud,pause,controls,message,indoor,isActive=()=>true){
  const keys=new Set()
  window.addEventListener('keydown',event=>{
    if(isActive()&&!event.altKey&&!event.ctrlKey&&!event.metaKey)keys.add(event.code)
  })
  window.addEventListener('keyup',event=>{if(isActive())keys.delete(event.code)})
  return {engine:new PracticeEngine(stage),input:{keys},audio:new Chimes()}
}
export const clearKeys=input=>input.keys.clear()
