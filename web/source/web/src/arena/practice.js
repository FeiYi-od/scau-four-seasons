// SPDX-License-Identifier: MIT
// Default practice mode uses only Three.js and generated geometry.
import * as T from 'three'
import {drills} from './drills.js'

export const extra=drills
export const competition=null
export const about='练习版在场地内提供投篮、回球、游泳和体能小游戏。'
export const isTouchDevice=()=>matchMedia('(pointer:coarse)').matches

// ---- Campus time of day ---------------------------------------------------
// hooks.look() hands the gym the campus clock as
//   {season?:0..3, minutes?:0..1440, sun?:[east,north,up]}
// season/minutes are the campus season index and solar clock; `sun` is an
// optional unit direction in campus axes for callers that already resolved it.
// Without a provider the default is the campus summer morning of the north-gate
// share link (season 1, 09:30), so the gym matches the page it opens from.
// Haze, sunlight and sky follow the same formulas as web/source/web/src/gl.js.
const DEFAULT_LOOK={season:1,minutes:570}
const HAZE=[[.795,.865,.924],[.706,.823,.905],[.898,.858,.786],[.844,.864,.878]]
const ZENITH=[[.066,.285,.6],[.052,.27,.62],[.064,.25,.55],[.08,.28,.58]]
const BOUNCE=[.208,.168,.133]
const MOON=[.64,.76,1]
// Canopy hue/saturation/lightness ranges and plaza grass by campus season.
const FOLIAGE=[
  {hue:[.21,.30],sat:[.30,.50],light:[.29,.43]},
  {hue:[.20,.29],sat:[.34,.54],light:[.25,.39]},
  {hue:[.08,.17],sat:[.38,.58],light:[.27,.42]},
  {hue:[.17,.25],sat:[.24,.40],light:[.27,.40]},
]
const GRASS=[0x99b178,0x8dab6b,0xa3a56c,0x9caa8a]
const clip=(x,a,b)=>Math.min(b,Math.max(a,x))
const mixRgb=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t]
const luma=c=>c[0]*.2126+c[1]*.7152+c[2]*.0722
const tone=c=>{const m=Math.max(c[0],c[1],c[2],1e-4);return [c[0]/m,c[1]/m,c[2]/m]}
function ramp(from,to,x){const a=clip((x-from)/(to-from),0,1);return a*a*(3-2*a)}
// NOAA fractional-year approximation in campus axes (east, north, up).
function solarDirection(season,minutes){
  const rad=Math.PI/180,g=2*Math.PI/365*([80,177,307,12][season]-1+(minutes/60-12)/24)
  const c=Math.cos,s=Math.sin
  const equation=229.18*(.000075+.001868*c(g)-.032077*s(g)-.014615*c(2*g)-.040849*s(2*g))
  const dec=.006918-.399912*c(g)+.070257*s(g)-.006758*c(2*g)+.000907*s(2*g)-.002697*c(3*g)+.00148*s(3*g)
  const ha=((minutes+equation)/4+113.353-120-180)*rad,lat=23.16*rad
  const v=[-c(dec)*s(ha),c(lat)*s(dec)-s(lat)*c(dec)*c(ha),s(lat)*s(dec)+c(lat)*c(dec)*c(ha)]
  const l=Math.hypot(...v)||1
  return v.map(x=>x/l)
}
function shade(season,sun){
  const height=sun[2]
  const warmth=Math.pow(clip((.90-height)/.79,0,1),1.48)
  const night=ramp(.094,-.132,height)
  const directSun=ramp(0,.118,height)
  const afterglow=ramp(.128,-.009,height)*ramp(-.154,-.026,height)
  const haze=HAZE[season].map((c,i)=>(c+warmth*[.152,.039,-.099][i])*(1-night)+[.147,.201,.294][i]*night+[.108,-.018,.065][i]*afterglow)
  const light=[1.58+.284*warmth,1.425-.377*warmth,1.222-.63*warmth].map(c=>c*directSun)
  return {warmth,night,directSun,afterglow,haze,light}
}
const DAY_SUN=shade(DEFAULT_LOOK.season,solarDirection(DEFAULT_LOOK.season,DEFAULT_LOOK.minutes))
const DAY_AMBIENT=mixRgb(DAY_SUN.haze,[1,1,1],.42)

