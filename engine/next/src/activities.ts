// SPDX-License-Identifier: MIT
// The campus already has a two-hand solver, pickup arcs, rotating cargo,
// live viewfinders and water-relative locomotion. A single controller must
// own the hands, their rigid bodies and the capsule for the whole action.
import {actorHeight,crouchDepth} from '../../src/systems/stance'
import type {World} from '../../src/kernel/world'
import type {Vec,PalmSocket} from '../../src/content/schema'
import type {AvatarFrame} from '../../src/view/avatar'
import type {Game} from './sim'
import {delta} from './ground'
import {campusScale} from './locomotion'
import {exchangePitch} from '../../src/systems/walkFrame'
import type {Controls} from './controls'

export function activities(w:World,get:()=>Game,input:Controls){
 let active=false,useCampusLens=false,release=0,pushing=0,shoreUntil=0
 let primary:string|undefined,secondary:string|undefined,droppedAt=-Infinity
 const atDoor=(s:Game)=>!!(s.parked||s.canEnter(s.p)||s.canEnter(s.p,true))
 const free=(s:Game)=>!s.onBoard&&!s.shutting&&!s.p.seat&&!s.p.climb
 function hands(){return !!w.state.melee||specialFrame()}
 // Hand the motor to the campus for a dodge or strike without also
 // changing the camera. Only activities with their own shot need it.
 function specialFrame(){
   const a=w.actor,b=w.state
   return !!(b.ragdoll||a.stumble||a.held||a.loading||a.reach||a.device||a.dribble||a.racket||a.tether||a.flight||
    a.righting||a.riding||a.seated||a.transition||b.badminton||b.collection?.lifting||b.social?.intro?.handoff||
    b.training||b.football||b.footRun)
 }
 function inWater(){
   const a=w.actor,q=a.water
   if(q?.swimming||q&&q.depth>(active?.034:.094))return true
   // An excavated lake starts immediately beyond a dry, thin retaining
   // edge. Give the full capsule the first step down onto its bank.
   const [x,y,z]=a.p
   const column=w.physics.water.at(x,z)
   return !!column?.body.carve&&y-column.level<.68&&y>=column.level-.12
 }
 function beach(s:Game){
   const a=w.actor,{forward:y,right:x,vertical}=a.motion
   const speed=Math.hypot(x,y),water=a.water
   const deliberate=(vertical??0)>0
   if(!water||water.submerged||w.state.tick<shoreUntil||!deliberate&&speed<.38||vertical&&vertical<0){
     pushing=0;return false
   }
   const angle=a.yaw+Math.PI-(speed>.22?Math.atan2(x,y):0)
   // No automatic pull unless the capsule is actually held at the wall
   // for a few frames. Passing alongside it keeps the player in the water.
   const inward=(a.p[0]-lastX)*Math.sin(angle)+(a.p[2]-lastZ)*Math.cos(angle)
   pushing=inward<.0034?pushing+1:0
   if(deliberate?w.state.tick%3!==0:pushing<10||pushing%4!==2)return false
   if(!s.leaveWater(angle,water.level,deliberate))return false
   shoreUntil=w.state.tick+48;pushing=0
   return true
 }
 let lastX=NaN,lastZ=NaN
 function reset(){release=pushing=shoreUntil=0;active=useCampusLens=false;lastX=lastZ=NaN;primary=secondary=undefined;droppedAt=-Infinity}
 function begin(shared=false){
   const s=get(),p=s.p,a=w.actor
   if(!free(s)){reset();return false}
   const occupied=shared||hands()
   if(a.held){primary=a.held;secondary=a.device?.offhand?.id}
   if(occupied){
     // Keep a prop’s release framing until the motor takes over. Do not
     // use the last item id: it outlives its camera for pickup priority.
     useCampusLens=specialFrame()
     release=24
   }
   else if(release>0){
     // An item just put down often remains the closest reachable prop.
     // Don't let its pickup prompt steal a door or a passenger seat.
     if(release===24&&primary)droppedAt=w.state.tick
     release=p.grounded&&atDoor(s)?0:release-1
   }
   const exiting=active&&!occupied&&beach(s)
   lastX=a.p[0];lastZ=a.p[2]
   const keep=!exiting&&(occupied||inWater()||release>0)
   if(keep&&!active){
     // Transfer at the current feet and momentum. Never respawn on the
     // nearest dry floor, even if falling or moving over a pool edge.
     input.clear()
     p.stride.reset()
     p.prepare=p.request=p.wave=p.kick=p.landing=p.departure=p.falling=p.vault=p.pressing=0
     p.pull=p.drop=p.runout=p.canCatch=false
     p.descent=undefined
     w.physics.resizeActor(a.p,actorHeight(a))
   }else if(!keep&&active){
     p.stride.reset()
     p.stride.mode=p.grounded?'idle':'air'
     p.stride.phase=((a.stride??.217)-p.stride.contactShift+1)%1
     a.motion={forward:0,right:0,brake:false,sprint:false}
     input.clear()
   }
   return active=keep
 }
 function follow(){
   const a=w.actor,p=get().p
   p.x=a.p[0];p.y=a.p[1];p.z=a.p[2]
   p.vx=a.v[0];p.vy=a.v[1];p.vz=a.v[2];p.speed=Math.hypot(p.vx,p.vz)
   p.grounded=a.grounded
   p.yaw=delta((a.facing?.yaw??a.yaw)+Math.PI);p.turn=a.facing?.rate??0
   p.low=!!a.stance?.low;p.crouchPhase=a.stance?.phase??0;p.crouch=crouchDepth(a)
   p.helmet=a.helmet
   p.air=+!a.grounded
   p.stride.phase=((a.stride??.217)-p.stride.contactShift+1)%1
   if(a.grounded&&!a.water?.swimming)p.last=p.point()
   input.yaw=delta(a.yaw+Math.PI);input.pitch=exchangePitch(a.pitch,input.first)
 }
 // Focus is intentionally sampled with the existing prompt cadence and
 // on an actual key edge, never by scanning the whole fleet at 90 Hz.
 function prompt(pickup=false){
   const s=get()
   if(!free(s))return false
   // Keep both touch triggers available before the first shot. The
   // movement rig still owns walking until a real cable is in flight.
   if(active||hands()||w.binRide?.seat||w.tetherReady&&!atDoor(s))return true
   if(s.p.prepare||!s.p.grounded)return false
   // The native prompt owns E, gamepad Y and the touch action on either
   // landing. Leave locomotion and the look camera with the current motor.
   if(w.floorTransfer||w.parcelPrompt()||w.basketFocus()||w.courtPartner||w.football.context()?.available||
      w.state.social?.intro||w.state.social?.reply||w.society.errands.target())return true
   const focus=w.focus()
   // A parked train must return to the same solver for righting or
   // reversing. The optional action never takes over ordinary parking.
   if(w.convoy&&(w.binRide?.target()||w.convoy.fallenInReach(w.state,w.physics)||
       focus?.ride&&(focus.id==='clean.mint'||focus.id===w.state.collection?.owner)))return true
   // The parking controller deliberately excludes fallen vehicles. Give
   // use/cancel and the existing touch action to the campus lift first.
   if(focus?.ride){
     const v=w.state.vehicles[focus.id]
     if(v?.fall||v?.service||v?.curb?.relief)return true
   }
   if(!atDoor(s)){
     const seat=w.seatChoice()?.seat
     if(seat&&(!w.state.vehicles[seat.host]||w.state.vehicles[seat.host].service)&&w.chooseSeat(focus,seat))return true
     if(!focus&&w.panelFocus())return true
   }
   // A basket that is already carrying something keeps the original
   // load-aware fork and steering, including a later re-boarding.
   if(focus?.ride?.basket&&w.basketContents(focus.id).length)return true
   if(!focus?.grip)return false
   if(!pickup&&w.actor.pitch>-.36&&w.state.tick-droppedAt<180&&
      (focus.id===primary||focus.id===secondary)&&atDoor(s))return false
   return true
 }
 return {begin,follow,reset,prompt,get followLens(){return inWater()||!useCampusLens&&!specialFrame()},get active(){return active}}
}

