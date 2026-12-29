import {forms,soundSpeed,walkStride,runStride} from './forms.mjs'
import {topple} from './topple.mjs'
import {campus} from './campus.mjs'
// metres, seconds, kilograms. Actor motion is kinematic. Movable fixtures
// have their own Rapier island so they cannot perturb campus saves.
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),tau=2*Math.PI
const ease=x=>{x=clamp(x,0,1);return x*x*(3-2*x)}
// Neutral boot centres are 6.87 m either side of the pelvis. Include the
// outer soles instead of testing only the empty space between the boots.
const stance=9.65
export function physics({T,R,w,view},rig,start,impact){
 const ph=w.physics,mass=44000000,gravity=9.81
 const s={shiftTime:1.48,x:0,y:0,z:0,vx:0,vz:0,vy:0,floor:0,yaw:0,phase:0,walk:0,crouch:0,
  air:false,contact:'',jump:0,travel:0,landings:0,steps:0,hits:0,highest:0,impact:0,energy:0}
 let shake=0,cool=0,next=tau*.25,loading=0,lock=0,stepAccum=0
 const vec=new T.Vector3()
 const sim=new R.World({x:0,y:-gravity,z:0})
 sim.timestep=1/90
 const deck=sim.createRigidBody(R.RigidBodyDesc.fixed().setTranslation(start[0],start[1]-.25,start[2]))
 sim.createCollider(R.ColliderDesc.cuboid(35,.25,54).setFriction(.82),deck)
 const objects=[], group=new T.Group()
 view.scene.add(group)
 const rub=new T.MeshStandardMaterial({color:0x274445,roughness:.65})
 const band=new T.MeshStandardMaterial({color:0xffcb58})
 const rope=new T.MeshStandardMaterial({color:0xeaeadd})
 function marker(x,z){
   const model=new T.Group()
   for(const [y,width,height,col] of [[-.68,1.12,.24,rub],[0,.82,1.35,band],[-.14,.84,.2,rope],[.36,.84,.22,rope],[.73,.83,.14,rub]]){
     const part=new T.Mesh(new T.BoxGeometry(width,height,width),col)
     part.position.y=y;part.castShadow=part.receiveShadow=true;model.add(part)
   }
   group.add(model)
   const at={x:start[0]+x,y:start[1]+.805,z:start[2]+z}
   const body=sim.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(at.x,at.y,at.z).setCcdEnabled(true).setLinearDamping(.54).setAngularDamping(.83))
   sim.createCollider(R.ColliderDesc.cuboid(.56,.8,.56).setMass(135).setRestitution(.15).setFriction(.66),body)
   objects.push({model,body,at})
 }
 for(const d of [-1,1])for(let i=0;i<5;i++)marker(d*(4.8+i*.94),-12-i*6)
 const box=new T.Box3(new T.Vector3(-.57,-.81,-.57),new T.Vector3(.57,.81,.57))
 const ray=new T.Ray(),qInv=new T.Quaternion(),atHit=new T.Vector3()
 const fixtures={
   ray(from,dir,range){
     if(!group.visible)return null
     let best=null
     for(const [id,{model,body}] of objects.entries()){
       if(!body.isEnabled()||!model.visible)continue
       qInv.copy(model.quaternion).invert()
       ray.origin.subVectors(from,model.position).applyQuaternion(qInv)
       ray.direction.copy(dir).applyQuaternion(qInv)
       if(!ray.intersectBox(box,atHit))continue
       const d=atHit.distanceTo(ray.origin)
       if(d<=range){range=d;best={id,distance:d}}
     }
     return best
   },
   destroy(id){
     const fixture=objects[id]
     if(!fixture||!fixture.model.visible)return false
     fixture.model.visible=false;fixture.body.setEnabled(false);return true
   }
 }
 const feet=rig.feet.map(()=>{
   const body=sim.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(0,-80,0))
   sim.createCollider(R.ColliderDesc.cuboid(2.68,1.23,4.37).setFriction(.61),body)
   return body
 })
 const plain={x:0,y:0,z:0},zero={...plain,w:1}
 function reset(){
   for(const {body,at,model} of objects){
     model.visible=true;body.setEnabled(true)
     body.setTranslation(at,true);body.setRotation(zero,true)
     body.setLinvel(plain,true);body.setAngvel(plain,true)
     model.position.copy(at);model.quaternion.identity()
   }
   feet.forEach(b=>b.setTranslation({x:0,y:-80,z:0},true))
 }
 reset()
 const env=campus({T,R,w,view}),props=topple({T,R,w,view},rig)
 const initial=()=>({form:'multi',lookYaw:null,bigJump:false,diveAngle:0,jumpStage:0,launchAge:1,priorLaunch:null,landing:0,landingAge:1,landingForce:0,run:0,
   flying:false,aimPitch:0,overdrive:false,recovering:false,edgeBrake:false,flight:0,cruise:0,bank:0,climb:0,autoLand:false,dive:false,melee:'',meleePhase:0})
 Object.assign(s,initial())
 let queue=null,rise=0,loadTime=0
 function startAt(x,y,z,yaw){
   ph.stream.ensure([x,y,z],24)
   const {ground,floor,block,support}=env.sample(x,z,y,stance)
   if(block)return block
   y=Math.max(floor,y)
   Object.assign(s,initial(),{shiftTime:1.48,x,y,z,ground,support,vx:0,vz:0,vy:0,floor,yaw,phase:0,walk:0,crouch:0,
    air:false,contact:'',jump:0,travel:0,landings:0,steps:0,hits:0,highest:0,impact:0,energy:0})
   queue=null;rise=shake=cool=loading=lock=stepAccum=0;next=tau*.25
   pose(0)
   setFeet(true)
   return null
 }
 function pose(time){
   rig.root.position.set(s.x,s.y,s.z);rig.root.rotation.y=s.yaw
   rig.pose({...s,time,air:s.air?clamp((s.y-s.floor)/2.8,0,1):0,lean:clamp(Math.hypot(s.vx,s.vz)/16,0,1),verticalSpeed:s.vy})
   rig.root.updateMatrixWorld(true)
 }
 function setFeet(first=false){
   const q=rig.root.quaternion
   feet.forEach((b,i)=>{
    rig.feet[i].getWorldPosition(vec);vec.y+=1.23
    if(first){b.setTranslation(vec,true);b.setRotation(q,true)}
    b.setNextKinematicTranslation(vec)
    b.setNextKinematicRotation(q)
   })
 }
 function thud(kind,strength,foot=-1,speed=Math.hypot(s.vx,s.vz)){
   if(foot>=0)rig.feet[foot].getWorldPosition(vec)
   else vec.set(s.x,s.floor,s.z)
   shake=Math.max(shake,strength)
   impact([vec.x,s.floor,vec.z],strength,kind,foot,speed)
 }
 function move(dx,dz,dt,fast,overdrive){
   const f=forms[s.form],norm=Math.hypot(dx,dz)
   const airspeed=Math.hypot(s.vx,s.vz),cap=f.mach*soundSpeed
   const held=s.overdrive
   s.overdrive=!!(overdrive&&s.flying&&norm&&!s.autoLand)
   s.recovering=!s.overdrive&&(s.recovering||held&&airspeed>f.boost)
   const limit=s.overdrive?cap:s.flying?(fast?f.boost:f.fly):fast?f.run:f.walk
   // About one second to top speed. Releasing thrust sheds excess
   // velocity quickly, then hands control back to ordinary hover/flight.
   let accel=s.dive?130:s.flying?(norm?f.accel:Math.min(1.5*f.accel,12+1.15*airspeed)):s.air?(norm?f.accel*.68:14):f.accel*(norm?1.45:2.1)
   if(s.overdrive)accel=cap/.96
   const vx=limit*dx/Math.max(1,norm)-s.vx,vz=limit*dz/Math.max(1,norm)-s.vz
   const delta=Math.hypot(vx,vz)
   if(s.recovering)accel=Math.max(accel,18*delta+210)
   const a=Math.min(1,accel*dt/(delta||1))
   if(a===1)s.recovering=false
   s.vx+=vx*a;s.vz+=vz*a
   const b=env.bounds
   // Begin braking roughly 0.1 seconds before the map edge. Keep the
   // tangential component, so the pilot can still fly along the edge.
   const brake=(v,p,lo,hi)=>{
     const gap=Math.max(0,v>0?hi-7-p:p-lo-7)
     if(gap<.03)return 0
     return Math.sign(v)*Math.min(Math.abs(v),gap*10)
   }
   const vx0=s.vx,vz0=s.vz
   if(s.flying||s.dive){
     s.vx=brake(s.vx,s.x,b.minX,b.maxX)
     s.vz=brake(s.vz,s.z,b.minZ,b.maxZ)
   }
   s.edgeBrake=s.flying&&(s.vx!==vx0||s.vz!==vz0)
   // A mid-flight transition to a slower form also changes the speed
   // ceiling, including when the pilot is still holding overdrive.
   const current=Math.hypot(s.vx,s.vz)
   if(s.flying&&current>cap){s.vx*=cap/current;s.vz*=cap/current}
   const speed=Math.hypot(s.vx,s.vz)
   const aim=s.lookYaw??(speed>.12?Math.atan2(-s.vx,-s.vz):s.yaw)
   const rate=s.flying?f.turn*(.72-.35*clamp(speed/f.boost,0,1)):f.turn
   const steer=Math.atan2(Math.sin(aim-s.yaw),Math.cos(aim-s.yaw))
   const turn=clamp(steer*(s.flying?4.8:1/dt),-rate,rate)
   s.yaw+=turn*dt
   // Rotorcraft-style velocity hold with a coordinated bank on turns and sidesteps.
   const lateral=(s.vz*Math.sin(s.yaw)-s.vx*Math.cos(s.yaw))/f.fly
   const bank=turn/rate+(s.flying?lateral*.6:0)
   s.bank+=(clamp(bank,-1,1)-s.bank)*(1-Math.exp(-dt*4))
   const ox=s.x,oz=s.z
   // Step up while walking, never snap up through a roof on an airborne
   // approach. Floors are independent of any adjacent, taller wall.
   const probe=(x,z)=>env.sample(x,z,s.y,stance,s.y+53,s.air?0:4.5)
   const blocked=r=>r.block
   // At Mach 7 even 90 Hz advances ~27 m in one tick. Sweep the
   // segment with short probes, cancelling only the blocked direction.
   const parts=Math.max(1,Math.ceil(speed*dt/1.5)),ds=dt/parts
   const descent=s.air?Math.min(0,s.vy*dt):0
   let x=ox,z=oz,sample,wall=''
   // Do not skip a thin support if the foot crosses its height partway
   // through a very fast diagonal descent, even if the endpoint is clear.
   if(descent<0 && speed>0)sample=probe(x,z)
   for(let n=0;n<parts;n++){
     if(descent<0 && sample && sample.floor>=s.y+descent*(n+.5)/parts)break
     const px=x,pz=z
     x=clamp(x+s.vx*ds,b.minX+7,b.maxX-7)
     z=clamp(z+s.vz*ds,b.minZ+7,b.maxZ-7)
     sample=probe(x,z)
     if(!blocked(sample))continue
     wall=sample.block
     // Refine the last clear point, then slide on the surviving axis.
     // Keep progress even on a diagonal approach to a narrow corner.
     const tx=x,tz=z
     let lo=0,hi=1
     for(let i=0;i<6;i++){
       const t=(lo+hi)*.5
       if(blocked(probe(px+(tx-px)*t,pz+(tz-pz)*t)))hi=t
       else lo=t
     }
     x=px+(tx-px)*lo;z=pz+(tz-pz)*lo
     const alongX=probe(tx,z),alongZ=probe(x,tz)
     if(!blocked(alongX)&&(blocked(alongZ)||Math.abs(s.vx)>=Math.abs(s.vz))){x=tx;s.vz=0;sample=alongX}
     else if(!blocked(alongZ)){z=tz;s.vx=0;sample=alongZ}
     else{s.vx=s.vz=0;sample=probe(x,z)}
     if(!s.contact&&cool<=0&&speed>3){s.hits++;s.impact=speed*mass;cool=.45;thud('wall',Math.min(.72,speed*.021))}
     if(!s.vx&&!s.vz)break
   }
   s.contact=wall
   const distance=Math.hypot(x-ox,z-oz)
   s.x=x;s.z=z;s.ground=sample.ground
   s.floor=sample.floor;s.support=sample.support
   stepAccum+=distance;s.travel+=distance
   if(stepAccum>12){ph.stream.ensure([x,s.floor,z],24);stepAccum=0}
   const gait=distance/dt
   s.run+=(clamp((gait-f.walk)/(f.run-f.walk)*1.5,0,1)-s.run)*(1-Math.exp(-dt*10))
   s.walk+=(clamp(gait/5,0,1)-s.walk)*(1-Math.exp(-dt*11))
   if(!s.air){
     s.phase+=distance*tau/(walkStride+(runStride-walkStride)*s.run)
     if(s.phase>=next){
       const foot=Math.round((next-tau*.25)/Math.PI)%2
       next+=Math.PI;s.steps++;thud('step',.15+.24*s.run,foot)
     }
   }
 }
 function drop(){
   if(s.dive)return
   queue=null;loading=rise=0
   if(!s.air){s.crouch=0;return}
   s.priorLaunch=null;s.dive=true;s.autoLand=s.flying=false;s.vy=Math.min(-19,s.vy)
 }
 function jump(big=false){
   if(s.flying)return drop()
   if(s.shiftTime<1.48||lock>0||s.dive)return
   // null is an empty queue. false is a deliberately buffered small jump.
   if((s.air&&s.jumpStage<2)||loading>0){if(queue===null)queue=big;return}
   if(!s.air){s.priorLaunch=null;s.bigJump=big;loading=loadTime=big?.28:.19}
 }
 function toggleFlight(){
   if(s.flying){s.autoLand=!s.autoLand;rise=0;return}
   if(s.dive||s.shiftTime<1.48)return
   queue=null;loading=0;s.crouch=0;s.launchAge=0;s.jumpStage=2;s.priorLaunch=null;s.landing=s.landingForce=0
   rise=s.y-s.floor<5?.95:0
   s.flying=s.air=true;s.autoLand=false;s.vy=Math.max(0,s.vy)
 }
 function tick(dt,x,z,fast,time,vertical=0,overdrive=false,path=0){
   cool-=dt;lock-=dt;s.launchAge+=dt
   const f=forms[s.form]
   s.shiftTime=Math.min(1.48,s.shiftTime+dt)
   s.landingAge+=dt
   s.landing=s.landingForce*ease(s.landingAge/.105)*(1-ease((s.landingAge-.105)/.495))
   move(s.dive||s.autoLand?0:x,s.dive||s.autoLand?0:z,dt,fast,overdrive)
   if(loading>0){
     loading-=dt;s.crouch=Math.sin(Math.PI*.5*(1-Math.max(0,loading)/loadTime))*(s.bigJump?.82:.40)
     if(loading<=0){s.vy=s.bigJump?f.jump:f.hop;s.air=true;loading=0;s.jump++;s.jumpStage=1;s.launchAge=0;s.landing=s.landingForce=0}
   }else s.crouch*=Math.exp(-dt*8)
   if(queue!==null&&s.air&&s.jumpStage<2&&(s.launchAge>.22||s.jumpStage===0)){
     s.priorLaunch=s.jumpStage===1?{big:s.bigJump,vy:s.vy,age:s.launchAge}:null
     s.bigJump=queue;queue=null;s.jumpStage=2;s.launchAge=0;s.jump++
     // Add the selected jump energy without cancelling upward momentum.
     s.vy=Math.hypot(s.bigJump?f.double:f.hop2,Math.max(0,s.vy))
   }
   if(s.air||s.y>s.floor+1.2){
     s.air=true
     const above=s.y-s.floor
     let v
     if(s.flying){
       rise=Math.max(0,rise-dt)
       const axis=s.autoLand?-1:vertical||(rise>0?1:Math.sin(path))
       const climb=axis<0?-Math.min(-axis*f.lift,3+above*1.65):axis*f.lift
       v=s.vy+clamp(climb-s.vy,-f.accel*dt,f.accel*dt)
       v=Math.min(v,Math.max(0,(115+s.ground-s.y)*3))
     }else v=Math.max(-77,s.vy-(s.dive?68:gravity)*dt)
     s.y+=(s.vy+v)*dt*.5;s.vy=v;s.highest=Math.max(s.highest,s.y-s.floor)
     if(s.y<s.floor&&v>0)s.y=s.floor
     if(s.y<=s.floor&&v<=0){
       s.impact=-v*mass;s.energy=.5*mass*v*v
       s.landings++;s.landingForce=clamp(-v/24,.28,1);s.landingAge=s.landing=s.crouch=0;s.priorLaunch=null
       s.y=s.floor;s.vy=0;s.jumpStage=0;s.air=s.flying=s.autoLand=false;queue=null;lock=.25
       // Never inherit a supersonic horizontal velocity on foot.
       if(s.dive||(!x&&!z)||s.overdrive||Math.hypot(s.vx,s.vz)>f.boost)s.vx=s.vz=0
       s.recovering=s.overdrive=s.edgeBrake=false
       if(s.dive){vec.set(s.x,s.y,s.z);shock(vec,24*f.force);props.knock(vec,15*f.force)}
       thud('land',clamp(-v/24,.14,1),-1,-v);s.dive=false
     }
   }else s.y=s.floor
   const blend=1-Math.exp(-dt*5.8)
   s.flight+=((s.flying?1:0)-s.flight)*(s.dive?1-Math.exp(-dt*12):blend)
   const tilt=s.flying&&!s.autoLand&&!vertical?path:0
   const folding=clamp((s.y-s.floor-8)/21,0,1)
   const verticalPose=clamp(Math.abs(s.vy)/(.8*f.lift),0,1)*(tilt<0?folding:1)
   s.diveAngle+=(-tilt*verticalPose-s.diveAngle)*blend
   const horizontal=clamp(Math.hypot(s.vx,s.vz)/(.8*f.fly),0,1)
   s.cruise+=((s.flying?Math.max(horizontal,Math.abs(Math.sin(tilt))*verticalPose):0)-s.cruise)*blend
   s.climb+=(clamp(s.vy/f.lift,-1,1)-s.climb)*blend
   pose(time);setFeet()
   props.step(s,dt)
   sim.step()
   for(const {model,body} of objects){
     model.position.copy(body.translation());model.quaternion.copy(body.rotation())
     if(model.position.y<start[1]-20)body.setEnabled(false)
   }
 }
 function feedback(dt){shake*=Math.exp(-dt*5);return shake}
 function switchForm(){
   if((s.air&&!s.flying)||loading||s.shiftTime<1.48)return false
   s.shiftTime=0
   return true
 }
 // Same isolated Rapier world as the movable practice markers.
 const wall=sim.createRigidBody(R.RigidBodyDesc.fixed().setTranslation(0,-180,0))
 sim.createCollider(R.ColliderDesc.cuboid(10.2,14.1,.24).setRestitution(.72),wall)
 let blocking=false
 function barrier(pos,yaw=0){
   if(!pos&&!blocking)return
   blocking=!!pos
   wall.setTranslation(pos||{x:0,y:-180,z:0},true)
   if(pos)wall.setRotation({x:0,y:Math.sin(yaw*.5),z:0,w:Math.cos(yaw*.5)},true)
 }
 function shock(end,radius=14){
   const force=forms[s.form].force
   shake=Math.max(shake,.34*Math.sqrt(force))
   for(const {model,body} of objects){
     const d=vec.subVectors(model.position,end).length()
     if(d>=radius||!body.isEnabled())continue
     vec.y=Math.max(1.9,vec.y+2)
     vec.normalize().multiplyScalar(135*8*force*(1-d/radius)**2)
     body.applyImpulse(vec,true)
   }
 }
 return {group,s,env,props,fixtures,toggleFlight,drop,barrier,shock,ready:()=>!loading&&!s.air,queuedSecond:()=>queue!==null&&(loading>0||s.jumpStage===1),switchForm,startAt,tick,jump,pose,feedback,reset:()=>{reset();props.reset();env.reset?.();Object.assign(s,initial())},
   displaced:()=>objects.filter(o=>o.model.position.distanceTo(o.at)>.3).length}
}
