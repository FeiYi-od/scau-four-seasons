// SPDX-License-Identifier: MIT
// Two unilateral contacts. The tyres can push the fork and swingarm up,
// but they cannot pull the vehicle down a step faster than free fall.
import type {Entity,Vec} from '../content/schema'
import type {Physics} from '../kernel/physics'
import {G,type Axles} from '../kernel/protocol'
import {clamp,forward,vadd} from '../kernel/math'
import {forkPoint,toVehicle} from './riding'
import {bikeSection,deckLift,type TyreSection} from './tyreSection'

type Spec=NonNullable<Entity['ride']>
type Pose={p:Vec;yaw:number;pitch:number;roll:number;steer:number}
type Contact={y:number;vy:number;loose:boolean}
type Solve={p:Vec;pitch:number;axles?:Axles}
const skin=.003,maxPitch=.84
const up:Vec=[0,1,0]

/** Hub locations, including the trail of the steered front wheel. */
function hubs(s:Spec,steer:number,roll:number){
  const front=s.frontHub??[0,s.frontRadius??s.wheelRadius,-s.wheelbase*.5]
  const rear=s.rearHub??[0,s.wheelRadius,s.wheelbase*.5]
  return [toVehicle(steer?forkPoint(s,front,steer):front,0,0,roll),toVehicle(rear,0,0,roll)] as const
}

/** A round contact patch follows the lip of a step. Also require a real
 * floor underneath: a single point on the edge of a map is not a runway. */
