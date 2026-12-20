// SPDX-License-Identifier: MIT
import type {Entity,Vec} from '../content/schema'
import {inBox} from './math'

/** Sensor events, saved overlaps and route previews share this point.
 * Actor poses store the feet. Zone coordinates describe a volume. */
export const playerSensorPoint=([x,y,z]:Vec):Vec=>[x,y+.83,z]
export const playerInZone=(at:Vec,e:Entity)=>
  !!e.zone&&inBox(playerSensorPoint(at),e.p,e.zone.size)

/** A named seat or anchor retains its own exact approach. */
export const zoneDestination=(e:Entity)=>!!e.zone&&!e.anchor&&!e.seat&&!e.ride&&!e.plot
