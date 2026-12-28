// SPDX-License-Identifier: MIT
import {huashanPath} from '../content/entryKerb'
import R from '@dimforge/rapier3d-compat'
import type {Entity,Vec} from '../content/schema'
import type {Entrances} from '../content/entrance'
import type {World} from './world'
import {HEIGHT,RADIUS,type Vehicle} from './protocol'
import {priorBed,priorSide,surveyFoot} from './entryUpgrade'
import {hubX} from '../systems/cabin'
import {toVehicle} from '../systems/riding'
import {rot,vadd,xyz,yawQ} from './math'

const kind='relief-steps-205495144',page='50be594b8b6b083f',source='src/campus/terrain743/decks.py#path_deck'
const key='surface.'+kind+'.-14.',deck=(id:string)=>id===key+'-7'||id===key+'-8'
const edge=(id:string)=>id==='surface.wall-ground.-14.-8'||id==='surface.wall-ground.-14.-7'

// The original concrete deck and soffit each have 48 WSP triangles.
// Project their actual stamped, pre-fit corners, including the split
// record at 454 / 648. The lower corners have different XZ, so a fixed
// subtraction from the top would be wrong near the angled shoulders.
function projection(e:Entrances,x:number,z:number,upper:boolean){
  const from=upper?[378,394,410,426,442,454,648,660,676]:[370,386,402,418,434,450,644,652,668]
  for(const first of from){
    const end=first+([454,648,450,644].includes(first)?3:6)
    for(let face=first;face<end;face++){
      const row=e.edit(page,9,face)
      if(!row||row[4]===undefined||e.spec.recipes?.[row[4]]!==source||
          row[1][0]!==119||row[1][1]!==124||row[1][2]!==124||row[1][3]||row[3].length!==3)return
      const [a,h,b,c,i,d,f,j,g]=row[2],den=(c-a)*(g-b)-(f-a)*(d-b)
      const px=(x+468)*500-a,pz=(z+216)*500-b
      const u=(px*(g-b)-pz*(f-a))/den,v=(pz*(c-a)-px*(d-b))/den
      if(!den||u< -1e-6||v< -1e-6||u+v>1.000001)continue
      const [l,m,n]=row[3]
      return {before:-6+.002*(h+(i-h)*u+(j-h)*v),after:-6+.002*(l+(m-l)*u+(n-l)*v)}
    }
  }
}

function survey(w:World,[x,y,z]:Vec,change:number){
  if(x< -447||x> -434||z< -238||z> -196)return
  const p=w.physics,s=p.stream?.data,e=s?.layers?.relief?.entries
  const site=e?.sites.get(kind),block=e?.at(page,9)
  if(!s||!e||!site||site.host!=='campus.landmark.yuquan-bridge'||site.source!==source||
      site.count!==48||site.fillCM!==undefined||site.anchor.join('/')!==page+'/9/5006/679'||
      block?.fragment!==5006||block.size!==785||block.before!==793||
      e.spec.previous!==huashanPath.parent||
      w.def.atlas?.contact?.sha256!=='ace3d87bafe448da4038c346078cdb255c5dc60791b66d6b9aea1290c7592236'||
      w.def.atlas.geometry?.sha256!=='e74b7c7ef72a54c369af5f9863853078583037fc7ad347261bf22000b94cd5f2'||
      s.isWet(x,z)||p.waterAt([x,y,z]))return
  const old=s.height(x,z,s.grid,e.heights)
  if(Math.abs(old+change-s.height(x,z))>.0001)return
  return {s,e,old}
}

function road({s,e,old}:NonNullable<ReturnType<typeof survey>>,[x,y,z]:Vec){
  const top=projection(e,x,z,true),bottom=projection(e,x,z,false)
  // A legal lower storey stays a lower storey, even if the new rise
  // makes both surfaces walkable in the same dry column.
  if(!top||!bottom||Math.abs(top.before-bottom.before-.49)>.05||
      y+HEIGHT<=bottom.before||old+HEIGHT<=bottom.before)return
  const floor=s.levels(x,z).at(-1)
  if(!floor||!deck(floor.id)||Math.abs(floor.y-top.after)>.007||Math.abs(floor.y-old)>3)return
  return {...floor,old}
}

export function yuquanFloor(w:World,q:Vec,change:number){
  const span=survey(w,q,change)
  return span&&road(span,q)
}

// Immediately west of the deck the centre ray sees only earth. The
// former gully left some soles on the unchanged lining and others on
// the 49 cm side of the concrete plate. Prove the original side, the
// realigned corner and the single adjusted dry cell before fitting.
type Span=NonNullable<ReturnType<typeof survey>>
function westSide(span:Span,x:number,z:number){
  if(x< -448||x> -444||z< -204||z> -200)return
  const {s,e}=span,k=475*s.cols+577
  if(s.grid[k]!==-118||e.heights.get(k)!==-23||s.height(x,z)>=span.old)return
  const id='surface.wall-ground.-14.-7'
  const row=s.pages.get(s.cell(x,z))?.find(r=>r.key===id&&!r.layer)
  if(!row||row.length!==174)return
  const prior=s.triangles(row,true),active=s.triangles(row)
  const a=108*9
  if(![-44580,-94,-20190,-44550,-276,-20690,-44550,-325,-20690].every((n,k)=>
      Math.round(prior[a+k]*100)===n&&Math.round(active[a+k]*100)===(k===1?-120:n)))return
  return {id,prior,active}
}