export function tyre(p:Physics,point:Vec,r:number,orientation:number,previous:number,speed:number,vertical:number,dt:number,
 compliance=0,section?:TyreSection,refine?:(witness:Vec)=>TyreSection|undefined):Contact|string{
  const floor:Vec=[point[0],previous,point[2]]
  // The bottom ray may reach a lower terrace. No hit means an authored
  // void, not free licence to fall below the playable map.
  const upTo=Math.min(r*.88,.21),drop=15
  const patch=section?vadd(floor,[section.offset[0],0,section.offset[2]]):floor
  const surface=p.support(patch,upTo,drop)
  if(!surface){
    const tangent=forward(orientation)
    let bridged=false
    for(const d of [.16*r,.34*r]){
      const a=p.support(vadd(patch,tangent,d),upTo,drop),b=p.support(vadd(patch,tangent,-d),upTo,drop)
      // A genuine drop can start at the very same expansion joint.
      // Require land on both sides of the split, not equal elevations.
      if(a&&b){bridged=true;break}
    }
    if(!bridged)return 'road.edge'
  }
  const from=vadd(floor,up,r+upTo)
  const rim:Vec=[0,0,0]
  const sweep=(a:Vec,b:Vec)=>section?p.castFixedShape(vadd(a,section.offset),vadd(b,section.offset),section.shape,section.rotation,rim):
    p.cast(a,b,r,[],true,rim,true)
  let contact=sweep(from,vadd(floor,up,r-drop))
  if(!contact&&surface){
    // A sweep whose centre lies on a shared triangle edge can miss even
    // with a full supporting face under the tyre. Restart one skin higher
    // and sweep the same tyre only as far as the measured contact patch.
    // Accept a real witness on that surface, within the original travel.
    const end:Vec=[floor[0],Math.max(previous-drop,surface.y-skin)+r,floor[2]]
    const retry=sweep(vadd(from,up,skin),end)
    if(retry?.id===surface.id&&retry.distance>=skin&&retry.distance-skin<=upTo+drop)
      contact={id:retry.id,distance:retry.distance-skin}
  }
  if(!contact)return 'road.edge'
  const hubY=from[1]-contact.distance
  const predicted=previous+vertical*dt-G*.5*dt*dt
  // Retain the rolling patch on load-bearing faces. Only a lateral
  // witness (a normal too horizontal to support the chassis on a bank)
  // outside the measured width needs an independent section sweep.
  if(refine&&rim[1]>hubY-r*.60){
    const relative:Vec=[rim[0]-floor[0],rim[1]-hubY,rim[2]-floor[2]]
    const narrow=refine(relative)
    if(narrow)return tyre(p,point,r,orientation,previous,speed,vertical,dt,compliance,narrow)
  }
  // A vertical cast grazing the tyre's flank can report a wall witness
  // level with the axle. That is a lateral contact, never a support ledge.
  if(section&&rim[1]>=hubY+section.offset[1]-.08*r){
    // A descending wheel can pass the upper edge of a kerb. The probe
    // may touch the kerb's side far below this step's ballistic arc.
    // The entire oriented wheel was swept down to that witness, so no
    // material was reached if the axle is still higher than the hit.
    if(contact.distance>0&&predicted<=previous&&predicted+r>hubY+skin+.0015)
      return {y:predicted,vy:vertical-G*dt,loose:true}
    // Only the *upper* end of the suspension probe may graze a wall.
    // Sweep again from just above the hub's actual height. The new sweep
    // must be clear all the way to the independently measured tread.
    if(!surface||surface.id===contact.id||surface.y>previous+.006)return contact.id
    const skip=upTo-.008
    const retry=skip>0?sweep(vadd(from,up,-skip),vadd(floor,up,r-drop)):null
    if(!retry||retry.id!==surface.id||Math.abs(rim[1]-surface.y)>.0015)return contact.id
    contact={id:retry.id,distance:retry.distance+skip}
  }
  const arc=previous+upTo-contact.distance
  // A shape cast and a direct ray must first agree on the collider.
  // Known slabs admit an exact plane solution. Other faces still need
  // the ray and wheel witness to agree on elevation.
  const tolerance=section?Math.min(.09,r*.28):.035
  let support=arc
  if(surface&&contact.id===surface.id){
    const normal=p.deckNormal(contact.id,patch,surface.y,r+(section?.shape.halfHeight??0))
    if(normal)support=surface.y+deckLift(normal,r,section)
    else if(Math.abs(rim[1]-surface.y)<.0015&&Math.abs(arc-surface.y)<tolerance)
      support=surface.y+(section?.lift??0)
  }
  const y=support+skin
  const travel=Math.abs(speed*dt)
  if(y-previous>Math.min(r*.68,Math.max(0,vertical*dt)+travel*2.56+.008+compliance))return contact.id
  if(predicted>y+.0015)return {y:predicted,vy:vertical-G*dt,loose:true}
  // On a bank a tangent wheel naturally sits above the height ray.
  // Its contact is higher by r sec(a) - r cos(a) on a planar slope.
  // Do not discard downhill velocity as if every steep grade were a lip.
  const height=surface?support-surface.y:0
  const lip=surface&&height>.018&&(surface.id!==contact.id||Math.abs(rim[1]-surface.y-height*(1+r/(r+height)))>.014)
  const bound=Math.min(lip?Math.sqrt(2*G*Math.max(.005,rim[1]-surface.y))*.60:4.7,Math.abs(speed)*(lip?.21:.76))
  return {y,vy:clamp((y-previous)/dt,-bound,bound),loose:false}
}

/** Approach a lip on the projected wheel track. A powered axle can raise
 * the fork from low speed. Larger lifts also require forward kinetic energy.
 * Probe for a landing tread or an actual rim. Vertical shells may have no
 * area at the top, and a rim can straddle separate collision pages. */
