// SPDX-License-Identifier: MIT
// Only the player's choices go to storage. A session always gets its bus,
// actor and parking coordinates from this copy of the campus.
import {pilot} from 'ws/systems/cabin'
import {vehicleFoot,vehicleQ} from 'ws/systems/riding'
import {face} from 'ws/systems/facing'
import {rest} from 'ws/kernel/protocol'
import {bus} from './cabin'

const storageKey='night04.shuttle'
export type Receipt={stop:number,picks:string,photo:boolean}

export function decodeReceipt(raw:string|null):Receipt|null{
  if(!raw)return null
  const record=/^04\.1:([1-4]):([01]):(0[01]?0?|)$/.exec(raw)
  if(!record)return null
  const stop=+record[1],picks=record[3]
  // Stop one and three end the route immediately on a wrong boarding.
  // The only two live branches differ by the rider at stop two.
  if(picks.length>stop||picks.length<stop-1)return null
  return {stop,picks,photo:record[2]==='1'}
}
export function ticket(){
  try{return decodeReceipt(localStorage.getItem(storageKey))}catch{return null}
}
export function stampTicket(stop:number,picks:string,photo:boolean){
  const value='04.1:'+stop+':'+Number(photo)+':'+picks
  if(!decodeReceipt(value))return false
  try{localStorage.setItem(storageKey,value);return true}catch{return false}
}
export function putAway(){
  try{localStorage.removeItem(storageKey)}catch{}
}
export function shiftState(receipt:Receipt){
  const {stop,picks,photo}=receipt
  return {pending:stop>picks.length,entry:picks.length,clue:photo,girlOn:picks[1]==='1',
    wrong:picks[1]==='0'?1:0,past:stop>=2}
}
export function shiftLabel(stops,receipt:Receipt){
  const i=receipt.stop
  return stops[i].name+(receipt.picks.length===i?' → '+stops[i+1].name:'　待开门')
}

export function parkAtStop(opening,stops,spec,receipt:Receipt){
  const stop=stops[receipt.stop],p=stop.at.slice()
  const [x,z]=stop.via[0],yaw=stop.turnback??Math.atan2(p[0]-x,p[2]-z)
  const parked=structuredClone(opening)
  const v=parked.state.vehicles[bus],a=parked.state.actor
  Object.assign(v,{speed:0,steer:0,yaw,pitch:0,roll:0})
  delete v.service;delete v.coast;delete v.axles;delete v.springs
  Object.assign(parked.objects[bus],{p,q:vehicleQ(yaw,0,0),v:[0,0,0],spin:[0,0,0]})
  const driver=pilot(vehicleFoot(p,spec,yaw,0,0),spec,v)
  Object.assign(a,{p:driver,v:[0,0,0],yaw,pitch:-.13,facing:face(yaw),riding:bus,motion:rest(),grounded:true})
  return parked
}
