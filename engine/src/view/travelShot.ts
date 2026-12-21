// SPDX-License-Identifier: MIT
import type {PerspectiveCamera} from 'three'
import type {Vec} from '../content/schema'
import type {World} from '../kernel/world'
import {clamp,delta,dist,forward,vadd,wave} from '../kernel/math'

// Bearing relative to the tail, elevation, boom length in subject units,
// vertical field of view, forward room and time on screen. Each shot has
// a beginning and an end. A stationary subject never orbits on a timer.
const setups={
  quarter: [ .56,.21,5.85,37, .60,6.4],
  profile: [1.32,.09,6.4,34, .59,5.6],
  crane:   [ .68,.86,9.20,39,1.52,7.4],
  lead:    [2.76,.133,5.9,33,-.14,5.8],
  pursuit: [ .07,.37,6.65,41,1.13,6.6],
  pass:    [   0,  0,6.3,34, .16,4.2],
  shelter: [   0,.56,4.95,49, .33,6.5],
} as const
type Shot=keyof typeof setups
const sequence:Shot[]=['quarter','profile','crane','lead','pursuit','pass']
type Rig={angle:number;tilt:number;length:number;fov:number;lead:number}

function compose(shot:Shot,side:number,u:number,scale:number,aspect:number):Rig{
  const [az,el,reach,lens,space]=setups[shot]
  // An unbroken truck past the door, a crane that rises over the road,
  // a low front three-quarter and a dolly back into the lane.
  const angle=az+(shot==='profile'?u*.48:shot==='quarter'?-u*.32:shot==='lead'?u*.22:0)
  const tilt=el+(shot==='crane'?.32*u:shot==='quarter'?.11*u:0)
  const zoom=(shot==='crane'?.24:shot==='lead'?-.1:shot==='pursuit'?.12:0)*u
  const portrait=clamp((1.5-aspect)/1.05)
  let length=reach*(1+zoom)*scale*(1+portrait*.36)
  if(shot==='pass'){
    // A passing shot. The lens stays outside the road, panning as the
    // subject crosses the optical axis, rather than orbiting at constant radius.
    const along=1.44-2.88*u
    const span=Math.hypot(1,along)
    length*=span
    return {angle:Math.atan2(1,-along)*side,tilt:Math.atan(.25/span),
      length,fov:lens+portrait*18-7*(span-1),lead:.11*scale}
  }
  return {angle:angle*side,tilt,length,fov:lens+portrait*18,lead:space*scale*(1-portrait*.53)}
}

/** Edit independently of the player's ordinary chase boom. A cut is
 * admitted only with a clear current AND predicted view. A close obstacle
 * latches the centre-line rig. Clearing a single lamp post is not an edit. */