function launch(p:Physics,point:Vec,s:Spec,orientation:number,speed:number,powered:boolean,second:boolean,grade:number,vy:number,r:number){
  const u=Math.abs(speed)
  if(u<.03)return -Infinity
  const sign=Math.sign(speed),dir=forward(orientation)
  const reach=second?Math.min(.84*s.wheelbase,.35+u*.102):Math.min(s.wheelbase*1.45,.37+u*.172)
  const from=vadd(point,up,r*.36),tip=r*.09
  const witness:Vec=[0,0,0],end=vadd(from,dir,sign*reach)
  const slope=Math.min(0,grade*sign,vy/Math.max(u,.4))
  const floor=slope<-.012?p.support(point,.048,1.7):undefined
  if(floor)end[1]-=Math.min(.76,Math.max(.28,reach*(.23-slope)))
  let obstacle=p.cast(from,end,tip,floor?[floor.id]:[],true,witness)
  if(obstacle&&slope>=-.012&&grade*sign>.08&&vy>0){
    // Verify that the first hit is the rising ground immediately below
    // the wheel. A second probe along that plane can see a retaining lip
    // beyond it without missing the first step of a staircase.
    const ground=p.support(point,r*.55,r*1.5)
    if(ground?.id===obstacle.id){
      const ahead=p.support(vadd(witness,dir,sign*.031),r*.7,r*.7)
      if(ahead&&Math.abs(ahead.y-witness[1])<.045){
        end[1]+=Math.min(r*1.5,reach*grade*sign,reach*1.2*vy/Math.max(u,.4))
        obstacle=p.cast(from,end,tip,[],true,witness)
        if(obstacle){
          const l=p.support(vadd(witness,dir,.036),r*.72,r*.72)
          const b=p.support(vadd(witness,dir,-.036),r*.72,r*.72)
          if(l&&b&&Math.abs(l.y-b.y)<.096&&Math.abs(l.y+b.y-2*witness[1])<.028)return -Infinity
        }
      }
    }
  }
  if(!obstacle)return -Infinity
  const d=Math.hypot(witness[0]-point[0],witness[2]-point[2])
  // The half wheelbase bounds the pitch attainable before the deck
  // hits. Use only part of the forward energy for a rider-assisted hop.
  const budget=Math.min(s.wheelbase*.5,r*.82+(powered?r*.38:0)+.15*u*u/(2*G))
  const at=(x:number)=>p.support(vadd(point,dir,sign*x),budget,.93)
  const first=at(d+.045),next=at(d+.175),lip=at(Math.max(0,d-.095))
  let rise=Math.min(first?.y??-Infinity,next?.y??-Infinity)+skin-point[1]
  let edge=false
  const traceRim=!first||!next||!!lip&&first.y-lip.y<.071
  if(traceRim||first?.id!==obstacle.id&&next?.id!==obstacle.id){
    const roof:Vec=[witness[0],point[1]+budget+tip,witness[2]]
    const rim=p.cast(roof,vadd(roof,up,-budget-.65),tip,[],true)
    // Both tread rays can land behind a raised, narrow coping. Measure
    // its actual top, but do not mistake a neighbouring higher road tile
    // for a lip. A wall above the available launch height stays solid.
    if(traceRim&&!rim)return -Infinity
    if(rim&&(traceRim||rim.id===obstacle.id&&budget-rim.distance+skin>rise+2*tip)){
      rise=budget-rim.distance+skin
      if(rise>budget-.015||!lip||rise+point[1]-lip.y<.067)return -Infinity
      edge=true
    }
  }
  if(rise>budget+.005||(!edge&&rise<r*.55))return -Infinity
  // Do not inject an impulse on a continuous ramp. Measure the local
  // rise across the witness, independently of the mesh or collider ID.
  if(!edge&&d<r*1.7){
    const a=at(Math.max(0,d-.024)),b=at(d+.024)
    if(a&&b&&b.y-a.y<.072)return -Infinity
  }
  // At a standing restart the fork can lift before the body advances.
  // Solve for the apex over the lip using available motor pull, instead
  // of assuming constant speed during the first few centimetres.
  if(powered&&u<1.25&&d<1.61*r&&rise>.016&&rise<=1.2*r)
    return Math.sqrt(2*G*(rise+.01))
  // Solve h = v*t - g*t²/2 for lift speed at the near edge of the tyre.
  const time=Math.max(.042,(d-r*.65)/u)
  if(time>.27||!edge&&time>Math.sqrt(2*rise/G))return -Infinity
  return Math.min(4.7,(rise+(edge?.026:0))/time+G*time*.5)
}

