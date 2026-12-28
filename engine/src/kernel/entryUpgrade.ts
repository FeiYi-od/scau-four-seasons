// SPDX-License-Identifier: MIT
import R from '@dimforge/rapier3d-compat'
import type {World} from './world'
import type {Save,Vehicle} from './protocol'
import {DT,HEIGHT,RADIUS} from './protocol'
import type {Entity,Vec} from '../content/schema'
import type {SurfaceData} from '../content/surface'
import {entryKerb} from '../content/entryKerb'
import {marketBay} from '../content/songshan'
import {chassisCenter} from '../systems/cabin'
import {parkingPose} from '../systems/chassis'
import {rollAxles} from '../systems/axles'
import {vehicleBody,vehicleFoot,vehicleClearance,vehicleQ} from '../systems/riding'
import {stairId} from '../content/entrance'
import {besideRail,lectureRing} from './lectureUpgrade'
import {delta,dist,plane,rot,vadd,xyz,yawQ,zero} from './math'
import {isLoose} from '../systems/dribble'

const apronRecipe='src/campus/avenue24.py#apply'
const portalRecipe='tools/terrain_survey/qilin_portal.py#fit'
const portalWall='surface.wall-ground.13.-6'
export function gateSlab(s:SurfaceData,id:string){
  if(!id.startsWith('surface.southwest-slab.')||!s.layers?.relief?.entries?.spec.recipes?.includes(apronRecipe))return false
  const source=s.layers.source(id)
  return source?.path==='campus/southwest.bin.gz'&&
    source.sha256==='1b9ab4addc5406e7df6f2ac6efb9f85102431e20e0e4aec2e7ff933a8bb19826'
}
export function sameEntryFace(s:SurfaceData,a:string,b:string){
  return a===b||gateSlab(s,a)&&gateSlab(s,b)
}

// The entrance packet adds support over the old soil. A roof on the
// same ray, a landing across a wall and an unrelated deck are never
// candidates. Adjacent treads can share an edge within one staircase.
export function entrySurface(s:SurfaceData,id:string){
  const relief=s.layers?.relief
  return stairId(id)||!!relief&&entryKerb(relief.spec,id)||gateSlab(s,id)
}
export function entryFloor(s:SurfaceData,x:number,z:number){
  const relief=s.layers?.relief,entries=relief?.entries
  if(!entries||!s.pages.get(s.cell(x,z))?.some(r=>r.support&&(r.layer==='relief'||r.kind==='southwest-slab')&&entrySurface(s,r.key)))return
  const steps=s.levels(x,z).filter(hit=>entrySurface(s,hit.id))
  const top=steps.at(-1)
  if(top&&steps.every(f=>f.id===top.id&&top.y-f.y<.24)){
    const dy=top.y-s.height(x,z)
    if(gateSlab(s,top.id)){
      // The slab itself is unchanged. Only columns that have lost a
      // verified cap of soil can acquire that slab as their new floor.
      const change=relief.at(x,z,'entries')
      return change<0&&dy>=0&&dy<=-change?top:undefined
    }
    if(dy>=-.003&&dy<HEIGHT||entries.buries(top.id,dy))return top
  }
}

