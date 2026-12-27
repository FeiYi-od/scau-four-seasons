// SPDX-License-Identifier: MIT
import {huashanPath} from '../content/entryKerb'
import type {Vec} from '../content/schema'
import {courtShoulder} from '../content/teachingCourt'
import {copingFoot} from './copingFoot'
import {atCourtEdge,courtFoot} from './courtFoot'
import {gradedFoot,inBank} from './gradedFoot'
import {pavingFoot,retiredAt} from './retiredFoot'
import {priorSide,surveyFoot} from './entryUpgrade'
import {RADIUS} from './protocol'
import {retainedSole} from './retainedSole'
import type {World} from './world'

const library='surface.ascent-library.-16.0',courtKind='relief-steps-205381523'
const court='surface.'+courtKind+'.25.19'

// The old library stair is independent of the amended grid. At the
// east court a ground triangle and the signed edge share a seam: the
// level query coalesces heights within 5 mm, but Rapier may touch either.
// Resolve only surveyed columns, never a deck at another level.
export function landingFoot(w:World,q:Vec,held:string[],change:number,keep=false):Vec|undefined{
  const [x,y,z]=q
  const stair=x>=-512&&x<=-484&&z>=12&&z<=20
  const p=w.physics,s=p.stream?.data,e=s?.layers?.relief?.entries
  const kerb=s&&e&&!change&&retiredAt(s,x,z)
  const road=s&&e?.nearRoad?.(s,x,z,RADIUS)
  const apron=atCourtEdge(x,z)&&s&&courtShoulder(s)
  const slope=road||apron||inBank(x,z)
  const stay=keep&&(!change||road)
  const platform=stair||x>=815&&x<=823&&z>=620&&z<=626.3
  if(!stay&&!slope&&!kerb&&!platform)return
  if(!s||!e||s.isWet(x,z)||
     e.spec.previous!==huashanPath.parent||
     w.def.atlas?.contact?.sha256!=='ace3d87bafe448da4038c346078cdb255c5dc60791b66d6b9aea1290c7592236'||
     w.def.atlas.geometry?.sha256!=='e74b7c7ef72a54c369af5f9863853078583037fc7ad347261bf22000b94cd5f2')return
  const grade=s.height(x,z),old=s.height(x,z,s.grid,e.heights)
  if(Math.abs(old+change-grade)>.0001)return
  if(stay&&!change){
    const cap=copingFoot(w,q,held)
    if(cap)return cap
  }
  if(kerb)return pavingFoot(w,s,q,grade,held,kerb)
  if(apron){
    const stone=courtFoot(w,s,q,held,grade,old)
    if(stone)return stone
  }
  if(slope){
    const fit=gradedFoot(w,s,q,held,grade,old,road||apron)
    if(fit)return fit
  }
  if(stay&&retainedSole(w,s,q,held,grade,old))return [...q]
  if(slope||!platform)return
  const pages=s.pages.get(s.cell(x,z)),deck=stair?library:court
  const step=pages?.find(r=>r.key===deck&&r.support)
  const wall=pages?.find(r=>r.key==='surface.wall-urban.'+(stair?'-16.0':'25.19')&&!r.layer)
  if(!step||!wall)return
  if(stair){
    const source=s.layers?.source(library)
    if(source?.path!=='campus/ascent.bin.gz'||step.length!==63||wall.length!==432||
       source.sha256!=='93b164a63a869ebf8b4309fea223880696769fe100a4f11634ee266e33cdfd32'||
       e.heights.get(935533)!==-46||e.heights.get(937130)!==-28)return
  }else{
    const site=e.sites.get(courtKind)
    if(site?.host!=='campus.plot.205381523'||site.source!=='src/campus/terrain743/terrace743.py#bed_under'||
       site.anchor.join('/')!=='595642edea0d8482/3/1862/234'||step.length!==90||wall.length!==452)return
  }
  const ignore=['player',...held],levels=s.levels(x,z)
  const face=levels.find(h=>h.id===deck)
  if(!stair&&face&&Math.abs(face.y-grade)>=.005)return // A distinct court uses the ordinary entry path.
  p.ensure(q)
  const top:Vec=[x,y+2*RADIUS,z]
  const seated=(d:number|undefined)=>d!==undefined&&Math.abs(RADIUS-d+.013)<.012
  const edge=stair?seated(priorSide(s.triangles(step,true),top)):
    seated(priorSide(s.triangles(wall,true),top))
  if(edge&&!p.standBlocker(q,ignore)&&!p.waterAt(q)){
    const hit=p.cast(top,q,RADIUS,ignore,true)
    if(hit&&(hit.id===wall.key||stair&&hit.id===deck)&&Math.abs(RADIUS-hit.distance+.013)<.025)return [...q]
  }
  if(!change||!surveyFoot(w,q,true))return
  if(stair){
    if(change>=0||face&&face.y>old+.025)return
  }else{
    // At an exact tie, the broad phase can report either triangle first.
    // Prove both surfaces independently before casting the actual sole.
    const ground=p.support([x,grade,z],.09,.12,[...ignore,deck])
    if(!ground?.id.startsWith('surface.ground.')||Math.abs(ground.y-grade)>.0001)return
    const contact=p.support([x,grade,z],.09,.12,[...ignore,ground.id])
    if(contact?.id!==deck||Math.abs(contact.y-grade)>=.005)return
  }
  const base=Math.max(grade,face?.y??grade),start=base+3*RADIUS
  const hit=p.cast([x,start,z],[x,base,z],RADIUS,ignore,true)
  if(!hit||hit.id!==deck&&!(stair?face&&hit.id===wall.key:hit.id.startsWith('surface.ground.')))return
  const foot:Vec=[x,start-hit.distance-RADIUS+.013,z]
  if(Math.abs(foot[1]-base)>RADIUS||Math.abs(foot[1]-y)>Math.abs(change)+.025||
     p.waterAt(foot)||p.standBlocker(foot,ignore))return
  return foot
}
