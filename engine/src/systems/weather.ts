// SPDX-License-Identifier: MIT
// Only the simulation writes these values. A renderer may skip any number of
// frames without changing braking, cover, wetness or the event timeline.
export const climates=['clear','overcast','rain','mist'] as const
export type Climate=typeof climates[number]
export const seasons=['spring','summer','autumn','winter'] as const
export type Season=typeof seasons[number]
export const isSeason=(v:unknown):v is Season=>seasons.some(x=>x===v)
export type Weather={
  cycle?:import('./clock').Cycle
  season?:Season
  mode:Climate;cloud:number;rain:number;mist:number;wet:number
  covered:boolean;remaining:number;cause?:number;depth?:number
}
export const isClimate=(v:unknown):v is Climate=>climates.some(x=>x===v)
const target:Record<Climate,[number,number,number]>={
  clear:[0,0,0],overcast:[.86,0,.08],rain:[1,1,.22],mist:[.31,0,1]
}
export const fairWeather=():Weather=>({season:'spring',mode:'clear',cloud:0,rain:0,mist:0,wet:0,covered:false,remaining:0})
export function validWeather(w:Weather,seq:number,hz:number){
  return !!w&&(w.season===undefined||isSeason(w.season))&&isClimate(w.mode)&&[w.cloud,w.rain,w.mist,w.wet].every(v=>Number.isFinite(v)&&v>=0&&v<=1)&&
    typeof w.covered==='boolean'&&Number.isInteger(w.remaining)&&w.remaining>=0&&w.remaining<=hz*60&&
    (w.cause===undefined||Number.isSafeInteger(w.cause)&&w.cause>0&&w.cause<=seq)&&
    (w.depth===undefined||Number.isInteger(w.depth)&&w.depth>=0&&w.depth<=16)&&
    (w.remaining>0?w.cause!==undefined:target[w.mode].every((v,i)=>v===[w.cloud,w.rain,w.mist][i]))
}
export function advanceWeather(w:Weather,dt:number){
  const moving=w.cycle?.pace!=='paused'||w.cycle.holdWeather
  const finish=moving&&w.remaining===1
  if(w.remaining&&moving){
    const [cloud,rain,mist]=target[w.mode]
    // Retarget from the current mixture, even midway through a shower.
    w.cloud=finish?cloud:w.cloud+(cloud-w.cloud)/w.remaining
    w.rain=finish?rain:w.rain+(rain-w.rain)/w.remaining
    w.mist=finish?mist:w.mist+(mist-w.mist)/w.remaining
    w.remaining--
  }
  // The road takes longer to dry under overcast skies. Outside wetness
  // persists when entering a dry interior. Units here are simulated seconds.
  w.wet=Math.max(0,Math.min(1,w.wet+dt*(w.rain/6-(1-w.rain)*(1-w.cloud*.66)/36)))
  return finish
}
export const tractionLoss=(w:Weather)=>w.covered?0:w.wet
