// SPDX-License-Identifier: MIT
import {Triangle,Vector3} from 'three'
import type {Vec,WorldDef} from '../content/schema'
import type {Atlas} from '../content/surface'
import {groundBackdrop} from '../view/groundBackdrop'
import {approachPanels} from './mapStairPaving'
import {surveyPanels} from './mapSurveyPanels'
import {pickedRim,rimHost,rimMargins,rimPanels,type RimFace} from './mapGroundRims'
import {gateJointParcels,roadParcels} from '../view/roads'
import {hash} from '../content/compiler'
import type {GeometryPlacements,Placement} from './mapGeometryPlacement'
import type {BuildingPart} from '../content/elevation'
import type {GeometryQuery,GeometryTile} from './mapGeometry'
import type {Block,SpatialPages} from './mapGeometryPages'

const aperture=1.2
const directions=Array.from({length:8},(_,i)=>[Math.cos(i*Math.PI/4),Math.sin(i*Math.PI/4)])
const rounded=(n:number)=>Math.round(n*10000)/10000
type Face={block:Block;index:number;owner?:string;t:Triangle;normal:Vector3;component?:BuildingPart;raw?:Triangle;placement?:Placement;finish?:number;child?:number;rim?:RimFace['source']}
type Subdivision={position:Int16Array;added:number;placement?:Placement;owner?:string}
// Only signed panels without repaints, removals, source ties or existing
// drape splits are directly addressable as stand-alone subdivisions.
const verges=roadParcels.filter(r=>gateJointParcels.includes(r)||['eastapproach','huijing-square','huijing-parking'].includes(r.id))
const gateSHA=hash(JSON.stringify(gateJointParcels)+'\n')
type Panels=Map<number,Subdivision>
const projections=new WeakMap<Atlas,Map<string,Map<number,Panels>>>()
function subdivisions(store:SpatialPages,block:Block,placements?:GeometryPlacements):Panels|undefined{
  const atlas=store.atlas
  const {ref:{page},chunk,part,position,ink}=block
  const backdrop=groundBackdrop(page,chunk,part,position,ink)
  if(backdrop)return new Map([[0,backdrop]])
  let pages=projections.get(atlas)
  if(!pages){
    const active=new Map(atlas.layers?.map(r=>[r.path,r.sha256]))
    pages=new Map()
    for(const r of verges){
      if(atlas.geometry.sha256!==r.geometry||Object.entries(r.layers).some(([k,h])=>!h||h!==active.get(k)))continue
      for(const c of r.chunks){
        const chunks=pages.get(c.page)??new Map<number,Panels>()
        const panels:Panels=new Map()
        const joint=gateJointParcels.includes(r)
        for(const row of c.panels??[]){
          const position=Int16Array.from(row.slice(14))
          let added=position.length/9-1
          if(joint){
            // The final collapsed slot of a paired child is not geometry.
            const j=9*added
            if(added>0&&position.subarray(j+3).every((v,k)=>v===position[j+k%3]))added--
            panels.set(row[0],{position,added,owner:'campus.plot.205502450',placement:{
              site:r.id,asset:'src/view/grounds/huijingJoints.json',sha256:gateSHA,status:'fitted',
              recipe:'scripts/inspection/sitefit/huijing_joints.py'
            }})
          }else panels.set(row[0],{position,added})
        }
        chunks.set(c.chunk,panels)
        pages.set(c.page,chunks)
      }
    }
    projections.set(atlas,pages)
  }
  const parcel=pages.get(page)?.get(chunk)
  const approach=approachPanels(placements?.surface.layers?.relief,page,chunk)
  const survey=surveyPanels(store,placements?.surface,block)
  if(survey){
    if(!parcel&&!approach)return survey
    const result=new Map([...parcel??[],...approach??[]])
    for(const [i,panel]of survey){
      if(result.has(i))throw Error('geometry-survey-conflict')
      result.set(i,panel)
    }
    return result
  }
  if(!approach||!parcel)return approach??parcel
  const joined=new Map(parcel)
  for(const [i,panel]of approach)joined.set(i,panel)
  return joined
}
function face(block:Block,index:number,placements?:GeometryPlacements,split?:Subdivision,child=0,rim?:RimFace):Face{
  const {part:[count,x,y,z,step],position:p}=block
  if(index>=count)throw Error('geometry-face-out-of-range')
  function corner(i:number){
    const k=index*9+3*i
    return new Vector3(x+p[k]*step,y+p[k+1]*step,z+p[k+2]*step)
  }
  const t=new Triangle(corner(0),corner(1),corner(2))
  const elevation=placements?.surface.layers?.elevation
  const ordinal=block.fragment+index,component=elevation?.component(block.ref.page,ordinal)
  const edit=placements?.edit(block,index)
  const owner=split?.owner??placements?.surface.layers?.relief?.entries?.owner(block.ref.page,block.chunk,index)
  let raw:Triangle|undefined
  if(split||rim){
    raw=t.clone()
    const v=rim?.position??split!.position
    for(const [j,point] of [t.a,t.b,t.c].entries()){
      const k=(rim?.offset??child*9)+j*3
      point.set(x+step*v[k],y+step*v[k+1],z+step*v[k+2])
    }
  }else if(edit?.position){
    raw=t.clone()
    const k=index*9
    for(const [i,point]of [t.a,t.b,t.c].entries()){
      const j=k+i*3
      point.set(x+step*edit.position[j],y+step*edit.position[j+1],z+step*edit.position[j+2])
    }
  }else if(elevation&&component&&!edit){
    // Use the same per-corner heights and rigid component placement as
    // the viewer. Never mutate the decoded block shared with raw queries.
    raw=t.clone()
    const local=p.slice(index*9,index*9+9)
    elevation.adjust(block.ref.page,ordinal,local)
    for(const [j,point] of [t.a,t.b,t.c].entries()){
      const k=j*3
      point.set(x+step*local[k],y+step*local[k+1],z+step*local[k+2])
    }
  }
  return {block,index,owner,t,normal:t.getNormal(new Vector3()),component,raw,placement:split?.placement??edit?.placement,
    finish:edit?.finish,child:split||rim?child:undefined,rim:rim?.source}
}
const vertices=(t:Triangle)=>[t.a,t.b,t.c].map(v=>v.toArray())
function selectedFace(pages:SpatialPages,t:GeometryTile,placements?:GeometryPlacements){
  const block=pages.blocks(pages.locate(t))[t.chunk]
  if(!block)throw Error('geometry-chunk-out-of-range')
  if(t.fragment!==undefined&&t.fragment!==block.fragment)throw Error('geometry-fragment-mismatch')
  const c=t.sourceCorners
  if(c&&(Math.floor(c[0]/3)!==t.sourceFace||c.some(n=>n>=block.part[0]*3)))throw Error('geometry-corner-mismatch')
  const split=subdivisions(pages,block,placements)?.get(t.sourceFace)
  const rims=rimPanels(placements?.surface.layers?.relief,block)?.get(t.sourceFace)
  // Existing child numbers (including zero for the original panel) stay
  // stable. An explicit parent-only query must still return that WSP face.
  if(rims){
    const first=(split?.added??0)+1
    const index=t.child!==undefined?t.child-first:t.triangle&&!c?pickedRim(block,rims,t.triangle):-1
    if(index>=0&&rims[index])return face(block,t.sourceFace,placements,split,first+index,rims[index])
  }
  if(t.child!==undefined){
    if(!split||t.child>split.added)throw Error('geometry-child-out-of-range')
    return face(block,t.sourceFace,placements,split,t.child)
  }
  if(split&&t.triangle){
    let closest:Face|undefined,best=Infinity
    for(let i=0;i<=split.added;i++){
      const f=face(block,t.sourceFace,placements,split,i)
      const d=[f.t.a,f.t.b,f.t.c].reduce((n,v,j)=>n+v.distanceToSquared(new Vector3(...t.triangle![j])),0)
      if(d<best){best=d;closest=f}
    }
    if(closest)return closest
  }
  const parent=face(block,t.sourceFace,placements,split?.added===0?split:undefined)
  // A post shares the permanent address of its rail. Recover a child
  // only from the signed local frame, never from an arbitrary hit mesh.
  if(t.triangle&&parent.owner&&parent.raw){
    const plan=placements?.surface.layers?.relief?.entries?.at(t.page,t.chunk)
    const [,x,y,z,q]=block.part
    if(plan?.parents)for(let i=0;i<plan.extension.length;i++){
      if(plan.parents[i>>1]!==t.sourceFace)continue
      const v=plan.extension[i]
      const [a,b,c]=[0,3,6].map(k=>new Vector3(x+v[k]*q,y+v[k+1]*q,z+v[k+2]*q))
      if([a,b,c].every((pt,k)=>pt.distanceTo(new Vector3(...t.triangle![k]))<.0002)){
        parent.t.set(a,b,c)
        parent.t.getNormal(parent.normal)
        break
      }
    }
  }
  return parent
}

