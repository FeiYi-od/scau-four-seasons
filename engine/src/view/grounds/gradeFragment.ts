// SPDX-License-Identifier: MIT
import type {WestGrade} from '../../content/xiyuanWest'
import {wsp as engineeringWsp} from '../../content/hs2Engineering'
import {avenueWsp} from '../../content/huashanSetback'
import {yardGlass} from '../../content/xiyuanYard'
import {sportsWsp} from '../huashanSportsView'
import {bedHuashanTurf} from './hs2Turf'
import {capZhumingTurf} from './zhuming'
import type {Fragment} from '../pageGeometry'

// One terminal pass for the client, offline geometry reads and scene bakes.
// All signed cuts, soil fans, edge welds and inlays use the survey frame.
// Moving a page before those would apply the local grade a second time.
export function gradeFragment(west:WestGrade|undefined,part:Fragment,band:number,
                              p:Int16Array,ink:Uint8Array|Float32Array,fitHuashanTurf=true){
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
  if(fitHuashanTurf&&west.court&&material===0&&band<=1&&ink instanceof Uint8Array)bedHuashanTurf(p,ink,x,y,z,q)
}
