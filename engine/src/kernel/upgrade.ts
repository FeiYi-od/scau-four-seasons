// SPDX-License-Identifier: MIT
import R from '@dimforge/rapier3d-compat'
import type {World} from './world'
import type {Position,Save,Vehicle} from './protocol'
import {playerSensorPoint} from './zones'
import {HEIGHT,RADIUS,rest} from './protocol'
import {clearChangedFoot,courtTransfer,type MovedFixtures} from './streetUpgrade'
import {besideEntry,courseFoot,entryFloor,entrySurface,gateSlab,priorBed,refitOnGrade,sameEntryFace,surveyFoot,thresholdFoot} from './entryUpgrade'
import type {SurfaceData} from '../content/surface'
import {marketBay,songshanFoundation} from '../content/songshan'
import {priorPoolSole} from '../content/hs2Pool'
import {priorEngineeringSole} from '../content/hs2Engineering'
import {stairId} from '../content/entrance'
import {lectureFace,lectureRiser,solidTerrace} from './lectureUpgrade'
import {seatingFoot} from './seatingUpgrade'
import {entryKerb} from '../content/entryKerb'
import {onCoping} from './copingFoot'
import {onCourtEdge} from './courtFoot'
import {huashanCourtFoot} from './huashanCourtRecovery'
import {enclosedArrival,revisedRoof} from './fiveRecovery'
import {archFoot,archShoulder} from './archUpgrade'
import {yuquanFloor,yuquanFoot,yuquanTyres,yuquanBall,yuquanShoulder} from './yuquanUpgrade'
import {zhiyuanFoot} from './zhiyuanUpgrade'
import {courtyardCabin} from './gradedCabin'
import {landingFoot} from './landingUpgrade'
import {jiaosanFoot} from './jiaosanUpgrade'
import {poyangFoot} from './poyangUpgrade'
import {yanshanApron} from '../content/yanshanFootings'
import {looseRadius} from '../content/basket'
import {shallowKerb,shoreId} from '../content/relief'
import {validateSave} from './restore'
import {bike,patrol} from '../systems/collection'
import {upgradeDialogue} from './dialogueUpgrade'
import {refitBridge} from './bridgeUpgrade'
import {actorHeight} from '../systems/stance'
import {isLoose} from '../systems/dribble'
import {validCommunity,atPost} from '../systems/community/restore'
import {chassisCenter,hubX,pilot} from '../systems/cabin'
import {parkingPose} from '../systems/chassis'
import {cabinTransfer,cartSeatTransfer,passengerFrame,planTransfer,transferSample} from '../systems/transfer'
import {relocateBasket} from '../systems/basket'
import {toVehicle,vehicleBody,vehicleClearance,vehicleFoot,vehicleQ} from '../systems/riding'
import type {CastUpdate,CheckpointUpgrade,Entity,GroundChange,Refit,RetiredOffer,RetiredRoom,Vec} from '../content/schema'
import {delta,dist,forward,inBox,look,plane,rot,vadd,wave,xyz,yawQ,zero} from './math'

/** Trace the SAME walk surface from a recorded recent foothold to feet
 * that were saved on a removed seam or falling inside a stair. Do not
 * choose the topmost slab or find a new location across a railing. */
function connectedFloor(w:World,ignore:string[]){
  const p=w.physics,a=w.actor,last=w.state.lastSafe.p
  if(a.water||a.transition||a.seated||a.riding||a.stance||a.held||
      !a.grounded&&(a.v[1]>=0||a.v[1]<-3.8)||dist(last,a.p)>8)return
  p.ensure(last)
  const origin=p.support(last,.23,.29,ignore)
  if(!origin)return
  const n=Math.max(1,Math.ceil(plane(last,a.p)/.135))
  let prev:Vec=[last[0],origin.y+.015,last[2]]
  for(let i=1;i<=n;i++){
    const q:Vec=[last[0]+(a.p[0]-last[0])*i/n,prev[1],last[2]+(a.p[2]-last[2])*i/n]
    const hit=p.support(q,.23,.26,ignore)
    if(!hit)return
    q[1]=hit.y+.015
    if(p.traceWalk(prev,q,ignore)||p.standBlocker(q,ignore,.14))return
    prev=q
  }
  if(Math.abs(prev[1]-a.p[1])>.98||!a.grounded&&prev[1]<a.p[1])return
  return prev[1]
}

export class VehicleRestoreError extends Error{
  constructor(readonly vehicle:string,reason:'changed-vehicle-support'|'changed-vehicle-clearance',readonly obstacle?:string){
    super(reason)
  }
}

// Teaching Hall Four keeps its original solid stair cheeks. They are
// urban masonry, separate from the paving seen by the centre ray.
function courtRiser(s:SurfaceData,face:string,id:string){
  if(lectureRiser(s,face,id))return true
  const kind='relief-steps-205381523'
  if(!id.startsWith('surface.wall-urban.')||!face.startsWith('surface.'+kind+'.'))return false
  const site=s.layers?.relief?.entries?.sites.get(kind)
  return site?.host==='campus.plot.205381523'&&site.source==='src/campus/terrain743/terrace743.py#bed_under'
}

// The uphill contact of a round foot can sit above its centre ray. Only
// accept the named surface, allowing a shared kerb/shore edge on the bank.
// At a shared incline the centre ray and the rounded foot can hit
// different pages of one signed staircase. Require both pages, swept
// independently, to give the same physical contact within one millimetre.
function sharedTread(w:World,old:Vec,from:Vec,to:Vec,face:string,other:string,ignore:string[]){
  const p=w.physics,s=p.stream!.data,e=s.layers?.relief?.entries
  const pages=s.pages.get(s.cell(old[0],old[2]))
  const a=pages?.find(r=>r.key===face),b=pages?.find(r=>r.key===other)
  if(!a?.support||!b?.support||a.layer!=='relief'||b.layer!=='relief'||
     a.kind!==b.kind||!e?.sites.has(a.kind)||!surveyFoot(w,old,true)||
     p.standBlocker(old,[...ignore,face,other])||p.waterAt(old))return false
  const left=zero(),right=zero()
  const u=p.cast(from,to,RADIUS,[...ignore,other],true,left)
  const v=p.cast(from,to,RADIUS,[...ignore,face],true,right)
  return u?.id===face&&v?.id===other&&Math.abs(u.distance-v.distance)<.001&&dist(left,right)<.001
}

function roundSole(w:World,[x,,z]:Vec,floor:number,face:string,ignore:string[],onlyRiser=false,prior?:Vec){
  const top=floor+3*RADIUS
  const hit=w.physics.cast([x,top,z],[x,floor,z],RADIUS,ignore,true)
  // At restored entrances the source riser can still carry the uphill
  // rim of the sole above the new tread seen by the centre ray.
  if(!hit||onlyRiser&&!courtRiser(w.physics.stream!.data,face,hit.id))return
  if(!(hit.id===face||shoreId(hit.id)&&shoreId(face)||
    stairId(face)&&(hit.id.startsWith('surface.wall-built.')||courtRiser(w.physics.stream!.data,face,hit.id)||
      prior&&stairId(hit.id)&&sharedTread(w,prior,[x,top,z],[x,floor,z],face,hit.id,ignore))))return
  const y=top-hit.distance-RADIUS+.013
  if(y-floor<=RADIUS)return y
}

// Some original risers carried the outside of a foot without appearing
// in the centre ray. Reproduce that contact on the unchanged wall mesh
// with the new treads excluded. Never infer an old foothold from a loose
// height band, or translate a roof, a rider or an airborne pose.
function entryEdge(w:World,q:Vec,step:{id:string;y:number},ignore:string[]){
  const p=w.physics,[x,y,z]=q,s=p.stream!.data
  if(Math.abs(y-step.y)>RADIUS||lectureFace(step.id))return
  p.ensure(q)
  const pages=s.pages.get(s.cell(x,z))??[]
  const skip=[...ignore,...pages.filter(r=>r.layer==='relief'&&stairId(r.key)).map(r=>r.key)]
  const top=y+2*RADIUS
  const prior=p.cast([x,top,z],q,RADIUS,skip,true)
  if(!prior||!pages.some(r=>r.key===prior.id&&!r.layer&&
     (r.kind==='wall-built'||r.kind==='wall-urban'&&courtRiser(s,step.id,r.key)))||
     Math.abs(top-prior.distance-RADIUS+.013-y)>.025||p.standBlocker(q,skip))return
  const at:Vec=[x,step.y,z],contact=p.support(at,.06,.09,ignore)
  if(contact?.id!==step.id||Math.abs(contact.y-step.y)>.012||p.waterAt(at))return
  const sole=roundSole(w,q,step.y,step.id,ignore)
  if(sole===undefined)return
  // A retained riser already supports this pose. Keep its original solver
  // skin when the new surface still clears the full capsule.
  if(Math.abs(sole-y)<.01&&!p.standBlocker(q,ignore))return 0
  if(!p.standBlocker([x,sole,z],ignore))return sole-y
}

// A sleeping ball does not fall when a court is lowered. A rolling one
// may be entirely below a raised patch before the first collision step.
// Require the signed old ground contact and a clear, full-size sphere on
// the new bed. Keep its spin, velocity, sleep state and horizontal position.
function fitGroundBalls(w:World,data:Save,entriesOnly:boolean){
  const p=w.physics,s=p.stream!.data,relief=s.layers?.relief,a=data.state.actor
  if(!relief?.spec.terraces&&!relief?.spec.entries)return
  const moved=new Map<string,Vec>()
  for(const id of p.dynamic){
    const e=w.defs.get(id),r=looseRadius(e)
    if(!r||r<=.002||!e?.grip||a.held===id||a.device?.offhand?.id===id)continue
    const object=data.objects[id],[x,y,z]=object.p
    if(Math.abs(object.v[1])>.05||s.isWet(x,z))continue
    const change=(entriesOnly?0:relief.at(x,z,'terraces'))+
      (relief.spec.entries?relief.at(x,z,'entries'):0)
    const bridge=yuquanBall(w,id,object.p,r,change)
    if(bridge){
      const cargo=w.cargo(id)
      if(bridge.gap>.001||cargo?.kind!=='item'||cargo.state!=='loose')continue
      object.p[1]=bridge.y
      moved.set(id,object.p)
      continue
    }
    const step=entryFloor(s,x,z),bed=s.height(x,z),grade=step?.y??bed
    const dy=change+(grade-bed)
    if(!dy)continue
    const former=step&&gateSlab(s,step.id)?priorBed(s,x,z,grade-dy,r):undefined
    const gap=former===undefined?y-r-(grade-dy):y-former
    if(gap<-.004||gap>.001)continue
    const cargo=w.cargo(id)
    if(cargo?.kind!=='item'||cargo.state!=='loose')continue
    const ground:Vec=[x,grade,z]
    p.ensure(ground)
    const hit=p.support(ground,.04,.04,[id])
    const same=(id:string)=>step?sameEntryFace(s,id,step.id):id.startsWith('surface.ground.')
    if(!hit||!same(hit.id)||Math.abs(hit.y-grade)>.003||p.waterAt(ground))continue
    const top=grade+2*r+.04,contact=p.cast([x,top,z],ground,r,[id],true)
    if(!contact||!same(contact.id))throw Error('changed-support')
    // Keep the solver's existing contact skin on level grass. A new
    // incline can meet the edge of the ball above the centre ray.
    object.p[1]=former===undefined?Math.max(y+dy,top-contact.distance-.0015):top-contact.distance+gap
    moved.set(id,object.p)
  }
  if(moved.size)refreshZones(w,data.state,moved)
  return moved
}