function summary(def:WorldDef,{block,index,normal,t,component,placement,finish,child,owner,rim}:Face){
  const atlas=def.atlas!
  const {ref:{page,level,x,z},chunk,fragment,part,ink}=block
  const tile={page,level,x,z,chunk,fragment,sourceFace:index,child,revision:atlas.source}
  const group=part[5]
  const material=group<2?{group,paint:finish??ink[12*index+3],rgb:Array.from(ink.subarray(12*index,12*index+3))}:
    {group,texture:atlas.textures[group-2].path,uv:[0,4,8].map(i=>[ink[index*12+i],ink[index*12+i+1]])}
  const hosts=(atlas.fragments?.[page]??[]).filter(([k,start,n])=>k===chunk&&index>=start&&index<start+n).map(row=>row[3])
  if(component)hosts.push(component.host)
  if(owner)hosts.push(owner)
  const stock=atlas.stock,tag=stock?.pages.indexOf(page)??-1
  if(stock&&tag>=0)for(const unit of stock.units){
    const spans=unit[8]
    for(let i=0;i<spans.length;i+=4)if(spans[i]===tag&&spans[i+1]===chunk&&
        index>=spans[i+2]&&index<spans[i+2]+spans[i+3])hosts.push(unit[0])
  }
  if(!hosts.length&&placement){
    const entity=rimHost(def,block,index,placement)
    if(entity)hosts.push(entity)
  }
  const inclination=rounded(Math.acos(Math.min(1,Math.abs(normal.y)))*180/Math.PI)
  return {tile,hosts:[...new Set(hosts)],component,placement,rim,material,normal:normal.toArray().map(rounded),inclination,area:rounded(t.getArea())}
}

