// SPDX-License-Identifier: MIT
import {selection,asGlb,modelFormats} from './modelFiles'
import {digestId} from '../systems/persona'
import {importModel,type ModelAdapter} from '../view/avatar/import'
import {checksum} from './resources'
import {WorkQueue} from './work'

declare const __BUILTIN_AVATARS__:boolean
const builtIn=typeof __BUILTIN_AVATARS__!=='undefined'&&__BUILTIN_AVATARS__
const parseModel=typeof __BUILTIN_AVATARS__!=='undefined'&&__BUILTIN_AVATARS__?
  async (_:ArrayBuffer):Promise<ModelAdapter>=>{throw Error('本版本仅使用内置角色')}:(bytes:ArrayBuffer)=>importModel(bytes,'automatic')
export type LocalBody={id:string;name:string;kind:ModelAdapter['kind'];title:string;stored:boolean}
const library='wushan.bodies.1'
const hash=(bytes:ArrayBuffer)=>checksum(bytes,new WorkQueue(3),new AbortController().signal)

export type PackagedModels=(id:string)=>Promise<ArrayBuffer>|undefined
export interface ModelSource{
  readonly revision:number
  load(id:string):Promise<ModelAdapter>
}
export interface ModelShelf extends ModelSource{
  readonly entries:readonly LocalBody[]
  readonly canImport:boolean
  add(file:File,companions?:readonly File[]):Promise<LocalBody>
  bytes(id:string):Promise<ArrayBuffer>
}

async function files(id:string,bytes?:ArrayBuffer):Promise<ArrayBuffer>{
  const db=await new Promise<IDBDatabase>((ok,no)=>{
    const open=indexedDB.open(library,1)
    open.onupgradeneeded=()=>open.result.createObjectStore('glb')
    open.onblocked=open.onerror=()=>no(Error('无法使用浏览器存储'))
    open.onsuccess=()=>ok(open.result)
  })
  try{
    return await new Promise<ArrayBuffer>((ok,no)=>{
      const t=db.transaction('glb',bytes?'readwrite':'readonly')
      const store=t.objectStore('glb')
      const r=bytes?store.put(bytes,id):store.get(id)
      t.oncomplete=()=>bytes||r.result instanceof ArrayBuffer?ok(bytes??r.result):no(Error('本机缺少模型，请重新导入'))
      t.onabort=()=>no(Error('浏览器本地空间不足'))
    })
  }finally{db.close()}
}

/** One local store for player and resident bodies. Each request gets a new
 * adapter so two actors never share pose, expression or disposal state. */
export class BodyLibrary implements ModelShelf{
  readonly canImport=!builtIn
  readonly entries:LocalBody[]=[]
  private memory=new Map<string,ArrayBuffer>()
  private changes=0
  get revision(){return this.changes}
  constructor(private shipped?:PackagedModels){
    if(!this.canImport)return
    try{
      const saved=JSON.parse(localStorage.getItem(library)??'[]')
      for(const x of saved)if(x?.stored&&digestId(x.id)&&typeof x.name==='string'&&typeof x.title==='string'&&
        (x.kind==='rigid'||x.kind==='skinned'))this.entries.push(x)
    }catch{}
  }
  readonly api=Object.freeze({
    formats:this.canImport?[...modelFormats]:[],
    list:()=>this.entries.map(({id,name,title,kind,stored})=>({id,name,title,kind,stored})),
    register:async(file:File,companions:readonly File[]=[])=>({...await this.add(file,companions)})
  })
  async add(file:File,companions:readonly File[]=[]):Promise<LocalBody>{
    if(!this.canImport)throw Error('本版本仅使用内置角色')
    const source=selection([file,...companions])
    const bytes=await asGlb(source),adapter=await parseModel(bytes)
    const {kind,title}=adapter
    adapter.dispose?.()
    const id=await hash(bytes)
    const item={id,name:source.root.name.replace(/\.[^.]+$/,'').slice(0,48)||'本地角色',kind,title,stored:false}
    try{await files(id,bytes);item.stored=true}
    catch{this.memory.set(id,bytes)}
    const old=this.entries.findIndex(x=>x.id===id)
    if(old>=0)this.entries.splice(old,1)
    this.entries.unshift(item)
    try{localStorage.setItem(library,JSON.stringify(this.entries.filter(x=>x.stored)))}catch{}
    this.changes++
    return item
  }
  async bytes(id:string){
    if(!this.canImport||!digestId(id))throw Error('模型编号无效')
    const bytes=await (this.memory.get(id)??this.shipped?.(id)??files(id))
    if(await hash(bytes)!==id)throw Error('模型不完整，请重新导入')
    return bytes.slice(0)
  }
  async load(id:string){
    const model=await parseModel(await this.bytes(id))
    const entry=this.entries.find(x=>x.id===id)
    if(entry){entry.kind=model.kind;entry.title=model.title}
    return model
  }
}