// An original slab may still be present, even with a complete hill on
// top. Never infer that a roof or a passing bridge replaced the slab.
// The compiler binds each approved face family to a signed contact layer.
function resurfacing(w:World,data:Save,rule:CheckpointUpgrade){
  const {resurfaced:changes=[],relief:terrain,bankOnly,terracesOnly,entriesOnly}=rule
  const p=w.physics,archive=p.stream!.data,a=data.state.actor
  const relief=terrain?archive.layers?.relief:undefined
  const mode=entriesOnly?'entries':terracesOnly?'terraces':bankOnly?'banks':'all'
  if(entriesOnly&&(!relief?.spec.entries||bankOnly||terracesOnly))throw Error('invalid-checkpoint-entries')
  const gradeDelta=(x:number,z:number)=>relief?relief.at(x,z,mode)+
    (terracesOnly&&relief.spec.entries?relief.at(x,z,'entries'):0):0
  if(terracesOnly&&(!relief?.spec.terraces||bankOnly))throw Error('invalid-checkpoint-terraces')
  if(bankOnly&&!relief?.spec.restoreBank?.length)throw Error('invalid-checkpoint-bank')
  if(terrain&&(!relief||terrain!==relief.file.sha256))throw Error('invalid-checkpoint-relief')
  const bases=changes.map(c=>{
    const e=w.defs.get(c.base)!,b=e.body!
    if(b.shape!=='box')throw Error('invalid-checkpoint-grade')
    return {...c,y:e.p[1]+b.size[1]/2}
  })
  function lift(q:Vec,vehicle?:string){
    const [x,y,z]=q
    for(const b of bases){
      if(Math.abs(y-b.y)>.065)continue
      const nearby=archive.pages.get(archive.cell(x,z))
      const approved=nearby?.filter(r=>r.support&&r.layer===b.layer&&b.cover.includes(r.kind)).map(r=>r.key)
      if(!approved?.length)continue
      // Establish the old contact independently, then restrict the new
      // projection to this column's explicitly designated fill and steps.
      p.ensure(q)
      if(p.support([x,b.y,z],.005,.016)?.id!==b.base)continue
      const hit=archive.levels(x,z).filter(r=>approved.includes(r.id)).at(-1)
      if(!hit||hit.y<=b.y+.009)continue
      const dy=hit.y-b.y
      const top=p.support([x,hit.y,z],.018,.024)
      if(dy>b.rise+.001||!top||!approved.includes(top.id)||Math.abs(top.y-hit.y)>.008||
        dy>.06&&p.cast([x,b.y+.027,z],[x,hit.y-.018,z],.006,[b.base,...approved],true)){
        if(vehicle)throw new VehicleRestoreError(vehicle,'changed-vehicle-support',hit.id)
        throw Error('changed-support')
      }
      return dy
    }
    // The dry apron at a repaired bend replaces a bank, not a second
    // storey. Verify the old column independently of the packed new top.
    // A coarse wet grid cell can include dry grass, so query actual water.
    if(!entriesOnly&&!terracesOnly&&relief?.spec.graded?.length&&archive.pages.get(archive.cell(x,z))?.some(r=>shoreId(r.key))){
      const next=archive.levels(x,z).at(-1)
      if(next&&shoreId(next.id)&&!p.waterAt(q)){
        const column=archive.levels(x,z,1.76,true)
        const previous=column.at(-1),tol=vehicle ? .18 : .08
        const bank=(id:string)=>id.startsWith('surface.ground.')||id.startsWith('surface.roadbed-edge.')||
          id.startsWith('surface.quay.')||shallowKerb(id,next.id,next.y-(previous?.y??-Infinity))
        if(previous&&bank(previous.id)&&Math.abs(y-previous.y)<=tol&&
            !column.some(r=>!bank(r.id)&&Math.abs(r.y-y)<tol)){
          const dy=next.y-previous.y
          if(dy<=.009)return 0
          const point:Vec=[x,next.y,z]
          p.ensure(point)
          const top=p.support(point,.09,.12,['player',vehicle??'',a.held??'',a.device?.offhand?.id??''])
          if(dy<=3&&top&&shoreId(top.id)&&Math.abs(top.y-next.y)<.012)return dy
          if(vehicle)throw new VehicleRestoreError(vehicle,'changed-vehicle-support',top?.id)
          throw Error('changed-support')
        }
      }
    }
    // Lift only a foot that was on the unamended bed. A roof, planter,
    // road deck or water level in the same column is a different support.
    const dy=gradeDelta(x,z),bridge=relief&&yuquanFloor(w,q,dy)
    const step=bridge??(relief&&entryFloor(archive,x,z))
    if(!dy&&!step||archive.isWet(x,z))return 0
    const grade=archive.height(x,z),old=grade-dy,tol=vehicle ? .18 : .08
    const column=archive.levels(x,z)
    if(step){
      if(column.some(h=>!entrySurface(archive,h.id)&&!h.id.startsWith('surface.ground.')&&
          h.y>=Math.min(y,step.y)-tol&&h.y<=Math.max(y,step.y)+tol))return 0
      const face:Vec=[x,step.y,z],skip=['player',vehicle??'',a.held??'',a.device?.offhand?.id??'']
      if(Math.abs(y-old)>tol&&!(bridge&&vehicle&&yuquanTyres(w,w.defs.get(vehicle)!,data.state.vehicles[vehicle],q)))
        return !vehicle&&y>old?entryEdge(w,q,step,skip)??0:0
      p.ensure(face)
      const hit=p.support(face,.06,.09,skip)
      const solid=!vehicle&&solidTerrace(w,step.id,step.y-old)
      if((Math.abs(step.y-old)<=3||solid)&&hit&&sameEntryFace(archive,hit.id,step.id)&&
         Math.abs(hit.y-step.y)<.012&&!p.waterAt(face))
        return step.y-old
      if(vehicle)throw new VehicleRestoreError(vehicle,'changed-vehicle-support',hit?.id)
      throw Error('changed-support')
    }
    if(Math.abs(y-old)>tol||!column.some(r=>r.id.startsWith('surface.ground.'))||
        column.some(r=>!r.id.startsWith('surface.ground.')&&Math.abs(r.y-y)<tol))return 0
    const at:Vec=[x,grade,z]
    p.ensure(at)
    const top=p.support(at,.09,.12,['player',vehicle??'',a.held??'',a.device?.offhand?.id??''])
    if(top?.id.startsWith('surface.ground.')&&Math.abs(top.y-grade)<.012)return dy
    if(vehicle)throw new VehicleRestoreError(vehicle,'changed-vehicle-support',top?.id)
    throw Error('changed-support')
  }
  const t=a.transition
  let refittedSeat=false
  if(t){
    const host=data.state.vehicles[t.host]?t.host:undefined
    if([t.walk,t.via,t.dock].some(q=>lift(q,host))){
      if(host)throw new VehicleRestoreError(host,'changed-vehicle-support')
      if(!entriesOnly||!courtTransfer(w,data))throw Error('changed-support')
      refittedSeat=true
    }
  }
  const moved:string[]=[]
  for(const e of w.rides){
    const id=e.id,s=e.ride!,v=data.state.vehicles[id],obj=data.objects[id]
    const foot=vehicleFoot(obj.p,s,v.yaw,v.pitch,v.roll),dy=lift(foot,id)
    const basin=relief&&!t?courtyardCabin(w,e,v,foot,obj.p,a.riding===id?a.p:undefined):undefined
    if(!dy&&!basin){
      // A long overhang can intersect new land or a stair rail even when
      // the axle midpoint is still over the unchanged part of the slab.
      if((v.lastUsed!==undefined||a.riding===id||t?.host===id)&&
         archive.pages.get(archive.cell(foot[0],foot[2]))?.some(r=>bases.some(b=>r.layer===b.layer))){
        p.ensure(foot)
        const hit=vehicleClearance(p,e,foot,v.yaw,v.pitch,v.steer,a.riding===id||t?.host===id,v.roll,e.ride?.cart?w.basketContents(id):[],!!v.cartSeat)
        if(hit&&bases.some(b=>b.layer===archive.layers?.source(hit)?.name))
          throw new VehicleRestoreError(id,'changed-vehicle-clearance',hit)
      }
      continue
    }
    if(t?.host===id||a.righting?.id===id||v.fall||v.axles?.air||(v.axles?.falling&&!basin)||v.coast?.slide)
      throw new VehicleRestoreError(id,'changed-vehicle-support')
    // Fit all wheel positions, keeping the seated player (or the centre
    // of an unattended chassis) at the recorded XZ. Never hunt along a
    // slope for easier parking or reset speed, steering or trip state.
    const occupied=a.riding===id
    const base=vadd(foot,[0,dy,0])
    // Four loaded tyres can straddle a former crest. Seed the suspension
    // at the new slab elevation so the old chassis sag is applied only once.
    if(s.cabin||s.cart){
      const deck=entryFloor(archive,base[0],base[2])
      const bridge=relief&&yuquanFloor(w,foot,gradeDelta(foot[0],foot[2]))
      if(bridge)base[1]=bridge.y
      else if(deck&&gateSlab(archive,deck.id))base[1]=deck.y
    }
    const fit=basin??refitOnGrade(w,e,v,base,obj.p,occupied?a.p:undefined)
    if(!fit)throw new VehicleRestoreError(id,'changed-vehicle-support')
    const next={...v,pitch:fit.pitch,roll:fit.roll}
    const center=vehicleBody(fit.p,s,v.yaw,next.pitch,next.roll)
    const load=relocateBasket(p,e,v,center,next)
    if(!load)throw new VehicleRestoreError(id,'changed-vehicle-clearance')
    for(const {key,point,q} of load)Object.assign(data.objects[key],{p:point,q})
    v.pitch=next.pitch;v.roll=next.roll
    if(fit.springs)v.springs=fit.springs
    obj.p=center;obj.q=vehicleQ(v.yaw,v.pitch,v.roll)
    if(occupied){
      const seat=pilot(fit.p,s,v)
      if(plane(a.p,seat)>.005)throw new VehicleRestoreError(id,'changed-vehicle-support')
      a.p[1]=seat[1]
    }
    moved.push(id)
  }
  const held=[a.held,a.device?.offhand?.id].filter((id):id is string=>!!id)
  // The toe can meet the first sloping tread before the centre ray
  // reaches it. Test the same capsule for the phone's return position.
  function firstTread(q:Vec,dy:number):Vec|undefined{
    const [x,y,z]=q,ignore=['player',...held]
    if(!relief?.entries||!archive.pages.get(archive.cell(x,z))?.some(r=>r.support&&entrySurface(archive,r.key))||
        Math.abs(y-archive.height(x,z)+gradeDelta(x,z))>.08||archive.isWet(x,z))return
    const at:Vec=[x,y+dy,z]
    p.ensure(at)
    const edge=p.standBlocker(at,ignore)
    if(!edge&&!dy)return
    const floor=p.support(at,.08,.12,ignore)
    if(!floor)return
    const riser=edge&&courtRiser(archive,floor.id,edge)
    if(edge?!riser&&(!entrySurface(archive,edge)||floor.id!==edge&&!floor.id.startsWith('surface.ground.')):
       !entrySurface(archive,floor.id))return
    const near=!edge&&at[1]-floor.y<=.04
    if(near&&!floor.id.startsWith('surface.relief-steps-205381523.')&&!lectureFace(floor.id))return
    // The new tread can also be flatter. A shoe carried up from a steep
    // old approach must retain its grip at the measured new sole height.
    const prior=entriesOnly&&dy>0&&edge===floor.id?q:undefined
    const sole=roundSole(w,at,floor.y,riser?floor.id:edge??floor.id,ignore,near,prior)
    // At the thin edge of the stone path a centre ray can change from
    // soil to paving while the uphill contact is still on the same soil.
    // Keep the original foot and grip only if two sweeps prove that.
    if(sole===undefined&&!edge&&entryKerb(relief.spec,floor.id)&&!gradeDelta(x,z)){
      const bed=archive.levels(x,z,HEIGHT,true).find(h=>h.id.startsWith('surface.ground.'))
      if(bed){
        const past=roundSole(w,q,bed.y,bed.id,[...ignore,floor.id])
        const now=roundSole(w,q,floor.y,bed.id,ignore)
        if(past!==undefined&&now!==undefined&&Math.abs(past-y)<.002&&Math.abs(now-y)<.002&&
            !p.standBlocker(q,ignore)&&!p.waterAt(q))return [...q]
      }
    }
    if(sole===undefined||(edge||near)&&sole<=at[1])return
    at[1]=sole
    if(!p.waterAt(at)&&!p.standBlocker(at,ignore))return at
  }
  function resolveTread(q:Vec,rise:number,marker=false){
    const retired=relief?.entries?.spec.courses&&!gradeDelta(q[0],q[2])?courseFoot(w,q,held):undefined
    const gate=relief?.entries&&!t?thresholdFoot(w,q,gradeDelta(q[0],q[2]),held):undefined
    const seating=relief?.entries&&!t&&rise>HEIGHT?seatingFoot(w,data,q,rise,held,marker):undefined
    const bridge=relief?.entries&&!t?archFoot(w,q,held,gradeDelta(q[0],q[2]),marker?undefined:a):undefined
    const road=relief?.entries&&!t?yuquanFoot(w,q,held,gradeDelta(q[0],q[2])):undefined
    const porch=relief?.entries&&!t?zhiyuanFoot(w,q,held,gradeDelta(q[0],q[2])):undefined
    const toe=retired??gate??seating??bridge??road??porch??firstTread(q,rise)
    if(toe||!rise||!relief?.entries)return toe
    const [x,,z]=q
    if(!archive.pages.get(archive.cell(x,z))?.some(r=>r.support&&stairId(r.key)))return
    const old=archive.height(x,z)-gradeDelta(x,z)
    return besideEntry(w,data,q,rise,old,held,marker)
  }
  // A transfer used to put the player exactly on this mark. The building
  // moved, so that spot can still support a foot but point straight at a wall.
  // Only the signed old arrival itself may follow the door. Leave nearby
  // walkers, vehicles, other floors, loose objects and edited views alone.
  function oldDoor(q:Vec,marker:boolean){
    if(!entriesOnly||!rule.arrivals||!marker&&(t||a.reach||a.righting||a.loading||a.arrivalAim||isLoose(a.dribble)))return
    const prior=rule.arrivals.find(r=>dist(q,r.p)<.035)
    if(!prior)return
    const door=w.defs.get(prior.id)
    if(!door?.anchor?.travel)return
    const at:Vec=[...door.p],ignore=['player',...held]
    p.ensure(at)
    const floor=p.support(at,.09,.12,ignore)
    if(!floor||Math.abs(floor.y-at[1])>.05||p.waterAt(at)||p.standBlocker(at,ignore))return
    return {at,prior,door}
  }
  function matchDoor(pose:Position,marker=false){
    const match=oldDoor(pose.p,marker)
    if(!match)return
    const {at,prior,door}=match
    const target=door.anchor!.target
    if(target&&(marker||!held.length)&&Math.abs(wave(pose.yaw-look(prior.p,prior.target)))<.001)
      pose.yaw=look(at,target)
    return at
  }
  function landing(pose:Position,marker=false){
    const q=pose.p
    const door=matchDoor(pose,marker)
    if(door)return {rise:door[1]-q[1],fit:door}
    // Check an existing stone landing before lowering a foot onto
    // newly exposed ground beneath it. Return markers follow the same path.
    const change=gradeDelta(q[0],q[2])
    const at=relief?.entries&&!t?poyangFoot(w,q,held,change,undefined,marker)??
      landingFoot(w,q,held,change,!!entriesOnly&&!a.reach&&!a.righting&&!isLoose(a.dribble)):undefined
    if(at)return {rise:at[1]-q[1],fit:at}
    const rise=lift(q)
    return {rise,fit:resolveTread(q,rise,marker)}
  }
  const standing=!refittedSeat&&!a.riding&&(!relief||a.grounded&&!a.water&&!a.flight&&!a.tether&&!a.seated)
  const wade=relief?.entries&&a.water&&a.grounded&&!a.riding&&!a.seated&&!t&&!a.flight&&!a.tether&&!a.stance?
    poyangFoot(w,a.p,held,gradeDelta(a.p[0],a.p[2]),a.water):undefined
  if(wade)delete a.water
  const {rise:dy,fit:toe}=wade?{rise:wade[1]-a.p[1],fit:wade}:standing?landing(a):{rise:0,fit:undefined}
  const linkedFoot=toe&&dist(data.state.lastSafe.p,a.p)<.001
  const arrival=toe&&a.arrivalAim&&yuquanFoot(w,a.arrivalAim.p,held,gradeDelta(a.arrivalAim.p[0],a.arrivalAim.p[2]))
  if(arrival&&a.arrivalAim)a.arrivalAim.p=arrival
  let fittedSole=toe
  // A low stone edge or the uphill side of a steep bank can hold the
  // sole above the centre ray. Preserve the stance only when the same
  // surface still carries the capsule and there is full standing clearance.
  if(entriesOnly&&standing&&!dy&&!toe&&!a.transition){
    const [x,y,z]=a.p,h=archive.height(x,z),ignore=['player',...held]
    if(y-h>.04&&y-h<=RADIUS&&!gradeDelta(x,z)){
      p.ensure(a.p)
      const edge=p.standBlocker([x,h+.015,z],ignore)
      // Behind Yanshan 5 the wall footing was extended down into the
      // original bank. Verify the old grid too, within one body width
      // of those three signed beams. The centre ray alone sinks the foot.
      const bank=edge==='surface.ground.4.-19'&&x>=133.93-2*RADIUS&&x<=140.04+2*RADIUS&&
        z>=-580.40-2*RADIUS&&z<=-580.28+2*RADIUS&&yanshanApron(relief)&&surveyFoot(w,a.p,true)
      const sole=edge&&(bank||edge.startsWith('surface.wall-life.'))?roundSole(w,a.p,h,edge,ignore):undefined
      if(sole!==undefined&&Math.abs(sole-y)<=.01&&!p.standBlocker(a.p,ignore)&&!p.waterAt(a.p))
        fittedSole=[...a.p]
    }
  }
  if(dy||toe){
    const onBed=relief&&dy===gradeDelta(a.p[0],a.p[2])
    const bridge=toe&&relief&&isLoose(a.dribble)&&yuquanFloor(w,a.p,gradeDelta(a.p[0],a.p[2]))
    const onStep=bridge||!onBed&&relief&&entryFloor(archive,a.p[0],a.p[2])
    const top=!onBed&&relief&&isLoose(a.dribble)?archive.levels(a.p[0],a.p[2]).at(-1):undefined
    const onKerb=top&&shoreId(top.id)&&Math.abs(top.y-a.p[1]-dy)<.08
    if(!a.grounded||a.water||a.flight||a.tether||t||a.seated||a.righting||a.reach||
       isLoose(a.dribble)&&!onBed&&!onKerb&&!onStep)throw Error('changed-support')
    a.p[1]+=dy
    // A centre ray alone puts the uphill side of a round foot inside
    // a newly graded slope. Sweep the actual sole at this exact XZ.
    const ignore=['player',...held]
    const blocked=!toe&&relief&&p.standBlocker(a.p,ignore)
    if(blocked&&(blocked.startsWith('surface.ground.')||shoreId(blocked)||stairId(blocked))){
      const floor=p.support(a.p,.08,.12,ignore)
      const [x,,z]=a.p
      if(floor&&(floor.id.startsWith('surface.ground.')||shoreId(floor.id)||stairId(floor.id))){
        const y=roundSole(w,a.p,floor.y,blocked,ignore)
        if(y!==undefined&&y>a.p[1]){
          const pose:Vec=[x,y,z]
          if(!p.standBlocker(pose,ignore)&&!p.waterAt(pose))fittedSole=pose
        }
      }
    }
    const sole=fittedSole?fittedSole[1]-a.p[1]:0
    a.p[1]+=sole
    const shift=toe&&plane(a.p,toe)>0?delta(toe,a.p):undefined
    if(shift)a.p=vadd(a.p,shift)
    for(const id of held){
      const point=data.objects[id].p
      // Auto mode is also set for an ordinary carry. During the free
      // part of a bounce preserve clearance at the ball's own column,
      // keeping velocity, bounce phase and event ancestry untouched.
      if(relief&&id===a.held&&isLoose(a.dribble)){
        const [x,,z]=point
        let offset=gradeDelta(x,z)
        if(bridge&&plane(point,a.p)<=.902){
          const r=looseRadius(w.defs.get(id))
          const air=r&&yuquanBall(w,id,point,r,offset)
          if(air){
            // Once the rebound was recorded its receive height already
            // belongs to the hand. Retain that arc only when the entire
            // sphere still clears the signed road within the same skin.
            const arc=point[1]+dy+sole,delta=arc-air.y
            const returning=a.dribble?.cycle?.bounce!==undefined
            point[1]=returning&&Math.abs(delta)<=.1&&air.gap+delta>=.003?arc:air.y
            continue
          }
        }
        if(onStep||entryFloor(archive,x,z))offset=lift([x,archive.height(x,z)-offset,z])
        else if(onKerb){
          // A shallow apron may have replaced ground or paving at the
          // ball, independently of the player's support. Verify both
          // columns and the old one through the same signed lift.
          const before=archive.levels(x,z,1.76,true).at(-1)
          const after=archive.levels(x,z).at(-1)
          if(!before||!after||!shoreId(after.id)||
             before.id.startsWith('surface.ground.')&&offset)throw Error('changed-support')
          offset=lift([x,before.y,z])
          if(Math.abs(after.y-before.y-offset)>.01)throw Error('changed-support')
        }else if(offset&&lift([x,archive.height(x,z)-offset,z])!==offset)throw Error('changed-support')
        if(Math.abs(offset-dy)>.1)throw Error('changed-support')
        point[1]+=offset
      }else{
        point[1]+=dy+sole
        if(shift)data.objects[id].p=vadd(point,shift)
      }
    }
    if(shift){
      const relocated=new Map<string,Vec>([['player',playerSensorPoint(a.p)]])
      for(const id of held)relocated.set(id,data.objects[id].p)
      refreshZones(w,data.state,relocated)
    }
  }
  for(const mark of [data.state.lastSafe,a.returnPoint]){
    if(mark){
      if(linkedFoot&&mark===data.state.lastSafe){matchDoor(mark,true);mark.p=[...a.p];continue}
      const {rise,fit}=landing(mark,true)
      if(fit)mark.p=fit
      else mark.p[1]+=rise
      if(fittedSole&&plane(mark.p,fittedSole)<.001&&Math.abs(mark.p[1]-fittedSole[1])<=RADIUS)mark.p[1]=fittedSole[1]
    }
  }
  const fresh=entriesOnly||terracesOnly
  const clear=relief&&(!fresh||relief.spec.entries)&&fitStreet(w,data,held,undefined,fresh?'entries':'all')
  if(clear)fittedSole=clear
  const balls=relief&&fitGroundBalls(w,data,!!entriesOnly)
  if(!refittedSeat&&!dy&&!toe&&!moved.length&&!clear&&!balls?.size)return fittedSole
  // Validate against all final poses in the isolated world, including
  // other vehicles, held objects and fixtures on the new surface.
  w.load(data)
  if(balls)for(const [id,at] of balls){
    const r=looseRadius(w.defs.get(id))!
    p.ensure(at)
    if(p.blocked(at,new R.Ball(r-.002),[id]))throw Error('changed-clearance '+id)
  }
  for(const id of moved){
    const e=w.defs.get(id)!,v=data.state.vehicles[id]
    const q=vehicleFoot(data.objects[id].p,e.ride!,v.yaw,v.pitch,v.roll)
    p.ensure(q)
    const hit=vehicleClearance(p,e,q,v.yaw,v.pitch,v.steer,id===a.riding,v.roll,e.ride?.cart?w.basketContents(id):[],!!v.cartSeat)
    if(hit)throw new VehicleRestoreError(id,'changed-vehicle-clearance',hit)
  }
  if(dy||toe||clear){
    const skip=['player',...held]
    if(p.standBlocker(a.p,skip))throw Error('changed-clearance')
    for(const id of held){
      const o=data.objects[id]
      if(p.blocked(o.p,p.object(id).collider(0).shape,skip,o.q))throw Error('changed-clearance')
    }
  }
  return fittedSole
}

