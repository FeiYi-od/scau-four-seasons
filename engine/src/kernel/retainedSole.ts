// SPDX-License-Identifier: MIT
import R from '@dimforge/rapier3d-compat'
import type {Vec} from '../content/schema'
import type {SurfaceData} from '../content/surface'
import {priorSide,surveyFoot} from './entryUpgrade'
import {rot,xyz,yawQ} from './math'
import {RADIUS} from './protocol'
import type {World} from './world'

// Once the published entry and atlas hashes have been proven, a foot
// already resting on an unchanged lip needs no translation. The ordinary
// centre ray would clip the uphill side. Prove both generations and
// require an actual conflict at the proposed centre-ray position.
export function retainedSole(w:World,s:SurfaceData,q:Vec,held:string[],grade:number,old:number){
  const [x,y,z]=q,p=w.physics,e=s.layers?.relief?.entries
  if(!e||y-old<=.04||y-old>RADIUS||y-grade<=.04||y-grade>RADIUS)return false
  const levels=s.levels(x,z)
  if(levels.length!==1||!levels[0].id.startsWith('surface.ground.'))return false
  p.ensure(q)
  const ignore=['player',...held],from:Vec=[x,y+2*RADIUS,z]
  const hit=p.cast(from,q,RADIUS,ignore,true,undefined,true)
  if(!hit||Math.abs(RADIUS-hit.distance+.013)>=.012||p.waterAt(q)||p.standBlocker(q,ignore))return false
  const foot=new R.Ball(RADIUS),identity=rot(yawQ(0))
  const collider=p.stream!.active.get(hit.id)?.c
  const touching=(h:number)=>collider?.contactShape(foot,xyz([x,h+RADIUS,z]),identity,.026)
  const here=touching(y),lower=touching(grade+.015)
  if(!here||here.normal1.y<=0||here.distance<0||here.distance>=.026||!lower||lower.distance>=0)return false
  if(hit.id.startsWith('surface.ground.'))return grade===old&&surveyFoot(w,q,true)&&surveyFoot(w,q,false)
  const row=s.pages.get(s.cell(x,z))?.find(r=>r.key===hit.id&&!r.support)
  if(!row||e.retiredSides.has(hit.id)||e.retiredWalls.has(hit.id))return false
  const base=row.kind==='wall-ground'&&!row.layer
  const curb=row.kind==='districts-ruyuan-solid'&&row.layer==='districts'&&grade===old&&
    s.layers?.source(hit.id)?.sha256==='c0a046f3e946ae7f4eb3e2738a9605532fd105d70ce36ac4c85a0d882ae3f001'
  if(!base&&!curb)return false
  const before=s.triangles(row,true),now=s.triangles(row)
  if(before.length!==now.length||!before.every((v,i)=>now[i]===v))return false
  const distance=priorSide(before,from)
  return distance!==undefined&&Math.abs(RADIUS-distance+.013)<.012
}
