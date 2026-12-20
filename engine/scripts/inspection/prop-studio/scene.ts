// SPDX-License-Identifier: MIT
import * as T from 'three'
import {OrbitControls} from 'three/examples/jsm/controls/OrbitControls.js'
import {LineMaterial} from 'three/examples/jsm/lines/LineMaterial.js'
import {LineSegments2} from 'three/examples/jsm/lines/LineSegments2.js'
import {LineSegmentsGeometry} from 'three/examples/jsm/lines/LineSegmentsGeometry.js'
import {prop,contact} from '../../../src/view/props'
import {specimen} from '../../../src/authoring/drop'
import type {Pose} from '../../../src/kernel/protocol'
import {paint} from './pack'

export function stage(host:HTMLElement){
  const world=new T.Scene(),cam=new T.PerspectiveCamera(32,1,.005,55)
  const draw=new T.WebGLRenderer({alpha:false,antialias:true,powerPreference:'low-power'})
  const canvas=draw.domElement
  canvas.tabIndex=0
  canvas.setAttribute('aria-label','道具三维视角，可用方向键旋转，按加减键缩放')
  draw.toneMapping=T.ACESFilmicToneMapping
  draw.toneMappingExposure=1.04
  draw.shadowMap.enabled=true
  draw.shadowMap.type=T.PCFShadowMap
  host.append(canvas)
  const controls=new OrbitControls(cam,canvas)
  controls.enableDamping=false
  controls.enablePan=false
  controls.minPolarAngle=.06
  controls.maxPolarAngle=Math.PI*.499
  controls.rotateSpeed=.78
  const slate=0xe3e8e2
  world.background=new T.Color(slate)
  world.fog=new T.Fog(slate,1.5,4.5)
  const grid=new T.GridHelper(12,240,0x738c7d,0x899d91)
  grid.position.y=-.001
  grid.material.transparent=true;grid.material.opacity=.31
  grid.material.toneMapped=false
  const plate=new T.Mesh(new T.PlaneGeometry(20,20),new T.ShadowMaterial({color:0x132722,opacity:.31,depthWrite:false}))
  plate.rotation.x=-Math.PI/2
  plate.receiveShadow=true
  const shade=contact()
  shade.position.y=.0004
  const key=new T.DirectionalLight(0xfff1dc,2.95)
  key.position.set(-1.9,3.4,1.5)
  key.castShadow=true
  key.shadow.mapSize.set(1024,1024)
  Object.assign(key.shadow.camera,{left:-1.5,right:1.5,bottom:-1.5,top:1.5,near:.02,far:12})
  key.shadow.camera.updateProjectionMatrix()
  key.shadow.radius=5
  key.shadow.bias=-.00008
  key.shadow.normalBias=.0015
  const rim=new T.DirectionalLight(0xd3e6ff,2.15)
  rim.position.set(.8,1,-2)
  const sky=new T.HemisphereLight(0xf5f9ff,0xc5ba9f,1.65)
  world.add(grid,plate,shade,key,rim,sky)
  const rig=new T.Group()
  world.add(rig)
  let shown:ReturnType<typeof specimen>|undefined,hull:LineSegments2|undefined
  let framed=false,queued=false,wire=false
  function render(){
    if(queued)return
    queued=true
    requestAnimationFrame(()=>{
      queued=false
      const middle=controls.target.distanceTo(cam.position)
      const reach=shown?Math.max(...shown.size)*1.25:.7
      if(world.fog instanceof T.Fog){
        world.fog.near=middle+reach
        world.fog.far=middle+reach+1.35
      }
      draw.render(world,cam)
    })
  }
  // Store the zoom as a ratio so rotation and detail survive both a resize
  // and a complete drop / scrub / return cycle.
  let distance=1,saved:T.Vector3|undefined
  function view(){return cam.position.clone().sub(controls.target).divideScalar(distance)}
  function fit(falling=framed,offset?:T.Vector3){
    if(!shown)return
    framed=falling
    const {size:[x,y,z],height}=shown
    const arc=falling?height:0
    const diag=Math.hypot(x,z),shape=shown.item.body!.shape
    const span=shape==='ball'?x:diag
    const h=shape==='ball'?y:y+.33*diag
    // Keep both release and contact visible above the playback strip even
    // on 320 px landscape displays and short portrait viewports.
    const vertical=falling?T.MathUtils.clamp(1-144/host.clientHeight,.38,.64):.49
    const scale=Math.max((h+arc)/vertical,span/(cam.aspect*.69))
    distance=scale/(2*Math.tan(T.MathUtils.degToRad(cam.fov/2)))
    controls.minDistance=(shape==='ball'?x:Math.hypot(x,y,z))*.5+.012+arc*.5
    controls.maxDistance=Math.max(distance*2,1.6)
    controls.target.set(0,(y+arc)*.5,0)
    cam.position.copy(offset??new T.Vector3(.64,falling?.24:.48,1).normalize())
      .multiplyScalar(distance).add(controls.target)
    controls.update()
    render()
  }
  function pose(frame?:Pose){
    if(!shown)return
    const {item,size}=shown
    if(frame){
      rig.position.fromArray(frame.p)
      rig.quaternion.fromArray(frame.q)
    }else{
      rig.position.set(0,size[1]/2,0)
      rig.rotation.set(0,item.yaw??0,0)
    }
    const above=Math.max(0,rig.position.y-size[1]/2)
    shade.position.x=rig.position.x;shade.position.z=rig.position.z
    shade.material.opacity=(item.body!.shape==='ball'?.42:.58)/(1+24*above)
    const s=item.body!.shape==='ball'?1.04:1.98
    shade.scale.set(size[0]*s+above*.4,size[2]*s+above*.4,1)
    render()
  }
  function install(s:ReturnType<typeof specimen>,preserve=false){
    rig.traverse(o=>{
      if(!(o instanceof T.Mesh||o instanceof T.LineSegments))return
      o.geometry.dispose()
      const mats=Array.isArray(o.material)?o.material:[o.material]
      for(const m of mats)m.dispose()
    })
    rig.clear()
    shown=s
    const model=prop({...s.item,view:{...s.item.view!,color:paint(s.item)}}),[x,y,z]=s.size
    model.traverse(o=>{if(o instanceof T.Mesh){o.castShadow=true;o.receiveShadow=true}})
    const sphere=s.item.body!.shape==='ball'
    const shell=sphere?new T.SphereGeometry(x/2,16,12):new T.BoxGeometry(x,y,z)
    const edges=new T.EdgesGeometry(shell)
    const geometry=new LineSegmentsGeometry().fromEdgesGeometry(edges)
    shell.dispose();edges.dispose()
    // A one-device-pixel WebGL line disappears on high-density screens.
    hull=new LineSegments2(geometry,new LineMaterial({color:0x005551,toneMapped:false,transparent:true,
      linewidth:sphere?1.05:1.7,depthWrite:false,depthTest:false,opacity:sphere?.64:1}))
    hull.visible=wire;hull.renderOrder=9
    rig.add(model,hull)
    pose()
    if(!preserve)fit(false)
  }
  function playback(active:boolean){
    if(active===framed)return
    if(active){saved=view();fit(true)}
    else{pose();fit(false,saved);saved=undefined}
  }
  controls.addEventListener('change',render)
  canvas.addEventListener('dblclick',()=>fit(framed))
  canvas.addEventListener('keydown',event=>{
    const {key}=event
    if(!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','+','=','-','Home'].includes(key))return
    event.preventDefault()
    if(key==='Home'){fit(framed);return}
    const s=new T.Spherical().setFromVector3(cam.position.clone().sub(controls.target))
    if(key==='ArrowLeft')s.theta-=.19
    if(key==='ArrowRight')s.theta+=.19
    if(key==='ArrowUp')s.phi-=.14
    if(key==='ArrowDown')s.phi+=.14
    if(key==='+'||key==='=')s.radius*=.87
    if(key==='-')s.radius/=.87
    cam.position.setFromSpherical(s).add(controls.target)
    controls.update()
  })
  new ResizeObserver(()=>{
    const w=host.clientWidth,h=host.clientHeight
    if(!w||!h)return
    draw.setPixelRatio(Math.min(devicePixelRatio||1,2))
    draw.setSize(w,h,false)
    cam.aspect=w/h
    cam.updateProjectionMatrix()
    fit(framed,view())
  }).observe(host)
  return {install,pose,fit,playback,hull(value:boolean){wire=value;if(hull)hull.visible=wire;render()}}
}