function inspect(def:WorldDef,pages:SpatialPages,f:Face,requested?:GeometryTile,placements?:GeometryPlacements){
  const {ref,part}=f.block
  const ranges=pages.ranges(ref),rawTriangle=f.raw??f.t,triangle=vertices(rawTriangle)
  const corners=requested?.sourceCorners
  const sourceFaces=corners?[...new Set(corners.map(i=>Math.floor(i/3)))]:[f.index]
  const sourceCorners=corners?.map(i=>vertices(face(f.block,Math.floor(i/3)).t)[i%3])
  const structuralCorners=corners?.map(i=>vertices(face(f.block,Math.floor(i/3),placements).t)[i%3])
  const requestedTriangle=requested?.triangle
  // Simplified triangles can use vertices of three distinct faces. A
  // subdivision can place new vertices inside its original triangle.
  function distances(t:Triangle,points?:number[][]){
    return requestedTriangle?.map((p,i)=>{
      const v=new Vector3(...p)
      const source=points?new Vector3().fromArray(points[i]):t.closestPointToPoint(v,new Vector3())
      return rounded(source.distanceTo(v))
    })
  }
  const rendered=requestedTriangle&&{triangle:requestedTriangle,
    distanceToSource:distances(rawTriangle,sourceCorners),distanceToStructure:distances(f.t,structuralCorners)}
  const structural=f.raw&&{triangle:vertices(f.t),corners:structuralCorners}
  const {tile,...rest}=summary(def,f)
  const rims=rimPanels(placements?.surface.layers?.relief,f.block)?.get(f.index)
  const rimChildren=rims&&{first:(subdivisions(pages,f.block,placements)?.get(f.index)?.added??0)+1,count:rims.length}
  return {...rest,tile:corners?{...tile,sourceCorners:corners}:tile,triangle,quantization:part[4],
    ranges,sourceFaces,sourceCorners,rendered,structural,rimChildren}
}

