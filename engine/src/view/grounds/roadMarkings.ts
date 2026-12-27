// SPDX-License-Identifier: MIT
import * as T from 'three'
import {refineSurface,registerFitting} from '../modelSource'
import zijing from './roadMarkings.json'

type Family={span:(string|number)[];colour:number[];strips:{rows:number[][];end:number[]}[]}
type Batch={asset:string;node:string;vertices:number;triangles:number;moves:number[][];families:Family[]}
type Join={assets:Record<string,string>;parts:Batch[]}
type Models=Record<string,{sha256:string}>
const joins:Join[]=[zijing]
const fitted=new WeakSet<T.Mesh>()

// Group only ribbons that belong to the exact same authored paint span.
// The new faces are fittings, not extra triangles in the source index.
function ribbons(host:T.Mesh,f:Family){
  const [first,count,id]=f.span
  const spans=host.userData.sourceSpans as (number|string)[][]|undefined
  if(typeof first!=='number'||typeof count!=='number'||typeof id!=='string'||
    !spans?.some(s=>s[0]===first&&s[1]===count&&s[2]===id))throw Error('Changed road paint span')
  const position:number[]=[],ink:number[]=[],index:number[]=[]
  for(const {rows,end} of f.strips){
    const start=rows[0][0],length=rows[rows.length-1][0]-start
    for(let i=0;i<rows.length;i++){
      // GLB-local micrometres. Each pair lies on the measured road skin,
      // including the exact two terminal edges across the district joint.
      const [x,y0,z0,y1,z1]=rows[i],n=position.length/3
      if(!(length>0&&z0<z1)||i&&x<=rows[i-1][0])throw Error('Invalid road paint station')
      position.push(x*1e-6,y0*1e-6,z0*1e-6,x*1e-6,y1*1e-6,z1*1e-6)
      const t=(x-start)/length,u=t*t*(3-2*t)
      const rgb=f.colour.map((a,k)=>Math.round(a+(end[k]-a)*u))
      ink.push(...rgb,...rgb)
      if(i)index.push(n-2,n-1,n,n,n-1,n+1)
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(position,3))
  g.setAttribute('color',new T.Uint16BufferAttribute(ink,3,true))
  g.setIndex(index)
  g.computeVertexNormals()
  const mesh=new T.Mesh(g,host.material)
  mesh.name=host.name+' · '+id
  mesh.receiveShadow=host.receiveShadow
  mesh.userData.keepSurface=true
  registerFitting(mesh,host,first,count)
  return mesh
}

function calibrate(mesh:T.Mesh,p:Batch){
  const g=mesh.geometry,pos=g.getAttribute('position')
  if(mesh instanceof T.InstancedMesh||!g.index||g.index.count!==p.triangles*3||
    pos?.count!==p.vertices||pos.itemSize!==3||!g.hasAttribute('color')||
    Array.isArray(mesh.material)||!mesh.material.vertexColors)throw Error('Changed road paint source '+p.node)
  const detail=p.moves.length?g.clone():undefined
  if(detail){
    const out=detail.getAttribute('position')
    let last=-1
    for(const [i,x,y,z,u,h,v] of p.moves){
      if(i<=last||i>=p.vertices||Math.abs(pos.getX(i)*1e6-x)>.501||
         Math.abs(pos.getY(i)*1e6-y)>.501||Math.abs(pos.getZ(i)*1e6-z)>.501)
        throw Error('Changed road paint vertex '+p.node+'/'+i)
      out.setXYZ(i,u*1e-6,h*1e-6,v*1e-6)
      last=i
    }
    detail.computeBoundingBox()
    detail.computeBoundingSphere()
  }
  const additions=p.families.map(f=>ribbons(mesh,f))
  return ()=>{
    if(detail){
      const parents=p.triangles>65535?new Uint32Array(p.triangles):new Uint16Array(p.triangles)
      for(let i=0;i<parents.length;i++)parents[i]=i
      refineSurface(mesh,detail,parents)
    }
    // Keep the original short paint triangles through the same partitions
    // as the joint, without promoting the neighbouring plants and railings.
    mesh.userData.keepSurface=true
    mesh.add(...additions)
    fitted.add(mesh)
  }
}

/** After registration, before partitions. Both owners must match even when
 * streaming brings in only one district. A replaced GLB stays untouched. */
export function joinRoadMarkings(root:T.Object3D,asset:string,hash:string,models:Models){
  const work:Batch[]=[]
  for(const plan of joins){
    if(plan.assets[asset]!==hash||!Object.entries(plan.assets).every(([k,h])=>models[k]?.sha256===h))continue
    for(const part of plan.parts)if(part.asset===asset)work.push(part)
  }
  if(!work.length)return 0
  const found=new Map<Batch,T.Mesh>()
  root.traverse(o=>{
    if(!(o instanceof T.Mesh))return
    const p=work.find(b=>b.node===o.name||b.node===o.userData.name)
    if(!p)return
    if(found.has(p))throw Error('Ambiguous road paint '+p.node)
    found.set(p,o)
  })
  if(found.size!==work.length)throw Error('Missing road paint '+asset)
  const pending=Array.from(found).filter(([,o])=>!fitted.has(o)).map(([p,o])=>calibrate(o,p))
  for(const apply of pending)apply()
  return pending.length
}
