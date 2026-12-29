// SPDX-License-Identifier: MIT
// B143–145: the wheel track and the covered bike court use different
// survey frames. Tie the ramp to the *back* of the dropped kerb. The
// courtyard and both carriageways retain their measured coordinates.
import {avenueFrame} from './huashanAvenue'
import {entryY,interpolate,local} from './hs2Survey'
import type {Point} from './xiyuanWest'

// The three original street boxes reach t=5.10 at their back feet.
// Bring the paving under them before beginning the parking slope.
export const apronEdge=5.2
export const apronRise=(k:number)=>.039+.118*Math.min(1,Math.max(0,k/8))
export const apronBack=-15.282,aisle=67.35

// Intersect a section of the original court with the resurveyed walk.
// All of this frontage has a straight kerb at t=2.93.
const axis=(k:number)=>{
  const [x,,z]=local(k,apronEdge,0)
  return avenueFrame(x,z)
}
const [u,v]=axis(0),[a,b]=axis(1)
export function apronFoot(s:number){
  const k=(s-u)/(a-u)
  return {k,t:v+k*(b-v),height:entryY(k)+apronRise(k)}
}

// End of the first slope, far wheel of the row, upper landing. Match
// the 12 strips used by both the render and the physical apron.
const profile=[[0,0],[.25,.33],[7/12,.52],[1,1]]
export function apronPoint(s:number,f:number,rear:Point):Point{
  const {k,height}=apronFoot(s)
  const a=local(k,apronEdge,height)
  // Ease off under the parking row and keep the outer and inner
  // approaches continuous. The same sections seat the bicycle wheels.
  const h=interpolate(profile,f,1)
  return [a[0]+(rear[0]-a[0])*f,height+(rear[1]-height)*h,a[2]+(rear[2]-a[2])*f]
}
