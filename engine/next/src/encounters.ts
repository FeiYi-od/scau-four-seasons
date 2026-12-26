// SPDX-License-Identifier: MIT
// Existing residents and their schedules remain with the campus simulation.
import {wave} from '../../src/kernel/math'
import type {Game} from './sim'

export function traffic(s:Game){
 const c=s.car
 if(Math.abs(c.speed)<1.5)return
 return {id:s.vehicleId??'player',p:[c.x,c.y,c.z] as [number,number,number],
   speed:c.speed,yaw:wave(c.yaw+Math.PI),width:c.dims.width,length:c.dims.length}
}
