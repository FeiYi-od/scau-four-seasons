// SPDX-License-Identifier: MIT
import {Vector3} from 'three'
import {clamp} from '../../kernel/math'
import {Spring} from './spring'
import type {Point} from './geometry'

export type AirMotion={bank:number;brace:number;seconds:number}
type Hand='left'|'right'
type Target={aim:Point;elapsed:number;tension:number}
export type LineTarget=Target&{hand?:Hand;other?:Target&{hand:Hand}}
const curve=(x:number)=>clamp(x)**2*(3-2*clamp(x))

// Interpolate the directions, not the contact locations. At a handoff a
// straight blend can cross the elbow and reverse the forearm in one frame.
function arc(from:Vector3,to:Vector3,t:number,bend:Vector3,side:number){
  if(t<=0)return from
  if(t>=1)return from.copy(to)
  const theta=Math.acos(clamp(from.dot(to),-1,1))
  if(theta<.01)return from.lerp(to,t).normalize()
  if(theta>Math.PI-.09){
    // Nearly opposing directions have no stable shortest arc. Pass
    // outside the ribcage rather than through the shoulder or chin.
    bend.set(.47*side,0,-1)
    bend.addScaledVector(from,-bend.dot(from)).normalize()
    return from.multiplyScalar(1-t).addScaledVector(to,t).addScaledVector(bend,4*t*(1-t)).normalize()
  }
  return from.multiplyScalar(Math.sin(theta*(1-t))).addScaledVector(to,Math.sin(theta*t)).normalize()
}

/** A cast belongs to an anatomical side for its entire lifetime, including
 * the release. Swapping the two live targets must not swap their springs. */
class Cast{
  private reach=new Spring()
  private load=new Spring()
  private goal=new Vector3()
  readonly axis=new Vector3(0,.43,-.9).normalize()
  weight=0
  strain=0
  flick=0
  readonly joint={yaw:0,influence:0,twist:0,bend:0,tilt:0}
  constructor(private side:number){}
  advance(target:Target|undefined,dt:number,free:boolean){
    const on=!!target&&free
    const idle=this.weight<.002
    this.reach.move(+on,on?23:17,dt,!free)
    this.load.move(on?clamp(target.tension/31):0,18,dt,!free)
    this.weight=clamp(this.reach.x)
    if(!on&&this.weight<.0003)this.weight=0
    this.strain=this.weight*clamp(this.load.x)
    this.flick=on?Math.sin(Math.PI*clamp(target.elapsed/.215)):0
    if(!on)return
    const s=this.side,[x,y,z]=target.aim
    const d=this.goal.set(x-s*.192,y-1.38,z-.032).normalize()
    // Route an overhead or trailing line outside the temple. A target
    // behind the rider pulls the raised elbow back, not the whole wrist
    // behind the shoulder socket. Use a mirrored cone for either arm.
    const back=curve((d.z+.04)/.79)
    const high=curve((d.y-.59)/.39)
    const lateral=clamp(s*d.x+.184*high+.42*back,-.53+.79*back,.94)
    d.x=lateral*s
    d.y=clamp(d.y+.67*back,-.46+.91*back,1)
    d.z=clamp(d.z,-1,.286*back-.064)
    if(lateral<0)d.z=Math.min(d.z,-.55+.16*lateral)
    d.normalize()
    if(idle)this.axis.copy(d)
    else{
      // If the other end jumps to a new surface, rotate along the short
      // arc. Normalising a straight blend can flip an arm in one frame.
      const dot=clamp(this.axis.dot(d),-1,1),arc=Math.acos(dot)
      if(arc>.00001){
        const angle=Math.min(arc*(1-Math.exp(-dt*24)),dt*13)
        d.addScaledVector(this.axis,-dot).normalize()
        this.axis.multiplyScalar(Math.cos(angle)).addScaledVector(d,Math.sin(angle)).normalize()
      }
    }
  }
}

/** Solve both pulls in the actor's local frame before committing either
 * elbow. Torso load follows the resultant, palms keep their own targets. */
