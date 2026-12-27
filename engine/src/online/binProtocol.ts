// SPDX-License-Identifier: MIT
// Qiongkura #62. Wire validation stays independent of the optional client renderer
// and the server's plaza roster. Changing the roster requires a protocol revision.
import type {BinSample,RoomFrame} from './types'
import {validVehicle} from './vehicles'

export const binCount=8
export const isBin=(n:unknown):n is number=>typeof n==='number'&&Number.isInteger(n)&&n>=0&&n<binCount
export function validSamples(samples:unknown):samples is BinSample[]{
  if(!Array.isArray(samples)||samples.length>binCount)return false
  const seen=new Set<number>()
  for(const row of samples){
    if(!Array.isArray(row)||row.length!==9||![...row].every(Number.isSafeInteger))return false
    const [n,x,y,z,yaw,pitch,roll,down,order]=row
    if(!isBin(n)||seen.has(n)||Math.max(Math.abs(x),Math.abs(y),Math.abs(z))>5000000||
      Math.abs(yaw)>3143||Math.abs(pitch)>801||Math.abs(roll)>1572||Math.abs(down)>1||order<0||order>binCount)return false
    seen.add(n)
  }
  return true
}
export function validBins(f:RoomFrame){
  if(f.bins===undefined)return true
  if(!Array.isArray(f.bins)||f.bins.length>binCount||!validSamples(f.bins.map(b=>b?.pose)))return false
  const used=new Set(f.vehicles?.flatMap(v=>[v.driver,...v.passengers]))
  const hosts=new Set(f.vehicles?.map(v=>v.driver)),cars=new Set(f.vehicles?.map(v=>v.id))
  for(const {parked,pose,driver} of f.bins)if(parked!==undefined){
    if(!driver||used.has(driver)||pose[8]!==1||!validVehicle(parked)||parked.speed!==0||cars.has(parked.id)||
      !f.actors.some(a=>a?.id===driver&&!a.bot&&a.mode==='foot'))return false
    hosts.add(driver);used.add(driver);cars.add(parked.id)
  }
  const orders=new Set<string>()
  for(const {pose,driver,rider} of f.bins){
    if(driver!==undefined){
      if(typeof driver!=='string'||!pose[8]||!hosts.has(driver))return false
      const key=driver+'/'+pose[8]
      if(orders.has(key))return false
      orders.add(key)
    }else if(pose[8])return false
    if(rider!==undefined){
      if(typeof rider!=='string'||used.has(rider)||f.game?.players.includes(rider)||
        !f.actors.some(a=>a?.id===rider&&!a.bot&&a.mode==='ride'))return false
      used.add(rider)
    }
  }
  return f.bins.every(({pose,driver})=>pose[8]<2||orders.has(driver+'/'+(pose[8]-1)))
}
