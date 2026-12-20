// SPDX-License-Identifier: MIT
import type {AvatarFrame} from '../avatar'
import {Spring} from './spring'

const clamp=(x:number,a=0,b=1)=>Math.max(a,Math.min(x,b))

/** The saddle frame rotates under the rider. A short rise should bend
 * elbows and knees while the gaze stays down the road. A sustained climb
 * gradually carries the horizon with it. No clip is tied to a route or a
 * particular wheelbase. Pose outputs are metres and radians, in seat space. */
export class RiderBalance {
  private readonly power=new Spring()
  private readonly grade=new Spring()
  private readonly release=new Spring()
  private readonly shock=new Spring()
  private lastVertical=0
  private airborne=false
  private active=false
  private pressure=0
  sway=0
  hipRoll=0
  counter=0
  shoulder=0
  lean=0
  gaze=0
  roll=0
  lift=0
  shift=0
  brace=0

  advance(f:AvatarFrame,dt:number,pitch:number,roll:number){
    const riding=f.action==='ride'&&f.ride
    this.sway=this.hipRoll=this.counter=this.shoulder=0
    if(!riding){
      this.active=this.airborne=false
      this.lean=this.gaze=this.roll=this.lift=this.shift=this.brace=this.pressure=0
      return
    }
    const loose=riding.air===3
    const dock=clamp(((f.contact??1)-.24)/.76)
    const weight=dock*dock*(3-2*dock)
    const snap=!this.active
    const vertical=clamp(f.vertical,-12,8)
    // Respond to the change in vertical velocity, not the steady speed on
    // a climb. Retain a little of the impact after the first wheel touches.
    if(dt>0){
      const dv=vertical-this.lastVertical
      this.pressure*=Math.exp(-dt*10.5)
      if(!snap&&!loose&&!f.transfer){
        const shock=clamp((dv-(this.airborne?.27:.93))/3.6)
        this.pressure=Math.max(this.pressure,shock)
      }
      this.lastVertical=vertical
      this.airborne=loose
    }
    this.grade.move(pitch,14,dt,snap)
    this.release.move(loose?1:0,20,dt,snap)
    this.shock.move(this.pressure,31,dt,snap)
    this.active=true
    const slope=this.grade.x
    this.brace=this.shock.x*weight
    const reach=riding.seat[2]-(riding.leftGrip[2]+riding.rightGrip[2])*.5
    const room=clamp((reach-.415)/.142)
    // When turning downhill the outside hand moves away. Limit the
    // backward shift before the longer arm would lock straight.
    const far=riding.seat[2]-Math.min(riding.leftGrip[2],riding.rightGrip[2])
    const limit=clamp(.268-1.21*(far-.534),.056,.268)
    const bend=clamp(-pitch*.71+slope*.158,-.198-.141*room,limit)
    // Long bars draw the outside shoulder forward. Hinge at the hips
    // before the elbow reaches full extension, including stationary lock.
    const reachFold=(!riding.cabin||riding.cabin.trike)&&!riding.stroke?clamp((far-.65)*1.21,0,.245):0
    this.lean=(bend-reachFold)*weight-(.085+.044*room)*this.brace
    this.gaze=clamp(-pitch+slope*.43,-.63,.62)*weight-.044*this.brace
    this.roll=-roll*.54*weight
    const stroke=riding.stroke
    this.power.move(stroke?.powered?1:0,16,dt,snap)
    if(stroke){
      // Load passes through the down-going leg. Counter the pelvis with
      // the chest rather than moving the handlebars or nodding the eyes.
      const force=weight*this.power.x*(1-(f.still??0))
      this.sway=-.008*stroke.aft*force
      this.hipRoll=.032*stroke.up*force
      this.counter=-.018*stroke.up*force
      this.shoulder=.028*stroke.aft*force
      this.lean-=force*(.046+.006*(1-2*stroke.up*stroke.up))
    }
    this.lift=.031*this.release.x*weight-.012*this.brace
    this.shift=clamp(.098*slope,-.024,.051)*weight+.011*this.brace
  }
}
