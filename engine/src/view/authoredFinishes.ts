// SPDX-License-Identifier: MIT
// GLTFLoader copies material.extras into material.userData. A material declares
// one whole primitive. Display names, node extras and measured RGB are not IDs.
import * as T from 'three'
import {finishes,streetInk,streets} from '../content/landscape'

const ids=['path.asphalt','path.stone','path.clay','path.edge','floor.plaza','floor.porcelain','floor.granite'] as const
type Finish=typeof ids[number]
type Reason='unknown-finish'|'signed-deck'|'no-palette'|'material-group'|'not-static'|
  'transparent'|'texture'|'custom-material'|'transform'|'geometry'|'not-top'
export type AuthoredFinishReport={
  applied:number
  faces:number
  byFinish:Partial<Record<Finish,number>>
  skipped:{node:string;material:string;finish:string|null;reason:Reason}[]
}
type Course={id:Finish;kind:number;rgb?:number[]}

const catalogue=new Map<string,Course>()
for(const id of ids){
  if(id==='path.asphalt'){
    if(streets.asphalt.id===id)catalogue.set(id,{id,kind:streetInk[3],rgb:streetInk.slice(0,3)})
    continue
  }
  const entry=finishes.find(row=>row.id===id)
  if(!entry)continue
  if(entry.tone&&entry.kind!=null){
    const rgb=Number.parseInt(entry.tone,16)
    catalogue.set(id,{id,kind:entry.kind,rgb:[rgb>>16,rgb>>8&255,rgb&255]})
  }else if(entry.codes?.length){
    // The first code uses the shared world frame. Other codes are turned
    // landings of specific surveyed buildings, not alternate material IDs.
    catalogue.set(id,{id,kind:entry.codes[0]})
  }
}

function materialIssue(source:T.Material):Reason|undefined{
  if(source.transparent||source.opacity!==1||source.alphaTest||source.alphaHash||source.alphaToCoverage)
    return 'transparent'
  if(Object.values(source).some(v=>v instanceof T.Texture))return 'texture'
  if(!(source instanceof T.MeshStandardMaterial)||source instanceof T.MeshPhysicalMaterial||
    source.vertexColors||source.wireframe||source.metalness||source.emissive.r||source.emissive.g||source.emissive.b||
    !source.depthWrite||!source.depthTest||!source.colorWrite||source.polygonOffset||
    source.blending!==T.NormalBlending||source.side===T.BackSide||
    source.onBeforeCompile!==T.Material.prototype.onBeforeCompile)return 'custom-material'
}

// Inspect only explicitly declared, rigid primitives, once at install time.
// The renderer still supplies modelMatrix and modelViewMatrix every frame.
function placement(mesh:T.Mesh){
  const world=new T.Matrix4(),local=new T.Matrix4()
  for(let o:T.Object3D|null=mesh;o;o=o.parent){
    if(!(o.scale.x>0&&o.scale.y>0&&o.scale.z>0)||!o.matrixWorldAutoUpdate)return
    local.compose(o.position,o.quaternion,o.scale)
    if(!o.matrixAutoUpdate){
      const {matrix}=o
      if(local.elements.some((v,i)=>Math.abs(v-matrix.elements[i])>1e-6))return
      local.copy(matrix)
    }
    world.premultiply(local)
  }
  if(world.elements.every(Number.isFinite)&&world.determinant()>0)return world
}

function geometryIssue(o:T.Mesh):Reason|undefined{
  const g=o.geometry as T.BufferGeometry,p=g.getAttribute('position'),index=g.index
  if(g.hasAttribute('surfaceDeck')||g.hasAttribute('ink')||g.hasAttribute('paneCorner'))return 'signed-deck'
  if(o instanceof T.SkinnedMesh||o instanceof T.InstancedMesh||o instanceof T.BatchedMesh||
     g instanceof T.InstancedBufferGeometry||Object.keys(g.morphAttributes).length)return 'not-static'
  if(!p||p.itemSize!==3||p.count<3||index&&(index.itemSize!==1||index.normalized))return 'geometry'
  const count=index?.count??p.count
  if(!count||count%3||g.groups.length||g.drawRange.start||g.drawRange.count<count)return 'geometry'
  const world=placement(o)
  if(!world)return 'transform'
  const normal=new T.Matrix3().getNormalMatrix(world)
  const point=(v:T.Vector3,i:number)=>v.fromBufferAttribute(p,index?index.getX(i):i)
  const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3()
  for(let i=0;i<count;i+=3){
    point(a,i);point(b,i+1);point(c,i+2)
    b.sub(a).cross(c.sub(a)).applyMatrix3(normal)
    const area=b.length()
    if(!Number.isFinite(area)||!area)return 'geometry'
    // The campus asphalt branch requires smoothstep(.6,.9,normal.y)>.68.
    // Preserve a primitive mixing a floor with a riser or an underside.
    if(b.y<.8*area)return 'not-top'
  }
}