export type RestoreOptions={recover:'parking';vehicle?:string}

// Both save restoration and an explicit in-game move require four wheels
// (or both tyres), the passenger envelope and every carried item to fit.
// Probes must never move a live body or wake an occupied parking space.
export function recoveryBay(w:World,id:string,v:Vehicle,occupied:boolean,foot:Vec,yaw:number){
  const p=w.physics,e=w.defs.get(id)!,r=e.ride!
  p.ensure(foot)
  const fit=parkingPose(p,e,foot,yaw)
  if(!fit||fit.axles?.air||Math.abs(fit.p[1]-foot[1])>.12||p.waterAt(fit.p))return
  const {pitch,roll}=fit,center=vehicleBody(fit.p,r,yaw,pitch,roll),q=vehicleQ(yaw,pitch,roll)
  const load=relocateBasket(p,e,v,center,{yaw,pitch,roll,steer:0})
  if(!load)return
  const skip=[id,...load.map(item=>item.key)]
  if(occupied)skip.push('player')
  // The driving shell admits space beneath the floor. Even low loose
  // objects must be clear of the parked body and tyres before recovery.
  if(p.blocked(center,p.object(id).collider(0).shape,skip,q,true)||
    vehicleClearance(p,e,fit.p,yaw,pitch,0,occupied,roll,skip,!!v.cartSeat))return
  return {fit,center,q,load}
}

