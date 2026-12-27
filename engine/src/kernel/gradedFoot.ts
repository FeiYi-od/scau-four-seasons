// SPDX-License-Identifier: MIT
import type {Vec} from '../content/schema'
import type {SurfaceData} from '../content/surface'
import {pitchBankSource} from '../content/pitchBank'
import {northCourt} from '../content/zhuyuanCourt'
import {yanshanKind,yanshanSite} from '../content/yanshanPorch'
import {priorSide,surveyContact,surveyFoot} from './entryUpgrade'
import {HEIGHT,RADIUS} from './protocol'
import type {World} from './world'

const porch='surface.'+yanshanKind+'.'
const porchBank=(x:number,z:number)=>x>=-208&&x<=-198&&z>=-518&&z<=-506
const hotel=(x:number,z:number)=>x>=-246-RADIUS&&x<=-180+RADIUS&&z>=252-RADIUS&&z<=272+RADIUS||
  x>=-210&&x<=-206&&z>=276&&z<=280
const stands=(x:number,z:number)=>x>=-276&&x<=-226&&z>=-558&&z<=-532
export const inBank=(x:number,z:number)=>porchBank(x,z)||hotel(x,z)||stands(x,z)

// The upright side of the former dip meets the resurfaced road within
// one millimetre. Require both the WSP road edit and that exact old
// contact, never an arbitrary obstacle in the same grid cell.
function roadLip(s:SurfaceData,id:string,q:Vec){
  const [x,y,z]=q,e=s.layers?.relief?.entries
  if(id!=='surface.wall-ground.-1.19'||x< -12-RADIUS||x> -12+RADIUS||
     z<608.9-RADIUS||z>610.05+RADIUS||!e)return false
  const stamp=e.edit('2f8d169b3efd43a5',16,2196)
  if(stamp?.[4]===undefined||!e.road(stamp[4])||
     e.spec.recipes?.[stamp[4]]!=='tools/terrain_survey/arena_road.py#fit')return false
  const wall=s.pages.get(s.cell(x,z))?.find(r=>r.key===id&&!r.layer)
  if(!wall||wall.length!==42)return false
  const face=s.triangles(wall,true).subarray(32*9,33*9)
  const cm=[-1200,-487,60890,-1200,-152,60890,-1200,-153,61005]
  if(!cm.every((n,i)=>Math.round(face[i]*100)===n))return false
  const hit=priorSide(face,[x,y+2*RADIUS,z])
  return hit!==undefined&&Math.abs(RADIUS-hit+.013)<.012
}

// On these slopes the old ray distance differs from the rounded sole
// by up to 30 cm. Reconstruct the old contact first, then fit the same
// upright capsule at the exact XZ. Never infer the floor from Y alone.
export function gradedFoot(w:World,s:SurfaceData,q:Vec,held:string[],grade:number,old:number,profile=false):Vec|undefined{
  const [x,y,z]=q,p=w.physics,entries=s.layers?.relief?.entries
  if(!entries)return
  // Mounted recipes already authenticate their complete (index, before,
  // after) lists. The basin extension always includes the old courtyard.
  const site=entries.sites.get(yanshanKind)
  const stairs=porchBank(x,z)&&!!site&&yanshanSite(site)
  if(!profile&&!stairs&&!(hotel(x,z)&&entries.spec.recipes?.includes(northCourt))&&
     !(stands(x,z)&&entries.spec.recipes?.includes(pitchBankSource)))return
  const floor=(id:string)=>id.startsWith('surface.ground.')||stairs&&id.startsWith(porch)
  const levels=s.levels(x,z),step=levels.find(f=>f.id.startsWith(porch))
  const base=Math.max(grade,step?.y??grade)
  if(levels.some(f=>!floor(f.id)&&f.y>=Math.min(old,base)-RADIUS&&f.y<=Math.max(old,base)+RADIUS))return
  p.ensure(q)
  const bed=surveyFoot(w,q,true)
  // A former road gully can leave the uphill side of the old foot in
  // the mesh even at rest. Require that exact overlap, the full body
  // buried by a verified road grade and no other floor at this XZ.
  const past=!bed&&profile&&entries.nearRoad(s,x,z,RADIUS)&&grade>y+HEIGHT&&
    y>=old&&y-old<=RADIUS&&levels.length===1&&levels[0].id.startsWith('surface.ground.')&&
    surveyContact(w,q,true)
  if(!bed&&!(past&&past.normal1.y>0&&past.distance<-.002)){
    if(!stairs||!step||Math.abs(y-step.y)>.08)return
    const wall=s.pages.get(s.cell(x,z))?.find(r=>r.key==='surface.wall-walls.-7.-17'&&!r.layer)
    if(!wall||wall.length!==196)return
    const d=priorSide(s.triangles(wall,true),[x,y+2*RADIUS,z])
    if(d===undefined||Math.abs(RADIUS-d+.013)>.012)return
  }
  const at:Vec=[x,base,z],ignore=['player',...held]
  const bottom=p.support(at,.06,.09,ignore)
  if(!bottom||!floor(bottom.id)||Math.abs(bottom.y-base)>.012)return
  const top=base+3*RADIUS,hit=p.cast([x,top,z],at,RADIUS,ignore,true,undefined,true)
  if(!hit)return
  const sole=top-hit.distance-RADIUS+.013
  if(!floor(hit.id)&&!(profile&&Math.abs(sole-.013-grade)<.005&&roadLip(s,hit.id,[x,sole,z])))return
  if(Math.abs(sole-base)>RADIUS)return
  // The centre can be unchanged while the round toe still bears on
  // an adjacent edited triangle. A proven unchanged sole stays exact.
  if(grade===old&&bed&&Math.abs(sole-y)<.010){
    if(y-old<=.025||!surveyFoot(w,q,false)||p.standBlocker(q,ignore)||p.waterAt(q))return
    return [...q]
  }
  // Ordinary translation already preserves the solver gap here.
  if(bed&&Math.abs(y-old)<=.025&&Math.abs(sole-(y+base-old))<.010)return
  const fit:Vec=[x,sole,z]
  if(!p.standBlocker(fit,ignore)&&!p.waterAt(fit))return fit
}
