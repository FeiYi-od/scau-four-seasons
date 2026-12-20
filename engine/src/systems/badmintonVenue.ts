// SPDX-License-Identifier: MIT
import type {Entity,Vec} from '../content/schema'

/** Pick a physical court on the player's floor. Never show seven identical
 * shortcuts or mistake the basketball hall downstairs for the nearest net. */
export function homeCourt(courts:readonly Entity[],p:Vec,local=false){
  let here:Entity|undefined,closest=Infinity,featured:Entity|undefined
  for(const c of courts){
    const [x,y,z]=c.court!.center
    if(c.tags?.includes('sport.featured'))featured=c
    // Legacy mats share a basketball floor. Keep their explicit action
    // available to packs without replacing the on-court basketball prompt.
    if(!c.tags?.includes('sport.singles'))continue
    if(Math.abs(y-p[1])>2.35||Math.abs(p[0]-x)>8.6||Math.abs(p[2]-z)>4.055)continue
    const gap=Math.hypot(p[0]-x,p[2]-z)
    if(gap<closest){here=c;closest=gap}
  }
  return local?here:here??featured??courts[0]
}
