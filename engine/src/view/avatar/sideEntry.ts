// SPDX-License-Identifier: MIT
import {Mesh,Quaternion,Vector3 as V,type BufferGeometry,type Object3D} from 'three'
import type {AvatarFrame} from '../avatar'
import type {Doorway} from './boarding'
import type {Point} from './geometry'

type Transfer=NonNullable<AvatarFrame['transfer']>
type Gate={hinge:Point;tip:Point;yaw:number}
const up=new V(0,1,0)
const clamp=(x:number,a=0,b=1)=>Math.max(a,Math.min(x,b))
const ease=(x:number)=>{const t=clamp(x);return t*t*(3-2*t)}
const roofs=new WeakMap<BufferGeometry,{x:number;z:number;y:number}>()
const pulls=new WeakMap<BufferGeometry,V>()
export type Aperture={span:number;clear:number;edge:number;pull?:V;along?:V;normal?:V}

function headroom(mesh:Object3D,seat:Point){
  const shell=mesh.getObjectByName('body')
  if(!(shell instanceof Mesh))return .928
  const g=shell.geometry as BufferGeometry,p=g.attributes.position
  if(!p)return .928
  const [x,h,z]=seat,known=roofs.get(g)
  if(known&&known.x===x&&known.z===z)return known.y-h
  // A vertical sample through the roof over the outer shoulder. Ignore
  // the seat, short pillars and dashboard below the head restraint.
  const ix=g.index,U=x+Math.sign(x)*.19,W=z-.271
  let top=Infinity
  for(let i=0;i<(ix?ix.count:p.count);i+=3){
    const a=ix?ix.getX(i):i,b=ix?ix.getX(i+1):i+1,c=ix?ix.getX(i+2):i+2
    if(p.getY(a)<h+.653)continue
    const u=U-p.getX(a),w=W-p.getZ(a)
    const ux=p.getX(b)-p.getX(a),uz=p.getZ(b)-p.getZ(a)
    const vx=p.getX(c)-p.getX(a),vz=p.getZ(c)-p.getZ(a)
    const det=ux*vz-vx*uz
    if(Math.abs(det)<1e-8)continue
    const l=(u*vz-w*vx)/det,m=(w*ux-u*uz)/det
    if(l<0||m<0||l+m>1)continue
    top=Math.min(top,(1-l-m)*p.getY(a)+l*p.getY(b)+m*p.getY(c))
  }
  if(!Number.isFinite(top))top=h+.928
  roofs.set(g,{x,z,y:top})
  return top-h
}

/** The trim follows the actual door, including a constrained opening.
 * A missing pane leaves that hand free instead of holding empty air. */
export function aperture(mesh:Object3D,seat:Point,side:number,gate:Gate,to:(p:V)=>Point):Aperture{
  const span=Math.max(0,-2*seat[0]*side)
  const frame:Aperture={span,clear:headroom(mesh,seat),edge:gate.tip[2]-seat[2]}
  const pane=mesh.getObjectByName(side<0?'glassDoorL':'glassDoorR')
  if(!(pane instanceof Mesh))return frame
  const g=pane.geometry as BufferGeometry,p=g.attributes.position
  if(!p)return frame
  let grip=pulls.get(g)
  if(!grip){
    const reach=.593*(gate.tip[2]-gate.hinge[2])
    let lowest=Infinity
    for(let i=0;i<p.count;i++){
      if(Math.abs(p.getZ(i)-reach)>.053||p.getY(i)>=lowest)continue
      lowest=p.getY(i)
      grip=new V(p.getX(i)-side*.194,lowest-.091,reach)
    }
    if(grip)pulls.set(g,grip)
  }
  if(grip){
    const p=grip.clone().applyQuaternion(pane.quaternion).add(pane.position)
    frame.pull=new V(...to(p.clone()))
    const vector=(direction:V)=>new V(...to(direction.applyQuaternion(pane.quaternion).add(p))).sub(frame.pull!).normalize()
    frame.along=vector(new V(0,0,-1))
    frame.normal=vector(new V(side,0,0))
  }
  return frame
}

