// SPDX-License-Identifier: GPL-3.0-only
// Pack *only* the fine faces the landscape would still draw past detail
// range. Keep the original WSP files and signed page keys untouched.
import type {WorldDef} from '../../src/content/schema'
import {surfaceFor,type Atlas} from '../../src/content/surface'
import {groundProjection,originalFace} from '../../src/adapters/mapGroundProjection'
import {SpatialPages} from '../../src/adapters/mapGeometryPages'
import {plantingFor} from '../../src/adapters/sitePlantings'
import {spraysFor} from '../../src/adapters/siteSprays'
import {groundCourses,laneBatch} from '../../src/view/grounds/lanes'
import {hasReturns,returnIndex} from '../../src/view/grounds/returnCourses'
import {GateFit} from '../../src/view/gateFit'
import type {CourseDirectory} from '../../src/view/grounds/roadCourses'
import original from '../../src/view/grounds/roadCourses.json'

type Cell={host:number;count:number;donors:Set<number>;blocks:Buffer[]}
type Offer=(data:Buffer)=>string
type Address=ReturnType<SpatialPages['blocks']>[number]
const coord=(x:number,z:number)=>x+z*65536

function support(atlas:Atlas){
  const ids=new Map<number,number>()
  for(const [i,p] of atlas.pages.entries())if(!p[0])ids.set(coord(p[1],p[2]),i)
  return (a:number,b:number,c:number,d:number,x:number,z:number)=>{
    const u=Math.floor(x/128),v=Math.floor(z/128)
    // A return on a 128 m border can lie exactly on the next cell,
    // overhanging that cell's real surface. Use its original neighbour.
    for(const dx of [0,-1,1])for(const dz of [0,-1,1]){
      const i=ids.get(coord(u+dx,v+dz))
      if(i==null)continue
      const h=atlas.pages[i]
      if(a>=h[4]&&b>=h[6]&&c<=h[7]&&d<=h[9])return i
    }
    throw Error('No L0 host for return '+x+','+z)
  }
}

function block(source:number,b:Address,p:Int16Array,ink:Uint8Array,parents:Uint32Array|undefined,
               faces:number[],palette:number[]){
  const [size,x,y,z]=b.part
  const lookup=new Map<string,number>(),points:number[]=[],indices:number[]=[]
  for(const f of faces){
    const parent=originalFace(f,size,parents)
    if(parent==null||parent>=size||f>65535)throw Error('Unresolved course parent')
    indices.push(f,parent)
    for(let i=f*3;i<f*3+3;i++){
      const j=i*4,k=i*3
      const rgba=(ink[j]*256+ink[j+1])*65536+(ink[j+2]*256+ink[j+3])
      let pigment=palette.indexOf(rgba)
      if(pigment<0){pigment=palette.length;palette.push(rgba)}
      const tag=p[k]+','+p[k+1]+','+p[k+2]+','+pigment
      let at=lookup.get(tag)
      if(at==null){
        at=lookup.size
        lookup.set(tag,at)
        points.push(p[k],p[k+1],p[k+2],pigment)
      }
      indices.push(at)
    }
  }
  const header=[source,b.chunk,b.fragment&65535,b.fragment>>>16,size,x,y,z,lookup.size,faces.length]
  if(!header.every((v,i)=>Number.isInteger(v)&&(i>=5&&i<=7?v>=-32768&&v<=32767:v>=0&&v<=65535)))
    throw Error('Invalid native course frame')
  const bytes=Buffer.allocUnsafe((header.length+points.length+indices.length)*2)
  let offset=0
  for(const row of [header,points,indices])for(const word of row)offset=bytes.writeUInt16LE(word&65535,offset)
  return bytes
}

