// SPDX-License-Identifier: MIT
import * as THREE from 'three'
import {enamel} from './enamel'

// glTF extras on each vertex, loaded by GLTFLoader as lowercase attributes.
// Clone only a marked material slot. Mixed GLBs may also use its material
// on ordinary meshes that do not carry the palette coordinates.
const patched=new WeakSet<THREE.Material>()
function finish(source:THREE.Material,cable:boolean,coat:string){
  if(!(source instanceof THREE.MeshStandardMaterial)||patched.has(source))return source
  const material=source.clone()
  const compile=source.onBeforeCompile,key=source.customProgramCacheKey()
  const unsteer=cable?new THREE.Matrix3():undefined
  if(unsteer){
    const before=source.onBeforeRender
    material.onBeforeRender=function(renderer,scene,camera,geometry,object,group){
      before.call(this,renderer,scene,camera,geometry,object,group)
      // The local steering node has an identity rest orientation. Undo
      // only its rotation, keeping the fitted slope, lean and body yaw.
      unsteer.setFromMatrix4(object.matrix).transpose()
    }
  }
  material.customProgramCacheKey=()=>key+(cable?'|ws-pbr-cable-1':'|ws-pbr-1')+(coat?'|enamel-1':'')
  material.onBeforeCompile=function(shader,renderer){
    compile.call(this,shader,renderer)
    shader.vertexShader='attribute vec2 _ws_pbr;\nvarying vec2 wsFinish;\n'+shader.vertexShader
      .replace('#include <begin_vertex>','#include <begin_vertex>\nwsFinish=_ws_pbr;')
    shader.fragmentShader='varying vec2 wsFinish;\n'+shader.fragmentShader
      .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=wsFinish.x;')
      .replace('#include <metalnessmap_fragment>','#include <metalnessmap_fragment>\nmetalnessFactor=wsFinish.y;')
    if(coat)enamel(shader,coat)
    if(unsteer){
      shader.uniforms.wsUnsteer={value:unsteer}
      shader.vertexShader='attribute float _ws_cable;\nuniform mat3 wsUnsteer;\n'+shader.vertexShader
        .replace('#include <begin_vertex>','#include <begin_vertex>\ntransformed=mix(transformed,wsUnsteer*transformed,_ws_cable);')
        .replace('#include <beginnormal_vertex>','#include <beginnormal_vertex>\nobjectNormal=mix(objectNormal,wsUnsteer*objectNormal,_ws_cable);')
    }
  }
  patched.add(material)
  return material
}

/** Restore Blender's per-corner roughness and metal without extra material
 * groups, texture fetches, image decoders or any assumptions about paint. */
export function prepareCommuter(mesh:THREE.Object3D){
  mesh.traverse(o=>{
    if(!(o instanceof THREE.Mesh))return
    const attribute=o.geometry.getAttribute('_ws_pbr')
    if(attribute?.itemSize!==2||attribute.count!==o.geometry.getAttribute('position')?.count)return
    const wire=o.geometry.getAttribute('_ws_cable')
    const cable=wire?.itemSize===1&&wire.count===attribute.count
    const coat=o.userData.ws_finish==='enamel-1'&&typeof o.userData.ws_part==='string'?o.userData.ws_part:''
    o.material=Array.isArray(o.material)?o.material.map(m=>finish(m,cable,coat)):finish(o.material,cable,coat)
  })
}