// Either a deliberate return to the authored bay or a signed replacement
// surface at a rebuilt site. Settle a transfer with the rider on board.
// This operates only on the validated clone in the isolated trial world.
function parkForRestore(w:World,data:Save,id:string,local?:Vec){
  const s=data.state,a=s.actor,e=w.defs.get(id)!,r=e.ride!,v=s.vehicles[id],p=w.physics
  const occupied=a.riding===id||a.transition?.host===id
  const yaw=local?v.yaw:e.yaw??0,home=local??vehicleFoot(e.p,r,yaw,r.parkPitch??0)
  const unavailable='recovery-parking-unavailable'
  if(v.fall||a.righting?.id===id||occupied&&a.water)throw Error(unavailable)
  const bay=recoveryBay(w,id,v,occupied,home,yaw)
  if(!bay)throw Error(unavailable)
  const {fit,center,q,load}=bay,{pitch,roll}=fit
  const moved=new Map<string,Vec>([[id,center]])
  for(const {key,point,q} of load){
    Object.assign(data.objects[key],{p:point,q,v:zero(),spin:zero()})
    moved.set(key,point)
  }
  const turn=wave(yaw-v.yaw)
  Object.assign(v,{yaw,pitch,roll,speed:0,steer:0,steerRate:0,support:occupied?0:1})
  if(fit.springs)v.springs=fit.springs
  delete v.coast;delete v.axles;delete v.engine;delete v.lastScrape;delete v.casters
  Object.assign(data.objects[id],{p:center,q,v:zero(),spin:zero()})
  if(a.arrivalAim?.id===id)delete a.arrivalAim
  if(a.preferred===id)delete a.preferred
  if(occupied){
    a.riding=id;a.transition=null;a.grounded=true;a.motion=rest();a.v=zero()
    a.p=pilot(fit.p,r,v);a.yaw=wave(a.yaw+turn)
    a.facing={yaw,rate:0,delay:0,steps:0}
    if(a.destination===id){a.destination=null;delete data.transient?.causes?.navigation}
    if(data.transient)data.transient.blocked=null
    moved.set('player',playerSensorPoint(a.p))
  }
  // Relocation is not gameplay. Do not fire a spurious zone crossing,
  // score or delivery by replaying the stale sensor memberships.
  refreshZones(w,s,moved)
  w.load(data)
  if(occupied){
    const exit=r.cart?v.cartSeat?cartSeatTransfer(p,a,e,v,fit.p,true):{walk:a.p}:
      r.cabin?cabinTransfer(p,a,e,v,fit.p,true,v.side):
      planTransfer(p,a,'dismount',id,id,fit.p,v.yaw,v.side)
    if(!exit||!p.canStand(exit.walk))throw Error(unavailable)
    s.lastSafe={p:[...exit.walk],yaw:v.yaw,pitch:0}
  }
}

function clearZoneTracking(s:Save['state'],subjects:ReadonlySet<string>|ReadonlyMap<string,Vec>){
  const retained=(key:string)=>!subjects.has(key.split('/')[0])
  s.inside=s.inside.filter(retained)
  s.settled=s.settled.filter(retained)
  if(s.settling)for(const key of Object.keys(s.settling))if(!retained(key))delete s.settling[key]
}
export function refreshZones(w:World,s:Save['state'],moved:Map<string,Vec>){
  clearZoneTracking(s,moved)
  for(const [subject,at] of moved)for(const z of w.zones){
    if(inBox(at,z.p,z.zone!.size))s.inside.push(subject+'/'+z.id)
  }
}

// The lab corner replaced a single grass bank. Its two trunks and
// short post share one new wall page. Only escape that page, never a
// vehicle, another wall, or another storey. Keep both ends on the walk.
function cornerFoot(w:World,s:SurfaceData,id:string,foot:Vec,held:string[]){
  const p=w.physics,[x,y,z]=w.actor.p
  const ground=s.height(x,z),prior=s.west?.survey.height(x,z)
  if(prior===undefined||y<ground-.025||y>Math.max(prior,ground)+.04||Math.abs(y-foot[1])>.29)return
  p.ensure(foot)
  const wall=id.replace('-deck.','-wall.')
  const blocker=p.standBlocker(foot,['player',...held])
  if(!blocker)return foot[1]>y+.03?foot:undefined
  if(blocker!==wall||held.length||p.standBlocker(foot,['player',wall]))return
  // Search from the blocked column out. At the exact trunk centre
  // allow one trunk radius, one capsule radius and a small clearance.
  for(let j=1;j<=10;j++)for(let k=0;k<12;k++){
    const a=k*Math.PI/6,u=x+.064*j*Math.sin(a),v=z+.064*j*Math.cos(a)
    const next=s.levels(u,v).find(h=>h.id===id)
    if(!next||Math.abs(next.y+.015-foot[1])>.05)continue
    const q:Vec=[u,next.y+.015,v]
    if(!p.standBlocker(q,['player'],0,.014)&&p.clearStandingSegment(foot,q,['player',wall]))return q
  }
}

