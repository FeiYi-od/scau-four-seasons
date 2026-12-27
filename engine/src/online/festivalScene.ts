// SPDX-License-Identifier: MIT
import * as T from 'three'
import type {Vec} from '../content/schema'
import type {Party} from './party'
import {chairs,festivalSpot,flipTicks,handRadius,line,menu,milkStops,panRadius,seatRadius,stockRadius,stoveReady,supplies,taskSlot,wok} from './festival'
import {chopped,cooler,dairy,pennant,portion,stall,stool,stove} from './festivalProps'
import {clamp} from '../kernel/math'

type Ring=(group:T.Group,p:Vec,r:number,ink:string)=>void
const gold='#ffdf73',mint='#78feb6'
const basic=(color:string)=>new T.MeshBasicMaterial({color,toneMapped:false})
type Palm=(id:string,out:T.Vector3)=>boolean

/** A single holder at a time, sampled from the actual hand, and a short
 * hand-to-hand arc. Kitchen servings are independent of room parcels. */
export class FestivalScene{
  private bottle?:T.Mesh
  private last=-1
  private passedAt=-1
  private origin=new T.Vector3()
  private grip=new T.Vector3()
  private portions:T.Mesh[]=[]
  private fillings:T.Mesh[]=[]
  private stations:T.Group[]=[]
  private stoveLight?:T.Group
  private steam:T.Mesh[]=[]
  private start?:T.Group
  constructor(root:T.Group,s:Party,ring:Ring){
    if(s.kind==='milk'){
      this.bottle=dairy()
      root.add(this.bottle,cooler(milkStops.at(-1)!))
      for(const [i,p] of milkStops.entries()){
        const marker=new T.Group()
        ring(marker,p,handRadius,i===milkStops.length-1?mint:gold)
        marker.add(pennant(p,milkStops[i-1]??festivalSpot('milk',0).p,handRadius+.04))
        root.add(marker);this.stations.push(marker)
      }
    }else if(s.kind==='cook'){
      for(const [k,p] of supplies.entries()){
        root.add(stall(p,k))
        const mark=new T.Group()
        ring(mark,p,stockRadius,gold);this.stations.push(mark);root.add(mark)
      }
      const g=this.stoveLight=new T.Group()
      ring(g,wok,panRadius,mint)
      root.add(stove(wok),g)
      for(const k of menu[s.stage].items){
        const item=portion(k),filling=chopped(k)
        this.portions.push(item);this.fillings.push(filling)
        root.add(item,filling)
      }
      for(let i=0;i<5;i++){
        const dot=new T.Mesh(new T.SphereGeometry(.08,8,6),new T.MeshBasicMaterial({
          color:'#fff7df',transparent:true,depthWrite:false,toneMapped:false
        }))
        this.steam.push(dot);root.add(dot)
      }
    }else{
      this.start=new T.Group();root.add(this.start)
      for(const side of [-1,1]){
        const stripe=new T.Mesh(new T.BoxGeometry(.16,.035,15.4),basic(side<0?'#ffe9aa':mint))
        stripe.position.set(line[0]+1.8*side,line[1]+.063,line[2]);this.start.add(stripe)
      }
      for(const p of chairs){
        root.add(stool(p))
        const lamp=new T.Group()
        ring(lamp,p,seatRadius,mint)
        const arrow=new T.Mesh(new T.ConeGeometry(.253,.345,5),basic(mint))
        arrow.rotation.z=Math.PI;arrow.position.set(p[0],p[1]+1.35,p[2])
        lamp.add(arrow);this.stations.push(lamp);root.add(lamp)
      }
    }
  }
  draw(s:Party,seat:number,now:number,tick:number,palm?:Palm){
    if(this.bottle){
      for(const [i,g] of this.stations.entries())g.visible=i===s.stage
      const carrier=s.carrier!,v=this.grip
      this.bottle.visible=!!palm?.(s.players[carrier],v)
      if(!this.bottle.visible)return
      if(this.last!==carrier){
        this.origin.copy(this.bottle.position)
        this.passedAt=this.last<0||this.origin.distanceTo(v)>4?-1:now
        this.last=carrier
      }
      const t=this.passedAt<0?1:clamp((now-this.passedAt)/330)
      this.bottle.position.lerpVectors(this.origin,v,t)
      this.bottle.position.y+=Math.sin(Math.PI*t)*.39
      this.bottle.rotation.z=Math.sin(Math.PI*t)*.42
    }else if(this.stoveLight){
      const slot=taskSlot(s,seat),dish=menu[s.stage]
      for(const [k,g] of this.stations.entries())g.visible=slot>=0&&dish.items[slot]===k&&!s.stock![slot]
      this.stoveLight.visible=slot<0||s.stock![slot]!==0
      for(const [i,item] of this.portions.entries()){
        const holder=(s.stage*2+i)%s.players.length
        item.visible=s.stock![i]===1&&!!palm?.(s.players[holder],item.position)
        const pieces=this.fillings[i]
        pieces.visible=s.stock![i]===2
        if(!pieces.visible)continue
        const t=s.flipped===undefined?0:clamp((tick-s.flipped-i*2)/(flipTicks*.775))
        const arc=4*t*(1-t),side=i===0?-1:1
        const simmer=stoveReady(s)?Math.sin(tick*.29+i*2)*.016:0
        pieces.position.set(wok[0]+.237*side*Math.cos(t*Math.PI),wok[1]+.964+arc*(.86-.14*i)+simmer,
          wok[2]+arc*.19*side+simmer)
        pieces.rotation.set(t*Math.PI*2,.16*Math.sin(tick*.127)*Number(stoveReady(s)),.111*side*(1-2*t))
      }
      for(const [i,dot] of this.steam.entries()){
        dot.visible=!!stoveReady(s)
        if(!dot.visible)continue
        const t=(now*.0007+i/5)%1
        dot.position.set(wok[0]+Math.sin(i*1.5+t*2)*.26,wok[1]+1.22+t*.89,wok[2]+Math.cos(i)*.16)
        dot.scale.setScalar(.65+t*1.08)
        ;(dot.material as T.MeshBasicMaterial).opacity=.51*(1-t)
      }
    }else if(s.seating){
      const r=s.seating
      this.start!.visible=r.mode==='line'||!r.armed[seat]
      for(const [k,g] of this.stations.entries()){
        const slot=r.lit.indexOf(k)
        g.visible=r.mode==='dash'&&slot>=0&&r.owners[slot]<0
        if(g.visible)g.children.at(-1)!.position.y=chairs[k][1]+1.31+Math.sin(now*.005)*.07
      }
    }
  }
}
