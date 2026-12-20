// SPDX-License-Identifier: MIT
import {Float32BufferAttribute,Quaternion,Vector3,type Matrix4,type SkinnedMesh} from 'three'
import {parts} from './model'
import {clamp} from '../../kernel/math'
import {supplyOffset} from '../../systems/cartridge'
import type {PalmSocket,PalmTool} from '../../systems/palmSockets'

// Local grip centre, measured through the posed skin. The scan has a
// wider base of the thumb and the opposing fingers sit slightly distal.
export function palmOffset(radius:number,side:number,shape:PalmSocket['shape'],out:Vector3){
  if(shape==='support')return out.set(-side*.023,-.082,0)
  const broad=clamp((radius-.014)/.009)
  return out.set(-side*(.028+.011*broad),-.073+.001*broad,0)
}

export type Fingertip={p:Vector3;normal:Vector3;press:number}

const ease=(v:number)=>{const u=clamp(v);return u*u*(3-2*u)}
const crease=new Vector3(0,0,1)
const down=new Vector3(0,-1,0)

/** Project the inner pad of the ring finger through the two creases
 * driven in avatar.ts. A flat face contacts skin, not a handle centre. */
function underPad(at:Vector3,s:number,hand:Quaternion,curl:number,temp:Vector3){
  const bend=-s*curl
  return at.sub(temp.set(-s*.034716,-.04392,.015016).applyAxisAngle(crease,bend*1.176)
    .addScaledVector(down,.033).applyAxisAngle(crease,bend*.951)
    .addScaledVector(down,.081).applyQuaternion(hand))
}

/** Both arms sample the same physical object for the entire pass. Keep
 * the previous grip until fingers on the receiving side have touched
 * the housing. The passing hand then exits on its own side of the grip. */
export class HandoffPalm{
  private rest=new Vector3()
  private elbow=new Vector3()
  private open=new Quaternion()
  private frame=new Quaternion()
  private contact=new Vector3()
  private temp=new Vector3()
  private lateral=new Vector3()
  reach=0
  wrap=0
  private readonly curl=.071

  remember(wrist:Vector3,hand:Quaternion,pole:Vector3){
    this.rest.copy(wrist)
    this.open.copy(hand)
    this.elbow.copy(pole)
  }

  fingers(rest:number,grip:number){
    return rest*(1-this.reach)+this.curl*(this.reach-this.wrap)+grip*this.wrap
  }

  follow(tool:PalmTool,s:number,wrist:Vector3,pose:Quaternion,pole:Vector3,
    orient:(aim:Vector3,right:Vector3)=>Quaternion){
    const {progress:t,from,half}=tool.handoff!
    const giving=from===(s<0?'left':'right')
    const reach=this.reach=giving?1-ease((t-.456)/.387):ease((t-.013)/.397)
    const close=ease((t-.554)/.255)
    this.wrap=giving?1-ease((t-.448)/.178):ease((close-.565)/.435)
    if(!giving&&reach>0&&close<1){
      const frame=this.frame.fromArray(tool.q)
      const lateral=this.lateral.set(1,0,0).applyQuaternion(frame)
      const forward=this.temp.set(0,.142,-1).normalize().applyQuaternion(frame)
      const hand=orient(forward,lateral)
      const at=this.contact.set(s*half[0],.185*half[1],-.28*half[2])
        .applyQuaternion(frame).add(this.temp.fromArray(tool.p))
      underPad(at,s,hand,this.curl,this.temp)
      const lower=4*close*(1-close)
      wrist.lerp(at,1-close).addScaledVector(lateral,s*Math.min(.026,.48*half[0])*lower)
        .addScaledVector(this.temp.set(0,-1,0).applyQuaternion(frame),Math.min(.039,.36*half[1])*lower)
      pose.slerp(hand,1-close)
    }
    const arc=4*reach*(1-reach)
    wrist.lerp(this.rest,1-reach)
    wrist.x+=s*(giving?.074:.061)*arc
    wrist.y-=.047*arc
    wrist.z-=.058*arc
    pose.slerp(this.open,1-reach)
    pole.lerp(this.elbow,1-reach)
  }
}

/** The unoccupied or supporting palm moves around the housing, then
 * follows the same moving face as the renderer, even on a restored tick.
 * A pair leaves no spare hand. Both original wraps stay in place. */
