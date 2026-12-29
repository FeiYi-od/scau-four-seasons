// SPDX-License-Identifier: MIT
import {Vector3,type PerspectiveCamera} from 'three'
import R from '@dimforge/rapier3d-compat'
import type {Controls} from './controls'
import {walkFrame} from '../../src/systems/walkFrame'
import type {Game} from './sim'
import {overTime,routeAhead} from './traversal'
import type {Mount} from './fleet/schema'
import {clamp,delta,rot} from './ground'

const mix=(a:number,b:number,t:number)=>a+(b-a)*t
const ease=(x:number,l=0,h=1)=>{const t=clamp((x-l)/(h-l));return t*t*(3-2*t)}
const rate=(dt:number,hz:number)=>-Math.expm1(-Math.max(0,dt)*hz)
const still=rot(0)
const original={pitch:.266,fov:82},low={pitch:.155,fov:82},mid={pitch:.29,fov:87},high={pitch:.43,fov:98}
// Use the actual angle down to the grip, including short handlebars. Seat
// labels and wheel counts don't tell us which controls fall below the frame.
function dash(m?:Mount){
  if(!m)return original
  if(!m.seats.length)return low
  const h=m.steering.grips[0],e=m.seats[0].eye
  const slope=Math.atan2(e[1]-h[1],h[2]-e[2])
  return slope>1.04?high:slope>.84?mid:low
}
// Recentring is separate from body motion. Dragging always wins. Walking
// directions remain relative to the user's view, not to the actor's pelvis.
export function followInput(input:Controls,s:Game,dt:number){
  if(!s.onBoard||s.time-input.lastLook<.97)return
  const c=s.car
  if(input.first){
    // Keep a passenger's chosen angle relative to the cabin as it turns.
    // Do not aim the passenger towards the dashboard or change their pitch.
    if(s.ride&&!s.trip)input.yaw+=c.omega*Math.min(dt,.06)
    if(s.rear)return
    const seated=ease(s.trip?.progress??1,.34,.94)
    const step=Math.min(.06,Math.max(0,dt))*seated*ease(s.time-input.lastLook,.97,1.42)
    const correction=delta(c.yaw+s.riderYaw-input.yaw)*rate(step,8)
    input.yaw+=clamp(correction,-3*step,3*step)
    input.pitch+=rate(step,6)*(dash(s.mount).pitch-input.pitch)
    return
  }
  // Boarding shifts the pivot and boom only. A parked driver, every
  // passenger and both directions of a cancelled trip retain the orbit.
  if(!s.ride||s.trip||s.rear)return
  const moving=ease(Math.abs(c.speed),.36,2.35)
  if(!moving)return
  const turn=Math.min(1,Math.abs(c.omega))
  const strength=moving*ease(s.time-input.lastLook,.97,1.42)
  const step=Math.min(.1,Math.max(0,dt))*strength
  // Limit the initial sweep even when looking back along the entire car.
  // Once aligned, share its angular motion to avoid lag on tight corners.
  const error=delta(c.yaw-input.yaw)
  const carried=c.omega*step*(1-ease(Math.abs(error),.08,.74))
  const correction=delta(error-carried)*rate(step,2.55+1.85*turn)
  const limit=step*(1.72+1.28*turn)
  input.yaw+=clamp(carried+correction,-limit,limit)
  input.pitch+=rate(step,2.35)*(.229-input.pitch)
}

