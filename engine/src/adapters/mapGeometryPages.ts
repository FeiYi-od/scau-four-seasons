// SPDX-License-Identifier: MIT
import {createHash} from 'node:crypto'
import {closeSync,openSync,readSync} from 'node:fs'
import {resolve} from 'node:path'
import {gunzipSync} from 'node:zlib'
import {unpack,type Atlas,type FileRef,type Page} from '../content/surface'
import {checkLayout,decodeFragment,type Fragment} from '../view/pageGeometry'
import type {GeometryTile} from './mapGeometry'

type Storage={base:FileRef;revision:FileRef;spans:[0|1,number,number][]}
type Range={file:string;offset:number;bytes:number}
export type PageRef={page:string;level:number;x:number;z:number;bounds:Page;offset:number;bytes:number}
export type Block={ref:PageRef;chunk:number;fragment:number;part:Fragment;position:Int16Array;ink:Uint8Array|Float32Array}
const volume=8*1024*1024

/** compileAtlas has already verified the complete logical volume. For
 * subsequent reads, intersect the requested range with the same recipe,
 * including a page bisected by a physical file boundary. */
function ranges(asset:FileRef&{storage?:Storage},offset:number,bytes:number){
  const result:Range[]=[]
  function take(file:FileRef,at:number,n:number){
    if(!/^campus\/[a-z0-9._-]+\.wsp$/.test(file.path)||at<0||at+n>file.bytes)
      throw Error('geometry-volume-range')
    while(n>0){
      const i=Math.floor(at/volume),offset=at%volume,bytes=Math.min(n,volume-offset)
      result.push({file:file.bytes<=volume?file.path:file.path.slice(0,-4)+'.'+String(i).padStart(3,'0')+'.wsp',
        offset,bytes})
      n-=bytes;at+=bytes
    }
  }
  const storage=asset.storage
  if(!storage)take(asset,offset,bytes)
  else{
    let pos=0
    for(const [index,start,length] of storage.spans){
      const first=Math.max(pos,offset),end=Math.min(pos+length,offset+bytes)
      if(first<end)take(index?storage.revision:storage.base,start+first-pos,end-first)
      pos+=length
      if(pos>=offset+bytes)break
    }
  }
  if(result.reduce((sum,r)=>sum+r.bytes,0)!==bytes)throw Error('geometry-span-gap')
  return result
}

function read(root:string,range:Range,buffer:Buffer,offset:number){
  const fd=openSync(resolve(root,'public',range.file),'r')
  try{
    let n=0
    while(n<range.bytes){
      const k=readSync(fd,buffer,offset+n,range.bytes-n,range.offset+n)
      if(!k)throw Error('geometry-short-read')
      n+=k
    }
  }finally{closeSync(fd)}
}

function decode(atlas:Atlas,ref:PageRef,packet:Buffer){
  if(createHash('sha256').update(packet).digest('hex').slice(0,16)!==ref.page)throw Error('geometry-page-mismatch')
  const {header,data}=unpack<Fragment[]>(gunzipSync(packet,{maxOutputLength:32*1024*1024}))
  checkLayout(header,data.length,ref.bounds[3],2+atlas.textures.length)
  let at=0,fragment=0,size=0
  const blocks:Block[]=[]
  for(const part of header){
    const decode=decodeFragment(data,at,part)
    let item=decode.next()
    while(!item.done)item=decode.next()
    const {position,ink}=item.value
    at=item.value.at
    blocks.push({ref,part,fragment,chunk:blocks.length,position,ink})
    fragment+=part[0]
    size+=position.byteLength+ink.byteLength
  }
  return {blocks,size}
}

/** Bounded per-reader cache. The source block never includes transformed
 * stock, terrain corrections, or an indexed coarse proxy. */
export class SpatialPages{
  private readonly refs:PageRef[]
  private readonly cache=new Map<PageRef,ReturnType<typeof decode>>()
  private retained=0
  constructor(readonly atlas:Atlas,private root:string){
    const {geometry,pages}=atlas
    let offset=pages.reduce((n,p)=>n-p[10],geometry.bytes)
    if(offset<4||offset>8_000_004)throw Error('geometry-directory-length')
    this.refs=pages.map(bounds=>{
      const [level,x,z,,,,,,,,bytes,page]=bounds
      const ref={page,level,x,z,bounds,offset,bytes}
      offset+=bytes
      return ref
    })
  }
  ranges(ref:PageRef){return ranges(this.atlas.geometry,ref.offset,ref.bytes)}
  locate(t:GeometryTile){
    if(t.revision&&t.revision!==this.atlas.source)throw Error('geometry-revision-mismatch')
    const found=this.refs.filter(r=>r.page===t.page&&(t.level===undefined||r.level===t.level)
      &&(t.x===undefined||r.x===t.x)&&(t.z===undefined||r.z===t.z))
    if(found.length!==1)throw Error(found.length?'geometry-page-ambiguous':'geometry-page-unknown')
    return found[0]
  }
  near(x:number,z:number,radius:number,extensions?:ReadonlyMap<string,[number,number,number,number]>){
    // Page keys are based on the triangle centroid. A long roof can
    // intersect this column even though its centroid is many cells away.
    return this.refs.filter(({bounds:b,page})=>{
      const e=extensions?.get(page)
      return x>=b[4]-radius+(e?.[0]??0)&&x<=b[7]+radius+(e?.[2]??0)&&
        z>=b[6]-radius+(e?.[1]??0)&&z<=b[9]+radius+(e?.[3]??0)
    })
  }
  blocks(ref:PageRef){
    const hit=this.cache.get(ref)
    if(hit){this.cache.delete(ref);this.cache.set(ref,hit);return hit.blocks}
    const packet=Buffer.allocUnsafe(ref.bytes)
    let n=0
    for(const range of this.ranges(ref)){
      read(this.root,range,packet,n)
      n+=range.bytes
    }
    const entry=decode(this.atlas,ref,packet)
    this.retained+=entry.size
    this.cache.set(ref,entry)
    for(const [key,{size}] of this.cache){
      if(this.retained<=12*1024*1024)break
      this.retained-=size
      this.cache.delete(key)
    }
    return entry.blocks
  }
}