const installed=new WeakSet<T.Material>()

function paint(campus:T.ShaderMaterial,source:T.Material){
  const result=new T.ShaderMaterial({
    vertexShader:campus.vertexShader,fragmentShader:campus.fragmentShader,
    uniforms:campus.uniforms,defines:campus.defines,lights:campus.lights,
    side:source.side,shadowSide:source.shadowSide,visible:source.visible
  })
  Object.assign(result.defaultAttributeValues,campus.defaultAttributeValues)
  result.name=source.name
  result.userData={...source.userData}
  installed.add(result)
  return result
}

function surface(g:T.BufferGeometry,source:T.MeshStandardMaterial,course:Course){
  // Different materials can share one set of accessors in glTF. Use separate
  // ink buffers, never a mutable generic vertex attribute on a reused VAO.
  // Retain position and index identity for sourcePrimitive, modelHit and LOD.
  const out=new T.BufferGeometry()
  out.name=g.name
  out.userData={...g.userData}
  for(const [name,attribute] of Object.entries(g.attributes))out.setAttribute(name,attribute)
  out.setIndex(g.index)
  out.setDrawRange(g.drawRange.start,g.drawRange.count)
  out.boundingBox=g.boundingBox?.clone()??null
  out.boundingSphere=g.boundingSphere?.clone()??null
  // Floor maps provide grain only. Keep their authored base colour, converted
  // from glTF linear RGB to the same sRGB bytes as the measured campus ink.
  const colour=source.color.getHex(T.SRGBColorSpace)
  const [red,green,blue]=course.rgb??[colour>>16,colour>>8&255,colour&255]
  const bytes=new Uint8Array(g.getAttribute('position').count*4)
  for(let i=0;i<bytes.length;i+=4){
    bytes[i]=red;bytes[i+1]=green;bytes[i+2]=blue;bytes[i+3]=course.kind
  }
  out.setAttribute('ink',new T.BufferAttribute(bytes,4,true))
  return out
}

/** Run after signed material passes, before partitioning. The caller resolves
 * signed against the installed model digest. No label means no changes. */
export function connectAuthoredFinishes(root:T.Object3D,campus:T.ShaderMaterial,signed=false):AuthoredFinishReport{
  const report:AuthoredFinishReport={applied:0,faces:0,byFinish:{},skipped:[]}
  const paints=new Map<T.Material,T.ShaderMaterial>()
  root.traverse(o=>{
    if(!(o instanceof T.Mesh||o instanceof T.Line||o instanceof T.Points))return
    const materials=o.material
    if(!Array.isArray(materials)&&!Object.hasOwn(materials.userData,'wushanFinish'))return
    for(const source of Array.isArray(materials)?materials:[materials]){
      if(!Object.hasOwn(source.userData,'wushanFinish')||installed.has(source))continue
      const tag:unknown=source.userData.wushanFinish
      const finish=typeof tag==='string'?tag:null
      const course=finish===null?undefined:catalogue.get(finish)
      function skip(reason:Reason){
        report.skipped.push({node:o.name,material:source.name,finish,reason})
      }
      if(!course){skip('unknown-finish');continue}
      if(signed){skip('signed-deck');continue}
      if(!(o instanceof T.Mesh)){skip('not-static');continue}
      if(Array.isArray(materials)){skip('material-group');continue}
      if(!course.rgb&&(!campus.defines.SITE_FINISH||!campus.uniforms.siteFinish?.value||
         !campus.uniforms.siteAxis?.value?.length)){skip('no-palette');continue}
      const issue=materialIssue(source)??geometryIssue(o)
      if(issue){skip(issue);continue}
      if(!paints.has(source))paints.set(source,paint(campus,source))
      o.geometry=surface(o.geometry,source as T.MeshStandardMaterial,course)
      o.material=paints.get(source)!
      o.userData.keepSurface=true
      const n=(o.geometry.index?.count??o.geometry.getAttribute('position').count)/3
      report.applied++
      report.faces+=n
      report.byFinish[course.id]=(report.byFinish[course.id]??0)+n
    }
  })
  return report
}
