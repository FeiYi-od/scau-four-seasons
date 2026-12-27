// SPDX-License-Identifier: MIT
import R from '@dimforge/rapier3d-compat'
import {Ground,rot,off,clamp,approach,drivingQuery,type XZ} from './ground'
import {rig} from './hardpoints'
import {RunningGear} from './fleet/gear'
import type {Mount} from './fleet/schema'
import {Axles,tune} from './tyres'
import {Parked,still} from './parked'
import {rackShare,type roadCoupling} from './humpRide'
import type {Weave} from '../../src/systems/riderBalance'
import {spec} from './carview'
export {spec}
export const step=1/60
const shell=new R.RoundCuboid(spec.width/2-.13,.431,spec.length/2-.13,.13)
export class Motor{
  speed=0;side=0;steer=0;omega=0;pitch=0;roll=0;spin=0;door=0;brake=false;horn=false;lights=false
  wheels=[0,0,0,0];contact=[0,0,0,0];impact=0;grounded=4;vy=0;kind='paved'
  readonly axles:Axles
  readonly shape:R.RoundCuboid
  readonly centre:number
  crank=0
  private restTicks=0
  road?:ReturnType<typeof roadCoupling>
  weave?:Weave
  private jammed=0
  private parked?:Parked
  get sleeping(){return !!this.parked}
  get dims(){return this.mount??spec}
  get loadedMass(){return this.axles instanceof RunningGear?this.axles.config[0]:tune.kg}
  constructor(public x:number,public y:number,public z:number,public yaw:number,readonly mount?:Mount){
    this.axles=mount?new RunningGear(mount):new Axles()
    this.grounded=this.axles.patches.length
    this.wheels=Array(this.grounded).fill(0);this.contact=this.wheels.slice()
    const low=mount?Math.min(.31,mount.height*.26):.293
    const high=mount?Math.max(mount.height,mount.kind==='bike'||mount.kind==='board'?1.68:0):1.415
    this.centre=(high+low)/2
    const r=mount?Math.min(.11,mount.width*.23):0
    this.shape=mount?new R.RoundCuboid(mount.width/2-r,(high-low)/2-r,mount.length/2-r,r):shell
  }
  at(x:number,y:number,z:number){
    if(this.mount){
      const a=x*Math.cos(this.roll)-y*Math.sin(this.roll),b=x*Math.sin(this.roll)+y*Math.cos(this.roll)
      return {...off(this,this.yaw,a,b*Math.sin(this.pitch)+z*Math.cos(this.pitch)),y:this.y+b*Math.cos(this.pitch)-z*Math.sin(this.pitch)}
    }
    return {...off(this,this.yaw,x,z),y:this.y+y+this.roll*x-this.pitch*z}
  }
  // A sloped trunk can acquire a millimetre of overlap as the springs
  // settle. The first reverse step may be shorter than that overlap.
  // Only release an outward motion and recheck the entire corrected pose.
  private separate(g:Ground,part:R.Collider,from:R.Vector,to:R.Vector,q:R.Rotation,range:number,end:number){
    const old=part.contactShape(this.shape,from,q,.0001)
    if(!old||old.distance>0||old.distance<-.012)return false
    const {x,z}=old.normal1,l=x*x+z*z
    if(l<.25||x*(to.x-from.x)+z*(to.z-from.z)<=.000001)return false
    const k=(.0015-old.distance)/l
    to.x+=x*k;to.z+=z*k
    return !g.world.intersectionWithShape(to,q,this.shape,R.QueryFilterFlags.EXCLUDE_SENSORS,drivingQuery)&&
      (!g.live||g.live.turns(from,q,to,q,this.shape,range,end))
  }
  private integrate(g:Ground,dt:number,sub:number,occupied:boolean,throttle:number){
    const yaw=this.yaw+dt*this.omega
    const q=off(this,yaw,this.side*dt,this.speed*dt)
    const from={x:this.x,y:this.y+this.centre,z:this.z},v={x:q.x-this.x,y:0,z:q.z-this.z}
    const angle=rot(this.yaw),range=Math.hypot(this.dims.length,this.dims.width)/2
    const fixed=g.world.castShape(from,angle,v,this.shape,.002,1,false,R.QueryFilterFlags.EXCLUDE_SENSORS,drivingQuery)
    const peer=g.live?.cast(from,angle,v,this.shape,range,.002,fixed?.time_of_impact??1,sub/2,.5)
    const hit=peer??fixed
    let reacted=false
    if(hit){
      // The motor has only two translation axes. Without normalising
      // the horizontal normal, a tilted box leaves an inward remainder
      // and the endpoint overlap test cancels all forward momentum.
      const raw=hit.normal1,d=Math.hypot(raw.x,raw.z)
      const n=d>.18?{x:raw.x/d,z:raw.z/d}:raw
      const t=clamp(hit.time_of_impact-.012)
      const moving=peer&&!peer.person?peer.motion:undefined
      const into=Math.min(0,n.x*(v.x-(moving?.x??0))+n.z*(v.z-(moving?.z??0)))
      const u={x:v.x/dt,y:0,z:v.z/dt}
      const post=into<0?g.live?.drive(peer??g.live.fixed(fixed!),this,from,u,dt,occupied,throttle):undefined
      v.x-=n.x*into*(1-t);v.z-=n.z*into*(1-t)
      const cs=Math.cos(yaw),sn=Math.sin(yaw)
      this.impact=Math.max(this.impact,peer?.person?0:post?.closing??-into/dt)
      if(post){
        reacted=true
        // Stop this substep at contact. The campus will advance the
        // receiver once, the next substep inherits our remaining momentum.
        this.side=cs*post.x-sn*post.z
        this.speed=sn*post.x+cs*post.z
        // Feed an abrupt loss of speed into the suspension. The springs
        // dissipate the pitch and roll, with no camera shake or extra drive.
        if(post.closing>1.15){
          const dx=u.x-post.x,dz=u.z-post.z
          this.axles.pitchRate+=clamp((sn*dx+cs*dz)*.059,-.52,.52)
          this.axles.rollRate-=clamp((cs*dx-sn*dz)*.049,-.39,.39)
        }
      }else{
        const lateral=cs*n.x-sn*n.z,forward=sn*n.x+cs*n.z
        const normal=-into/dt
        this.side+=lateral*normal
        this.speed+=forward*normal
        // A grazing tread or a near-horizontal triangle can report a
        // contact every substep. Bound tangential friction by the actual
        // normal impulse. Separating contact costs no energy at all.
        const shear=Math.min(.49,.34*normal/Math.max(.12,Math.hypot(this.side,this.speed)))
        this.side*=1-shear;this.speed*=1-shear
        this.omega*=1-Math.min(.44,normal*.22)
      }
    }
    const to={x:this.x+v.x,y:from.y,z:this.z+v.z}
    g.live?.clearPanels(to,angle,this.shape,range,(sub+1)/2)
    const turn=rot(yaw)
    if((!g.live||yaw===this.yaw||g.live.turns(from,angle,to,turn,this.shape,range,(sub+1)/2))&&
       !g.world.intersectionWithShape(to,turn,this.shape,R.QueryFilterFlags.EXCLUDE_SENSORS,drivingQuery)){
      this.yaw=yaw;this.x=to.x;this.z=to.z
    }else{
      const overlap=g.world.intersectionWithShape(to,angle,this.shape,R.QueryFilterFlags.EXCLUDE_SENSORS,drivingQuery)
      if(!overlap){this.x=to.x;this.z=to.z}
      else if(this.separate(g,overlap,from,to,angle,range,(sub+1)/2)){
        this.x=to.x;this.z=to.z
      }
      // A tumbling load may have rotated into our *starting* volume.
      // Hold position for the solver without applying a second impulse.
      else if(!reacted||peer||overlap.handle!==fixed?.collider.handle){
        this.impact=Math.max(this.impact,Math.abs(this.speed));this.speed=this.side=0
      }
      this.omega=0
    }
    return reacted
  }
  drive(g:Ground,gas:number,left:number,brake:boolean,occupied:boolean,viewer?:XZ){
    // No viewer means the caller needs a live car, including every boarding
    // and interruption frame. The two radii prevent boundary chatter.
    const idle=viewer&&!occupied&&!gas&&!left&&!brake&&!this.horn&&!this.door&&
      (viewer.x-this.x)**2+(viewer.z-this.z)**2>(this.parked?18:24)**2
    if(this.parked){
      if(idle&&this.parked.unchanged(g,this))return
      this.parked=undefined
    }
    this.impact=0;this.kind=g.kind(this)
    const released=occupied||!!g.live?.rolling(this)
    this.brake=brake||gas*this.speed<-.18||!released&&Math.abs(this.speed)>.2
    const road=this.road?.start(this)?this.road:undefined
    const input=left
    if(this.weave)left*=rackShare(this.weave)
    const lock=rig.limits.lock, geometry=spec.base/(spec.base/Math.tan(lock)+spec.track/2)
    const angle=this.axles instanceof RunningGear?this.axles.rack(left,this.speed):left*Math.atan(geometry/Math.sqrt(1+(this.speed**2/41)**2))
    this.steer=approach(this.steer,angle,(this.steer*angle<=0?5.9:4.95)*step)
    const x=this.x,z=this.z
    let pushing=false
    for(let i=0;i<2;i++){
      for(const t of this.axles.patches)t.cast(g,this)
      this.axles.constrain(g,this)
      road?.sample(this,i,step/2,occupied)
      this.axles.solve(this,gas,brake,this.steer,released,step/2)
      pushing=this.integrate(g,step/2,i,occupied,brake?0:gas)||pushing
    }
    // A contact train can pin a light bike against another frame or a
    // building. Allow two campus updates for the receiving bodies to
    // separate. Then discard blocked momentum instead of storing it up
    // as wheel spin and an abrupt launch when the lane eventually opens.
    const ds=(this.x-x)*Math.sin(this.yaw)+(this.z-z)*Math.cos(this.yaw)
    const achieved=Math.max(0,Math.sign(this.speed)*ds/step)
    this.jammed=pushing&&achieved<Math.abs(this.speed)*.29?this.jammed+1:0
    if(this.jammed>=3){
      this.speed=achieved<.09?0:Math.sign(this.speed)*achieved
      this.side*=.62
    }
    for(const t of this.axles.patches)t.cast(g,this)
    this.axles.constrain(g,this)
    road?.sample(this,2,step/2,occupied)
    this.road?.balance(this,occupied,input,gas,brake,step)
    this.grounded=0;this.spin=0
    let rough=0,wet=0
    this.axles.patches.forEach((t,i)=>{
      this.contact[i]=t.bottom
      this.grounded+=Number(t.contact)
      if(t.contact){rough+=Number(t.kind==='grass');wet+=Number(t.kind==='water')}
      this.wheels[i]=t.travel
      this.spin+=t.rotation/this.wheels.length
    })
    // The rolling sound follows the same tyres as the driver.
    if(this.grounded)this.kind=wet*2>=this.grounded?'water':rough*2>=this.grounded?'grass':'paved'
    if(idle&&still(this)){
      if(++this.restTicks>=30){
        this.parked=Parked.capture(g,this)
        this.restTicks=0
      }
    }else this.restTicks=0
    if(this.mount?.pedals&&occupied&&gas>0&&this.speed>0)this.crank+=Math.min(9,this.speed*1.58)*step
  }
}