// A toe can still reach the sheet while its centre is outside the
// deck outline. A radius cast alone does not establish contact.
export function yuquanShoulder(w:World,q:Vec,ignore:string[]){
  const p=w.physics,s=p.stream?.data,[x,y,z]=q
  if(!s||x< -448||x> -444||z< -204||z> -200)return false
  const span=survey(w,q,s.layers?.relief?.at(x,z,'entries')??0)
  if(!span||!westSide(span,x,z)||p.standBlocker(q,ignore)||p.waterAt(q))return false
  const hit=p.cast([x,y+2*RADIUS,z],q,RADIUS,ignore,true,undefined,true)
  if(hit?.id!==key+'-7'||Math.abs(RADIUS-hit.distance+.013)>=.012)return false
  const point=p.stream!.active.get(hit.id)?.c.contactShape(new R.Ball(RADIUS),xyz([x,y+RADIUS,z]),rot(yawQ(0)),.026)
  return !!point&&point.normal1.y>0&&point.distance>=0&&point.distance<.026
}

function westFoot(w:World,span:Span,q:Vec,ignore:string[]):Vec|undefined{
  const {s,old}=span,[x,y,z]=q,p=w.physics
  const side=westSide(span,x,z)
  if(!side||y<old||y-old>RADIUS)return
  const levels=s.levels(x,z),floor=levels[0]
  if(levels.length!==1||!floor.id.startsWith('surface.ground.'))return
  // A very oblique edge has a larger vertical than normal gap. Test
  // the actual capsule against the recorded triangle at the former Y.
  const ball=new R.Ball(RADIUS),rotation=rot(yawQ(0)),zero=xyz([0,0,0])
  const onSide=(data:Float32Array,i:number,h:number)=>{
    const mesh=new R.TriMesh(data.subarray(i*9,i*9+9),new Uint32Array([0,1,2]))
    const c=mesh.contactShape(zero,rotation,ball,xyz([x,h+RADIUS,z]),rotation,.026)
    return !!c&&c.normal1.y>0&&c.distance>=0&&c.distance<.026
  }
  const plate=onSide(side.prior,108,y)
  p.ensure(q)
  if(!plate&&!surveyFoot(w,q,true))return
  const top=y+3*RADIUS,hit=p.cast([x,top,z],[x,floor.y-.12,z],RADIUS,ignore,true,undefined,true)
  if(!hit)return
  // The marker can activate a previously unloaded tile. Recast the
  // winning collider directly so that both worlds use the same order
  // of operands, even before the broad phase has indexed that tile.
  const travel=top-floor.y+.12
  const current=p.stream!.active.get(hit.id)?.c
  if(!current)return
  const direct=current.castShape(zero,ball,xyz([x,top,z]),rotation,xyz([0,-travel,0]),0,1,true)
  if(!direct||Math.abs(hit.distance-travel*direct.time_of_impact)>.012)return
  // The west lining is nearly tangent. Bracket the same surface
  // within the normal cast tolerance and solve without dividing by
  // a vanishing vertical component of the contact normal.
  const raw=top-travel*direct.time_of_impact
  const touch=(h:number)=>current.contactShape(ball,xyz([x,h,z]),rotation,.026)
  let lo=raw-.012,hi=raw+.012
  const low=touch(lo),high=touch(hi)
  if(!low||!high||low.distance>0||high.distance<0||high.normal1.y<=0)return
  for(let i=0;i<12;i++){
    const mid=(lo+hi)/2,c=touch(mid)
    if(!c)return
    if(c.distance>0)hi=mid
    else lo=mid
  }
  if(Math.abs(hi-(top-hit.distance))>.012)return
  const foot:Vec=[x,hi-RADIUS+.013,z]
  if(foot[1]<floor.y||Math.abs(foot[1]-y)>RADIUS||p.waterAt(foot)||p.standBlocker(foot,ignore))return
  if(hit.id===key+'-7'){
    if(!yuquanShoulder(w,foot,ignore))return
  }else if(hit.id===side.id){
    if(!onSide(side.active,45,foot[1])||!onSide(side.prior,45,foot[1]))return
  }else if(hit.id!==floor.id||!surveyFoot(w,foot,false))return
  return foot
}

