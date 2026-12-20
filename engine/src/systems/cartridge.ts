// SPDX-License-Identifier: MIT
import type {Vec} from '../content/schema'
import {clamp} from '../kernel/math'

const smooth=(t:number)=>{const v=clamp(t);return v*v*(3-2*v)}

/** The hand and the removable toy insert follow one local trajectory.
 * A side insert clears its socket before coming down towards the palm.
 * A bottom insert already travels down, so it gets no extra drop. */
export function supplyOffset(progress:number,axis:Vec,retained=false):Vec{
  if(!(progress>.32&&progress<.83))return [0,0,0]
  const length=Math.hypot(...axis)
  if(!(length>1e-6&&Number.isFinite(length)))return [0,0,0]
  const [x,y,z]=axis,side=Math.hypot(x,z)/length
  const out=smooth((progress-.32)/.17)-smooth((progress-.61)/.20)
  const down=smooth((progress-.349)/.141)-smooth((progress-.61)/.164)
  const click=smooth((progress-.795)/.016)-smooth((progress-.811)/.019)
  // When the other hand is busy the pump only extends to its captive
  // stop. Its stem stays in the guide; it never hangs unsupported.
  const stroke=retained?.076:.145-.030*side
  const slide=(out*stroke-.0026*click)/length
  return [x*slide,y*slide-(retained?0:.128*side*down),z*slide]
}
