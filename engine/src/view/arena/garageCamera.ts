// SPDX-License-Identifier: MIT
import type {Vec} from '../../content/schema'
import {clamp} from '../../kernel/math'
import {garage as g,holes,rampHeight} from '../../adapters/arenaGarage'
import {overheadLimit} from '../overhead'
import {boards,portals,lamp} from './garageFixtures'

const ease=(distance:number)=>{
  const t=clamp(distance)
  return t*t*(3-2*t)
}

// Follow each actual opening. Look ahead as the actor approaches a cut
// and fade out on the way back to the plaza. The cut continues under
// the hall, but its headroom must never claim the floor ABOVE it.
function approach(index:number,x:number,h:number,z:number){
  const hole=holes[index]
  const across=Math.max(0,hole.left-x,x-hole.right)
  if(across>=2||z<hole.start-7||z>g.cover+3)return 0
  const run=Math.max(0,z-hole.start)
  const floor=index===0?g.top-run*(g.top-g.level)/(g.steps*g.tread):rampHeight(g.entry+run)
  return ease(1-across/2)*ease((z-hole.start+7)/10)*ease((floor+2.9-h)/.92)*ease((g.cover+3-z)/3)
}

export function garageClearance(pivot:Vec,eye:Vec){
  const [x,h,z]=pivot
  if(x<g.west||x>g.east||z<g.cycleNorth-17||z>g.south||h>3.5||h<g.level-.5)return
  let limit=eye[1]
  // Crossing a sign matters even when the far end of the boom has
  // already passed it. The soft edge also works backing out or turning.
  for(const gate of portals){
    const range=Math.max(Math.abs(x-gate.x),Math.abs(z-gate.z))
    const influence=ease((24-range)/10)*ease((gate.bottom+.45-h)/.78)
    if(influence>0){
      const safe=overheadLimit(pivot,eye,gate,.37,.39)
      limit=Math.min(limit,eye[1]-Math.max(0,eye[1]-safe)*influence)
    }
  }
  const stairs=approach(0,x,h,z),ramp=approach(1,x,h,z)
  const inside=z>=g.north||x>=g.cycleWest&&x<=g.cycleEast&&z>=g.cycleNorth?ease((.5-h)/.95):0
  const amount=Math.max(inside,stairs,ramp)
  if(amount){
    // A common underside prevents bobbing between consecutive lamps.
    // Blend by the *eye* as well as the actor, so the lip never snaps the
    // boom to the lower deck while it is still in the opening.
    const opening=g.cover-eye[2]-.42
    const slit=(i:number)=>ease(1-Math.max(0,holes[i].left-eye[0],eye[0]-holes[i].right)/2.6)
    const short=Math.max(stairs,slit(0)),wide=Math.max(ramp,slit(1))
    const room=lamp.bottom-.36
    const slope=opening>0?.17+.22*short:.09
    const gate=g.soffit-.4+opening*slope
    let clearance=room+Math.max(0,gate-room)*Math.max(short,wide)
    for(const panel of boards)clearance=Math.min(clearance,overheadLimit(pivot,eye,panel,.38,.37))
    // A steep look up the entry must not push the camera below the
    // walking surface. The existing physical sweep still checks the slab.
    const level=Math.max(clearance,Math.min(h+.18,Math.max(room,gate)))
    limit=Math.min(limit,eye[1]-Math.max(0,eye[1]-level)*amount)
  }
  return limit<eye[1]?limit:undefined
}
