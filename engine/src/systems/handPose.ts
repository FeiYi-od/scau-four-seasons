// SPDX-License-Identifier: MIT
import type {Quat,Vec} from '../content/schema'
import {delta,mul,norm,vadd,yawQ} from '../kernel/math'

/** Position of the physical centre, and local-to-parent rotation XYZW.
 * The parent can be the player's facing frame or the world. Grips are
 * offsets from the centre in the authored object's local metres. */
export type HandPose={p:Vec;q:Quat}

export function composeQ([ax,ay,az,aw]:Quat,[bx,by,bz,bw]:Quat):Quat{
  return [aw*bx+ax*bw+ay*bz-az*by,aw*by-ax*bz+ay*bw+az*bx,
    aw*bz+ax*by-ay*bx+az*bw,aw*bw-ax*bx-ay*by-az*bz]
}

export function rotateBy([px,py,pz]:Vec,[x,y,z,w]:Quat):Vec{
  const u=2*(y*pz-z*py),v=2*(z*px-x*pz),t=2*(x*py-y*px)
  return [px+w*u+y*t-z*v,py+w*v+z*u-x*t,pz+w*t+x*v-y*u]
}

export function poseAtGrip(p:Vec,q:Quat,grip:Vec):HandPose{
  return {p:delta(p,rotateBy(grip,q)),q}
}

export function gripAt(pose:HandPose,grip:Vec):Vec{
  return vadd(pose.p,rotateBy(grip,pose.q))
}

export function placeHandPose(pose:HandPose,at:Vec,yaw:number):HandPose{
  const q=yawQ(yaw)
  return {p:vadd(at,rotateBy(pose.p,q)),q:composeQ(q,pose.q)}
}

/** Bounded angular velocity in parent axes, radians/second. Resolve the
 * relative rotation first so the arm never winds through a full turn at
 * the yaw seam. At a half turn, both quaternion signs pick the same path. */
export function angularDrive([x,y,z,w]:Quat,goal:Quat,rate=12,response=19):Vec{
  const [i,j,k,c]=composeQ(goal,[-x,-y,-z,w])
  const axis:Vec=[i,j,k],s=norm(axis)
  if(s<1e-9)return [0,0,0]
  const dir=(c||i||j||k)<0?-1:1
  const angle=2*Math.atan2(s,Math.abs(c))
  return mul(axis,dir*Math.min(angle*Math.max(0,response),Math.max(0,rate))/s)
}