export class SupplyPalm{
  private frame=new Quaternion()
  private normal=new Vector3()
  private tangent=new Vector3()
  private across=new Vector3()
  private goal=new Vector3()
  private temp=new Vector3()
  curl=0

  follow(tool:PalmTool,s:number,wrist:Vector3,pose:Quaternion,pole:Vector3,
    orient:(aim:Vector3,right:Vector3)=>Quaternion){
    const load=tool.reload
    if(!load||tool.offhand||load.side===(s<0?'left':'right'))return 0
    const {progress:t,axis,feed}=load
    const weight=ease(t/.309)*(1-ease((t-.828)/.172))
    if(!weight)return 0
    const normal=this.normal.fromArray(axis).normalize()
    if(normal.lengthSq()<.99)return 0
    const side=Math.hypot(normal.x,normal.z)
    // For a bottom contact the fingertips cross the underside. For a
    // side contact they run towards the far edge of the removable face.
    const tangent=this.tangent.set(-s*.84*(1-side),.012+.093*side,-.54-.46*side).projectOnPlane(normal)
    if(tangent.lengthSq()<.04)tangent.set(-s,0,0).projectOnPlane(normal)
    const frame=this.frame.fromArray(tool.q)
    tangent.normalize().applyQuaternion(frame)
    normal.applyQuaternion(frame)
    const across=this.across.copy(normal).multiplyScalar(s)
    const hand=orient(tangent,across)
    const pinch=ease((t-.26)/.105)-ease((t-.763)/.104)
    this.curl=.032+.037*pinch+.033*ease((t-.49)/.05)*(1-ease((t-.565)/.045))
    const goal=this.goal.fromArray(feed).add(this.temp.fromArray(supplyOffset(t,axis)))
      .applyQuaternion(frame).add(this.temp.fromArray(tool.p))
    underPad(goal,s,hand,this.curl,this.temp)
    const arc=4*weight*(1-weight)
    wrist.lerp(goal,weight).addScaledVector(normal,arc*(.032+.079*side))
    wrist.y-=.038*side*arc
    wrist.z-=.044*arc
    pose.slerp(hand,weight)
    pole.lerp(this.temp.set(s*.86,-.97,.42),weight)
    return weight
  }
}

/** Align the contact point with the physical object first. The elbow
 * solver subsequently limits impossible reaches. A rotating shaft can
 * swivel under a palm, but must never run lengthwise through a fist. */
export class ToolPalm{
  private frame=new Quaternion()
  private origin=new Vector3()
  private grip=new Vector3()
  private offset=new Vector3()
  private axis=new Vector3()
  private previous=new Vector3()
  private to=new Vector3()
  private support=new Vector3()
  private target:Fingertip={p:new Vector3(),normal:new Vector3(),press:0}
  button?:Fingertip

  reset(){this.previous.setScalar(0);this.button=undefined}