// Pitch shifts the foot relative to the stored vehicle centre. Solve
// twice so the original chassis (or the occupied seat) retains its XZ.
export function refitOnGrade(w:World,e:Entity,v:Vehicle,base:Vec,body:Vec,rider?:Vec){
  const p=w.physics,r=e.ride!
  // An untouched bay is solved once on the new surface. Reusing that
  // pose avoids sub-millimetre pitch differences from a later Rapier
  // query after loading the save. A recalled or edited bike must still
  // use its own contacts even if it happens to be near its old place.
  const parked=!rider&&!r.cabin&&!r.cart&&v.lastUsed===undefined&&v.speed===0&&v.steer===0&&
    v.odometer===0&&v.roll===0&&v.yaw===(e.yaw??0)&&p.fleet.fittedBay(e.id)
  if(parked&&(v.pitch===r.parkPitch&&body.every((n,i)=>n===Math.fround(e.p[i]))||
     v.pitch===parked.pitch&&body.every((n,i)=>n===parked.p[i]))){
    const at=vehicleFoot(parked.p,r,v.yaw,parked.pitch)
    if(Math.abs(at[1]-base[1])<=.12)return {p:at,pitch:parked.pitch,roll:0,springs:undefined}
  }
  const first=parkingPose(p,e,base,v.yaw)
  if(!first)return
  const anchor=rider?chassisCenter(rider,r,{...v,...first}):vehicleFoot(body,r,v.yaw,first.pitch,first.roll)
  const fit=parkingPose(p,e,[anchor[0],base[1],anchor[2]],v.yaw)
  if(fit&&!fit.axles?.air&&Math.abs(fit.p[1]-base[1])<=.12)return fit
  // When a tyre straddles the end of a new stone course, a second
  // centre ray starts below its lip. Use the first proven round-wheel
  // contacts as the previous pose for the same rolling solver. No
  // lateral search, input or displacement of the saved chassis.
  if(fit||rider||r.cabin||r.cart||v.speed||v.steer||v.roll||v.coast||Math.abs(first.p[1]-base[1])>.12)return
  const s=p.stream?.data,entries=s?.layers?.relief?.entries
  if(!s||!entries?.spec.courses)return
  const floor=entryFloor(s,base[0],base[2])
  if(!floor||!entries.spec.courses.some(c=>floor.id.startsWith('surface.'+c.kind+'.')&&
     entries.retiredWalls.has(c.wall)))return
  let pose={p:first.p,yaw:v.yaw,pitch:first.pitch,steer:0,roll:0}
  for(let pass=0;pass<5;pass++){
    const [x,,z]=vehicleFoot(body,r,v.yaw,pose.pitch)
    const next=rollAxles(p,r,pose,[x,base[1],z],v.yaw,0,0,undefined,0,DT)
    if(typeof next==='string'||next.axles?.air||Math.abs(next.pitch)>.18||Math.abs(next.p[1]-base[1])>.12)return
    if(plane(vehicleBody(next.p,r,v.yaw,next.pitch),body)<.00001)return {...next,roll:0,springs:undefined}
    pose={...pose,p:next.p,pitch:next.pitch}
  }
}

/** Original parking data belongs to the old survey. Only at world creation,
 * fit unattended shared bikes on a signed landing or amended dry grid.
 * The authored entity and any subsequently loaded or driven pose stay intact. */
export function parkAtEntries(w:World){
  const p=w.physics,s=p.stream?.data,relief=s?.layers?.relief
  if(!s||!relief?.entries)return
  let changed=false
  for(const e of w.rides){
    const r=e.ride!,v=w.state.vehicles[e.id]
    if(r.parkPitch===undefined||r.cabin||r.cart||!r.access||!e.tags?.includes('shared'))continue
    const old=p.p(e.id)
    const plaza=w.def.packs.includes('campus.songshan')?marketBay(s,e.id,old,vehicleFoot(old,r,v.yaw,v.pitch)):undefined
    const body=plaza?.center??old,[x,y,z]=vehicleFoot(body,r,v.yaw,v.pitch)
    const step=plaza?.floor??entryFloor(s,x,z),change=relief.at(x,z,'entries')
    if((step?!plaza&&!stairId(step.id):!change)||s.isWet(x,z))continue
    const grade=s.height(x,z)
    if(!plaza&&Math.abs(y-grade+change)>.18)continue
    // Mirror the old-save check: a rise on the unamended earth can
    // move an original parking bay, never one on a different deck.
    if(!step&&s.levels(x,z).some(h=>!h.id.startsWith('surface.ground.')&&Math.abs(h.y-y)<.18))continue
    const base:Vec=[x,step?.y??grade,z]
    p.ensure(base)
    const hit=p.support(base,.06,.09,[e.id])
    if(!hit||(step?hit.id!==step.id:!hit.id.startsWith('surface.ground.'))||
       Math.abs(hit.y-base[1])>.012||p.waterAt(base))continue
    if(!step)base[1]=y+change
    const fit=refitOnGrade(w,e,v,base,body)
    if(!fit)throw Error('Invalid entrance parking '+e.id)
    // A tyre on a seam moves sideways as pitch changes. Require the
    // computed axle pose to agree with the original chassis centre
    // within a millimetre and check clearance at that exact centre.
    const [u,,vZ]=vehicleFoot(body,r,v.yaw,fit.pitch,fit.roll)
    const at:Vec=[u,fit.p[1],vZ]
    if(plane(fit.p,at)>.001||vehicleClearance(p,e,at,v.yaw,fit.pitch,0,false,fit.roll))
      throw Error('Invalid entrance parking '+e.id)
    const centre=vehicleBody(at,r,v.yaw,fit.pitch,fit.roll)
    v.pitch=fit.pitch;v.roll=fit.roll
    const q=vehicleQ(v.yaw,fit.pitch,fit.roll)
    p.warp(e.id,centre,q)
    p.fleet.fitBay(e.id,q,fit.pitch)
    changed=true
  }
  if(changed)p.world.propagateModifiedBodyPositionsToColliders()
}

