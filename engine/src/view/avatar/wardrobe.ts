// SPDX-License-Identifier: MIT
import {Group} from 'three'
import type {BodyRig,ModelAdapter} from './identity'

const parts=['head','hand.R','hand.L','lower'] as const
export type WardrobeInfo=Readonly<{
  fit:'campus-a1';part:'body'|'outer';actor:string;outfit:string
  height:number;master:string;identity:Record<typeof parts[number]|'outer',string>
  seamEdges:number;matchedEdges:number
}>
const valid=(x:unknown)=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x)
export function checkWardrobe(input:unknown):WardrobeInfo|undefined{
  if(!input||typeof input!=='object'||!('part' in input))return
  const q=input as WardrobeInfo
  if(q.fit!=='campus-a1')return
  if(!['body','outer'].includes(q.part)||!valid(q.master)||
    !(q.height>=.3&&q.height<=4&&Number.isFinite(q.height))||
    ![q.actor,q.outfit].every(s=>typeof s==='string'&&/^[a-z][a-z0-9._-]{0,79}$/.test(s))||
    ![...parts,'outer' as const].every(p=>valid(q.identity?.[p]))||
    !Number.isSafeInteger(q.seamEdges)||q.seamEdges<=0||q.matchedEdges!==q.seamEdges)
    throw Error('角色的分件信息不完整')
  return q
}

export type Wearable=ModelAdapter&{
  readonly appearance:WardrobeInfo
  readonly current:string
  options():string[]
  attach(item:ModelAdapter):void
  wear(id:string):boolean
  release(id:string):boolean
}

/** Ownership transfers only after a successful attach. The same renderer
 * can drive a player, a resident or the offline fitting room. Swapping a
 * sleeve never restarts the animation, image decoding or the physics step. */
export function wardrobe(body:ModelAdapter):Wearable{
  const spec=checkWardrobe(body.appearance)
  const outer=body.root.getObjectByName('outer')
  if(!spec||spec.part!=='body'||!outer||body.kind!=='skinned')throw Error('缺少角色本体或可换外衣')
  const root=new Group()
  root.name='wardrobe:'+spec.actor
  root.add(body.root)
  const items=new Map<string,ModelAdapter>()
  let current=spec.outfit,rig:BodyRig|undefined,near=false,disposed=false
  const check=()=>{if(disposed)throw Error('角色已卸载')}
  const wear=(id:string)=>{
    check()
    if(id!==spec.outfit&&!items.has(id))return false
    if(current===id)return true
    const previous=items.get(current),next=items.get(id)
    if(next&&rig)next.update?.(rig)
    next?.firstPerson?.(near)
    if(previous)previous.root.visible=false
    if(next)next.root.visible=true
    outer.visible=!next
    current=id
    return true
  }
  return {
    root,title:body.title,kind:'skinned',appearance:spec,warnings:body.warnings,
    get current(){return current},
    options(){return [spec.outfit,...items.keys()]},
    attach(item){
      check()
      const p=checkWardrobe(item.appearance)
      if(!p||p.part!=='outer'||p.master!==spec.master||p.actor!==spec.actor||
        p.height!==spec.height||p.seamEdges!==spec.seamEdges||!parts.every(k=>p.identity[k]===spec.identity[k])||
        p.outfit===spec.outfit||p.identity.outer===spec.identity.outer||item.kind!=='skinned'||item.root.children.length!==1||item.root.children[0].name!=='outer')
        throw Error('这件外衣与当前角色的骨架或接缝不兼容')
      if(items.has(p.outfit)||item.root.parent)throw Error('外衣已经装入')
      item.root.visible=false
      root.add(item.root)
      items.set(p.outfit,item)
    },
    wear,
    release(id){
      check()
      const item=items.get(id)
      if(!item)return false
      if(current===id)wear(spec.outfit)
      items.delete(id);item.root.removeFromParent();item.dispose?.()
      return true
    },
    update(r){rig=r;body.update?.(r);items.get(current)?.update?.(r)},
    firstPerson(value){near=value;body.firstPerson?.(value);items.get(current)?.firstPerson?.(value)},
    setExpression(state){body.setExpression?.(state)},
    dispose(){
      if(disposed)return
      disposed=true
      root.removeFromParent()
      for(const obj of [body,...items.values()]){obj.root.removeFromParent();obj.dispose?.()}
      items.clear();rig=undefined
    }
  }
}