  solve(tool:Pick<PalmTool,'p'|'q'|'phase'>,socket:PalmSocket,s:number,dt:number,shoulder:Vector3,elbow:Vector3,wrist:Vector3,
    aim:Vector3,right:Vector3,pole:Vector3,mirror=false){
    const frame=this.frame.fromArray(tool.q)
    const origin=this.origin.fromArray(tool.p)
    // Reflect the authored contact in the object's frame. The objects
    // themselves have independent poses and need not be symmetrical.
    const grip=this.grip.fromArray(socket.p)
    aim.fromArray(socket.fingers)
    right.fromArray(socket.back)
    if(mirror){grip.x*=-1;aim.x*=-1;right.x*=-1}
    grip.applyQuaternion(frame).add(origin)
    const radius=clamp(socket.radius??.019,.008,.036)
    const offset=palmOffset(radius,s,socket.shape,this.offset)
    aim.applyQuaternion(frame).normalize()
    right.applyQuaternion(frame).multiplyScalar(s).projectOnPlane(aim).normalize()
    if(socket.swivel){
      const axis=this.axis.crossVectors(right,aim).normalize()
      const prev=this.previous.projectOnPlane(axis)
      // The forearm chooses the roll. A hand approaching from above turns
      // the knuckles upwards, keeping the fingertip pads off the floor.
      const approach=this.to.set(.136*s,-.246,.072).add(shoulder)
      if(prev.lengthSq()>.003)approach.lerp(elbow,.8)
      approach.sub(grip).negate()
      const goal=this.support.crossVectors(approach,axis)
      const ground=clamp((.18-grip.y)/.113)
      if(ground)goal.y+=s*.107*ground
      if(goal.lengthSq()>.0004)right.copy(goal).normalize()
      if(prev.lengthSq()>.003){
        prev.normalize()
        const change=Math.atan2(axis.dot(this.to.crossVectors(prev,right)),prev.dot(right))
        const cap=dt*(13+25*clamp(goal.length()/.19))
        right.copy(prev).applyAxisAngle(axis,clamp(change,-cap,cap))
      }
      prev.copy(right)
      aim.crossVectors(axis,right).normalize()
    }else this.previous.setScalar(0)
    wrist.copy(grip).addScaledVector(aim,offset.y).addScaledVector(right,-offset.x)
    if(socket.swivel){
      wrist.y+=.053*clamp((.11-grip.y)/.095)
      pole.set(.46*s,-.91,.18).addScaledVector(aim,-.388)
    }else pole.set(.74*s,-.97,.22).addScaledVector(aim,-.62)
    this.button=undefined
    if(socket.button){
      const t=clamp((tool.phase??10)/.19)
      const tap=1-t*t*(3-2*t)
      const normal=this.target.normal.set(0,socket.shape==='shutter'?1:0,socket.shape==='trigger'?-1:0).applyQuaternion(frame)
      const at=this.target.p.fromArray(socket.button)
      if(mirror)at.x*=-1
      at.applyQuaternion(frame).add(origin).addScaledVector(normal,.009*(1-tap))
      this.target.press=tap
      this.button=this.target
    }
  }
}

// Calibrated on separate campus hand pieces after inverseBind(). Local -Y
// runs from wrist to fingertips, -side*X into the palm and +Z to the little
// finger. In mm, roll the last two axes into the artist's palm plane. At
// 118 mm down the hand, measure the middle finger's centre across and deep.
// Length is wrist to middle tip. Roll is in radians. Rise measures the
// natural lift from the middle knuckle to the pad. Thumb compensates for
// extra height at the opposing pad. Web is an optional index cleft offset.
// The index pair corrects the source finger's lateral sweep and natural
// lift in radians. Cleft is the fitted plane through the middle/ring web.
type HandFit={
  roll:number;length:number;across:number;deep:number;rise:number;thumb:number;arch?:number;web?:number
  index:readonly [sweep:number,lift:number]
  cleft?:readonly [start:number,centre:number,slope:number,tilt:number]
}
const handFits=new Map<string,{L:HandFit;R:HandFit}>([
  ['lin',{
    L:{roll:.405,length:185,across:10,deep:-3,rise:12,thumb:0,index:[.142,.11]},
    R:{roll:.405,length:185,across:18,deep:0,rise:12,thumb:0,index:[.142,.11]}
  }],
  ['qiao',{
    L:{roll:.405,length:194,across:8,deep:0,rise:5,thumb:13,index:[.142,.016]},
    R:{roll:.405,length:191,across:15,deep:7,rise:5,thumb:17,index:[.142,.016],cleft:[115,20.7,.23,.64]}
  }],
  ['cen',{
    L:{roll:.15,length:189,across:5,deep:10,rise:12,thumb:2,arch:.0023,index:[.095,.143],cleft:[107,13.95,.27,.45]},
    R:{roll:.15,length:182,across:10,deep:8,rise:12,thumb:0,arch:.0023,index:[.095,.143],web:-1.6}
  }]
])

