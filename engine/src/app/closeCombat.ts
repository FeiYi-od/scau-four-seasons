// SPDX-License-Identifier: MIT
import {Vector3} from 'three'
import type {World} from '../kernel/world'
import {clamp,wave} from '../kernel/math'
import {HZ} from '../kernel/protocol'
import {canReact} from '../systems/community/impact'
import {feet} from '../systems/community/bound'
import {meleeCooldown} from '../systems/strike'
import {AimTracker,type AimCandidate} from '../vendor/leonida/AimTracker'

const holdTicks=Math.ceil(.17*HZ)
const evadeTicks=Math.ceil(.27*HZ)
type Press={at:number;stamp:number;used:boolean;travel:number}
type Dodge={at:number;x:number;y:number}

/** The mouse gesture owns the stance, never the hit. All physics and saved
 * replays consume normal look / move / melee commands, including a sidestep. */
export class CloseCombat {
  private button?:Press
  private dodge?:Dodge
  private readyAt=0
  private readonly player=new Vector3()
  private readonly forward=new Vector3()
  private readonly tracker=new AimTracker()
  private readonly candidates:AimCandidate[]=[]
  private readonly locked:AimCandidate={id:'',position:new Vector3()}
  private checkAt=0
  private acquireAt=0
  get pressed(){return !!this.button}
  get target(){return this.tracker.target}
  get evading(){return !!this.dodge}
  get guarding(){return !!this.button?.used}
  press(tick:number,stamp:number){
    this.button??={at:tick,stamp,used:false,travel:0}
  }
  drag(dx:number,dy:number){
    if(this.button)this.button.travel+=Math.hypot(dx,dy)
  }
  engage(){if(this.button)this.button.used=true}
  release(tick:number,stamp:number){
    const b=this.button
    const tap=b&&!b.used&&b.travel<7&&tick>=b.at&&tick-b.at<holdTicks&&stamp-b.stamp<170
    this.button=undefined
    this.clearTarget()
    return !!tap
  }
  cancel(){
    this.button=this.dodge=undefined
    this.readyAt=0
    this.clearTarget()
  }
  private clearTarget(){
    this.tracker.clear()
    this.checkAt=this.acquireAt=0
  }
  evade(w:World,x:number,y:number){
    if(!this.button)return false
    this.engage()
    const s=w.state,m=s.melee
    if(this.dodge||s.tick<this.readyAt||m&&s.tick-m.start<meleeCooldown(m.kind))return false
    if(!x&&!y)y=-1
    const scale=1/Math.hypot(x,y)
    this.dodge={at:s.tick,x:x*scale,y:y*scale}
    this.readyAt=s.tick+Math.round(HZ*.51)
    return true
  }
  update(tick:number){
    if(this.button&&tick-this.button.at>=holdTicks)this.engage()
    const d=this.dodge
    if(!d)return
    const u=(tick-d.at)/evadeTicks
    if(u>=1||u<0){this.dodge=undefined;return}
    const effort=.81*(1-clamp((u-.69)/.31))
    return {x:d.x*effort,y:d.y*effort,lean:Math.sin(Math.PI*u),side:d.x,phase:u}
  }

  private visible(w:World,p:AimCandidate){
    const a=w.actor.p,b=p.position
    const hit=w.physics.cast([a[0],a[1]+1.22,a[2]],[b.x,b.y+1.13,b.z],.035,['player',p.id])
    return !hit||hit.id===p.id
  }
  private sample(w:World,id:string,out:AimCandidate,range:number){
    const s=w.state,people=s.social,m=people?.people[id]
    if(!m||!people||Math.abs(m.p[1]-this.player.y)>.74||
      Math.abs(m.p[0]-this.player.x)>range+.46||Math.abs(m.p[2]-this.player.z)>range+.46||
      !w.society.active(id,people)||!canReact(w,id,m))return false
    out.id=id
    out.position.fromArray(feet(m,s.tick))
    const distSq=out.position.distanceToSquared(this.player)
    return distSq>.16&&distSq<=range*range
  }
  private acquire(w:World){
    const pool=this.candidates
    let count=0
    for(const e of w.society.neighbours){
      const c=pool[count]??={id:'',position:new Vector3()}
      if(this.sample(w,e.id,c,5.25))count++
    }
    pool.length=count
    for(let rejected=0;pool.length&&rejected<5;rejected++){
      const closest=this.tracker.findTarget(this.player,this.forward,pool)
      const best=closest&&closest.position.distanceToSquared(this.player)<2.13?closest:
        this.tracker.assist(this.player,this.forward,pool)??closest
      if(!best)break
      if(this.visible(w,best)){
        this.locked.id=best.id
        this.locked.position.copy(best.position)
        return true
      }
      pool.splice(pool.indexOf(best),1)
    }
    return false
  }
  /** Keep the same standing target while strafing. A wall, fall or walking
   * away breaks the lock. No target scan in ordinary campus exploration. */
  bearing(w:World,yaw:number,dt:number){
    if(!this.guarding||!w.state.social)return yaw
    this.player.fromArray(w.actor.p)
    this.forward.set(-Math.sin(yaw),0,-Math.cos(yaw))
    const t=w.state.tick,id=this.tracker.target
    if(id){
      const valid=this.sample(w,id,this.locked,5.8)
      if(!valid||t>=this.checkAt&&!this.visible(w,this.locked)){
        this.clearTarget()
        this.acquireAt=t+Math.ceil(.28*HZ)
        return yaw
      }
      if(t>=this.checkAt)this.checkAt=t+5
    }else{
      if(t<this.acquireAt)return yaw
      this.acquireAt=t+6
      if(!this.acquire(w))return yaw
      this.checkAt=t+5
    }
    const goal=this.tracker.track(this.player,this.locked,dt).yaw
    const error=wave(goal-yaw)
    if(Math.abs(error)<.00012)return goal
    return yaw+clamp(error*(1-Math.exp(-dt*5.6)),-dt*1.24,dt*1.24)
  }
}
