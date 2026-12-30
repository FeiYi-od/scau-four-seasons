// SPDX-License-Identifier: MIT
import type {Vector3} from 'three'
import type {Vec} from '../../content/schema'
import {stairs} from '../../kernel/stairs'
import type {World} from '../../kernel/world'
import {sandSupport} from '../../systems/sandFooting'

export interface FootSurface {
  /** Toe contact inset from the legacy rigid shoe, in rig metres. */
  toeInset?:number
  /** Ascent of the actor origin since the previous rendered pose. */
  rise:number
  /** Metres above the actor origin at a body-local horizontal point. */
  height:(x:number,z:number)=>number|undefined
  /** Root motion in this frame's coordinates. Discontinuities drop history. */
  motion?:{x:number;z:number;yaw:number;reset:boolean}
}

/** Read-only adapter. The KCC glides up regular stair runs, but soles need
 * the individual treads that loose objects use. Never page in terrain or
 * change the collision groups to sample an animation. */
export class Footing implements FootSurface {
  private ramps:string[]
  private p:Vec=[0,0,0]
  private heading=0
  private c=1
  private s=0
  rise=0
  readonly motion={x:0,z:0,yaw:0,reset:false}
  constructor(private readonly world:World){
    this.ramps=stairs(world.def.entities).map(r=>r.id)
  }
  frame(p:Vec,yaw:number,d:Vec){
    this.p=p
    this.c=Math.cos(yaw);this.s=Math.sin(yaw)
    this.rise=d[1]
    const m=this.motion,turn=yaw-this.heading
    m.x=this.c*d[0]-this.s*d[2]
    m.z=this.s*d[0]+this.c*d[2]
    m.yaw=Math.atan2(Math.sin(turn),Math.cos(turn))
    m.reset=Math.hypot(...d)>.68||Math.abs(d[1])>.38||Math.abs(m.yaw)>.72
    this.heading=yaw
    return this
  }
  height=(x:number,z:number)=>{
    const [u,y,v]=this.p
    const at:Vec=[u+this.c*x+this.s*z,y,v-this.s*x+this.c*z]
    const p=this.world.physics
    let hit=p.support(at,.375,.46,this.ramps)
    if(!hit||hit.y<y-.18){
      const moving=p.footprint(at,this.world.actor.held)
      if(moving&&!this.ramps.includes(moving.id)&&(!hit||moving.y>hit.y))hit=moving
    }
    return hit?(sandSupport(this.world,at,hit)?.height??hit.y)-y:undefined
  }
}

const clamp=(n:number,a:number,b:number)=>Math.min(b,Math.max(a,n))
const smooth=(n:number)=>{const u=clamp(n,0,1);return u*u*(3-2*u)}
// Foot-local support hull in metres, rounded outwards from the sole
// vertices. A small allowance includes the upper rim of a pitched toe.
const toe=-.236,heel=.054,inner=-.068,outer=.051

export function soleHeight(height:number,pitch:number){
  const s=Math.sin(pitch),c=Math.cos(pitch)
  // Rounded shoe profile. At heel strike the floor touches the heel
  // around 43 mm behind the ankle, before the upper rim of the shoe.
  const flat=height*c+Math.max(.057*s,-.216*s)
  const rolled=Math.max((height-.002)*c+Math.max(.043*s,-.228*s),(height-.010)*c-.232*s)
  return flat+smooth((Math.abs(s)-.069)/.129)*(rolled-flat)
}

/** Roll around the bearing patch even on the flat reference plane. The
 * brake needs the resulting ankle position before the surface is sampled. */
export function rollSole(ankle:Vector3,height:number,bearing:number,pitch:number,weight=1){
  const s=Math.sin(pitch),c=Math.cos(pitch)
  const swing=Math.max(0,ankle.y-soleHeight(height,pitch))
  const pivot=pitch<0?toe:heel
  const rocker=(1-smooth(swing/.13))*(pivot*(1-c)+height*s)
  // The pivot is only meaningful once the toe or heel has taken weight.
  const offset=weight*rocker*smooth((Math.abs(s)-.013)/.073)
  ankle.x+=Math.sin(bearing)*offset;ankle.z+=Math.cos(bearing)*offset
}