// Shape the actual skin, including the thumb. Each target is a set of
// relative displacements in bind space. Only the small hand pieces own them.
type Shape='rest'|'cup'|'grip'|'phone'
function bendHand(fit:HandFit,side:number,shape:Shape){
  const c=Math.cos(fit.roll),s=Math.sin(fit.roll),scale=1000*185/fit.length
  const rest=shape==='rest',phone=shape==='phone',grip=shape==='grip'
  const strength=rest?.17:grip?1:.57
  const first=new Quaternion(),cross=new Vector3(0,1,0),axis=new Vector3(0,0,1)
  const start=new Quaternion().setFromAxisAngle(cross,side*fit.roll)
  return (p:Vector3,rotation:Quaternion)=>{
    const d=-p.y*scale,w=-side*p.x*scale,z=p.z*scale
    rotation.identity()
    if(d<=45)return p
    const h=c*w-s*z,t=s*w+c*z
    const centre=fit.across+.17*(d-118),across=t-centre
    const radial=ease((across+24)/65)
    const thumb=ease((h-fit.deep-9-6*ease((d-78)/24))/26)*ease((-across+2)/28)
    const origin=fit.deep+(fit.arch??.0045)*Math.max(0,across)**2
    let u=d,y=h,a=t,bent=0,twist=0
    if(thumb<1){
      // Three creases, distal first. The little finger flexes earlier.
      const delay=4-9*radial
      const distal=ease((d-99)/78)
      const roll=phone?fit.roll+.039:fit.roll*strength
      const align=ease((d-45)/57)
      const base=origin+fit.rise*distal
      const curl=(at:number,depth:number,angle:number,span:number)=>{
        const turn=angle*ease((d-at+span)/(2*span))
        bent+=turn
        const cs=Math.cos(turn),sn=Math.sin(turn)
        const du=u-at,dw=y-depth
        u=at+du*cs-dw*sn;y=depth+du*sn+dw*cs
      }
      if(phone){
        // The case lies diagonally across the left palm, screen on +Z
        // in handset space. Its back slopes up by 14 degrees from the wrist.
        bent=.19*align-.15*distal
        const v=ease((d-112)/52)
        y+=align*(.241*d-7-base+4*radial)+v*1.8
        a-=align*(centre-4)*.68
        u-=v*3
      }else{
        y-=(grip?1:rest?0:.42)*align*base
        const h0=origin*(grip?0:rest?1:.58)
        const bend=rest?.73+.48*radial:1
        curl(150+delay,h0+(grip?0:6),strength*.71*bend,12)
        curl(119+delay,h0,strength*1.19*bend,16)
        curl(83+delay,h0,strength*.92*bend,18)
        a-=align*(strength*(centre-3)+across*(rest?.19:strength*.25)*ease((d-92)/67))
      }
      twist=roll*align
      const ct=Math.cos(twist),st=Math.sin(twist),previous=y
      y=ct*y-st*a;a=st*previous+ct*a
    }
    if(thumb>0){
      let tu=d,ty=h,ta=t,thumbAngle=0
      const lift=ease((d-46)/47)
      const turn=(at:number,depth:number,angle:number,span:number)=>{
        const phi=angle*ease((d-at+span)/(2*span))
        thumbAngle+=phi
        const cs=Math.cos(phi),sn=Math.sin(phi)
        const du=tu-at,dw=ty-depth
        tu=at+du*cs-dw*sn;ty=depth+du*sn+dw*cs
      }
      if(phone){
        turn(58,28,.20,17)
        ta-=lift*3;tu-=lift*5
      }else{
        turn(79,34,-1.25*strength,21)
        turn(45,18,1.02*strength,26)
        ta+=lift*strength*(rest?22:-4)
        ty-=lift*strength*fit.thumb;tu-=lift*strength*(fit.thumb?6:12)
        const phi=fit.roll*strength*lift
        const ct=Math.cos(phi),st=Math.sin(phi),old=ty
        ty=ct*ty-st*ta;ta=st*old+ct*ta
      }
      bent+=thumb*(thumbAngle-bent);twist+=thumb*((phone?0:fit.roll*strength*lift)-twist)
      u+=thumb*(tu-u);y+=thumb*(ty-y);a+=thumb*(ta-a)
    }
    const blend=ease((d-45)/27)
    rotation.setFromAxisAngle(cross,side*(twist*blend-fit.roll))
      .multiply(first.setFromAxisAngle(axis,-side*bent*blend)).multiply(start)
    return p.set(-side*(w+blend*(c*y+s*a-w))/scale,-(d+blend*(u-d))/scale,(z+blend*(c*a-s*y-z))/scale)
  }
}