// Require a unique signed walk, or the short unpaved end of the fork.
// A second storey in this column rules out either migration.
function revisedSupport(s:SurfaceData,[x,y,z]:Vec,levels=s.levels(x,z),sole=.013,cabin=false){
  if(!s.west?.court||x<=-1370||x>=-1264||z<=-198||z>=-44)return
  const deck=levels.length===1?levels[0]:levels.length===2&&levels.some(h=>h.id.startsWith('surface.ground.'))?
    levels.find(h=>!h.id.startsWith('surface.ground.')):undefined
  if(!deck||Math.abs(deck.y+sole-y)<(cabin?.055:.022))return
  const old=deck.id.startsWith('surface.hs2-pool-drive-deck-')&&levels.length===2?
    priorPoolSole(s,x,z):priorEngineeringSole(s,x,z,levels)
  if(old!==undefined&&Math.abs(old+sole-y)<(cabin?.05:.015))return deck
}

// One tyre per axle must still identify the old drive. A wide car
// could straddle the former pavement and the bare verge at the pool.
// Compare wheel bottoms, not the centre of the suspended chassis.
function formerAxles(s:SurfaceData,foot:Vec,r:NonNullable<Entity['ride']>,v:Vehicle){
  if(!v.springs||!r.frontHub||!r.rearHub)return false
  let axles=0
  for(let i=0;i<4;i++){
    const radius=i<2?r.frontRadius??r.wheelRadius:r.wheelRadius
    const local:Vec=[hubX(r,i),radius+v.springs[i],(i<2?r.frontHub:r.rearHub)[2]]
    const [x,y,z]=vadd(foot,toVehicle(local,v.yaw,v.pitch,v.roll))
    const deck=priorEngineeringSole(s,x,z)??priorPoolSole(s,x,z)
    const verge=priorPoolSole(s,x,z,true)
    const hit=(h?:number)=>h!==undefined&&Math.abs(y-radius-h-.004)<.015
    if(hit(deck)||hit(verge))axles|=i<2?1:2
  }
  return axles===3
}

// A seated player and vehicle must follow the same change of grade.
// Refit the wheel contacts at the recorded XZ and preserve trip state.
// Leave transfers, loose loads and airborne wheels to their own systems.
function recoverRider(w:World,s:SurfaceData,id:string){
  const a=w.actor,p=w.physics,e=w.defs.get(id)!,r=e.ride!,v=w.state.vehicles[id]
  if(r.cart||v.fall||v.coast||v.service||v.axles?.air||v.axles?.falling||
    a.held||a.device?.offhand||w.basketContents(id).length)return
  const foot=chassisCenter(a.p,r,v),deck=revisedSupport(s,foot,undefined,r.cabin?0:.002,!!r.cabin)
  if(!deck||r.cabin&&!formerAxles(s,foot,r,v))return
  const base:Vec=[foot[0],deck.y,foot[2]]
  p.ensure(base)
  const fit=refitOnGrade(w,e,v,base,w.position(id),a.p)
  if(!fit||Math.abs(fit.p[1]-deck.y)>(r.cabin?.055:.035))return
  const {pitch,roll}=fit,seat=pilot(fit.p,r,{...v,pitch,roll})
  const center=vehicleBody(fit.p,r,v.yaw,pitch,roll),q=vehicleQ(v.yaw,pitch,roll)
  if(plane(seat,a.p)>.005||p.blocked(center,p.object(id).collider(0).shape,[id,'player'],q,true)||
    vehicleClearance(p,e,fit.p,v.yaw,pitch,v.steer,true,roll))return
  const copy=w.save(),state=copy.state
  Object.assign(copy.objects[id],{p:center,q})
  Object.assign(state.vehicles[id],{pitch,roll})
  if(fit.springs)state.vehicles[id].springs=fit.springs
  state.actor.p[1]=seat[1]
  refreshZones(w,state,new Map([[id,center],['player',playerSensorPoint(state.actor.p)]]))
  return copy
}

/** An older campus save may be standing on grass under a formerly
 * hollow apron. Recover on player resume, keeping exact replay and
 * transaction loads unchanged. */
export function recoverApron(w:World,prior?:Save){
  const p=w.physics,s=p.stream?.data,a=w.actor
  if(!s||!a.grounded||a.seated||a.transition||a.water||a.tether||a.flight||
    a.reach||a.righting||a.loading||a.dribble)return
  if(a.riding)return prior||a.stance?undefined:recoverRider(w,s,a.riding)
  const held=[a.held,a.device?.offhand?.id].filter((id):id is string=>!!id)
  const court=huashanCourtFoot(w,held)
  const ignore=['player',...held]
  const hit=!court&&w.defs.has('district.house15')&&p.support(a.p,.06,.09,ignore)
  const site=hit&&Math.abs(hit.y-a.p[1])<.05&&enclosedArrival(w,a.p,hit)
  let foot=court
  if(site){
    const at=w.landing(site).p
    p.ensure(at)
    if(!p.waterAt(at)&&!p.standBlocker(at,ignore)&&p.support(at,.06,.09,ignore))foot=at
  }
  if(!foot){
    // The crouched web player can be stranded on the same buried shell.
    // Do not relax the ordinary apron or rider checks for other stances.
    if(prior||a.stance)return
    const [x,y,z]=a.p
    const levels=s.levels(x,z)
    const corner=levels.length===2&&levels.some(h=>h.id.startsWith('surface.ground.'))&&
      levels.find(h=>h.id.startsWith('surface.hs2-east-labcorner-deck.'))
    const revised=revisedSupport(s,a.p,levels)
    const deck=corner||revised||levels.find(h=>h.id.startsWith('surface.eastlab-'))
    if(!deck||!corner&&!revised&&(deck.y<=y+.025||Math.abs(y-s.height(x,z))>.25))return
    const top:Vec=[x,deck.y+.015,z]
    foot=corner?cornerFoot(w,s,deck.id,top,held):top
  }
  if(!foot||!p.canStand(foot,undefined,0,held))return
  const shift=delta(foot,a.p)
  const copy=prior?structuredClone(prior):w.save(),moved=new Map<string,Vec>([['player',playerSensorPoint(foot)]])
  for(const id of held){
    const o=copy.objects[id],target=vadd(o.p,shift)
    if(p.blocked(target,p.object(id).collider(0).shape,['player',...held],o.q))return
    o.p=target;moved.set(id,target)
  }
  if(dist(a.p,copy.state.lastSafe.p)<.03)copy.state.lastSafe.p=[...foot]
  const back=copy.state.actor.returnPoint
  if((court||site)&&back&&dist(a.p,back.p)<.03)back.p=[...foot]
  copy.state.actor.p=foot
  refreshZones(w,copy.state,moved)
  return copy
}

/** Bring in the extra bench without resetting an existing game or its
 * loose rounds. The compiler registers those rounds with introduced.
 * A walking post is checked against its old route before its move. */
function cast(w:World,data:Save,rule:CastUpdate){
  const z=data.state.social
  if(!z)return
  if(!z.people)throw Error('invalid-community')
  for(const id of rule.newPlayers??[]){
    if(!Object.hasOwn(z.people,id))z.people[id]=structuredClone(w.state.social!.people[id])
    const r=z.transit
    if(r?.members&&w.society.games.get(r.id)?.scrimmage.extra?.roster.includes(id)&&!Object.hasOwn(r.members,id))
      r.members[id]={active:false,path:[],blocked:0}
  }
  for(const [id,[p,...walk]] of Object.entries(rule.repost??{})){
    const rows=w.society.rows,i=rows.findIndex(e=>e.id===id),now=rows[i]
    const actor=z.people[id],old={...now,p,resident:{...now.resident,walk}}
    // Other hosts (including retired offers) may still be at their old
    // stations. Check this resident on its own, then validate the full
    // community once all migrations have run.
    if(!actor||!atPost(w,old,actor.p))throw Error('invalid-community')
    actor.p=[...now.p]
  }
}

/** Check the old host's actual station, dialogue and journal links before
 * discarding them. Only the scratch world's lookup tables are substituted,
 * never the live map or its shared entity definitions. */
function retire(w:World,data:Save,{resident:id,offer,at}:RetiredOffer){
  const s=data.state,z=s.social,c=s.challenge
  if(z!==undefined){
    const rows=w.society.rows,i=rows.findIndex(e=>e.id===id),post=rows[i]
    const host={...post,p:at,resident:{...post.resident,offer,thanks:offer}}
    rows[i]=host;w.defs.set(id,host)
    try{
      if(!validCommunity(w,data))throw Error('invalid-community')
    }finally{rows[i]=post;w.defs.set(id,post)}
    z.people[id]={...structuredClone(w.state.social!.people[id]),chats:z.people[id].chats}
    if(z.reply?.id===id)delete z.reply
    delete z.thanks[offer]
  }
  if(c?.id===offer){
    if(!Number.isSafeInteger(c.start)||c.start<0||c.start>s.tick||c.count!==0||c.stage!==0||
      c.cause!==undefined&&(!Number.isSafeInteger(c.cause)||c.cause<1||c.cause>data.seq))throw Error('invalid-save')
    s.challenge=null;s.returnAt=0
  }
}

// Freshly registered infill vehicles may replace smaller, decorative
// geometry. A returning player has priority over the NEW parking mark.
// Only the signed introductions in this upgrade can yield. Do not move a
// player's existing vehicle, relocate the person or invent a general respawn.
function yieldNewBay(w:World,data:Save,id:string){
  const e=w.defs.get(id)!,r=e.ride!,a=data.state.actor
  if(!e.tags?.includes('parking.flexible')||!r.access||e.body?.shape!=='box')return
  const p=w.physics,v=data.state.vehicles[id],pose=data.objects[id]
  const {yaw}=v,home=vehicleFoot(pose.p,r,yaw,v.pitch,v.roll)
  const body=p.object(id)
  if(!body?.isEnabled())return
  const hull=body.collider(0).shape
  const occupiedBy=p.blocked(pose.p,hull,[id],pose.q,true)
  const touchesPlayer=plane(a.p,home)<e.body.size[2]+1&&p.standBlocker(a.p,['player',a.held??''])===id
  if(!touchesPlayer&&!occupiedBy)return
  // Probe along the original bay first. Never cross a wall, jump to an
  // upper level or substitute a distant parking lot on load.
  p.ensure(home)
  // Reserve a standing space even when the player collider is disabled
  // (a passenger or midway through a transfer). Allow a small skin.
  const capsule=new R.Capsule(HEIGHT/2-RADIUS,RADIUS+.035)
  const player=xyz(vadd(a.p,[0,HEIGHT/2,0])),upright=rot(yawQ(0))
  for(const radius of [.45,.7,1,1.25,1.55,1.9,2.25])for(const k of [0,4,2,-2,1,-1,3,-3]){
    const q=vadd(home,forward(yaw+k*Math.PI/4),radius)
    const ignore=['player',id,occupiedBy??'']
    const floor=p.support(q,.27,.27,ignore)
    if(!floor||!floor.id.startsWith('surface.'))continue
    q[1]=floor.y+.003
    if(p.traceWalk(home,q,ignore))continue
    const bay=recoveryBay(w,id,v,false,q,yaw)
    if(!bay)continue
    if(hull.intersectsShape(xyz(bay.center),rot(bay.q),capsule,player,upright))continue
    parkForRestore(w,data,id,q)
    return
  }
}

