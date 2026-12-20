// SPDX-License-Identifier: MIT
import type {Season} from './weather'
import type {Vec} from '../content/schema'
import {clamp} from '../kernel/math'

export type Site={latitude:number;longitude:number;utcOffset:number}
// Representative dates for art direction, in a non-leap year. These are
// reproducible world settings, independent of the observer's clock and locale.
const dates:Record<Season,number>={spring:76,summer:189,autumn:297,winter:10}
const rad=Math.PI/180
const fallback:Site={latitude:30,longitude:0,utcOffset:0}

/** NOAA fractional-year approximation, no refraction or terrain occlusion.
 * https://gml.noaa.gov/grad/solcalc/solareqns.PDF
 * Local coordinates are east/up/south. Positive sunset hour angles produce
 * a westerly sun, whatever the host browser's timezone. */
export function solar(hour:number,season:Season='spring',site:Site=fallback){
  const dayOfYear=dates[season]
  const a=(dayOfYear-1)*2*Math.PI/365,c=Math.cos(a),s=Math.sin(a)
  const decl=.006918-.399912*c+.070257*s-.006758*Math.cos(a*2)+.000907*Math.sin(a*2)
    -.002697*Math.cos(a*3)+.00148*Math.sin(a*3)
  const eq=229.18*(.000075+.001868*c-.032077*s-.014615*Math.cos(2*a)-.040849*Math.sin(2*a))
  const noon=12+site.utcOffset-site.longitude/15-eq/60
  const ha=(hour-noon)*Math.PI/12,lat=site.latitude*rad
  const g=Math.cos(decl)*Math.cos(ha)
  const x=-Math.cos(decl)*Math.sin(ha)
  const y=Math.sin(lat)*Math.sin(decl)+Math.cos(lat)*g
  const z=Math.sin(lat)*g-Math.cos(lat)*Math.sin(decl)
  const direction:Vec=[x,y,z]
  const halfDay=12*Math.acos(clamp(-Math.tan(lat)*Math.tan(decl),-1,1))/Math.PI
  return {dayOfYear,noon,sunrise:noon-halfDay,sunset:noon+halfDay,
    elevation:Math.asin(clamp(y,-1,1))/rad,direction}
}
