// SPDX-License-Identifier: MIT
import {Object3D,Scene,Vector3} from 'three'
import type {Entity,Vec} from '../../content/schema'
import {resolvePortrait} from '../../content/portrait'
import {clamp,delta,vadd,wave} from '../../kernel/math'
import {HZ,type TravelState,type Vehicle} from '../../kernel/protocol'
import {rimHandoff,steeringTurn} from '../../systems/cabin'
import {manifest,services} from '../../systems/shuttleService'
import {transferSample} from '../../systems/transfer'
import {createAvatar,type AvatarFrame} from '../avatar'
import {cabinRim} from '../avatar/rim'
import type {Cage} from '../atelier/cage'

type Binding={e:Entity;mesh:Object3D}
type Model=ReturnType<typeof createAvatar>
type Spec=NonNullable<Entity['ride']>
// The driver's hands and feet use the same rim geometry and pedal anchors
// as the human's. The mesh origin is the road contact, not the body centre.
function controls(mesh:Object3D,s:Spec,v:Vehicle):AvatarFrame['ride']{
  const axis=new Vector3(...s.steeringAxis!).normalize(),pivot=new Vector3(...s.steeringPivot!)
  const offset=new Vector3(s.seat[0],0,s.seat[2])
  const rim=cabinRim(mesh,mesh.quaternion.clone().invert(),axis,pivot.clone().sub(offset).toArray(),
    pivot.distanceTo(new Vector3(...s.grip)),steeringTurn(s,v))
  function point(p:Vec,side:-1|1,turn=false):Vec{
    const at=new Vector3(...p)
    if(side===-1)at.x=2*s.seat[0]-at.x
    if(turn)at.sub(pivot).applyAxisAngle(axis,rimHandoff(rim.turn,side).turn).add(pivot)
    return at.sub(offset).toArray()
  }
  return {seat:[0,s.seat[1],0],cabin:{rim,steps:s.cabin!.steps},leftGrip:point(s.grip,-1,true),rightGrip:point(s.grip,1,true),
    leftRest:point(s.foot,-1),rightRest:point(s.foot,1)}
}

const portraits=[
  resolvePortrait({model:'atelier',look:'jun',style:'side',attire:'pine',height:176,dye:'ink'}),
  resolvePortrait({model:'atelier',look:'ning',style:'tail',attire:'varsity',height:176}),
  resolvePortrait({model:'atelier',look:'qiao',style:'fringe',attire:'mist',height:176})
]
/** Bounded to one driver's rig and two alternating passengers. No per-seat
 * copies of the bus, no NPC animation clock independent of the saved trip. */
export class ShuttleCrew{
  private people=new Map<number,Model>()
  constructor(private scene:Scene,private data:ArrayBuffer,private cage?:Cage){}
  private actor(index:number){
    let a=this.people.get(index)
    if(!a){
      a=createAvatar(this.data)
      const p=portraits[index]
      a.setOutfit(p.attire==='authored'?'home':p.attire)
      a.setPortrait(this.cage,p,false)
      this.scene.add(a.root)
      this.people.set(index,a)
    }
    return a
  }
  update(state:TravelState,dt:number,bindings:ReadonlyMap<string,Binding>){
    // Visibility only decides how much to draw. Dispatch and seat ownership
    // remain in the world even when the observer walks out of range.
    const id=[...services.keys()].find(key=>state.vehicles[key]?.service&&bindings.get(key)?.mesh.visible)
    const b=id&&bindings.get(id),v=id?state.vehicles[id]:undefined
    const p=state.actor.p
    if(!id||!b||!v?.service||Math.hypot(b.mesh.position.x-p[0],b.mesh.position.z-p[2])>105){
      if(this.people.size)this.dispose()
      return
    }
    for(const a of this.people.values())a.root.visible=false
    const {driver,riders}=manifest(id,v.service,state.tick)
    this.pose(this.actor(0),driver.id,v,b,dt,state.tick,driver.progress,false)
    for(const r of riders){
      const slot=b.e.seat!.slots.find(s=>s.id===r.seat)!
      const i=Number(r.id.split('.').at(-1))%2
      this.pose(this.actor(i+1),r.id,v,b,dt,state.tick,r.progress,r.leaving,slot)
    }
  }
  private pose(a:Model,id:string,v:Vehicle,b:Binding,dt:number,tick:number,progress:number,leaving:boolean,
    slot?:NonNullable<Entity['seat']>['slots'][number]){
    const s=b.e.ride!,mesh=b.mesh,root=a.root
    root.name=id;root.visible=true
    const cushion=slot?vadd(slot.at,s.offset):s.seat,height=slot?.height??s.seat[1]-.345
    const dock:Vec=[cushion[0],cushion[1]-height,cushion[2]],side=slot?1:-1
    const via=slot?vadd(slot.entry!,s.offset):s.cabin!.entry[0]
    const walk=vadd(via,[side*.93,0,leaving?1.12:-.92])
    const yaw=slot?.yaw??0,initialYaw=Math.atan2(walk[0]-via[0],walk[2]-via[2])
    const pose=transferSample({kind:'sit',passenger:true,walk,via,dock,host:b.e.id,id,side,yaw,
      index:0,duration:211,reversing:false,initialPitch:0,initialYaw},progress)
    const driving=!slot&&progress===1,angle=wave(v.yaw+pose.body)
    root.position.fromArray(driving?[s.seat[0],0,s.seat[2]]:pose.p).applyQuaternion(mesh.quaternion).add(mesh.position)
    root.rotation.set(driving?v.pitch:0,angle,driving?v.roll:0,'YXZ')
    const local=(p:Vec):Vec=>new Vector3(...delta(p,pose.p)).applyAxisAngle(new Vector3(0,1,0),-pose.body).toArray()
    const tilt=clamp((progress-.87)/.13)
    const action=driving?'ride':pose.stage?'sit':'free'
    a.update({dt,time:tick/HZ,action,contact:driving?1:pose.dock,side,
      speed:driving?v.speed:pose.stage?0:(leaving?-1:1)*1.45,strafe:0,vertical:0,grounded:true,
      steer:driving?v.steer:0,charge:0,release:0,pitch:0,held:null,carry:null,yaw:angle,
      looking:driving?v.steer*.5:Math.sin(tick/HZ*.83)*.18*tilt,
      ride:driving?controls(mesh,s,v):null,
      transfer:pose.stage&&progress<1?{via:local(via),dock:local(dock),stage:pose.stage}:undefined,
      sitting:action==='sit'?{height,depth:slot?.depth??.415,yaw:Math.sin(tick/HZ*.83)*.18*tilt,
        passengerTurn:progress<1?wave(yaw-pose.body):undefined}:undefined})
  }
  dispose(){
    for(const a of this.people.values()){a.root.removeFromParent();a.dispose()}
    this.people.clear()
  }
}