export function yuquanFoot(w:World,q:Vec,held:string[],change:number):Vec|undefined{
  const span=survey(w,q,change)
  if(!span)return
  const {s}=span,p=w.physics,[x,y,z]=q,ignore=['player',...held]
  const target=road(span,q)
  // The two original end walls are shorter than a foot. A sole can
  // overlap the existing concrete where the centre ray sees soil.
  let lip=false
  if(z> -197.5||z< -236){
    const south=z> -197.5,first=south?124:65
    const id=south?'surface.wall-ground.-14.-7':'surface.wall-ground.-14.-8'
    const wall=s.pages.get(s.cell(x,z))?.find(r=>!r.layer&&r.key===id)
    if(wall&&wall.length===(south?174:107)){
      const tape=s.triangles(wall,true).subarray(first*9,(first+2)*9)
      const side=priorSide(tape,[x,y+2*RADIUS,z])
      lip=side!==undefined&&Math.abs(RADIUS-side+.013)<=.025
    }
  }
  if(!lip&&!target)return westFoot(w,span,q,ignore)
  p.ensure(q)
  if(!lip&&!surveyFoot(w,q,true)){
    // Beside a grid seam a tiny reconstructed mesh can terminate on
    // the contact. Reuse the full streamed cell only when every vertex
    // under this sole is unchanged, excluding both new deck pages.
    const {x:ox,z:oz,step}=s.shape
    for(let i=Math.floor((x-RADIUS-ox)/step);i<=Math.floor((x+RADIUS-ox)/step)+1;i++){
      for(let j=Math.floor((z-RADIUS-oz)/step);j<=Math.floor((z+RADIUS-oz)/step)+1;j++)
        if(span.e.heights.has(j*s.cols+i))return
    }
    const past=p.cast([x,y+3*RADIUS,z],q,RADIUS,[...ignore,key+'-7',key+'-8'],true)
    if(!past?.id.startsWith('surface.ground.')||Math.abs(2*RADIUS+.013-past.distance)>.025)return
  }
  const level=target?.y??s.height(x,z)
  const top=level+3*RADIUS
  const contact=p.cast([x,top,z],[x,level,z],RADIUS,ignore,true)
  // surveyedCrossing only installs this sampler after authenticating
  // both asphalt sleeves. A shoe can meet either side of their shared
  // seam while its centre ray remains over the opposite face.
  const approach=lip&&s.roads?.survey&&(contact?.id==='surface.relief-steps-855268106.-14.-7'||
    contact?.id==='surface.relief-steps-188246586.-14.-8')
  if(!contact||!deck(contact.id)&&!approach&&!(lip&&(edge(contact.id)||contact.id.startsWith('surface.ground.'))))return
  const foot:Vec=[x,top-contact.distance-RADIUS+.013,z]
  if(Math.abs(foot[1]-level)>RADIUS||p.waterAt(foot)||p.standBlocker(foot,ignore))return
  if(Math.abs(y-foot[1])<.01&&!p.standBlocker(q,ignore))return [...q]
  return foot
}

// A rolling ball (or the free part of a dribble) belongs to its own
// column. Replay the same sphere over the old grid and the signed road,
// retaining the air gap for the descent and the full solver state.
export function yuquanBall(w:World,id:string,q:Vec,r:number,change:number){
  const floor=yuquanFloor(w,q,change)
  if(!floor)return
  const [x,y,z]=q,p=w.physics,s=p.stream!.data,from=y+2*r+.05
  if(y<floor.old||y>floor.old+HEIGHT)return
  const prior=priorBed(s,x,z,floor.old,r,{top:from,travel:from-floor.old+.18,grid:p.water.floor})
  if(prior===undefined||prior<floor.old+r-.002||prior>floor.old+2*r)return
  const gap=y-prior
  if(gap<-.004||gap>HEIGHT-r)return
  const top=floor.y+2*r+.05,at:Vec=[x,floor.y,z]
  p.ensure(at)
  const hit=p.cast([x,top,z],at,r,[id],true)
  if(!hit||!deck(hit.id)||Math.abs(top-hit.distance-r-floor.y)>.003||p.waterAt(at))return
  return {gap,y:top-hit.distance+gap}
}

// A four-wheel chassis can span a hollow deeper than the middle ray's
// tolerance. Prove each old hub against the pre-fit survey individually.
export function yuquanTyres(w:World,e:Entity,v:Vehicle,foot:Vec){
  const r=e.ride!,s=w.physics.stream!.data,edits=s.layers?.relief?.entries
  if(!r.cabin||!v.springs||!edits||v.axles?.air||v.fall)return false
  for(let i=0;i<4;i++){
    const radius=i<2?r.frontRadius??r.wheelRadius:r.wheelRadius
    const local:Vec=[hubX(r,i),radius+v.springs[i],(i<2?r.frontHub!:r.rearHub!)[2]]
    const [x,y,z]=vadd(foot,toVehicle(local,v.yaw,v.pitch,v.roll))
    if(s.isWet(x,z)||Math.abs(y-radius-s.height(x,z,s.grid,edits.heights))>.08)return false
  }
  return true
}