/** Solve pitch about the measured hubs. Changing pitch also changes where
 * each wheel meets the ground, so iterate only on a substantial change. */
export function rollAxles(p:Physics,s:Spec,prev:Pose,base:Vec,yaw:number,steer:number,roll:number,
                          last:Axles|undefined,speed:number,dt:number,powered=false):Solve|string{
  const r=s.wheelRadius,rf=s.frontRadius??r
  const [front,rear]=hubs(s,steer,roll),[wasF,wasB]=hubs(s,prev.steer,prev.roll)
  const dz=rear[2]-front[2],dy=front[1]-rear[1]
  const length=Math.hypot(dz,dy),bias=Math.atan2(dy,dz)
  let pitch=prev.pitch
  const bottom=(v:Vec,radius:number)=>prev.p[1]+v[1]*Math.cos(prev.pitch)-v[2]*Math.sin(prev.pitch)-radius
  const f0=bottom(wasF,rf),b0=bottom(wasB,r)
  const start=(hub:Vec,oldY:number,front:boolean)=>{
    const vy=(front?last?.front:last?.rear)??0
    if(last?.air===3)return vy
    const pt=vadd(prev.p,toVehicle(hub,prev.yaw,prev.pitch))
    pt[1]=oldY
    return Math.max(vy,launch(p,pt,s,yaw+(front?steer:0),speed,powered,front!==(speed>0),Math.tan(prev.pitch),vy,front?rf:r))
  }
  const frontV=start(wasF,f0,true),rearV=start(wasB,b0,false)
  const sample=(hub:Vec,front:boolean)=>tyre(p,vadd(base,toVehicle(hub,yaw,pitch)),front?rf:r,yaw+(front?steer:0),
    front?f0:b0,speed,front?frontV:rearV,dt,0,undefined,
    s.tyres?witness=>bikeSection(s,front,yaw,pitch,roll,steer,witness):undefined)
  let before=pitch,error:number|undefined
  for(let i=0;;i++){
    const a=sample(front,true)
    if(typeof a==='string')return a
    const b=sample(rear,false)
    if(typeof b==='string')return b
    // tyre returns the bottom of each rolling circle. Compare their
    // centres relative to one common radius before solving for pitch.
    if(rf!==r)a.y+=rf-r
    const angle=Math.asin(clamp((a.y-b.y)/length,-1,1))-bias
    // The height difference changes as the hubs roll along a steep plane.
    // A direct angle iteration diverges for slopes steeper than 45 degrees.
    // Estimate the zero of the residual from two actual pairs of contacts.
    if(!a.loose&&!b.loose&&Math.abs(angle)>.71&&Math.abs(angle-pitch)>.002&&i<3){
      const residual=(a.y-b.y)-length*Math.sin(pitch+bias)
      const next=error!==undefined&&Math.abs(error-residual)>.0001
        ?pitch+residual*(pitch-before)/(error-residual)
        :(pitch+angle)*.5
      before=pitch;error=residual
      pitch=clamp(next,-maxPitch,maxPitch)
      continue
    }
    if(Math.abs(angle)>maxPitch){
      const spread=length*Math.sin(clamp(angle,-maxPitch,maxPitch)+bias)
      if(a.loose&&b.loose){
        const centre=(a.y+b.y)/2
        a.y=centre+spread/2;b.y=centre-spread/2
        a.vy=b.vy=(a.vy+b.vy)/2
      }else{
        // Once the fork reaches its pitch limit only one wheel needs to
        // carry the frame. Keep the loaded contact, raising the low hub
        // when both ends would otherwise be constrained by a steep bank.
        const low=angle>0?b:a,high=angle>0?a:b
        if(high.loose){
          high.y=low.y+Math.abs(spread);high.vy=low.vy
        }else{
          low.y=high.y-Math.abs(spread);low.vy=high.vy;low.loose=true
        }
      }
    }
    const change=Math.abs(angle-pitch)
    pitch=clamp(angle,-maxPitch,maxPitch)
    if(change>.004&&i<2)continue
    const y=b.y+r+rear[2]*Math.sin(pitch)-rear[1]*Math.cos(pitch)
    const air=(a.loose?1:0)|(b.loose?2:0)
    // When the last contact releases, conserve the average vertical
    // velocity while the mass of the rider damps free pitch rotation.
    if(air===3&&last?.air!==3){
      const centre=(a.vy+b.vy)/2
      a.vy=centre+.28*(a.vy-centre);b.vy=centre+.28*(b.vy-centre)
    }
    const axles=air||Math.abs(a.vy)+Math.abs(b.vy)>.02?{front:a.vy,rear:b.vy,air}:undefined
    return {p:[base[0],y,base[2]],pitch,axles}
  }
}