export class SideEntry {
  readonly width:number
  readonly settle:number
  readonly bow:number
  readonly lean:number
  readonly roll:number
  private readonly t:number
  private readonly slide:number
  private readonly x:V
  private readonly y:V
  private readonly z:V
  private readonly yaw:number
  private readonly edge:number
  private readonly origin:V
  private readonly arc:number
  private readonly via:V
  constructor(private door:Doorway,steps:Point[],transfer:Transfer,private side:number,private opening:Aperture){
    const t=this.t=transfer.stage,q=door.rotation
    this.x=new V(side,0,0).applyQuaternion(q)
    this.y=up.clone().applyQuaternion(q)
    this.z=new V(0,0,1).applyQuaternion(q)
    this.yaw=Math.atan2(this.z.x,this.z.z)
    this.origin=door.seat
    this.via=new V(...transfer.via)
    this.width=clamp(opening.span/.741)
    this.edge=steps.length?new V(...steps[0]).sub(this.origin).dot(this.x):opening.span+.342
    this.slide=ease((t-.552)/.385)
    this.arc=this.width*Math.sin(Math.PI*this.slide)
    const low=clamp((1.105-opening.clear)/.185)
    this.settle=ease((t-.626)/.345)
    const enter=ease((t-.137)/.307),sit=ease((t-.544)/.218)
    this.bow=enter*(1-this.settle)
    this.lean=-.045-.171*ease(t/.27)-(.144+.095*low)*this.bow-.052*this.arc
    this.roll=-side*((.274+.109*low)*this.bow*(1-.134*sit)+.31*this.arc)
  }
  private at(x:number,y:number,z:number){
    return this.origin.clone().addScaledVector(this.x,x).addScaledVector(this.y,y).addScaledVector(this.z,z)
  }
  spine(pelvis:V,nominal:number){
    const {t,via,opening}=this
    const start=via.clone().sub(this.origin),initial=start.dot(this.y)
    const enter=ease((t-.233)/.428)
    const lower=ease((t-.168)/.387)
    const x0=start.dot(this.x),z0=start.dot(this.z)
    const line=this.edge+.347
    const x=x0+(line-x0)*ease(t/.362)
    const z=z0+(.036-z0)*ease(t/.354)
    const y=nominal+initial
    pelvis.copy(this.at(x+(opening.span-x)*enter-opening.span*this.slide,
      y+(.108-y)*lower+.081*this.arc,z-.044*enter-.026*this.arc))
  }
  body(){
    const theta=this.yaw+this.side*(Math.PI*.5*(1-ease(this.t/.394))-.309*this.bow+.214*this.arc)
    return Math.atan2(Math.sin(theta),Math.cos(theta))*ease(this.t/.126)
  }
  knee(s:number,pole:V){
    const near=s===this.side
    const sit=ease((this.t-(near?.344:.131))/(near?.226:.196))
    pole.applyQuaternion(new Quaternion().setFromAxisAngle(up,this.body()-s*.158*this.bow))
    const spread=near?0:ease((this.t-.092)/.126)*(1-ease((this.t-.322)/.116))
    const tilt=new V(s*(.368+.821*spread),.864,-.813).applyQuaternion(this.door.rotation)
    pole.lerp(tilt,sit)
  }
  // Heel has cleared the ground but hasn't touched the sill or floor yet.
  swing(s:number){
    const t=this.t
    return s===this.side?.59*ease((t-.461)/.074)*(1-ease((t-.611)/.122)):
      .83*ease((t-.154)/.09)*(1-ease((t-.36)/.075))
  }
  foot(s:number,rest:V,height:number){
    const {t,opening}=this,near=s===this.side
    const anchor=this.via.clone().addScaledVector(this.y,height).addScaledVector(this.z,near?-.117:.117)
    const level=this.via.clone().sub(this.origin).dot(this.y)
    const approach=near?ease(t/.213):0
    if(near)anchor.lerp(this.at(this.edge+.326,level+height,-.164),approach)
    const u=clamp((t-(near?.433:.135))/(near?.362:.474))
    const advance=ease(near?u:u/.904),step=Math.sin(Math.PI*u)
    const tuck=near?0:ease((t-.365)/.075)*(1-ease((t-.639+.172*this.width)/(.232-.089*this.width)))
    const target=rest.clone().addScaledVector(this.x,opening.span*(1-this.slide))
      .addScaledVector(this.y,.061+.074*tuck).addScaledVector(this.z,.021+.126*tuck)
    const start=anchor.clone().sub(this.origin),end=target.clone().sub(this.origin)
    const x=start.dot(this.x)+(end.dot(this.x)-start.dot(this.x))*advance
    let z=start.dot(this.z)+(end.dot(this.z)-start.dot(this.z))*ease(u/(near?.831:.617))
    const v=start.dot(this.y)+(end.dot(this.y)-start.dot(this.y))*ease(u/.657)
    let y=v+step*step*(near?.132:.094)+.077*Math.sin(Math.PI*approach)
    let pitch=.163*step-.304*advance
    if(this.width){
      // Cross a central tunnel one foot at a time. Stow the ankle behind
      // the steering column first; only extend towards the pedal at rest.
      const d=x-opening.span*.5
      const lift=ease((.56-d)/.377)*(1-ease((-.151-d)/(near?.144:.363)))
      const fold=ease((t-.555)/.13)*(1-ease((t-.866)/.123))
      y+=(.257-y)*lift+.064*fold*(1-lift)
      z+=(.142+.021*ease((-.193-d)/.159))*fold
      pitch*=1-lift
    }
    const yaw=this.yaw+this.side*(Math.PI*.5*(1-ease(t/.36))-.352*step*step)
    return {p:this.at(x,y,z),yaw,pitch}
  }
  hand(s:number,shoulder:V,wrist:V,aim:V,right:V,pole:V){
    const q=new Quaternion().setFromAxisAngle(up,this.body())
    const ready=ease(this.t/.277)
    const brace=ease((this.t-.309)/.228)
    wrist.sub(shoulder).lerp(new V(.054*s,-.371+.296*brace,-.271-.062*brace),ready).applyQuaternion(q).add(shoulder)
    if(s!==this.side)wrist.addScaledVector(this.z,.219*brace).addScaledVector(this.y,.051*brace)
      .addScaledVector(this.x,-.131*brace)
    right.applyQuaternion(q)
    aim.lerp(new V(0,-.529,-.848),ready).normalize().applyQuaternion(q)
    pole.lerp(new V(.376*s,-1,.61),ready).applyQuaternion(q)
    const pass=wrist.clone().sub(this.origin)
    const offset=pass.dot(this.x)
    const behind=ease((pass.dot(this.z)-this.opening.edge+.192)/.198)*(1-ease((this.t-.26)/.13))
    wrist.addScaledVector(this.x,Math.max(0,this.edge+.249-offset)*behind)
    const rail=this.opening.pull
    if(s!==this.side||!rail||!this.opening.along||!this.opening.normal)return 0
    const touch=ease((this.t-.065)/.193)*(1-ease((this.t-.425)/.186))*
      (1-ease((shoulder.distanceTo(rail)-.555)/.158))
    wrist.lerp(rail,touch)
    right.lerp(this.y.clone().multiplyScalar(s),touch)
    aim.lerp(this.opening.along,touch).normalize()
    const panel=this.opening.normal
    const reach=wrist.clone().sub(rail).dot(panel)+.168*Math.max(0,aim.dot(panel))
    const wide=ease((-panel.dot(this.z)-.651)/.224)
    wrist.addScaledVector(panel,-Math.max(0,reach)*ready-.067*wide*touch)
    pole.lerp(this.y.clone().negate().addScaledVector(this.x,.66),touch)
    return .38*touch
  }
  reach(wrist:V,t:number){
    const arc=Math.sin(t*Math.PI)
    wrist.addScaledVector(this.z,.178*arc).addScaledVector(this.y,.067*arc)
  }
}