export function priorSide(tape:Float32Array,from:Vec){
  const identity=rot(yawQ(0)),origin=xyz(zero())
  const mesh=new R.TriMesh(tape,Uint32Array.from({length:tape.length/3},(_,i)=>i))
  const side=new R.Ball(RADIUS).castShape(xyz(from),identity,xyz([0,-2*RADIUS,0]),
    mesh,origin,identity,origin,0,1,true)
  if(side)return 2*RADIUS*side.time_of_impact
}

// A sloping bed may touch a moving ball off-centre. Recreate only the
// one to four original grid cells under the sphere, using the same
// diagonal and welded edges as the streamed contact mesh. Never move a
// ball based on the height of the centre ray alone.
export function priorBed(s:SurfaceData,x:number,z:number,old:number,r:number,
    cast?:{top:number;travel:number;grid?:Int16Array}){
  const entries=s.layers?.relief?.entries
  if(!entries||r<=0||r>s.shape.step/2||!s.inBounds(x,z,r))return
  if(Math.abs(old-s.height(x,z,s.grid,entries.heights))>.0001)return
  const mesh=surveyGround(s,x,z,r,cast?.grid)
  if(!mesh)return
  const identity=rot(yawQ(0)),origin=xyz(zero()),top=cast?.top??old+3*r,travel=cast?.travel??3*r
  const hit=new R.Ball(r).castShape(xyz([x,top,z]),identity,xyz([0,-travel,0]),mesh,origin,identity,origin,0,1,true)
  if(hit)return top-travel*hit.time_of_impact
}

export function surveyGround(s:SurfaceData,x:number,z:number,r:number,grid=s.grid,prior=true){
  const entries=s.layers?.relief?.entries
  if(!entries||r<=0||r>s.shape.step/2||!s.inBounds(x,z,r))return
  const {x:ox,z:oz,step}=s.shape
  const u=Math.floor((x-r-ox)/step),v=Math.floor((z-r-oz)/step)
  const cols=Math.floor((x+r-ox)/step)-u+2,rows=Math.floor((z+r-oz)/step)-v+2
  const points=new Float32Array(cols*rows*3),ix:number[]=[]
  for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
    const k=j*cols+i,a=u+i,b=v+j,idx=b*s.cols+a
    points[3*k]=ox+a*step
    points[3*k+1]=(grid[idx]-(prior?entries.heights.get(idx)??0:0))*.01
    points[3*k+2]=oz+b*step
    if(i+1===cols||j+1===rows||s.omitted(b*(s.cols-1)+a))continue
    ix.push(k,k+cols,k+1,k+1,k+cols,k+cols+1)
  }
  if(!ix.length)return
  return new R.TriMesh(points,new Uint32Array(ix),R.TriMeshFlags.FIX_INTERNAL_EDGES)
}

// A foot on the former two-metre grid can stand 60 cm above the
// centre ray. Measure the controller's skin along the actual contact
// normal instead of accepting a taller band of possible Y positions.
export function surveyContact(w:World,[x,y,z]:Vec,prior:boolean){
  const p=w.physics,s=p.stream!.data
  const bed=surveyGround(s,x,z,RADIUS,p.water.floor,prior)
  const identity=rot(yawQ(0))
  return bed?.contactShape(xyz(zero()),identity,new R.Ball(RADIUS),xyz([x,y+RADIUS,z]),identity,.037)
}

export function surveyFoot(w:World,q:Vec,prior:boolean){
  const hit=surveyContact(w,q,prior)
  return !!hit&&hit.normal1.y>0&&hit.distance>=-.002&&Math.abs(hit.distance-.012)<=.025
}

