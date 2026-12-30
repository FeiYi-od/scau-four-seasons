// SPDX-License-Identifier: MIT
import R from '@dimforge/rapier3d-compat'
import type {World} from './world'
import type {Save} from './protocol'
import {HEIGHT,RADIUS} from './protocol'
import type {SurfaceData} from '../content/surface'
import type {Vec} from '../content/schema'
import {lectureKind,lectureWall,terraceKind,terraceSite} from '../content/lectureSteps'
import {delta,rot,vadd,xyz,yawQ,zero} from './math'

// validateLectures pins both ends of the translation, owner and face
// count. A wall on a matching page of a later export is insufficient.
export const lectureFace=(id:string)=>id.startsWith('surface.'+lectureKind+'.')
function shiftedSides(s:SurfaceData,id:string){
  if(!lectureWall(id))return
  const edits=s.layers?.relief?.entries?.spec.walls?.find(([key])=>key===id)?.[2]
  return edits?.length&&edits.every(t=>t[1]===lectureKind)?edits:undefined
}
export const lectureRiser=(s:SurfaceData,face:string,id:string)=>lectureFace(face)&&!!shiftedSides(s,id)

const eastFace=(id:string)=>id.startsWith('surface.'+terraceKind+'.')
/** The east hall sits on a proven solid plinth higher than the general
 * 3 m limit. Reuse its signed fill only for a matching old campus survey.
 * No generic limit change, no lift from a deck beneath the same column. */
export function solidTerrace(w:World,id:string,dy:number){
  if(!eastFace(id))return false
  const atlas=w.def.atlas,entries=w.physics.stream?.data.layers?.relief?.entries
  const site=entries?.sites.get(terraceKind)
  return !!site&&terraceSite(site)&&!!entries?.buries(id,dy)&&
    atlas?.contact?.sha256==='ace3d87bafe448da4038c346078cdb255c5dc60791b66d6b9aea1290c7592236'&&
    atlas.geometry?.sha256==='e74b7c7ef72a54c369af5f9863853078583037fc7ad347261bf22000b94cd5f2'
}

// Surveyed glass b4c0c500 is set 3.20 m inside the original 20.44 ×
// 22.82 m semi-axes. An obstructed old point stays on its own side of
// this curve. No path across a doorway, through a mullion or to a seat.
function terraceGlass(w:World,[x,y,z]:Vec,floor:{id:string;y:number},wall:string){
  if(Math.abs(floor.y-5.62)>.001||floor.y-y<=HEIGHT||!solidTerrace(w,floor.id,floor.y-y)||
      !/^surface\.wall-urban(?:_near)?\.(23|24)\.(17|18|19)$/.test(wall))return
  const a=20.44-3.20,b=22.82-3.20,cx=771.81,cz=587.21
  const r=(u:number,v:number)=>Math.hypot((u-cx)/a,(v-cz)/b)
  const start=r(x,z)
  if(Math.abs(start-1)>.056)return
  const side=start>=1?1:-1
  return {
    // The outer stone bench extends to the 2.21 m inset. Allow the
    // plinth width and the same sole, on this one continuous floor.
    span:Math.ceil((3.20-2.21+RADIUS+.005)*100),
    face:eastFace,
    outward:(u:number,v:number)=>side*((u-x)*(x-cx)/(a*a)+(v-z)*(z-cz)/(b*b))>0&&side*(r(u,v)-start)>0,
  }
}

// clocktower.room: these solid platforms have no underneath. The buried
// contact can project into the glass or a post. Its only permissible exit
// is onto the same ring, away from the glass, before rising through it.
export function lectureRing(w:World,[x,y,z]:Vec,floor:{id:string;y:number},wall:string){
  if(eastFace(floor.id))return terraceGlass(w,[x,y,z],floor,wall)
  const s=w.physics.stream!.data,h=floor.y
  // This corner has a second, unmoved close-range glass page. Rapier
  // can report either one first. Neither is excluded from the sweep.
  const signed=wall==='surface.wall-urban_near.21.17'?'surface.wall-urban.21.17':wall
  if(!lectureRiser(s,floor.id,signed)||h-y<=HEIGHT||!s.layers?.relief?.entries?.buries(floor.id,h-y))return
  const hall=[[698.47,574.47,14.91,14.83,4.06],[732.4,579.20,15.93,17.81,4.75]]
    .find(row=>Math.abs(h-row[4])<.001)
  if(!hall)return
  const [cx,cz,rx,rz]=hall,dx=x-cx,dz=z-cz
  // Original glazing at -3.25, frame at -2.982. The 72-sided chords
  // are inside the ellipse. Do not seek an exit for an interior room.
  const a=rx-3.25,b=rz-3.25
  const radius=(u:number,v:number)=>Math.hypot((u-cx)/a,(v-cz)/b)
  if(radius(x,z)<Math.cos(Math.PI/72)-.002||radius(x,z)>1.06)return
  return {
    // Steel post, largest wire moulding, capsule and clearance skin.
    span:Math.ceil((.206+.061+RADIUS+.005)*100),
    face:lectureFace,
    outward:(u:number,v:number)=>(u-x)*dx/(a*a)+(v-z)*dz/(b*b)>0&&radius(u,v)>1,
  }
}

