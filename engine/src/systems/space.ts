// SPDX-License-Identifier: MIT
import type {Entity,Vec,SourceRef} from '../content/schema'
import type {World} from '../kernel/world'
import {actorDecision} from './actor'
import {playerInZone,zoneDestination} from '../kernel/zones'
import {seatReach} from './transfer'
import {deskRest} from './chairStep'
import {clamp,delta,dist,dot,forward,plane,vadd,yawQ} from '../kernel/math'
import {Navigation,gateIntersection,type Itinerary,type NavigationSource,type RouteMode} from './route'

export type SpaceSource=NavigationSource & Readonly<Pick<World,'landing'|'locality'|'carryPoint'|'surfaceAt'>> & {
  readonly physics:Readonly<Pick<World['physics'],'q'|'canPlaceHeld'|'standBlocker'|'traceWalk'>>
}
export type SpaceMode=RouteMode|'travel'
export type SpaceTarget={id:string}|{point:Vec}
export type SpaceEvidence='live'|'static'|'unknown'
export type SpaceReason={
  code:string;at:Vec;evidence:SpaceEvidence;id?:string;source?:SourceRef;cell?:number;tile?:number
}
export type SpaceCheck={
  status:'clear'|'blocked'|'unknown';evidence:SpaceEvidence;reason?:SpaceReason
}
export type SpaceResolution={
  target:SpaceTarget;requested:Vec;arrival:Vec|null;mode:SpaceMode;allowed:boolean
  evidence:SpaceEvidence;reasons:SpaceReason[];approach?:boolean;parking?:Vec;source?:SourceRef;interaction?:Itinerary['interaction'];boarding?:Itinerary['boarding'];transfer?:Itinerary['transfer']
}
export type SpacePlan=SpaceResolution & Itinerary
export type SpaceProgress={arrived:boolean;offRoute:boolean;distance:number|null;parking:number|null}

const copy=(p:Vec):Vec=>[...p]
const valid=(p:Vec)=>p.length===3&&p.every(c=>Number.isFinite(c)&&Math.abs(c)<100000)
const pin='navigation.pin'
const clear=(evidence:SpaceEvidence):SpaceCheck=>({status:'clear',evidence})
function denied(reason:SpaceReason):SpaceCheck{
  return {status:reason.evidence==='unknown'?'unknown':'blocked',evidence:reason.evidence,reason}
}

/** Read-only spatial queries. Live means a resident shape or simulation rule
 * was consulted. Static evidence is a plan, never authority to teleport or
 * a guarantee that a distant landing is clear. Results own their vectors. */
