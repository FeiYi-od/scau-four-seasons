// SPDX-License-Identifier: MIT
import type {Vec} from '../content/schema'
type XZ=[x:number,z:number]
// turnback is the inbound road bearing (radians) for a three-point turn.
type Station={name:string;at:Vec;via:XZ[];turnback?:number}
export type Route={name:string;speed:number;stops:Station[]}

// Each stop owns the lane leading to the next stop. XZ survey points steer
// the rear axle. Height, suspension and obstacle response come from the road.
// The five names follow models/zijing_shuttle/station.py. Approach the south
// side of teaching block 4 via the vehicle road, never the pedestrian steps.
const poyang:XZ[]=[[-406,303.4],[-471,302],[-508,295],[-546,285],[-572,278],[-595,275],[-610,276],[-625,278],[-646,283],[-674,294]]
export const services:ReadonlyMap<string,Route>=new Map([['fleet.zijing',{
  name:'紫荆 04 · 校园环线',speed:7.8,stops:[
    {name:'泰山九栋',at:[921.062,-7.69,482.2],via:[
      [903,483],[845,483],[827,483],[819.75,482.95],[817.6,494],[818.2,552],[818.7,651.8],[802,659.5],[760,639.6]]},
    {name:'教四',at:[751,2.48,636],via:[
      [718,623.5],[666,614.5],[620.9,612.1],[620,480.7],[608,478.2],[556,478.2],[311,480], [94,478.3],[51,478]]},
    {name:'经管学院',at:[-24,1.15,477.2],via:[
      [-126,476],[-139,479],[-175,479.6],[-185,478],[-198,467],[-210,450],[-217,432]]},
    {name:'教六',at:[-249,-2.1,396.3],via:[
      [-291,352],[-291,303],[-320,303],[-346,303],...poyang,[-701,306],[-696.5,402]]},
    {name:'西南门',at:[-692,-4.9,443],turnback:-Math.PI,via:[
      [-689,435],
      [-693,426],[-694,403],[-698,307],...poyang.slice().reverse(),[-346,303],[-320,303],
      [-141.9,303.4],[-139,315],[-138,454],[-138,478.2],[-126,484],[-63,484.7],[94,486],[311,487],
      [555,484],[811.1,484],[816.9,495],[817.7,553],[818.4,653],[824,658],[832,658],[841,649],[851,640],
      [956,639.4],[1059,638.9],[1150.6,638.2],[1154,626],[1159.9,486],[1147,483.5],[1058,483],[956,483],[938,482.9]]}
  ]
}]])

export function nextStation(line:Route,i:number){return line.stops[(i+1)%line.stops.length]}
export function lanes(line:Route){
  return line.stops.map(({at,via},i)=>[at,...via.map(([x,z]):Vec=>[x,0,z]),nextStation(line,i).at])
}
