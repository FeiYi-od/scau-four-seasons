// SPDX-License-Identifier: MIT
import type {Vector3} from 'three'
import type {FootSurface} from './ground'
import {soleHeight} from './ground'
import {stance} from './pivot'
import {approach,clamp} from '../../kernel/math'

const smooth=(n:number)=>{const t=clamp(n);return t*t*(3-2*t)}
const shoe=()=>({x:0,z:0,yaw:0,pitch:0,lift:0,target:0,px:0,pz:0,clear:0,load:0,locked:false})

function project(a:ReturnType<typeof shoe>,m:NonNullable<FootSurface['motion']>,
  c:number,s:number,patch:number,height:number,pitch:number,yaw:number){
  const before=patch*Math.cos(a.pitch)-height*Math.sin(a.pitch)
  const after=patch*Math.cos(pitch)-height*Math.sin(pitch)
  a.px=a.x*c-a.z*s-m.x+before*Math.sin(a.yaw-m.yaw)-after*Math.sin(yaw)
  a.pz=a.z*c+a.x*s-m.z+before*Math.cos(a.yaw-m.yaw)-after*Math.cos(yaw)
}

/** Resolve *both* footprints after the motion layer, before sampling
 * terrain. A cut can reverse the supporting leg inside a single stride.
 * Project the previous heel or ball of the foot, not the ankle joint. */
export class FootPlant{
  private readonly shoes=[shoe(),shoe()]
  private ready=false
  private cutting=0
  private landing=-1
  private remaining=0
  private handoff=.101
  private cooldown=0