export class Space{
  readonly navigation:Navigation
  constructor(private readonly world:SpaceSource,navigation?:Navigation){
    this.navigation=navigation??new Navigation(world)
  }
  private get surface(){return this.world.physics.stream?.data}
  private source(id?:string){
    if(!id)return
    const def=this.world.def
    const ref=def.index[id]??(!id.startsWith('surface.')?def.index[def.entities.find(e=>e.stair===id)?.id??'']:undefined)
    if(ref)return {...ref}
  }
  private reason(code:string,at:Vec,evidence:SpaceEvidence,id?:string):SpaceReason{
    const w=this.world,data=this.surface,point=valid(at)?copy(at):copy(w.actor.p)
    const reason:SpaceReason={code,at:point,evidence,id,source:this.source(id)}
    if(data&&valid(at)){
      const [x,,z]=at
      reason.tile=data.cell(x,z)
      reason.cell=data.roads?.cell(x,z)
      const atlas=w.def.atlas,grid=code.startsWith('road.')||code==='route.clearance'||code==='edge.map'
      const asset=grid?atlas?.navigation:atlas?.contact
      if(!reason.source&&asset&&(grid||code==='edge.water'||code==='route.steep'||id?.startsWith('surface.'))){
        reason.source={pack:w.def.id,file:asset.path,pointer:grid?'/cells/'+reason.cell:'/tiles/'+reason.tile,origin:atlas!.source}
      }
    }
    return reason
  }
  private ignore(mode:SpaceMode,extra?:string){
    const a=this.world.actor,out=['player']
    const driver=this.navigation.driverId
    if(mode!=='travel'&&driver)out.push(driver)
    if(a.held)out.push(a.held)
    if(extra)out.push(extra)
    return out
  }
  private resident(p:Vec){
    const stream=this.world.physics.stream
    if(!stream)return true
    const tile=stream.data.shape.tile
    return stream.active.has('surface.ground.'+Math.floor(p[0]/tile)+'.'+Math.floor(p[2]/tile))
  }
  private restricted(point:Vec,mode:SpaceMode){
    const w=this.world,boundary=w.physics.dryEdge(point)
    if(boundary)return this.reason(boundary,point,'static')
    if(mode==='ride'&&!w.rides.length)return this.reason('mode.unavailable',point,'static')
  }
  private obstacle(id:string,at:Vec){
    const e=this.world.defs.get(id)
    const code=e?.slide?'gate.closed':e?.ride?'vehicle.parked':e?.grip?'item.occupied':'space.obstacle'
    return this.reason(code,at,'live',id)
  }
  private check(point:Vec,mode:SpaceMode,anchor?:Entity):SpaceCheck{
    if(!valid(point))return denied(this.reason('road.bounds',point,'static'))
    const w=this.world,p=w.physics,data=this.surface
    const limit=this.restricted(point,mode)
    if(limit)return denied(limit)
    const atDoor=w.doors.find(e=>w.state.gates[e.id].mode==='closed'&&gateIntersection(point,point,e)!==undefined)
    if(atDoor)return denied(this.reason('gate.locked',point,'live',atDoor.id))
    const hit=p.standBlocker(point,this.ignore(mode))
    if(hit)return denied(this.obstacle(hit,point))
    if(p.support(point,.28,.34))return clear('live')
    if(this.resident(point))return denied(this.reason('space.unsupported',point,'live'))
    // No loaded collider is not evidence of empty space. An authored landing
    // may be a mezzanine several metres above the outdoor height field.
    if(anchor?.anchor?.travel)return clear('static')
    const planner=this.navigation.outdoor,[x,y,z]=point
    if(!planner||!data)return denied(this.reason('space.unloaded',point,'unknown'))
    if(Math.abs(y-planner.surfaceAt(x,z))>.45)return denied(this.reason('road.level',point,'unknown'))
    const k=planner.roads.cell(x,z)
    if(!planner.allowed(k,{riding:mode==='ride'})){
      return denied(this.reason('road.gap',point,'unknown'))
    }
    return clear('static')
  }
  describe(point:Vec,mode:SpaceMode=this.navigation.mode){
    const p=valid(point)?copy(point):copy(this.world.actor.p)
    const support=valid(point)?this.world.physics.support(p,.28,.34):undefined
    const cell=valid(point)?this.surface?.describe(p):undefined
    const anchor=this.world.anchors.find(e=>e.anchor?.travel&&dist(e.p,p)<.08)
    const check=this.check(point,mode,anchor)
    const level=cell?.levels.slice().reverse().find(s=>s.y<=p[1]+.28&&s.y>=p[1]-.34)
    const floor=support??level??(anchor?{id:anchor.id,y:anchor.p[1]}:null)
    const evidence:SpaceEvidence=support?'live':'static'
    return {point:p,mode,...check,location:this.world.locality.at(p),surface:cell,water:this.world.physics.waterAt(p),
      support:floor?{...floor,evidence,finish:this.world.surfaceAt(floor.id,p),source:this.reason('support',p,evidence,floor.id).source}:null}
  }
  /** Straight sweep, not a detour planner. A door ordered shut counts from
   * the command tick, even before the physical panel finishes sliding. */
  trace(from:Vec,to:Vec,mode:SpaceMode=this.navigation.mode):SpaceCheck{
    if(!valid(from)||!valid(to))return denied(this.reason('road.bounds',from,'static'))
    if(mode==='travel')return denied(this.reason('not-a-destination',to,'static'))
    const w=this.world,run=delta(to,from),d=dist(from,to),span=plane(from,to)
    const ignore=this.ignore(mode)
    let first=Infinity,obstruction:SpaceReason|undefined
    for(const door of w.doors){
      const t=gateIntersection(from,to,door)
      if(t===undefined||t>=first||w.state.gates[door.id].mode!=='closed')continue
      first=t;obstruction=this.reason('gate.locked',vadd(from,run,t),'live',door.id)
    }
    const hit=w.physics.traceWalk(from,to,ignore)
    if(hit&&hit.distance/d<first-.01){
      first=hit.distance/d
      obstruction=this.obstacle(hit.id,vadd(from,run,first))
    }
    if(Math.abs(run[1])>span*.65+.22)return denied(this.reason('road.level',to,'static'))
    const road=this.navigation.outdoor,n=Math.max(1,Math.ceil(span/.35))
    let evidence:SpaceEvidence='live'
    for(let i=0;i<=n&&i/n<first;i++){
      const p=vadd(from,run,i/n),limit=this.restricted(p,mode)
      if(limit)return denied(limit)
      const [x,y,z]=p
      if(this.resident(p)||!road){
        if(!w.physics.support(p,.28,.34))return denied(this.reason('space.unsupported',p,'live'))
        continue
      }
      evidence='static'
      const k=road.roads.cell(x,z)
      if(Math.abs(road.surfaceAt(x,z)-y)>.45)return denied(this.reason('road.level',p,'unknown'))
      if(!road.allowed(k,{riding:mode==='ride'}))
        return denied(this.reason('road.gap',p,'unknown'))
    }
    if(obstruction)return denied(obstruction)
    if(span<.001)return this.check(to,mode)
    return clear(evidence)
  }
  private travelFailure(e?:Entity){
    const decision=actorDecision(this.world.state,'travel')
    if(!decision.ok)return decision.reason
    if(!e?.anchor?.travel)return 'not-a-destination'
  }
  /** Resolution and route use the same endpoint and permission checks.
   * Navigation may approach a marker; only an explicit travel anchor can
   * request an instantaneous landing. No segment is drawn for that jump. */
  resolve(target:SpaceTarget,mode:SpaceMode=this.navigation.mode,from=this.world.actor.p):SpaceResolution{
    const {points,via,distance,...resolved}=this.route(target,mode,from)
    return resolved
  }
  route(target:SpaceTarget,mode:SpaceMode=this.navigation.mode,from=this.world.actor.p):SpacePlan{
    const w=this.world,id='id' in target?target.id:undefined,e=id?w.defs.get(id):undefined
    const seat=id&&!e?w.seats.resolve(id):null
    const raw='point' in target?target.point:e?w.position(e.id):seat?.p??(id===pin?w.state.pin:null)
    const start=valid(from)?copy(from):copy(w.actor.p),requested=raw&&valid(raw)?copy(raw):copy(start)
    const identity:SpaceTarget=id!==undefined?{id}:{point:copy(requested)}
    const base={mode,target:identity,requested,source:this.source(id)}
    const fail=(reason:SpaceReason,blocked=reason.code,alternative?:string):SpacePlan=>({
      ...base,allowed:false,arrival:null,reachable:false,points:[start],via:[],distance:dist(start,requested),
      evidence:reason.evidence,reasons:[reason],blocked,alternative
    })
    if(!raw)return fail(this.reason(mode==='travel'?'not-a-destination':'unknown-id',start,'static',id))
    if(!valid(raw)||!valid(from))return fail(this.reason('road.bounds',start,'static'))
    if(mode==='travel'){
      const error=this.travelFailure(e)
      if(error)return fail(this.reason(error,requested,error==='not-a-destination'?'static':'live',id))
      const landing=w.landing(e!),arrival=copy(landing.p),check=this.check(arrival,mode,e)
      if(check.reason)return fail(check.reason,'landing-blocked')
      const held=w.actor.held
      if(held){
        const item=w.defs.get(held)!,cargo=w.carryPoint(item,landing)
        const turn=item.body?.shape==='box'?yawQ(landing.yaw+w.actor.turn):w.physics.q(held)
        if(!w.physics.canPlaceHeld(held,vadd(arrival,[0,1.15,0]),cargo,turn))
          return fail(this.reason('cargo-blocked',cargo,'live',held))
      }
      return {...base,arrival,allowed:true,reachable:true,points:[copy(arrival)],via:[],distance:0,
        evidence:check.evidence,reasons:[]}
    }
    if(mode==='ride'&&!w.rides.length)return fail(this.reason('mode.unavailable',start,'static'))
    const plan=id?this.navigation.to(id,start,mode):this.navigation.toPoint(requested,start,mode)
    if(!plan.reachable){
      const obstacle=plan.blocked&&w.defs.get(plan.blocked)
      let reason:SpaceReason
      if(obstacle){
        const code=obstacle.slide?'gate.locked':'space.obstacle'
        reason=this.reason(code,w.position(obstacle.id),'live',obstacle.id)
      }else{
        const limit=this.restricted(requested,mode)
        const code=plan.blocked??'unverified'
        reason=code.startsWith('seat.')?this.reason(code,requested,'live',id):
          limit??this.reason(code,code==='road.exit'?start:requested,code.startsWith('road.')?'static':'unknown')
      }
      return fail(reason,plan.blocked,plan.alternative)
    }
    const points=plan.points.map(copy),arrival=copy(points.at(-1)!),reasons:SpaceReason[]=[]
    let evidence:SpaceEvidence=plan.via.some(v=>v===w.def.id+'.roads'||!w.def.index[v])||
      points.some(p=>!this.resident(p)&&!w.physics.support(p,.28,.34))?'static':'live'
    if(plan.approach){
      const cause=this.check(requested,'walk').reason
      reasons.push(cause??this.reason(e?.plot?'plot.entry':'road.nearby',requested,'static',id))
    }
    if(plan.advisory)reasons.push(this.reason(plan.advisory.code,plan.advisory.at,'static'))
    else if(plan.parking)reasons.push(this.reason('route.steep',plan.parking,'static',id))
    for(const door of w.doors){
      const gate=w.state.gates[door.id]
      if(gate.mode==='closed'){
        const t=gateIntersection(start,plan.transfer?arrival:requested,door)
        if(t!==undefined)reasons.push(this.reason('gate.locked',vadd(start,delta(requested,start),t),'live',door.id))
      }else if(gate.fraction<.98){
        for(let j=1;j<points.length;j++){
          const a=points[j-1],b=points[j],t=gateIntersection(a,b,door)
          if(t===undefined)continue
          evidence='static'
          reasons.push(this.reason('gate.opening',vadd(a,delta(b,a),t),'live',door.id))
          break
        }
      }
    }
    return {...base,...plan,allowed:true,points,via:[...plan.via],parking:plan.parking&&copy(plan.parking),arrival,evidence,reasons}
  }
  private interactionReached(at:Vec,plan:SpacePlan){
    if(!plan.interaction||!plan.arrival)return false
    const seat=this.world.seats.resolve(plan.interaction.slot)
    if(!seat?.stable||plane(at,seat.p)>2.08||Math.abs(at[1]-seat.p[1])>.29||dist(at,plan.arrival)>=.68)return false
    const f=forward(seat.yaw)
    return this.near(at,plan.arrival)&&(dot(delta(plan.arrival,seat.p),f)<0?
      !this.world.physics.traceWalk(at,plan.arrival,['player']):dot(delta(at,seat.p),f)>=.27)
  }
  private atVehicle(at:Vec,plan:SpacePlan){
    const q=plan.arrival,id=plan.boarding?.id
    if(!q||!id||dist(at,q)>.72)return false
    const w=this.world,machine=w.position(id)
    const cabin=w.defs.get(id)?.ride?.cabin
    return dist(machine,plan.requested)<.25&&(cabin||plane(at,machine)<1.48)&&this.near(at,q,id)&&
      !w.physics.cast(vadd(at,[0,1.12,0]),machine,.035,['player',id])
  }
  private near(at:Vec,goal:Vec,id?:string){
    if(dist(at,goal)>=1.6||Math.abs(at[1]-goal[1])>.86)return false
    const w=this.world
    if(w.physics.dryEdge(at)||w.physics.dryEdge(goal))return false
    if(w.doors.some(d=>w.state.gates[d.id].mode==='closed'&&gateIntersection(at,goal,d)!==undefined))return false
    const ignore=this.ignore(this.navigation.mode,id)
    for(const y of [.5,1.35]){
      if(w.physics.cast(vadd(at,[0,y,0]),vadd(goal,[0,y,0]),.13,ignore))return false
    }
    return true
  }
  /** Distance along the 3D polyline, not through walls or across floors.
   * A null distance asks the caller to replan from the current position. */
  progress(plan:SpacePlan,at=this.world.actor.p):SpaceProgress{
    const miss={arrived:false,offRoute:true,distance:null,parking:null}
    if(!plan.arrival||!plan.reachable||!valid(at))return miss
    const id='id' in plan.target?plan.target.id:undefined
    const target=id?this.world.defs.get(id):undefined
    if(plan.transfer&&dist(at,plan.arrival)<(plan.transfer.radius??2.35))return {arrived:false,offRoute:false,distance:0,parking:null}
    const arrived=plan.transfer?false:target&&zoneDestination(target)?playerInZone(at,target):plan.boarding?this.atVehicle(at,plan):plan.interaction?this.interactionReached(at,plan):plan.mode==='travel'?dist(plan.arrival,at)<.28:
      this.near(at,plan.arrival,id)
    if(arrived)return {arrived:true,offRoute:false,distance:0,parking:null}
    if(plan.mode==='travel')return {arrived:false,offRoute:false,distance:0,parking:null}
    let gap=Infinity,run=0,along=0,park:number|null=null
    for(let i=1;i<plan.points.length;i++){
      const a=plan.points[i-1],b=plan.points[i],v=delta(b,a),len=dist(a,b)
      const t=clamp(dot(delta(at,a),v)/(dot(v,v)||1)),p=vadd(a,v,t),d=dist(p,at)
      if(d<gap&&Math.abs(p[1]-at[1])<.86){gap=d;along=run+len*t}
      const q=plan.parking
      if(q&&park===null&&Math.abs(dist(q,a)+dist(q,b)-len)<.02)park=run+dist(a,q)
      run+=len
    }
    if(gap>2.1)return miss
    return {arrived:false,offRoute:false,distance:Math.max(0,run-along+gap),
      parking:park===null?null:Math.max(0,park-along+gap)}
  }
  private nearestHint?:{x:number;z:number;radius:number;gap:number}
  /** Fixed-step arrival test independent of any preview or UI cache. Far
   * markers only require a distance check. Resolve a nearby approach against
   * current occupancy, including a recently parked vehicle or a closing gate. */
  arrived(id:string,at=this.world.actor.p){
    const w=this.world,e=w.defs.get(id),slot=e?null:w.seats.resolve(id)
    const goal=e?w.position(id):slot?.p??(id===pin?w.state.pin:null)
    if(!goal||!valid(at))return false
    if(e&&zoneDestination(e))return playerInZone(at,e)
    if(slot||e?.seat){
      if(w.actor.seated?.host===id||w.actor.seated?.slot===id)return true
      const range=e?.body?.shape==='box'?Math.hypot(e.body.size[0],e.body.size[2])*.5:0
      if(plane(at,goal)>range+2.1)return false
      // Keep the inexpensive rejection for an ordinary row. A desk can
      // instead be reached from the adjacent aisle.
      const slots=slot?[slot]:e!.seat!.slots.map(s=>w.seats.resolve(id+'.'+s.id))
      if(!slots.some(s=>s?.stable&&(plane(at,vadd(s.p,forward(s.yaw),seatReach(w.physics,s)))<.68||
        plane(at,s.p)<1.68&&deskRest(w.physics,s.host,s.p,s.yaw))))return false
      return this.interactionReached(at,this.route({id},this.navigation.mode,at))
    }
    if(id!==pin&&!e?.plot){
      if(e?.anchor)return this.near(at,goal,id)
      const reach=e?.resident?2.7:e?.ride?.cabin?Math.max(...e.ride.cabin.entry.map(q=>Math.hypot(q[0],q[2])))+.74:1.6
      if(plane(at,goal)>reach)return false
      const plan=this.route({id},this.navigation.mode,at)
      if(plan.boarding)return this.atVehicle(at,plan)
      return !plan.transfer&&!!plan.arrival&&this.near(at,plan.arrival,id)
    }
    const gap=plane(at,goal)
    if(e?.plot?.entries.length){
      if(!e.plot.entries.some(key=>plane(w.position(key),at)<4))return false
    }else if(gap>(e?.plot?112:50))return false
    const road=this.navigation.outdoor
    if(road&&gap>5&&!e?.plot?.entries.length){
      const radius=e?.plot?110:48
      const last=this.nearestHint
      if(!last||last.x!==goal[0]||last.z!==goal[2]||last.radius!==radius){
        const k=e?.plot?road.approach(goal,radius):road.nearest(goal,radius)
        this.nearestHint={x:goal[0],z:goal[2],radius,gap:k<0?Infinity:plane(road.point(k),goal)}
      }
      // Immutable geometry only. A distant approach need not run A* on
      // every movement tick. Leave room for nearby moveable objects.
      if(gap>this.nearestHint!.gap+5)return false
    }
    const plan=this.route({id},this.navigation.mode,at)
    return !plan.transfer&&!!plan.arrival&&this.near(at,plan.arrival,id)
  }
}
