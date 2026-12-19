// SPDX-License-Identifier: GPL-3.0-only
// In the lane frame the forward axis is +Z and left is +X, in metres.
const {abs, max, min, sin, cos, PI, atan2, hypot} = Math;
const clamp=(n,a,b)=>min(max(n,a),b);
const approach=(a,b,n)=>a+clamp(b-a,-n,n);
const radius=24;
const side=120+PI*radius;
export const loop=side*2;
export const scale=1.65;
export const startS=44;

export function road(s,offset) {
  const t=((s%loop)+loop)%loop;
  const sign=t>=side?-1:1, d=t%side;
  const phi=max(0,d-120)/radius;
  const a=(sign<0?PI:0)+phi;
  const r=radius+offset;
  return {x:-r*cos(a), z:sign*(min(d,120)-60)+r*sin(a), a,
          stretch:d>120?r/radius:1};
}

export class Ride {
  constructor() {this.reset()}
  reset() {
    this.s=startS;this.offset=1.64;this.angle=0;this.m=0;this.steps=0;
    this.auto=true;this.paused=false;this.speed=1.42;
    this.pose=road(this.s,this.offset);
    this.yawRate=0;
  }
  get fraction(){return ((this.s-startS)%loop)/loop}
  // The path guide always follows the circuit. Left/right input changes
  // lateral position smoothly, staying inside the asphalt even on a bend.
  step(dt,{walk=false,stop=false,steer=0}={}) {
    if(this.paused || dt<=0)return;
    const desired=stop ? 0 : walk ? 2.17 : this.auto ? 1.49 : 0;
    const v0=this.speed;
    this.speed=approach(v0,desired,dt*(stop?3.8:1.65));
    const ds=(this.speed+v0)*dt*.5;
    if(ds<1e-8){this.yawRate=0;return}
    const goal=steer ? clamp(steer,-1,1)*.73 : this.auto ? clamp(atan2(this.offset-1.64,3),-.53,.53):0;
    const edge=goal<0?3.56-this.offset:3.56+this.offset;
    const target=goal*clamp(edge/.93,0,1);
    const prev=this.pose.a+this.angle;
    this.angle=approach(this.angle,target,1.12*ds);
    const dx=ds*sin(this.angle);
    this.s+=ds*cos(this.angle)/this.pose.stretch;
    this.offset=clamp(this.offset-dx,-3.57,3.57);
    this.pose=road(this.s,this.offset);
    const da=this.pose.a+this.angle-prev;
    this.yawRate=atan2(sin(da),cos(da))/dt;
    this.m+=ds;
    this.steps+=hypot(ds,1.17*this.yawRate*dt)*PI/.600;
  }
}

export function wheelSet(cart) {
  const find=(name,id)=>cart.getObjectByName(name+id) || cart.getObjectByName(name+'.'+id);
  return ['FL','FR','RL','RR'].map(id=>{
    const caster=find('Swivel',id), wheel=find('Hub',id);
    if(!caster || !wheel || wheel.parent!==caster) throw Error('找不到完整脚轮 '+id);
    const r=Number(wheel.userData.radius_m)*scale;
    const trail=-wheel.position.x*scale;
    if(!(r>0 && trail>0)) throw Error('脚轮尺寸不正确');
    const arm=-caster.position.z*scale, front=caster.position.x*scale;
    // Straighten the initial angles posed for the studio still.
    caster.rotation.y=0;wheel.rotation.z=0;
    return {
      caster,wheel,r,
      reset(){caster.rotation.y=0;wheel.rotation.z=0},
      roll(speed,yaw,dt) {
        // No lateral slip at the contact patch, including caster trail.
        // The source asset points along +X, with its axles along local Z.
        let theta=caster.rotation.y;
        const f=speed-yaw*arm, l=yaw*front;
        const steering=(l*cos(theta)-f*sin(theta))/trail-yaw;
        theta+=steering*dt;
        caster.rotation.y=theta;
        wheel.rotation.z-=(f*cos(theta)+l*sin(theta))*dt/r;
      }
    };
  });
}