type Signal='lead'|'point'|'wave'
// Work in the measured palm plane (millimetres, normalized to a 185 mm
// hand). At 110–114 mm from the wrist the index web ends. Its centre is
// 10.5 mm to the radial side of the middle ray on all six source meshes.
function signalHand(fit:HandFit,side:number,signal:Signal){
  const c=Math.cos(fit.roll),s=Math.sin(fit.roll),scale=1000*185/fit.length
  const across=new Vector3(-side*s,0,c),normal=new Vector3(-side*c,0,-s)
  const sweep=new Quaternion(),point=signal!=='wave',amount=signal==='lead'?.5:1
  return (p:Vector3,rotation:Quaternion)=>{
    const d=-p.y*scale,w=-side*p.x*scale,z=p.z*scale
    rotation.identity()
    if(d<=46)return p
    const h=c*w-s*z,t=s*w+c*z,a=t-fit.across-.17*(d-118)
    const thumb=ease((h-fit.deep-10-11*ease((d-79)/26))/18)*ease((-a-8)/19)
    const index=ease((-a-9.4)/2.2),ulnar=ease(a/48)
    const spread=ease((d-84)/32)
    const fan=(point?-.218+index*(.218-fit.index[0]):.015*a/26)*spread
    const turn=amount*(fan+thumb*((point?.36:-.35)*ease((d-47)/44)-fan))
    const pivot=101-43*thumb,offset=fit.across+(a*.85-3)*(1-thumb)-33*thumb
    const sd=Math.sin(turn),cd=Math.cos(turn)
    let u=pivot+(d-pivot)*cd-(t-offset)*sd
    const v=offset+(d-pivot)*sd+(t-offset)*cd
    let y=h,angle=0
    function curl(at:number,depth:number,target:number,range:number){
      const r=target*amount*ease((d-at+range)/(2*range))
      angle+=r
      const x=u-at,j=y-depth,cr=Math.cos(r),sr=Math.sin(r)
      u=at+x*cr-j*sr;y=depth+x*sr+j*cr
    }
    if(point){
      const bend=(1-index)*(1-thumb)
      const arch=fit.deep+.002*Math.max(0,a)**2
      curl(154-24*ulnar,arch+6,.65*bend,13)
      curl(130-17*ulnar,arch+3,1.18*bend,16)
      curl(99-12*ulnar,arch,.88*bend,17)
      curl(103,fit.deep+4,-fit.index[1]*index*(1-thumb),15)
    }
    curl(60,24,(point?.27:-.13)*thumb,22)
    rotation.setFromAxisAngle(across,-side*angle).multiply(sweep.setFromAxisAngle(normal,side*turn))
    return p.set(-side*(c*y+s*v)/scale,-u/scale,(c*v-s*y)/scale)
  }
}

