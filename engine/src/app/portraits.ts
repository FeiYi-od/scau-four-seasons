// SPDX-License-Identifier: MIT
import type {World} from '../kernel/world'
import {portraitDesk} from '../authoring/portraitDesk'
import {roster} from '../systems/community/portraits'
import {residentKit} from '../view/courtKit'

const reasons:Record<string,string>={
  'portrait-busy':'角色正在做动作，暂时不能调整身高',
  'portrait-blocked':'这里的净高不足，请让角色走到开阔处再调整身高',
  'not-a-resident':'未找到这位角色'
}

/** The workshop pauses real time. An explicit application, including undo,
 * uses one ordinary recorded command tick. Sliders and seeds never step. */
export function livePortraits(w:World,room?:{
  playing:()=>boolean;open?:(id?:string)=>void;close?:()=>void;changed?:(id:string)=>void
}){
  return portraitDesk({
    ...room,epoch:()=>w.events.epoch,
    list:()=>roster(w).map(row=>{
      const resident=w.defs.get(row.id)!.resident!
      // A referee's field uniform belongs to the match, not the fitting room.
      const {outfit,face}=resident
      return {...row,authored:resident.appearance?row.authored:null,
        outfit:residentKit({outfit,face},!!(row.overlay||resident.appearance))}
    }),
    write(id,appearance,_history,source){
      if(room?.playing())throw Error('请先结束回放')
      if(w.pendingCommands.some(q=>q.cmd.type==='portrait'&&q.cmd.id===id))
        throw Error('角色还有待处理的变更，请先返回游戏')
      const batch=w.run({type:'portrait',id,appearance,replace:true},source)
      if(!batch.some(f=>f.type==='portrait.changed'&&f.subject===id)){
        const reason=batch.find(f=>f.type==='command.rejected'&&f.target===id&&f.data?.cmd==='portrait')?.data?.reason
        throw Error(reasons[String(reason)]??'尚未应用这次造型')
      }
    }
  })
}
