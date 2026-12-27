// SPDX-License-Identifier: MIT
import type {Vec} from '../content/schema'
import type {SurfaceData} from '../content/surface'
import {courtShoulder} from '../content/teachingCourt'
import {priorSide,surveyFoot} from './entryUpgrade'
import {RADIUS} from './protocol'
import type {World} from './world'

// The narrow top of the original kerb holds a round sole without a
// horizontal deck for the centre ray. Only the measured end-caps of
// this staircase and its planter can witness a saved position.
const walls=new Map<string,[number,number[][]]>([
  ['surface.wall-urban.25.19',[452,[[46,49],[52,55],[58,63],[66,71],[74,79],[82,87],[90,93],[416,417]]]],
  ['surface.wall-urban_near.25.19',[330,[[47,52],[257,260],[263,266],[269,274],[277,282],[285,290],[293,298],[301,306],[309,310]]]],
  ['surface.wall-urban.25.17',[237,[[133,144]]]],
  ['surface.wall-urban_near.25.17',[196,[[158,165]]]]
])
export const atCourtEdge=(x:number,z:number)=>x>=800-RADIUS&&x<=814+RADIUS&&(
  z>=622-RADIUS&&z<=630+RADIUS||x>=806.5&&z>=548.3-RADIUS&&z<=549.6+RADIUS)

function onFace(s:SurfaceData,id:string,[x,y,z]:Vec){
  const set=walls.get(id)
  if(!set)return false
  const row=s.pages.get(s.cell(x,z))?.find(p=>p.key===id&&!p.layer)
  if(!row||row.length!==set[0])return false
  const tape=s.triangles(row,true)
  return set[1].some(([first,last])=>{
    const d=priorSide(tape.subarray(first*9,(last+1)*9),[x,y+2*RADIUS,z])
    return d!==undefined&&Math.abs(RADIUS-d+.013)<.012
  })
}

export function onCourtEdge(w:World,q:Vec,ignore:string[]){
  const p=w.physics,s=p.stream?.data,[x,y,z]=q
  if(!s||!atCourtEdge(x,z)||!courtShoulder(s)||p.standBlocker(q,ignore)||p.waterAt(q))return false
  const hit=p.cast([x,y+2*RADIUS,z],q,RADIUS,ignore,true,undefined,true)
  return !!hit&&Math.abs(RADIUS-hit.distance+.013)<.012&&onFace(s,hit.id,q)
}

export function courtFoot(w:World,s:SurfaceData,q:Vec,held:string[],grade:number,old:number):Vec|undefined{
  if(!courtShoulder(s)||grade>=old)return
  const [x,y,z]=q,p=w.physics,ignore=['player',...held]
  if(s.levels(x,z).some(h=>!h.id.startsWith('surface.ground.')&&h.y>=grade-.025&&h.y<=y+RADIUS))return
  p.ensure(q)
  const top=Math.max(y,grade)+3*RADIUS
  const hit=p.cast([x,top,z],[x,grade-.12,z],RADIUS,ignore,true,undefined,true)
  if(!hit||!walls.has(hit.id))return
  const fit:Vec=[x,top-hit.distance-RADIUS+.013,z]
  if(fit[1]<grade||fit[1]>y+.012||!onFace(s,hit.id,fit))return
  if(Math.abs(y-fit[1])<.01&&onCourtEdge(w,q,ignore))return [...q]
  if(!surveyFoot(w,q,true)||!onCourtEdge(w,fit,ignore))return
  return fit
}
