// SPDX-License-Identifier: MIT
// Resolve saved source addresses and runtime addresses separately. WSP faces
// keep their indices, while a cut contact page compacts its survivors.
import {layCourse} from '../content/stoneCourse'
import {alignJoints} from '../view/joints'
import {isZhumingTurf,zhumingTurf} from '../view/grounds/zhuming'
import {gunzipSync} from 'node:zlib'
import {readSpatialAsset} from '../content/compileAtlas'
import {maxLayerBytes} from '../content/contactLayers'
import {unpack,type Atlas,type ContactPage,type ContactRow,type SurfaceData} from '../content/surface'
import type {SiteCut} from '../content/siteCuts'
import type {Block} from './mapGeometryPages'
import type {Vec} from '../content/schema'

type Binding={site:string;asset:string;sha256:string}
type Chunk=SiteCut['render'][number]
type Physical=SiteCut['physical'][number]
export type Placement=Binding&{recipe?:string;status:'retired'|'lowered'|'fitted'}
type ContactRef={id:string;sourceFace:number}|{id:string;activeFace:number}
const binding=({site,asset,sha256}:SiteCut):Binding=>({site,asset,sha256})

export class GeometryPlacements{
  private readonly chunks=new Map<string,Map<number,{host:Binding;row:Chunk}[]>>()
  private readonly contacts=new Map<string,{host:Binding;first:number;n:number}[]>()
  private bindContact(id:string,host:Binding,row:Physical){
    const spans=this.contacts.get(id)??[]
    for(const [first,n] of row.drop)spans.push({first,n,host})
    this.contacts.set(id,spans.sort((a,b)=>a.first-b.first))
  }
  private readonly projected=new WeakMap<Block,Int16Array>()
  private rows?:Map<string,ContactPage>
  private last?:{row:ContactPage;data:Float32Array}
  private readonly replaced=new Map<string,Binding>()
  constructor(readonly surface:SurfaceData,private atlas?:Atlas,private root='.'){
    const openings=surface.layers?.openings
    if(openings)for(const [id,row]of openings.pages){
      const host={site:openings.spec.site,asset:openings.file.path,sha256:openings.file.sha256}
      this.bindContact(id,host,row)
    }
    const fit=surface.layers?.fit
    if(fit)for(const r of fit.spec.contact)if(r.omit)this.bindContact(r.page,
      {site:'sitefit',asset:fit.file.path,sha256:fit.file.sha256},{id:r.page,faces:r.faces,drop:r.omit})
    const roadbed=surface.layers?.roadbed
    if(roadbed?.file)for(const b of roadbed.spec.render??[]){
      const map=this.chunks.get(b.page)??new Map()
      map.set(b.chunk,[{host:{site:'roadbed',asset:roadbed.file.path,sha256:roadbed.file.sha256},row:{...b,drop:[]}}])
      this.chunks.set(b.page,map)
    }
    for(const site of surface.layers?.cuts?.all??[]){
      const host=binding(site)
      for(const id of site.retire??[])this.replaced.set(id,host)
      for(const row of site.render){
        const map=this.chunks.get(row.page)??new Map()
        map.set(row.chunk,[...map.get(row.chunk)??[],{host,row}])
        this.chunks.set(row.page,map)
      }
      for(const row of site.physical)this.bindContact(row.id,host,row)
    }
  }
  fitted(block:Block){
    const fit=this.surface.layers?.fit
    if(!fit?.block(block.ref.page,block.chunk))return
    let values=this.projected.get(block)
    if(!values){
      const layers=this.surface.layers!,page=block.ref.page
      values=block.position.slice()
      layers.elevation?.adjust(page,block.fragment,values)
      layers.cuts?.render(page,block.chunk,block.fragment,values)
      layers.roadbed?.render(page,block.chunk,block.fragment,values)
      const [,x,y,z,step]=block.part
      alignJoints(this.surface.shape.joins,values,x,y,z,step)
      if(!(block.ink instanceof Uint8Array))throw Error('geometry-fit-label')
      fit.render(page,block.chunk,block.fragment,values,block.ink.slice())
      this.projected.set(block,values)
    }
    return values
  }
  // The bake records vertices in the last local WSP frame (after drape
  // and site fits). Reapplying any of those transforms would tilt the slab
  // twice. Derived triangles retain a parent, not an address of their own.
  private readonly courses=new WeakMap<Block,Int16Array>()
  private course(block:Block,index:number){
    const layer=this.surface.layers?.relief,entries=layer?.entries
    const plan=entries?.at(block.ref.page,block.chunk)
    if(!layer||!entries||!plan)return
    if(block.fragment!==plan.fragment||block.part[0]!==plan.size)throw Error('geometry-course-mismatch')
    if(plan.course){
      const {spans,batch}=plan.course
      const span=spans.find(([i,n])=>index>=i&&index<i+n)
      if(!span)return
      const recipe=entries.spec.courses![batch].source
      const host={site:'relief',asset:layer.file.path,sha256:layer.file.sha256,recipe}
      let position=this.courses.get(block)
      if(!position){
        if(!(block.ink instanceof Uint8Array))throw Error('Unpigmented paving slab')
        position=block.position.slice()
        layCourse(plan.course,block.part[4],block.position,block.ink,position)
        this.courses.set(block,position)
      }
      if(!span[2])return {placement:{...host,status:'retired' as const}}
      return {placement:{...host,status:'fitted' as const},position}
    }
    const target=entries.edit(block.ref.page,block.chunk,index)
    if(!target)return
    let position=this.courses.get(block)
    if(!position){
      position=block.position.slice()
      for(const [i,,old,y] of plan.edits){
        if(i>=plan.size)break
        if(y.length===9){position.set(y,9*i);continue}
        position.set(old,9*i)
        for(let j=0;j<3;j++)position[9*i+3*j+1]=y[j]
      }
      this.courses.set(block,position)
    }
    const recipe=target[4]===undefined?undefined:entries.spec.recipes?.[target[4]]
    const placement:Placement={site:'relief',asset:layer.file.path,sha256:layer.file.sha256,status:'fitted',recipe}
    return {placement,position}
  }
  private readonly lawn=new WeakMap<Block,Int16Array>()
  edit(block:Block,index:number):{placement:Placement;position?:Int16Array;finish?:number}|undefined{
    const hits=this.chunks.get(block.ref.page)?.get(block.chunk)
    // A terrain edit of a neighbouring face must not claim a retired source.
    if(hits)for(const {host,row} of hits){
      if(block.fragment!==row.fragment||block.part[0]!==row.faces)throw Error('geometry-placement-mismatch')
      if(row.drop.some(([start,n])=>start<=index&&index<start+n))return {placement:{...host,status:'retired'}}
    }
    const fit=this.surface.layers?.fit,b=fit?.block(block.ref.page,block.chunk)
    if(b?.omit?.some(([i,n])=>i<=index&&index<i+n)&&fit)
      return {placement:{site:'sitefit',asset:fit.file.path,sha256:fit.file.sha256,status:'retired'}}
    const course=this.course(block,index)
    if(course)return course
    // R41 material addresses survive draping. Preserve the raw page for
    // source queries and cache the same 3D corners used by the renderer.
    if(this.atlas&&block.ink instanceof Uint8Array&&isZhumingTurf(block.ref.page,block.ink,index*12)){
      let position=this.lawn.get(block)
      if(!position){
        const skin=zhumingTurf(this.surface,block.ref.page,block.part,block.position,block.ink)
        if(skin){position=skin.position;this.lawn.set(block,position)}
      }
      if(position){
        const {path:asset,sha256}=this.atlas.geometry
        return {placement:{site:'zhuming',recipe:'zhuming',asset,sha256,status:'fitted'},position,finish:4}
      }
    }
    if(b&&fit){
      const host={site:'sitefit',asset:fit.file.path,sha256:fit.file.sha256}
      const start=9*index
      let lo=0,hi=b.finish?.length??0
      while(lo<hi){const mid=(lo+hi)>>>1;const [i,n]=b.finish![mid];if(i+n<=index)lo=mid+1;else hi=mid}
      const r=b.finish?.[lo],finish=r&&r[0]<=index?r[2]:undefined
      // The final array includes earlier elevation, structure and road
      // transforms. Only the compiler's own offsets belong to this layer.
      const move=b.move
      lo=0;hi=move?.length??0
      while(lo<hi){const mid=(lo+hi)>>>1;if(move![mid][0]<start)lo=mid+1;else hi=mid}
      if(finish!==undefined||move&&lo<move.length&&move[lo][0]<start+9)
        return {placement:{...host,status:'fitted'},position:this.fitted(block)!,finish}
    }
    if(!hits)return
    const hit=hits.find(({row})=>{
      let lo=0,hi=row.lower.length
      while(lo<hi){
        const m=(lo+hi)>>>1
        if(row.lower[m][0]<index*3)lo=m+1
        else hi=m
      }
      return row.lower[lo]?.[0]<index*3+3
    })
    if(!hit)return
    const {host}=hit
    let values=this.fitted(block)??this.projected.get(block)
    if(!values){
      values=block.position.slice()
      const layers=this.surface.layers!
      layers.elevation?.adjust(block.ref.page,block.fragment,values)
      layers.cuts?.render(block.ref.page,block.chunk,block.fragment,values)
      layers.roadbed?.render(block.ref.page,block.chunk,block.fragment,values)
      this.projected.set(block,values)
    }
    const k=index*9
    if(values[k+1]===block.position[k+1]&&values[k+4]===block.position[k+4]&&values[k+7]===block.position[k+7])return
    return {placement:{...host,status:'lowered'},position:values}
  }
  // Entire superseded structural layers are intentionally absent from the
  // live spatial index. Recover the original page offsets only on explicit
  // lookup, checking the same layer digest as compileAtlas.
  private retiredPages(id:string){
    const source=this.surface.layers?.source(id)
    if(!source?.component||!this.replaced.has(source.component.id))return
    const ref=this.atlas?.layers?.find(r=>r.sha256===source.sha256)
    if(!ref)return
    const {header}=unpack<{name:string;pages:ContactRow[]}>(gunzipSync(readSpatialAsset(ref,this.root),
      {maxOutputLength:maxLayerBytes}))
    let offset=0
    const tile=this.surface.shape.tile
    for(const [tx,tz,kind,length] of header.pages){
      const key='surface.'+kind+'.'+tx+'.'+tz
      const component=this.surface.layers?.source(key)?.component
      if(component&&this.replaced.has(component.id)&&!this.rows!.has(key)){
        this.rows!.set(key,{key,kind,length,layer:header.name,x:tx*tile,z:tz*tile,offset})
        this.bindContact(key,this.replaced.get(component.id)!,{id:key,faces:length,drop:[[0,length]]})
      }
      offset+=length*18
    }
  }
  contact(input:ContactRef){
    if(!this.rows){
      this.rows=new Map()
      for(const list of this.surface.pages.values())for(const r of list)this.rows.set(r.key,r)
      const layer=this.surface.layers?.relief
      if(layer?.entries)for(const [id,{row,drop}] of layer.entries.retiredSides){
        this.rows.set(id,row)
        // Runs refer to survivors of the previous owners. Resolve them
        // against their original source ordinals before merging cuts.
        const cuts=this.contacts.get(id)??[],spans:Physical['drop']=[]
        for(const [first,n]of drop)for(let index=first;index<first+n;index++){
          let source=index
          for(const c of cuts){
            if(source<c.first)break
            source+=c.n
          }
          if(source>=row.length)throw Error('Invalid original side address '+id)
          const tail=spans.at(-1)
          if(tail&&tail[0]+tail[1]===source)tail[1]++
          else spans.push([source,1])
        }
        this.bindContact(id,{site:'relief',asset:layer.file.path,sha256:layer.file.sha256},
          {id,faces:row.length,drop:spans})
      }
      if(layer?.entries)for(const [id,r] of layer.entries.retiredWalls){
        this.rows.set(id,r)
        const host={site:'relief',asset:layer.file.path,sha256:layer.file.sha256}
        // Earlier district cuts retain their original owner. Relief only
        // retired the faces still present on the archived contact page.
        const drop:Physical['drop']=[]
        let cursor=0
        for(const {first,n} of this.contacts.get(id)??[]){
          if(first>cursor)drop.push([cursor,first-cursor])
          cursor=first+n
        }
        if(cursor<r.length)drop.push([cursor,r.length-cursor])
        this.bindContact(id,host,{id,faces:r.length,drop})
      }
    }
    const {id}=input
    if(!this.rows.has(id))this.retiredPages(id)
    const row=this.rows.get(id)
    if(!row)throw Error('geometry-contact-page-unknown')
    let placement:Binding|undefined
    let sourceFace='sourceFace' in input?input.sourceFace:input.activeFace,removed=0
    const parent='activeFace'in input?this.surface.layers?.fit?.parent(id,input.activeFace):undefined
    if(parent!==undefined)sourceFace=parent
    let retired=false
    for(const {first,n,host} of this.contacts.get(id)??[]){
      if(sourceFace<first)break
      if('activeFace' in input)sourceFace+=n
      else if(sourceFace<first+n){retired=true;placement=host;break}
      removed+=n
    }
    if(sourceFace>=row.length)throw Error('geometry-contact-out-of-range')
    const activeFace=retired?null:parent!==undefined&&'activeFace'in input?input.activeFace:sourceFace-removed
    const bytes=row.layer?this.surface.layers!.data(id)!:this.surface.raw
    const coordinate=(k:number)=>{
      const at=row.offset+2*k*row.length+sourceFace
      return ((bytes[at]|bytes[at+row.length]<<8)<<16>>16)*.01
    }
    const triangle=[0,3,6].map((i):Vec=>{
      return [row.x+coordinate(i),coordinate(i+1),row.z+coordinate(i+2)]
    })
    if(activeFace!==null&&this.last?.row!==row)this.last={row,data:this.surface.triangles(row)}
    const live=activeFace===null?null:this.last!.data.subarray(activeFace*9,activeFace*9+9)
    const activeTriangle=live&&[0,3,6].map((i):Vec=>[live[i],live[i+1],live[i+2]])
    const fit=this.surface.layers?.fit
    if(!retired&&fit?.spec.contact.some(r=>r.page===id)&&activeTriangle&&
      (parent!==undefined||triangle.some((p,i)=>p.some((v,j)=>Math.abs(v-activeTriangle[i][j])>.001))))
      placement={site:'sitefit',asset:fit.file.path,sha256:fit.file.sha256}
    return {id,sourceFace,activeFace,retired,placement,triangle,activeTriangle,
      source:this.surface.layers?.source(id)}
  }
}