// Project to XZ and clip a spoke against each triangle edge (the sign of
// projected area is the negative of normal.y). A ray cut at a void must
// stay cut, even if another triangle at the same height spans its end.
function clip(f:Face,x:number,z:number,dx:number,dz:number){
  const {a,b,c}=f.t,sign=-Math.sign(f.normal.y)
  let start=0,end=aperture
  for(const [u,v] of [[a,b],[b,c],[c,a]]){
    const ex=v.x-u.x,ez=v.z-u.z
    const at=sign*(ex*(z-u.z)-ez*(x-u.x))
    const slope=sign*(ex*dz-ez*dx)
    if(Math.abs(slope)<1e-10){if(at< -1e-9)return}
    else if(slope>0)start=Math.max(start,-at/slope)
    else end=Math.min(end,-at/slope)
    if(start>end+1e-8)return
  }
  return {start,end}
}
function planeY(f:Face,x:number,z:number){
  const {normal:n,t:{a}}=f
  return a.y-((x-a.x)*n.x+(z-a.z)*n.z)/n.y
}
function coverage(f:Face,x:number,z:number,faces:Face[]){
  const y=planeY(f,x,z)
  const plane=faces.filter(q=>Math.abs(f.normal.dot(q.normal))>.9995&&Math.abs(planeY(q,x,z)-y)<.025)
  return directions.map(([dx,dz])=>{
    const spans=[]
    for(const q of plane){
      const s=clip(q,x,z,dx,dz)
      if(s)spans.push(s)
    }
    let reach=0
    for(const s of spans.sort((a,b)=>a.start-b.start)){
      if(s.start>reach+.005)break
      reach=Math.max(reach,s.end)
    }
    return rounded(reach)
  })
}

