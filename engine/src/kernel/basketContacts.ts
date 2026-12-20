// SPDX-License-Identifier: MIT
import R from '@dimforge/rapier3d-compat'
import type {Entity,Vec} from '../content/schema'
import type {Vehicle} from './protocol'
import type {Physics} from './physics'
import {basketLoad,basketPlates,basketPoint,basketRotation} from '../systems/basket'
import {dist,euler,rot,vec,xyz} from './math'

type Rack={
  host:Entity;steering:R.RigidBody;primary:R.Collider;groups:number
  frame:R.Collider[];panels:R.Collider[];tick:number
}

/** A player, wall or road still uses the ordinary chassis. Portable
 * rigid bodies can enter the opening. They see a stepped frame and five
 * moving surfaces instead of a full box or scripted attachment to a car.
 * The derivative shapes live only within reach of a loose object. */
export class BasketContacts{
  private readonly beds=new Map<string,Entity>()
  private readonly racks=new Map<string,Rack>()
  private revision=0
  private available=false
  constructor(private p:Physics,private names:Map<number,string>,
    private kinematic:R.RigidBody[],private items:number){}
  register(e:Entity){
    if(!e.ride?.basket)return
    if(e.ride.cabin)this.beds.set(e.id,e)
    else this.available=true
  }
  get active(){return this.racks.size+this.beds.size}
  frame(id:string){return this.racks.get(id)?.frame??this.p.sections(id)}
  private add(host:Entity,v:Vehicle,base:Vec){
    const {world}=this.p,s=host.ride!,b=s.basket!,o=this.p.object(host.id)
    if(host.body?.shape!=='box')throw Error('invalid-basket-frame')
    const primary=o.collider(0),groups=primary.collisionGroups()
    primary.setCollisionGroups(groups&~this.items)
    const position=basketPoint(s,v,base)
    const steering=world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased()
      .setTranslation(...position).setRotation(rot(basketRotation(s,v))))
    this.kinematic.push(steering)
    const make=(parent:R.RigidBody,size:Vec,pos:Vec,angle:Vec=[0,0,0])=>{
      const desc=R.ColliderDesc.cuboid(size[0]*.5,size[1]*.5,size[2]*.5)
        .setTranslation(...pos).setRotation(rot(euler(angle))).setFriction(.61)
        .setRestitution(.12).setRestitutionCombineRule(R.CoefficientCombineRule.Min)
        .setDensity(0).setCollisionGroups((64<<16)|this.items)
      const c=world.createCollider(desc,parent)
      this.names.set(c.handle,host.id)
      return c
    }
    const [w,h,l]=host.body.size
    const cut=Math.min(0,b.floor[2]+b.rim[1]*.5-s.offset[2]+.056)
    const low=Math.max(.015,b.floor[1]-s.offset[1]+h*.5-.034)
    const frame=s.cart?[
      // The rigid tray spans both halves of the cart. A full-height
      // rear wall, appropriate under a saddle, would seal its back half.
      make(o,[w,low,l],[0,(low-h)*.5,0]),
      make(o,[w,.032,.032],[0,s.grip[1]-s.offset[1],s.grip[2]-s.offset[2]]),
      ...[-1,1].map(side=>make(o,[.021,s.grip[1]-low,.025],
        [side*(w*.5-.036),(s.grip[1]+low-h)*.5,s.grip[2]-s.offset[2]-.076]))
    ]:[
      make(o,[w,h,l*.5-cut],[0,0,(cut+l*.5)*.5]),
      make(o,[w,low,l*.5+cut],[0,(low-h)*.5,(cut-l*.5)*.5])
    ]
    const panels=basketPlates(b).map(q=>make(steering,q.size,q.p,q.angle))
    const r={host,primary,groups,steering,frame,panels,tick:this.revision}
    this.racks.set(host.id,r)
    return r
  }
  remove(id:string){
    const r=this.racks.get(id)
    if(!r)return
    const w=this.p.world
    r.primary.setCollisionGroups(r.groups)
    for(const c of r.frame){this.names.delete(c.handle);w.removeCollider(c,false)}
    for(const c of r.panels)this.names.delete(c.handle)
    w.removeRigidBody(r.steering)
    const i=this.kinematic.indexOf(r.steering)
    if(i>=0)this.kinematic.splice(i,1)
    this.racks.delete(id)
  }
  observe(vehicles:Record<string,Vehicle>,loads:Map<string,string>){
    loads.clear()
    for(const [key,host] of this.beds)for(const id of basketLoad(this.p,host,vehicles[key]))loads.set(id,key)
    for(const {host} of this.racks.values()){
      if(vehicles[host.id].cartSeat)continue
      for(const id of basketLoad(this.p,host,vehicles[host.id]))loads.set(id,host.id)
    }
  }
  reset(vehicles:Record<string,Vehicle>){
    for(const id of this.racks.keys())this.remove(id)
    this.sync(vehicles)
  }
  sync(vehicles:Record<string,Vehicle>){
    if(!this.available)return
    const p=this.p
    this.revision++
    for(const id of p.dynamic){
      const {body:o,radius}=p.looseBounds(id)
      if(!o.isDynamic())continue
      const point=vec(o.translation())
      for(const e of p.fleet.near(point,1.81+radius)){
        const s=e.ride!
        // A detached frame already has a convex basket rim. Rebuilding
        // its upright rack would silently add a second body and inertia.
        if(!s.basket||s.cabin||vehicles[e.id].fall)continue
        // A seated player occupies the aperture. Loose items now see
        // the original solid hull instead of entering through the hips.
        if(vehicles[e.id].cartSeat){this.remove(e.id);continue}
        const v=vehicles[e.id],host=p.object(e.id),base=vec(host.nextTranslation())
        const next=basketPoint(s,v,base),r=this.racks.get(e.id)??this.add(e,v,base)
        const from=vec(r.steering.translation())
        if(r.tick!==this.revision){
          r.steering.setNextKinematicTranslation(xyz(next))
          r.steering.setNextKinematicRotation(rot(basketRotation(s,v)))
          r.tick=this.revision
        }
        if(dist(point,from)<.43+radius&&dist(from,next)>.019)p.refineContact(dist(from,next),radius)
      }
    }
    for(const [id,r] of this.racks)if(this.revision-r.tick>2)this.remove(id)
  }
}
