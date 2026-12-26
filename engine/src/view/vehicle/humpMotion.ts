// SPDX-License-Identifier: MIT
import type {Entity,Vec} from '../../content/schema'
import {nearHump,type SpeedHump} from '../../content/speedHumps'
import {clamp} from '../../kernel/math'
import type {Vehicle} from '../../kernel/protocol'
import {frontTrack,rearTrack} from '../../systems/cabin'
import {humpContact,humpResponse} from '../../systems/humpWork'
import {vehicleFoot} from '../../systems/riding'
import {Spring} from '../avatar/spring'

type Ride={e:Entity;v:Vehicle;body:Vec}

// The normal chase camera follows the road grade. Only pass the difference
// between the fast tyre input and the slower settling of the rider's head.
// Both springs converge to the same value even if parked on the crest.
class Tilt{
  private tyre=new Spring()
  private head=new Spring()
  sample(angle:number,dt:number,snap:boolean){
    this.tyre.move(angle,72,dt,snap)
    this.head.move(angle,16,dt,snap)
    return this.tyre.x-this.head.x
  }
}

export class HumpMotion{
  private host?:string
  private pitch=new Tilt()
  private roll=new Tilt()
  frame(dt:number,yaw:number,first:boolean,humps:readonly SpeedHump[],ride?:Ride){
    if(!ride?.e.ride){this.host=undefined;return}
    const {e,v,body}=ride,s=ride.e.ride
    const snap=this.host!==e.id
    this.host=e.id
    const foot=vehicleFoot(body,s,v.yaw,v.pitch,v.roll)
    const h=nearHump(humps,foot[0],foot[2],s.wheelbase+Math.max(s.wheelRadius,s.frontRadius??0))
    let nose=0,bank=0
    if(h){
      const [fl,fr,rl,rr]=humpContact(humps,s,foot,v).heights
      const u=clamp((Math.abs(v.speed)-.35)/3)
      const gain=humpResponse(e,h)*u*u*(3-2*u)
      const track=s.cart||s.cabin?frontTrack(s)+rearTrack(s):0
      // Radians relative to the local deck. Limit short-wheelbase peaks
      // before filtering, and preserve the sign of one-sided contacts.
      nose=gain*clamp(4*(fl+fr-rl-rr)/(2*s.wheelbase),-.055,.055)
      if(track)bank=gain*clamp(1.5*(fr+rr-fl-rl)/track,-.027,.027)
    }
    const pitch=this.pitch.sample(nose,dt,snap),roll=this.roll.sample(bank,dt,snap)
    // A passenger on the tail bench sees the opposite pitch. Looking
    // sideways converts the same axle motion into a small camera bank.
    const c=Math.cos(yaw-v.yaw),d=Math.sin(yaw-v.yaw),scale=first?1:.76
    return {pitch:scale*clamp(c*pitch-d*roll,-.042,.042),roll:scale*clamp(d*pitch+c*roll,-.022,.022)}
  }
}