  solve(m:FootSurface['motion'],dt:number,height:number,feet:Vector3[],pitches:number[],yaw:number[],guard:number,
    locomotion=true,low=0,recorded=0){
    if(!m||m.reset||dt>.065){
      this.ready=false;this.cutting=this.remaining=this.cooldown=0
      return
    }
    if(dt<=0)return
    const speed=Math.hypot(m.x,m.z)/dt
    const turning=Math.abs(m.yaw)/dt
    if(turning>.58||guard>.06&&speed>.08)this.cutting=.117
    else this.cutting=Math.max(0,this.cutting-dt)
    const c=Math.cos(m.yaw),s=Math.sin(m.yaw)
    // The walk and run bands overlap. A brisk step may cross the entire
    // band during one swing, so never discard a pending correction.
    const walking=1-smooth((speed-1.53)/.89)
    const active=this.ready&&(this.cutting>0||this.remaining>0)&&walking>0
    const crouched=low>=.46
    const pivot=crouched&&active&&speed<.085
    // During a walking cut the shoe must roll and then leave the ground.
    // Starting both at full rate lifts the ankle twice on the first frame.
    const roll=locomotion&&!crouched?walking:0
    if(!this.ready||!locomotion&&!pivot||!active&&!this.shoes[0].locked&&!this.shoes[1].locked){
      const contact=crouched?.002:.004
      for(let i=0;i<2;i++){
        const a=this.shoes[i],p=feet[i]
        const pivoting=crouched&&this.ready&&a.locked
        const bearing=crouched&&recorded>.16&&speed>.08
        const rotate=!locomotion&&this.ready&&(bearing||pivoting||turning>(crouched?.12:.5))
        a.locked=false
        const lift=p.y-soleHeight(height,pitches[i])
        const clearance=Math.max(a.lift,lift)
        // Let a slow toe-off unroll over several samples. An arriving
        // heel must still be free to reach its recorded landing.
        const rocker=bearing&&lift>a.lift?smooth((1.47-speed)/.41)*(1-smooth((clearance-contact)/.016)):0
        if(rotate&&(clearance<contact||rocker)){
          // The low and first-person gaits already own their timing.
          // Correct only the bearing patch on a loaded shoe.
          const patch=bearing?(Math.max(a.pitch,pitches[i])>.021?.054:-.236):Math.min(a.pitch,pitches[i])<-.05?-.226:-.092
          project(a,m,c,s,patch,height,pitches[i],yaw[i])
          // The previous footprint cannot carry weight across the
          // player's midline. On an abrupt cut, roll off it early.
          if(bearing){
            const side=i?1:-1
            const inner=side*a.px
            if(inner<.059&&turning>.12){
              const leave=smooth((.059-inner)/.065)
              p.y+=.007*leave
            }
            a.px=side*clamp(inner,.059,.396)
          }
          const slip=Math.max(1e-6,Math.hypot(a.px-p.x,a.pz-p.z))
          const lock=bearing?(clearance<contact?1:rocker):crouched?Math.min(.077/slip,Math.max(smooth((turning-.12)/.94),1-.48*dt/slip))
            :smooth((turning-.5)/2.2)*Math.min(1,.048/slip)
          p.x+=(a.px-p.x)*lock
          p.z+=(a.pz-p.z)*lock
          a.locked=crouched&&lock*slip>.001
        }
        if(crouched&&this.ready){
          // The low clip is sampled after the gait's velocity limiter.
          // Carry its last world position through toe-off, including
          // the frame in which contact changes to swing.
          const dx=a.x*c-a.z*s-m.x-p.x,dz=a.z*c+a.x*s-m.z-p.z
          const d=Math.hypot(dx,dz),reach=(pivoting?2.68+1.35*speed:4.87+1.37*speed)*dt
          if(d>reach){
            p.x+=dx*(1-reach/d)
            p.z+=dz*(1-reach/d)
            a.locked=pivoting||a.locked
          }
          if(bearing)p.x=i?Math.max(.053,p.x):Math.min(-.053,p.x)
        }
        a.x=p.x;a.z=p.z;a.yaw=yaw[i];a.pitch=pitches[i]
        a.lift=Math.max(0,p.y-soleHeight(height,a.pitch))
      }
      this.ready=true;this.remaining=this.cooldown=0
      return
    }
    this.remaining=Math.max(0,this.remaining-dt)
    this.cooldown=Math.max(0,this.cooldown-dt)
    let transfer=-1,stress=0
    for(let i=0;i<2;i++){
      const shoe=this.shoes[i],p=feet[i]
      let now=pitches[i]
      const then=shoe.pitch
      shoe.target=now
      shoe.clear=Math.max(0,p.y-soleHeight(height,now))
      if(active||shoe.locked&&this.ready){
        const planted=shoe.lift<.011||this.remaining>0&&this.landing===i
        const depth=Math.max(shoe.z,shoe.z*c+shoe.x*s-m.z)
        const radius=Math.hypot(Math.max(0,depth),.93*(Math.abs(shoe.x)-.09))
        const trailing=planted&&(active||shoe.locked&&roll>0)&&depth>.06?walking*smooth((radius-.192)/.19):0
        // Roll onto the ball before a lateral cut drags a flat heel
        // across the centre line. The next shoe can then take weight.
        const inner=(i?1:-1)*(shoe.x*c-shoe.z*s-m.x)
        const pivoting=active&&planted?roll*smooth((turning-1.6)/3.5)*smooth((.102-inner)/.135):0
        const load=Math.max(.54*trailing*(active?1:smooth((depth-p.z)/.083)),.085*pivoting)
        const angle=load>0?Math.min(now,-load):now
        const free=smooth((shoe.lift-.008)/.022)
        now=approach(then,angle,(10.5-(7-4.7*free)*roll)*dt)
        pitches[i]=now
      }
      // Hold the bearing through a plant while the body turns above it.
      if(recorded&&active&&walking>.87&&shoe.lift<.004&&shoe.clear<.016)
        yaw[i]+=.72*recorded*(clamp(shoe.yaw-m.yaw,-.49,.49)-yaw[i])
      const patch=Math.max(now,then)>.026?.043:Math.min(now,then)<-.04?-.219:-.092
      project(shoe,m,c,s,patch,height,now,yaw[i])
      const {px,pz}=shoe
      const side=i?px:-px
      // Before a pivot would force the ankle through the opposite leg,
      // lower the passing shoe and give the loaded foot a recovery step.
      const inside=m.yaw*(i?1:-1)<0
      const tension=pivot?(inside?.104:.052)-side:pz<.234?.024-side:0
      const changing=turning>.5||guard>.06&&speed>.10
      shoe.load=active&&walking>.62&&changing&&shoe.lift<.009&&shoe.clear<.014&&this.shoes[1-i].lift<.009?Math.max(0,tension):0
      // A 90° turn can leave the old support *behind* both feet.
      // Predict the end of its reach in the current motion frame.
      // Arrange a transfer before the toe hits the reach limit, even
      // when yaw has already settled or the turn has just reversed.
      if(!pivot&&active&&walking>.86&&speed>.18&&shoe.lift<.005&&(!this.remaining||
         this.remaining<.061&&i===this.landing)){
        const ahead=(.04+.02*smooth((turning-3)/3)*smooth((pz-.09)/.12))/dt
        const x=px-(m.x+pz*m.yaw)*ahead,z=pz-(m.z-px*m.yaw)*ahead
        const midline=this.shoes[1-i].lift>.008?-.047:.027
        const excess=this.cooldown&&i!==this.landing?Math.max(pz-.385,Math.abs(px)-.337):
          Math.max(Math.abs(x)-.334,z-.42,-z-.416,midline-(i?x:-x))
        if(excess>stress){stress=excess;transfer=1-i}
      }
    }
    const [l,r]=this.shoes
    const leftLift=l.lift,rightLift=r.lift
    if(transfer>=0||active&&!this.cooldown&&Math.max(l.load,r.load)>0){
      this.landing=transfer>=0?transfer:l.load>r.load?1:0
      this.handoff=pivot?.134:.138
      this.remaining=this.handoff
      this.cooldown=pivot?.176:.25
    }
    const handoff=this.handoff
    for(let i=0;i<2;i++){
      const a=this.shoes[i],p=feet[i]
      let lift=a.clear
      const other=this.shoes[1-i]
      if(active||a.locked&&this.ready||transfer>=0){
        const catchStep=this.remaining>0&&this.landing===i
        const push=this.remaining>0&&!catchStep
        const opposite=i?leftLift:rightLift
        // Land in the predicted stance, allowing room for the trailing foot.
        if(catchStep&&a.lift>.008){
          const side=i?1:-1
          const drift=side*(m.x+a.pz*m.yaw)/dt
          p.x+=.43*(side*Math.max(side*p.x,.095+clamp(.123*drift,0,.16))-p.x)
          if(a.z>.06&&m.z<0)p.z=Math.min(p.z,Math.max(-.175,.11*m.z/dt))
        }
        if(push){
          // Aim for the side the pelvis will occupy after landing. A
          // step to the current midline would become a crossover before
          // the other shoe completed its swing.
          const side=i?1:-1
          const lead=clamp(side*(.102*m.x-.014*m.yaw)/dt,0,.175)
          const swing=walking*smooth((handoff-this.remaining+dt)/(.89*handoff))
          if(pivot){
            p.x+=(side*(stance.width+.023+lead*.6)-p.x)*swing
            p.z+=(stance.back+stance.stagger*side-p.z)*swing
          }else{
            p.x+=side*lead*swing
            const align=smooth((swing-.19)/.79)*smooth(turning/2.7)
            p.x+=align*(side*(.17+clamp(side*m.x*.09/dt,-.048,.1))-p.x)
            p.z+=(.038-p.z)*smooth(-side*m.yaw/(dt*4.5))*swing
          }
        }
        const d=Math.hypot(a.px-p.x,a.pz-p.z)
        const release=(a.lift>.008&&d>.086)||(other.clear<.012&&d>.085&&a.clear>.002)||Math.abs(a.px)>.332||a.pz>.422
        if(catchStep)lift=approach(a.lift,0,dt*1.44)
        else if(push){
          const phase=(handoff-this.remaining+dt)/(handoff+dt)
          lift=Math.max(.041*Math.sin(Math.PI*phase),a.clear*smooth((phase-.61)/.36))
        }else if(release&&(active||crouched)){
          // The first passing foot is already being lifted by the take.
          // Reserve extra clearance for the heel still behind the body.
          const passing=roll*smooth(turning/1.5)*(1-smooth((a.z-.08)/.075))
          const limit=.031+passing*Math.min(0,a.clear+.004-.031)
          lift=Math.max(lift,Math.min(limit,a.lift+(1.26-.55*roll)*dt))
        }else if(other.clear>.012&&a.lift<.005&&lift<.011)lift=0
        if(push&&this.remaining===handoff)lift=.008
        if(push&&a.lift<.005&&opposite>dt*1.44)lift=0
        lift=a.clear+(lift-a.clear)*walking
        const airborne=smooth(a.lift/.031)
        const rate=1.45+.32*speed
        const rise=Math.min(rate,.65+.98*airborne)
        lift=approach(a.lift,lift,dt*(rate+roll*(rise-rate)))
        // Once the turn is complete return the footprint to the stride.
        // Otherwise an old brace can outlive the pivot and drag the rear
        // ankle until it snaps free at the end of a perfectly straight step.
        const heel=smooth((-pitches[i]-.05)/.18)
        const rollOff=active?0:roll*heel*smooth((a.pz-.18)/.18)
        const hold=walking*(1-smooth((Math.max(a.lift,lift)-.003)/.018))*(1-rollOff)
        // Preserve the stance point during roll-over. Only a free foot
        // catches up with the clip, within a finite swing velocity.
        // Release the sole with a low initial swing speed, then follow
        // the recording. Do not chase an expired contact in one frame.
        const pushOff=push?1-roll*(1-smooth(a.lift/.014)):0
        const reach=((2.55+1.61*speed)*(1-.67*roll*(1-airborne))+1.55*pushOff)*dt
        const settle=(speed<.05?dt*.135:0)/Math.max(.0001,d)
        const mix=Math.max(0,hold-settle,1-reach/Math.max(.0001,d))
        p.x+=(a.px-p.x)*mix
        p.z+=(a.pz-p.z)*mix
        // Ease out of the extra lateral reach before the catching
        // shoe becomes the support. Do not retract 4 cm in one frame.
        const room=catchStep?.04*(1-roll*(1-smooth(this.remaining/.10))):0
        p.x=(i?1:-1)*clamp((i?1:-1)*p.x,-.088,.394+.103*(1-walking)+room)
        p.z=clamp(p.z,-.396-.156*(1-walking),.44+.18*(1-walking))
        p.y=soleHeight(height,pitches[i])+lift
        a.locked=mix*d>.004||Math.abs(lift-a.clear)>.003||Math.abs(a.target-pitches[i])>.038
      }
      else a.locked=false
      a.x=p.x;a.z=p.z;a.yaw=yaw[i];a.pitch=pitches[i];a.lift=lift
    }
    // A walking step has a support phase even during a rapid change of
    // bearing. Measure swing height relative to the lower shoe, before
    // fitting either foot to uneven ground. Running retains its flight.
    if(l.lift>0&&r.lift>0){
      const i=l.lift<=r.lift?0:1,a=this.shoes[i],p=feet[i]
      p.y-=a.lift*walking
      a.lift*=1-walking
      if((i?rightLift:leftLift)<.003&&a.lift<.003&&Math.abs(a.px)<.352&&Math.abs(a.pz)<.453){
        const keep=walking>.94?1:Math.min(1,.023/Math.max(1e-6,Math.hypot(a.px-p.x,a.pz-p.z)))
        p.x+=(a.px-p.x)*keep
        p.z+=(a.pz-p.z)*keep
        a.locked=true
      }
    }
    // Pass to either side of the stance shoe. Split the correction only
    // during double support, otherwise widen the free foot's arc.
    const gap=feet[1].x-feet[0].x
    const close=smooth((.207-Math.abs(feet[0].z-feet[1].z))/.114)
    const width=close*Math.max(0,.14-gap)
    if(width>0){
      const share=clamp(.5+(l.lift-r.lift)*149)
      feet[0].x-=width*share
      feet[1].x+=width*(1-share)
    }
    if(roll){
      // The old stance can be far behind during a reversal. Shorten
      // the free step instead of moving the supporting ankle or forcing
      // the hips down to reach two distant ground targets.
      const i=l.lift>r.lift?0:1
      const flying=feet[i],support=feet[1-i]
      const span=flying.distanceTo(support)
      if(span>.70){
        const limit=.70+.074*Math.tanh((span-.70)/.074)
        const gain=roll*smooth(Math.max(l.lift,r.lift)/.012)*(1-limit/span)
        flying.x+=(support.x-flying.x)*gain
        flying.z+=(support.z-flying.z)*gain
      }
    }
    l.x=feet[0].x;l.z=feet[0].z
    r.x=feet[1].x;r.z=feet[1].z
  }
}
