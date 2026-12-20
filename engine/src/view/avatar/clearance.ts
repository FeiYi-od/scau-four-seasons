// SPDX-License-Identifier: MIT
import {Vector3,type Quaternion} from 'three'

/** Centres in bind space relative to the wrist, radii in metres. The thumb
 * and distal pads turn inwards during recovery. A wrist-only check misses
 * them entirely as the outside thigh crosses under the swinging hand. */
const pads=[
  [-.008,-.018,-.004,.033],[-.029,-.081,-.042,.022],
  [-.009,-.096,.023,.030],[-.016,-.122,-.023,.021],
  [-.023,-.156,.017,.020],[-.021,-.158,-.016,.017],
  [-.017,-.132,.040,.019]
]

// Near a grazing pass the derivative of a circular contour becomes
// unbounded. Continue its tangent past the 3:4 point so the arm starts
// to clear the body before the fingers reach the seam.
function contour(gap:number,r:number,d2:number){
  const margin=.012
  if(gap>=r+margin)return 0
  const hull=d2<.36*r*r?Math.sqrt(r*r-d2):1.25*r-.75*Math.sqrt(d2)
  const push=hull-gap
  if(push<=-margin)return 0
  return push<margin?(push+margin)**2/(4*margin):push
}

export class PalmClearance {
  private readonly point=new Vector3()
  private readonly thigh=new Vector3()
  private readonly lumbar=new Vector3()
  private readonly shirt=new Vector3()
  private readonly from=new Vector3()
  /** Sweep the padded hand past a tapered thigh. Use the actor's lateral
   * direction for escape, so even a fingertip already inside the trouser
   * leg during a reversal goes around the outside. */
  distance(s:number,wrist:Vector3,hand:Quaternion,curl:number,away:Vector3,
      hip:Vector3,knee:Vector3,pelvis:Vector3,thorax:Vector3,cloth=0){
    const line=this.thigh.subVectors(knee,hip)
    const side=line.dot(away)
    line.addScaledVector(away,-side)
    const span=1/Math.max(.02,line.lengthSq())
    this.from.subVectors(wrist,hip)
    if(this.from.y>.46)return 0
    const lumbar=this.lumbar.subVectors(thorax,pelvis)
    let lift=0
    for(const [x,y,z,radius] of pads){
      const reach=Math.max(0,-y-.081)
      const p=this.point.set(s*(x-reach*curl*1.36),y+reach*curl*curl,z)
        .applyQuaternion(hand).add(this.from)
      // The waist is above the end of the thigh capsule. Follow the
      // moving trunk with a section tapering from 180 to 162 mm at
      // the ribs, measured from the shirt's bind-space half-width.
      const shirt=this.shirt.copy(p).add(hip).sub(pelvis)
      const h=Math.max(0,Math.min(1,shirt.y/Math.max(.12,lumbar.y)))
      shirt.addScaledVector(lumbar,-h)
      const radial=shirt.dot(away)
      lift=Math.max(lift,contour(radial-.046,.134-.018*h+radius+cloth,shirt.addScaledVector(away,-radial).lengthSq()))
      const along=p.dot(away)
      p.addScaledVector(away,-along)
      const u=Math.max(0,Math.min(1,p.dot(line)*span))
      const gap=along-u*side,r=.109-.027*u+radius+cloth
      lift=Math.max(lift,contour(gap,r,p.addScaledVector(line,-u).lengthSq()))
    }
    return Math.min(.116,lift)
  }
}
