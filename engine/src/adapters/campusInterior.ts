// SPDX-License-Identifier: MIT
// Culling policy for installed, static campus interiors. A connected shell
// keeps its ordinary distance levels. Detail groups retain stable source IDs.
import * as T from 'three'
import {layoutTag,selectedLayout,type Layout,type LayoutFlags} from '../systems/layout'

export function campusInterior(root:T.Object3D,compact:boolean,partition?:(o:T.Object3D)=>void,flags?:()=>LayoutFlags){
  const detail:{node:T.Object3D;bounds:T.Box3;reach:number;layout?:Layout}[]=[]
  const shell=new T.Box3()
  root.updateWorldMatrix(true,true)
  root.traverse(o=>{
    if(!(o instanceof T.Mesh))return
    const zone=o.userData.siteZone??o.parent?.userData.siteZone
    if(o instanceof T.InstancedMesh){
      if(!o.boundingBox)o.computeBoundingBox()
    }else if(!o.geometry.boundingBox)o.geometry.computeBoundingBox()
    const bounds=(o instanceof T.InstancedMesh?o.boundingBox:o.geometry.boundingBox)!.clone().applyMatrix4(o.matrixWorld)
    shell.union(bounds)
    const layout=layoutTag(o.userData.layout??o.parent?.userData.layout)
    const reach=zone==='exhibit'?35:zone==='lab'?(compact?17:24):zone==='sign'?52:zone==='plant'?86:0
    if(reach||layout)detail.push({node:o,bounds,reach,layout})
    // Keep large architectural casters. Tiny glyphs, cooling fins and
    // computer peripherals should not be submitted in every shadow pass.
    if(zone==='furnishing'||zone==='sign'||zone==='plant'||zone==='lab'&&(compact||o instanceof T.InstancedMesh||o.geometry.index?.count>18000))
      o.castShadow=false
  })
  partition?.(root)
  return (eye:T.Vector3)=>{
    root.visible=shell.distanceToPoint(eye)<(root.visible?360:340)
    if(!root.visible)return
    const state=flags?.()
    for(const {node,bounds,reach,layout} of detail)
      node.visible=(!layout||selectedLayout(layout,state))&&(!reach||bounds.distanceToPoint(eye)<reach*(node.visible?1.15:1))
  }
}
