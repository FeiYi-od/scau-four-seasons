// SPDX-License-Identifier: MIT
import R from '@dimforge/rapier3d-compat'
import type {Entity,Quat,Vec} from '../content/schema'
import {delta,norm,rot,vadd,xyz,zero} from '../kernel/math'
import type {World} from '../kernel/world'
import {rotateBy} from './handPose'
import {forkPoint} from './riding'

type Ride=NonNullable<Entity['ride']>
type Piece={centre:Vec;shape:R.Shape;rotation?:Quat}
const identity:Quat=[0,0,0,1]
const block=(centre:Vec,x:number,y:number,z:number):Piece=>({centre,shape:new R.Cuboid(x,y,z)})
const cylinder=(a:Vec,b:Vec,r:number):Piece=>{
  const d=delta(b,a),l=norm(d),q:Quat=[d[2],0,-d[0],l+d[1]],scale=Math.hypot(...q)
  return {centre:vadd(a,d,.5),shape:new R.Cylinder(l*.5,r),rotation:scale<.00001?identity:q.map(x=>x/scale) as Quat}
}

// Correspond to the tapered moulding, lip and cap in vehicle/collection.
// The towing box deliberately contains extra space around the handles.
function binPieces():Piece[]{
  const points:number[]=[]
  for(const y of [-.47,.47])for(const x of [-.275,.275])for(const z of [-.28,.28]){
    const scale=.9+.198*y
    points.push(x*scale,y,z*scale)
  }
  return [{centre:[0,-.023,0],shape:new R.ConvexPolyhedron(new Float32Array(points))},
    block([0,.379,0],.2815,.054,.289),block([0,.452,0],.291,.04,.30)]
}
const bin=binPieces()

// Keep the space between the steering column and the saddle open. In
// particular, the width of a handlebar is not the width of the battery.
const frames=new WeakMap<Ride,{steer:number;parts:Piece[]}>()
function frame(s:Ride,steer:number){
  const cached=frames.get(s)
  if(cached&&cached.steer===steer)return cached.parts
  const parts:Piece[]=[],seat=s.seat,foot=s.foot
  const fork=(p:Vec)=>forkPoint(s,p,steer)
  const front=fork(s.frontHub??[0,s.wheelRadius,-s.wheelbase/2])
  const rear=s.rearHub??[0,s.wheelRadius,s.wheelbase/2] as Vec
  const wheel=(c:Vec,r:number,width:number)=>{
    parts.push(cylinder(vadd(c,[-width,0,0]),vadd(c,[width,0,0]),r))
  }
  wheel(front,s.frontRadius??s.wheelRadius,s.tyres?s.tyres[0].width*.5:s.pedals?.021:.05)
  wheel(rear,s.wheelRadius,s.tyres?s.tyres[1].width*.5:s.pedals?.021:.05)
  const grip=(side:number)=>fork([side*Math.abs(s.grip[0]),s.grip[1],s.grip[2]])
  const column=fork([0,s.grip[1],s.grip[2]])
  parts.push(cylinder(grip(-1),grip(1),.026),cylinder(front,column,s.pedals?.026:.059))
  if(s.basket){
    const {floor,height,rim}=s.basket
    parts.push(block(fork(vadd(floor,[0,height*.5,0])),rim[0]*.47,height*.5,rim[1]*.47))
  }
  if(s.pedals){
    const crank=s.pedals.pivot
    parts.push(cylinder(crank,seat,.028),cylinder(crank,rear,.028),
      cylinder(crank,vadd(front,delta(column,front),.65),.036),block(vadd(seat,[0,-.031,0]),.079,.031,.112))
  }else{
    const base=Math.max(.16,foot[1]-.025),h=Math.max(.08,(seat[1]-base-.123)*.5)
    const z=seat[2]
    parts.push(block([0,base,foot[2]],.115,.043,.201),
      block([0,base+h,z],.136,h,.149),block([0,seat[1]-.058,z],.121,.054,.156))
  }
  for(const part of parts)part.centre=delta(part.centre,s.offset)
  frames.set(s,{steer,parts})
  return parts
}

export function bikeAim(w:World,id:string,s:Ride,at:Vec){
  if(w.state.vehicles[id]?.fall)return at
  const point=vadd(s.seat,[0,s.pedals?-.03:-.115,0])
  return vadd(at,rotateBy(delta(point,s.offset),w.physics.q(id)))
}

// Ask the ordinary scene cast for the next broad hit. If a narrow part is
// further away, check for a different obstacle in the intervening space.
export function strikeCast(w:World,from:Vec,to:Vec,r:number,ignore:string[]){
  const p=w.physics,d=delta(to,from),length=norm(d)
  let best:{id:string;distance:number}|null=null
  let skip=ignore
  for(;;){
    const hit=p.cast(from,to,r,skip)
    if(!hit||best&&hit.distance>=best.distance)return best
    const {id}=hit,s=w.defs.get(id)?.ride
    const parts=p.wheelieBins.has(id)?bin:
      s&&!s.cabin&&!s.cart?frame(s,w.state.vehicles[id]?.steer??0):undefined
    if(!parts)return hit
    skip=[...skip,id]
    const [x,y,z,a]=p.q(id),inv:Quat=[-x,-y,-z,a]
    const origin=xyz(rotateBy(delta(from,p.p(id)),inv)),velocity=xyz(rotateBy(d,inv))
    const ball=new R.Ball(r)
    for(const part of parts){
      const cast=ball.castShape(origin,rot(identity),velocity,part.shape,xyz(part.centre),rot(part.rotation??identity),xyz(zero()),0,1,true)
      if(cast&&(!best||cast.time_of_impact*length<best.distance))best={id,distance:cast.time_of_impact*length}
    }
  }
}
