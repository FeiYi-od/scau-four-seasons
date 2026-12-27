// SPDX-License-Identifier: MIT
import type {ModHost,ModInstance} from '../../src/mods/api'
import {WristDrive} from './driver'
import {cableState,wrist,type Wrist} from '../../src/systems/tether'
import './reel.css'

export function activate({world,view,input,hud,notice}:ModHost):ModInstance{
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
      }else if(hud.guided){
        notice(view.compact?'抬头找白圈，按住左索或右索':'抬头找白圈，按住鼠标左键或右键')
      }
    },
    status(){
      const a=world.actor,t=a.tether
      const hands:Partial<Record<Wrist,{state:ReturnType<typeof cableState>,length:number,host:string}>>={}
      for(const line of [t,t?.other??t?.next]){
        if(line)hands[wrist(line)]={state:cableState(line,world.state.tick),length:line.length,host:line.host}
      }
      return {equipped:world.tetherReady,airborne:!!a.flight,strands:Object.keys(hands).length,hands}
    },
    dispose(){
      world.setTether()
      input.clearTether()
      view.clearTether()
    }
  }
}
