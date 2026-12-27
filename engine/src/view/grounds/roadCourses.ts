// SPDX-License-Identifier: GPL-3.0-only
import * as T from 'three'
import type {Atlas,SurfaceData} from '../../content/surface'
import type {Fragment} from '../pageGeometry'
import {registerSourceRanges,type SourceRange} from '../sourceRanges'
import {vergeNormals} from './verge'

export type CourseDirectory={
  geometry:string;relief:string;palette:number[];retained:number[];bounds?:number[][]
  packets:{path:string;rows:number[][]}[]
}
type Cell={host:number;count:number;donors:number[];path:string;offset:number;size:number}
type Part={page:string;chunk:number;first:number;count:number;x:number;y:number;z:number
           points:Int16Array;faces:Uint16Array}
const step=.0005

// L1/L2 supply some of the only triangles across a path. Do not promote
// their entire pages (often buildings). The common 128 m cell owns one
// draw, independently of the order in which its fine neighbours arrive.
function cell(row:Cell,atlas:Atlas,raw:ArrayBuffer){
  const words=new Uint16Array(raw,row.offset,row.size/2)
  const signed=new Int16Array(raw,row.offset,row.size/2)
  const out:Part[]=[]
  let total=0
  // One table per native source fragment. Keep the original fragment
  // origin, every corner pigment, and both active and parent ordinal.
  for(let i=0;i<words.length;){
    const source=words[i],chunk=words[i+1],first=words[i+2]+65536*words[i+3],count=words[i+4]
    const x=signed[i+5],y=signed[i+6],z=signed[i+7],size=words[i+8],n=words[i+9]
    i+=10
    if(!n||!size||!row.donors.includes(source)||!atlas.pages[source]?.[0]||
      i+size*4+n*5>words.length)throw Error('Invalid ground transfer')
    const points=signed.subarray(i,i+size*4)
    i+=size*4
    const faces=words.subarray(i,i+5*n)
    i+=5*n
    out.push({page:atlas.pages[source][11],chunk,first,count,x,y,z,points,faces})
    total+=n
  }
  if(total!==row.count)throw Error('Incomplete road cell')
  return out
}

function retire(part:Part,first:number,frame:Fragment,p:Int16Array|Float32Array,ink:Uint8Array,
                parents:Uint32Array|undefined,palette:number[]){
  const [n,x,y,z,q,material]=frame
  const {points,faces}=part
  if(part.count!==n||part.first!==first||part.x!==x||part.y!==y||part.z!==z||q!==step||material)
    throw Error('Stale road donor '+part.page+'/'+part.chunk)
  for(let j=0;j<faces.length;j+=5){
    const order=faces[j],source=order<n?order:parents?.[Math.floor((order-n)/2)]
    if(source!==faces[j+1])throw Error('Stale road parent')
    for(let k=0;k<3;k++){
      const a=4*faces[j+2+k],b=3*order+k,colour=palette[points[a+3]]
      for(let l=0;l<3;l++)if(p[b*3+l]!==points[a+l])throw Error('Stale road corner '+part.page+'/'+part.chunk+'/'+order)
      for(let l=0;l<4;l++)if(ink[b*4+l]!==((colour>>>(24-l*8))&255))
        throw Error('Stale road finish '+part.page+'/'+part.chunk+'/'+order)
    }
    // Collapse only the transferred triangle on this render copy. The
    // site's native arrays, filter indices and all pick ordinals survive.
    const a=order*9
    p.copyWithin(a+3,a,a+3)
    p.copyWithin(a+6,a,a+3)
  }
}

