// SPDX-License-Identifier: MIT
import type {Vec} from '../content/schema'
import type {Party} from './party'

// Local anchors, not positions from a room. All lanes point along +X.
type Course={
  place:string;id:string;point:Vec;length:number;half:number;style:string
  green:number;yellow:number;red:number;jitter:number;penalty:number
  gates:{x:number;z:number}[]
}
export const courses:Course[]=[
  {place:'东区运动场',id:'district.weststand.field',point:[584.61,.4074,358.01],length:46,half:8,
    green:1.6,yellow:.92,red:1.3,jitter:1,penalty:1,style:'直道',gates:[]},
  {place:'西北广场',id:'arena.point.plaza',point:[85,.116,482],length:24,half:5.5,
    green:.94,yellow:.72,red:.96,jitter:.68,penalty:2,style:'快闪',gates:[]},
  {place:'六一运动场',id:'liuyi.kickoff',point:[-305,-2.85,-587],length:52,half:8,
    green:1.9,yellow:.98,red:1.36,jitter:1.35,penalty:1,style:'穿旗门',gates:[{x:17,z:-3.65},{x:35,z:3.65}]}
]
export const validCourse=(i:unknown):i is number=>Number.isInteger(i)&&Number(i)>=0&&Number(i)<courses.length
export const courseOf=(s?:Pick<Party,'course'>)=>courses[s?.course??0]
export const gateHalf=2.85
export function racePoint(c:Course,x:number,z=0):Vec{
  return [c.point[0]+x,c.point[1],c.point[2]+z]
}
export function nextMark(s:Party,seat:number):Vec{
  const c=courseOf(s),back=s.back?.[seat],gate=c.gates[s.passed?.[seat]??0]
  return back!=null?racePoint(c,back/10):gate?racePoint(c,gate.x,gate.z):racePoint(c,c.length)
}
