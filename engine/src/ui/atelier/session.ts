// SPDX-License-Identifier: MIT
import type {Profile} from '../../authoring/portraitDesk'
import {resolvePortrait,isPortraitPatch,type Portrait} from '../../content/portrait'
import {regions,portraitVariation,type VariationMode} from '../../content/portraitVariation'
import type {Axis} from './catalogue'

export interface Settings{
  models?:import('../../app/bodyLibrary').ModelShelf
  roster:Profile[]
  initial?:string
  onApply:(id:string,appearance:Portrait|null)=>void
  onClose?:()=>void
  onUndo?:(id:string)=>Portrait
  canUndo?:(id:string)=>boolean
}
export function equal(a:Portrait,b:Portrait){
  return (Object.keys(a) as (keyof Portrait)[]).every(k=>a[k]===b[k])
}
interface Item{
  p:Portrait
  undo:Portrait[]
  redo:Portrait[]
  saved:Portrait
  down?:Portrait
}
/** Each person keeps a private draft. A drag is one reversible edit.
 * Writes only happen at Apply. Ctrl-Z after a successful write is a
 * selective undo of that actor and respects the host journal. */
export function session(o:Settings){
  const people=o.roster
  if(!people.length)throw Error('没有可用的人物')
  const items=people.map((row):Item=>({p:{...row.appearance},undo:[],redo:[],saved:{...row.appearance}}))
  let at=Math.max(0,people.findIndex(r=>r.id===o.initial))
  const row=()=>people[at]
  const draft=()=>items[at]
  const origin=()=>resolvePortrait(row().authored)
  const changed=()=>!equal(draft().p,draft().saved)
  function begin(){
    const item=draft()
    item.down??=item.p
  }
  function end(){
    const item=draft()
    if(!item.down)return
    if(!equal(item.p,item.down)){
      item.undo.push(item.down)
      if(item.undo.length>72)item.undo.shift()
      item.redo=[]
    }
    item.down=undefined
  }
  /** Rebase local sliders onto the committed Agent edit. Keep only the
   * fields a person actually touched. On a shared field, preserve both
   * states for comparison until Apply or undo. Never reset another actor. */
  function refresh(profile:Profile){
    const i=people.findIndex(person=>person.id===profile.id)
    if(i<0)throw Error('未找到这位角色')
    const item=items[i],old=item.saved,next=profile.appearance
    let conflict=false
    const rebase=(snapshot:Portrait,live=false)=>{
      const result={...next}
      for(const k of Object.keys(old) as (keyof Portrait)[]){
        if(snapshot[k]===old[k])continue
        if(live&&next[k]!==old[k]&&snapshot[k]!==next[k])conflict=true
        Object.assign(result,{[k]:snapshot[k]})
      }
      return result
    }
    people[i]=profile
    item.p=rebase(item.p,true)
    if(item.down)item.down=rebase(item.down)
    item.undo=item.undo.map(state=>rebase(state))
    item.redo=item.redo.map(state=>rebase(state))
    item.saved={...next}
    return {active:i===at,conflict}
  }
  function set(value:Partial<Portrait>,drag=false){
    if(!isPortraitPatch(value))throw Error('造型参数超出范围')
    const item=draft()
    begin()
    item.p={...item.p,...value}
    if(!drag)end()
  }
  function adopt(p:Portrait,redo:Portrait[]=[]){
    if(!isPortraitPatch(p))throw Error('无效的造型')
    const current=draft()
    current.saved=current.p={...p}
    current.undo=[];current.redo=redo;current.down=undefined
  }
  function original(){
    end();set(origin())
  }
  function apply(){
    end()
    const item=draft(),p={...item.p}
    if(!changed())return
    o.onApply(row().id,equal(p,origin())?null:p)
    adopt(p)
  }
  function undo(){
    end()
    const d=draft(),v=d.undo.pop()
    if(v){d.redo.push(d.p);d.p=v;return}
    const id=row().id
    if(o.canUndo?.(id)&&o.onUndo){
      const saved=d.saved
      // Crossing a saved edit must retain the newer drafts already undone.
      // Redo previews them in order; only Apply writes the chosen draft.
      adopt(o.onUndo(id),d.redo)
      d.redo.push(saved)
    }
  }
  function redo(){
    end()
    const d=draft(),v=d.redo.pop()
    if(v){d.undo.push(d.p);d.p=v}
  }
  function restore(keys:(keyof Portrait)[]){
    const p=origin()
    set(Object.fromEntries(keys.map(k=>[k,p[k]])) as Partial<Portrait>)
  }
  function base(look:Portrait['look']){
    const p=resolvePortrait({look}),patch:Partial<Portrait>={look}
    for(const k of [...regions.bone,...regions.upper,...regions.lower,...regions.ears,...regions.nose])patch[k]=p[k]
    set(patch)
  }
  return {
    row,refresh,original,origin,changed,undo,redo,apply,begin,end,set,restore,base,
    swap(i:number){end();at=(i+people.length)%people.length},
    canUndo:()=>!!draft().undo.length||!!o.canUndo?.(row().id),
    canRedo:()=>!!draft().redo.length,
    pending:()=>items.filter(d=>!equal(d.p,d.saved)).length,
    get index(){return at},get p(){return draft().p},get saved(){return draft().saved},
    assign(key:Axis,value:number){set({[key]:value},true)},
    vary(mode:VariationMode,seed:number,amount:number){set(portraitVariation(draft().p,seed,mode,amount))},
    export(){return JSON.stringify({schema:1,id:row().id,appearance:draft().p},null,2)+'\n'},
    import(text:string){
      if(text.length>32768)throw Error('造型文件过大')
      let data:unknown
      try{data=JSON.parse(text)}catch{throw Error('请导入 JSON 造型文件')}
      if(!data||typeof data!=='object'||Array.isArray(data)||!('schema' in data)||data.schema!==1||
        !('id' in data)||typeof data.id!=='string'||!('appearance' in data)||!isPortraitPatch(data.appearance)||
        Object.keys(data).some(k=>!['schema','id','appearance'].includes(k)))throw Error('请检查造型文件的版本和参数')
      // Cross-character import is deliberate; the file never selects
      // the target. The player can undo it before deciding to commit.
      set(data.appearance)
    }
  }
}
