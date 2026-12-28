// SPDX-License-Identifier: MIT
// Offline probes use the same support, basin and finish channels as the game.
import {Box3,Quaternion,Ray,Vector3} from 'three'
import type {Entity,Vec,WorldDef} from '../content/schema'
import type {SurfaceData} from '../content/surface'
import type {Basin,WaterField} from '../content/water'
import type {XZ} from '../content/roads'
import {clamp,euler,yawQ} from '../kernel/math'

export const round=(n:number)=>Math.round(n*10000)/10000
export const horizontal=([x,,z]:Vec):XZ=>[x,z]

/** Fixed boxes replace some cut-out tiles, e.g. the entire stadium plaza.
 * Use the actual oriented box, never infer walkability from its top. */
function boxTop(e:Entity,x:number,z:number){
  const b=e.body
  if(b?.mode!=='fixed'||b.shape!=='box')return
  const dx=x-e.p[0],dz=z-e.p[2],reach=Math.hypot(...b.size)/2
  if(dx*dx+dz*dz>reach*reach)return
  const q=new Quaternion(...(b.rotation?euler(b.rotation):yawQ(e.yaw??0))).invert()
  const half=new Vector3(...b.size).multiplyScalar(.5)
  const ray=new Ray(new Vector3(dx,reach+1,dz).applyQuaternion(q),new Vector3(0,-1,0).applyQuaternion(q))
  const p=ray.intersectBox(new Box3(half.clone().negate(),half),new Vector3())
  if(p)return p.applyQuaternion(q.invert()).y+e.p[1]
}

// Authoring-only lookup. Aliases of the same contact page may represent
// different bays, so resolve the supporting triangle at the actual point.
export function arcadeAt(s:SurfaceData,id:string,[x,y,z]:Vec){
  const origin=s.layers?.source(id)
  if(!origin?.arcade)return
  const row=s.pages.get(s.cell(x,z))?.find(r=>r.key===id)
  if(!row?.support)return
  const p=s.triangles(row),point=(i:number)=>new Vector3().fromArray(p,i)
  const ray=new Ray(new Vector3(x,y+.05,z),new Vector3(0,-1,0))
  for(let k=0;k<p.length;k+=9){
    const hit=ray.intersectTriangle(point(k),point(k+3),point(k+6),false,new Vector3())
    if(!hit||Math.abs(hit.y-y)>.005)continue
    const face=k/9,[bay,page,chunk,fragment,sourceFace]=origin.arcade.faces[face]
    return {host:origin.arcade.host,bay,face,page,chunk,fragment,sourceFace,sha256:origin.sha256,
      path:origin.path,contact:origin.contact,geometry:origin.geometry}
  }
}

export function groundProbe(d:WorldDef,s:SurfaceData,water:WaterField,[x,z]:XZ,y?:number){
  const h=s.shape,r=s.roads,bounds=s.inBounds(x,z)
  const i=Math.floor((x-h.x)/h.step),j=Math.floor((z-h.z)/h.step),cell=i+j*(s.cols-1)
  const omitted=bounds&&s.omitted(cell)
  const groundY=bounds?s.height(x,z,water.floor):undefined
  const slot=bounds?r?.cell(x,z):undefined,flags=r?.at(x,z)??0
  const deck=bounds?r?.survey?.(x,z):undefined,upper=bounds?deck?.y??r?.upper(x,z):undefined
  const sample=bounds?water.at(x,z):undefined
  const edge=bounds?s.roadEdge(x,z):undefined
  const origin=edge&&s.layers?.source(edge.id)
  const pavement=edge&&origin?.edge?{support:edge.id,face:edge.face,source:origin.edge.faces[edge.face],
    sha256:origin.sha256,path:origin.path,geometry:origin.geometry,contact:origin.contact}:undefined
  function level(id:string,top:number,e?:Entity){
    const finish=e?.body?.surface??s.finishes?.at(id,x,z)
    const arcade=id.startsWith('surface.roadbed-arcade.')&&arcadeAt(s,id,[x,top,z])
    return {id,p:[x,round(top),z] as Vec,dy:y===undefined?undefined:round(top-y),
      material:finish??'solid',materialSource:e?.body?.surface?'body':finish?'finishes':'default',
      shape:e?'fixed-box':'streamed-mesh',source:e?d.index[id]:{channel:'contact',page:id,...(id===edge?.id?{pavement}:{}),...(arcade?{arcade}:{})}}
  }
  const layers=s.levels(x,z).map(a=>level(a.id,a.id.startsWith('surface.ground.')?groundY!:a.y))
  for(const e of d.entities){
    const top=boxTop(e,x,z)
    if(top!==undefined)layers.push(level(e.id,top,e))
  }
  layers.sort((a,b)=>a.p[1]-b.p[1]||a.id.localeCompare(b.id))
  const nearest=y===undefined?undefined:layers.slice().sort((a,b)=>Math.abs(a.dy!)-Math.abs(b.dy!))[0]
  return {xz:[x,z] as XZ,bounds,layers,nearest,
    terrain:groundY===undefined?undefined:{cell,omitted,rawY:round(s.height(x,z)),bedY:round(groundY),wet:s.isWet(x,z)},
    navigation:r&&slot!==undefined&&slot>=0?{cell:slot,cost:flags&63,walkCost:r.walk?.cells.get(slot)??(flags&63),
      pedestrian:!!(flags&128)||!!r.walk?.cells.has(slot),nearEdge:!!(flags&64),
      bridge:deck&&deck.isBridge!==false?deck.way:r.bridge(x,z),upper,y:round(upper??s.roadHeight(x,z)),pavement}:undefined,
    water:sample?{id:sample.body.id,level:round(sample.level),depth:sample.body.depth,carve:sample.body.carve}:undefined,
    reason:!bounds?'outside-survey':!layers.length?'no-support-at-xz':undefined}
}