export function roadCells(def:WorldDef,emit:Offer):CourseDirectory|undefined{
  const atlas=def.atlas,s=surfaceFor(def),relief=s?.layers?.relief
  if(!atlas||atlas.geometry.sha256!==original.geometry||!s||!relief)return
  if(relief.file.sha256!==original.relief)throw Error('Rebuild the fitted road courses with scripts/inspection/sitefit/bake_courses.py')
  const pages=new SpatialPages(atlas,'.'),host=support(atlas)
  const kept=groundCourses(relief.spec.entries,relief),edges=relief.groundEdges
  const grove=plantingFor(atlas),sprays=grove&&spraysFor(atlas)
  const projected=new GateFit(atlas.geometry.sha256,atlas,def.entities).distances(atlas,def.entities)
  const cells=new Map<number,Cell>(),palette=original.palette.slice()
  for(const h of original.hosts){
    cells.set(h.host,{host:h.host,count:h.count,donors:new Set(h.donors),blocks:[Buffer.from(h.data,'base64')]})
  }
  const retained:number[]=[]
  for(const [source,row]of atlas.pages.entries()){
    const page=row[11]
    if(!hasReturns(edges,page,row[0]))continue
    // Curated page ranges, planting masks, signage and the lamp selector
    // may have other owners. Keep those pages on their existing schedule.
    if(kept(page,row[0])||projected?.has(page)){retained.push(source);continue}
    const ref=pages.locate({page,chunk:0,sourceFace:0})
    const candidates=pages.blocks(ref).filter(b=>b.part[5]===0&&edges?.get(page,b.chunk)?.[7].length)
    if(candidates.some(b=>laneBatch(page,b.chunk)||grove?.indices(page,b.chunk,b.part[0],0)||
      sprays?.mask.indices(page,b.chunk,b.part[0],0))){retained.push(source);continue}
    const project=groundProjection(atlas,s,row)
    for(const b of candidates){
      const {chunk,part,fragment}=b
      if(!(b.ink instanceof Uint8Array))continue
      const {position:p,ink,parents}=project(chunk,fragment,part,b.position.slice(),b.ink.slice())
      const select=returnIndex(s,edges?.get(page,chunk),part,p,ink)
      if(!select)continue
      const [,x,,z,q]=part
      if(q!==.0005)throw Error('Unsupported return grid')
      const assignment=new Map<number,number[]>()
      for(let i=0;i<(select.length||p.length/3);i+=3){
        const f=(select.length?select[i]:i)/3,a=f*9
        if(p[a]===p[a+3]&&p[a+1]===p[a+4]&&p[a+2]===p[a+5])continue
        const x0=p[a],x1=p[a+3],x2=p[a+6],z0=p[a+2],z1=p[a+5],z2=p[a+8]
        const id=host(x+Math.min(x0,x1,x2)*q,z+Math.min(z0,z1,z2)*q,
          x+Math.max(x0,x1,x2)*q,z+Math.max(z0,z1,z2)*q,
          x+(x0+x1+x2)/6000,z+(z0+z1+z2)/6000)
        if(!assignment.has(id))assignment.set(id,[])
        assignment.get(id)!.push(f)
      }
      for(const [id,faces]of assignment){
        if(!cells.has(id))cells.set(id,{host:id,count:0,donors:new Set(),blocks:[]})
        const h=cells.get(id)!
        h.donors.add(source)
        h.blocks.push(block(source,b,p,ink,parents,faces,palette))
        h.count+=faces.length
      }
    }
  }

  const tiles=new Map<number,Cell[]>()
  for(const c of cells.values()){
    const [level,x,z]=atlas.pages[c.host],key=coord(x>>1,z>>1)
    if(level!==0||c.count>21845)throw Error('Invalid course transfer size')
    if(!tiles.has(key))tiles.set(key,[])
    tiles.get(key)!.push(c)
  }
  const packets=[]
  for(const list of tiles.values()){
    const parts=list.flatMap(h=>h.blocks)
    const rows=list.map(h=>[h.host,h.count,h.blocks.reduce((n,b)=>n+b.length,0),...h.donors])
    packets.push({path:emit(Buffer.concat(parts)),rows})
  }
  return {geometry:original.geometry,relief:original.relief,palette,packets,retained,bounds:original.bounds}
}