function mesh(tape:Float32Array){
  return new R.TriMesh(tape,Uint32Array.from({length:tape.length/3},(_,i)=>i))
}

// The shifted side of the lower flight can occupy a formerly clear
// part of the pavement. Prove penetration by the moved faces alone,
// replay the complete original page and stay on that side of the rail.
export function besideRail(w:World,data:Save,from:Vec,at:Vec,floor:{id:string;y:number},
                           wall:string,held:string[],marker:boolean):Vec|undefined{
  const p=w.physics,s=p.stream!.data
  if(!floor.id.startsWith('surface.ground.')||!lectureFace(wall)&&!shiftedSides(s,wall))return
  const [x,y,z]=from,entries=s.layers!.relief!.entries!,pages=s.pages.get(s.cell(x,z))??[]
  if(Math.abs(y-s.height(x,z,s.grid,entries.heights)-.013)>.025)return
  const q=rot(yawQ(0)),o=xyz(zero()),lo=RADIUS+.015,hi=HEIGHT-RADIUS+.013
  const body=new R.Capsule((hi-lo)/2,RADIUS+.0005),head:Vec=[0,(hi+lo)/2,0]
  const ignore=['player',...held],skip=[...ignore]
  const prior:R.TriMesh[]=[],normals:R.Vector[]=[]
  // A side can be represented on both the main and near-contact pages.
  // For each page skipped below, the entire previous mesh stays active.
  for(const page of pages){
    if(page.support&&lectureFace(page.key))skip.push(page.key)
    const edits=shiftedSides(s,page.key)
    if(!edits||page.layer||page.support)continue
    const next=mesh(Float32Array.from(edits.flatMap(row=>row[3]),n=>n*.01))
    const hit=body.contactShape(xyz(vadd(at,head)),q,next,o,q,0)
    if(!hit||hit.distance>=0)continue
    if(hit.distance<=-RADIUS)return
    normals.push(hit.normal1)
    prior.push(mesh(s.triangles(page,true)))
    skip.push(page.key)
  }
  if(!prior.length||!skip.includes(wall)||p.standBlocker(at,skip))return
  function priorBlocked(a:Vec,b:Vec){
    const move=delta(b,a)
    return prior.some(prev=>body.castShape(xyz(vadd(a,head)),q,xyz(move),prev,o,q,o,0,1,true))
  }
  for(let i=1;i<=Math.round(RADIUS*100);i++)for(let j=0;j<32;j++){
    const du=Math.cos(j*Math.PI/16)*i*.01,dv=Math.sin(j*Math.PI/16)*i*.01
    if(normals.some(n=>du*n.x+dv*n.z>=0))continue
    const u=x+du,v=z+dv,ground=p.support([u,floor.y,v],.04,.04,ignore)
    if(ground?.id!==floor.id||Math.abs(ground.y-floor.y)>.012)continue
    const top=ground.y+3*RADIUS,sole=p.cast([u,top,v],[u,ground.y,v],RADIUS,ignore,true)
    if(sole?.id!==floor.id)continue
    const point:Vec=[u,top-sole.distance-RADIUS+.013,v],via:Vec=[u,y,v]
    if(Math.abs(point[1]-ground.y)>.025||p.standBlocker(point,ignore,0,.004)||p.waterAt(point)||
       p.traceWalk(at,point,skip)||priorBlocked(from,via)||priorBlocked(via,point))continue
    const length=Math.ceil(i/3)
    let clear=true
    for(let k=1;k<length;k++){
      const test=p.support([x+du*k/length,floor.y,z+dv*k/length],.03,.03,ignore)
      if(test?.id!==ground.id||Math.abs(test.y-ground.y)>.012){clear=false;break}
    }
    if(!clear)continue
    const offset=delta(point,from)
    if(!marker&&held.some(id=>{
      const item=data.objects[id],shape=p.object(id).collider(0).shape
      const end=vadd(item.p,offset)
      if(p.blocked(end,shape,ignore,item.q)||
         prior.some(prev=>shape.castShape(xyz(item.p),rot(item.q),xyz(offset),prev,o,q,o,0,1,true)))return true
      if(shape instanceof R.Ball)return !!p.cast(item.p,end,shape.radius,ignore)
      const n=Math.ceil(Math.hypot(...offset)/.01)
      for(let k=0;k<n;k++)if(p.blocked(vadd(item.p,offset,k/n),shape,ignore,item.q))return true
      return false
    }))continue
    return point
  }
}
