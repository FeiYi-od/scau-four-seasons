// SPDX-License-Identifier: MIT
// Start linking the campus surface while the world is being decoded.
// No draw takes place here. WebGLRenderer still selects the exact variant
// on the first real frame, including any changes in lights or render target.
import * as T from 'three'
import {vertex,fragment} from 'ws/view/campusMaterials'

let early:T.WebGLRenderer|undefined
let pending:T.ShaderMaterial|undefined
let submit:((object:T.Object3D)=>void)|undefined

export function primeStreet(canvas:HTMLCanvasElement,compact:boolean){
 if(!canvas)return
 try{
   const gl=canvas.getContext('webgl2',{antialias:!compact,alpha:false,powerPreference:'high-performance'})
   if(!gl||!gl.getExtension('KHR_parallel_shader_compile'))return
   const info=gl.getExtension('WEBGL_debug_renderer_info')
   if(info&&/swiftshader|llvmpipe|software rasterizer/i.test(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)))return
   const renderer=early=new T.WebGLRenderer({canvas,context:gl,alpha:false,powerPreference:'high-performance'})
   renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap
   renderer.toneMapping=T.ACESFilmicToneMapping
   const scene=new T.Scene(),camera=new T.PerspectiveCamera()
   scene.fog=new T.FogExp2(0)
   const sun=new T.DirectionalLight(),beam=new T.SpotLight()
   sun.castShadow=beam.castShadow=true
   beam.map=new T.Texture()
   scene.add(sun,beam,new T.DirectionalLight(),new T.HemisphereLight(),new T.PointLight(),new T.PointLight())
   const material=pending=new T.ShaderMaterial({
     lights:true,uniforms:T.UniformsUtils.clone(T.UniformsLib.lights),
     vertexShader:vertex,fragmentShader:fragment,side:T.DoubleSide,
     defines:{SITE_FINISH:1,FIXTURE_SHADOWS:1,...(compact?{}:{SKYLINE:1})},
     transparent:compact,depthWrite:!compact
   })
   material.forceSinglePass=true;material.userData.nightSurface=true
   const geometry=new T.BufferGeometry()
   geometry.setAttribute('position',new T.Float32BufferAttribute([],3))
   const surface=new T.Mesh(geometry,material)
   const hdr=!compact&&gl.getExtension('EXT_color_buffer_float')&&gl.getInternalformatParameter(gl.RENDERBUFFER,gl.RGBA16F,gl.SAMPLES)?.includes(4)
   submit=object=>{
     const target=hdr?new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType}):null
     try{
       if(target)renderer.setRenderTarget(target)
       renderer.compile(object,camera,scene)
       gl.flush()
     }finally{
       if(target){renderer.setRenderTarget(null);target.dispose()}
     }
   }
   submit(surface)
 }catch{
   // A warm-up is optional. The regular path may still create a renderer.
   endPrime()
 }
}
// Compile only the equipped pieces while native campus physics starts.
// Traverse references in place, without ever reparenting an actor's bones.
export function primePassengers({man,girl}){
 if(!submit)return
 const visible=new T.Group()
 visible.traverse=visit=>{
   for(const actor of [man,girl])for(const child of actor.root.children){
     child.traverseVisible(part=>{if(part.isSkinnedMesh)visit(part)})
   }
 }
 try{submit(visible)}catch{/* First draw can still compile normally. */}
 submit=undefined
}
export function takeStreet(){
 const renderer=early;early=undefined
 return renderer
}
export function endPrime(){
 pending?.dispose();pending=undefined;submit=undefined
 early?.dispose();early=undefined
}