/** A player or a bike can already occupy the new post. Move only the
 * arriving person, onto connected dry ground within their home radius. */
function yieldPost(w:World,data:Save,id:string){
  const p=w.physics,home=w.defs.get(id)!.p,ignore=[id]
  p.ensure(home)
  const occupant=p.standBlocker(home,ignore,.09)
  if(!occupant)return
  for(const radius of [1,1.8,2.6])for(let i=0;i<12;i++){
    const at=vadd(home,forward(i*Math.PI/6),radius)
    const floor=p.support(at,.2,.24,ignore)
    if(!floor)continue
    at[1]=floor.y+.015
    if(p.waterAt(at)||p.standBlocker(at,ignore,.09)||p.traceWalk(home,at,[id,occupant]))continue
    data.state.social??=structuredClone(w.state.social!)
    data.state.social.people[id].p=at
    w.load(data)
    return
  }
}

/** Only a manual player restore enters this path. An isolated trial world
 * supplies the new parked poses, checks the entire incoming save and queries
 * the new contact geometry. Failure cannot prime pages, move bodies, consume
 * an event or cancel an input in the player's current session. */
/** Preserve the physical row, even mid-step. This is only for a
 * renumbering or a small lateral change with the same boarding point.
 * Check the saved contact before rebasing, then validate the new state
 * normally, including approach, posture and transfer timing. */
function refitSeats(w:World,data:Save,map:Refit){
  const a=data.state.actor,t=a.transition,c=a.seated
  const host=c?.host??(t?.passenger?t.host:undefined)
  if(!host||!Object.hasOwn(map,host))return
  const id=c?.slot??t?.id
  if(!id?.startsWith(host+'.')||t&&(!t.passenger||t.host!==host||t.id!==id))throw Error('invalid-seat')
  const old=id.slice(host.length+1),table=map[host]
  if(!Object.hasOwn(table,old))throw Error('invalid-seat')
  const row=table[old],next=host+'.'+row.slot,slot=w.seats.byKey.get(next)?.slot,pose=data.objects[host]
  if(!slot?.entry||!pose)throw Error('invalid-seat')
  const before=passengerFrame({...slot,at:row.at??slot.at},pose)
  const after=passengerFrame(slot,pose)
  if(!(dist(t?.dock??a.p,before.p)<.03)||t&&!(dist(transferSample(t).p,a.p)<.02))throw Error('invalid-seat')
  if(c)c.slot=next
  if(t){
    t.id=next
    t.dock=after.p
    a.p=transferSample(t).p
  }else a.p=after.p
}

// Only a checkpoint explicitly naming a withdrawn room can redirect its visitors.
// Keep the rest of the map, including other storeys at the same XZ, untouched.
function retireRoom(w:World,data:Save,room:RetiredRoom){
  const s=data.state,a=s.actor,to=w.landing(w.defs.get(room.fallback)!)
  const inside=(p:Vec)=>inBox(p,room.p,room.size)
  if(a.destination===room.anchor||a.destination===room.zone){
    a.destination=null;delete data.transient?.causes?.navigation
  }
  const keep=(key:string)=>!key.endsWith('/'+room.zone)
  s.inside=s.inside.filter(keep);s.settled=s.settled.filter(keep)
  if(s.settling)for(const key of Object.keys(s.settling))if(!keep(key))delete s.settling[key]
  if(a.returnPoint&&inside(a.returnPoint.p))a.returnPoint=null
  if(inside(s.lastSafe.p))s.lastSafe=to
  if(!inside(a.p))return
  if(a.riding||a.seated||a.transition||a.tether||a.flight||a.water)throw Error('changed-support')
  const move=delta(to.p,a.p)
  for(const id of [a.held,a.device?.offhand?.id])if(id)data.objects[id].p=vadd(data.objects[id].p,move)
  a.p=[...to.p];a.v=zero();a.grounded=true;a.motion=rest();s.lastSafe=to
  for(const e of w.zones)if(inBox(playerSensorPoint(a.p),e.p,e.zone!.size)){
    const key='player/'+e.id
    if(!s.inside.includes(key))s.inside.push(key)
  }
}

// The former plaza demo owned exactly these five bodies. Never use a
// save-provided list as permission to remove a player's vehicle or bins.
function retireCollectionPatrol(data:Save){
  const c=data.state.collection!,duty=['clean.duty0','clean.duty1','clean.duty2','clean.duty3']
  if(!Array.isArray(c.duty)||c.duty.length!==duty.length||
    duty.some((id,i)=>c.duty[i]!==id||!c.bins?.[id]||!data.objects[id]))throw Error('invalid-mapping')
  const retired=new Set([patrol,...duty])
  for(const id of retired){
    delete data.objects[id]
    if(data.transient?.impacts)delete data.transient.impacts[id]
  }
  if(data.transient?.blocked&&retired.has(data.transient.blocked))data.transient.blocked=null
  clearZoneTracking(data.state,retired)
  for(const id of duty)delete c.bins[id]
  c.duty=[]
  c.phase=c.distance=0
}

export function checkpointRule(def:World['def'],input:Save){
  const match=(u:CheckpointUpgrade)=>u.from.includes(input.compatibility??'')
  return def.upgrades?.find(match)??def.siteUpgrades?.find(match)
}

export function upgrade(sandbox:World,input:Save,options?:RestoreOptions):Save{
  const rule=checkpointRule(sandbox.def,input)
  if(!rule||!input.objects||!input.state?.vehicles)throw Error('incompatible-save')
  const data=structuredClone(input),p=sandbox.physics
  data.version=sandbox.def.version;data.compatibility=sandbox.def.compatibility
  if(rule.retiredRoom)retireRoom(sandbox,data,rule.retiredRoom)
  if(rule.refit)refitSeats(sandbox,data,rule.refit)
  upgradeDialogue(sandbox,data)
  cast(sandbox,data,rule)
  if(rule.retiredOffer)retire(sandbox,data,rule.retiredOffer)
  // Only explicitly introduced loose bodies may be initialized. There
  // is no general "repair missing poses" path, even for old snapshots.
  for(const id of rule.introduced??[]){
    if(Object.hasOwn(data.objects,id)||sandbox.defs.get(id)?.body?.mode!=='dynamic')throw Error('invalid-mapping')
    data.objects[id]=p.pose(id)
  }
  for(const id of rule.parked??[]){
    if(Object.hasOwn(data.objects,id)||Object.hasOwn(data.state.vehicles,id))throw Error('invalid-mapping')
    data.objects[id]=p.pose(id)
    data.state.vehicles[id]=structuredClone(sandbox.state.vehicles[id])
  }
  // Pre-collection saves have none of the linked kinematic props.
  // Older commuter migrations may already have installed the new bike.
  const collection=sandbox.state.collection
  if(collection&&!data.state.collection){
    const fixtures=Object.keys(collection.bins)
    if(sandbox.defs.has(patrol))fixtures.push(patrol)
    for(const id of fixtures){
      if(Object.hasOwn(data.objects,id))throw Error('invalid-mapping')
      data.objects[id]=p.pose(id)
    }
    if(!rule.parked?.includes(bike)){
      if(Object.hasOwn(data.objects,bike)||Object.hasOwn(data.state.vehicles,bike))throw Error('invalid-mapping')
      data.objects[bike]=p.pose(bike)
      data.state.vehicles[bike]=structuredClone(sandbox.state.vehicles[bike])
    }
    data.state.collection=structuredClone(collection)
  }else if(collection&&data.state.collection){
    // Identify the earlier plaza layout before retiring the demo. Its
    // untouched third bin would otherwise still block the moped exit.
    const c=data.state.collection,old=data.objects[patrol]?.p
    const early=old&&Math.abs(old[0]-(115-12*Math.cos(c.phase)))<.001&&Math.abs(old[2]-(483-6.2*Math.sin(c.phase)))<.001
    if(old&&!sandbox.defs.has(patrol))retireCollectionPatrol(data)
    else if(early)for(const id of [patrol,...collection.duty]){
      if(!data.objects[id])throw Error('invalid-mapping')
      data.objects[id].p[0]+=8
    }
    if(early){
      const id='clean.bin2',pos=data.objects[id]?.p
      if(pos&&!c.train.includes(id)&&!c.pending.includes(id)&&dist(pos,[107.7,.635,473.3])<.001)
        data.objects[id]=p.pose(id)
    }
  }
  // A corrected, unused stall follows its new physical bay. A machine
  // already borrowed, called, in motion or touched in the user's save
  // stays exactly where the user left it. Validate before replacing any
  // old pose so that a corrupt vehicle cannot be repaired by omission.
  const vacant={...rule.repark}
  const surface=p.stream?.data
  if(surface&&rule.onGroundChange)for(const e of sandbox.rides){
    const r=e.ride!
    if(r.parkPitch===undefined||!p.fleet.fittedBay(e.id)||!groundAt(rule.onGroundChange,e.p))continue
    // Use the same physical apron as the initial fit. A nearby destination
    // or a renamed routing fallback cannot by itself move a saved vehicle.
    if(marketBay(surface,e.id,e.p,vehicleFoot(e.p,r,e.yaw??0,r.parkPitch)))vacant[e.id]=e.p
  }
  if(Object.keys(vacant).length){
    validateSave(sandbox,data)
    for(const [id,old] of Object.entries(vacant)){
      const v=data.state.vehicles[id],a=data.state.actor
      if(v.lastUsed!==undefined||v.odometer||v.coast||v.speed||a.riding===id||
         a.transition?.host===id||dist(data.objects[id].p,old)>.001)continue
      if(!rule.repark?.[id]){
        const e=sandbox.defs.get(id)!
        if(v.fall||v.steer||v.roll||v.pitch!==e.ride!.parkPitch||
          v.yaw!==(e.yaw??0)||a.righting?.id===id)continue
      }
      data.objects[id]=p.pose(id)
      data.state.vehicles[id]=structuredClone(sandbox.state.vehicles[id])
    }
  }
  sandbox.load(data)
  if(rule.bridgeRefit)refitBridge(sandbox,data)
  for(const id of Object.keys(rule.repost??{}))yieldPost(sandbox,data,id)
  if(rule.retiredOffer)yieldPost(sandbox,data,rule.retiredOffer.resident)
  else if(input.state.social===undefined){
    // Pre-resident saves create every post for the first time. A newly
    // added bystander must not invalidate a player's existing foothold.
    for(const e of sandbox.society.neighbours){
      const r=e.resident
      if(!r.walk&&!r.returnItem&&!r.offer&&plane(sandbox.actor.p,e.p)<1)yieldPost(sandbox,data,e.id)
    }
  }
  for(const id of rule.parked??[])yieldNewBay(sandbox,data,id)
  const backup=options?.recover==='parking'?structuredClone(data):undefined
  try{return verifyRestore(sandbox,data,rule)}
  catch(error){
    if(!backup||!(error instanceof VehicleRestoreError)||options?.vehicle!==undefined&&options.vehicle!==error.vehicle)
      throw error
    sandbox.load(backup)
    parkForRestore(sandbox,backup,error.vehicle)
    return verifyRestore(sandbox,backup,rule)
  }
}