function deriveLook(input){
  const raw=input||{}
  const season=Number.isInteger(raw.season)?clip(raw.season,0,3):DEFAULT_LOOK.season
  const minutes=Number.isFinite(raw.minutes)?clip(raw.minutes,0,1440):DEFAULT_LOOK.minutes
  let sun=Array.isArray(raw.sun)&&raw.sun.length===3&&raw.sun.every(Number.isFinite)?raw.sun.map(Number):solarDirection(season,minutes)
  const length=Math.hypot(...sun)||1
  sun=sun.map(v=>v/length)
  const {warmth,night,directSun,haze,light}=shade(season,sun)
  // Sunlight colour and strength relative to the default campus daytime.
  const sunLevel=clip(luma(light)/luma(DAY_SUN.light),0,1.25)
  const sunTone=mixRgb(tone(light),MOON,night)
  const sunScale=Math.max(sunLevel,night*.2)
  // Sky ambient and warm ground bounce, dimming into a cool night fill.
  const ambient=mixRgb(mixRgb(haze,[1,1,1],.42),[.10,.145,.24],night)
  const ambientScale=clip(luma(ambient)/luma(DAY_AMBIENT),.22,1.25)
  const ground=mixRgb(BOUNCE.map(v=>v*(2.1+.4*warmth)),[.05,.07,.11],night)
  const zenith=mixRgb(ZENITH[season],haze,.10+.42*warmth+.55*night)
  const top=mixRgb(zenith,haze,clip(.35*night+.30*warmth,0,.85))
  const skyGround=mixRgb(mixRgb(haze,[.30,.40,.27],.55),[.06,.09,.13],night*.65)
  const rgb=(c)=>new T.Color().setRGB(c[0],c[1],c[2])
  return {
    season,minutes,sun,warmth,night,directSun,
    dir:new T.Vector3(sun[0],sun[2],-sun[1]),
    sunColor:rgb(sunTone),sunScale,
    ambientColor:rgb(ambient),ambientScale,
    groundColor:rgb(ground),
    sky:{top:rgb(top),horizon:rgb(haze),ground:rgb(skyGround)},
    fog:rgb(haze),background:rgb(mixRgb(haze,[1,1,1],.06)),
    foliage:FOLIAGE[season],groundAlbedo:new T.Color(GRASS[season]),
  }
}

let lookProvider=null,lookCache=null,lookInputKey=''
function readProvider(){
  try{
    const value=typeof lookProvider==='function'?lookProvider():lookProvider
    return value&&typeof value==='object'?value:null
  }catch{return null}
}
export function setLook(provider){
  lookProvider=provider||null
  lookCache=null
  lookInputKey=''
}
// Re-reads hooks.look() and rebuilds the derived palette only when it changes.
export function refreshLook(){
  const raw=readProvider()
  const key=raw?`${raw.season??''}|${raw.minutes??''}|${Array.isArray(raw.sun)?raw.sun.join(','):''}`:''
  if(!lookCache||key!==lookInputKey){
    lookCache=deriveLook(raw||DEFAULT_LOOK)
    lookInputKey=key
  }
  return lookCache
}
// Scene bindings for the look: lights created by makeSun and sky domes.
const bindings=new WeakMap()
function bindingOf(scene){
  if(!bindings.has(scene))bindings.set(scene,{lights:[],sky:null})
  return bindings.get(scene)
}
export function bindSky(scene,sky){
  if(scene)bindingOf(scene).sky=sky
}
// Applies the campus time of day without changing the authored room exposure:
// directions and colours follow the clock, intensities keep their ratios.
export function applyLook(scene,look){
  if(!scene)return
  const binding=bindings.get(scene)
  if(!binding)return
  for(const entry of binding.lights){
    const {sun,hemi}=entry
    if(!entry.base){
      const target=sun.target&&sun.target.parent===scene?sun.target.position:new T.Vector3()
      const offset=sun.position.clone().sub(target)
      const length=Math.max(.001,offset.length())
      entry.base={
        target:target.clone(),length,dir:offset.normalize(),
        sunIntensity:sun.intensity,
        hemiColor:hemi.color.clone(),groundColor:hemi.groundColor.clone(),hemiIntensity:hemi.intensity,
      }
      entry.base.lastDir=entry.base.dir.clone()
    }
    const base=entry.base
    sun.position.copy(base.target).addScaledVector(look.dir,base.length)
    sun.color.copy(look.sunColor)
    // A lower sun carries less light onto level floors; lift the key so the
    // authored daytime exposure is kept as the clock moves.
    const lift=clip(Math.pow(base.dir.y/Math.max(look.dir.y,.3),.6),.85,1.45)
    sun.intensity=base.sunIntensity*look.sunScale*lift
    if(!base.lastDir.equals(look.dir)){
      base.lastDir.copy(look.dir)
      sun.shadow.needsUpdate=true
    }
    hemi.color.copy(look.ambientColor)
    hemi.groundColor.copy(look.groundColor)
    hemi.intensity=base.hemiIntensity*look.ambientScale
  }
  if(binding.sky){
    const u=binding.sky.material.uniforms
    u.top.value.copy(look.sky.top)
    u.horizon.value.copy(look.sky.horizon)
    u.ground.value.copy(look.sky.ground)
    if(scene.background?.isColor)scene.background.copy(look.background)
    if(scene.fog)scene.fog.color.copy(look.fog)
  }else if(scene.userData.lookHaze&&scene.background?.isColor){
    scene.background.copy(look.background)
  }
}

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
  bindingOf(parent).lights.push({sun,hemi})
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
      if(this.scene){
        applyLook(this.scene,refreshLook())
        this.renderer.render(this.scene,this.camera)
      }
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
