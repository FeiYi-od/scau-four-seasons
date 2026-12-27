// SPDX-License-Identifier: MIT
// Turn signed GLB face ranges into a subset of the original index, never
// a coplanar overlay. The WSP and that subset run the *same* shader.
import * as T from 'three'
import {streetInk,streets} from '../content/landscape'
import {isolateFaces} from './modelSource'
import {deckFaces,type Book,type Profile} from './surfaceDecks'

const assigned=new WeakSet<T.Mesh>()
const slot=streets.asphalt.deck

// An evicted GLB owns its draw material, never the campus uniforms or
// textures. Keep program variants, sky, wetness, shadows and UVs in sync.
function streetPaint(campus:T.ShaderMaterial,source:T.Material){
  const paint=new T.ShaderMaterial({
    lights:campus.lights,uniforms:campus.uniforms,defines:campus.defines,
    vertexShader:campus.vertexShader,fragmentShader:campus.fragmentShader,
    side:source.side,shadowSide:source.shadowSide,
  })
  paint.name=streets.asphalt.id
  Object.assign(paint.defaultAttributeValues,campus.defaultAttributeValues,{ink:streetInk.map(v=>v/255)})
  return paint
}

function mask(o:T.Mesh,p:Profile,graded:boolean){
  const g=o.geometry,m=o.material,index=g.index
  if(!index||index.count!==p.faces*3||g.getAttribute('position')?.count!==p.vertices||
    !(m instanceof T.MeshStandardMaterial)||m.name!==p.material||m.map||m.transparent||
    g.hasAttribute('ink')||g.groups.length||g.drawRange.start||g.drawRange.count<index.count||
    o instanceof T.InstancedMesh||o instanceof T.SkinnedMesh)return
  const slots=deckFaces(p)
  if(!slots)return
  // A signed regrade can restore a few former slope faces. Accept only
  // complete triangles whose three vertices were marked by that pass.
  const deck=graded&&g.getAttribute('surfaceDeck')
  let count=0
  for(let i=0;i<slots.length;i++){
    const a=index.getX(3*i),b=index.getX(3*i+1),c=index.getX(3*i+2)
    if(a>=p.vertices||b>=p.vertices||c>=p.vertices)return
    const selected=slots[i]===slot||!slots[i]&&deck&&deck.getX(a)===slot&&deck.getX(b)===slot&&deck.getX(c)===slot
    slots[i]=selected&&a!==b&&b!==c&&c!==a?1:0
    count+=slots[i]
  }
  return count?{mask:slots,count}:undefined
}

export function connectStreets(root:T.Object3D,asset:string,digest:string,commons:Book,extra:Book,campus:T.ShaderMaterial){
  const profiles=new Map<string,{p:Profile;graded:boolean}>()
  for(const book of [commons,extra]){
    const entry=book[asset]
    if(!entry||!Object.hasOwn(book,asset)||entry.sha256!==digest)continue
    for(const p of entry.parts)if(p.runs.some(r=>r[2]===slot)){
      if(profiles.has(p.name))return 0
      profiles.set(p.name,{p,graded:book===commons})
    }
  }
  if(!profiles.size)return 0
  const parts=new Map<Profile,{o:T.Mesh;mask:Uint8Array;count:number}>()
  let conflict=false
  root.traverse(o=>{
    if(!(o instanceof T.Mesh)||assigned.has(o))return
    const row=profiles.get(o.userData.name)??profiles.get(o.parent?.userData.name)??profiles.get(o.name)
    if(!row)return
    const selection=mask(o,row.p,row.graded)
    if(!selection)return
    if(parts.has(row.p))conflict=true
    parts.set(row.p,{o,...selection})
  })
  if(conflict||parts.size!==profiles.size)return 0
  const paints=new Map<T.Material,T.ShaderMaterial>()
  let total=0
  for(const {o,mask,count} of parts.values()){
    const source=o.material as T.Material
    if(!paints.has(source))paints.set(source,streetPaint(campus,source))
    const lane=isolateFaces(o,mask,paints.get(source)!)!
    // Keep small triangles at a section joint on the ordinary partition path.
    lane.userData.keepSurface=true
    assigned.add(o)
    assigned.add(lane)
    total+=count
  }
  return total
}