// Weld atlas seams for this solve only. Constrain edge lengths on the
// curled surface to keep the web and the sides of the fingers from thinning.
// Boundaries at the sleeve remain fixed. No mesh indices or UVs are edited.
function handSurface(mesh:SkinnedMesh,inverse:Matrix4,side:number,fit:HandFit){
  const g=mesh.geometry,{position,normal}=g.attributes
  const point=new Vector3(),byPosition=new Map<string,number>()
  const vertices:Vector3[]=[],targets:Vector3[]=[],free:number[]=[],ids:number[]=[]
  const edges:{a:number;b:number;weight:number;goal:Vector3}[]=[],face:number[]=[]
  const joined=new Set<number>()
  for(let i=0;i<position.count;i++){
    point.fromBufferAttribute(position,i)
    const key=point.x+','+point.y+','+point.z
    let j=byPosition.get(key)
    if(j===undefined){
      j=vertices.length;byPosition.set(key,j)
      const local=point.clone().applyMatrix4(inverse)
      vertices.push(local);targets.push(local.clone())
      free.push(ease((-local.y-.033)/.009))
    }
    ids.push(j)
  }
  for(let i=0;i<(g.index?.count??position.count);i++)face.push(ids[g.index?.getX(i)??i])
  for(let i=0;i<face.length;i++){
    const a=face[i],b=face[i%3===2?i-2:i+1]
    if(a===b||!(free[a]+free[b]))continue
    const key=Math.min(a,b)*vertices.length+Math.max(a,b)
    if(joined.has(key))continue
    joined.add(key)
    edges.push({a,b,weight:1/Math.max(.003**2,vertices[a].distanceToSquared(vertices[b])),goal:new Vector3()})
  }
  const u=new Vector3(),v=new Vector3()
  function directions(points:Vector3[]){
    const normals=points.map(()=>new Vector3())
    for(let i=0;i<face.length;i+=3){
      const a=face[i],b=face[i+1],c=face[i+2]
      u.subVectors(points[b],points[a]).cross(v.subVectors(points[c],points[a]))
      normals[a].add(u);normals[b].add(u);normals[c].add(u)
    }
    for(const normal of normals)normal.normalize()
    return normals
  }
  const baseline=directions(vertices),bind=inverse.clone().invert()
  const turn=new Quaternion(),diff=new Vector3()
  const rotations=vertices.map(()=>new Quaternion())
  const shifts=vertices.map(()=>new Vector3()),degrees=vertices.map(()=>0)
  for(const {a,b,weight} of edges){degrees[a]+=weight;degrees[b]+=weight}
  // Cache the local support once. A sweep in wrist distance skips the
  // other end of the hand even when an atlas seam duplicates its points.
  const radius=.018
  const sorted=vertices.map((_,i)=>i).sort((a,b)=>vertices[a].y-vertices[b].y)
  const nearby=vertices.map(()=>[] as {index:number;weight:number}[])
  let first=0
  for(const a of sorted){
    if(!free[a])continue
    const base=vertices[a]
    while(vertices[sorted[first]].y<base.y-radius)first++
    let mass=0
    for(let j=first;j<sorted.length;j++){
      const index=sorted[j],other=vertices[index]
      if(other.y>base.y+radius)break
      const k=1-base.distanceToSquared(other)/(radius*radius)
      if(k<=0)continue
      nearby[a].push({index,weight:k*k})
      mass+=k*k
    }
    for(const link of nearby[a])link.weight/=mass
  }
  // Distances in the IK grip frame. Leave a small allowance for the
  // polygonal approximation of a 38 mm handle and for the phone case.
  function clearance(grip:boolean,finish:boolean){
    const limit=finish?.0197:.0195
    for(let i=0;i<targets.length;i++){
      if(!free[i])continue
      const p=targets[i]
      if(grip){
        const x=p.x+side*.0341,y=p.y+.0725,r=Math.sqrt(x*x+y*y)
        if(r>.00001&&r<limit){
          const b=free[i]*(limit/r-1)*(finish?.82:.52)
          p.x+=b*x;p.y+=b*y
        }
      }else{
        // Project onto the handset's local axes from handset.ts. Keep
        // the thumb outside the rail and the four pads behind the case.
        const a=p.x*.16025-p.y*.76719+p.z*.62104-.09657
        const b=p.x*.17549-p.y*.59697-p.z*.78277-.06659
        const c=p.x*.97132+p.y*.23441+p.z*.03902-.00746
        if(c>-.005&&Math.abs(a)<.042&&Math.abs(b)<.079){
          const t=free[i]*ease((.042-Math.abs(a))/.005)*ease((.079-Math.abs(b))/.004)*(finish?.85:1)
          if(a<-.026&&c>a+.032)p.addScaledVector(diff.set(.16025,-.76719,.62104),(-.038-a)*t)
          else p.addScaledVector(diff.set(.97132,.23441,.03902),(-.005-c)*t)
        }
      }
    }
  }
  return (shape:Shape|Signal,move:(p:Vector3,q:Quaternion)=>Vector3)=>{
    for(let i=0;i<targets.length;i++)move(targets[i].copy(vertices[i]),rotations[i])
    for(const {a,b,goal} of edges){
      u.subVectors(vertices[a],vertices[b])
      goal.copy(u).applyQuaternion(rotations[a]).add(u.applyQuaternion(rotations[b])).multiplyScalar(.5)
    }
    const grip=shape==='grip',phone=shape==='phone',signalling=shape==='point'||shape==='lead'
    // Match the rotated rest edges. Short edges carry the detail in the
    // creases. A simultaneous update keeps the solve independent of ordering.
    const passes=grip?44:phone?20:shape==='rest'?5:signalling?50:19
    for(let pass=0;pass<passes;pass++){
      for(const d of shifts)d.setScalar(0)
      for(const {a,b,goal,weight} of edges){
        const vector=diff.subVectors(targets[a],targets[b]).sub(goal).multiplyScalar(weight)
        shifts[a].sub(vector);shifts[b].add(vector)
      }
      for(let i=0;i<targets.length;i++){
        if(degrees[i])targets[i].addScaledVector(shifts[i],.86*free[i]/degrees[i])
      }
      if(grip||phone)clearance(grip,false)
    }
    // Blend the local rigid transforms around each vertex so the narrow
    // folds at the base of the thumb do not kink during interpolation.
    for(let a=0;a<vertices.length;a++){
      if(!free[a])continue
      const to=shifts[a].setScalar(0)
      for(const {index:b,weight} of nearby[a]){
        u.subVectors(vertices[a],vertices[b]).applyQuaternion(rotations[b])
        to.addScaledVector(u.add(targets[b]),weight)
      }
    }
    // Preserve independent index/middle rotations across narrow air gaps.
    for(let a=0;a<vertices.length;a++)targets[a].lerp(shifts[a],free[a]*(signalling?.08:1))
    // A long edge spans the index web on Cen's right hand. Separate
    // its walls by up to 1.6 mm on each side of the measured plane.
    if(fit.web!==undefined&&(grip||shape==='cup'||signalling))for(let i=0;i<targets.length;i++){
      const p=vertices[i],d=-p.y*1000
      const y=p.z*1000-.18*(d-103)+.1*(side*p.x*1000+5)-fit.web
      targets[i].z+=(grip||signalling?1:.48)*ease((d-91)/16)*ease((156-d)/20)*
        ease((12-Math.abs(y))/7)*.0016*(2*ease(.5+y/3)-1)
    }
    // Leave up to a millimetre per side at two nearly coplanar webs.
    if(signalling&&fit.cleft){
      const [start,centre,slope,tilt]=fit.cleft
      const c=Math.cos(fit.roll),s=Math.sin(fit.roll)
      for(let i=0;i<targets.length;i++){
        const p=vertices[i],d=-p.y*1000,w=-side*p.x*1000,z=p.z*1000
        const y=s*w+c*z-centre-slope*(d-start)-tilt*(c*w-s*z-8)
        const dist=ease((d-start+7)/7)*ease((start+42-d)/14)*ease((7-Math.abs(y))/4)*.001*(2*ease(.5+y/1.6)-1)
        targets[i].z+=c*dist
        targets[i].x-=side*s*dist
      }
    }
    if(grip||phone)clearance(grip,true)
    // Curl the pads that reach beyond the far side rail. The screen and
    // the index/thumb side of the case retain the original clearance.
    if(phone)for(const p of targets){
      const a=p.x*.16025-p.y*.76719+p.z*.62104-.09657
      if(a<=.033)continue
      const c=p.x*.97132+p.y*.23441+p.z*.03902-.00746
      const angle=(a-.033)/.024
      const radius=Math.max(.006,.002-c),weight=.73*ease((a-.033)/.012)
      p.addScaledVector(diff.set(.16025,-.76719,.62104),(.033+radius*Math.sin(angle)-a)*weight)
      p.addScaledVector(diff.set(.97132,.23441,.03902),radius*(1-Math.cos(angle))*weight)
    }
    const xyz=new Float32BufferAttribute(new Float32Array(position.count*3),3)
    const normals=new Float32BufferAttribute(new Float32Array(position.count*3),3)
    xyz.name='palm_'+shape
    const after=directions(targets)
    for(let i=0;i<ids.length;i++){
      const j=ids[i]
      if(!free[j])continue
      point.copy(targets[j]).applyMatrix4(bind).sub(diff.fromBufferAttribute(position,i))
      xyz.setXYZ(i,point.x,point.y,point.z)
      turn.setFromUnitVectors(baseline[j],after[j])
      point.fromBufferAttribute(normal,i).transformDirection(inverse).applyQuaternion(turn).transformDirection(bind).sub(diff.fromBufferAttribute(normal,i))
      normals.setXYZ(i,point.x,point.y,point.z)
    }
    return {xyz,normals}
  }
}

