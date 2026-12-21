// SPDX-License-Identifier: MIT
// Local catalogue only. Allocate one context on request. Render on change, not in a frame loop.
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js'

function release(root){
  const refs=new Set()
  root.traverse(o=>{
    if(o.geometry)refs.add(o.geometry)
    if(o.material)for(const material of [o.material].flat()){
      refs.add(material)
      for(const slot of Object.values(material))if(slot?.isTexture)refs.add(slot)
    }
  })
  for(const v of refs){v.dispose();v.image?.close?.()}
}

let current
window.componentViewer={
  close(){current?.();current=null},
  async open(canvas,bytes,view={}){
    this.close()
    let stopped=false,renderer,controls,resize,group,light,env
    current=()=>{
      stopped=true
      controls?.dispose()
      resize?.disconnect()
      if(group)release(group)
      light?.shadow.dispose()
      env?.dispose()
      renderer?.dispose()
      renderer?.forceContextLoss()
    }
    try{
      const gltf=await new GLTFLoader().parseAsync(bytes,'')
      if(stopped){release(gltf.scene);return}
      const scene=new T.Scene(),model=gltf.scene
      group=new T.Group()
      scene.add(group)
      group.add(model)
      const box=new T.Box3().setFromObject(model,true)
      const dims=box.getSize(new T.Vector3())
      model.position.sub(box.getCenter(new T.Vector3()))
      const size=Math.max(...dims.toArray())
      group.scale.setScalar(2/size)
      renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false})
      renderer.setClearColor('#edf0ee')
      renderer.setPixelRatio(Math.min(devicePixelRatio,2))
      renderer.shadowMap.enabled=true
      renderer.shadowMap.type=T.PCFShadowMap
      const pm=new T.PMREMGenerator(renderer),room=new RoomEnvironment()
      env=pm.fromScene(room,.06)
      scene.environment=env.texture
      scene.environmentIntensity=.27
      room.dispose()
      pm.dispose()
      light=new T.DirectionalLight(0xfff4e1,1.73)
      light.position.set(-3.2,7,4)
      light.castShadow=true
      light.shadow.mapSize.set(1024,1024)
      Object.assign(light.shadow,{bias:-.00019,normalBias:.0025,radius:3})
      Object.assign(light.shadow.camera,{near:.1,far:19,left:-2,right:2,top:2,bottom:-2})
      const fill=new T.DirectionalLight(0xe5f2ff,.62)
      fill.position.set(5,4,-3)
      scene.add(light,fill,new T.HemisphereLight(0xfff9f2,0xb6c6dc,1.49))
      model.traverse(m=>{if(m.isMesh)m.castShadow=m.receiveShadow=true})
      const ground=new T.Mesh(new T.PlaneGeometry(size*8,size*8),new T.ShadowMaterial({opacity:.24,color:0x203731}))
      ground.rotation.x=-Math.PI/2
      ground.receiveShadow=true
      ground.position.y=-dims.y*.5-.001*size
      group.add(ground)
      const camera=new T.OrthographicCamera(-2,2,2,-2,.01,40)
      const tilt=view.tilt??(dims.y>3.4?.11:.42),angle=(dims.x>dims.z?.49:1.08)+(view.turn??0)
      camera.position.setFromSphericalCoords(6,Math.PI/2-tilt,angle)
      camera.lookAt(0,0,0)
      controls=new OrbitControls(camera,canvas)
      controls.enablePan=false
      controls.minZoom=.66
      controls.maxZoom=5
      controls.saveState()
      const paint=()=>{
        if(stopped)return
        const w=canvas.clientWidth,h=canvas.clientHeight
        if(!w||!h)return
        const y=1.32*Math.max(1,h/w)
        Object.assign(camera,{left:-y*w/h,right:y*w/h,top:y,bottom:-y})
        camera.updateProjectionMatrix()
        if(canvas.width!==Math.floor(w*renderer.getPixelRatio())||canvas.height!==Math.floor(h*renderer.getPixelRatio()))
          renderer.setSize(w,h,false)
        renderer.render(scene,camera)
      }
      controls.addEventListener('change',paint)
      this.action=id=>{
        if(stopped)return
        if(id==='reset')return controls.reset()
        if(id==='in'||id==='out')camera.zoom=T.MathUtils.clamp(camera.zoom*(id==='in'?1.25:.8),controls.minZoom,controls.maxZoom)
        else if(id==='up'||id==='down'){
          const v=new T.Spherical().setFromVector3(camera.position)
          v.phi+=id==='up'?-.3:.3
          camera.position.setFromSpherical(v.makeSafe())
        }else camera.position.applyAxisAngle(camera.up,id==='left'?-.45:.45)
        controls.update()
        paint()
      }
      resize=new ResizeObserver(paint)
      resize.observe(canvas)
      paint()
    }catch(error){
      if(!stopped)this.close()
      throw error
    }
  }
}
