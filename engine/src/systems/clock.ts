// SPDX-License-Identifier: MIT
// This clock advances on authoritative ticks. It never changes the physics dt,
// the duration of a timed activity, or the input / replay timebase.
import type {Pack} from '../content/schema'
import type {Climate,Weather} from './weather'

export type ClimatePlan=NonNullable<NonNullable<Pack['sky']>['cycle']>
export const paces=['normal','fast','paused'] as const
export type Pace=typeof paces[number]
export const isPace=(v:unknown):v is Pace=>paces.some(p=>p===v)
export type Cycle={
  pace:Pace;day:number;elapsed:number;phase:number
  holdTime:boolean;holdWeather:boolean
}
export const startCycle=():Cycle=>({pace:'normal',day:0,elapsed:0,phase:0,holdTime:false,holdWeather:false})
export function validCycle(c:Cycle|undefined,plan:ClimatePlan|undefined,hz:number){
  if(!plan)return c===undefined
  return !!c&&isPace(c.pace)&&Number.isSafeInteger(c.day)&&c.day>=0&&c.day<1e10&&
    Number.isInteger(c.phase)&&c.phase>=0&&c.phase<plan.forecast.length&&
    Number.isInteger(c.elapsed)&&c.elapsed>=0&&c.elapsed<plan.forecast[c.phase].seconds*hz&&
    typeof c.holdTime==='boolean'&&typeof c.holdWeather==='boolean'
}
export function selectPace(c:Cycle,plan:ClimatePlan,mode:Climate,pace:Pace){
  c.pace=pace
  if(pace==='paused')return
  // A manual weather pick starts a new interval. Otherwise changing the
  // speed preserves the exact point in the forecast, including before rain.
  if(c.holdWeather){
    const index=plan.forecast.findIndex(f=>f.mode===mode)
    if(index!==-1)c.phase=index
    c.elapsed=0
  }
  c.holdTime=c.holdWeather=false
}
export function forecast(c:Cycle,plan:ClimatePlan,hz:number){
  if(c.pace==='paused'||c.holdWeather)return null
  const left=plan.forecast[c.phase].seconds*hz-c.elapsed
  return {mode:plan.forecast[(c.phase+1)%plan.forecast.length].mode,
    seconds:Math.ceil(left/hz/(c.pace==='fast'?3:1))}
}
export function tickSky(s:{hour:number;weather:Weather},plan:ClimatePlan,hz:number){
  const c=s.weather.cycle!
  if(c.pace==='paused')return
  const fast=c.pace==='fast'
  if(!c.holdTime){
    // Snap only at hour boundaries to avoid losing one tick per day to FP drift.
    let hour=s.hour+(fast?144:24)/(plan.daySeconds*hz)
    if(Math.abs(hour-Math.round(hour))<1e-9)hour=Math.round(hour)
    if(hour>=24){hour-=24;c.day++}
    s.hour=hour
  }
  if(!c.holdWeather){
    c.elapsed+=fast?3:1
    const span=plan.forecast[c.phase].seconds*hz
    if(c.elapsed>=span){
      c.elapsed-=span
      c.phase=(c.phase+1)%plan.forecast.length
      const next=plan.forecast[c.phase].mode
      if(next!==s.weather.mode)return {mode:next,seconds:plan.transitionSeconds/(fast?3:1)}
    }
  }
}
