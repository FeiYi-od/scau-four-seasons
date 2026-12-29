import {forms} from './forms.mjs'
import {beamPhase,FIRE,END,RELEASE} from './beamTiming.mjs'
import {skillEffects} from './skillsFX.mjs'
import {moves} from './skillList.mjs'
import {createBeam} from './beam.mjs'
const clamp=(x,a,b)=>Math.min(b,Math.max(x,a))
const ease=x=>{const t=clamp(x,0,1);return t*t*(3-2*t)}
const delta=a=>Math.atan2(Math.sin(a),Math.cos(a))
// The short palm shot keeps its original range in each form.
const palmReach={multi:315,sky:390,power:265}
// Park only the pose well inside the firing plateau. Particle motion, sound,
// aiming, impacts and energy all run on the unclipped simulation clock.
const SUSTAIN=END-.22,BEAM_RATE=12/(END-FIRE),TAP=.22,SHORT=.55
export function strike({T,view,rig,motor,eyeMount,sound,combat}){
 const visual=createBeam(T,view.scene,rig),s=motor.s
 const hand=new T.Vector3(),dir=new T.Vector3(),end=new T.Vector3(),aim=new T.Vector3()
 let yaw=0,slope=0,startYaw=0,hit=false,impact=false,point=null
 const sight=new T.Vector3(),look=new T.Vector3(),fired=new T.Vector3()
 const bend=new T.Vector3(),launchDir=new T.Vector3()
 let firstLeg=0
 let target=null,first=false,range=0,aerial=false,tracking=false
 const impacted=new Set()
 const castFrom=new T.Vector3()
 const skills=skillEffects(T,view.scene)
 const left=new T.Vector3(),right=new T.Vector3(),chest=new T.Vector3(),other=new T.Vector3()
 const glow=rig.model.getObjectByName('TigaEnergy')
 glow.geometry.computeBoundingBox()
 const lamp=glow.geometry.boundingBox.getCenter(new T.Vector3())
 function hands(){
   const palm=(p,tag)=>{
     rig.bones['Carpal02'+tag].getWorldPosition(p)
     rig.bones['Mid1'+tag].getWorldPosition(other)
     p.lerp(other,.80)
   }
   palm(right,'_R');palm(left,'_L')
   glow.localToWorld(chest.copy(lamp))
 }
 let elapsed=0,launched=false,holding='',age=0,rate=1,extension=0,nextHum=0
 let quick=false
 const shots=[],cross=new T.Vector3(),axis=new T.Vector3(),normal=new T.Vector3(),spread=new T.Vector3()
 s.skillKind='';s.skillPhase=-1
 s.beamTime=-1
 function resetShot(){
   hit=impact=launched=false;point=target=null;firstLeg=0;fired.set(0,0,0);impacted.clear()
   shots.length=0
 }
 function clear(){
   s.skillKind='';s.skillPhase=-1;s.beamTime=-1
   holding='';aerial=tracking=false;resetShot();motor.barrier(null)
 }
 function release(source){
   if(!holding||source&&holding!==source)return
   holding=''
   if(s.beamTime<0)return
   if(!source){clear();return}
   if(elapsed<=TAP){
     // The click fires on release. Enter at the actual start of the beam
     // so the fast shot still tests the intervening space before impact.
     quick=true;elapsed=FIRE;s.beamTime=beamPhase(FIRE);sound('quickFire')
   }else if(elapsed<FIRE){
     // Aborting a wind-up does not produce a delayed, unattended shot.
     clear()
   }else{
     elapsed=END;s.beamTime=beamPhase(END)
   }
 }
 function start(angle,pitch,eye,kind='',hold=''){
   const ultimate=!kind||kind==='sky'||kind==='power'
   if(s.flying ? !ultimate : s.crouch>.05||!motor.ready())return false
   clear()
   holding=ultimate?hold:''
   age=extension=nextHum=0;rate=1;quick=false
   aerial=s.flying
   castFrom.set(s.x,s.y,s.z)
   tracking=aerial&&Math.hypot(s.vx,s.vy,s.vz)>.1
   if(kind){s.skillKind=kind;s.skillPhase=0}else s.beamTime=0
   elapsed=0;startYaw=s.yaw;yaw=angle
   range=kind==='slash'?palmReach[s.form]:moves[kind]?.reach??forms[s.form].reach
   dir.set(-Math.sin(yaw),0,-Math.cos(yaw))
   first=eye
   slope=clamp(eye?pitch:pitch+.36,-1.54,1.55)
   selectPoint()
   sound(kind?kind+'Start':'lift')
   return true
 }
 function updateAim(angle,pitch){
   if(!first&&!aerial)return
   const next=clamp(first?pitch:pitch+.36,-1.54,1.55)
   if(angle===yaw&&next===slope)return
   if(launched){
     // A live projectile keeps its launch ray, but the next one needs the
     // current reticle immediately, even when the pointer stops moving.
     if(aerial)tracking=true
     yaw=angle;slope=next
     return
   }
   yaw=angle;slope=next
   if(!tracking)selectPoint()
 }
 // While hovering, compensate for the head bob of the cast by keeping the
 // selected point centred. Once moving, rebuild the ray from the new eye
 // position after each pose. Never read the previous render's camera then.
 function selectPoint(){
   if(first)eyeMount.position(sight)
   else sight.set(s.x,s.y+39,s.z)
   look.set(-Math.sin(yaw)*Math.cos(slope),-Math.sin(slope),-Math.cos(yaw)*Math.cos(slope))
   const selected=combat.ray(sight,look,range)
   aim.copy(sight).addScaledVector(look,selected?.distance??range)
 }
 function trace(){
   if(!s.skillKind)visual.origin(hand)
   if(!tracking&&impact&&fired.dot(look)>1-1e-9){
     dir.subVectors(end,hand).normalize()
     return
   }
   // The eyes determine aim, not damage. A wrist can be below a parapet,
   // and a target can leave the sight line while the gesture is charging.
   // Always resolve the first real contact from the emitting hand.
   // In first person the thrown energy converges onto the sight line
   // early in flight. Test both legs so a nearby wall still stops it.
   if(first&&(s.skillKind==='power'||s.skillKind==='sky')&&sight.distanceTo(aim)>26){
     bend.copy(sight).lerp(aim,Math.min(.55,44/sight.distanceTo(aim)))
     launchDir.subVectors(bend,hand)
     const leg=launchDir.length()
     if(leg>.01){
       const obstruction=combat.ray(hand,launchDir.normalize(),leg)
       if(obstruction){
         target=obstruction;hit=true;dir.copy(launchDir)
         end.copy(hand).addScaledVector(dir,target.distance);point=end.toArray()
         return
       }
       firstLeg=leg
     }
   }
   const from=firstLeg?bend:hand
   dir.subVectors(aim,from).normalize()
   target=combat.ray(from,dir,range-firstLeg)
   hit=!!target
   end.copy(from).addScaledVector(dir,target?.distance??(range-firstLeg))
   point=hit?end.toArray():null
 }
 function step(dt){
   if(s.beamTime<0&&!s.skillKind)return
   age+=dt
   const prev=elapsed
   if(s.skillKind){
     const {duration,repeatRate}=moves[s.skillKind]
     const t=elapsed+=dt*rate
     s.skillPhase=t/duration
     if(!aerial)s.yaw=startYaw+delta(yaw-startYaw)*ease(t/Math.min(.96,duration*.48))
     const cue=duration*(moves[s.skillKind].launch??(s.skillKind==='shield'?.30:.60))
     if(prev<cue&&t>=cue)sound(s.skillKind+'Fire')
     if(t>=duration){
       if(!holding||!repeatRate)return clear()
       // Re-arm against the new eye and hand, not the previous contact.
       // Carry fractional ticks across the boundary to avoid cost drift.
       elapsed=(t-duration)*repeatRate/rate
       rate=repeatRate;s.skillPhase=elapsed/duration
       startYaw=s.yaw;resetShot()
       dir.set(-Math.sin(yaw),0,-Math.cos(yaw))
       selectPoint()
       sound(s.skillKind+'Start')
     }
     return
   }
   if(quick&&prev<FIRE+SHORT&&prev+dt>=FIRE+SHORT)elapsed=END+prev+dt-(FIRE+SHORT)
   else elapsed=holding?Math.min(SUSTAIN,prev+dt):prev+dt
   const t=elapsed
   if(holding&&t===SUSTAIN)extension+=prev+dt-t
   s.beamTime=beamPhase(t)
   if(!aerial)s.yaw=startYaw+delta(yaw-startYaw)*ease(t/.98)
   if(prev<.69&&t>=.69)sound('gather')
   if(prev<1.93&&t>=1.93)sound('charge')
   if(prev<FIRE&&t>=FIRE)sound(holding?'sustain':'fire')
   if(holding&&prev<FIRE&&t>=FIRE)nextHum=FIRE+.52
   if(holding&&t>=FIRE&&age>=nextHum){sound('sustain');nextHum+=.52}
   if(t>=RELEASE)clear()
 }
 // Each emitted pulse keeps a fixed world ray. A moving target is checked
 // again when the wave actually reaches it. Three darts can coexist.
 function pulse(kind,t){
   const {launch,travel}=moves[kind]
   const flash=kind==='flash',volley=kind==='dart'
   const emit=(d,at,main=true)=>{
     const contact=combat.ray(hand,d,range)
     const length=contact?.distance??range
     const stop=hand.clone().addScaledVector(d,length)
     if(main){
       dir.copy(d);end.copy(stop);hit=!!contact;point=hit?stop.toArray():null
     }
     if(!main&&(!contact||contact.kind==='ground'||contact.kind==='building'))return
     shots.push({from:hand.clone(),to:stop,ray:d.clone(),at,travel:flash?travel*length/range:travel,
                 length,contact,main,done:false})
   }
   if(!shots.length&&t>=launch||volley&&shots.length<3&&t>=launch+.16*shots.length){
     const n=shots.length
     if(n){sound(kind+'Fire');selectPoint()}
     hand.copy(flash?chest:volley&&n===1?left:right)
     if(kind==='freeze'||kind==='cyclone')hand.lerp(left,.5)
     axis.subVectors(aim,hand).normalize()
     emit(axis,launch+.16*n)
     if(flash){
       // Sample a fan matching the expanding curtain, including occluders.
       cross.set(-axis.z,0,axis.x).normalize()
       normal.crossVectors(cross,axis).normalize()
       for(let i=-15;i<=15;i++)for(let j=-1;j<=1;j++){
         if(!i&&!j)continue
         spread.copy(axis).addScaledVector(cross,i*.047).addScaledVector(normal,j*.075).normalize()
         emit(spread,launch,false)
       }
       // Thin pedestrian silhouettes can fall between the sample angles.
       // Probe their chests through the same nearest-obstacle world query.
       for(const location of combat.aimPeople?.()??[]){
         spread.subVectors(location,hand)
         const distance=spread.length(),along=spread.dot(axis)
         if(distance>range||along<=0||Math.abs(spread.dot(cross))>.705*along||
            Math.abs(spread.dot(normal))>.205*distance)continue
         emit(spread.normalize(),launch,false)
       }
       motor.shock(chest,58)
     }
   }
   for(const shot of shots){
     if(shot.done||t<shot.at+shot.travel)continue
     shot.done=true
     if(!shot.contact)continue
     const check=combat.ray(shot.from,shot.ray,Math.min(range,shot.length+.04))
     const key=shot.contact.kind+'|'+String(shot.contact.id??'')
     if(!check||check.kind!==shot.contact.kind||check.id!==shot.contact.id||Math.abs(check.distance-shot.length)>.25||flash&&impacted.has(key)){
       shot.contact=null;continue
     }
     impacted.add(key)
     combat.impact(shot.to,check,false,shot.length,kind)
   }
 }
 function afterPose(){
   if(aerial&&!tracking&&castFrom.distanceToSquared(s)>.0001)tracking=true
   if(aerial&&!launched){
     // Sampling only during the live beam or at projectile release keeps
     // the long-range world query off the charging and recovery frames.
     if(tracking&&(s.skillKind?s.skillPhase>=.60:s.beamTime>=1.32&&s.beamTime<=2.80))selectPoint()
   }
   if(s.skillKind){
     hands()
     const t=s.skillPhase
     if(s.skillKind==='shield'){
       if(t>=.33&&t<.86)motor.barrier(other.copy(right).lerp(left,.5).addScaledVector(dir,2),yaw)
       else motor.barrier(null)
       return
     }
     if(moves[s.skillKind].launch!=null)return pulse(s.skillKind,t)
     if(!launched){
       hand.copy(right)
       if(t>=.60){trace();launched=true}
     }
     if(t<.79||impact)return
     // A moving vehicle may already have left the contact point. Do not
     // detonate in empty space or hit a different object behind the shot.
     if(hit){
       const blocked=firstLeg&&combat.ray(hand,launchDir,firstLeg)
       const contact=blocked?null:combat.ray(firstLeg?bend:hand,dir,Math.min(range-firstLeg,target.distance+.04))
       if(contact?.kind!==target.kind||contact.id!==target.id){
         hit=false;point=null
         return
       }
     }
   }else{
     if(s.beamTime<1.32||s.beamTime>2.80)return
     trace()
     if(s.beamTime<1.515)return
   }
   if(!hit)return
   // A sweeping beam may touch several independent objects, but should
   // not replay an explosion on the same surface at the physics tick rate.
   const key=target.kind+'|'+String(target.id??'')
   if(impacted.has(key)||impact&&target.kind==='ground')return
   if(impact&&!tracking&&fired.dot(look)>1-1e-9)return
   impacted.add(key)
   impact=true;fired.copy(look)
   combat.impact(end,target,s.skillKind!=='slash',hand.distanceTo(end),s.skillKind||'multi')
 }
 function paint(camera,first){
   visual.update({time:s.beamTime,extension,dir,end,camera,first,hit})
   skills.update({kind:s.skillKind,phase:s.skillPhase,origin:hand,right,left,chest,dir,end,camera,first,hit,bend:firstLeg?bend:null,shots})
 }
 function pullback(){
   const duration=s.skillKind?moves[s.skillKind].duration:RELEASE
   return ease(age/.48)*(holding?1:ease((duration-elapsed)/(.55*rate)))
 }
 return {clear,start,release,updateAim,step,get holding(){return !!holding},get sightPoint(){return first&&!tracking?aim.toArray():null},afterPose,paint,pullback,get active(){return s.beamTime>=0||!!s.skillKind},
   get point(){return point},get chestPoint(){return chest},get wave(){return shots[0]},get seconds(){return s.beamTime<0?-1:age},
   drain(dt){
     if(s.skillKind){
       const {duration,cost,repeatRate}=moves[s.skillKind]
       const used=Math.min(dt,(duration-elapsed)/rate)
       const carry=holding&&repeatRate?(dt-used)*repeatRate:0
       return cost*(used*rate+carry)/duration
     }
     return s.beamTime<0?0:BEAM_RATE*Math.max(0,Math.min(quick?FIRE+SHORT:END,elapsed+dt)-Math.max(FIRE,elapsed))}}
}