export class LinePose{
  private left=new Cast(-1)
  private right=new Cast(1)
  private air=new Spring()
  private glide=new Spring()
  private banked=new Spring()
  private prepare=new Spring()
  private scissor=new Spring()
  private pullSide=1
  private lift=0
  private follow=0
  private diving=0
  private planted=0
  private dive=0
  private gust=0
  private land=0
  private drop=0
  private pair=0
  private bank=0
  private load=0
  private axis=new Vector3()
  private temp=new Vector3()
  private hint=new Vector3()
  weight=0
  lean=0
  turn=0
  roll=0
  gaze=0
  hipTurn=0
  hipRoll=0
  hipPitch=0
  impact=0
  advance(line:LineTarget|undefined,dt:number,free:boolean,grounded:boolean,vertical:number,flight?:AirMotion){
    if(!line&&!flight&&!this.weight&&!this.air.x&&!this.glide.x&&!this.impact)return
    const on=!!line&&free
    const L=this.left,R=this.right,other=line?.other
    L.advance(line?.hand==='left'?line:other?.hand==='left'?other:undefined,dt,free)
    R.advance(line&&line.hand!=='left'?line:other?.hand==='right'?other:undefined,dt,free)
    this.weight=1-(1-L.weight)*(1-R.weight)
    this.pair=L.weight*R.weight
    this.load=(L.strain+R.strain)/(1+this.pair)
    const left=L.weight+.65*L.strain,right=R.weight+.65*R.strain
    const sum=Math.max(.001,left+right)
    const up=(left*L.axis.y+right*R.axis.y)/sum
    this.bank=(left*L.axis.x+right*R.axis.x)/sum
    const dominant=R.weight-L.weight+.4*this.pair*(R.strain-L.strain)
    // Follow the actual flight and the ground probe. The player may let go
    // of both ends in mid-arc, or pick up a tool before touching the ground.
    const flying=!!flight&&free&&!grounded
    const swinging=(on||flying)&&!grounded
    this.impact=!free?0:swinging?clamp((2-vertical)/8):Math.max(0,this.impact-2.5*dt)
    this.air.move(+swinging,grounded?28:on?16:9,dt,!free)
    this.glide.move(+flying,flying?13:16,dt,!free)
    if(!swinging&&this.air.x<.0003)this.air.move(0,1,dt,true)
    if(!flying&&this.glide.x<.0003)this.glide.move(0,1,dt,true)
    this.banked.move(flying?flight.bank:0,12,dt,!free)
    // A toe can catch an edge that the floor probe missed. Keep the
    // incoming dive in the shoulders while the knees catch the weight.
    // Forcing the arms into a landed pose in one frame snaps both wrists.
    const catchUp=grounded&&(this.air.x>0||this.glide.x>0)
    this.prepare.move(flying?flight.brace:+catchUp,catchUp?16:30,dt,!free||grounded&&!catchUp)
    this.land=curve((this.prepare.x-.04)/.791)
    const time=flight?.seconds??Math.max(line?.elapsed??0,other?.elapsed??0)
    if(swinging)this.gust=Math.sin(time*5.5)*.048+Math.sin(time*9.8)*.025
    else this.gust*=Math.exp(-dt*16)
    if(!grounded){
      this.drop=curve((2-vertical)/9)
      this.diving=curve((2.72-vertical)/12.5)
    }
    this.dive=this.diving*(1-this.land)
    const ready=.633*curve((this.diving-.46)/.54)*(1-this.weight)
    const settle=catchUp?clamp(.38+6.8*this.prepare.x):0
    this.planted=1-(1-this.land)*(1-ready)*(1-settle)
    const bank=this.banked.x,air=this.air.x,glide=this.glide.x
    // Keep the last drawing shoulder ahead of the hips through release.
    // At the apex transfer the load across the trunk into the trailing
    // leg. A two-hand throw can arrive in either order in the frame.
    if(!free||grounded&&!on)this.pullSide=1
    if(on&&!other)this.pullSide=line.hand==='left'?-1:1
    else if(on&&Math.abs(R.strain-L.strain)>.33)this.pullSide=R.strain>L.strain?1:-1
    this.follow=glide*(1-this.weight)*(1-this.land)
    this.lift=curve((vertical+2.1)/10.4)*this.follow*(1-this.drop)
    const split=(.36+.24*this.follow+.31*this.lift)*this.pullSide
    const lead=dominant+(1-Math.abs(dominant))*clamp(split+.5*bank+this.gust,-1,1)
    this.scissor.move(lead,11,dt,!swinging&&air===0)
    const loose=glide*(1-.78*this.weight)
    const fall=this.dive*glide
    this.lean=this.weight*(.082+.11*up)+.113*this.load+air*(.081-.249*this.drop)
      -.46*fall*(1-.64*this.load)-.074*loose-.114*air*this.land-.145*this.lift
    this.turn=.246*dominant-.364*this.bank*this.weight-.19*bank*glide+.214*this.scissor.x*this.follow
    this.roll=(.098+.04*up)*dominant-.14*this.bank*this.weight+.061*(R.strain-L.strain)
      -.316*bank*glide-this.gust*loose
    this.gaze=this.weight*(.063+.208*up)+.115*fall-.205*this.prepare.x*glide
    this.hipTurn=air*(.47*this.turn-.112*this.scissor.x)*(1-.6*this.land)
    this.hipRoll=air*(.39*this.roll-.078*this.scissor.x)*(1-.75*this.land)
    this.hipPitch=air*(.17*this.load-.34*this.dive*glide-.093*this.land-.085*this.lift)
  }
  get freeLeg(){return this.air.x*(1-this.planted)}
  leg(side:number,ankle:Vector3,pelvis:Vector3,pitch:number){
    const air=this.air.x
    if(!air)return pitch
    const lead=clamp(.5-.5*side*this.scissor.x),drop=this.drop
    const push=clamp(this.load+.37)
    const f=this.glide.x,open=f*(1-this.weight),land=this.planted
    // The opposite knee folds under the pull. Let the rear shoe follow
    // the arc after release, then unwind both insteps before touchdown.
    const tuck=.112+.183*lead+.092*push-(.107+.057*lead)*drop
      +this.dive*f*(.169-.072*lead)+.05*this.pair+.084*this.lift*lead
    const trail=.349-.555*lead+(.339*lead-.172)*drop
      +this.dive*f*(.31-.138*lead)-.08*this.pair
    const spread=.128+.038*push+open*(.024+.047*this.dive)
    const foot=this.temp.set(pelvis.x+side*spread+.066*this.banked.x,pelvis.y-.847+tuck,pelvis.z+trail)
    foot.lerp(this.hint.set(pelvis.x+side*.122,.106+(1-lead)*.016,pelvis.z+.075-.09*lead),land)
    ankle.lerp(foot,air)
    const roll=(-.578+.263*lead)*(1-.73*drop)*(1-.93*land)
    return pitch+air*(roll-pitch)
  }
  arm(side:number,shoulder:Vector3,wrist:Vector3,pole:Vector3,length:number,head:Vector3){
    const cast=side<0?this.left:this.right
    const grip=cast.weight
    const air=Math.max(this.air.x,this.glide.x)
    const w=grip+(1-grip)*air
    if(!w)return
    const share=grip/w
    const bank=this.banked.x*side,spread=this.dive,land=this.land
    // The last wrist follows the line forward while its opposite trails
    // below the shoulder. Open into a bank as upward velocity runs out.
    const offset=side*this.scissor.x*this.follow
    const high=clamp(offset)
    const dir=this.axis.set(side*(.762+.154*spread-.17*land-.157*this.lift),
      -.253+.533*spread-.195*land-.235*bank+this.gust*side+offset*(.369+.197*this.lift),
      .48-.247*spread-.457*land+.167*bank+.107*side*this.scissor.x-.162*this.follow
        -.34*offset-.42*this.lift*high).normalize()
    // When the free arm comes forward for a second catch, sweep it out
    // around the shoulder. Leave a corridor between the raised forearms
    // for the head and first-person eye, including crossed anchors.
    arc(dir,cast.axis,share,this.hint,side)
    const t=cast.strain
    shoulder.addScaledVector(dir,grip*(.018+.023*t))
    shoulder.y+=grip*(.018+.033*dir.y)
    const reach=length*(.894+share*(.049+.039*t+.032*cast.flick)-.089*high)
    const overhead=curve((dir.y-.18)/.62)
    const margin=.11+.059*overhead+.024*this.pair
    const origin=side*(shoulder.x-head.x)
    const bound=clamp((margin-origin)/reach,-.74,.63)
    if(side*dir.x<bound){
      dir.x=0
      dir.normalize().multiplyScalar(Math.sqrt(1-bound*bound))
      dir.x=side*bound
    }
    // Retain a bent elbow on the draw. A Cartesian interpolation from
    // rest to overhead would collapse the wrist through the shoulder.
    const from=this.temp.subVectors(wrist,shoulder)
    const extent=from.length(),sweep=4*w*(1-w)
    arc(from.normalize(),dir,w,this.hint,side)
    from.x+=side*.089*sweep
    from.z-=.121*sweep
    from.normalize()
    wrist.copy(shoulder).addScaledVector(from,extent+(reach-extent)*w-.072*sweep)
    pole.lerp(this.hint.set(side*(.58-.14*share),-.405-.342*share,.762-.493*share),w)
    const pose=cast.joint
    pose.influence=curve(w*2.62)
    pose.yaw=-Math.atan2(from.x,.47+Math.max(0,-from.z))*w
    pose.bend=.073-.16*cast.flick+.055*t
    pose.twist=side*(.13-.48*share-.124*cast.flick)
    pose.tilt=side*(.102*cast.flick-.088*t-.046)
    return pose
  }
  curl(side:number,open:number){
    const cast=side<0?this.left:this.right
    const resting=open*(1-.66*Math.max(this.air.x,this.glide.x))
    return resting+(.47+.442*cast.strain-.323*cast.flick-resting)*cast.weight
  }
}
