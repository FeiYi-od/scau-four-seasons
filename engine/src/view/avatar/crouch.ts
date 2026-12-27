// SPDX-License-Identifier: MIT
import {clamp} from '../../kernel/math'

/** A bent-knee ready stance has thirteen centimetres more headroom than
 * the fully compressed passage pose. Never change a contact or a grip. */
export const crouchLift=.13
// Extra *verified* clearance for the forward-leaning third-person walk.
// The standing capsule, low passage and camera keep their original sizes.
export const strideLift=.174
export const roomToRise=(room?:number)=>clamp(room??1)
