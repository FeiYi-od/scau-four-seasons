// SPDX-License-Identifier: MIT
// Authoring only. Bind a transfer plate to what the renderer actually
// sees, including WSP cuts, garden cells and out-of-band tree placements.
import * as T from 'three'
import type {WorldDef} from '../content/schema'
import {hash} from '../content/compiler'
import {digest} from '../authoring/storage'
import {surfaceFor} from '../content/surface'
import {planGrove} from '../view/grounds/grovePlan'
import {spanFaces,spanReserve} from '../view/grounds/terrainSpan'
import {assembleApron} from '../view/aprons'
import {plantingFor} from './sitePlantings'
import {roadParcels} from '../view/roads'
import gate from '../view/gateApron.json'
import huijingPits from '../view/grounds/huijingPits.json'
import pavement from '../view/botany/paving.json'
import {roadCoats} from '../content/landscape'
import inlays from '../view/grounds/inlays.json'
import gradeJoins from '../view/grounds/gradeJoins.json'
import roadWelds from '../view/grounds/roadWelds.json'
import channel from '../view/grounds/channel.json'
import tributary from '../view/grounds/tributary.json'
import poyangTrim from '../view/grounds/poyangTrim.json'
import yuquanTrim from '../view/grounds/yuquanTrim.json'
import zhuming from '../view/grounds/zhuming.json'
import {bridgeCuts} from '../view/grounds/channel'
import {addCrossings} from '../view/crossings'
import hall from '../view/historyHall/index.json'
import adminSeams from '../view/adminHall/seams.json'
import {runhuaEaves} from '../view/runhuaEaves'
import {courses} from '../view/historyHall/profile'
import {activeModels} from '../content/modelRefs'

export function staticModels(d:WorldDef){
  const fixed=new Set(d.entities.filter(e=>e.view?.kind==='model'&&!e.ride&&
    (!e.body||e.body.mode==='fixed')).map(e=>e.view!.asset))
  return activeModels(d).filter(([key])=>fixed.has(key))
}

function frontages(d:WorldDef){
  const out:Buffer[]=[],m=new T.Matrix4(),p=new T.Vector3()
  const base=new T.ShaderMaterial()
  function append(group:T.Object3D,indexed=false){
    group.updateMatrixWorld(true)
    for(const obj of group.children){
      if(!(obj instanceof T.Mesh))continue
      const g=obj.geometry
      const pos=g.getAttribute('position'),ink=g.getAttribute('ink'),n=g.index?.count??pos.count
      if(!!g.index!==indexed||n%3||!ink||ink.count!==pos.count||ink.itemSize!==4)
        throw Error('Unexpected frontage geometry')
      const count=obj instanceof T.InstancedMesh?obj.count:1
      const buf=Buffer.alloc(40*(n/3)*count)
      let offset=0
      for(let instance=0;instance<count;instance++){
        if(obj instanceof T.InstancedMesh){obj.getMatrixAt(instance,m);m.premultiply(obj.matrixWorld)}
        else m.copy(obj.matrixWorld)
        for(let k=0;k<n;k++){
          const v=g.index?.getX(k)??k
          p.fromBufferAttribute(pos,v).applyMatrix4(m)
          buf.writeFloatLE(p.x,offset);buf.writeFloatLE(p.y,offset+4);buf.writeFloatLE(p.z,offset+8)
          offset+=12
          if(k%3===2){
            for(let i=0;i<4;i++)buf[offset++]=ink.array[4*v+i]
          }
        }
      }
      out.push(buf)
      g.dispose()
      if(obj instanceof T.InstancedMesh)obj.dispose()
    }
  }
  const s=surfaceFor(d)!,span=s.layers?.relief?.spec.span
  for(const record of s.layers?.fit?.frontages??[])append(assembleApron(record,base,false))
  if(span){
    const packet=Buffer.alloc(spanReserve(span.page,span)*40)
    let offset=0
    spanFaces(s,span,(a,b,c,colour)=>{
      for(const p of [a,b,c])for(const coord of p)offset=packet.writeFloatLE(coord,offset)
      packet.set(colour,offset)
      offset+=4
    })
    if(offset!==packet.length)throw Error('Invalid span projection')
    out.push(packet)
  }
  // The two bridge decks, their railings and lane stripes are generated
  // directly by the client. WSP contains only their cut approaches.
  if(s.layers?.relief?.entries&&s.roads?.meta.crossings.length&&
      s.roads.meta.crossings.every(r=>bridgeCuts(r.id,d.atlas))){
    const scene=new T.Scene()
    addCrossings(s.roads,scene,d.atlas,base)
    append(scene,true)
  }
  base.dispose()
  return Buffer.concat(out)
}
export function flightInputs(d:WorldDef){
  const s=surfaceFor(d)!,atlas=d.atlas!
  const boxes=d.entities.flatMap(e=>e.id.startsWith('grounds.')&&e.body?.shape==='box'?
    [{id:e.id.slice('grounds.'.length),center:e.p,size:e.body.size}]:[])
  const extra=planGrove(boxes).roots.flat()
  for(const t of plantingFor(atlas)?.trees??[])extra.push(...t.p,t.radius,t.h,t.code)
  const trees=Buffer.from(Float32Array.from(extra).buffer),cells=frontages(d)
  const fixed=new Set(staticModels(d).map(([k])=>k))
  // Sign the resolved roof masks used by capture, including normalized
  // source-face runs recovered after the installed central packet.
  const roof=(site:string,asset:string)=>s.layers?.cuts?.sites.find(c=>c.site===site&&c.asset===asset&&
    fixed.has(c.asset)&&d.models[c.asset]?.sha256===c.sha256)
  const annex=roof('center-info-building','infobldg'),dingying=roof('center-dingying','dingying')
  const college=roof('history-art-college-24','art24')
  const eaves=runhuaEaves(atlas.geometry.sha256,s.layers)
  const signature={
    gate:digest(gate),paving:digest(pavement),roads:digest({roadParcels,roadCoats}),
    ...d.models.huijinggate?.sha256===huijingPits.sha256&&{huijingPits:digest(huijingPits)},
    ...annex&&{infoLouvers:digest(annex.render)},
    ...dingying&&{dingyingRoof:digest(dingying.render)},
    ...college&&{art24Roof:digest(college.render)},
    fronts:hash(cells),plantings:hash(trees),
    ...s.layers?.relief?.entries&&{adminHall:digest(adminSeams)},
    ...eaves&&{runhuaEaves:digest(eaves.directory)},
    ...s.layers?.relief?.entries?.sites.has('relief-steps-205495144')&&{yuquanTrim:digest(yuquanTrim)},
    // These renderer-side vertex edits are outside the contact layer
    // and the base WSP. Sign the actual quantised courses, not a version.
    ...s.west&&s.layers?.relief?.file.sha256===gradeJoins.relief&&{gradeJoins:digest(gradeJoins)},
    ...s.layers?.relief?.entries&&{roadWelds:digest(roadWelds),channel:digest(channel),tributary:digest(tributary),inlays:digest(inlays),
      historyHall:digest({hall,courses:courses()}),poyangTrim:digest(poyangTrim),zhuming:digest(zhuming)},
    stations:digest(d.entities.filter(e=>e.anchor).map(e=>[e.id,e.p[0],e.p[2]]).sort()),
    placements:digest(d.entities.filter(e=>e.view?.asset&&fixed.has(e.view.asset)).map(e=>[e.id,e.p,e.yaw,e.body?.rotation]).sort())
  }
  return {trees,cells,signature,count:s.trees.length/6+extra.length/6}
}