// The south-west plaza already had a signed slab. Lowering the old hill
// reveals it again, including at the outer rim where a ray sees earth.
// At Qilin the same query needs to verify the *previous* three wall faces.
export function thresholdFoot(w:World,q:Vec,delta:number,held:string[]):Vec|undefined{
  const p=w.physics,s=p.stream!.data,entries=s.layers?.relief?.entries
  const [x,y,z]=q,pages=s.pages.get(s.cell(x,z))
  if(!pages||!entries?.spec.recipes)return
  const apron=pages.some(r=>r.support&&gateSlab(s,r.key))
  const portal=!apron&&entries.spec.recipes.includes(portalRecipe)&&pages.find(r=>r.key===portalWall)
  if(!apron&&!portal||s.isWet(x,z))return
  const bed=s.height(x,z),old=bed-delta,ignore=['player',...held]
  const accepted=(id:string)=>apron?gateSlab(s,id):id===portalWall
  const soil=(id:string)=>id.startsWith('surface.ground.')
  if(portal){
    // The portal loader verifies the signed corners and all 43 source
    // faces. Only 40, 41 and 42 have moved. Do not touch other walls.
    const side=priorSide(s.triangles(portal,true).subarray(40*9),[x,y+2*RADIUS,z])
    if(side===undefined||Math.abs(RADIUS-side+.013)>.025)return
  }
  const step=apron&&s.levels(x,z).find(h=>gateSlab(s,h.id)&&h.y>=bed)
  const base=step?step.y:bed
  if(Math.abs(y-old)>RADIUS&&Math.abs(y-base)>RADIUS)return
  const at:Vec=[x,base,z]
  p.ensure(at)
  const floor=p.support(at,.06,.09,ignore)
  if(!floor||!soil(floor.id)&&!accepted(floor.id)||Math.abs(floor.y-base)>.012)return
  const top=base+3*RADIUS,hit=p.cast([x,top,z],at,RADIUS,ignore,true)
  if(!hit||!accepted(hit.id)&&!soil(hit.id))return
  const sole=top-hit.distance-RADIUS+.013
  if(sole-base>RADIUS||p.waterAt(at))return
  // An already exposed slab did not move. Retain its solver skin if
  // the complete capsule remains clear, even over the edge of the bed.
  if(apron&&accepted(hit.id)&&Math.abs(sole-y)<=.01&&!p.standBlocker(q,ignore)){
    if(!delta&&Math.abs(floor.y-y)<=.025)return
    return [...q]
  }
  if(apron&&(!delta||Math.abs(y-old)>.08))return
  at[1]=sole
  if(!p.standBlocker(at,ignore))return at
}

// A course may retire all vertical sides of the old pavers. They are
// gone from live physics, but a saved shoe could have been supported by
// a seam up to 31 cm above the centre ray. Replay that one archived mesh
// against the retained floor. Never register the walls in the new world.
export function courseFoot(w:World,q:Vec,held:string[]):Vec|undefined{
  const p=w.physics,s=p.stream!.data,entries=s.layers?.relief?.entries
  if(!entries?.spec.courses)return
  const [x,y,z]=q,cell=s.cell(x,z)
  for(const {kind,wall} of entries.spec.courses){
    const old=entries.retiredWalls.get(wall)
    if(!old||s.cell(old.x,old.z)!==cell)continue
    const face=s.pages.get(cell)?.find(r=>r.support&&r.layer==='relief'&&r.kind===kind&&
      r.x===old.x&&r.z===old.z)?.key
    if(!face||s.isWet(x,z))continue
    const step=entryFloor(s,x,z),grade=step?.y??s.height(x,z)
    if(step&&step.id!==face||Math.abs(y-grade)>RADIUS)continue
    p.ensure(q)
    const ignore=['player',...held],skip=[...ignore,face]
    const from:Vec=[x,y+2*RADIUS,z]
    const active=p.cast(from,q,RADIUS,skip,true)
    if(active&&!active.id.startsWith('surface.ground.')||p.standBlocker(q,skip))continue
    const distance=priorSide(s.triangles(old),from)
    if(distance===undefined||active&&active.distance<distance||Math.abs(from[1]-distance-RADIUS+.013-y)>.025)continue
    // At the outer edge the ray may still see dirt, but the round toe
    // must be resting on this course, with the complete capsule clear.
    const base:Vec=[x,grade,z],floor=p.support(base,.06,.09,ignore)
    if(!floor||Math.abs(floor.y-grade)>.012||
        (step?floor.id!==face:!floor.id.startsWith('surface.ground.')))continue
    const top=grade+3*RADIUS
    const hit=p.cast([x,top,z],base,RADIUS,ignore,true)
    if(hit?.id!==face)continue
    const sole=top-hit.distance-RADIUS+.013,at:Vec=[x,sole,z]
    if(Math.abs(sole-y)<=RADIUS&&sole-grade<=RADIUS&&!p.waterAt(at)&&!p.standBlocker(at,ignore))return at
  }
}

/** A previously clear foot may rise into the corner of a pavilion column
 * or descend beside a stair cheek. Stay on that one floor, within shoe
 * radius except at a signed solid ring. Never sweep across the wall. */
