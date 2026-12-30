// SPDX-License-Identifier: MIT
// West entrance, exterior elevation. Measurements are in the local frame
// of the original westgate model, before the district transform is applied.
import * as T from 'three'
import {gateCourse,gateDrop,gateReturn,gateSetback,innerWell} from '../content/hs2GateDatum'
import {inscriptions} from './hs2GateScript'

const bearing=-150.35673204252282*Math.PI/180
const c=Math.cos(bearing),s=Math.sin(bearing)
const across=new T.Vector3(c,0,-s),out=new T.Vector3(s,0,c)
const outward=new T.Matrix4().makeBasis(across,new T.Vector3(0,1,0),out)

// Author the lettering as raised brass, with cut-outs. The protected source
// buffers are still addressable by their original face numbers for picking.
function lettering(){
  const shapes:T.Shape[]=[]
  inscriptions.forEach((lines,i)=>{
    const height=[.49,.535,.509,.501,.458,.546,.53,.559][i]
    const level=[3.512,2.803,2.111,1.405,.708,.015,-.475,-.475][i]
    const t=i<6?-6.60:i===6?8.45:9.13
    const points=(poly:number[])=>{
      const p:T.Vector2[]=[]
      for(let j=0;j<poly.length;j+=2)
        p.push(new T.Vector2(t+poly[j]*height/200,level-poly[j+1]*height/200))
      return p
    }
    for(const [outline,...holes] of lines){
      const shape=new T.Shape(points(outline))
      shape.holes=holes.map(h=>new T.Path(points(h)))
      shapes.push(shape)
    }
  })
  const geo=new T.ExtrudeGeometry(shapes,{steps:1,depth:.054,bevelEnabled:false})
  const pos=geo.getAttribute('position'),tint=new Float32Array(pos.count*3)
  for(let i=0;i<pos.count;i++){
    // The side sign stays on the recessed steel plate across the entrance.
    pos.setZ(i,pos.getZ(i)+(pos.getX(i)<0?.579:-.82))
    tint.set([220/255,130/255,33/255],i*3)
  }
  geo.setAttribute('color',new T.BufferAttribute(tint,3))
  geo.applyMatrix4(outward)
  // Low-gloss brass still catches diffuse light under the banyans.
  const brass=new T.MeshStandardMaterial({vertexColors:true,metalness:.17,roughness:.42,
    emissive:0x855c2e,emissiveIntensity:.38,side:T.DoubleSide})
  const mesh=new T.Mesh(geo,brass)
  mesh.name='西门 · 校名题字'
  mesh.castShadow=mesh.receiveShadow=true
  return mesh
}

// Use the existing banyans and root positions. Only expand the high leaves
// over the street, keeping the hedge and low planting at their source scale.
function canopy(m:T.InstancedMesh){
  const a=new T.Matrix4(),p=new T.Vector3(),q=new T.Quaternion(),size=new T.Vector3()
  for(let i=0;i<m.count;i++){
    m.getMatrixAt(i,a)
    a.decompose(p,q,size)
    if(p.y<3.5)continue
    const t=p.dot(across),d=-p.dot(out)
    const reach=T.MathUtils.smoothstep(p.y,4,7.3)
    const shelter=1-T.MathUtils.smoothstep(d,14,34)
    const drape=t>8.4&&d>1
    size.multiply(new T.Vector3(1.18+.19*shelter,drape?1.48:1.23,1.26+.20*shelter))
    p.addScaledVector(across,-Math.sign(t)*reach*shelter*(Math.abs(t)<8?2.21:.57))
    if(drape&&p.y<7.4){
      p.addScaledVector(across,.83)
      p.y=Math.max(1.95,p.y-2.78)
    }else p.y-=drape?1.47:.26*shelter
    if(t>0)p.addScaledVector(across,gateSetback(d)*(1-.49*reach))
    p.y-=gateDrop(d-65.031)
    m.setMatrixAt(i,a.compose(p,q,size))
  }
  m.instanceMatrix.needsUpdate=true
  m.computeBoundingBox()
  m.computeBoundingSphere()
}

export function fitWestGate(root:T.Group){
  let metal:T.Mesh|undefined
  const trees:T.InstancedMesh[]=[]
  root.traverse(o=>{
    if(!(o instanceof T.Mesh))return
    if(o instanceof T.InstancedMesh&&o.userData.sourceIds?.[0]?.startsWith('huashan-westgate.tree.'))trees.push(o)
    if(o.userData.sourceSpans?.[0]?.[2]==='huashan-westgate.p27.0')metal=o
  })
  if(!metal)return
  // Only PR27 has this row of eight contiguous signs. Leave replacements alone.
  const spans=metal.userData.sourceSpans
  if(![0,1,12,13,14,15,16,17].every((id,i)=>spans[i]?.[2]==='huashan-westgate.p27.'+id))return
  const first=spans[8]?.[0]*3,geo=metal.geometry
  const count=geo.index?.count??geo.getAttribute('position').count
  if(!first||first>=count||geo.drawRange.start!==0)return
  // The static triangle partitioner repacks complete, ungrouped
  // geometries. Give the retained metal its own explicit material group.
  geo.addGroup(first,count-first,0)
  geo.setDrawRange(first,count-first)
  root.traverse(o=>{
    if(!(o instanceof T.Mesh)||o instanceof T.InstancedMesh||!o.userData.sourceSpans)return
    const p=o.geometry.getAttribute('position')
    for(let i=0;i<p.count;i++){
      let u=-s*(p.getX(i)+o.position.x)-c*(p.getZ(i)+o.position.z)
      const t=c*(p.getX(i)+o.position.x)-s*(p.getZ(i)+o.position.z)
      // Span 703 bridges the whole fence with a single footing. Its
      // front end would otherwise cut through the speed gates.
      const y=p.getY(i)+o.position.y
      if(Math.abs(u-4.36)<.002&&(Math.abs(t-8.09)<.002||Math.abs(t-8.7)<.002)&&
          (Math.abs(y+2.443)<.002||Math.abs(y+1.543)<.002)){
        p.setX(i,p.getX(i)-s*(gateReturn-u))
        p.setZ(i,p.getZ(i)-c*(gateReturn-u))
        p.setY(i,p.getY(i)+gateCourse(gateReturn))
        u=gateReturn
      }
      const along=innerWell(u,t)*(1-T.MathUtils.smoothstep(y,1.05,3.95))
      if(along){
        p.setX(i,p.getX(i)-s*along)
        p.setZ(i,p.getZ(i)-c*along)
        p.setY(i,p.getY(i)+.065*along)
        u+=along
      }
      if(t>0){
        const shift=gateSetback(u)
        p.setX(i,p.getX(i)+c*shift)
        p.setZ(i,p.getZ(i)-s*shift)
      }
      p.setY(i,p.getY(i)-gateDrop(u-65.031))
    }
    p.needsUpdate=true
    o.geometry.computeBoundingBox()
    o.geometry.computeBoundingSphere()
  })
  root.add(lettering())
  for(const tree of trees)canopy(tree)
}