function groundAt(ground:GroundChange[],p:Vec){
  return ground.find(({bounds:[lo,hi]})=>p.every((v,i)=>v>=lo[i]&&v<=hi[i]))
}

// The finished survey already has the shore but predates a post refit.
// For it, require the signed parcel as well as the exact changed fixture.
function fitStreet(w:World,data:Save,held:string[],ground?:GroundChange[],which:MovedFixtures='street'){
  const a=data.state.actor
  function clear(marker?:Vec){
    const foot=marker??a.p,c=ground&&groundAt(ground,foot)
    if(ground&&!c||c&&!('kind' in c))return
    const at=clearChangedFoot(w,data,marker?[]:held,marker,c?.layer,which)
    if(at&&c&&(!groundAt([c],at)||Math.abs(at[1]-foot[1])>c.maxShift))return
    return at
  }
  return fitWalk(w,data,held,clear)
}

function fitWalk(w:World,data:Save,held:string[],clear:(marker?:Vec)=>Vec|undefined){
  const a=data.state.actor,at=clear()
  for(const mark of [data.state.lastSafe,a.returnPoint]){
    if(!mark)continue
    if(at&&dist(mark.p,a.p)<.05)mark.p=[...at]
    else mark.p=clear(mark.p)??mark.p
  }
  if(!at)return
  const offset=delta(at,a.p)
  const subjects=new Map<string,Vec>([['player',playerSensorPoint(at)]])
  for(const id of held){
    const object=data.objects[id]
    object.p=vadd(object.p,offset)
    subjects.set(id,object.p)
  }
  a.p=at;a.v=zero();a.motion=rest()
  refreshZones(w,data.state,subjects)
  return at
}

type Regrade=NonNullable<Extract<GroundChange,{fallback:unknown}>['regrade']>
function replacementFaces(w:World,r:Regrade,[x,,z]:Vec){
  const atlas=w.physics.stream?.data
  if(!atlas)return []
  const ids=atlas.pages.get(atlas.cell(x,z))?.filter(q=>q.support&&q.layer===r.layer&&r.cover.includes(q.kind))
  return atlas.levels(x,z).filter(l=>l.y>=r.band[0]&&l.y<=r.band[1]&&ids?.some(q=>q.key===l.id))
    .sort((a,b)=>b.y-a.y)
}

// Formerly level grass can become a much lower loading yard. A restored
// vehicle should neither hang in mid-air nor land on the new shop roof.
// Only try an adjacent signed driveway when the original XZ no longer fits.
function regradeVehicles(w:World,data:Save,ground:GroundChange[]){
  const p=w.physics
  for(const e of w.rides){
    const id=e.id,s=data.state,a=s.actor,v=s.vehicles[id],occupied=a.riding===id
    if(!occupied&&v.lastUsed===undefined||v.service||v.fall||v.axles?.air||v.axles?.falling||
       v.coast?.slide||a.transition?.host===id||a.seated?.host===id||a.righting?.id===id||
       s.collection?.owner===id&&(s.collection.train.length||s.collection.pending.length)||occupied&&a.water)continue
    const foot=vehicleFoot(data.objects[id].p,e.ride!,v.yaw,v.pitch,v.roll)
    const change=groundAt(ground,foot)
    if(!change)continue
    // A reprofiled street is the same parking space. Require one signed
    // replacement at the tyre column. No search for a different address,
    // and never pull a vehicle off an intact support above the new street.
    const exact='layer' in change&&change.refitTyres
    const limit=exact?Math.min(change.maxShift,1):0
    const r:Regrade|undefined=exact?{
      layer:change.layer,cover:'floors' in change?change.floors:[change.kind],band:[foot[1]-limit,foot[1]+limit],
    }:'regrade' in change?change.regrade:undefined
    if(!r)continue
    const faces=replacementFaces(w,r,foot)
    if(!faces.length||exact&&faces.length!==1||faces.some(hit=>Math.abs(foot[1]-hit.y)<(exact?.08:.3)))continue
    p.ensure(foot)
    if(p.support(foot,exact?.06:.18,exact?.06:.24,[id,'player']))continue
    const targets:Vec[]=faces.map(hit=>[foot[0],hit.y+.015,foot[2]])
    const alternate=r.driveway&&w.defs.get(r.driveway)?.p
    if(alternate&&plane(alternate,foot)<13)targets.push(alternate)
    let parked=false
    for(const target of targets){
      const trial=structuredClone(data)
      try{
        parkForRestore(w,trial,id,target)
        Object.assign(data,trial)
        parked=true
        break
      }catch(error){
        if(!(error instanceof Error)||error.message!=='recovery-parking-unavailable')throw error
        w.load(data)
      }
    }
    if(!parked)throw new VehicleRestoreError(id,'changed-vehicle-support')
  }
}

// A revised model can put a narrow fixed object on a previously clear
// footprint. Only the exact registered collision page may opt in. Check
// nearby ground before touching the save, including both carried items.
function besideFixture(w:World,data:Save,change:Extract<GroundChange,{kind:string}>,
  blocked:string|undefined,held:string[],ignore:string[]):Vec|undefined{
  const p=w.physics,a=data.state.actor,atlas=p.stream?.data,object=change.obstacle
  if(!atlas||!object||!blocked)return
  const [x,y,z]=a.p
  if(!atlas.pages.get(atlas.cell(x,z))?.some(r=>r.key===blocked&&!r.support&&
      r.layer===change.layer&&r.kind===object.kind))return
  // Fixed angular order for deterministic history replay. Never change
  // floors, climb a ledge, board a parked vehicle or land in water.
  const rings=Math.ceil(object.radius/.20)
  for(let i=1;i<=rings;i++)for(let j=0;j<16;j++){
    const bearing=j*Math.PI/8,d=i*object.radius/rings
    const q:Vec=[x+d*Math.cos(bearing),y,z+d*Math.sin(bearing)]
    const floor=p.support(q,change.maxShift,change.maxShift,ignore)
    if(!floor?.id.startsWith('surface.')||Math.abs(floor.y-y)>change.maxShift)continue
    q[1]=floor.y+.015
    if(!groundAt([change],q)||p.waterAt(q)||p.standBlocker(q,ignore))continue
    const move=delta(q,a.p)
    if(held.some(id=>{
      const o=data.objects[id]
      return p.blocked(vadd(o.p,move),p.object(id).collider(0).shape,ignore,o.q)
    }))continue
    return q
  }
}

// Try the old XZ first. Only a collision with this signed parcel or a
// lost floor can move a pedestrian off their column. No nearest-spawn
// fallback and no correction to a vehicle, swimming or mid-air pose here.
function parcelFooting(w:World,data:Save,g:Extract<GroundChange,{floors:string[]}>,blocked:string|undefined,
                       held:string[],ignore:string[]):Vec|undefined{
  const p=w.physics,atlas=p.stream?.data,a=data.state.actor
  if(!atlas)return
  const [x,y,z]=a.p
  const source=atlas.pages.get(atlas.cell(x,z))?.find(r=>r.key===blocked)
  if(blocked&&!(source?.layer===g.layer&&(g.floors.includes(source.kind)||g.solids.includes(source.kind)))&&
     !blocked.startsWith('surface.trunk.')&&!blocked.startsWith('surface.ground.'))return
  const n=Math.ceil(g.radius/.2)
  for(let i=0;i<=n;i++){
    const samples=i===0?1:16
    for(let j=0;j<samples;j++){
      const d=i?i*g.radius/n:0,angle=2*Math.PI*j/samples
      const q:Vec=[x+d*Math.cos(angle),y,z+d*Math.sin(angle)]
      if(!groundAt([g],q))continue
      p.ensure(q)
      const hit=p.support(q,g.maxShift,g.maxShift,ignore)
      if(!hit||Math.abs(hit.y+.015-y)>g.maxShift)continue
      const row=atlas.pages.get(atlas.cell(q[0],q[2]))?.find(r=>r.key===hit.id)
      if(!(row?.support&&row.layer===g.layer&&g.floors.includes(row.kind))&&
         !(hit.id.startsWith('surface.ground.')||hit.id.startsWith('surface.road.')))continue
      q[1]=hit.y+.015
      for(let k=0;k<6&&p.standBlocker(q,ignore)===hit.id;k++)q[1]+=.004
      if(Math.abs(q[1]-y)>g.maxShift||!groundAt([g],q)||p.waterAt(q)||p.standBlocker(q,ignore))continue
      const move=delta(q,a.p)
      if(held.some(id=>{
        const o=data.objects[id]
        return p.blocked(vadd(o.p,move),p.object(id).collider(0).shape,ignore,o.q)
      }))continue
      return q
    }
  }
}

