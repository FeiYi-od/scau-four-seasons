// SPDX-License-Identifier: MIT
import {attacks,localPoint,worldPoint,type Field} from '../../content/pitch'
import type {Vec} from '../../content/schema'
import {look,plane,vadd,wave,yawQ,zero} from '../../kernel/math'
import {rest} from '../../kernel/protocol'
import type {World} from '../../kernel/world'
import {face} from '../facing'
import type {Match,Roster,Runner,Side,TeamRole} from './state'

/** Find a real patch of turf. A bike left on a starting mark stays
 * parked. Pick a neighbouring mark instead of moving or deleting it. */
export function turf(w:World,g:Roster,pt:Vec,used:Vec[],radius=2.5,accept?:(v:Vec)=>boolean){
  const p=w.physics,f=g.field
  for(let k=0;k<=radius;k+=.8){
    const count=k?10:1
    for(let i=0;i<count;i++){
      const a=i*2*Math.PI/count
      const v:Vec=[pt[0]+Math.cos(a)*k,0,pt[2]+Math.sin(a)*k]
      if(accept&&!accept(v)||used.some(other=>plane(other,v)<.74))continue
      const world=worldPoint(f,v)
      p.ensure(world)
      const level=p.support(world,.48,.67,g.ignore)
      if(!level||Math.abs(level.y-f.p[1])>.36)continue
      world[1]=level.y+.016
      if(!p.canStand(world,f.pitch.ball,0,g.ignore))continue
      return localPoint(f,world)
    }
  }
}
function mark(f:Field,team:Side,role:TeamRole,serve:Side):Vec{
  const x=f.pitch.width/2,z=f.pitch.length/2,d=-attacks(team)
  if(role==='keeper')return [0,0,d*(z-3.5)]
  if(role==='back')return [-d*x*.067,0,d*z*.49]
  if(role==='forward')return [0,0,team===serve?.83*d:9.45*d]
  return [(role==='left'?-1:1)*x*.47,0,(team===serve?.1:.22)*z*d]
}
export function ballAt(w:World,g:Roster,spot:Vec){
  const f=g.field,p=w.physics,pt=worldPoint(f,spot)
  p.ensure(pt)
  const floor=p.support(pt,.42,.73,g.ignore)
  pt[1]=(floor?.y??f.p[1])+g.radius+.004
  p.warp(f.pitch.ball,pt)
}
export function form(w:World,g:Roster,m:Match,huddle=false){
  const f=g.field,p=w.physics,a=w.actor,angle=f.yaw??0
  const center=turf(w,g,zero(),[],2)
  if(!center)return false
  const occupied=[center]
  const home=turf(w,g,huddle?[0,0,3.2]:m.serve===0?vadd(center,[-.135,0,.88]):mark(f,0,'forward',m.serve),occupied)
  if(!home)return false
  occupied.push(home)
  const list:Runner[]=[]
  let homeIndex=0,awayIndex=0
  const host=g.host??g.players[0]
  for(const {id,footballer:{team,role}} of g.players){
    // Friends in a loose arc face the player. The other side has its
    // own conversation in the background. No separate cut-scene actors.
    const withHost=team===host.footballer.team
    const markAt:Vec=role==='forward'&&m.serve===1?vadd(center,[.135,0,-.88]):mark(f,team,role,m.serve)
    let rendezvous=markAt
    if(huddle){
      const n=withHost?homeIndex++:awayIndex++
      const arc=withHost?n*1.56+1.1:n*1.254
      rendezvous=id===host.id?[.53,0,.84]:withHost?[1.89*Math.cos(arc),0,1.69+1.19*Math.sin(arc)]:
        [-4.2+1.4*Math.cos(arc),0,-5.2+1.35*Math.sin(arc)]
    }
    const foot=turf(w,g,rendezvous,occupied,4.2)
    if(!foot)return false
    occupied.push(foot)
    const facing=huddle?look(foot,id===host.id?home:withHost?[0,0,2.18]:[-4.2,0,-5.2]):team?Math.PI:0
    list.push({id,role,team,p:foot,v:zero(),yaw:facing,stride:0,task:'wait',aim:[...foot]})
  }
  // Commit as one transition only after every berth has passed the
  // physics queries. This never destroys custom items on a failed start.
  m.players=list
  m.restart='kickoff';m.spot=center;m.controlAt=w.state.tick
  m.server=m.serve===0?'player':list.find(r=>r.role==='forward')!.id
  delete m.set;delete m.firstTouch;delete m.last;delete m.owner;delete m.called;delete m.outsideSince;delete m.challenge
  delete w.state.footwork;delete a.arrivalAim;delete a.preferred
  a.p=worldPoint(f,home);a.v=zero();a.motion=rest();a.yaw=wave(angle+(huddle?look(home,list.find(r=>r.id===host.id)!.p):0));a.facing=face(a.yaw)
  a.pitch=huddle?-.04:-.19;a.grounded=true;p.place(a.p)
  for(const r of list){
    p.projectResident(r.id,true,undefined,true)
    p.warp(r.id,worldPoint(f,r.p),yawQ(r.yaw+angle))
  }
  ballAt(w,g,center)
  return true
}
