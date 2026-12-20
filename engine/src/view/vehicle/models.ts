// SPDX-License-Identifier: MIT
import * as T from 'three'

// A GLB scene is a template. Never let one scooter's index swaps, steering,
// folding stand or signal materials modify a neighbour's geometry. Every
// placement has separate transform and geometry objects, but raw vertex
// attributes and immutable GLB materials stay shared.
export function chassis(source:T.Object3D){
  const model=source.clone()
  model.traverse(o=>{
    if(!(o instanceof T.Mesh))return
    const g=o.geometry as T.BufferGeometry
    const copy=new T.BufferGeometry()
    for(const [k,v] of Object.entries(g.attributes))copy.setAttribute(k,v)
    copy.setIndex(g.index)
    for(const group of g.groups)copy.addGroup(group.start,group.count,group.materialIndex)
    copy.setDrawRange(g.drawRange.start,g.drawRange.count)
    copy.morphAttributes=g.morphAttributes;copy.morphTargetsRelative=g.morphTargetsRelative
    copy.boundingBox=g.boundingBox?.clone()??null
    copy.boundingSphere=g.boundingSphere?.clone()??null
    o.geometry=copy
  })
  return model
}
