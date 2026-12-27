// SPDX-License-Identifier: MIT
import * as T from 'three'
import {refineSurface} from '../modelSource'
import edits from './huijingPits.json'

const applied=new WeakSet<T.BufferGeometry>()

/** One signed TS-011 paving primitive. Keep the original object, indices,
 * material and UV axes. Neither the granite frames nor trees are adjusted. */
export function fitHuijingPits(root:T.Object3D,sha:string){
  if(sha!==edits.sha256)return 0
  const matches:T.Mesh[]=[]
  root.traverse(o=>{
    if(o instanceof T.Mesh&&(o.userData.name===edits.part||o.name===edits.part))matches.push(o)
  })
  const [mesh]=matches
  if(matches.length!==1||mesh instanceof T.InstancedMesh)throw Error('Missing plaza paving')
  const source=mesh.geometry
  if(applied.has(source))return 0
  const pos=source.getAttribute('position'),uv=source.getAttribute('uv')
  if(source.index?.count!==edits.triangles*3||pos?.count!==edits.vertices||uv?.count!==pos.count||
    pos.itemSize!==3||uv.itemSize!==2)throw Error('Changed plaza geometry')
  const detail=source.clone(),p=detail.getAttribute('position'),t=detail.getAttribute('uv')
  let prior=-1
  for(const [i,x,y,z,a,b,c,u,v] of edits.rows){
    if(i<=prior||i>=pos.count||Math.abs(pos.getX(i)*1e6-x)>.501||
       Math.abs(pos.getY(i)*1e6-y)>.501||Math.abs(pos.getZ(i)*1e6-z)>.501)throw Error('Changed plaza corner')
    prior=i
    p.setXYZ(i,a*1e-6,b*1e-6,c*1e-6)
    t.setXY(i,u*1e-6,v*1e-6)
  }
  const parents=Uint16Array.from({length:edits.triangles},(_,i)=>i)
  refineSurface(mesh,detail,parents)
  applied.add(detail)
  return edits.rows.length
}