/** A contact ID on its own identifies a page. Supply a representative
 * point on a real triangle, never the midpoint of an omitted tile. */
export function pageSample(s:SurfaceData,id:string):XZ|undefined{
  const m=/^surface\.(ground|land|deck|floor|footing|roadbed-edge|roadbed-arcade)\.(-?\d+)\.(-?\d+)$/.exec(id)
  if(!m)return
  const h=s.shape,x=Number(m[2])*h.tile,z=Number(m[3])*h.tile
  if(m[1]==='ground'){
    if(!s.inBounds(x,z))return
    for(let j=0;j<h.tile;j+=h.step)for(let i=0;i<h.tile;i+=h.step){
      const k=((z+j-h.z)*(s.cols-1)+x+i-h.x)/h.step
      if(!s.omitted(k))return [x+i+h.step/2,z+j+h.step/2]
    }
  }else{
    for(const pages of s.pages.values()){
      const page=pages.find(p=>p.key===id)
      if(!page)continue
      const a=s.triangles(page)
      for(let k=0;k<a.length;k+=9){
        const p:XZ=[(a[k]+a[k+3]+a[k+6])/3,(a[k+2]+a[k+5]+a[k+8])/3]
        if(page.kind!=='roadbed-edge'||s.roadEdge(...p)?.id===id&&s.levels(...p).some(q=>q.id===id))return p
      }
      return
    }
  }
}

export type Segment={a:XZ;b:XZ;index:number}
export function project(edges:Segment[],near?:XZ){
  let best: {xz:XZ;distance:number;segment:number;fraction:number}|undefined
  for(const {a,b,index} of edges){
    const dx=b[0]-a[0],dz=b[1]-a[1],l2=dx*dx+dz*dz
    const f=near&&l2?clamp(((near[0]-a[0])*dx+(near[1]-a[1])*dz)/l2):0
    const xz:XZ=[a[0]+dx*f,a[1]+dz*f],distance=near?Math.hypot(xz[0]-near[0],xz[1]-near[1]):0
    if(!best||distance<best.distance)best={xz,distance,segment:index,fraction:f}
    if(!near)break
  }
  return best
}

/** Remove shared triangle edges. The lake is an authored mesh, including
 * islands. A navigation mask or its bounding box is not the shoreline. */
const boundaries=new WeakMap<Basin,Segment[]>()
export function shore(b:Basin){
  const known=boundaries.get(b)
  if(known)return known
  const unique=new Map<string,Segment|null>()
  b.faces.forEach((face,n)=>{
    for(let i=0;i<3;i++){
      const a=horizontal(face[i]),c=horizontal(face[(i+1)%3])
      const key=[a.join(','),c.join(',')].sort().join('/')
      unique.set(key,unique.has(key)?null:{a,b:c,index:n*3+i})
    }
  })
  const edges=Array.from(unique.values()).filter(q=>q!==null)
  boundaries.set(b,edges)
  return edges
}
