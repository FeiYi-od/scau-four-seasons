// SPDX-License-Identifier: MIT
import {huashanPath} from '../content/entryKerb'
import R from '@dimforge/rapier3d-compat'
import type {Vec} from '../content/schema'
import {bridgeKind,bridgeSite,railKind} from '../content/ningyinRail'
import {surveyFoot as bank} from './entryUpgrade'
import {rot,xyz,yawQ} from './math'
import {type Actor,DT,HEIGHT,RADIUS} from './protocol'
import type {World} from './world'

const centre=-335.4524
const deck=(id:string)=>id.startsWith('surface.'+bridgeKind+'.')
const keys=(key:string)=>[-19,-18].map(tx=>'surface.'+key+'.'+tx+'.-11')
const rails=keys(railKind),steps=keys(bridgeKind),sides=keys('wall-fine')

function survey(w:World,q:Vec){
  const [x,y,z]=q,u=Math.abs(z-centre),run=Math.abs(x+576.812)
  if(x< -594||x> -560||u>1.60+RADIUS)return
  const p=w.physics,s=p.stream?.data,entries=s?.layers?.relief?.entries
  const site=entries?.sites.get(bridgeKind)
  if(!s||!entries||entries.spec.previous!==huashanPath.parent||
     !site||!bridgeSite(site)||
     w.def.atlas?.contact?.sha256!=='ace3d87bafe448da4038c346078cdb255c5dc60791b66d6b9aea1290c7592236'||
     w.def.atlas.geometry?.sha256!=='e74b7c7ef72a54c369af5f9863853078583037fc7ad347261bf22000b94cd5f2')return
  // Never fill the arch. The original barrel (bridge.py) sits below
  // this ceiling, including the apex at y=1.089 in 7b8e5a43d92c0c1e/27.
  if(p.waterAt(q)||y<=-3.83)return
  const below=run<5.84&&y+HEIGHT<=-3.83+4.96*Math.sqrt(1-(run/5.84)**2)
  if(!s.pages.get(s.cell(x,z))?.some(r=>r.layer==='relief'&&r.kind===bridgeKind&&r.support))return
  return {s,entries,u,below}
}

// Original stone edges at z=-336.90 and -337.39 can support the
// inside and outside of a shoe at the same XZ. Read Rapier's actual
// contact, including the last few centimetres of an outward stride.
// A stationary pose and a return marker cannot claim a moving contact.
function stone(w:World,[x,y,z]:Vec,actor?:Actor){
  const ball=new R.Ball(RADIUS),identity=rot(yawQ(0))
  const active=w.physics.stream!.active
  const moving=actor?.grounded&&!actor.water&&!actor.flight&&!actor.riding&&
    actor.v[2]<0&&z<centre-1.5&&Math.hypot(actor.v[0],actor.v[2])*3*DT<=.08
  for(let n=0;n<=(moving?3:0);n++){
    const from=xyz([x-(actor?.v[0]??0)*DT*n,y+RADIUS,z-(actor?.v[2]??0)*DT*n])
    for(const key of sides){
      const h=active.get(key)?.c.contactShape(ball,from,identity,.037)
      if(h&&h.normal1.y>0&&h.distance>=-.002&&Math.abs(h.distance-.012)<=.025&&
        (!n||Math.abs(h.point1.z+336.90)<.002))return h.point1
    }
  }
}

export function archShoulder(w:World,q:Vec,ignore:string[]){
  const span=survey(w,q)
  if(!span||span.u<=1.60||span.s.levels(q[0],q[2]).some(r=>deck(r.id)))return false
  return bank(w,q,false)&&!w.physics.standBlocker(q,ignore)
}

export function archFoot(w:World,q:Vec,held:string[],change:number,actor?:Actor):Vec|undefined{
  const span=survey(w,q)
  if(!span)return
  const {s,entries,below}=span,p=w.physics,[x,y,z]=q,ignore=['player',...held]
  if(Math.abs(s.height(x,z,s.grid,entries.heights)+change-s.height(x,z))>.0001)return
  p.ensure(q)
  const edge=stone(w,q,actor),bed=bank(w,q,true)
  if(!edge&&!bed)return
  if(bed&&archShoulder(w,q,ignore))return [...q]
  if(below)return
  const clearRail=[...ignore,...rails],legacy=[...clearRail,...steps]
  const landing=(v:number):Vec|undefined=>{
    const level=s.levels(x,v).at(-1)
    if(!level||!deck(level.id))return
    const top=level.y+3*RADIUS
    const hit=p.cast([x,top,v],[x,level.y,v],RADIUS,clearRail,true)
    if(!hit||!deck(hit.id)&&!(edge&&sides.includes(hit.id)))return
    const sole=top-hit.distance-RADIUS+.013
    if(Math.abs(sole-level.y)>RADIUS||Math.abs(sole-y)>3)return
    return [x,sole,v]
  }
  const at=landing(z),obstacle=p.standBlocker(at??q,ignore)
  if(at&&!obstacle){
    if(Math.abs(at[1]-y)<.01&&!p.standBlocker(q,ignore))return [...q]
    if(!p.waterAt(at))return at
  }
  if(!obstacle||!rails.includes(obstacle)&&!deck(obstacle)||z>=centre||held.length)return
  // The outside return of the old arch was behind the railing. Keep
  // that shoulder outside, even when the actor centre overhung inward.
  if(!at&&edge&&Math.abs(edge.z+337.39)<.002){
    for(let i=0;i<=Math.floor(RADIUS*100);i++){
      const u=x+Math.sign(x-edge.x)*i*.01
      const soil=s.height(u,z,p.water.floor),top=soil+4*RADIUS
      const hit=p.cast([u,top,z],[u,soil,z],RADIUS,ignore,true)
      if(!hit?.id.startsWith('surface.ground.'))continue
      const foot:Vec=[u,top-hit.distance-RADIUS+.013,z]
      if(Math.abs(foot[1]-y)>HEIGHT||!archShoulder(w,foot,ignore)||
         p.traceWalk(q,foot,legacy)||p.standBlocker(foot,ignore,0,.004))continue
      return foot
    }
    return
  }
  if(!at&&(!edge||Math.abs(edge.z+336.90)>.002))return
  // The inside kerb bears a shoe as far as one radius past its edge.
  // Remain on the same cross-section, stopping at the first clear point.
  for(let i=1;i<=Math.ceil((2*RADIUS+.012)*100);i++){
    const v=z+i*.01
    if(v>centre-.951)return
    const foot=landing(v)
    if(!foot||p.standBlocker(foot,ignore,0,.004)||p.waterAt(foot))continue
    const via:Vec=[x,foot[1],z]
    if(!p.traceWalk(q,via,legacy)&&!p.traceWalk(via,foot,legacy))return foot
  }
}
