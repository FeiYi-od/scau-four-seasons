// SPDX-License-Identifier: MIT
import * as T from 'three'
import {isReflectionReceiver,mirrorView} from '../reflection'

type Draw=T.Mesh|T.Points|T.Line
const variant=(o:Draw)=>o.geometry.attributes.normal?1:0
// Compact devices draw the main scene directly in display space. Their
// first mirror needs different material programs, in scene-linear space.
// Issue links during the approach. No draw, GPU query or completion wait.
export function waterPrograms(scene:T.Scene,root:T.Group,range:number){
  const mirror=new T.PerspectiveCamera(),clip=new T.Matrix4(),view=new T.Frustum()
  const pending:Draw[]=[],seen=[new WeakSet<T.Material>(),new WeakSet<T.Material>()]
  const primed=new WeakSet<T.Object3D>(),scouted=new WeakSet<T.Object3D>()
  let previous:T.Object3D|undefined,last=Infinity,closing=0
  function stillVisible(o:Draw){
    for(let node:T.Object3D|null=o;node!==scene;node=node.parent)
      if(!node?.visible||node.userData.reflect===false)return false
    return true
  }
  function collect(renderer:T.WebGLRenderer){
    const keys=[new Set<object>(),new Set<object>()]
    const surfaces=new Set<T.Material>(),normalBands=new Map<T.Material,Draw>()
    function offer(o:Draw,material:T.Material){
      // Materials sharing a display program generally share one
      // linear variant. Compile a real representative of that set.
      const state=renderer.properties.has(material)?
        renderer.properties.get(material) as {currentProgram?:object}:undefined
      const key=state?.currentProgram??material,variants=keys[variant(o)]
      if(!variants.has(key)){
        variants.add(key)
        pending.push(o)
      }
    }
    function visit(parent:T.Object3D){
      for(const o of parent.children){
        if(!o.visible||o===root||o.userData.reflect===false||isReflectionReceiver(o))continue
        if((o instanceof T.Mesh||o instanceof T.Points||o instanceof T.Line)&&
          !Array.isArray(o.material)&&o.material.visible&&!seen[variant(o)].has(o.material)&&
          o.layers.test(mirror.layers)&&o.geometry.drawRange.count>0&&
          (!(o instanceof T.InstancedMesh)||o.count>0)){
          // The packed ground and its crossing decks use one paint.
          // HAS_NORMAL belongs to the geometry, not to that material.
          const ground=o.material instanceof T.ShaderMaterial&&o.geometry.attributes.ink
          if(ground&&variant(o))normalBands.set(o.material,o)
          else if(!o.frustumCulled||view.intersectsObject(o)){
            if(ground)surfaces.add(o.material)
            offer(o,o.material)
          }
        }
        if(o.children.length)visit(o)
      }
    }
    visit(scene)
    for(const [paint,draw] of normalBands)
      if(surfaces.has(paint)||seen[0].has(paint)||view.intersectsObject(draw))offer(draw,paint)
    pending.reverse()
  }
  function prepare(renderer:T.WebGLRenderer,eye:T.PerspectiveCamera,sheet:T.Object3D|undefined,height:number,distance:number){
    if(sheet!==previous){
      previous=sheet;pending.length=0;last=Infinity;closing=0
    }
    if(!sheet||distance>=range*2)return
    if(distance<range){
      pending.length=0
      primed.add(sheet)
      return
    }
    if(primed.has(sheet)&&!pending.length)return
    if(!pending.length){
      if(scouted.has(sheet)&&distance>range*1.5)return
      // Don't front-load the compiler for a passing glance or a departure.
      closing=distance<last&&last!==Infinity?closing+1:0
      last=distance
      if(closing<2)return
      if(!renderer.extensions.has('KHR_parallel_shader_compile')){primed.add(sheet);return}
      if(!mirrorView(eye,mirror,height,clip))return
      view.setFromProjectionMatrix(clip.makeScale(.5,.75,1).multiply(mirror.projectionMatrix).multiply(mirror.matrixWorldInverse))
      // Allow the eye to move and turn as it approaches the bank. Keep
      // the actual clipping plane; geometry below the water is never seen.
      for(let i=0;i<4;i++)view.planes[i].constant+=distance-range
      collect(renderer)
      if(distance>range*1.5)scouted.add(sheet)
      else primed.add(sheet)
    }
    if(!pending.length||renderer.getRenderTarget())return
    // Borrow draws without reparenting or descending into their children.
    // Only the real scene contributes lights. Cap both new links and CPU
    // visits. Three defers all shader diagnostics until the actual draw.
    const batch=new T.Group()
    batch.traverseVisible=()=>{}
    batch.traverse=visit=>{
      const programs=renderer.info.programs!,count=programs.length
      for(let n=0;pending.length&&n<24&&programs.length<count+4;n++){
        const o=pending.pop()!,m=o.material
        if(Array.isArray(m)||!m.visible||!stillVisible(o))continue
        // r187 links both sides of a two-pass transparent draw together.
        if(m.transparent&&m.side===T.DoubleSide&&!m.forceSinglePass&&programs.length===count+3){
          pending.push(o)
          break
        }
        seen[variant(o)].add(m)
        visit(o)
      }
    }
    const target=new T.WebGLRenderTarget(1,1,{depthBuffer:false})
    const face=renderer.getActiveCubeFace(),level=renderer.getActiveMipmapLevel()
    try{
      renderer.setRenderTarget(target)
      renderer.compile(batch,mirror,scene)
    }finally{
      renderer.setRenderTarget(null,face,level)
      target.dispose()
    }
  }
  return {limit:range*2,prepare,
    wants:(sheet:T.Object3D)=>!primed.has(sheet)||sheet===previous&&pending.length>0}
}
