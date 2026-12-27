// SPDX-License-Identifier: MIT
// Qiongkura, scau-wushan #49 / #62. One set of hooks per world, never global.
import type {World} from '../../src/kernel/world'
import {BinRide} from '../../src/systems/binRide'
import {binPose} from '../../src/view/vehicle/binPose'
import {BinTrain} from '../../src/online/binTrain'
import {advanceCollection,detachForRecovery,fallenInReach,liftBins,tipLimit,toggleTow,tooClose,unload} from './dispatch'

function hooks(w:World){
  return {token:Symbol(),fork:installConvoy,Train:BinTrain,binRide:new BinRide(w),binPose,advanceCollection,detachForRecovery,
    fallenInReach,liftBins,tipLimit,toggleTow,tooClose,unload}
}
export type Convoy=ReturnType<typeof hooks>
export function installConvoy(w:World):()=>void{
  if(!w.state.collection)throw Error('此场地没有清运点')
  const active=hooks(w)
  w.setConvoy(active)
  return ()=>{if(w.convoy===active)w.setConvoy()}
}