type HandOwner={fit:string;actor:string;part:string}
/** Install after eyeCut on a private adapted hand. All generated data is
 * owned by its geometry. No updates to the body rig or artist buffers. */
export function campusPalms(mesh:SkinnedMesh,appearance:HandOwner|undefined,name:string){
  if(appearance?.fit!=='campus-a1'||appearance.part!=='body'||(name!=='handR'&&name!=='handL'))return
  const key=name==='handR'?'R':'L',side=key==='R'?1:-1
  const fit=handFits.get(appearance.actor)?.[key]
  const g=mesh.geometry,attr=g.attributes,position=attr.position,normal=attr.normal
  if(!fit||!mesh.isSkinnedMesh||!position||!normal||!attr.skinWeight||!attr.skinIndex||
      position.count>2048||(g.index?.count??0)>12288||mesh.morphTargetInfluences?.length||
      Object.values(g.morphAttributes).some(a=>a?.length))return
  const index=parts.indexOf(name),inverse=mesh.skeleton?.boneInverses[index]
  if(!inverse||position.count!==normal.count||(g.index?.count??position.count)%3)return
  if(g.index)for(let i=0;i<g.index.count;i++)if(g.index.getX(i)>=position.count)return
  // A mislabeled torso or another binding must not receive the pose.
  const point=new Vector3()
  let reach=0
  for(let i=0;i<position.count;i++){
    point.fromBufferAttribute(position,i).applyMatrix4(inverse)
    if(!(point.lengthSq()<.26**2))return
    reach=Math.max(reach,-point.y)
  }
  if(Math.abs(reach*1000-fit.length)>12)return
  const generate=handSurface(mesh,inverse,side,fit)
  const coordinates:Float32BufferAttribute[]=[],axes:Float32BufferAttribute[]=[]
  for(const shape of ['rest','cup','grip','phone'] as const){
    if(key==='R'&&shape==='phone')break
    const {xyz,normals}=generate(shape,bendHand(fit,side,shape))
    coordinates.push(xyz);axes.push(normals)
  }
  const signal=coordinates.length
  for(const shape of ['lead','point','wave'] as const){
    const {xyz,normals}=generate(shape,signalHand(fit,side,shape))
    coordinates.push(xyz);axes.push(normals)
  }
  g.morphTargetsRelative=true
  g.morphAttributes.position=coordinates
  g.morphAttributes.normal=axes
  mesh.updateMorphTargets()
  const weights=mesh.morphTargetInfluences!,delta=new Quaternion(),tmp=new Vector3()
  const finger=parts.indexOf(`fingers${key}`),phone=parts.indexOf('phone')
  const readingFrame=new Quaternion(-.6554,.2257,-.6074,.388).normalize()
  function sample(){
    const bones=mesh.skeleton.bones,hand=bones[index],digits=bones[finger],device=bones[phone]
    if(!hand||!digits)return
    delta.copy(hand.quaternion).invert().multiply(digits.quaternion)
    const curl=-side*2*Math.atan2(delta.z*Math.sign(delta.w),Math.abs(delta.w))
    const rise=tmp.set(0,-1,0).applyQuaternion(hand.quaternion).y
    const open=ease((rise-.08)/.6)*(1-ease((curl-.29)/.22))
    let reading=0
    if(key==='L'&&device&&(device.visible||device.children.length)){
      // During retrieval the pocket still hides the phone. Follow the
      // approach continuously instead of snapping at the visibility cutoff.
      delta.copy(hand.quaternion).invert()
      tmp.subVectors(device.position,hand.position).applyQuaternion(delta)
      const alignment=Math.abs(delta.multiply(device.quaternion).dot(readingFrame))
      const distance=Math.hypot(tmp.x-.0344,tmp.y+.1121,tmp.z-.0082)
      reading=ease((alignment-.78)/.20)*(1-ease((distance-.008)/.1))
    }
    // The halfway pose keeps the bent fingers from collapsing through
    // their chord. Handset contact always has priority over social cues.
    const t=clamp(digits.userData.point??0)
    const lead=2*Math.min(t,1-t),point=Math.max(0,2*t-1)
    const rest=Math.max(0,1-2*t),wave=clamp(digits.userData.wave??0)
    weights[signal]=(1-reading)*lead
    weights[signal+1]=(1-reading)*point
    weights[signal+2]=(1-reading)*rest*wave
    const active=(1-open)*(1-reading)*rest*(1-wave)*ease(curl/.105)
    const cup=ease((curl-.12)/.34),grip=ease((curl-.46)/.28)
    weights[0]=active*(1-cup);weights[1]=active*(cup-grip);weights[2]=active*grip
    if(key==='L')weights[3]=reading
  }
  // Motion clips run after the body update. Sample the resolved skeleton
  // at draw time, including reflected and shadow views, without a new clock.
  const render=mesh.onBeforeRender,shadow=mesh.onBeforeShadow
  mesh.onBeforeRender=(...args)=>{sample();render.apply(mesh,args)}
  mesh.onBeforeShadow=(...args)=>{sample();shadow.apply(mesh,args)}
}
