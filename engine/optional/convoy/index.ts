// SPDX-License-Identifier: MIT
// Campus collection and shared bin rides by Qiongkura, scau-wushan #49 / #62.
import type {ModHost,ModInstance} from '../../src/mods/api'
import {installConvoy} from './install'
import './train.css'

export function activate({world:w,view,input,hud,notice}:ModHost):ModInstance{
  const uninstall=installConvoy(w)
  let arriving=false
  const use=()=>input.usingPad?'按 Y':view.compact?'点按':'按 E'
  view.showTow(true)
  return {
    launch(){
      if(w.binRide?.seat){
        if(hud.guided)notice(view.compact?'点「钻出垃圾桶」回到地面':use()+'钻出垃圾桶')
        return
      }
      if(w.actor.riding||w.movement?.ridingLocal?.()||w.actor.seated||w.passengerSeat){
        notice('下车或起身后再去清运点')
        return
      }
      w.request({type:'travel',id:'clean.start'})
      arriving=true
    },
    afterStep(events){
      // Only an explicit launch gets this hint. Leave a failed trip's
      // original notice intact, including when the landing is obstructed.
      if(!arriving)return
      arriving=false
      if(!events.some(e=>e.type==='actor.travelled'&&e.target==='clean.start'))return
      if(w.actor.held)notice('先放下手里的物品，再上车或钻桶')
      else if(!hud.guided)return
      else if(w.binRide?.shared)notice('走到车边或空桶旁，'+use()+'上车或钻桶')
      else if(w.availableRide()?.id==='clean.mint')
        notice(input.usingPad?'按 Y 骑上青柠车':view.compact?'点按上车，再点「接桶」':'按 E 上车，再按 T 开始接桶')
      else notice('靠近停稳的分类桶，'+use()+'钻进去')
    },
    status(){
      const c=w.state.collection!
      return {enabled:!!c.enabled,driver:c.owner,passenger:w.binRide?.seat?.id,place:w.binRide?.place,
        nearby:w.binRide?.target(),train:c.train.slice(),queued:c.pending.slice(),
        tipped:Object.keys(c.bins).filter(id=>c.bins[id].down),shared:!!w.binRide?.shared}
    },
    dispose(){uninstall();view.showTow(false)}
  }
}
