// SPDX-License-Identifier: MIT
import type {World} from '../kernel/world'
import type {Assets} from './assets'
import type {HUD} from '../ui/hud'
import {openAtelier} from '../ui/atelier'
import {livePortraits} from './portraits'

/** Mount the same panel on top of a paused world or reopen it with an
 * agent's committed changes. No model reads, world swaps or new saves. */
export function attachAtelier(w:World,data:Assets,hud:HUD,playing:()=>boolean){
  const cage=data.atelier,available=!!cage&&w.society.rows.length>0
  let release:(()=>void)|undefined,panel:ReturnType<typeof openAtelier>|undefined
  let generation=0,priorHash=''
  const desk=livePortraits(w,{playing,open,close,changed:id=>{if(panel)panel.refresh(desk.api(id)[0])}})
  function close(){
    if(!release)return
    generation++
    const previous=panel,unlock=release
    panel=release=undefined
    removeEventListener('keydown',escape)
    try{previous?.dispose()}finally{
      unlock()
      if(location.hash==='#atelier'){
        try{history.replaceState(history.state,'',location.pathname+location.search+priorHash)}catch{}
      }
    }
  }
  function escape(e:KeyboardEvent){
    if(e.key==='Escape'&&!e.defaultPrevented&&!e.isComposing&&!e.repeat){e.preventDefault();close()}
  }
  function open(id?:string){
    if(!available)throw Error('这个世界没有可编辑的角色')
    if(playing())throw Error('请先结束回放')
    if(hud.editing&&!panel)throw Error('请先结束拍照')
    if(panel){if(id)panel.select(id);return}
    const ticket=++generation
    release??=hud.lockAtelier()
    try{
      const roster=desk.api()
      const initial=id??roster.find(row=>row.id==='town.qiao')?.id??roster[0].id
      panel=openAtelier({player:data.body,cage,roster,initial,models:hud.view.wardrobe,loadSteps:data.readSteps,
        onApply:desk.onApply,onUndo:desk.onUndo,canUndo:desk.canUndo,
        onClose:()=>{if(ticket===generation)close()}})
      addEventListener('keydown',escape)
    }catch(error){close();throw error}
  }
  if(available){
    hud.phone.studio.hasAtelier=true
    hud.onAtelier=()=>{
      const id=new URLSearchParams(location.search).get('portrait')
      try{open(id&&desk.api(id).length?id:undefined)}
      catch(error){hud.notice(error instanceof Error?error.message:'人物工坊暂时打不开')}
    }
    addEventListener('hashchange',event=>{
      const from=new URL(event.oldURL).hash
      if(location.hash==='#atelier'){priorHash=from;hud.onAtelier?.()}
      else if(from==='#atelier')close()
    })
  }
  return {portraits:desk.api,async motion(){
    if(!data.readSteps)throw Error('这里没有可供预览的动作库')
    open()
    return panel!.openMotion()
  }}
}
