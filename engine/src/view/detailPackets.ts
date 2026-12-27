// SPDX-License-Identifier: MIT
// Additive presentation over a signed map. A failed or cancelled request
// cannot retire the original. No extra entities or physics in this stream.
import * as T from 'three'
import {unpack,type Atlas,type FileRef} from '../content/surface'
import {RenderMask} from './siteStream'

type Packet=FileRef&{id:string;host:string;bounds:number[];radius:number;faces:number;masked:number}
export type DetailDirectory={schema:1;geometry:string;packets:Packet[]}
type Span=[clear:0|1,metres:number,count:number]
type Mask=[page:string,chunk:number,fragment:number,faces:number,drop:[number,number][]]
type Card={version:1;id:string;origin:number[];ink:number[][];spans:Span[];masks:Mask[]}
type Piece={mesh:T.Mesh;spans:Span[]}
type Page={mesh:T.Mesh}[]
type Loaded={pieces:Piece[];masks:Mask[];linked:Map<string,RenderMask[]>;shown:boolean;bytes:number}
type Slot={ref:Packet;prefetch:number;distance:number;pending?:Promise<void>;abort?:AbortController;loaded?:Loaded;retry:number}
type Read=(path:string,signal?:AbortSignal)=>Promise<ArrayBuffer>

function check(ok:unknown):asserts ok{
  if(!ok)throw Error('Invalid architectural detail packet')
}

function validate(card:Card,p:Packet,pageSizes:Map<string,number>){
  check(card.version===1&&card.id===p.id&&card.origin.length===3&&card.origin.every(Number.isSafeInteger))
  check(card.ink.length>0&&card.ink.length<=256&&card.ink.every(row=>row.length===4&&row.every(n=>Number.isInteger(n)&&n>=0&&n<=255)))
  let total=0,prev=0,limit=p.radius,count=0
  for(const [clear,d,n] of card.spans){
    if(clear!==prev)limit=p.radius
    check((clear===0||clear===1)&&clear>=prev&&Number.isInteger(d)&&d>0&&d<=limit&&Number.isInteger(n)&&n>0)
    prev=clear;limit=d;total+=n
  }
  check(p.faces===total&&total>0&&total<=300000)
  const used=new Set<string>()
  for(const [page,chunk,fragment,faces,drop] of card.masks){
    const key=page+'/'+chunk
    check(!used.has(key)&&Number.isInteger(chunk)&&chunk>=0&&Number.isInteger(fragment)&&fragment>=0&&Number.isInteger(faces)&&faces>0&&
      fragment+faces<=(pageSizes.get(page)??0))
    used.add(key)
    let end=0
    for(const [first,n] of drop){
      check(Number.isInteger(first)&&Number.isInteger(n)&&first>=end&&n>0&&first+n<=faces)
      end=first+n;count+=n
    }
  }
  check(count===p.masked)
}

export function decodeDetails(bytes:ArrayBuffer,p:Packet,pageSizes:Map<string,number>,paints:T.Material[]):Loaded{
  const {header:card,data}=unpack<Card>(new Uint8Array(bytes))
  validate(card,p,pageSizes)
  const n=p.faces
  check(data.length===19*n)
  const ink=new Uint32Array(n*3),palette=new Uint32Array(new Uint8Array(card.ink.flat()).buffer)
  const xyz=new Int16Array(n*9)
  // Planar byte streams of signed residuals, with Int16 wrap. Decode
  // directly into GPU attributes, without arrays of JavaScript vertices.
  let x=0,y=0,z=0,face=0
  for(const [clear,,count] of card.spans){
    const end=face+count
    for(;face<end;face++){
      const key=data[face]
      check(key<palette.length&&(card.ink[key][3]===70)===!!clear)
      ink[face*3]=ink[face*3+1]=ink[face*3+2]=palette[key]
      let at=9*face
      for(let a=n+face;a<19*n;a+=6*n){
        xyz[at++]=x=x+data[a]+(data[a+n]<<8)<<16>>16
        xyz[at++]=y=y+data[a+2*n]+(data[a+3*n]<<8)<<16>>16
        xyz[at++]=z=z+data[a+4*n]+(data[a+5*n]<<8)<<16>>16
      }
    }
  }
  const pieces:Piece[]=[]
  let start=0
  for(const clear of [0,1]){
    const spans=card.spans.filter(s=>s[0]===clear)
    if(!spans.length)continue
    const stop=start+spans.reduce((t,s)=>t+s[2],0)
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.BufferAttribute(xyz.subarray(9*start,9*stop),3))
    g.setAttribute('ink',new T.BufferAttribute(new Uint8Array(ink.buffer,12*start,12*(stop-start)),4,true))
    const mesh=new T.Mesh(g,paints[clear])
    mesh.scale.setScalar(.001)
    mesh.position.fromArray(card.origin).multiplyScalar(.001)
    mesh.name=p.host+' · '+p.id+(clear?' · 玻璃':'')
    mesh.receiveShadow=true
    mesh.userData.host=p.host
    mesh.userData.part=p.id
    mesh.matrixAutoUpdate=false
    mesh.updateMatrix()
    pieces.push({mesh,spans})
    start=stop
  }
  return {pieces,masks:card.masks,linked:new Map(),shown:false,bytes:ink.byteLength+xyz.byteLength}
}

