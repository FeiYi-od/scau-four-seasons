// SPDX-License-Identifier: MIT
import * as T from 'three'
import type {Entity} from '../../content/schema'

type Bed=NonNullable<NonNullable<Entity['ride']>['basket']>
const cache=new WeakMap<T.BufferGeometry,Map<string,[T.BufferGeometry,T.BufferGeometry]>>()

/** New assets provide a tailgate node at the hinge. The original trike
 * has one welded chassis in both LODs. Repartition its indexed triangles
 * once, sharing normals, vertex colours and the physical finish. Do not
 * cut, offset or mutate the source mesh used by the vehicle catalogue. */
export function fitTail(nodes:Map<string,T.Object3D>,b:Bed){
  const authored=nodes.get('tailgate')
  if(authored)return authored
  const frame=nodes.get('frame')
  if(!(frame instanceof T.Mesh))return
  const g:T.BufferGeometry=frame.geometry,index=g.index
  if(!index)return
  const [,y,z]=b.floor,end=z+b.rim[1]/2
  const key=[y,end].join('/')
  let splits=cache.get(g)
  if(!splits){splits=new Map();cache.set(g,splits)}
  let parts=splits.get(key)
  if(!parts){
    const p=g.getAttribute('position'),fixed:number[]=[],leaf:number[]=[]
    const onBoard=(i:number)=>p.getZ(i)>end-.003&&p.getY(i)>y-.003
    for(let i=0;i<index.count;i+=3){
      const a=index.getX(i),c=index.getX(i+1),d=index.getX(i+2)
      const pick=onBoard(a)&&onBoard(c)&&onBoard(d)?leaf:fixed
      pick.push(a,c,d)
    }
    if(!leaf.length||!fixed.length)return
    const part=(indices:number[])=>{
      const geometry=new T.BufferGeometry()
      for(const [k,attribute] of Object.entries(g.attributes))geometry.setAttribute(k,attribute)
      geometry.setIndex(indices)
      return geometry
    }
    parts=[part(fixed),part(leaf)]
    splits.set(key,parts)
  }
  frame.geometry=parts[0]
  const pivot=new T.Group(),panel=new T.Mesh(parts[1],frame.material)
  pivot.name='CargoTailgate'
  pivot.position.set(0,y,end)
  panel.position.copy(pivot.position).negate()
  panel.castShadow=frame.castShadow;panel.receiveShadow=frame.receiveShadow
  pivot.add(panel);frame.add(pivot)
  return pivot
}