// With no target Y, use distance in plan. Sampling an arbitrary height
// half-way up a tall triangular wall can miss its upper or lower corner.
function closestXZ(t:Triangle,x:number,z:number){
  let best=Infinity
  const out=new Vector3()
  for(const [a,b] of [[t.a,t.b],[t.b,t.c],[t.c,t.a]]){
    const dx=b.x-a.x,dz=b.z-a.z
    const k=Math.min(1,Math.max(0,((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz||1)))
    const d=Math.hypot(a.x+k*dx-x,a.z+k*dz-z)
    if(d<best){best=d;out.lerpVectors(a,b,k)}
  }
  return {distance:best,closest:out.toArray()}
}

function inside(ring:number[][],x:number,z:number){
  let inRing=false
  for(let i=0,j=ring.length-1;i<ring.length;j=i++){
    const [ax,az]=ring[i],[bx,bz]=ring[j]
    if((az>z)!==(bz>z)&&x<ax+(bx-ax)*(z-az)/(bz-az))inRing=!inRing
  }
  return inRing
}
function footprints(def:WorldDef,x:number,z:number){
  const hits=[]
  for(const {id,name,plot} of def.entities){
    if(plot?.shape.some(([outer,...holes])=>inside(outer,x,z)&&!holes.some(r=>inside(r,x,z))))
      hits.push({id,name,key:plot.key,base:plot.base,entries:plot.entries.slice(),site:plot.site})
  }
  return hits
}

export function geometrySection(def:WorldDef,pages:SpatialPages,placements:GeometryPlacements,q:GeometryQuery){
  const tile='hit' in q?q.hit.tile:'face' in q?q.face:undefined
  const surface=placements.surface
  const contact='contact' in q?placements.contact(q.contact):undefined
  const centre=contact&&(contact.activeTriangle??contact.triangle).reduce((c,v)=>c.add(new Vector3(...v)),new Vector3()).divideScalar(3).toArray()
  const explicit=tile&&selectedFace(pages,tile,placements)
  const point='hit' in q?q.hit.point:'point' in q?q.point:centre??explicit?.t.getMidpoint(new Vector3()).toArray()
  const [x,z]='xz' in q?q.xz:[point![0],point![2]]
  const atlas=pages.atlas,limit=q.limit??10
  const elevation=placements.surface.layers?.elevation
  const refs=pages.near(x,z,aperture+.05+(elevation?.maximumMargin??0),rimMargins(surface.layers?.relief))
  const p=point&&new Vector3(...point)
  const near:Face[]=[],layers:{y:number;f:Face}[]=[],walls:{f:Face;distance:number;closest:Vec}[]=[]
  const tmp=new Vector3()
  let nearest:Face|undefined,best=aperture
  const nearby=new Map<string,{site:string;asset:string;sha256:string;retired:number;lowered:number;fitted:number}>()
  for(const ref of refs)for(const block of pages.blocks(ref)){
    const {part:[count,bx,,bz,step]}=block
    const panels=subdivisions(pages,block,placements),source=placements.fitted(block)??block.position
    const groups=rimPanels(surface.layers?.relief,block)
    const radius=aperture+(elevation?.margin(ref.page)??0)
    const left=(x-radius-bx)/step,right=(x+radius-bx)/step
    const top=(z-radius-bz)/step,bottom=(z+radius-bz)/step
    for(let i=0;i<count;i++){
      const split=panels?.get(i),base=(split?.added??0)+1,rims=groups?.get(i)
      // A signed replacement leaves its source available for direct
      // inspection, but cannot provide a second surface in a section.
      const first=rims?.[0]?.replacement?base:0
      for(let child=first;child<base+(rims?.length??0);child++){
        const rim=child>=base?rims![child-base]:undefined
        const v=rim?.position??split?.position??source,k=rim?.offset??(split?child:i)*9
        if(Math.min(v[k],v[k+3],v[k+6])>right||Math.max(v[k],v[k+3],v[k+6])<left||
           Math.min(v[k+2],v[k+5],v[k+8])>bottom||Math.max(v[k+2],v[k+5],v[k+8])<top)continue
        const f=face(block,i,placements,split,child,rim)
        if(f.placement&&!rim){
          const {status,...host}=f.placement
          const record=nearby.get(host.site)??{...host,retired:0,lowered:0,fitted:0}
          record[status]++
          nearby.set(host.site,record)
        }
        if(f.placement?.status==='retired')continue
        if(!f.normal.lengthSq())continue
        if(p){
          const d=f.t.closestPointToPoint(p,tmp).distanceTo(p)
          if(d<best){nearest=f;best=d}
        }
        if(Math.abs(f.normal.y)<.25){
          if(p){
            const d=tmp.distanceTo(p)
            if(d<=aperture)walls.push({f,distance:d,closest:tmp.toArray()})
          }else{
            const at=closestXZ(f.t,x,z)
            if(at.distance<=aperture)walls.push({f,...at})
          }
        }else{
          near.push(f)
          if(clip(f,x,z,0,0))layers.push({y:planeY(f,x,z),f})
        }
      }
    }
  }
  const plots=footprints(def,x,z)
  const levels=surface.levels(x,z).map(l=>({...l,finish:surface.finishes?.at(l.id,x,z),source:surface.layers?.source(l.id)}))
  layers.sort((a,b)=>b.y-a.y||b.f.t.getArea()-a.f.t.getArea())
  const highest=layers[0]
  const selected=explicit??(point?nearest:highest?.f)
  if(point)layers.sort((a,b)=>Math.abs(a.y-point[1])-Math.abs(b.y-point[1]))
  walls.sort((a,b)=>a.distance-b.distance)
  if(explicit&&!refs.includes(explicit.block.ref))refs.push(explicit.block.ref)
  const stats={pages:refs.length,triangles:refs.reduce((n,r)=>n+r.bounds[3],0),
    compressedBytes:refs.reduce((n,r)=>n+r.bytes,0),layers:layers.length,walls:walls.length}
  return {point:point??(highest?[x,highest.y,z]:null),xz:[x,z],plots,levels,stats,contact,placements:[...nearby.values()],
    selected:selected&&inspect(def,pages,selected,tile,placements),
    layers:layers.slice(0,limit).map(({y,f})=>{
      const reach=coverage(f,x,z,near)
      const closest=levels.reduce<typeof levels[number]|undefined>((best,l)=>
        !best||Math.abs(l.y-y)<Math.abs(best.y-y)?l:best,undefined)
      const cover=surface.cover?.cast([x,y+.1,z],[x,y-.1,z],true)
      const upper=highest.y-y<=.005
      const broad=Math.min(...reach)>=1.19&&Math.abs(f.normal.y)>=.8
      const roofCandidate=!f.rim&&upper&&broad&&f.normal.y>=.8&&f.block.ref.level===0&&plots.some(site=>y>site.base+2)
      return {...summary(def,f),y,rawY:f.raw&&!f.rim?planeY(face(f.block,f.index),x,z):undefined,upper,reach,broad,roofCandidate,
        cover:cover?.id,nearestLevel:closest&&{...closest,delta:rounded(y-closest.y)}}
    }),
    walls:walls.slice(0,limit).map(({f,distance,closest})=>{
      const min=Math.min(f.t.a.y,f.t.b.y,f.t.c.y),max=Math.max(f.t.a.y,f.t.b.y,f.t.c.y)
      const height=max-min
      const shape=height>=2?'tall-panel':height>=.075&&height<=.32?'riser-size':'vertical'
      return {...summary(def,f),distance:rounded(distance),closest,range:[min,max],shape}
    })}
}
