// SPDX-License-Identifier: MIT
import {type Persona,initialPersona,validPersona,masked} from '../systems/persona'
import {BodyLibrary,type LocalBody,type PackagedModels} from './bodyLibrary'
export type {LocalBody} from './bodyLibrary'
import type {createAvatar} from '../view/avatar'
import {Dressing,type Catalogue,type Cast} from '../view/art/cast'

declare const __BUILTIN_AVATARS__:boolean
const builtIn=typeof __BUILTIN_AVATARS__!=='undefined'&&__BUILTIN_AVATARS__
export type Avatar=ReturnType<typeof createAvatar>
const identity='wushan.appearance.1'
export function personalStyle(cast?:Catalogue):Persona|undefined{
  try{
    const value=JSON.parse(localStorage.getItem(identity)??'null')
    if(validPersona(value)&&(!builtIn||value.model!=='custom'||cast?.some(row=>row.clothes.some(o=>o.asset===value.asset))))return value
  }catch{}
}
export function keepStyle(value:Persona){
  try{localStorage.setItem(identity,JSON.stringify(value))}catch{}
}
/** The shared renderer only ever holds one custom body plus the explicitly
 * opened fitting room. Late file reads cannot take over a newer selection. */
export function dress(player:Avatar,p:Persona){
  player.setOutfit(p.outfit,p);player.setModel(p.model)
  player.setLine(p.reel)
  player.setMask(masked(p),p.maskStyle)
}
export class Wardrobe extends BodyLibrary{
  private current?:Persona
  private generation=0
  private loaded?:string
  private loading?:string
  private notice=''
  private dressing:Dressing
  constructor(private player:Avatar,readonly body:ArrayBuffer,readonly cast?:Cast,shipped?:PackagedModels){
    super(shipped)
    // Finish an asynchronous selection on whichever rig now has control.
    this.dressing=new Dressing(body=>this.player.mountModel(body),this.cast,id=>this.load(id))
  }
  follow(player:Avatar){
    if(player===this.player)return
    const attachment=this.player.detachModel()
    this.player=player
    if(attachment)player.mountModel(attachment)
    if(this.current) dress(player,this.current)
  }
  rack(actor:Avatar){
    return new Dressing(body=>actor.mountModel(body),this.cast,id=>this.load(id))
  }
  inspect(){
    return {active:this.loaded??null,waiting:this.loading??null,warning:this.notice,
      kind:this.cast?.find(this.loaded)?'skinned':this.entries.find(x=>x.id===this.loaded)?.kind}
  }
  override async add(file:File,companions:readonly File[]=[]):Promise<LocalBody>{
    const item=await super.add(file,companions)
    if(this.notice)this.current=undefined
    return item
  }
  // A reduced distribution can resume a save from the full catalogue.
  // Keep the original digest in simulation and storage. Only the visible
  // rig falls back, including when another local body was already mounted.
  private fallback(value:Persona){
    void this.dressing.select()
    this.loaded=undefined
    this.notice='该版本或本机缺少已选角色，暂用内置学生。'
    dress(this.player,{model:'human',outfit:value.outfit,reel:value.reel})
  }
  sync(value:Persona=initialPersona){
    const old=this.current
    if(old===value||old&&old.model===value.model&&old.reel===value.reel&&old.mask===value.mask&&old.maskStyle===value.maskStyle&&old.outfit===value.outfit&&old.headwear===value.headwear&&old.headColor===value.headColor&&old.pinSide===value.pinSide&&old.bottom===value.bottom&&old.shoes===value.shoes&&old.asset===value.asset)return
    this.current=value
    const target=this.cast?.find(value.asset)
    const id=this.canImport||target?value.asset:undefined
    if(this.loading===id&&id)return
    const request=++this.generation
    this.notice=''
    if(!id&&value.model==='custom'&&!this.cast){
      this.loading=undefined
      return this.fallback(value)
    }
    if(id!==this.loaded||this.loading!==undefined){
      this.loading=id
      const mounted=this.dressing.select(id)
      if(!id)this.loaded=undefined
      else{
        mounted.then(selected=>{
          if(!selected||request!==this.generation||this.current?.asset!==id)return
          this.loaded=id;this.loading=undefined
          dress(this.player,this.current)
        }).catch(()=>{
          if(request!==this.generation)return
          this.loading=undefined
          if(!this.cast&&this.current?.asset===id)return this.fallback(this.current)
          this.notice=target?'未能载入角色，请重新选择。':'此设备缺少已选模型，请重新导入。'
        })
        return
      }
    }
    dress(this.player,value)
  }
}