export function besideEntry(w:World,data:Save,from:Vec,rise:number,oldBed:number,held:string[],marker=false){
  const p=w.physics,s=p.stream!.data,a=data.state.actor,[x,y,z]=from
  if(!rise||Math.abs(y-oldBed)>.08||s.isWet(x,z)||!marker&&
      (!a.grounded||a.water||a.transition||a.riding||a.seated||a.stance||a.righting||a.loading||
       a.reach||a.tether||a.flight||isLoose(a.dribble)))return
  const ignore=['player',...held],at:Vec=[x,y+rise,z]
  p.ensure(at)
  let obstacle=p.standBlocker(at,ignore)
  // A held item can meet the new column before the shoulder. Treat it
  // as one body for this correction. Do not pull an item through a post.
  if(!marker&&!obstacle&&rise>0)for(const id of held){
    const item=data.objects[id]
    obstacle=p.blocked(vadd(item.p,[0,rise,0]),p.object(id).collider(0).shape,ignore,item.q)
    if(obstacle)break
  }
  if(!obstacle)return
  const floor=p.support(at,.09,.12,ignore)
  if(!floor)return
  const up=rise>0
  if(up&&floor.id.startsWith('surface.ground.'))return besideRail(w,data,from,at,floor,obstacle,held,marker)
  const ring=up?lectureRing(w,from,floor,obstacle):undefined
  if(up?(!stairId(floor.id)||!obstacle.startsWith('surface.wall-built.')&&!ring):
    (!floor.id.startsWith('surface.ground.')||!stairId(obstacle)))return
  const id=up?floor.id:obstacle
  if(!s.pages.get(s.cell(x,z))?.some(r=>r.key===id&&r.support&&r.layer==='relief'&&
      s.layers?.relief?.entries?.sites.has(r.kind)))return
  // At the original altitude the only permissible new obstruction is
  // this exact tread. Both the horizontal and vertical segments must
  // clear every other collider, in particular the entire column.
  // The same flat deck can continue across the 32 m page cut.
  const decks=ring?s.pages.get(s.cell(x,z))!.filter(r=>r.support&&ring.face(r.key)).map(r=>r.key):[id]
  const old=[...ignore,...decks]
  if(p.standBlocker(from,old)||p.waterAt(from))return
  function clearHand(via:Vec,end:Vec){
    if(marker)return true
    for(const id of held){
      const item=data.objects[id],shape=p.object(id).collider(0).shape,body=w.defs.get(id)?.body
      const above=vadd(item.p,delta(end,from)),mid=vadd(item.p,delta(via,from))
      // Most rejected candidates already touch at the final position.
      // Sweep actual spheres continuously. Recheck other carried shapes
      // with their recorded orientation along both segments.
      if(p.blocked(above,shape,ignore,item.q))return false
      for(const [a,b] of [[item.p,mid],[mid,above]]){
        if(body?.shape==='ball'){
          if(p.cast(a,b,body.radius,old))return false
        }else{
          const n=Math.ceil(dist(a,b)/.02),offset=delta(b,a)
          for(let i=0;i<n;i++)if(p.blocked(vadd(a,offset,i/n),shape,old,item.q))return false
        }
      }
    }
    return true
  }
  const limit=ring?.span??Math.round(RADIUS*100)
  for(let i=1;i<=limit;i++)for(let j=0;j<32;j++){
    const angle=j*Math.PI/16,d=i*.01
    const u=x+Math.cos(angle)*d,v=z+Math.sin(angle)*d
    const hit=p.support([u,floor.y,v],.12,.12,ignore)
    if(!hit)continue
    if(ring){
      if(!ring.outward(u,v)||!decks.includes(hit.id)||Math.abs(hit.y-floor.y)>.001)continue
    }else if(hit.id!==floor.id||Math.abs(hit.y-floor.y)>.1)continue
    const top=hit.y+3*RADIUS,foot=p.cast([u,top,v],[u,hit.y,v],RADIUS,ignore,true)
    if(!foot||(ring?!decks.includes(foot.id):foot.id!==floor.id))continue
    const point:Vec=[u,top-foot.distance-RADIUS+.013,v],via:Vec=[u,y,v]
    if(Math.abs(point[1]-hit.y)>RADIUS||p.standBlocker(point,ignore,0,.004)||p.waterAt(point)||
       p.standBlocker(via,old)||p.traceWalk(from,via,old)||p.traceWalk(via,point,old)||
       !clearHand(via,point))continue
    if(ring){
      const n=Math.ceil(d/.04)
      let intact=true
      for(let j=1;j<n;j++){
        const h=p.support([x+(u-x)*j/n,floor.y,z+(v-z)*j/n],.01,.01,ignore)
        if(!h||!decks.includes(h.id)||Math.abs(h.y-floor.y)>.001){intact=false;break}
      }
      if(!intact)continue
    }
    return point
  }
}