type Read=(path:string,signal?:AbortSignal)=>Promise<ArrayBuffer>
export type CourseParts=Part[]
export function roadCourses(atlas:Atlas,s:SurfaceData,index:CourseDirectory|undefined,read:Read){
  if(!index||atlas.geometry.sha256!==index.geometry||s.layers?.relief?.file.sha256!==index.relief)return
  const palette=index.palette,retained=new Set(index.retained)
  const hosts=new Map<string,Cell>(),donors=new Map<string,Cell[]>()
  // Half-mm extrema from the page's own opaque, fitted geometry. Sparse
  // even on a full campus. A stale table cannot shrink a survey box.
  const fitted=new Map<string,T.Box3>()
  for(const [id,...v] of index.bounds??[]){
    const page=atlas.pages[id]
    if(!page||!Number.isInteger(id)||v.length!==6||fitted.has(page[11])||
      v.some((x,j)=>!Number.isSafeInteger(x)||(j<3?x>Number(page[j+4])*2000:x<Number(page[j+4])*2000)))
      throw Error('Invalid fitted page extent')
    fitted.set(page[11],new T.Box3(new T.Vector3().fromArray(v).multiplyScalar(step),
      new T.Vector3().fromArray(v,3).multiplyScalar(step)))
  }
  const sizes=new Map<string,number>(),cache=new Map<string,ArrayBuffer>()
  const missing=new Map<string,number>()
  let bytes=0
  for(const packet of index.packets){
    const {path}=packet
    let offset=0
    for(const [host,count,size,...sources]of packet.rows){
      const base=atlas.pages[host],row={host,count,path,donors:sources,offset,size}
      if(!base||base[0]||hosts.has(base[11])||size<20||size%2||count<=0||count>21845)
        throw Error('Invalid ground cell')
      hosts.set(base[11],row)
      offset+=size
      for(const key of sources){
        const page=atlas.pages[key][11]
        if(!donors.has(page))donors.set(page,[])
        donors.get(page)!.push(row)
      }
    }
    sizes.set(path,offset)
  }
  // Up to four L0 cells share one compressed download. The ordinary
  // resource reader merges in-flight requests and cancels per consumer.
  // Keep a small LRU of completed packets, never the full campus.
  function paths(page:string){
    const cell=hosts.get(page)
    if(cell)return [cell.path]
    return [...new Set(donors.get(page)?.map(c=>c.path))]
  }
  async function take(path:string,signal?:AbortSignal){
    const known=cache.get(path)
    if(known){cache.delete(path);cache.set(path,known);return known}
    const raw=await read(path,signal)
    signal?.throwIfAborted()
    if(raw.byteLength!==sizes.get(path))throw Error('Mismatched ground stream')
    missing.delete(path)
    if(!cache.has(path)){
      cache.set(path,raw);bytes+=raw.byteLength
      for(const [url,data]of cache){
        if(bytes<=1048576)break
        cache.delete(url);bytes-=data.byteLength
      }
    }
    return raw
  }
  return {
    get cacheBytes(){return bytes},
    paths,
    // A host and its near donors may all report the same failed fetch.
    // Allow one delayed probe per packet, only while still in the plan.
    // A successful read (including a prepared landing) reopens every page.
    missed(path:string,now:number){
      if(!sizes.has(path))return 0
      const prior=missing.get(path)
      if(prior===undefined)missing.set(path,now+1000)
      else if(prior<=now)missing.set(path,Infinity)
      return missing.get(path)===Infinity?2:1
    },
    held(page:string,now:number){
      return missing.size>0&&paths(page).some(path=>(missing.get(path)??0)>now)
    },
    retained:(ordinal:number)=>retained.has(ordinal),
    enclose(page:string,box:T.Box3){
      const measured=fitted.get(page)
      return measured?box.union(measured):box
    },
    reserve:(page:string)=>hosts.get(page)?.count??0,
    load(page:string,signal?:AbortSignal){
      const h=hosts.get(page)
      if(h)return take(h.path,signal).then(raw=>cell(h,atlas,raw))
      const near=donors.get(page)
      if(!near)return
      return Promise.all(near.map(async a=>cell(a,atlas,await take(a.path,signal))))
        .then(all=>all.flatMap(parts=>parts.filter(r=>r.page===page)))
    },
    donor(page:string,refs?:CourseParts){
      if(!refs||!donors.has(page))return
      return (chunk:number,first:number,frame:Fragment,p:Int16Array|Float32Array,ink:Uint8Array,parents?:Uint32Array)=>{
        for(const part of refs)if(part.chunk===chunk)retire(part,first,frame,p,ink,parents,palette)
      }
    },
    attach(page:string,material:T.Material,parts?:CourseParts){
      const host=hosts.get(page)
      if(!host||!parts)return
      const {count}=host
      const p=new Float32Array(count*9),ink=new Uint8Array(count*12),ids=new Uint16Array(count*3)
      const sources:SourceRange[]=[]
      const origin=parts[0]
      let cursor=0
      for(const {page,chunk,first,x,y,z,points,faces}of parts){
        for(let i=0;i<faces.length;i+=5){
          const source=faces[i+1],prev=sources.at(-1),at=cursor/3
          if(prev&&page===prev.page&&chunk===prev.chunk&&prev.first+at-prev.at===source)prev.end++
          else sources.push({page,chunk,fragment:first,at,end:at+1,first:source})
          for(let k=0;k<3;k++,cursor++){
            const a=faces[i+2+k]*4,colour=palette[points[a+3]]
            if(colour==null||cursor>65535)throw Error('Invalid ground course vertex')
            // Integer half-millimetres throughout one cell are exactly
            // representable as Float32, even across native fragment frames.
            p[cursor*3]=points[a]+(x-origin.x)*2000
            p[cursor*3+1]=points[a+1]+(y-origin.y)*2000
            p[cursor*3+2]=points[a+2]+(z-origin.z)*2000
            for(let j=0;j<4;j++)ink[cursor*4+j]=colour>>>(24-j*8)
            ids[cursor]=cursor
          }
        }
      }
      if(cursor!==count*3)throw Error('Incomplete course draw')
      if(s.layers?.fit?.palette)vergeNormals(s,p,ink,origin.x,origin.y,origin.z,step)
      const g=new T.BufferGeometry()
      g.setAttribute('position',new T.BufferAttribute(p,3))
      g.setAttribute('ink',new T.BufferAttribute(ink,4,true))
      g.setIndex(new T.BufferAttribute(ids,1))
      registerSourceRanges(g,sources)
      g.computeBoundingBox()
      g.computeBoundingSphere()
      const mesh=new T.Mesh(g,material)
      mesh.name='五山 · 路面拼接 · '+page
      mesh.position.set(origin.x,origin.y,origin.z)
      mesh.scale.setScalar(step)
      mesh.updateMatrix()
      mesh.matrixAutoUpdate=false
      mesh.visible=false
      mesh.receiveShadow=true
      // Retain fine shadow and vegetation semantics. Only distance and
      // residency follow the L0 support. No extra vegetation or colliders.
      return {mesh,course:true,box:g.boundingBox!.clone().applyMatrix4(mesh.matrix),
        count,distance:0,level:2,material:0,bytes:p.byteLength+ink.byteLength+ids.byteLength}
    }
  }
}
