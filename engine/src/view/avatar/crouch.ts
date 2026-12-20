// SPDX-License-Identifier: MIT
import {clamp} from '../../kernel/math'

/** A bent-knee ready stance has thirteen centimetres more headroom than
 * the fully compressed passage pose. Never change a contact or a grip. */
export const crouchLift=.13
export const roomToRise=(room?:number)=>clamp(room??1)
