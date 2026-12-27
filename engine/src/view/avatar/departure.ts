// SPDX-License-Identifier: MIT
import {Quaternion,Vector3,type Group} from 'three'
import type {AvatarFrame} from '../avatar'

const clamp=(x:number)=>Math.min(1,Math.max(0,x))
const smooth=(x:number)=>clamp(x)**2*(3-2*clamp(x))

// Only an involuntary separation reaches this pose. Weight leaves the
// handlebar before touchdown. The outside hand then takes the load while
// the trailing leg folds under the hips. Use simulation age so restoring
// the game mid-fall does not repeat the impact.
export function spillPose(f:AvatarFrame){
  const t=f.transfer
  if(t?.tip&&t.rolling!==undefined&&f.action==='ride'){
    const u=1-t.stage
    return {side:f.side??1,arm:smooth((u-.14)/.64),fold:.36*smooth((u-.44)/.56),land:0}
  }
  const a=f.stumble
  if(!a||f.action!=='free'||f.sitting||f.righting||f.water?.swimming)return
  const rise=smooth((a.age-.33)/.65)
  const land=smooth(a.age/.21)*(1-rise)
  return {side:a.side,arm:1-smooth((a.age-.37)/.48),fold:.36*(1-rise)+.64*land,land}
}

/**
 * A moving support cannot be animated as a backwards mount. The outside
 * leg steps off first, the inside foot pushes on the deck, then the first
 * foot carries the body while the support keeps moving. Only the foot
 * contacts are retained here. The controller owns all travel and yaw.
 */
export class Departure {
  active=false
  progress=0
  balance=0
  energy=0
  side=1
  direction=1
  cushion=0
  private time=1
  private plant=new Vector3()
  private trail=new Vector3()
  private local=new Vector3()
  private inverse=new Quaternion()
  private release=0
  private heading=0
  private bearing=0

  advance(f:AvatarFrame,dt:number,root:Group){
    const t=f.transfer
    // A stopped machine under a low roof can also keep the helmet. Both
    // wheels are still, so retain the supported walk-off in that case.
    if(f.action==='ride'&&t?.rolling!==undefined&&t.rolling!==0){
      this.active=true
      this.progress=clamp(1-t.stage)
      this.side=f.side??1
      this.direction=Math.sign(t.rolling)
      this.energy=clamp(Math.abs(t.rolling)/4.9)
      this.balance=smooth((this.progress-.09)/.66)
      this.cushion=smooth((this.progress-.56)/.44)
      this.heading=f.yaw??root.rotation.y
      return
    }
    if(this.active){
      // An obstructed departure runs backwards into the saddle. Only a
      // successful handoff to the ground should leave a footprint.
      this.time=this.progress>.56?0:1
      this.active=false
      this.release=0
      this.balance=this.cushion=0
    }
    if(this.time>=1)return
    this.progress=0
    this.local.copy(this.plant).sub(root.position).applyQuaternion(this.inverse.copy(root.quaternion).invert())
    const yaw=this.heading-(f.yaw??root.rotation.y)
    this.bearing=Math.atan2(Math.sin(yaw),Math.cos(yaw))
    const distance=Math.hypot(this.local.x,this.local.z)
    if(f.action==='ride'||f.sitting||distance>.95)this.time=1
    else this.time=clamp(this.time+dt*(f.grounded?1/.397:7.5))
    this.balance=1-smooth(this.time)
    this.cushion=this.balance*(1+.62*Math.sin(Math.PI*clamp(this.time/.586)))
    // A turn or a held run key can pull the planted foot out of reach.
    // Ease off early, never shifting a loaded sole back to the old place.
    this.release=Math.max(this.release,smooth((this.time-.309)/.691),
      smooth((distance-.325)/.265),smooth((Math.abs(this.bearing)-.20)/.52))
  }

  swing(s:number,ankle:Vector3,rest:Vector3,ground:Vector3,f:AvatarFrame,root:Group){
    const near=s===this.side
    const t=near?smooth((this.progress-.022)/.968):smooth((this.progress-.284)/.70)
    const arc=Math.sin(Math.PI*t)
    // 'ankle' starts at the landing surface in the current actor frame.
    // Reach ahead of the body along the signed coasting velocity.
    const anticipate=Math.min(.145,(1-this.progress)*.54*Math.abs(f.speed))*smooth((this.progress-.76)/.16)
    const ahead=Math.min(.379,.049*Math.abs(f.speed)+anticipate)
    ankle.z+=-.023*s+this.direction*(near?-ahead:.151*this.energy)
    if(near){
      const rise=1-(f.still??0)
      rest.lerp(ground,1-rise)
      rest.y+=Math.sin(rise*Math.PI)*.242
      rest.z-=Math.sin(rise*Math.PI)*.057
    }else ankle.y+=.10*this.energy
    ankle.lerp(rest,1-t)
    ankle.x+=s*arc*(near?.132:.044)
    if(!near)ankle.z-=.108*arc
    const lift=arc*(near?.121+.047*this.energy:.212)
    if(near){
      this.plant.copy(ankle)
      this.plant.y+=lift
      this.plant.applyQuaternion(root.quaternion).add(root.position)
    }else{
      this.trail.copy(ankle)
      this.trail.y+=lift
    }
    return lift
  }

  // A cabin supplies an actual staircase, not a saddle swing. Keep the
  // last grounded support in world space as control returns to walking.
  tread(s:number,ankle:Vector3,root:Group){
    if(s===this.side)this.plant.copy(ankle).applyQuaternion(root.quaternion).add(root.position)
    else this.trail.copy(ankle)
  }

  land(s:number,ankle:Vector3,pitch:number,heading:number,height:number){
    const near=s===this.side
    const blend=near?this.release:smooth(this.time/.572)
    const base=near?this.local:this.trail
    if(near)base.y=height
    ankle.lerp(base,1-blend)
    ankle.y=Math.max(ankle.y,height)+(near?.025:.041)*Math.sin(Math.PI*blend)
    return {pitch:pitch*blend,heading:heading*blend+((near?this.bearing:0)-s*.044)*(1-blend)}
  }
}