/** A step or parapet may support the underside between tyre contacts. Try
 * lifting either end about the opposite hub, or lifting the deck level.
 * Pick the least centre rise, with a small angular cost. Each trial checks
 * the entire hull and passenger against every collider. It cannot exempt
 * the surface being crossed or move horizontally through an obstruction. */
export function perch(s:Spec,fit:Solve,steer:number,roll:number,speed:number,dt:number,
               clear:(pos:Vec,pitch:number)=>string|null){
  const [front,rear]=hubs(s,steer,roll)
  const y=(v:Vec,angle:number)=>v[1]*Math.cos(angle)-v[2]*Math.sin(angle)
  const hf=y(front,fit.pitch),hb=y(rear,fit.pitch)
  const angular=fit.axles?Math.abs(fit.axles.front-fit.axles.rear)*dt:0
  const limit=Math.min(.1,Math.abs(speed)*dt*1.28+angular+.012)
  const test=(end:number,lift:number)=>{
    const pitch=fit.pitch+end*lift/s.wheelbase
    if(Math.abs(pitch)>maxPitch)return
    const df=y(front,pitch)-hf,db=y(rear,pitch)-hb
    const up=end?Math.max(-df,-db,0):lift
    const pos:Vec=[fit.p[0],fit.p[1]+up,fit.p[2]]
    if(!clear(pos,pitch))return {pos,pitch,f:df+up,b:db+up}
  }
  // Tilting shortens the horizontal footprint. It could seem to gain a
  // purchase even against a full-height wall. Require an independently
  // clear, purely vertical escape before using the rim as a pivot.
  if(!test(0,limit)&&!test(0,limit*1.25))return false
  let best:ReturnType<typeof test>,score=Infinity
  for(const end of [0,1,-1]){
    if(!test(end,limit))continue
    let l=0,r=limit
    for(let i=0;i<5;i++){
      const m=(l+r)/2
      if(test(end,m))r=m
      else l=m
    }
    const at=test(end,r)!
    const effort=(at.f+at.b)*.5+.12*Math.abs(at.f-at.b)
    if(effort<score){score=effort;best=at}
  }
  if(!best)return false
  const old=fit.axles??{air:0,front:0,rear:0}
  const liftSpeed=Math.min(1.75,Math.abs(speed)*.22)
  const resolve=(vy:number,h:number)=>h>.0001?clamp(vy+h/dt,0,Math.max(vy,liftSpeed)):vy
  fit.p=best.pos;fit.pitch=best.pitch
  fit.axles={front:resolve(old.front,best.f),rear:resolve(old.rear,best.b),
    air:old.air|(best.f>.0001?1:0)|(best.b>.0001?2:0)}
  return true
}
