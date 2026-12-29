// SPDX-License-Identifier: MIT
import type {WestGrade} from '../../content/xiyuanWest'
import {wsp as engineeringWsp} from '../../content/hs2Engineering'
import {avenueWsp} from '../../content/huashanSetback'
import {yardGlass} from '../../content/xiyuanYard'
import {sportsWsp} from '../huashanSportsView'
import {alignCourtLawn,bedHuashanTurf,bedJiaosanTurf} from './hs2Turf'
import {capZhumingTurf} from './zhuming'
import type {Fragment} from '../pageGeometry'

// One terminal pass for the client, offline geometry reads and scene bakes.
// All signed cuts, soil fans, edge welds and inlays use the survey frame.
// Moving a page before those would apply the local grade a second time.
export function gradeFragment(west:WestGrade|undefined,part:Fragment,band:number,
                              p:Int16Array,ink:Uint8Array|Float32Array,fitHuashanTurf=true,
                              page?:string,chunk?:number,fragment?:number){
  if(!west)return
  const [,x,y,z,q,material]=part
  if(ink instanceof Uint8Array){
    if(material===0){
      west.drape(p,ink,x,y,z,q,band)
      capZhumingTurf(p)
    }
    if(material===1)yardGlass(p,ink,x,y,z,q)
  }
  avenueWsp(p,ink,x,y,z,q,material)
  if(west.court)engineeringWsp(p,ink,x,y,z,q,material)
  sportsWsp(west,p,ink,x,y,z,q,material,band)
  if(west.court&&material===0&&band<=1&&ink instanceof Uint8Array){
    // The survey and runtime must use the same plan coordinates. Only
    // the Y limits are disabled when recapturing the unbedded lawn.
    if(band===0&&x===-1174&&y===6&&z===-307&&q===.001&&part[0]===697)alignCourtLawn(p,ink)
    if(fitHuashanTurf)bedHuashanTurf(p,ink,x,y,z,q)
    if(fitHuashanTurf&&band===0)bedJiaosanTurf(page,chunk,fragment,part,p,ink)
  }
}
