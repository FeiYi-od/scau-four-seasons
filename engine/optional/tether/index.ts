// SPDX-License-Identifier: MIT
import type {ModHost,ModInstance} from '../../src/mods/api'
import {WristDrive} from './driver'

export function activate({world,view,input,notice}:ModHost):ModInstance{
  world.setTether(WristDrive)
  return {
    launch(){
      const attire=world.state.playerPortrait?.attire??view.movementDefault?.attire
      if(!world.tetherReady)world.request({type:'appearance',reel:true,
        ...(!world.state.appearance&&attire&&attire!=='authored'?{outfit:attire}:{})})
      const a=world.actor
      if(a.riding||a.seated||world.passengerSeat||world.binRide?.seat||world.movement?.ridingLocal?.()){
        notice('先下车或起身，再抬头找挂点')
      }else if(a.held||a.device||world.movement?.handsBusy?.()){
        notice('先腾出双手，再抬头找挂点')
      }else{
        notice(view.compact?'抬头找白圈，按住左索或右索':'抬头找白圈，按住鼠标左键或右键')
      }
    },
    status(){
      const a=world.actor
      return {equipped:world.tetherReady,airborne:!!a.flight,
        strands:a.tether?(a.tether.other||a.tether.next?2:1):0}
    },
    dispose(){
      world.setTether()
      input.clearTether()
      view.clearTether()
    }
  }
}