/** A contact belongs to the rendered leg. Physics still owns the root.
 * Angles are the supporting surface in body-local YXZ order. */
export class SoleMotion {
  readonly contact={valid:false,x:0,y:0,z:0,heading:0,pitch:0,roll:0,clearance:0}
  private tilt=0
  private bank=0
  private offset=0
  private x=0
  private z=0
  clear(){
    this.contact.valid=false
    this.tilt=this.bank=this.offset=0
  }

  foot(surface:FootSurface|undefined,dt:number,ankle:Vector3,leg:number,height:number,bearing:number,pitch:number){
    const support=this.contact
    if(!surface){
      this.clear()
      return {pitch,roll:0}
    }
    const {height:probe,rise,motion}=surface
    if(motion?.reset)this.clear()
    const history=support.valid
    const ct=Math.cos(bearing),st=Math.sin(bearing)
    const base=soleHeight(height,pitch)
    const swing=Math.max(0,ankle.y-base)
    const cr=Math.cos(this.bank),sr=Math.sin(this.bank)
    const cp=Math.cos(pitch+this.tilt),sp=Math.sin(pitch+this.tilt)
    const sample=(x:number,z:number)=>{
      const u=x*cr+height*sr,v=z*cp+sp*(x*sr-height*cr)+Math.min(sp,0)*(z===toe?.037:0)
      return probe(ankle.x+ct*u+st*v,ankle.z-st*u+ct*v)
    }
    const tip=sample(-leg*.021,toe),back=sample(0,heel)
    const ball=sample(leg*inner,-.175),edge=sample(leg*outer,-.175)
    const cross=ball!=null&&edge!=null?(edge-ball)*leg/(outer-inner):0
    const along=tip!=null&&back!=null?tip-back+.021*leg*cross:0
    const gradient=along/((heel-toe)*Math.max(.68,cp))
    const planar=Math.abs(along)<.13&&Math.abs(cross)<.59
      &&(ball==null||back==null||Math.abs(ball-back-.229*gradient*cp-leg*inner*cross)<.031)
    const incline=planar?Math.atan(gradient):0
    const bank=planar?clamp(Math.atan(cross),-.272,.272):0
    const blend=history?1-Math.exp(-dt*45):1
    this.tilt+=(incline-this.tilt)*blend
    this.bank+=(bank-this.bank)*blend
    const angle=pitch+this.tilt,roll=this.bank
    const c=Math.cos(angle),s=Math.sin(angle)
    const bottom=(h:number|undefined,x:number,z:number)=>
      h==null?-Infinity:h+height*c*Math.cos(roll)+z*s-x*c*Math.sin(roll)
    let minimum=Math.max(bottom(tip,-leg*.021,toe),bottom(back,0,heel),
      bottom(ball,leg*inner,-.175),bottom(edge,leg*outer,-.175))
    if(planar&&tip!=null&&back!=null){
      // Keep the wider probes at ledges. On a continuous support plane
      // account for the actual contact arc relative to that plane.
      minimum+=base-height*Math.cos(pitch)-Math.max(heel*Math.sin(pitch),toe*Math.sin(pitch))
    }
    if(!planar&&tip!=null&&back!=null&&Math.abs(tip-back)>.06&&(tip-back)*s>0){
      // A pitched shoe can overhang a riser. Resolve the part of the
      // high tread that actually supports it, including the inner edge.
      let low=tip<back?toe:heel,high=tip<back?heel:toe
      const top=Math.max(tip,back)
      for(let i=0;i<4;i++){
        const z=(low+high)*.5,h=sample(0,z)
        if(h!=null&&h>top-.034)high=z
        else low=z
      }
      minimum=Math.max(minimum,bottom(top,0,low))
    }
    // A rounded toe stops supporting the body short of the tip. Preserve
    // the actual pitch and the stair probes; only shift the bearing patch
    // on a continuous walkable surface, never across a riser.
    if(surface.toeInset&&planar&&pitch<0)minimum-=surface.toeInset*Math.min(.28,-Math.sin(pitch))
    const valid=Number.isFinite(minimum)
    let target=valid?minimum-base+.003:0
    if(history&&motion&&dt>0){
      const cy=Math.cos(motion.yaw),sy=Math.sin(motion.yaw)
      const dx=ankle.x+motion.x-this.x*cy+this.z*sy
      const dz=ankle.z+motion.z-this.z*cy-this.x*sy
      const speed=Math.hypot(dx,dz)/dt
      if(speed>.35){
        // Probe in the moving shoe's direction, also during a retreat.
        const u=(ct*dx-st*dz)/(speed*dt),v=(st*dx+ct*dz)/(speed*dt)
        const ahead=clamp(.069*speed,.04,.28)
        const x=u*ahead+(u>0?.042:-.046)*Math.abs(u)
        const z=v*ahead+(-.091+.145*clamp(v/.46,-1,1))*c-height*s
        const high=probe(ankle.x+ct*x+st*z,ankle.z-st*x+ct*z)
        if(high!==undefined&&high-target>.06)target+=.896*clamp(high-target-.82*swing,0,.233)
      }
    }
    this.x=ankle.x;this.z=ankle.z
    target=clamp(target,-.31,.365)
    if(history)this.offset-=rise
    const follow=history?1-Math.exp(-dt*32):1
    const fall=history?1.89*dt+.48*Math.hypot(motion?.x??0,motion?.z??0):Infinity
    this.offset=Math.max(minimum+.003-ankle.y,this.offset+Math.max(-fall,(target-this.offset)*follow))
    ankle.y+=this.offset
    support.valid=valid
    const high=Math.max(tip??-1,back??-1,ball??-1,edge??-1)
    // Place the shadow over the bearing patch, including a toe or a heel
    // resting on the edge of a single tread.
    let x=0,z=-.092
    if(!planar||back==null){
      if(back===high)z=heel
      else if(tip===high){x=-leg*.021;z=toe}
      else{x=leg*(ball===high?inner:outer);z=-.175}
    }
    const u=x*cr+height*sr,v=z*cp+sp*(x*sr-height*cr)
    support.x=ankle.x+ct*u+st*v
    support.z=ankle.z-st*u+ct*v
    support.y=planar&&back!=null?back+.146*gradient*cp:high
    support.heading=bearing
    support.pitch=incline
    support.roll=bank
    support.clearance=valid?Math.max(0,ankle.y-minimum):0
    return {pitch:angle,roll}
  }
}

/** A leading leg can discover a lower tread well before the capsule
 * arrives. Lower the hips ahead of the contact and share that travel
 * between both thighs instead of jerking the head with one ankle. */
export class FootBalance {
  readonly span=[0,0]
  private drop=0
  solve(surface:FootSurface|undefined,dt:number,hip:Vector3,feet:Vector3[],soles:readonly SoleMotion[]){
    if(!surface||surface.motion?.reset)this.drop=0
    let needed=0
    for(let i=0;i<2;i++){
      const c=soles[i].contact
      if(c.valid)needed=Math.max(needed,hip.y-feet[i].y-this.span[i],(-c.y-.043)*.45)
    }
    const target=Math.min(.111,needed)
    if(surface){
      this.drop+=clamp(target-this.drop,-dt*.83,dt*1.22)
      hip.y-=this.drop
      for(let i=0;i<2;i++){
        const c=soles[i].contact
        if(!c.valid)continue
        const extra=Math.max(0,hip.y-this.span[i]-feet[i].y)
        c.clearance+=extra
        feet[i].y+=extra
      }
    }
  }
}