// Local coordinates are in unscaled bone space. Plain vectors are
// copied: a borrowed point must never resize a shared grip definition.
const length=(n:number)=>n/campusScale
const point=(v:Vec):Vec=>[length(v[0]),length(v[1]),length(v[2])]
const socket=(s:PalmSocket):PalmSocket=>({...s,p:point(s.p),
 radius:s.radius&&length(s.radius),button:s.button&&point(s.button)})
export function fitActivity(f:AvatarFrame){
 const t=f.tool,b=f.badminton?.tool,h=f.held
 if(f.carry)f.carry=point(f.carry)
 if(h)f.held={...h,ledge:h.ledge!==undefined?length(h.ledge):undefined,halfWidth:length(h.halfWidth),halfHeight:h.halfHeight&&length(h.halfHeight),halfDepth:h.halfDepth&&length(h.halfDepth)}
 if(t)f.tool={...t,p:point(t.p),right:socket(t.right),left:t.left&&socket(t.left),
   offhand:t.offhand&&{...t.offhand,p:point(t.offhand.p),socket:socket(t.offhand.socket)},
   handoff:t.handoff&&{...t.handoff,half:point(t.handoff.half)},
   reload:t.reload&&{...t.reload,feed:point(t.reload.feed)}}
 // The shutter bulge and the foregrip are outside the nominal tool
 // centreline. Calibrate the copied sockets, preserving shared inventory
 // data and the offhand used by a second device.
 if(f.tool&&h?.id==='kit.camera')f.tool.right.p[0]+=length(.014)
 if(f.tool?.left&&h?.id==='kit.wave'){
   f.tool.left.p[0]-=length(.013)
   f.tool.left.p[1]-=length(.024)
 }
 if(f.badminton&&b)f.badminton={...f.badminton,tool:{...b,p:point(b.p),height:length(b.height)}}
 if(f.water)f.water={...f.water,depth:length(f.water.depth)}
 if(f.water?.swimming||h||f.acquisition||f.line){
   f.handset=0;f.handsetTap=undefined
   if(f.action==='phone')f.action=h?'carry':'free'
 }
 return f
}