function verifyRestore(sandbox:World,data:Save,rule:CheckpointUpgrade){
  // A new room slab can intersect the old west landing. Move only a
  // proven buried court foot before the ordinary clearance checks.
  const court=recoverApron(sandbox,data)
  if(court){data=court;sandbox.load(data)}
  const {onGroundChange:ground,relief:terrain,terracesOnly}=rule
  if(!terrain&&(rule.bankOnly||terracesOnly||rule.entriesOnly))throw Error('invalid-checkpoint-mode')
  if(ground?.some(c=>'layer' in c?c.refitTyres:c.regrade))regradeVehicles(sandbox,data,ground)
  let fitted=rule.resurfaced||terrain?resurfacing(sandbox,data,rule):undefined
  const a=data.state.actor,p=sandbox.physics
  const held=[a.held,a.device?.offhand?.id].filter((v):v is string=>!!v)
  if((!terrain||terracesOnly)&&ground&&p.stream?.data.layers?.relief){
    const at=fitStreet(sandbox,data,held,ground)
    if(at){fitted=at;sandbox.load(data)}
  }
  if(!fitted&&a.grounded&&!a.riding&&!a.seated&&!a.transition&&!a.tether&&!a.flight&&!a.water&&!a.stance&&
     !a.loading&&!a.righting&&!a.reach&&(!a.dribble||a.dribble.mode==='hold')&&
     rule.from.length===1&&rule.from[0]==='388683afc63dbc0aa259e7cc69dfb10887067ce881fbc8d5e1e155cd2e003111'){
    const at=fitWalk(sandbox,data,held,marker=>jiaosanFoot(sandbox,marker??a.p,marker?[]:held))
    if(at){fitted=at;sandbox.load(data)}
  }
  if(!ground||!a.grounded||a.riding||a.seated||a.transition||a.tether||a.flight||a.water||a.stance||
      a.loading||a.righting||a.reach||a.dribble&&a.dribble.mode!=='hold')return verifyPose(sandbox,data,fitted)
  // Match the original location before a floor correction can change Y.
  const change=groundAt(ground,a.p)
  if(!change)return verifyPose(sandbox,data,fitted)
  const ignore=['player',...held]
  const standing=()=>{
    const restored=verifyPose(sandbox,data,fitted)
    // A legacy capsule can fit entirely below a new foundation, with no
    // collision at head height. Only invalidate retired ground in the
    // signed upgrade area. Keep the real first floor under upper rooms.
    const foot=p.support(a.p,.32,.52,ignore)
    if(enclosedArrival(sandbox,a.p,foot))throw Error('changed-support')
    if(foot?.id.startsWith('surface.ground.')&&p.stream?.data.levels(a.p[0],a.p[2])
      .some(q=>q.y>foot.y+.005&&songshanFoundation(q.id)))throw Error('changed-support')
    // A saved pose tolerates small differences at the sole and shoulders.
    // On rebuilt ground require the same space as an actual walking frame.
    const hit=p.standBlocker(a.p,ignore)
    if(hit)throw Error('changed-clearance '+hit)
    return restored
  }
  try{return standing()}
  catch(error){
    // Only recover a lost foothold or a newly built obstruction. Never
    // evade a live vehicle, an occupant, a bad save or an unknown version.
    if(!(error instanceof Error))throw error
    const blocked=/^changed-clearance (.+)$/.exec(error.message)?.[1]
    if(blocked?!blocked.startsWith('surface.')&&sandbox.defs.get(blocked)?.body?.mode!=='fixed':
        error.message!=='changed-support')throw error
    const [x,y,z]=a.p
    let at:Vec
    const nearby='kind' in change&&besideFixture(sandbox,data,change,blocked,held,ignore)
    if('floors' in change){
      const foot=parcelFooting(sandbox,data,change,blocked,held,ignore)
      if(!foot)throw error
      at=foot
    }else if(nearby)at=nearby
    else if('fallback' in change){
      if(typeof change.fallback==='string'){
        at=revisedRoof(sandbox,change.fallback,a.p,ignore)??sandbox.landing(sandbox.defs.get(change.fallback)!).p
        const r=change.regrade
        if(r){
          // A lowered yard may contain a roof or an upper footbridge.
          // Require a signed face within its surveyed floor interval.
          // Keep XZ unless the new post, stairs or delivery van occupy it.
          for(const floor of replacementFaces(sandbox,r,a.p)){
            const candidate:Vec=[x,floor.y+.015,z]
            const hit=p.support(candidate,.06,.09,ignore)
            if(hit?.id!==floor.id||p.standBlocker(candidate,ignore)||p.waterAt(candidate))continue
            at=candidate
            break
          }
        }
      }else{
        // A relocated trunk or post can invalidate a single square metre.
        // Use the surveyed adjacent foothold, never a distant destination.
        at=[...change.fallback]
        if(dist(a.p,at)>2)throw error
      }
    }else{
      // Reproject only onto this signed replacement, at the original XZ.
      const atlas=p.stream?.data
      const ids=atlas?.pages.get(atlas.cell(x,z))?.filter(r=>r.support&&r.layer===change.layer&&r.kind===change.kind)
      const hits=atlas?.levels(x,z).filter(l=>ids?.some(r=>r.key===l.id)&&Math.abs(l.y-y)<=change.maxShift)
      if(hits?.length!==1)throw error
      at=[x,hits[0].y+.015,z]
      // On an incline a capsule touches the uphill side before its
      // centre ray reaches the stone. Lift only off this signed face,
      // within the same 25 mm sole tolerance as the ordinary restore.
      for(let i=0;i<6&&p.standBlocker(at,ignore)===hits[0].id;i++)at[1]+=.004
    }
    p.ensure(at)
    if(p.waterAt(at)||p.standBlocker(at,ignore)||!p.support(at,.06,.09,ignore))throw error
    const move=delta(at,a.p),moved=new Map<string,Vec>([['player',playerSensorPoint(at)]])
    for(const id of held){
      const o=data.objects[id]
      o.p=vadd(o.p,move)
      if(p.blocked(o.p,p.object(id).collider(0).shape,ignore,o.q))throw error
      moved.set(id,o.p)
    }
    a.p=at;a.v=zero();a.motion=rest()
    data.state.lastSafe={p:[...at],yaw:a.yaw,pitch:a.pitch}
    refreshZones(sandbox,data.state,moved)
    sandbox.load(data)
    return standing()
  }
}

function verifyPose(sandbox:World,data:Save,fitted?:Vec){
  const p=sandbox.physics
  const a=sandbox.actor
  p.ensure(a.p)
  const ignore=['player',a.held??'',a.riding??'',a.seated?.host??'',a.transition?.host??'']
  // Account for self-contacts on an occupied bench or in a transfer. A
  // walking capsule may clear the same low edge as the live controller.
  const floor=p.support(a.p,.32,.52,ignore)
  const walking=!a.transition&&!a.seated&&!a.riding&&!a.water?.swimming
  const support=a.grounded&&walking
  const trace=support&&(!floor||Math.abs(floor.y-a.p[1])>.29)
  const shoulder=trace&&fitted&&dist(fitted,a.p)<.0001&&
    (archShoulder(sandbox,a.p,ignore)||onCourtEdge(sandbox,a.p,ignore)||yuquanShoulder(sandbox,a.p,ignore)||onCoping(sandbox,a.p,ignore))
  const connected=trace&&!shoulder?connectedFloor(sandbox,ignore):undefined
  if(support&&!shoulder&&connected===undefined&&(!floor&&!p.footprint(a.p,a.held)||floor&&Math.abs(floor.y-a.p[1])>.29))throw Error('changed-support')
  let onSlope=support&&fitted&&dist(fitted,a.p)<.0001
  // A previous survey can already have fitted this sole. Re-projecting
  // it onto the centre ray would put the capsule inside the same slope.
  const relief=p.stream?.data.layers?.relief
  if(!onSlope&&support&&!a.water&&relief&&floor&&a.p[1]-floor.y>.04&&a.p[1]-floor.y<=RADIUS&&
     (shoreId(floor.id)||stairId(floor.id)||floor.id.startsWith('surface.ground.')&&relief.at(a.p[0],a.p[2])||
      // The roof itself did not move when its entrance was rebuilt.
      // Keep a proven round-foot contact on this same host's sloping roof.
      floor.id.startsWith('surface.architecture-roof-')&&
      relief.entries?.sites.has('relief-steps-'+floor.id.split('.')[1].slice('architecture-roof-'.length)))){
    const sole=roundSole(sandbox,a.p,floor.y,floor.id,ignore)
    onSlope=sole!==undefined&&Math.abs(sole-a.p[1])<=.01&&!p.standBlocker(a.p,ignore)&&!p.waterAt(a.p)
  }
  let lift=connected!==undefined?connected-a.p[1]:support&&floor&&!onSlope?floor.y+.015-a.p[1]:0
  let foot=vadd(a.p,[0,lift,0])
  const height=walking?actorHeight(a):.94
  const lo=walking?.06:.81
  const capsule=new R.Capsule(Math.max(0,(height-lo)*.5-RADIUS),RADIUS-.015)
  const obstruction=()=>p.blocked(vadd(foot,[0,walking?(lo+height)*.5:1.12,0]),capsule,ignore,undefined,false,true)
  const blocked=obstruction()
  if(blocked){
    const y=connectedFloor(sandbox,ignore)
    if(y===undefined)throw Error('changed-clearance '+blocked)
    lift=y-a.p[1];foot=vadd(a.p,[0,lift,0])
    if(obstruction())throw Error('changed-clearance '+blocked)
  }
  if(a.riding&&!a.transition){
    const v=sandbox.state.vehicles[a.riding],e=sandbox.defs.get(a.riding)!
    const hit=vehicleClearance(p,e,chassisCenter(a.p,e.ride!,v),v.yaw,v.pitch,v.steer,true,v.roll,e.ride?.cart?sandbox.basketContents(a.riding):[],!!v.cartSeat)
    if(hit)throw new VehicleRestoreError(a.riding,'changed-vehicle-clearance',hit)
  }
  // Do not jump floors or silently recast a return point. Correct small
  // sole differences on the same face only; hand and prop move together.
  // At a new threshold an edge may graze the toe while the support ray
  // still sees the original pavement. Use its already verified sole
  // height if that alone clears the complete standing capsule.
  const toe=support&&lift>0&&lift<=.025&&!a.water&&!a.held&&!a.device?.offhand&&!a.stance&&
    !a.tether&&!a.flight&&!a.dribble&&!a.loading&&!a.reach&&!a.righting&&p.standBlocker(a.p,ignore)
  const settle=toe&&(toe.startsWith('surface.')||sandbox.defs.get(toe)?.body?.mode==='fixed')&&
    !p.standBlocker(foot,ignore)
  if(Math.abs(lift)>.025||settle){
    if(a.water||a.dribble&&a.dribble.mode!=='hold')throw Error('changed-support')
    if(!a.grounded){data.state.actor.grounded=true;data.state.actor.v[1]=0}
    const offset=delta(foot,a.p)
    if(a.held)data.objects[a.held].p=vadd(data.objects[a.held].p,offset)
    if(dist(a.p,data.state.lastSafe.p)<.03)data.state.lastSafe.p=[...foot]
    data.state.actor.p=foot
  }
  return data
}
