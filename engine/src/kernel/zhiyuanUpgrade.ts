// SPDX-License-Identifier: MIT
import {huashanPath} from '../content/entryKerb'
import type {Vec} from '../content/schema'
import {zhiyuanSite} from '../content/entrance'
import {priorSide,surveyFoot} from './entryUpgrade'
import {RADIUS} from './protocol'
import type {World} from './world'

const host='relief-steps-205495147',step='surface.'+host+'.23.13',wall='surface.wall-urban.23.13'

// The original urban wall still supplies the vertical noses of the
// entrance and the underside of the south stair. A sole can be on that
// edge rather than on the old heightfield. The new slab has two storeys
// under this same page ID, so do not pick the highest ray hit here.
export function zhiyuanFoot(w:World,q:Vec,held:string[],change:number):Vec|undefined{
  const [x,y,z]=q
  if(x<742.30||x>760.30||z<416||z>447||y< -3.2||y> -2)return
  const p=w.physics,s=p.stream?.data,e=s?.layers?.relief?.entries,site=e?.sites.get(host)
  if(!s||!e||!site||!zhiyuanSite(site)||s.isWet(x,z)||
     e.spec.previous!==huashanPath.parent||
     w.def.atlas?.contact?.sha256!=='ace3d87bafe448da4038c346078cdb255c5dc60791b66d6b9aea1290c7592236'||
     w.def.atlas.geometry?.sha256!=='e74b7c7ef72a54c369af5f9863853078583037fc7ad347261bf22000b94cd5f2'||
     Math.abs(s.height(x,z,s.grid,e.heights)+change-s.height(x,z))>.0001)return
  const row=s.pages.get(s.cell(x,z))?.find(r=>r.key===wall&&!r.layer)
  if(!row||row.length!==1680)return
  const ignore=['player',...held]
  p.ensure(q)
  if(x<750.36){
    const side=priorSide(s.triangles(row,true),[x,y+2*RADIUS,z])
    if(side===undefined||Math.abs(RADIUS-side+.013)>.025)return
    const floor=s.levels(x,z).find(h=>h.id===step&&Math.abs(h.y-y)<.4)
    const level=floor?.y??y,top=level+3*RADIUS
    const hit=p.cast([x,top,z],[x,level-RADIUS,z],RADIUS,ignore,true)
    if(!hit||hit.id!==step&&hit.id!==wall)return
    const foot:Vec=[x,top-hit.distance-RADIUS+.013,z]
    if(Math.abs(foot[1]-y)<.01&&!p.standBlocker(q,ignore))return [...q]
    if(floor&&hit.id===step&&Math.abs(foot[1]-level)<.08&&
       !p.standBlocker(foot,ignore)&&!p.waterAt(foot))return foot
    return
  }
  if(z<441.17||z>446.91||!surveyFoot(w,q,true))return
  const floors=(u:number)=>s.levels(u,z).filter(h=>h.id===step)
  const [lower,upper]=floors(x)
  if(!lower||!upper||lower.y< -2.441||lower.y> -2.379||lower.y-y<.4||lower.y-y>.8)return
  const foot:Vec=[x,lower.y+.013,z]
  const obstacle=p.standBlocker(foot,ignore)
  if(!obstacle&&!p.waterAt(foot))return foot
  // The first unobstructed soffit starts at 753.16. Only a buried
  // lower-storey save against the original riser may move. Walk out
  // under that same stair at the prior height before coming up; both
  // sweeps must be clear of every original wall and fixture.
  const legacy=[...ignore,step]
  if(x<752.1||x>753.16+RADIUS||obstacle!==wall&&obstacle!==step||
      p.standBlocker(foot,legacy)!==wall)return
  for(let i=0;i<=Math.ceil(RADIUS*100);i++){
    const u=Math.max(x,753.16)+.01*i
    const [plate,stair]=floors(u)
    if(!plate||!stair||Math.abs(plate.y-lower.y)>.001)return
    const at:Vec=[u,foot[1],z]
    if(p.standBlocker(at,ignore,0,.004))continue
    const via:Vec=[u,y,z]
    if(p.waterAt(at)||p.traceWalk(q,via,legacy)||p.traceWalk(via,at,legacy))return
    if(p.support(at,.05,.09,ignore)?.id===step)return at
  }
}
