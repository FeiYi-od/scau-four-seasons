// SPDX-License-Identifier: MIT
import {recipes,irises} from '../content/portraitFeatures'
import {lookbook} from '../content/portraitPresets'
import {styles,dyes,isPortraitPatch,resolvePortrait,type Portrait} from '../content/portrait'
import {portraitVariation,type Options} from '../content/portraitVariation'

export type Patch=Partial<Portrait>|null
export type Profile={
  id:string;name:string;authored:Patch;appearance:Portrait;overlay:Patch;active?:boolean;outfit?:string
}
export type Edit={id:string;before:Patch;after:Patch}
type Source='agent'|'player'
type Mode=NonNullable<Parameters<typeof portraitVariation>[2]>
type Host={
  list:()=>Profile[]
  write:(id:string,value:Patch,history:Edit[],source:Source)=>void
  history?:Edit[]
  epoch?:()=>number
  open?:(id?:string)=>void
  close?:()=>void
  changed?:(id:string)=>void
}
export const undoLimit=64
function equal(a:Patch,b:Patch){
  if(!a||!b)return a===b
  return Object.keys(a).length===Object.keys(b).length&&
    (Object.keys(a) as (keyof Portrait)[]).every(k=>a[k]===b[k])
}

/** A shared journal for a live game and a disconnected editor. An undo
 * restores exactly the previous overlay, including keys which were absent.
 * Never roll back a newer edit made by another command or a loaded world. */
export function portraitDesk(host:Host){
  let history=structuredClone(host.history??[]),epoch=host.epoch?.(),busy=false
  const list=(id?:string)=>structuredClone(host.list().filter(row=>id===undefined||row.id===id))
  function person(id:string){
    const row=typeof id==='string'&&list(id)[0]
    if(!row)throw Error('未找到这位角色')
    return row
  }
  function sync(){
    const now=host.epoch?.()
    if(now!==epoch){history=[];epoch=now}
  }
  function preview(id:string,patch:Patch){
    if(patch!==null&&!isPortraitPatch(patch))throw Error('造型参数或范围有误')
    const row=person(id),overlay=patch===null?null:{...row.overlay,...patch}
    return {...row,overlay,appearance:resolvePortrait(row.authored,overlay)}
  }
  function variation(id:string,seed:number,mode:Mode='face',amount=1,options?:Options){
    const row=person(id)
    return {...preview(id,portraitVariation(row.appearance,seed,mode,amount,options,row.outfit)),seed,mode,amount}
  }
  const index=(id?:string)=>{
    sync()
    for(let i=history.length-1;i>=0;i--)if(id===undefined||history[i].id===id)return i
    return -1
  }
  function canUndo(id?:string){
    const last=history[index(id)]
    return !!last&&equal(person(last.id).overlay,last.after)
  }
  function save(id:string,overlay:Patch,edits:Edit[],source:Source){
    if(busy)throw Error('正在保存上一笔造型')
    busy=true
    try{
      host.write(id,structuredClone(overlay),structuredClone(edits),source)
      history=edits
    }finally{busy=false}
    if(source==='agent')host.changed?.(id)
    return person(id)
  }
  function apply(id:string,patch:Patch,source:Source='player'){
    const {overlay:after}=preview(id,patch),row=person(id),before=row.overlay
    if(equal(before,after))return row
    const last=history[index(id)]
    const keep=last&&!equal(before,last.after)?history.filter(h=>h.id!==id):history
    return save(id,after,[...keep,{id,before,after}].slice(-undoLimit),source)
  }
  function undo(id?:string,source:Source='player'){
    const i=index(id),last=history[i]
    if(!last)throw Error('没有可撤回的造型')
    if(!equal(person(last.id).overlay,last.after))throw Error('角色已在别处修改，请重新查看')
    return save(last.id,last.before,history.filter((_,k)=>k!==i),source)
  }
  // Keep the original callable roster API. Candidate generation is pure.
  const api=Object.freeze(Object.assign(list,{
    preview,variation,canUndo,
    features:()=>structuredClone({shapes:recipes,irises}),
    catalogue:()=>structuredClone({styles,dyes,designs:lookbook.map(({id,title,gender,model})=>({id,title,gender,model}))}),
    apply:(id:string,value:Patch)=>apply(id,value,'agent'),
    vary:(id:string,seed:number,mode?:Mode,amount=1,options?:Options)=>apply(id,variation(id,seed,mode,amount,options).appearance,'agent'),
    undo:(id?:string)=>undo(id,'agent'),
    reset:(id:string)=>apply(id,null,'agent'),
    open:(id?:string)=>{if(id!==undefined)person(id);host.open?.(id)},
    close:()=>host.close?.()
  }))
  return {api,onApply:(id:string,value:Portrait|null)=>{apply(id,value)},
    canUndo,onUndo:(id:string)=>undo(id).appearance}
}
