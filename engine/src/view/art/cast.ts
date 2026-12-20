// SPDX-License-Identifier: MIT
import {importModel} from '../avatar/import'
import {clothLight} from './clothLight'
import {wardrobe,type Wearable} from '../avatar/wardrobe'
import type {ModelAdapter} from '../avatar/identity'

import type {Catalogue,Character,Layer} from '../../systems/characterDirectory'
export type {Catalogue,Character,Layer} from '../../systems/characterDirectory'
export type Appearance=Readonly<{actor:Character;look:Layer}>
type Read=(path:string,signal?:AbortSignal)=>Promise<ArrayBuffer>
type Parse=(bytes:ArrayBuffer)=>Promise<ModelAdapter>

/** Sources are fetched with the same digest checks and cancellation as
 * other game assets. Only immutable bytes are shared. Each performance
 * owns its pose, gaze, material, visibility state and disposal. */
export class Cast{
  private index=new Map<string,Appearance>()
  private cache=new Map<string,ArrayBuffer>()
  private used=0
  private inflight=new Set<Promise<unknown>>()
  private visible=new Set<Wearable>()
  constructor(readonly list:Catalogue,private read:Read,private budget=16*1024**2,private parse:Parse=importModel){
    if(!Number.isSafeInteger(budget)||budget<0)throw Error('角色缓存预算无效')
    for(const actor of list)for(const look of actor.clothes){
      if(this.index.has(look.asset))throw Error('服装标识重复')
      this.index.set(look.asset,{actor,look})
    }
  }
  find(key?:string){return key?this.index.get(key):undefined}
  private async obtain(path:string,signal?:AbortSignal){
    signal?.throwIfAborted()
    const cached=this.cache.get(path)
    if(cached){this.cache.delete(path);this.cache.set(path,cached);return cached}
    const bytes=await this.read(path,signal)
    signal?.throwIfAborted()
    if(bytes.byteLength<=this.budget&&!this.cache.has(path)){
      while(this.used+bytes.byteLength>this.budget){
        const first=this.cache.keys().next().value!
        this.used-=this.cache.get(first)!.byteLength
        this.cache.delete(first)
      }
      this.cache.set(path,bytes)
      this.used+=bytes.byteLength
    }
    return bytes
  }
  private watch<T>(job:Promise<T>){
    this.inflight.add(job)
    const clear=()=>this.inflight.delete(job)
    job.then(clear,clear)
    return job
  }
  async settle(){while(this.inflight.size)await Promise.allSettled(this.inflight)}
  inspect(){return {waiting:this.inflight.size,bytes:this.used,loaded:[...this.visible].map(s=>({
    actor:s.appearance.actor,look:s.current,head:s.appearance.identity.head
  }))}}
  open(target:Appearance,signal?:AbortSignal){return this.watch(this.make(target,signal))}
  private async make(target:Appearance,signal?:AbortSignal){
    const {actor,look}=target
    const bytes=await this.obtain(actor.body,signal)
    signal?.throwIfAborted()
    const model=await this.parse(bytes)
    let suit:Wearable|undefined
    try{
      signal?.throwIfAborted()
      const spec=model.appearance
      if(!spec||spec.actor!==actor.id||spec.master!==actor.master||spec.identity.head!==actor.head||
        spec.outfit!==actor.clothes[0].id||spec.height!==actor.height)throw Error('人物和当前资产目录不匹配')
      clothLight(model.root)
      suit=wardrobe(model)
      if(look.path)await this.add(suit,target,signal)
      signal?.throwIfAborted()
      if(!suit.wear(look.id))throw Error('未找到预定服装')
      const release=suit.dispose!
      const instance=suit
      instance.dispose=()=>{this.visible.delete(instance);release()}
      this.visible.add(instance)
      return suit
    }catch(error){(suit??model).dispose?.();throw error}
  }
  prepare(suit:Wearable,target:Appearance,signal?:AbortSignal){
    return this.watch(this.add(suit,target,signal))
  }
  private async add(suit:Wearable,{actor,look}:Appearance,signal?:AbortSignal){
    if(suit.appearance.actor!==actor.id||suit.appearance.master!==actor.master)throw Error('角色不匹配')
    signal?.throwIfAborted()
    if(suit.options().includes(look.id))return
    if(!look.path)throw Error('这件外衣缺少来源')
    const bytes=await this.obtain(look.path,signal)
    signal?.throwIfAborted()
    const item=await this.parse(bytes)
    try{
      signal?.throwIfAborted()
      if(item.appearance?.outfit!==look.id)throw Error('外衣与当前目录不匹配')
      if(suit.options().includes(look.id)){item.dispose?.();return}
      clothLight(item.root)
      suit.attach(item)
    }catch(error){item.dispose?.();throw error}
  }
}

/** Each live actor / fitting viewport owns one rack. New requests cancel
 * earlier requests, including during decoding. The old look remains intact
 * until we have verified and mounted its replacement. */
export class Dressing{
  private pending?:AbortController
  private value?:Wearable
  constructor(private apply:(body:ModelAdapter|null)=>void,private cast?:Cast,
    private local?:(key:string)=>Promise<ModelAdapter>){}
  private key?:string
  get current(){return this.value}
  select(key?:string):Promise<boolean>{
    this.pending?.abort()
    this.pending=undefined
    if(this.key===key)return Promise.resolve(true)
    if(!key){
      this.key=undefined;this.value=undefined;this.apply(null)
      return Promise.resolve(true)
    }
    const request=this.pending=new AbortController()
    const target=this.cast?.find(key)
    const active=this.value
    if(this.cast&&target&&active&&target.actor.id===active.appearance.actor){
      const finish=()=>{
        if(request.signal.aborted)return false
        const previous=active.current
        if(!active.wear(target.look.id))throw Error('换装失败')
        // Keep the previous jacket for comparisons, but do not retain a
        // whole season of decoded textures after browsing a long catalogue.
        for(const id of active.options().slice(1)){
          if(id!==active.current&&id!==previous)active.release(id)
        }
        this.key=key
        return true
      }
      if(active.options().includes(target.look.id))return Promise.resolve(finish())
      return this.cast.prepare(active,target,request.signal).then(finish,e=>{if(request.signal.aborted)return false;throw e})
    }
    const replace=(model:ModelAdapter)=>{
      if(request.signal.aborted){model.dispose?.();return false}
      this.value=target?model as Wearable:undefined
      this.key=key
      this.apply(model)
      return true
    }
    const load=target?this.cast!.open(target,request.signal):this.local?.(key)
    if(!load)return Promise.reject(Error('找不到该角色'))
    return load.then(replace,e=>{if(request.signal.aborted)return false;throw e})
  }
  stop(){this.pending?.abort();this.pending=undefined}
}