function link(loaded:Loaded,page:string,chunks:Page){
  const list:RenderMask[]=[]
  for(const [key,chunk,fragment,faces,drop] of loaded.masks){
    if(key!==page)continue
    const mesh=chunks[chunk]?.mesh
    check(mesh)
    list.push(new RenderMask(mesh.geometry.getAttribute('position') as T.BufferAttribute,
      {page,chunk,fragment,faces,drop,lower:[]},mesh.userData.parents))
  }
  if(list.length){
    loaded.linked.set(page,list)
    for(const mask of list)mask.set(loaded.shown)
  }
}

function distance(box:number[],eye:T.Vector3){
  return Math.hypot(Math.max(0,box[0]*.001-eye.x,eye.x-box[3]*.001),
    Math.max(0,box[1]*.001-eye.y,eye.y-box[4]*.001),Math.max(0,box[2]*.001-eye.z,eye.z-box[5]*.001))
}

export class DetailStream{
  private readonly sizes=new Map<string,number>()
  private readonly pages=new Map<string,Page>()
  private readonly slots:Slot[]
  private failures=0
  constructor(index:DetailDirectory,atlas:Atlas,private stage:T.Group,private paints:T.Material[],
    private read:Read,private changed:()=>void){
    check(index.schema===1&&index.geometry===atlas.geometry.sha256&&index.packets.length<=128)
    for(const r of atlas.pages)this.sizes.set(r[11],r[3])
    this.slots=index.packets.map(ref=>{
      check(ref.bounds.length===6&&ref.bounds.every(Number.isSafeInteger)&&ref.radius>0&&ref.radius<=120)
      // Warm small interiors from their approach, including the chase camera,
      // while keeping their short draw radius and original GPU budget.
      // Keep at least 5 m of hysteresis before the existing 17 m release band.
      const prefetch=Math.max(ref.radius+5,Math.min(20,ref.radius+12))
      return {ref,prefetch,distance:Infinity,retry:0}
    })
  }
  private present({loaded,ref,distance:d}:Slot){
    if(!loaded)return
    const active=d<ref.radius+(loaded.shown?3:0)
    if(loaded.shown!==active){
      for(const list of loaded.linked.values())for(const mask of list)mask.set(active)
      loaded.shown=active
      this.changed()
    }
    for(const {mesh,spans} of loaded.pieces){
      let count=0
      if(active)for(const [,radius,n] of spans){
        if(radius!==ref.radius&&d>radius)break
        count+=n
      }
      mesh.geometry.setDrawRange(0,count*3)
      mesh.visible=count>0
    }
  }
  private release(slot:Slot){
    const loaded=slot.loaded
    if(!loaded)return
    for(const list of loaded.linked.values())for(const mask of list)mask.set(false)
    for(const {mesh} of loaded.pieces){
      this.stage.remove(mesh)
      mesh.geometry.dispose()
    }
    slot.loaded=undefined
    if(loaded.shown)this.changed()
  }
  private load(slot:Slot){
    const controller=slot.abort=new AbortController(),signal=controller.signal
    slot.pending=this.read(slot.ref.path,signal).then(bytes=>{
      if(signal.aborted)return
      const loaded=slot.loaded=decodeDetails(bytes,slot.ref,this.sizes,this.paints)
      for(const [page,chunks] of this.pages)link(loaded,page,chunks)
      for(const {mesh} of loaded.pieces)this.stage.add(mesh)
      this.present(slot)
    }).catch(error=>{
      if(signal.aborted)return
      this.disable(slot,error)
    }).finally(()=>{
      if(slot.abort===controller){slot.pending=undefined;slot.abort=undefined}
    })
  }
  private disable(slot:Slot,error:unknown){
    this.release(slot)
    slot.retry=performance.now()+30000
    this.failures++
    console.warn('Detail unavailable',slot.ref.id,error)
  }
  attach(page:string,chunks:Page){
    this.pages.set(page,chunks)
    for(const slot of this.slots)if(slot.loaded){
      try{link(slot.loaded,page,chunks)}catch(e){this.disable(slot,e)}
    }
  }
  detach(page:string){
    this.pages.delete(page)
    for(const {loaded} of this.slots)if(loaded){
      for(const row of loaded.linked.get(page)??[])row.set(false)
      loaded.linked.delete(page)
    }
  }
  focus(eye:T.Vector3){
    for(const slot of this.slots){
      const d=slot.distance=distance(slot.ref.bounds,eye)
      if(d>slot.ref.radius+17){
        slot.abort?.abort()
        this.release(slot)
      }else if(slot.loaded)this.present(slot)
      else if(!slot.pending&&d<slot.prefetch&&performance.now()>=slot.retry)this.load(slot)
    }
  }
  get waiting(){return this.slots.reduce((n,s)=>n+Number(!!s.pending),0)}
  settle(){return Promise.all(this.slots.map(s=>s.pending))}
  get metrics(){
    let bytes=0,masked=0,faces=0
    const visible:string[]=[]
    for(const {loaded,ref} of this.slots)if(loaded){
      bytes+=loaded.bytes
      if(loaded.shown){
        visible.push(ref.id)
        for(const {mesh} of loaded.pieces)faces+=mesh.geometry.drawRange.count/3
        for(const list of loaded.linked.values())for(const mask of list)masked+=mask.count
      }
    }
    return {visible,waiting:this.waiting,failures:this.failures,bytes,masked,faces}
  }
}