// Closed form critically damped scalar. No overshoot at 30 Hz, no extra
// integration ticks on a slow frame. Manual orbit does not go through it.
class Spring{
  value=0
  private speed=0
  set(x:number){this.value=x;this.speed=0;return x}
  to(x:number,dt:number,k:number){
    const d=this.value-x,b=this.speed+k*d,e=Math.exp(-dt*k)
    this.speed=(this.speed-k*b*dt)*e
    return this.value=x+(d+b*dt)*e
  }
}
type WaterView={depth:number,level:number,swimming?:boolean}
export function createLens(camera:PerspectiveCamera,input:Controls,treeScreen=false){
  const float=new Spring(),submerge=new Spring()
  const shoulder=new Spring(),height=new Spring(),zoom=new Spring(),boom=new Spring()
  const trackX=new Spring(),trackZ=new Spring(),overlook=new Spring(),lift=new Spring()
  let crossing:{x:number,z:number,y:number,angle:number,floor:number,grade?:number}|undefined
  const lead=new Spring(),horizon=new Spring(),bank=new Spring(),glance=new Spring(),guard=new Spring(),tuckView=new Spring()
  const point=new Vector3(),arm=new Vector3(),pivot=new Vector3(),wish=new Vector3()
  const sphere=new R.Ball(.137),small=new R.Ball(.057)
  const future=new Vector3(),raised=new Vector3(),clearance=new Vector3()
  const cushion=new R.Ball(.278)
  const sight=Array.from({length:4},()=>new Vector3())
  const dodge=new Spring(),axis=new Vector3(0,1,0)
  const saddles=new WeakMap<Mount,R.RoundCuboid>()
  const parked=new Vector3(),zero=new Vector3(),escape=new Vector3()
  // Only a host with a foliage pass may look through a streamed trunk.
  // Repeat that sweep against the rest of the scene: a wall or a parked
  // car behind the tree still has to stop the camera.
  let screenTrees=false
  const limitOf=(s:Game,from:Vector3,v:Vector3,parking:boolean,probe=sphere)=>{
    let hit=s.g.world.castShape(from,still,v,probe,.018,1,false)
    if(screenTrees&&hit&&s.g.names.get(hit.collider.handle)?.startsWith('surface.trunk.'))
      hit=s.g.world.castShape(from,still,v,probe,.018,1,false,undefined,undefined,undefined,undefined,
        (c)=>!s.g.names.get(c.handle)?.startsWith('surface.trunk.'))
    let t=hit?clamp(hit.time_of_impact):1
    // The driven vehicle is swept manually by the motor, so it is absent
    // from world.castShape. While on foot it is still a camera obstacle.
    const c=s.car
    if(parking&&!s.deck.present&&Math.abs(c.x-from.x)+Math.abs(c.z-from.z)<v.length()*1.42+c.dims.length+1){
      // The road collision proxy includes a 1.68 m rider. After stepping
      // off, only the parked frame and saddle can hide the player. Sweeping
      // the empty space above them would put the lens inside the shoulder.
      const m=c.mount
      let shape=c.shape,centre=c.centre
      if(m&&(m.kind==='bike'||m.kind==='board')){
        centre=m.kind==='board'?.126:Math.max(.265,(m.seats[0].hip[1]-.095)*.5)
        if(!saddles.has(m))saddles.set(m,new R.RoundCuboid(Math.max(.04,m.width*.31-.065),centre-.065,m.length*.5-.065,.065))
        shape=saddles.get(m)!
      }
      parked.set(c.x,c.y+centre,c.z)
      const h=probe.castShape(from,still,v,shape,parked,rot(c.yaw),zero,.018,t,false)
      if(h)t=clamp(h.time_of_impact,0,t)
    }
    return t
  }
  // A translational preview cannot see around a stationary player. Sample
  // the upcoming arc during a drag, using the wider probe between samples.
  // Only the spring target changes. The current sweep always has final say.
  let lastYaw=0,spin=0
  const orbitLimit=(s:Game,arm:Vector3,norm:number)=>{
    let limit=norm
    const speed=Math.abs(spin)
    const step=Math.min(.068,.095/speed)
    for(let i=1;i<=5;i++){
      const time=i*step
      wish.copy(arm).applyAxisAngle(axis,spin*time)
      const room=norm*limitOf(s,pivot,wish,true,cushion)
      limit=Math.min(limit,room+time*4.9)
    }
    return limit
  }
  let trim=0
  let neck:number|undefined
  let previous:Game|undefined,wasFirst=false,closet=false,lastAspect=0,free=0
  let lastX=0,lastY=0,lastZ=0,looked=-10,detour=false
  return (s:Game,seconds:number,water?:WaterView,owner:Game=s,defending=0)=>{
    const dt=clamp(seconds,0,2),p=s.p,c=s.car,m=s.mount,d=c.dims
    const close=input.closet&&!s.onBoard,first=input.first&&!close
    screenTrees=treeScreen&&!first&&!close&&!s.onBoard
    const progress=s.trip?.progress??Number(s.ride)
    const attach=ease(progress,.42,.96)
    const bike=m?.kind==='bike'||m?.kind==='board'
    // Express both views through the campus zoom control. Zooming in
    // changes the target as well as the boom, but never the aim angle.
    const overShoulder=1-ease(input.distance,1.7,3.1)
    // Presentation switches between the 60 Hz character sample and
    // the 90 Hz world sample. Both belong to the same camera track.
    const reset=owner!==previous||close!==closet||Math.hypot(p.x-lastX,p.y-lastY,p.z-lastZ)>4
    const switched=first!==wasFirst&&!reset
    const recent=s.time-input.lastLook<.97
    if(reset||switched||!first||!s.onBoard)neck=undefined
    if(reset||switched){dodge.set(0);detour=false}
    const manual=s.time-input.lastLook<.24
    if(reset||switched||first||close||!manual||s.onBoard)spin=0
    else if(dt>0){
      const speed=clamp(delta(input.yaw-lastYaw)/dt,-6,6)
      spin=mix(spin,speed,rate(dt,48))
    }
    const dragged=input.lastLook!==looked&&s.time-looked>.24&&recent
    looked=input.lastLook
    if(!first&&!close&&Math.abs(dodge.value)>.001&&
       (s.onBoard||dragged||!manual&&detour&&p.grounded&&!p.climb&&p.speed<.04&&Math.hypot(p.intent.vx,p.intent.vz)<.04)){
      // A post can separate two clear views. Hand the bearing the player
      // actually sees to the next gesture or stride; never yaw a held run.
      input.yaw+=dodge.value
      dodge.set(0)
      detour=false
    }
    lastYaw=input.yaw
    // A swimmer faces the same pointer and shoulder boom on the bank, on
    // the surface and during a pull-up. Keep its pivot above the coping
    // until the hips have followed the hands over it.
    const reach=water?ease(water.depth,.49,1.17):0
    const submerged=water?.swimming?ease(water.depth,1.41,1.68):0
    const wet=reset?float.set(reach):float.to(reach,dt,19)
    const dive=reset?submerge.set(submerged):submerge.to(submerged,dt,17)
    const wide=ease(camera.aspect,.67,1.46)
    // Looking back is a view offset only. Releasing the stick restores
    // the original heading without turning the body or changing aim.
    const rear=input.behind&&!close&&!s.trip&&!p.climb
    let yaw=rear?(s.ride?c.yaw:p.yaw)+Math.PI:input.yaw,pitch=input.pitch
    // A change of eye is an intentional cut. Animating the boom out of
    // the skull or carrying a dashboard tilt into walking obscures input.
    const portrait=camera.aspect<walkFrame.portrait
    const lock=reset||switched||first||close?guard.set(0):guard.to(defending,dt,18)
    const walkFov=portrait?walkFrame.tallFov:walkFrame.wideFov
    const fov=close?50:first?mix(70,s.rear?82:dash(m).fov,attach):
      mix(walkFov-.75*lock,(bike?59:65)+(portrait?10:0),attach)
    // The three cargo trikes have unusually wide bars. On phones the
    // horizontal field would crop both hands. Keep vertical FOV bounded.
    const narrow=first&&!s.rear&&m?.kind==='trike'?1-ease(camera.aspect,.47,.65):0
    const controls=narrow>0?dash(m):undefined
    const goal=mix(Math.min(100,fov+(first&&portrait?10:0)),controls===mid?108:112,narrow*attach)
    pitch+=(controls===high?.118:controls===low?-.015:.018)*narrow*attach
    const angle=reset||switched?zoom.set(goal):zoom.to(goal,dt,23)
    if(Math.abs(camera.fov-angle)>.008||lastAspect!==camera.aspect){
      camera.fov=angle;camera.updateProjectionMatrix();lastAspect=camera.aspect
    }
    let near=.045
    const ledge=p.climb?.kind==='ledge',moving=ease(p.speed,.09,5.6)
    const route=p.climb
    if(reset||switched||s.onBoard||close){crossing=undefined;overlook.set(0);lift.set(0);dodge.set(0)}
    if(route&&(route.landing||route.kind==='vault'&&route.edge.y-route.to.y>.82)&&route.phase==='approach'&&!crossing){
      // Remember the actual far edge, not the direction of the orbit.
      const back=route.cap??0
      crossing={x:route.edge.x+Math.sin(route.angle)*Math.max(0,back),
        z:route.edge.z+Math.cos(route.angle)*Math.max(0,back),
        y:route.edge.y,angle:route.angle,grade:route.handline?.grade,floor:(route.landing??route.to).y}
    }
    if(crossing&&(s.onBoard||close||route?.reversing||p.y>crossing.y+.98)){
      crossing=undefined
    }
    const passage=route?.over?overTime(p.vault):p.vault
    const vault=route&&!route.tuck&&(route.over||route.kind==='vault')&&route.edge.y-route.from.y>.57?
      ease(passage,route.airStart?0:.098,.308)*(1-ease(passage,route.landing?.6:.54,route.landing?.966:.899)):0
    // At the crest the soles are tucked up and the torso is horizontal.
    // The collision capsule has already risen, the eye has not.
    const tuck=route?.tuck?.198*ease(passage,0,route.tuck.entry)*(1-ease(passage,route.tuck.exit-.11,1)):vault*.604
    // Follow the lower torso over the lip. Ease the whole arm back to the
    // chosen distance once the obstacle no longer separates runner and eye.
    const retract=route||crossing?1:0
    const parkour=reset||switched?tuckView.set(retract):tuckView.to(retract,dt,retract?17:8)
    if(first){
      // Smooth the height of the eye above steps and curbs, without head
      // bob or a periodic roll. Preserve horizontal control one-to-one.
      // Looking straight ahead while hanging would point into a wall.
      // Use the lip the hands are actually holding, and give manual look
      // priority. Glance down to the ball when carrying it in both hands.
      const climb=p.climb
      const hands=ledge&&climb?ease(Math.cos(yaw-climb.angle),.32,.94)*(1-ease(p.vault,.36,.57)):0
      const head=p.y+1.444+.044*wet-.313*dive-tuck-.318*p.crouch-.052*p.prepare+.031*hands-.045*p.carry
      const grip=climb&&hands?clamp(Math.atan2(head-climb.edge.y,Math.hypot(p.x-climb.edge.x,p.z-climb.edge.z)),-.48,.05):0
      const look=recent||s.onBoard?0:hands*(grip-pitch)+p.carry*clamp(.464-pitch,0,.404)
      if(switched||reset)glance.set(0)
      // Pick up an automatic downward glance where the player grabbed it.
      // Letting the spring unwind while dragging would fight the gesture.
      if(recent&&glance.value){
        const locked=clamp(input.pitch+glance.value,-.6,1.14)
        pitch+=locked-input.pitch
        input.pitch=locked
        glance.set(0)
      }
      pitch+=glance.to(look,dt,12)
      let y=reset||switched?height.set(head):height.to(head,dt,p.grounded&&!p.climb?31:23)
      y=clamp(y,head-.142,head+.129)
      pivot.set(p.x,y,p.z)
      const reach=.125-.105*hands-.121*p.carry
      arm.set(Math.sin(yaw)*reach,0,Math.cos(yaw)*reach)
      const hit=s.g.world.castShape(pivot,still,arm,small,.006,1,false)
      point.copy(pivot).addScaledVector(arm,hit?clamp(hit.time_of_impact):1)
      let roll=0,nod=0
      if(s.onBoard){
        const [x,ey,z]=s.ridingSeat.eye
        const race=m?.kind==='race'
        // With a single camera the 26's safety post sat exactly over
        // the road centreline. Look past it from the driver's left eye.
        const eye=race?c.at(x+(m.id==='f76Arrow26'?.034:0),ey+.012,z+.105):
          c.at(x,ey+(controls===high?.076:.015)*narrow,z+(controls===high?.012:controls===low?.086:.025)*narrow)
        // Follow the person to the seat (also through a long bus aisle),
        // not the centre of the vehicle. Interrupted transfers reverse in place.
        const seated=ease(progress,m?.kind==='bus'?.81:.56,.965)
        point.lerp(wish.set(eye.x,eye.y,eye.z),seated)
        if(!seated)neck=undefined
        else if(!rear){
          // Keep the same shoulder across the ±π seam as the rider turns
          // into the seat. Limit the input throughout the transfer too,
          // so reversing a drag never has to unwind a hidden overshoot.
          const prior=neck??0
          const relative=prior+delta(yaw-p.yaw-prior)
          const range=mix(Math.PI,1.67,seated)
          neck=clamp(relative,-range,range)
          yaw=input.yaw+=neck-relative
        }
        roll=seated*clamp(c.roll*(bike?.29:.65),-.121,.121)
        nod=seated*clamp(c.pitch*Math.cos(s.riderYaw),-.32,.32)
      }
      if(reset||switched){bank.set(roll);horizon.set(nod)}
      camera.position.copy(point)
      camera.rotation.set(-pitch-horizon.to(nod,dt,21),yaw+Math.PI,bank.to(roll,dt,15),'YXZ')
    }else{
      if(close){yaw=p.yaw+Math.PI;pitch=.053}
      const sx=Math.sin(yaw),cz=Math.cos(yaw)
      const climb=Number(!!p.climb)
      const sideSpeed=clamp((p.vx*cz-p.vz*sx)/5.82,-1,1)
      const kick=p.kick?Math.sin(Math.PI*clamp(p.kick)):0
      const leaving=route?.landing?ease(passage,.565,.965):p.grounded?0:p.falling
      const walkY=walkFrame.height-walkFrame.crouch*p.crouch-.18*leaving+.022*moving-.06*p.sit-.04*kick
      const tuckY=1-.235*leaving-.249*p.crouch+.053*moving+.084*p.sit+.09*climb-.068*kick
      const footY=mix(walkY,tuckY,parkour)-tuck
      const vehicleY=bike?1.296+.096*overShoulder:1.085+.46*Math.max(0,d.height-1.72)
      const coping=route?.shore?clamp(route.edge.y+.246-p.y-footY,0,.54):0
      const surface=water?clamp(water.level+.295-p.y,1.31,1.615):1.554
      const pool=mix(surface,1.106,dive)
      // The pivot is the same shoulder as a held item, even at full
      // zoom. Tuck the focus down with the hips under a low overhang.
      const footPivot=Math.max(footY+coping,mix(footY,pool,wet))
      const aimY=close?p.y+1.38:mix(p.y+footPivot,c.y+vehicleY,attach)
      const aimX=mix(p.x,c.x,attach),aimZ=mix(p.z,c.z,attach)
      const speed=Math.abs(c.speed),motion=ease(speed,1.1,15)
      const orient=Math.sin(yaw-c.yaw)**2
      const long=ease(d.length,5.5,8.1)
      // Less distance for a broadside look at a long vehicle: the camera
      // can otherwise end up on a low roof across the narrow campus street.
      const tail=Math.max(3.38,d.length*1.15+.13,1.72*d.height)
      // A scooter needs a clear view of the road past the helmet. Let
      // the rider pull back, or close in without crossing the rear rack.
      const extra=input.distance-3.1
      const chase=bike?clamp(4.19+extra*(extra<0?1.45:.89),Math.max(2.06,d.length*.84),7.75)+.29*motion:
        tail*(1-.268*orient*long*wide)+.46*motion
      const focal=input.distance*(portrait?walkFrame.portraitReach:1)
      const walkArm=clamp(focal-.14*overShoulder+.12*moving*(1-overShoulder)+.16*climb+.09*kick-.18*lock*(1-overShoulder),1.26,9.6)
      const tuckArm=clamp(Math.min(focal,3.1)-.14+.21*moving*(1-overShoulder)+.22*climb+.125*kick,1.26,9.6)
      const onFoot=mix(walkArm,tuckArm,parkour)
      const distance=close?1.14:mix(onFoot*(1-.34*dive),chase,attach)
      // Let the near plane and the swimmer cross the surface together.
      // Manual pitch can always look up from beneath the water.
      pitch+=.052*wet*(1-dive)-.165*dive
      const stroll=mix(-walkFrame.shoulder+wide*(.094*sideSpeed-.04*lock),wide*(-.157+.153*sideSpeed-.074*climb),parkour)
      const shoulderSide=mix(stroll,-Math.min(walkFrame.shoulder,.265*camera.aspect),overShoulder*(1-wet))
      const steering=wide*(recent?0:clamp(c.omega*c.speed*.021,-.28,.28))
      const offset=close?(camera.aspect>1.2?.2:0):mix(shoulderSide,
        steering-(bike?Math.min(.212,.21*camera.aspect)*overShoulder:0),attach)
      const ahead=close?0:mix(.078*moving+.127*kick,clamp(c.speed*.027,-.24,.58),attach)
      if(reset||switched){
        height.set(aimY);lead.set(ahead);shoulder.set(offset)
        trackX.set(aimX);trackZ.set(aimZ)
        free=boom.set(distance)
      }
      // Arms and feet stay in view on a ledge. Smooth root motion here,
      // before the collision query, never after a wall has been hit.
      const y=clamp(height.to(aimY,dt,ledge?15:20),aimY-.34,aimY+.28)
      const radius=boom.to(distance,dt,switched?17:15)
      const side=shoulder.to(offset,dt,16),forward=lead.to(ahead,dt,17)
      pivot.set(aimX,y,aimZ)
      let down=0
      if(crossing){
        const d=crossing,dx=Math.sin(d.angle),dz=Math.cos(d.angle)
        const beyond=(p.x-d.x)*dx+(p.z-d.z)*dz
        if(beyond>radius+2.12||beyond< -2.7||!route&&beyond<-.15||p.grounded&&!route&&p.y>=d.y-.12)crossing=undefined
        else{
          const back=Math.max(.0,dx*sx+dz*cz)
          const short=route&&!route.landing
          const progress=route?short?ease(passage,.243,.82):ease(passage,.6,1):1
          if(p.grounded&&!route)d.floor=p.y
          const drop=Math.max(0,d.y+.507-(d.floor+.959))
          const minimum=short?.38:route||!p.grounded?1.32:0
          const final=Math.atan2(drop*Math.sqrt(back),Math.max(.308,beyond,minimum))
          // Anticipate the occluding surface before the boom intersects it.
          // Preserve horizontal aim. Ease back once the runner is clear.
          const depth=d.y-p.y
          const factor=short?1:ease(depth,.219,Math.max(.65,Math.min(2.2,drop*.93)))
          const goal=Math.min(.265,final*.29)*(1-factor)+final*factor
          // A mouse drag changes the orbit continuously. Don't discard the
          // supporting angle while the rail is still between lens and actor.
          const clear=radius*back+.31
          const fade=1-ease(beyond,clear,clear+1.72)
          down=(Math.max(pitch,Math.min(1.31,goal))-pitch)*progress*fade
          if(d.grade){
            // The arm can strike the uphill part of a sloped rail while
            // the centre of the character already clears the lower part.
            const uphill=Math.max(0,Math.sin(d.angle-yaw)*d.grade)
            const incline=Math.atan(.61+uphill)
            const before=route?route.over?ease(p.vault,.371,.609):ease(passage,.055,.321):1
            const away=1-ease(beyond,Math.max(.72,clear+.24),Math.max(.72,clear+.24)+1.63)
            down=Math.max(down,(incline-pitch)*before*away)
          }
        }
      }
      pitch+=overlook.to(down,dt,34)
      const armPitch=pitch+walkFrame.rise*(close?0:1-attach)*(1-parkour)
      const length=radius*Math.cos(armPitch)
      // Only the camera end of the arm lags the runner. The sweep must
      // start from today's clear body position, even after a sharp turn.
      const lagX=clamp(trackX.to(aimX,dt,34)-aimX,-.174,.174)*(1-attach)
      const lagZ=clamp(trackZ.to(aimZ,dt,34)-aimZ,-.174,.174)*(1-attach)
      arm.set(cz*side+sx*(forward-length)+lagX,radius*Math.sin(armPitch),-sx*side+cz*(forward-length)+lagZ)
      const norm=arm.length()
      const parking=!s.onBoard&&!close
      // A low barrier through the side of the boom is common when
      // running beside a fence. Look over it without snapping into the
      // character. Cast vertically first so ceilings still win.
      let limit=norm*limitOf(s,pivot,arm,parking)
      const lateral=ease(Math.abs(Math.sin(yaw-p.yaw)),.815,.95)
      const room=mix(Math.min(2.3,norm*.77),Math.min(2.82,norm*.913),lateral)
      const orbitBefore=reset?0:dodge.value
      let need=0
      let preview=norm
      const lookOver=(at:Vector3,gap:number)=>{
        if(gap>=room)return
        if(need){
          raised.copy(at);raised.y+=need
          if(norm*limitOf(s,raised,arm,false)>=room)return
        }
        clearance.set(0,1.20,0)
        const up=1.20*limitOf(s,at,clearance,false)
        for(const dy of [.235,.48,.78,1.18]){
          if(dy<=need||dy>up)continue
          raised.copy(at);raised.y+=dy
          // A hairline view above a wall can close as shoulder lag settles.
          // Leave clearance for that motion before committing to a lift.
          if(norm*limitOf(s,raised,arm,false)>=room&&
             (dy<.7||norm*limitOf(s,raised,arm,false,cushion)>=room)){
            need=dy
            return
          }
        }
      }
      if(parking&&pitch<.87){
        lookOver(pivot,limit)
        if(!route&&p.speed>.3){
          // Stop prediction at the first wall, e.g. approach a fence
          // without projecting the pivot through it before the catch.
          clearance.set(p.vx*(16/60),0,p.vz*(16/60))
          const until=16*limitOf(s,pivot,clearance,false)
          for(let n=4;n<=until;n+=4){
            future.set(p.x+p.vx*n/60,y,p.z+p.vz*n/60)
            const gap=norm*limitOf(s,future,arm,false)
            if(gap>=room)continue
            lookOver(future,gap)
            future.y+=need
            const open=need?norm*limitOf(s,future,arm,false):gap
            preview=Math.min(preview,open+.0014*n*n)
          }
        }
      }
      if(Math.abs(orbitBefore)>.05&&parking){
        wish.copy(arm).applyAxisAngle(axis,orbitBefore)
        if(norm*limitOf(s,pivot,wish,parking)>=room)need=0
      }
      // When there is already a body-length of room the height spring
      // can follow the climb. Reserve the rapid rise for tight spaces.
      const response=need<=lift.value?11:route&&limit>1.67?15:29
      let up=reset?lift.set(need):lift.to(need,dt,response)
      if(up>.002){
        clearance.set(0,up,0)
        up*=limitOf(s,pivot,clearance,parking)
        pivot.y+=up
        limit=norm*limitOf(s,pivot,arm,parking)
      }
      // Predict where the boom will meet posts, even if there is still
      // a full view now. Stay on the same side until the straight line
      // opens again. Switching to a shorter angle through the trunk would
      // force a one-frame zoom all the way into the character.
      let tangent=0,probes=0
      const old=orbitBefore
      detour=false
      if(parking&&!manual&&pitch<.87&&(Math.min(preview,limit)<Math.min(room,1.46+lateral*1.36)||Math.abs(old)>.003)){
        if(route&&route.phase!=='hang'&&route.phase!=='release'){
          for(let n=5;n<=20;n+=5){
            const {p:q,u}=routeAhead(route,n)
            if(crossing&&(route.over?overTime(u):u)>.7)break
            sight[probes++].set(q.x,pivot.y+q.y-p.y,q.z)
          }
        }else if(!route&&p.speed>.3){
          clearance.set(p.vx*.35,0,p.vz*.35)
          const until=.35*limitOf(s,pivot,clearance,false)
          for(let n=5;n<=20;n+=5){
            const t=Math.min(n/60,until)
            sight[probes++].set(p.x+p.vx*t,pivot.y,p.z+p.vz*t)
            if(t===until)break
          }
        }
        const safe=(angle:number)=>{
          wish.copy(arm).applyAxisAngle(axis,angle)
          let room=norm*limitOf(s,pivot,wish,parking,cushion)
          for(let i=0;i<probes&&room>.56;i++)room=Math.min(room,norm*limitOf(s,sight[i],wish,false,cushion))
          return room
        }
        const sign=old<0?-1:1
        let barrier=0
        // Two clear bearings do not imply that the arc between them
        // is clear. Keep the current side until the pole is behind us.
        if(Math.abs(old)>.071){
          for(let a=Math.abs(old)-.064;a>0;a-=.109){
            wish.copy(arm).applyAxisAngle(axis,sign*a)
            if(norm*limitOf(s,pivot,wish,parking,cushion)<room){barrier=a+.064;break}
          }
        }
        detour=barrier>0
        const near=safe(0)
        tangent=barrier?old:0
        let best=barrier?safe(old)-.137*Math.abs(old):near-.48*Math.abs(old)
        if(near<room||limit<room||barrier){
          const locked=barrier>0||Math.abs(old)>.072&&limit<room
          outer:for(const angle of [.157,.312,.492,.68,.90,1.14,1.39,1.67,1.935]){
            for(const side of locked?[sign]:[sign,-sign]){
              if(angle<barrier-.004)continue
              const target=side*angle
              const gap=safe(target),cost=angle*.137+Math.abs(target-old)*.306
              const value=gap-cost
              if(value>best){tangent=target;best=value}
              if(gap>=norm-.035&&tangent===target)break outer
            }
          }
        }
      }
      let orbit=reset?dodge.set(tangent):clamp(dodge.to(tangent,dt,tangent?20:9),old-4.4*dt,old+4.4*dt)
      if(parking&&(Math.abs(orbit)>.002||!manual&&!reset&&!switched&&limit<free-dt*6)){
        // A grazing post can close the last few centimetres as shoulder
        // lag settles. Slide the camera around that tangent within this
        // frame's angular budget before considering a hard retraction.
        wish.copy(arm).applyAxisAngle(axis,orbit)
        let gap=norm*limitOf(s,pivot,wish,parking)
        const target=Math.min(free-dt*6.3,norm-.011)
        if(gap<target){
          const sign=orbit<0?-1:1
          outer:for(const off of [.011,.023,.039,2.65*dt]){
            for(const d of [sign,-sign]){
              const trial=old+off*d
              if(Math.abs(trial-old)>4.6*dt)continue
              wish.copy(arm).applyAxisAngle(axis,trial)
              const safe=norm*limitOf(s,pivot,wish,parking)
              if(safe>gap){orbit=trial;gap=safe}
              if(gap>=target)break outer
            }
          }
        }
      }
      dodge.value=orbit
      if(Math.abs(orbit)>.001){
        yaw+=orbit
        arm.applyAxisAngle(axis,orbit)
        limit=norm*limitOf(s,pivot,arm,parking)
      }
      // A fence cap can close an otherwise clear boom between two frames.
      // Prefer a few centimetres of vertical travel over an abrupt pull-in.
      if(reset||switched||!parking||manual)trim=0
      const clear=Math.min(norm-.012,free-dt*7.6)
      if(parking&&!manual&&!reset&&!switched&&(trim||limit<clear)&&clear>1.01){
        const prior=trim
        trim=0
        const fit=(dy:number)=>{
          if(Math.abs(dy)>0.45)return false
          raised.copy(pivot);raised.y+=dy
          const space=norm*limitOf(s,raised,arm,parking)
          if(space<clear)return false
          clearance.set(0,dy,0)
          if(limitOf(s,pivot,clearance,parking)<1)return false
          trim=dy;limit=space;return true
        }
        const eased=Math.abs(prior)<.002?0:prior*Math.exp(-dt*5)
        if(!fit(eased)&&!(prior&&fit(prior))){
          for(const n of [.026,.055,.094,.15,.21])if(fit(prior+n))break
        }
        pivot.y+=trim
        up+=trim
      }
      // Retract at once, ease back out when a wall ends. A fixed-size
      // near-plane probe avoids popping around posts and tight doorways.
      let wanted=Math.abs(orbit)>.045||tangent?limit:Math.min(limit,preview)
      if(route&&route.phase!=='hang'&&route.phase!=='release'){
        // A thin post may block the boom for only a few frames at the
        // crest. Check future arm sweeps while we still have room to dolly.
        for(let n=3;n<=18;n+=3){
          const {p:q,u}=routeAhead(route,n)
          const time=route.over?overTime(u):u
          if(crossing&&time>.7&&!route.lateral)break
          const folded=route.tuck?.198*ease(time,0,route.tuck.entry)*(1-ease(time,route.tuck.exit-.11,1)):
            vault?ease(time,route.airStart?0:.098,.308)*(1-ease(time,route.landing?.6:.54,route.landing?.966:.899))*.604:0
          future.set(q.x,pivot.y+q.y-p.y+tuck-folded,q.z)
          const room=norm*limitOf(s,future,arm,parking)
          wanted=Math.min(wanted,room+.0011*n*n)
        }
      }
      if(p.descent?.treadAxis!==undefined){
        // A stair landing may be under a gallery. The boom descends
        // with the runner, so a horizontal projection misses its fascia.
        const floor=p.descent.floor
        for(let n=2;n<=14;n+=2){
          const t=n/60
          const dy=Math.max(floor-p.y,p.vy*t-7.65*t*t)
          future.set(p.x+p.vx*t,pivot.y+dy,p.z+p.vz*t)
          const gap=norm*limitOf(s,future,arm,parking)
          wanted=Math.min(wanted,gap+.0016*n*n)
          if(dy===floor-p.y)break
        }
      }
      const turning=parking&&!route&&Math.abs(spin)>.13
      if(turning)wanted=Math.min(wanted,orbitLimit(s,arm,norm))
      const retreat=turning?Math.min(32,12+Math.abs(spin)*8.2):8.4
      const stiffness=wanted<free?(turning?35:25):12
      free=reset||switched?limit:Math.min(limit,clamp(mix(free,wanted,rate(dt,stiffness)),free-dt*retreat,free+dt*8.3))
      camera.position.copy(pivot).addScaledVector(arm,Math.max(.018,free)/norm)
      if(!close&&free<1.92&&attach<.45){
        // A wall immediately behind the player used to put the lens inside
        // their back. Rise to shoulder height and move off the spine using a
        // second sweep. Keep the sight line stable as the arm opens again.
        const amount=(1-ease(free,.47,1.92))*(1-ease(attach,0,.45))
        const shift=(.286+.108*wide)*amount*(1-overShoulder*ease(free,.47,1.46))
        const raise=Math.max(.08,p.y+1.516-.32*p.crouch-camera.position.y)*amount
        escape.set(-cz*shift,raise,sx*shift)
        let t=limitOf(s,camera.position,escape,parking)
        if(t<.47&&free<.6){
          wish.set(-escape.x,escape.y,-escape.z)
          const available=limitOf(s,camera.position,wish,parking)
          if(available>t+.28){t=available;escape.copy(wish)}
        }
        camera.position.addScaledVector(escape,t)
        if(free<.68)near+=.28*(1-ease(free,.18,.68))
      }
      if(up>.002)pitch+=Math.atan2(Math.cos(pitch)*up,Math.max(.53,free)+Math.sin(pitch)*up)
      if(close)camera.lookAt(p.x+(camera.aspect>1.2?-.18*Math.cos(p.yaw):0),y,p.z+(camera.aspect>1.2?.18*Math.sin(p.yaw):0))
      else camera.rotation.set(-pitch,yaw+Math.PI,0,'YXZ')
    }
    if(Math.abs(camera.near-near)>.001){camera.near=near;camera.updateProjectionMatrix()}
    previous=owner;wasFirst=first;closet=close
    lastX=p.x;lastY=p.y;lastZ=p.z
  }
}
