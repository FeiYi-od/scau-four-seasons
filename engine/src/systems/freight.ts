// SPDX-License-Identifier: MIT
import type {Entity,Vec} from '../content/schema'
import type {World} from '../kernel/world'
import {basketPair,parcelSize} from '../content/basket'
import {delta,dist,dot,forward,norm,plane,vadd} from '../kernel/math'
import {basketLoad,basketPoint,basketRotation} from './basket'
import {rotateBy} from './handPose'

/** The handle is at the rear edge. Its zone moves with the vehicle;
 * neither the player's eyes nor the hand can operate it through walls. */
export function tailFocus(w:World,id?:string){
  const a=w.actor
  if(a.riding||a.seated||a.transition||a.righting||a.loading)return
  for(const e of w.physics.fleet.near(a.p,3.5)){
    const b=e.ride!.basket
    if(!b?.tailgate||id&&e.id!==id)continue
    const v=w.state.vehicles[e.id]
    if(Math.abs(v.speed)>.25)continue
    const floor=basketPoint(e.ride!,v,w.position(e.id))
    const q=basketRotation(e.ride!,v),along=rotateBy([0,0,1],q)
    if(dot(delta(a.p,floor),along)<b.base[1]*.5-.24)continue
    const grip=vadd(floor,rotateBy([0,b.height*.77,b.base[1]*.5],q))
    const hand=vadd(a.p,[0,1.07,0])
    if(dist(hand,grip)>1.48||dot(delta(grip,a.p),forward(a.yaw))<.33*plane(grip,a.p)||
       w.physics.cast(hand,grip,.018,['player',e.id,a.held??'']))continue
    return {id:e.id,name:'尾板',open:!v.tail?.open}
  }
}

export type Loading={host:string;item:string;at:number;board:boolean;cause:number;phase:'lift'|'over'|'wait'}

/** Find an opening from the nearest edge, in the actual chassis frame.
 * Search from the caller's side, not from a fixed corner of the vehicle.
 * No preallocated inventory slots. A second bag needs physical clearance. */
export function loadingSlot(w:World,e:Entity,item:Entity){
  const s=e.ride!,b=s.basket!
  const v=w.state.vehicles[e.id],p=w.physics,o=p.object(item.id)
  if(v.fall||v.cartSeat||Math.abs(v.speed)>.32||!basketPair(e,item))return
  const at=w.position(e.id),a=w.actor,box=parcelSize(item),r=item.body?.shape==='ball'?item.body.radius:0
  const [hw,hh,hl]=box?box.map(k=>.5*k):[r,r,r]
  const q=basketRotation(s,v),up=rotateBy([0,1,0],q)
  const base=basketPoint(s,v,at),offset=delta(a.p,base)
  const d=plane(a.p,base)
  if(d>Math.hypot(...b.rim)/2+1.55||base[1]-a.p[1]>1.49||base[1]<a.p[1]-.31)return
  const multi=!!(s.cabin||s.cart),width=multi?Math.max(0,b.base[0]/2-hw-.043):0,length=multi?Math.max(0,b.base[1]/2-hl-.049):0
  if(!multi&&basketLoad(p,e,v).length)return
  const side=dot(offset,rotateBy([1,0,0],q)),along=dot(offset,rotateBy([0,0,1],q))
  const corners=(n:number,delta:number)=>n>0?[Math.sign(delta)*n,0,-Math.sign(delta||1)*n]:[0]
  const ignore=['player',item.id,e.id],shape=o.collider(0).shape
  let best:{target:Vec;distance:number;up:Vec;lift:number}|undefined
  for(const x of corners(width,side))for(const z of corners(length,along)){
    const seat=vadd(base,rotateBy([x,hh+.009,z],q))
    const distance=plane(a.p,seat)
    if(distance>(s.cabin?1.36:s.cart?1.18:1.26)||best&&distance>=best.distance)continue
    // A floor contact cannot push an existing item aside. Check both the
    // touchdown and the entry column before offering the placement.
    const lift=b.height+(s.cabin&&along<-length?.37:.088)
    const target=vadd(seat,up,lift)
    if(target[1]>a.p[1]+1.74||p.blocked(seat,shape,ignore,q)||
       p.blocked(vadd(seat,up,hh),shape,ignore,q)||
       p.cast(vadd(a.p,[0,1.32,0]),target,.045,ignore)||
       p.cast(target,seat,Math.min(hw,hh,hl),ignore))continue
    best={target,distance,up,lift}
  }
  return best
}

export function loadTarget(w:World,id?:string,attempt=false){
  const a=w.actor
  if(!a.held||a.riding||a.seated||a.transition||a.righting||a.water?.swimming||a.charge||!a.grounded)return
  const item=w.defs.get(a.held)!
  let result:{host:Entity;board:boolean;distance:number}|undefined
  for(const host of w.physics.fleet.near(a.p,3.2)){
    const s=host.ride!
    if(!s.basket||id&&host.id!==id||!id&&s.cart||!basketPair(host,item))continue
    const v=w.state.vehicles[host.id],at=w.position(host.id)
    const d=delta(at,a.p),reach=plane(a.p,at)
    if(!id&&dot(d,forward(a.yaw))<-.12*reach)continue
    const q=basketRotation(s,v),ahead=dot(d,rotateBy([0,0,1],q))
    const board=!s.cart&&(s.cabin?ahead>-.12:ahead<.32)
    if(attempt){
      // Aiming at a reachable opening is a placement request even when
      // that opening is full or obstructed. Never silently drop a parcel.
      if(!s.cabin&&(!board||a.pitch<-.31)||v.fall||Math.abs(v.speed)>.32)continue
      const floor=basketPoint(s,v,at),off=delta(a.p,floor)
      const dx=Math.abs(dot(off,rotateBy([1,0,0],q)))-s.basket.base[0]/2
      const dz=Math.abs(dot(off,rotateBy([0,0,1],q)))-s.basket.base[1]/2
      const distance=Math.hypot(Math.max(0,dx),Math.max(0,dz))
      if(distance<1.17&&Math.abs(off[1])<=1.5)return {host,board,distance}
      continue
    }
    const slot=loadingSlot(w,host,item)
    if(!slot||result&&result.distance<=slot.distance)continue
    if(!id&&!s.cabin&&(!board||a.pitch<-.31))continue
    result={host,board,distance:slot.distance}
  }
  return result
}

/** The item always remains a simulated body. The grip first lifts clear
 * of the rail, then crosses the aperture. Release only once stable above it.
 * The player's own action can interrupt either part. */
export function loadingGuide(w:World,item:Entity){
  const f=w.actor.loading
  if(!f||f.item!==item.id||f.phase==='wait')return
  const host=w.defs.get(f.host)!,slot=loadingSlot(w,host,item)
  if(!slot)return
  const point=w.position(item.id),from=delta(slot.target,point)
  const target=f.phase==='lift'?vadd(point,slot.up,Math.max(0,dot(from,slot.up))):slot.target
  const q=basketRotation(host.ride!,w.state.vehicles[f.host])
  const inside=dist(point,target)<.028&&norm(w.physics.velocity(item.id))<.17
  return {host,target,q,inside,withdraw:false}
}