export class TravelShot{
  private yaw=0
  private elapsed=0
  private subject=''
  private setup:Shot='quarter'
  private index=0
  private side=1
  private reach=0
  private recovery=0
  private checkIn=0
  private wipe=0
  private blockedFor=0
  private stable=0
  private candidate=''
  get shot(){return this.subject?this.setup:undefined}
  reset(){this.subject=''}
  frame(w:World,cam:PerspectiveCamera,pivot:Vec,heading:number,id:string,scale:number,speed:number,
        skip:string[],dt:number,reduced:boolean,turn=0){
    const step=clamp(dt,0,.1)
    const rig=(s:Shot,side:number,u:number)=>compose(s,side,u,scale,cam.aspect)
    const point=(center:Vec,angle:number,r:Rig)=>vadd(center,forward(angle+r.angle,-r.tilt),-r.length)
    const space=(a:Vec,b:Vec,radius=.235)=>{
      const hit=w.physics.castCamera(a,b,radius,skip,true)
      const roof=w.physics.stream?.data.cover?.cast(a,b)
      return Math.min(hit?hit.distance-.1:Infinity,roof?roof.distance-.29:Infinity)
    }
    const clear=(s:Shot,side:number)=>{
      if(s==='pass'&&(speed<4||Math.abs(turn)>.12))return false
      // Sweep the *whole sightline*, not just the position of the camera.
      // A pole between the vehicle and the lens can slip through samples
      // several metres apart even though the path of the lens is clear.
      const horizon=clamp(16/Math.max(.1,Math.abs(speed)),.55,1.7)
      const count=Math.max(1,Math.ceil(Math.abs(speed)*horizon/.64))
      for(let j=0;j<=count;j++){
        const t=horizon*j/count,da=turn*t
        const p=vadd(pivot,forward(heading+da*.5),speed*t)
        const u=t/setups[s][5],r=rig(s,side,s==='pass'?u:u*u*(3-2*u))
        if(space(p,point(p,this.yaw+da,r),.385)<r.length+.05)return false
      }
      return true
    }
    const cut=(setup:Shot,side:number)=>{
      this.setup=setup;this.side=side
      this.elapsed=this.reach=this.recovery=this.stable=this.wipe=this.blockedFor=this.checkIn=0
      this.candidate=''
    }
    if(this.subject!==id||reduced&&this.setup!=='shelter'){
      this.subject=id;this.yaw=heading;this.index=0
      if(!reduced&&clear('quarter',1))cut('quarter',1)
      else if(!reduced&&clear('quarter',-1))cut('quarter',-1)
      else cut('shelter',1)
    }
    const move=reduced?0:clamp((Math.abs(speed)-.24)/1.18)
    this.yaw+=wave(heading-this.yaw)*(1-Math.exp(-step*(this.setup==='shelter'?7:4.35)))
    this.elapsed+=step*move
    this.checkIn-=step
    const duration=setups[this.setup][5]
    if(this.elapsed>=duration-.5&&this.checkIn<=0&&move>.35&&Math.abs(turn)<.57){
      this.checkIn=.16
      let choice=''
      for(let n=1;n<sequence.length;n++){
        const next=(this.index+n)%sequence.length,s=sequence[next]
        const side=this.setup==='pursuit'?-this.side:this.side
        const sign=clear(s,side)?side:clear(s,-side)?-side:0
        if(!sign)continue
        choice=s+sign
        if(this.candidate!==choice){this.candidate=choice;this.stable=this.elapsed}
        if(this.elapsed>=duration&&this.elapsed-this.stable>.38){
          this.index=next;cut(s,sign)
        }
        break
      }
      if(!choice)this.candidate=''
    }
    const u=clamp(this.elapsed/setups[this.setup][5])
    let r=rig(this.setup,this.side,this.setup==='pass'?u:u*u*(3-2*u))
    let goal=point(pivot,this.yaw,r)
    let limit=space(pivot,goal)
    // A thin foreground pole may pass briefly between subject and lens.
    // Both sides and the actual camera volume must be free. A solid wall,
    // a roof or an obstacle at the eye can never take this branch.
    this.wipe=limit<r.length?this.wipe+step:0
    if(move>.8&&limit>scale*1.45&&limit<r.length-.95&&this.wipe<.27){
      const arm=delta(goal,pivot),d=.78/Math.max(.01,Math.hypot(arm[0],arm[2]))
      const axis:Vec=[-arm[2]*d,0,arm[0]*d]
      if(space(vadd(pivot,axis),vadd(goal,axis))>r.length&&
          space(vadd(pivot,axis,-1),vadd(goal,axis,-1))>r.length&&
          space(vadd(goal,arm,-.9/r.length),goal)>.9)limit=Infinity
    }
    if(limit<r.length*.8)this.blockedFor+=step
    else this.blockedFor=0
    if(this.setup!=='shelter'&&(limit<r.length*.56||this.blockedFor>.24)){
      cut('shelter',1)
      r=rig('shelter',1,0);goal=point(pivot,this.yaw,r)
      limit=space(pivot,goal)
    }
    // Pull in to a wall immediately. Require sustained open space before
    // returning the boom. This also damps seams and intermittent tree cover.
    if(limit<r.length)this.recovery=.57
    else this.recovery=Math.max(0,this.recovery-step)
    const ideal=this.reach>0?this.reach+(r.length-this.reach)*(1-Math.exp(-step*2.18)):r.length
    const requested=this.recovery>0&&this.reach?Math.min(this.reach,ideal):ideal
    this.reach=Math.max(.02,Math.min(limit,requested))
    const ratio=this.reach/r.length
    const eye=vadd(pivot,delta(goal,pivot),ratio)
    const focus=vadd(pivot,forward(this.yaw),r.lead*ratio)
    cam.position.fromArray(eye)
    cam.lookAt(...focus)
    cam.fov=Math.min(83,r.fov+24*(1-ratio))
    cam.updateProjectionMatrix();cam.updateMatrixWorld()
  }
}
