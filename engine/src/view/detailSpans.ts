// SPDX-License-Identifier: GPL-3.0-only
import * as T from 'three'
import type {Fragment} from './pageGeometry'
import {registerSourceRanges,type SourceRange} from './sourceRanges'

type Host={host:string;chunk:number;frame:number[];spans:number[][];data:string}
type Directory={geometry:string;palette:number[];pages:string[];hosts:Host[]}
type Join=(page:string,chunk:number,part:Fragment,p:Int16Array)=>void
type Run=SourceRange & {count:number;origin:number[];step:number;node:number;size:number;offset:number}

function batch(directory:Directory,host:Host,label:string){
  const spans:Run[]=[]
  let triangles=0,nodes=0,words=0
  let array:Int16Array|undefined
  for(const [id,chunk,fragment,count,first,n,x,y,z,size,scale] of host.spans){
    if(first<0||first+n>count||!directory.pages[id])throw Error('Invalid detail span source')
    spans.push({at:triangles,end:triangles+n,page:directory.pages[id],chunk,fragment,count,first,
      origin:[x,y,z],step:.0005*scale,node:nodes,size,offset:words})
    triangles+=n;nodes+=size;words+=4*size+3*n
  }
  function data(){
    if(array)return array
    const text=atob(host.data)
    if(text.length!==2*words||nodes>65535)throw Error('Invalid detail span packet')
    const decoded=new Int16Array(words)
    for(let i=0;i<words;i++)decoded[i]=text.charCodeAt(2*i)|(text.charCodeAt(2*i+1)<<8)
    return array=decoded
  }
  function attach(part:Fragment,material:T.Material){
    if(part[5]!==0||host.frame.some((v,i)=>part[i]!==v))throw Error('Stale detail span host')
    const cells=data()
    const points=new Float32Array(3*nodes),ink=new Uint8Array(4*nodes)
    const index=new Uint16Array(3*triangles),corners=new Uint8Array(nodes)
    for(const span of spans){
      let cursor=span.offset
      for(let j=span.node;j<span.node+span.size;j++){
        for(let k=0;k<3;k++)points[j*3+k]=(span.origin[k]-part[k+1]+span.step*cells[cursor++])/part[4]
        const code=cells[cursor++],color=directory.palette[code&7]
        // Preserve the two UV axes and chamber ID across both halves
        // of a sash. Opaque masonry has zero tags.
        corners[j]=code>>3
        for(let k=0;k<4;k++)ink[j*4+k]=color>>>(24-8*k)
      }
      for(let k=span.at*3;k<span.end*3;k++)index[k]=span.node+cells[cursor++]
    }
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.BufferAttribute(points,3))
    g.setAttribute('ink',new T.BufferAttribute(ink,4,true))
    g.setAttribute('paneCorner',new T.BufferAttribute(corners,1))
    g.setIndex(new T.BufferAttribute(index,1))
    g.computeBoundingBox();g.computeBoundingSphere()
    registerSourceRanges(g,spans)
    const mesh=new T.Mesh(g,material)
    mesh.matrixAutoUpdate=false
    mesh.castShadow=mesh.receiveShadow=true
    mesh.name=label
    return {mesh,bytes:points.byteLength+ink.byteLength+index.byteLength+corners.byteLength,count:triangles}
  }
  function retire(r:Run,part:Fragment,p:Int16Array,ink:Uint8Array){
    if(r.count!==part[0]||part[4]!==r.step||part[5]!==0||r.origin.some((v,i)=>v!==part[i+1]))
      throw Error('Stale detail span frame')
    const cells=data()
    for(let j=0;j<r.end-r.at;j++){
      const original=r.first+j
      const node=cells[r.offset+4*r.size+3*j]
      const rgba=directory.palette[cells[r.offset+4*node+3]&7]
      for(let k=0;k<4;k++)if(ink[original*12+k]!==((rgba>>>(24-k*8))&255))
        throw Error('Stale detail span pigment')
      // Preserve every ordinal, including earlier terrain children.
      const i=original*9
      p.copyWithin(i+3,i,i+3)
      p.copyWithin(i+6,i,i+3)
    }
  }
  return {host,spans,triangles,attach,retire}
}

/** Move signed WSP ranges onto their own all-distance supports. Hosts
 * sharing a page remain independently culled and charged to that page. */
export function detailSpans(geometry:string,directory:Directory,label:string,join?:Join){
  if(geometry!==directory.geometry)return
  type Batch=ReturnType<typeof batch>
  const hosts=new Map<string,Map<number,Batch>>()
  const donors=new Map<string,Map<number,Array<[Batch,Run]>>>()
  const costs=new Map<string,number>()
  for(const h of directory.hosts){
    const b=batch(directory,h,label)
    if(!hosts.has(h.host))hosts.set(h.host,new Map())
    const anchor=hosts.get(h.host)!
    if(anchor.has(h.chunk))throw Error('Duplicate detail span host')
    anchor.set(h.chunk,b)
    costs.set(h.host,(costs.get(h.host)??0)+b.triangles)
    for(const span of b.spans){
      if(!donors.has(span.page))donors.set(span.page,new Map())
      const page=donors.get(span.page)!
      if(!page.has(span.chunk))page.set(span.chunk,[])
      page.get(span.chunk)!.push([b,span])
    }
  }
  const fit=(key:string,chunk:number,part:Fragment,p:Int16Array,paint:Uint8Array,material:T.Material)=>{
    join?.(key,chunk,part,p)
    const give=donors.get(key)?.get(chunk)
    if(give)for(const [b,span] of give)b.retire(span,part,p,paint)
    return hosts.get(key)?.get(chunk)?.attach(part,material)
  }
  return {reserve:(key:string)=>costs.get(key)??0,fit,has:(key:string)=>hosts.has(key)||donors.has(key)}
}
